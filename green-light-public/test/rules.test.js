import test from 'node:test';
import assert from 'node:assert/strict';
import { cloneSeed } from '../src/core/data.js';
import { evaluateBoard, evaluateSite, readinessScore, simulateAmendment, buildReadinessPack, markPackStale } from '../src/core/rules.js';

test('board ranks blocked Lagos first, Kano ready', () => {
  const b=evaluateBoard(cloneSeed());
  assert.equal(b.sites[0].id,'lagos-04');
  assert.equal(b.sites.find(s=>s.id==='kano-12').state,'Ready for human decision');
});
test('six rules produce evidence, owner, next action', () => {
  const data=cloneSeed(); const lagos=data.sites[0]; const rs=evaluateSite(data,lagos);
  const ids=new Set(rs.map(r=>r.ruleId));
  for(const id of ['delegated-training','ethics-protocol-version','consent-version','lab-equipment-expiry','system-access']) assert.ok(ids.has(id),id);
  for(const r of rs){ assert.ok(r.evidence.length>=2); assert.ok(r.owner); assert.ok(r.nextAction); }
  const abuja=evaluateSite(data,data.sites[1]);
  assert.ok(abuja.some(r=>r.ruleId==='contract-budget'&&r.severity==='warning'));
});
test('decision memory softens lab warning and shows past decision', () => {
  const data=cloneSeed(); const rs=evaluateSite(data,data.sites[1]);
  const lab=rs.find(r=>r.ruleId==='lab-equipment-expiry');
  assert.equal(lab.severity,'warning'); assert.equal(lab.exceptionActive,true); assert.equal(lab.pastDecisions[0].acceptedBy,'Operations lead');
});
test('score formula transparent', () => {
  assert.equal(readinessScore([{severity:'blocker',owner:'A',pastDecisions:[]},{severity:'warning',owner:null,pastDecisions:[{expired:true}]}]),40);
});
test('amendment v5 breaks ethics across sites, creates no tasks by itself', () => {
  const s=simulateAmendment(cloneSeed(),'v5');
  assert.equal(s.affected.filter(a=>a.ruleId==='ethics-protocol-version').length,3);
  assert.match(s.note,/no tasks created/i);
});
test('readiness pack and stale marker', () => {
  const p=buildReadinessPack(cloneSeed(),'kano-12');
  assert.equal(p.state,'Ready for human decision'); assert.equal(p.decision,null);
  assert.equal(markPackStale(p,'kano-training').stale,true);
});
test('wording guard in pack', () => {
  const p=buildReadinessPack(cloneSeed(),'kano-12');
  assert.doesNotMatch(JSON.stringify(p),/safe to enrol|compliant/i);
});
