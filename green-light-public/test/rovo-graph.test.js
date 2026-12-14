import test from 'node:test';
import assert from 'node:assert/strict';
import {
  actionInputs, checkSiteReadiness, explainBlockers, prepareReadinessPack,
  validateGraphConnection, onGraphConnectionChange
} from '../src/index.js';

test('action inputs accept flat, inputs and payload wrappers, drop context', () => {
  assert.deepEqual(actionInputs({ siteId: 'lagos-04', context: { a: 1 } }), { siteId: 'lagos-04' });
  assert.deepEqual(actionInputs({ inputs: { siteId: 'kano-12' } }), { siteId: 'kano-12' });
  assert.deepEqual(actionInputs({ payload: { siteId: 'abuja-07' } }), { siteId: 'abuja-07' });
  assert.deepEqual(actionInputs(null), {});
});

test('mcp tools work with no input and with wrapped input', async () => {
  const all = await checkSiteReadiness({});
  assert.equal(all.sites.length, 3);
  const lagos = await explainBlockers({ inputs: { siteId: 'Lagos Site 04' } });
  assert.equal(lagos.site, 'Lagos Site 04');
  const board = await explainBlockers({});
  assert.equal(board.sites.length, 3);
  const pack = await prepareReadinessPack({});
  assert.equal(pack.siteName, 'Kano Site 12');
});

test('graph validate requires source name with typed reason code', async () => {
  const bad = await validateGraphConnection({ name: 'x', configProperties: {} });
  assert.equal(bad.success, false);
  assert.equal(bad.reasonCode, 'INVALID_CONFIGURATION');
  const good = await validateGraphConnection({ body: { name: 'x', configProperties: { sourceName: 'Green Light demo' } } });
  assert.equal(good.success, true);
});

test('graph deleted connection acknowledged without ingestion, missing id fails plain', async () => {
  const deleted = await onGraphConnectionChange({ body: { action: 'DELETED', connectionId: 'conn-1' } });
  assert.equal(deleted.success, true);
  const missing = await onGraphConnectionChange({ body: { action: 'CREATED' } });
  assert.equal(missing.success, false);
  assert.match(missing.message, /Missing connectionId/);
});
