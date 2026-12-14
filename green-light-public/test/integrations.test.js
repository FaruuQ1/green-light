import test from 'node:test';
import assert from 'node:assert/strict';
import { cloneSeed } from '../src/core/data.js';
import { evaluateBoard, evaluateChecks, simulateAmendment, buildReadinessPack, checkPackStale, recordHumanDecision, recordException, listExpiringRecords, oldestBlocker } from '../src/core/rules.js';
import { mapJiraIssueToRecord, mapConfluencePageToRecord, mergeSyncedRecords, buildJiraTaskPayload, buildConfluencePackPayload, buildConfluencePackBody, graphObjects, failSoft } from '../src/core/integrations.js';

test('all six checks shown pass blocker warning with evidence fields', () => {
  const data = cloneSeed();
  const lagos = evaluateChecks(data, data.sites[0]);
  assert.equal(lagos.length, 6);
  assert.equal(lagos.find(c => c.ruleId === 'contract-budget').status, 'pass');
  const failure = lagos.find(c => c.ruleId === 'consent-version').failures[0];
  assert.equal(failure.evidence[1].source, 'Confluence');
  assert.ok(failure.evidence.every(e => 'owner' in e && 'dueDate' in e && 'value' in e));
  const kano = evaluateChecks(data, data.sites[2]);
  assert.ok(kano.every(c => c.status === 'pass'));
});

test('board summary score breakdown critical path', () => {
  const board = evaluateBoard(cloneSeed());
  assert.deepEqual(board.summary, { totalSites: 3, blocked: 1, atRisk: 1, readyForHumanDecision: 1, blockers: 5, warnings: 2 });
  assert.ok(board.sites[0].scoreBreakdown.lines.length > 2);
  assert.ok(board.sites[0].criticalPath[0].dueDate <= board.sites[0].criticalPath.at(-1).dueDate);
});

test('expired exception returns blocker and score penalty', () => {
  const data = cloneSeed();
  data.exceptions[0].reviewDate = '2026-12-01';
  const board = evaluateBoard(data);
  const abuja = board.sites.find(s => s.id === 'abuja-07');
  const lab = abuja.results.find(r => r.ruleId === 'lab-equipment-expiry');
  assert.equal(lab.exceptionActive, false);
  assert.ok(abuja.scoreBreakdown.lines.some(l => l.points === -15));
});

test('amendment diff new changed tasks deduped by result', () => {
  const sim = simulateAmendment(cloneSeed(), 'v5');
  assert.equal(sim.affected.filter(a => a.ruleId === 'ethics-protocol-version').length, 3);
  assert.ok(sim.affected.some(a => a.ruleId === 'delegated-training'));
  assert.equal(new Set(sim.proposedTasks.map(t => t.title)).size, sim.proposedTasks.length);
  assert.ok(sim.afterSummary.blockers > sim.beforeSummary.blockers);
});

test('pack fingerprint stale and human decision gates', () => {
  const state = cloneSeed();
  const pack = buildReadinessPack(state, 'kano-12');
  assert.match(pack.fingerprint, /^gl-[0-9a-f]{8}$/);
  assert.equal(recordHumanDecision(state, { siteId: 'kano-12', pack, decision: 'Reviewed' }).recorded, false);
  const changed = cloneSeed();
  changed.records.find(r => r.id === 'kano-training').expiryDate = '2026-12-31';
  assert.equal(checkPackStale(changed, pack).stale, true);
  const ok = recordHumanDecision(state, { siteId: 'kano-12', pack, decidedBy: 'Chidi Eze', decision: 'Human decision recorded after evidence review.' });
  assert.equal(ok.recorded, true);
  assert.equal(state.decisions.length, 1);
  assert.ok(state.audit.some(a => a.action === 'human-decision-recorded'));
  const blocked = recordHumanDecision(cloneSeed(), { siteId: 'lagos-04', decidedBy: 'Amara Okafor', decision: 'Reviewed' });
  assert.equal(blocked.recorded, false);
});

