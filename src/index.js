import ResolverModule from '@forge/resolver';

const Resolver = ResolverModule.default || ResolverModule;
import { cloneSeed } from './core/data.js';
import {
  evaluateBoard, simulateAmendment, buildReadinessPack, checkPackStale,
  recordHumanDecision, recordException, appendAudit, listExpiringRecords
} from './core/rules.js';
import { graphObjects } from './core/integrations.js';
import { syncAtlassianRecords, createJiraReworkTasks, publishConfluencePack, createRealRecordChange } from './services/atlassian.js';

const resolver = new Resolver();
const STATE_KEY = 'green-light-state-v2';

async function loadState() {
  try {
    const { kvs } = await import('@forge/kvs');
    const saved = await kvs.get(STATE_KEY);
    if (saved && saved.sites) return saved;
    const seed = cloneSeed();
    await kvs.set(STATE_KEY, seed);
    return seed;
  } catch (error) {
    console.log('KVS unavailable, using seeded fake data', String(error?.message || error));
    return cloneSeed();
  }
}

async function saveState(state) {
  try {
    const { kvs } = await import('@forge/kvs');
    await kvs.set(STATE_KEY, state);
    return true;
  } catch (error) {
    console.log('KVS save unavailable', String(error?.message || error));
    return false;
  }
}

function findSite(board, siteId) {
  if (!siteId) return null;
  const q = String(siteId).toLowerCase();
  return board.sites.find(s => s.id.toLowerCase() === q || s.name.toLowerCase() === q || s.name.toLowerCase().includes(q)) || null;
}

// Rovo agent and MCP tools pass inputs flat, with a context object added.
// Accept flat, { inputs: {...} } and { payload: {...} } so a tool call never
// fails only because of the wrapper shape.
export function actionInputs(payload = {}) {
  if (!payload || typeof payload !== 'object') return {};
  const merged = { ...payload, ...(payload.inputs || {}), ...(payload.payload || {}) };
  delete merged.inputs;
  delete merged.payload;
  delete merged.context;
  return merged;
}

function publicState(state) {
  return {
    board: evaluateBoard(state),
    audit: state.audit || [],
    decisions: state.decisions || [],
    exceptions: state.exceptions || [],
    packs: state.packs || [],
    integration: state.integration || {}
  };
}

