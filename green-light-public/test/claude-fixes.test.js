import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { cloneSeed } from '../src/core/data.js';
import {
  AS_OF_DATE, SCORE_LEGEND, evaluateBoard, simulateAmendment,
  buildReadinessPack, checkPackStale, recordHumanDecision, appendAudit
} from '../src/core/rules.js';
import {
  mapJiraIssueToRecord, mergeSyncedRecords, buildJiraTaskPayload,
  buildRealRecordChangePayload
} from '../src/core/integrations.js';
import { explainBlockers, checkSiteReadiness } from '../src/index.js';

test('date freeze, example label and score legend are explicit and stable', () => {
  const board = evaluateBoard(cloneSeed());
  assert.equal(AS_OF_DATE, '2026-12-14');
  assert.equal(board.asOfDate, '2026-12-14');
  assert.match(board.exampleData, /Example data: fake seeded dataset of three example sites, fake names only/);
  assert.match(SCORE_LEGEND, /start 100, blocker minus 25, warning minus 10/);
  assert.match(SCORE_LEGEND, /Advisory sort only/);
  assert.equal(board.sites.find(s => s.id === 'lagos-04').score, 0);
  assert.equal(board.sites.find(s => s.id === 'abuja-07').score, 80);
  assert.equal(board.sites.find(s => s.id === 'kano-12').score, 100);
});

test('simulator numbers are one canonical set everywhere', () => {
  const sim = simulateAmendment(cloneSeed(), 'v5');
  assert.equal(sim.affectedCount, 6);
  assert.equal(sim.newCount, 4);
  assert.equal(sim.worsenedCount, 0);
  assert.equal(sim.changedCount, 2);
  assert.equal(sim.beforeSummary.blockers, 5);
  assert.equal(sim.beforeSummary.warnings, 2);
  assert.equal(sim.afterSummary.blockers, 9);
  assert.equal(sim.afterSummary.warnings, 2);
  assert.equal(sim.afterSummary.readyForHumanDecision, 0);
  assert.match(sim.summaryLine, /6 new, worsened or changed checks \(4 new, 0 worsened, 2 changed\)/);
  assert.match(sim.summaryLine, /9 blockers and 2 warnings across 3 sites, 0 ready/);
});

test('tool output carries counts and verbatim lines for Rovo', async () => {
  const lagos = await explainBlockers({ siteId: 'lagos-04' });
  assert.equal(lagos.blockerCount, 5);
  assert.equal(lagos.warningCount, 0);
  assert.equal(lagos.verbatimLines.length, 5);
  assert.ok(lagos.verbatimLines.every(line => line.startsWith('BLOCKER: ')));
  assert.match(lagos.instruction, /quote verbatimLines exactly/);
  const all = await checkSiteReadiness({});
  assert.equal(all.verbatim.length, 3);
  assert.equal(all.asOfDate, '2026-12-14');
});

test('real Jira record loop changes board and marks Kano pack stale', () => {
  const state = cloneSeed();
  const pack = buildReadinessPack(state, 'kano-12');
  state.packs = [pack];
  const payload = buildRealRecordChangePayload({ jiraProjectKey: 'GL' });
  assert.match(payload.fields.summary, /\[GL:kano-12:training:kano-training\]/);
  assert.ok(payload.fields.labels.includes('green-light-record'));
  assert.ok(payload.fields.labels.includes('gl-expiry-2026-12-31'));
  // Simulate the live issue coming back through sync mapping and merge.
  const issue = {
    key: 'GL-999',
    fields: {
      summary: payload.fields.summary,
      labels: payload.fields.labels,
      assignee: { displayName: 'Training lead' },
      duedate: payload.fields.duedate,
      updated: '2026-12-14T00:00:00.000Z'
    }
  };
  const record = mapJiraIssueToRecord(issue);
  const merged = mergeSyncedRecords(state, [record]);
  assert.equal(merged.merged, 1);
  const board = evaluateBoard(state);
  const kano = board.sites.find(s => s.id === 'kano-12');
  assert.equal(kano.state, 'Blocked');
  assert.ok(kano.results.some(r => r.ruleId === 'delegated-training'));
  assert.equal(checkPackStale(state, pack).stale, true);
  appendAudit(state, 'Named human', 'records-synced', 'trial-1', 'Changed records: kano-training. Packs marked stale: kano-12.');
  assert.ok(state.audit.some(a => a.action === 'records-synced' && /kano-training/.test(a.detail)));
  // Stale pack blocks decision recording.
  assert.equal(recordHumanDecision(state, { siteId: 'kano-12', pack, decidedBy: 'Chidi Eze', decision: 'Reviewed.' }).recorded, false);
});

test('decision and Jira task proof stays in app, not agent tools', () => {
  const state = cloneSeed();
  const pack = buildReadinessPack(state, 'kano-12');
  const ok = recordHumanDecision(state, { siteId: 'kano-12', pack, decidedBy: 'Chidi Eze', decision: 'Human decision recorded after evidence review.' });
  assert.equal(ok.recorded, true);
  assert.ok(state.audit.some(a => a.action === 'human-decision-recorded'));
  const sim = simulateAmendment(cloneSeed(), 'v5');
  assert.equal(sim.proposedTasks.length, 6);
  const task = buildJiraTaskPayload(sim.proposedTasks[0], { jiraProjectKey: 'GL' });
  assert.match(task.fields.summary, /\[GL:/);
  assert.ok(task.fields.labels.includes('green-light-rework'));
  const manifest = readFileSync(new URL('../manifest.yml', import.meta.url), 'utf8');
  assert.doesNotMatch(manifest, /record-human-decision|Record human decision\n      function/);
  assert.equal((manifest.match(/actionVerb: GET/g) || []).length, 5);
});

test('privacy page says fake names only with support email', () => {
  const privacy = readFileSync(new URL('../docs/privacy.md', import.meta.url), 'utf8');
  assert.match(privacy, /fake names only/);
  assert.match(privacy, /hello@faruqautomate\.com\.ng/);
  assert.match(privacy, /no patient data/i);
});
