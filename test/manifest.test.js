import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

const manifest = readFileSync(new URL('../manifest.yml', import.meta.url), 'utf8');
const skill = readFileSync(
  new URL('../skills/site-readiness/SKILL.md', import.meta.url),
  'utf8',
);
const workflow = readFileSync(
  new URL('../.github/workflows/forge-deploy.yml', import.meta.url),
  'utf8',
);

const functionBlock = manifest.split(/^  function:$/m)[1].split(/^resources:$/m)[0];
const functionKeys = [...functionBlock.matchAll(/^    - key: (\S+)$/gm)].map((m) => m[1]);
const functionRefs = [...manifest.matchAll(/^\s+function: (\S+)$/gm)].map((m) => m[1]);

test('function keys fit the 23 character Forge lint limit', () => {
  assert.ok(functionKeys.length > 0);
  for (const key of functionKeys) {
    assert.ok(key.length <= 23, `${key} is ${key.length} characters`);
  }
});

test('every function reference resolves to a declared function key', () => {
  for (const ref of functionRefs) {
    assert.ok(functionKeys.includes(ref), `missing function key ${ref}`);
  }
});

test('graph connector validation sits under formConfiguration', () => {
  assert.match(
    manifest,
    /formConfiguration:\n(?:.*\n)*?          validateConnection:\n            function: validateConnectionFn\n        onConnectionChange:\n          function: onConnectionChangeFn/,
  );
  assert.doesNotMatch(manifest, /^        validateConnection:/m);
});

test('skill documents every dependency tool', () => {
  const tools = [
    'check-site-readiness',
    'explain-blockers',
    'simulate-protocol-change',
    'prepare-readiness-pack',
    'list-expiring-records',
  ];
  const allowed = skill.match(/^allowed-tools: (.+)$/m)[1].split(' ');
  assert.deepEqual(allowed, tools);
  const body = skill.split(/^---$/m)[2];
  for (const tool of tools) {
    assert.ok(body.includes(`\`${tool}\``), `SKILL.md body must document ${tool}`);
    assert.ok(manifest.includes(`- ${tool}`), `manifest must declare ${tool}`);
  }
});

test('rovo agent is a plain record comparison checklist for the human team', () => {
  const agent = manifest.split(/^  rovo:agent:$/m)[1].split(/^  rovo:skill:$/m)[0];
  assert.match(agent, /name: Green Light Records Checklist/);
  assert.match(agent, /record comparison checklist/i);
  assert.match(agent, /human team/i);
  assert.match(agent, /makes every decision/i);
  assert.doesNotMatch(agent, /clinical|enrol|approv|complian|\bsafe\b/i);
  assert.doesNotMatch(skill, /clinical|enrol|approv|complian|\bsafe\b/i);
  for (const action of [
    'check-site-readiness',
    'explain-blockers',
    'simulate-protocol-change',
    'prepare-readiness-pack',
    'list-expiring-records',
  ]) {
    assert.ok(agent.includes(`- ${action}`), `agent must keep action ${action}`);
  }
  assert.doesNotMatch(manifest, /record-human-decision|oldest-blocker/);
  assert.match(agent, /must call a Green Light tool first/);
  assert.match(agent, /I have\s+no tool result/);
  assert.match(agent, /quote each blocker and warning summary verbatim/);
  assert.match(agent, /Recording a decision happens only in the app/);
});

test('workflow is named Forge deploy only', () => {
  assert.match(workflow, /^name: Forge deploy$/m);
  assert.equal(workflow.match(/^name: .*$/m)[0], 'name: Forge deploy');
});

test('icon resources point at non-empty directories and workflow has no patch step', () => {
  assert.match(manifest, /key: icon-light\n    path: static\/icon-light/);
  assert.match(manifest, /key: icon-dark\n    path: static\/icon-dark/);
  assert.doesNotMatch(workflow, /Apply Rovo agent wording fix/);
  assert.match(workflow, /Clean packaging artefacts/);
});

test('all rovo and mcp actions are GET with no required inputs, preview is read only', () => {
  const actions = manifest.split(/^  action:$/m)[1].split(/^  graph:connector:$/m)[0];
  assert.doesNotMatch(actions, /actionVerb: (CREATE|UPDATE|DELETE|TRIGGER)/);
  assert.equal((actions.match(/actionVerb: GET/g) || []).length, 5);
  assert.doesNotMatch(actions, /required: true/);
  assert.match(manifest, /rovo:mcp:[\s\S]*?name: Green Light MCP/);
  assert.match(manifest, /app:\n[\s\S]*?rovo:\n    tag: greenlt/);
  const agentName = manifest.match(/rovo:agent:\n    - key: [^\n]+\n      name: ([^\n]+)/)[1];
  assert.ok(agentName.length <= 30, `agent name ${agentName.length} chars over 30 limit`);
});

test('graph connector admin instructions and demo site workflow route', () => {
  assert.match(manifest, /instructions:\n            - Enter any source name/);
  assert.match(workflow, /install_demo_site/);
  assert.match(workflow, /forge site provision/);
  assert.match(workflow, /--demo-site --product Jira/);
});
