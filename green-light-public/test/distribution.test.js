import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

const manifest = readFileSync(new URL('../manifest.yml', import.meta.url), 'utf8');
const workflow = readFileSync(
  new URL('../.github/workflows/forge-deploy.yml', import.meta.url),
  'utf8',
);
const doc = readFileSync(
  new URL('../docs/production-distribution.md', import.meta.url),
  'utf8',
);

test('judge link record stays unlicensed, marketplace uses separate record', () => {
  assert.doesNotMatch(manifest, /licensing:\s*\n\s*enabled:\s*true/);
  assert.match(workflow, /Guard judge installation link route/);
  assert.match(workflow, /separate app record for Marketplace/);
  assert.match(doc, /separate app record/i);
  assert.match(doc, /cannot be shared by\s+installation link/);
});

test('workflow can deploy production for sharing, development stays default', () => {
  assert.match(workflow, /environment:\n(?:.*\n)*?        default: development\n        options:\n          - development\n          - production/);
  assert.match(workflow, /install_on_site:/);
  assert.match(workflow, /forge deploy -e "\$ENVIRONMENT"/);
  assert.match(workflow, /forge install -e "\$ENVIRONMENT"/);
  assert.match(workflow, /forge install list -e "\$ENVIRONMENT"/);
  assert.doesNotMatch(workflow, /forge deploy -e development/);
});

test('demo site proof and production sharing cannot mix in one run', () => {
  assert.match(workflow, /install_demo_site is development only/);
  assert.match(workflow, /--demo-site --product Jira/);
});

test('distribution steps say Sharing for judges, clean site test, no link regen after submit', () => {
  assert.match(workflow, /Distribution sharing next steps/);
  assert.match(workflow, /Select Sharing, not Sharing within organization/);
  assert.match(workflow, /forge console --non-interactive/);
  assert.match(doc, /Select Sharing\. Not Sharing within organization/);
  assert.match(doc, /clean site/i);
  assert.match(doc, /never installed/);
  assert.match(doc, /Generating a new link later disables the old/);
  assert.match(doc, /install Jira first then\s+Confluence|install on Jira first, then Confluence/);
  assert.match(doc, /no Forge CLI command/i);
});