test('record exception validates named human reason review date', () => {
  const state = cloneSeed();
  assert.equal(recordException(state, { siteId: 'lagos-04', ruleId: 'system-access', reason: 'Access booked', reviewDate: '2026-12-20' }).recorded, false);
  const ok = recordException(state, { siteId: 'lagos-04', ruleId: 'system-access', recordIds: ['lagos-access'], reason: 'Access grant booked with systems lead', acceptedBy: 'Amara Okafor', reviewDate: '2026-12-20' });
  assert.equal(ok.recorded, true);
  const lagos = ok.board.sites.find(s => s.id === 'lagos-04');
  assert.equal(lagos.results.find(r => r.ruleId === 'system-access').severity, 'warning');
});

test('expiring and oldest blocker helpers', () => {
  const data = cloneSeed();
  assert.ok(listExpiringRecords(data, '2027-01-31').some(r => r.id === 'lagos-equipment'));
  assert.equal(oldestBlocker(data).dueDate, '2026-12-18');
});

test('jira confluence mapping merge fail soft', async () => {
  const jira = mapJiraIssueToRecord({ key: 'GL-105', fields: { summary: '[GL:lagos-04:training:lagos-training] Protocol training record', labels: ['gl-expiry-2027-06-30', 'gl-protocol-v4', 'gl-person-p-lagos-doctor', 'gl-task-medical-assessment'], assignee: { displayName: 'Training lead' }, duedate: '2026-12-20', updated: '2026-12-12T00:00:00.000Z' } });
  assert.equal(jira.expiryDate, '2027-06-30');
  const page = mapConfluencePageToRecord({ id: '123', title: 'Lagos consent v3', version: { number: 3, by: { displayName: 'Site coordinator' } } }, 'lagos-04');
  assert.equal(page.version, 'v3');
  const state = cloneSeed();
  const merged = mergeSyncedRecords(state, [jira, page]);
  assert.equal(merged.merged, 2);
  const lagos = evaluateBoard(state).sites.find(s => s.id === 'lagos-04');
  assert.ok(!lagos.results.some(r => r.ruleId === 'delegated-training'));
  assert.ok(!lagos.results.some(r => r.ruleId === 'consent-version'));
  const soft = await failSoft('Jira sync', async () => { throw new Error('no scope'); }, []);
  assert.equal(soft.ok, false);
  assert.deepEqual(soft.value, []);
});

test('jira task and confluence pack payloads advisory escaped', () => {
  const task = buildJiraTaskPayload({ id: 'rework-1', siteId: 'lagos-04', title: 'Fix <training>', owner: 'Training lead', dueDate: '2026-12-20', ruleId: 'delegated-training', evidenceRecordIds: ['lagos-training'] }, { jiraProjectKey: 'GL' });
  assert.equal(task.fields.project.key, 'GL');
  assert.match(task.fields.summary, /\[GL:lagos-04:rework:rework-1\]/);
  const pack = buildReadinessPack(cloneSeed(), 'kano-12');
  assert.equal(buildConfluencePackPayload(pack, {}).ok, false);
  const built = buildConfluencePackPayload(pack, { confluenceSpaceId: '12345' });
  assert.equal(built.ok, true);
  assert.match(built.payload.body.value, /Advisory readiness check only/);
  assert.doesNotMatch(buildConfluencePackBody(pack), /safe to enrol|compliant/i);
});

test('graph objects include sites and blockers no patient data', () => {
  const objects = graphObjects(evaluateBoard(cloneSeed()));
  assert.ok(objects.length > 3);
  assert.ok(objects.some(o => o.id.includes('green-light-result')));
  assert.doesNotMatch(JSON.stringify(objects), /patient name|diagnosis/i);
});

test('graph document category uses SDK uppercase enum and extracted text', () => {
  const objects = graphObjects(evaluateBoard(cloneSeed()));
  for (const object of objects) {
    assert.equal(object['atlassian:document'].type.category, 'DOCUMENT');
    assert.ok(object['atlassian:document'].extractedText.length > 10);
    assert.equal(object.permissions[0].accessControls[0].principals[0].type, 'EVERYONE');
  }
});
