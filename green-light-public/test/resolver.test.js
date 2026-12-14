import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { handler } from '../src/index.js';

const frontend = readFileSync(new URL('../src/frontend/index.jsx', import.meta.url), 'utf8');
const backend = readFileSync(new URL('../src/index.js', import.meta.url), 'utf8');
const invoked = [...frontend.matchAll(/invoke\('([^']+)'/g)].map(m => m[1]);
const directCalls = [...frontend.matchAll(/call\('([^']+)'/g)].map(m => m[1]);
const defined = [...backend.matchAll(/resolver\.define\('([^']+)'/g)].map(m => m[1]);

test('every frontend invoke name has a resolver definition', () => {
  for (const name of [...new Set([...invoked, ...directCalls])]) {
    assert.ok(defined.includes(name), `missing resolver definition ${name}`);
  }
});

test('resolver handler loads and getState returns seeded board', async () => {
  const result = await handler({ call: { functionKey: 'getState', payload: {} }, context: {} });
  assert.equal(result.board.sites.length, 3);
  assert.equal(result.board.sites[0].id, 'lagos-04');
});