resolver.define('getBoard', async () => evaluateBoard(await loadState()));
resolver.define('getState', async () => publicState(await loadState()));
resolver.define('seedDemo', async () => {
  const seed = cloneSeed();
  const saved = await saveState(seed);
  return { saved, ...publicState(seed), note: saved ? 'Seeded fake demo sites in Forge storage.' : 'Storage unavailable, showing seeded fake demo sites.' };
});
resolver.define('syncRecords', async () => {
  const state = await loadState();
  const before = new Map((state.records || []).map(r => [r.id, JSON.stringify(r)]));
  const synced = await syncAtlassianRecords(state);
  const changedRecords = (state.records || []).filter(r => before.get(r.id) !== JSON.stringify(r)).map(r => r.id);
  const stalePacks = [];
  state.packs = (state.packs || []).map(pack => {
    const checked = checkPackStale(state, pack);
    if (checked.stale && !pack.stale) stalePacks.push(pack.siteId);
    return checked;
  });
  appendAudit(state, 'Green Light sync', 'records-synced', state.trial.id, `${synced.note} Changed records: ${changedRecords.join(', ') || 'none'}. Packs marked stale: ${stalePacks.join(', ') || 'none'}.`);
  const saved = await saveState(state);
  return { saved, merged: synced.merged, sources: synced.sources, changedRecords, stalePacks, note: `${synced.note} Changed records: ${changedRecords.join(', ') || 'none'}.${stalePacks.length ? ` Readiness pack marked stale for: ${stalePacks.join(', ')}.` : ''}`, ...publicState(state) };
});
resolver.define('createRealRecordChange', async ({ payload }) => {
  const approvedBy = String(payload?.approvedBy || '').trim();
  if (!approvedBy) return { created: false, note: 'Real Jira record not created. Named human approval is required in the app.' };
  const state = await loadState();
  const result = await createRealRecordChange(state);
  appendAudit(state, approvedBy, 'real-record-change-created', 'kano-12', result.note);
  await saveState(state);
  return result;
});
resolver.define('syncGraph', async () => {
  const state = await loadState();
  const connectionId = state.integration?.graphConnectionId;
  if (!connectionId) {
    return { success: false, note: 'No Teamwork Graph connection yet. In Atlassian Administration open Apps, Sites, your site, Connected apps, Green Light, Connections, then Connect the Green Light readiness connector. Then press this again.' };
  }
  const result = await ingestGraph(connectionId, state);
  appendAudit(state, 'Green Light sync', 'graph-synced', state.trial.id, result.message || `Graph ingest success ${result.success}, rejected ${(result.rejected || []).length}.`);
  await saveState(state);
  return { ...result, note: result.success ? `Teamwork Graph synced ${result.ingested} objects, none rejected. Search Lagos Site 04 readiness.` : `Teamwork Graph sync not clean. ${result.message || `${(result.rejected || []).length} objects rejected.`}` };
});
resolver.define('simulateAmendment', async ({ payload }) => simulateAmendment(await loadState(), payload?.toVersion || 'v5', undefined, { consentVersion: payload?.consentVersion }));
resolver.define('approveRework', async ({ payload }) => {
  const approvedBy = String(payload?.approvedBy || '').trim();
  if (!approvedBy) return { approved: false, note: 'Rework not created. Named human approval is required in the app.' };
  const state = await loadState();
  const simulation = simulateAmendment(state, payload?.toVersion || 'v5', undefined, { consentVersion: payload?.consentVersion });
  const jira = await createJiraReworkTasks(state, simulation.proposedTasks);
  appendAudit(state, approvedBy, 'rework-approved', state.trial.id, `${simulation.proposedTasks.length} proposed tasks, ${jira.created.length} Jira tasks created, ${jira.failures.length} kept proposed.`);
  await saveState(state);
  return { approved: true, approvedBy, simulation, jira, note: jira.ok ? 'Jira rework tasks created.' : 'Some Jira tasks could not be created. Proposed rework remains visible with failure reason.' };
});
resolver.define('preparePack', async ({ payload }) => {
  const state = await loadState();
  const pack = buildReadinessPack(state, payload?.siteId || 'kano-12');
  state.packs = [...(state.packs || []).filter(p => p.id !== pack.id), pack];
  appendAudit(state, payload?.preparedBy || 'Named human in app', 'pack-prepared', pack.siteId, `Fingerprint ${pack.fingerprint}`);
  await saveState(state);
  return pack;
});
resolver.define('publishPack', async ({ payload }) => {
  const state = await loadState();
  const pack = buildReadinessPack(state, payload?.siteId || 'kano-12');
  const published = await publishConfluencePack(state, pack);
  appendAudit(state, payload?.preparedBy || 'Named human in app', 'pack-publish-attempted', pack.siteId, published.note);
  await saveState(state);
  return { pack, ...published };
});
resolver.define('checkPackStale', async ({ payload }) => {
  const state = await loadState();
  const pack = payload?.pack || (state.packs || []).find(p => p.siteId === (payload?.siteId || 'kano-12')) || buildReadinessPack(state, payload?.siteId || 'kano-12');
  return checkPackStale(state, pack);
});
resolver.define('recordDecision', async ({ payload }) => {
  const state = await loadState();
  const pack = payload?.pack || (state.packs || []).find(p => p.siteId === (payload?.siteId || 'kano-12'));
  const result = recordHumanDecision(state, { ...payload, pack });
  if (result.recorded) await saveState(state);
  return result;
});
resolver.define('recordException', async ({ payload }) => {
  const state = await loadState();
  const result = recordException(state, payload || {});
  if (result.recorded) await saveState(state);
  return result;
});
resolver.define('markStaleDemo', async ({ payload }) => {
  const state = await loadState();
  const pack = buildReadinessPack(state, payload?.siteId || 'kano-12');
  const changed = JSON.parse(JSON.stringify(state));
  const record = changed.records.find(r => r.id === (payload?.changedRecordId || 'kano-training'));
  if (record) record.expiryDate = '2026-12-31';
  return checkPackStale(changed, pack);
});

export const handler = resolver.getDefinitions();

function verbatimSite(site) {
  return {
    site: site.name, state: site.state, score: site.score,
    blockerCount: site.blockers, warningCount: site.warnings,
    verbatimLines: site.results.map(r => `${r.severity.toUpperCase()}: ${r.summary} Owner: ${r.owner || 'missing'}. Due: ${r.dueDate || 'missing'}.`),
    instruction: 'State blockerCount and warningCount first, then quote verbatimLines exactly. Do not add items not listed here.'
  };
}

