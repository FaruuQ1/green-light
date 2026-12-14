import React, { useEffect, useState } from 'react';
import ForgeReconciler, { Box, Button, Heading, Inline, Lozenge, SectionMessage, Stack, Text, Textfield } from '@forge/react';
import { invoke } from '@forge/bridge';
import { cloneSeed } from '../core/data.js';
import { evaluateBoard, simulateAmendment, buildReadinessPack, checkPackStale } from '../core/rules.js';

const fallbackState = { board: evaluateBoard(cloneSeed()), audit: cloneSeed().audit, decisions: [], exceptions: cloneSeed().exceptions, packs: [] };
const appearance = state => state === 'Blocked' ? 'removed' : state === 'At risk' ? 'moved' : 'success';

function App() {
  const [data, setData] = useState(fallbackState);
  const [screen, setScreen] = useState('board');
  const [selectedId, setSelectedId] = useState('lagos-04');
  const [simulation, setSimulation] = useState(null);
  const [pack, setPack] = useState(null);
  const [humanName, setHumanName] = useState('');
  const [decisionText, setDecisionText] = useState('Human decision recorded after reviewing readiness evidence.');
  const [note, setNote] = useState('Example data: fake seeded dataset of three example sites, fake names only, no patient data. Advisory readiness check only. A named human records the decision in the app.');

  const board = data.board;
  const selected = board.sites.find(s => s.id === selectedId) || board.sites[0];

  async function refresh() {
    try { setData(await invoke('getState')); }
    catch (error) { setNote(`Resolver unavailable. Showing seeded fake data. ${String(error?.message || error)}`); }
  }
  useEffect(() => { refresh(); }, []);

  async function call(name, payload, fallback, after) {
    try {
      const result = await invoke(name, payload);
      if (after) after(result);
      return result;
    } catch {
      const result = fallback ? fallback() : null;
      if (after && result) after(result);
      setNote('Forge resolver unavailable here. Local seeded preview used, no external record changed.');
      return result;
    }
  }

  async function seed() {
    await call('seedDemo', {}, () => fallbackState, result => { setData(result); setPack(null); setSimulation(null); setNote(result.note || 'Seeded fake demo sites.'); });
  }
  async function sync() {
    await call('syncRecords', {}, null, result => { setData(result); setNote(result.note); });
  }
  async function createRealRecord() {
    if (!humanName.trim()) { setNote('Type named human before creating the real Jira record change.'); return; }
    await call('createRealRecordChange', { approvedBy: humanName }, null, result => setNote(result.note));
  }
  async function syncGraph() {
    await call('syncGraph', {}, null, result => setNote(result.note || 'Teamwork Graph sync checked.'));
  }
  async function runSimulation() {
    await call('simulateAmendment', { toVersion: 'v5' }, () => simulateAmendment(cloneSeed(), 'v5'), result => { setSimulation(result); setScreen('simulator'); });
  }
  async function approveRework() {
    if (!humanName.trim()) { setNote('Type named human before approving rework tasks.'); return; }
    await call('approveRework', { toVersion: 'v5', approvedBy: humanName }, null, result => setNote(result.note));
    refresh();
  }
  async function preparePack() {
    await call('preparePack', { siteId: selected.id, preparedBy: humanName || 'Named human in app' }, () => buildReadinessPack(cloneSeed(), selected.id), result => { setPack(result); setScreen('pack'); });
  }
  async function publishPack() {
    await call('publishPack', { siteId: selected.id, preparedBy: humanName || 'Named human in app' }, null, result => { setPack(result.pack); setNote(result.note); setScreen('pack'); });
  }
  async function staleDemo() {
    await call('markStaleDemo', { siteId: 'kano-12' }, () => checkPackStale((() => { const d = cloneSeed(); d.records.find(r => r.id === 'kano-training').expiryDate = '2026-12-31'; return d; })(), buildReadinessPack(cloneSeed(), 'kano-12')), result => { setPack(result); setScreen('pack'); setNote(result.staleReason || 'Pack checked.'); });
  }
  async function recordDecision() {
    if (!humanName.trim()) { setNote('Type named human before recording a decision.'); return; }
    await call('recordDecision', { siteId: selected.id, decidedBy: humanName, decision: decisionText, pack }, null, result => setNote(result.note));
    refresh();
  }

  return (
    <Stack space="space.300">
      <Heading size="xlarge">Green Light</Heading>
      <SectionMessage title="Advisory readiness check" appearance="information">
        <Text>Is this trial site ready for a human decision? {note}</Text>
      </SectionMessage>
      <Inline space="space.100">
        <Button appearance={screen === 'board' ? 'primary' : 'default'} onClick={() => setScreen('board')}>Sites board</Button>
        <Button appearance={screen === 'evidence' ? 'primary' : 'default'} onClick={() => setScreen('evidence')}>Evidence</Button>
        <Button appearance={screen === 'simulator' ? 'primary' : 'default'} onClick={() => setScreen('simulator')}>Amendment simulator</Button>
        <Button appearance={screen === 'pack' ? 'primary' : 'default'} onClick={() => setScreen('pack')}>Readiness pack</Button>
        <Button appearance={screen === 'audit' ? 'primary' : 'default'} onClick={() => setScreen('audit')}>Audit</Button>
      </Inline>
      <Inline space="space.100">
        <Button appearance="primary" onClick={seed}>Seed demo sites</Button>
        <Button onClick={sync}>Sync Jira and Confluence records</Button>
        <Button onClick={createRealRecord}>Create real Jira record change</Button>
        <Button onClick={syncGraph}>Sync Teamwork Graph</Button>
        <Button onClick={runSimulation}>Simulate protocol v5</Button>
        <Button onClick={preparePack}>Prepare readiness pack</Button>
      </Inline>
      <Textfield label="Named human for approval or decision" value={humanName} onChange={e => setHumanName(e.target.value)} placeholder="Type full name" />

      {screen === 'board' ? (
        <Stack space="space.200">
          <Heading size="large">Sites board, act first at top</Heading>
          <Text>Example data. As of {board.asOfDate} (frozen demo date, scores do not drift). {board.summary.blocked} blocked, {board.summary.atRisk} at risk, {board.summary.readyForHumanDecision} ready for human decision.</Text>
          <Text>{board.scoreLegend}</Text>
          <Text>Real record loop: prepare the Kano pack, type your name, create the real Jira record change, then sync. The board changes from the live Jira issue and the Kano pack is marked stale. Audit history records each step.</Text>
          {board.sites.map(site => (
            <Box key={site.id} padding="space.200">
              <Stack space="space.100">
                <Inline space="space.100">
                  <Heading size="medium">{site.name}</Heading>
                  <Lozenge appearance={appearance(site.state)}>{site.state}</Lozenge>
                  <Text>Score {site.score}</Text>
                  <Text>{site.blockers} blockers, {site.warnings} warnings, {site.passes} checks pass</Text>
                </Inline>
                <Text>Owner {site.owner}. Planned start {site.plannedStart}. Protocol {site.protocolVersion}.</Text>
                <Text>Score lines: {site.scoreBreakdown.lines.map(l => `${l.label} ${l.points > 0 ? '+' : ''}${l.points}`).join('; ')}</Text>
                {site.oldestBlocker ? <Text>First fix: {site.oldestBlocker.summary} Owner {site.oldestBlocker.owner || 'missing'}. Due {site.oldestBlocker.dueDate || 'missing'}.</Text> : <Text>All six checks pass.</Text>}
                <Button onClick={() => { setSelectedId(site.id); setScreen('evidence'); }}>View evidence</Button>
              </Stack>
            </Box>
          ))}
        </Stack>
      ) : null}

      {screen === 'evidence' ? (
        <Stack space="space.200">
          <Heading size="large">Evidence for {selected.name}</Heading>
          <Inline space="space.100">
            {board.sites.map(site => <Button key={site.id} appearance={site.id === selected.id ? 'primary' : 'default'} onClick={() => setSelectedId(site.id)}>{site.name}</Button>)}
          </Inline>
          {selected.checks.map(check => (
            <Box key={check.ruleId} padding="space.200">
              <Stack space="space.100">
                <Inline space="space.100"><Heading size="small">{check.title}</Heading><Lozenge appearance={check.status === 'pass' ? 'success' : check.status === 'warning' ? 'moved' : 'removed'}>{check.status}</Lozenge></Inline>
                <Text>{check.plain}</Text>
                {check.failures.length === 0 ? <Text>Pass. No mismatch found.</Text> : check.failures.map(r => (
                  <Stack key={r.id} space="space.050">
                    <Text>{r.severity.toUpperCase()}: {r.summary}</Text>
                    {r.evidence.map((e, i) => <Text key={i}>Evidence: {e.source} {e.title} ({e.link || 'missing record'}), {e.label}: {String(e.value)}, owner {e.owner || 'missing'}, due {e.dueDate || 'missing'}.</Text>)}
                    <Text>Owner {r.owner || 'missing'}. Next action: {r.nextAction} Due {r.dueDate || 'missing'}.</Text>
                    {r.pastDecisions?.map(d => <Text key={d.id}>Decision memory: {d.reason} Accepted by {d.acceptedBy}, review {d.reviewDate}{d.expired ? ', expired, blocker returns' : ', active'}.</Text>)}
                  </Stack>
                ))}
              </Stack>
            </Box>
          ))}
        </Stack>
      ) : null}

      {screen === 'simulator' ? (
        <Stack space="space.200">
          <Heading size="large">Amendment simulator</Heading>
          {!simulation ? <Text>Run Simulate protocol v5. Simulation changes no records and creates no tasks.</Text> : (
            <Stack space="space.100">
              <Text>{simulation.summaryLine} {simulation.note}</Text>
              {simulation.affected.map((a, i) => <Text key={i}>{a.change.toUpperCase()} {a.siteName}: {a.summary} Proposed task owner {a.owner || 'missing'}, due {a.dueDate || 'missing'}.</Text>)}
              <Button appearance="primary" onClick={approveRework}>Named human approves Jira rework tasks</Button>
            </Stack>
          )}
        </Stack>
      ) : null}

      {screen === 'pack' ? (
        <Stack space="space.200">
          <Heading size="large">Readiness pack: {selected.name}</Heading>
          <Inline space="space.100">
            {board.sites.map(site => <Button key={site.id} appearance={site.id === selected.id ? 'primary' : 'default'} onClick={() => setSelectedId(site.id)}>{site.name}</Button>)}
          </Inline>
          <Inline space="space.100">
            <Button appearance="primary" onClick={preparePack}>Prepare pack</Button>
            <Button onClick={publishPack}>Publish pack to Confluence</Button>
            <Button onClick={staleDemo}>Show stale after record change</Button>
          </Inline>
          {pack ? (
            <Stack space="space.100">
              <Text>{pack.wording}</Text>
              <Text>Example data, as of {pack.preparedAt}. State {pack.state}. Score {pack.score}. Protocol {pack.protocolVersion}. Consent {pack.consentVersion}. Planned start {pack.plannedStart}. Fingerprint {pack.fingerprint}. Stale: {pack.stale ? 'yes' : 'no'}.</Text>
              {pack.staleReason ? <SectionMessage title="Stale after change" appearance="warning"><Text>{pack.staleReason}</Text></SectionMessage> : null}
              {pack.checks.map(c => <Text key={c.ruleId}>{c.title}: {c.status}</Text>)}
              <Textfield label="Decision text" value={decisionText} onChange={e => setDecisionText(e.target.value)} />
              <Button appearance="primary" onClick={recordDecision}>Record human decision</Button>
            </Stack>
          ) : <Text>Prepare a pack first. Decision button appears with evidence fingerprint.</Text>}
        </Stack>
      ) : null}

      {screen === 'audit' ? (
        <Stack space="space.200">
          <Heading size="large">Audit history</Heading>
          {(data.audit || []).length === 0 ? <Text>No audit events yet.</Text> : data.audit.map(event => (
            <Text key={event.id}>{event.at} {event.actor}: {event.action} {event.entityId}. {event.detail}</Text>
          ))}
          <Heading size="medium">Human decisions</Heading>
          {(data.decisions || []).length === 0 ? <Text>No human decision recorded.</Text> : data.decisions.map(d => <Text key={d.id}>{d.siteName}: {d.decision} By {d.decidedBy}, {d.decidedAt}.</Text>)}
        </Stack>
      ) : null}
    </Stack>
  );
}

ForgeReconciler.render(<App />);