export async function checkSiteReadiness(rawPayload = {}) {
  const payload = actionInputs(rawPayload);
  const board = evaluateBoard(await loadState());
  const site = findSite(board, payload.siteId);
  return site
    ? { advisory: board.advisory, asOfDate: board.asOfDate, exampleData: board.exampleData, ...verbatimSite(site), siteDetail: site }
    : { ...board, verbatim: board.sites.map(verbatimSite) };
}

export async function explainBlockers(rawPayload = {}) {
  const payload = actionInputs(rawPayload);
  const board = evaluateBoard(await loadState());
  if (!payload.siteId) return board;
  const site = findSite(board, payload.siteId);
  if (!site) return { error: 'Site not found. Use lagos-04, abuja-07 or kano-12 in the seeded demo.' };
  return { ...verbatimSite(site), asOfDate: board.asOfDate, exampleData: board.exampleData, scoreBreakdown: site.scoreBreakdown, checks: site.checks, results: site.results, advisory: board.advisory };
}

export async function simulateProtocolChange(rawPayload = {}) {
  const payload = actionInputs(rawPayload);
  return simulateAmendment(await loadState(), payload.toVersion || 'v5', undefined, { consentVersion: payload.consentVersion });
}

export async function prepareReadinessPack(rawPayload = {}) {
  const payload = actionInputs(rawPayload);
  const state = await loadState();
  const board = evaluateBoard(state);
  const site = findSite(board, payload.siteId || 'kano-12');
  if (!site) return { error: 'Site not found. Use lagos-04, abuja-07 or kano-12 in the seeded demo.' };
  return buildReadinessPack(state, site.id);
}

export async function listExpiring(rawPayload = {}) {
  const payload = actionInputs(rawPayload);
  return { beforeDate: payload.beforeDate || '2027-02-15', records: listExpiringRecords(await loadState(), payload.beforeDate || '2027-02-15') };
}

export async function validateGraphConnection(request = {}) {
  const body = request.body || request;
  const sourceName = body.configProperties?.sourceName || body.sourceName;
  if (!sourceName) {
    return { success: false, reasonCode: 'INVALID_CONFIGURATION', message: 'Enter a source name, for example Green Light demo.' };
  }
  return { success: true, message: 'Green Light fake seeded readiness source is reachable.' };
}

export async function ingestGraph(connectionId, existingState) {
  try {
    const { graph } = await import('@forge/teamwork-graph');
    const state = existingState || await loadState();
    const board = evaluateBoard(state);
    const objects = graphObjects(board, state.integration?.siteUrl);
    const response = await graph.setObjects({ connectionId, objects });
    const rejected = response?.results?.rejected || [];
    const accepted = response?.results?.accepted || response?.results?.validObjects || [];
    console.log('Green Light graph setObjects', JSON.stringify({ success: Boolean(response?.success), ingested: objects.length, accepted: accepted.length, rejected: rejected.length, error: response?.error || null }));
    return {
      success: Boolean(response?.success) && rejected.length === 0,
      rejected,
      accepted: accepted.length,
      ingested: objects.length,
      sites: board.sites.length,
      results: objects.length - board.sites.length,
      message: response?.error || undefined
    };
  } catch (error) {
    console.log('Green Light graph setObjects failed', String(error?.message || error));
    return { success: false, message: `Teamwork Graph ingestion failed soft: ${String(error?.message || error)}` };
  }
}

export async function onGraphConnectionChange(request = {}) {
  // Atlassian may wrap the payload in { body: {...} }.
  const body = request.body || request;
  const action = body.action || request.action;
  const connectionId = body.connectionId || body.id || body?.connection?.id || request.connectionId;
  console.log('Green Light graph connection change', JSON.stringify({ action: action || null, hasConnectionId: Boolean(connectionId) }));
  if (action === 'DELETED') {
    // Atlassian removes ingested data itself. Only clear our stored id.
    try {
      const state = await loadState();
      if (state.integration?.graphConnectionId === connectionId) {
        delete state.integration.graphConnectionId;
        await saveState(state);
      }
    } catch { /* fail soft, disconnect still acknowledged */ }
    return { success: true, message: 'Connection deleted. Ingestion stopped.' };
  }
  if (!connectionId) return { success: false, message: 'Missing connectionId, graph ingestion not attempted.' };
  const state = await loadState();
  state.integration = { ...(state.integration || {}), graphConnectionId: connectionId };
  await saveState(state);
  return ingestGraph(connectionId, state);
}
