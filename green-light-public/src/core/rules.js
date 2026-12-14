const DAY = 86400000;

// Frozen demo date. Rules never read the wall clock, so scores shown to
// judges in January match the video and Devpost copy exactly.
export const AS_OF_DATE = '2026-12-14';
export const SCORE_LEGEND = 'Score legend: start 100, blocker minus 25, warning minus 10, expired exception minus 15, missing owner minus 10. Advisory sort only, verdict comes from the six rules and evidence.';
export const EXAMPLE_DATA_LABEL = 'Example data: fake seeded dataset of three example sites, fake names only, no patient data.';

export const RULES = [
  { id: 'delegated-training', title: 'Delegated task without matching current training', plain: 'A person is delegated a task, but matching protocol training is missing, expired before planned start, or for another protocol version.' },
  { id: 'ethics-protocol-version', title: 'Ethics approval protocol version mismatch', plain: 'Ethics approval names a different protocol version than the site file.' },
  { id: 'consent-version', title: 'Consent version mismatch', plain: 'Approved consent version and the Confluence consent page version disagree.' },
  { id: 'contract-budget', title: 'Contract signed but budget approval open', plain: 'Contract is signed while budget approval is still open.' },
  { id: 'lab-equipment-expiry', title: 'Lab or equipment readiness expires before planned start', plain: 'Lab certificate, normal ranges, or equipment calibration does not cover planned start with a safety buffer.' },
  { id: 'system-access', title: 'Delegated person missing system access', plain: 'A delegated person lacks active access to the system their task needs.' }
];

const clone = value => JSON.parse(JSON.stringify(value));
const dateMs = value => Date.parse(value);
const daysBetween = (a, b) => Math.round((dateMs(b) - dateMs(a)) / DAY);
const rec = (data, siteId, type) => data.records.find(r => r.siteId === siteId && r.type === type);
const person = (data, id) => data.people.find(p => p.id === id);
const ruleTitle = id => RULES.find(r => r.id === id)?.title || id;

function sourceOf(record) {
  if (!record) return 'missing';
  if (record.source) return record.source;
  if (String(record.link || '').startsWith('confluence:')) return 'Confluence';
  if (String(record.link || '').startsWith('jira:')) return 'Jira';
  return 'Green Light';
}

function evidence(record, label, value) {
  if (!record) {
    return { recordId: null, title: 'Missing record', link: null, owner: null, label, value, source: 'missing', status: 'missing', dueDate: null, expiryDate: null, version: null, updatedAt: null };
  }
  return {
    recordId: record.id,
    title: record.title,
    link: record.link || null,
    owner: record.owner || null,
    label,
    value,
    source: sourceOf(record),
    status: record.status || null,
    dueDate: record.dueDate || null,
    expiryDate: record.expiryDate || null,
    version: record.version || record.protocolVersion || null,
    updatedAt: record.updatedAt || null
  };
}

function exceptionsFor(data, siteId, ruleId, recordIds, now) {
  return (data.exceptions || [])
    .filter(e => e.siteId === siteId && e.ruleId === ruleId)
    .filter(e => !e.recordIds?.length || e.recordIds.some(id => recordIds.includes(id)))
    .map(e => ({ ...e, expired: e.status !== 'active' || dateMs(e.reviewDate) < dateMs(now) }));
}

function makeResult(data, site, ruleId, severity, summary, ev, owner, nextAction, dueDate, now, suffix = '') {
  const recordIds = ev.map(e => e.recordId).filter(Boolean);
  const pastDecisions = exceptionsFor(data, site.id, ruleId, recordIds, now);
  const active = pastDecisions.find(e => !e.expired);
  const effectiveSeverity = active && severity === 'blocker' ? 'warning' : severity;
  return {
    id: `${site.id}:${ruleId}${suffix ? `:${suffix}` : ''}`,
    siteId: site.id,
    siteName: site.name,
    ruleId,
    ruleTitle: ruleTitle(ruleId),
    severity: effectiveSeverity,
    originalSeverity: severity,
    summary,
    evidence: ev,
    owner: owner || null,
    nextAction,
    dueDate: dueDate || null,
    ageBasis: dueDate ? `Due ${dueDate}` : 'No due date recorded',
    pastDecisions,
    exceptionActive: Boolean(active),
    checkedAt: now
  };
}

export function evaluateSite(data, site, now = AS_OF_DATE) {
  const out = [];
  const start = site.plannedStart;

  for (const d of data.records.filter(r => r.siteId === site.id && r.type === 'delegation')) {
    const p = person(data, d.personId);
    const t = data.records.find(r => r.siteId === site.id && r.type === 'training' && r.personId === d.personId && r.task === d.task);
    const wrongProtocol = t && t.protocolVersion && t.protocolVersion !== site.protocolVersion;
    if (!t || dateMs(t.expiryDate) < dateMs(start) || wrongProtocol) {
      const detail = !t ? 'is missing' : wrongProtocol ? `is for protocol ${t.protocolVersion}, site holds ${site.protocolVersion}` : `expires ${t.expiryDate}`;
      out.push(makeResult(data, site, 'delegated-training', 'blocker',
        `${p ? p.name : d.personId} is delegated for ${d.task}, but matching training ${detail} before planned start ${start}.`,
        [evidence(d, 'Delegated task', d.task), evidence(t, 'Training expiry and protocol', t ? `${t.expiryDate || 'no expiry'}, ${t.protocolVersion || 'protocol not recorded'}` : 'missing')],
        t?.owner || d.owner, 'Renew or record matching protocol training for the current protocol version.', t?.dueDate || d.dueDate, now, d.personId));
    }
  }

  const ethics = rec(data, site.id, 'ethics');
  if (!ethics || ethics.protocolVersion !== site.protocolVersion) {
    out.push(makeResult(data, site, 'ethics-protocol-version', 'blocker',
      `Ethics approval names protocol ${ethics ? ethics.protocolVersion : 'missing'}, site file holds protocol ${site.protocolVersion}.`,
      [evidence(ethics, 'Ethics protocol version', ethics?.protocolVersion || 'missing'),
       { recordId: `${site.id}-protocol`, title: 'Site protocol record', link: `jira:${site.id}`, owner: site.owner, label: 'Site protocol version', value: site.protocolVersion, source: 'Jira', status: null, dueDate: null, expiryDate: null, version: site.protocolVersion, updatedAt: null }],
      ethics?.owner || site.owner, 'Record ethics approval for the current protocol version.', ethics?.dueDate, now));
  }

  const ca = rec(data, site.id, 'consentApproved');
  const cp = rec(data, site.id, 'consentPage');
  if (!ca || !cp || ca.version !== cp.version) {
    out.push(makeResult(data, site, 'consent-version', 'blocker',
      `Approved consent is ${ca ? ca.version : 'missing'}, Confluence consent page shows ${cp ? cp.version : 'missing'}.`,
      [evidence(ca, 'Approved consent version', ca?.version || 'missing'), evidence(cp, 'Confluence consent version', cp?.version || 'missing')],
      cp?.owner || ca?.owner, 'Update the consent page or approval so versions match, then recheck.', cp?.dueDate || ca?.dueDate, now));
  }

  const contract = rec(data, site.id, 'contract');
  const budget = rec(data, site.id, 'budget');
  if (contract?.status === 'signed' && budget?.status !== 'approved') {
    const overdue = budget && dateMs(budget.dueDate) < dateMs(now);
    const openDays = contract.signedDate ? daysBetween(contract.signedDate, now) : null;
    out.push(makeResult(data, site, 'contract-budget', overdue ? 'blocker' : 'warning',
      `Contract is signed${openDays !== null ? ` ${openDays} days ago` : ''}, but budget approval is ${budget ? budget.status : 'missing'}${budget ? ` and was due ${budget.dueDate}` : ''}.`,
      [evidence(contract, 'Contract status', contract.status), evidence(budget, 'Budget status', budget?.status || 'missing')],
      budget?.owner || contract.owner, 'Complete budget approval or record a human exception with reason and review date.', budget?.dueDate, now));
  }

  for (const r of data.records.filter(r => r.siteId === site.id && ['lab', 'equipment'].includes(r.type))) {
    const short = daysBetween(r.expiryDate, start);
    const buffer = daysBetween(start, r.expiryDate);
    const missingRanges = r.type === 'lab' && r.normalRanges !== true;
    if (short > 0 || buffer < 30 || missingRanges) {
      const sev = short > 0 || missingRanges ? 'blocker' : 'warning';
      const summary = short > 0
        ? `${r.title} expires ${r.expiryDate}, ${short} days before planned start ${start}.`
        : missingRanges
          ? `${r.title} is present, but normal ranges are missing.`
          : `${r.title} expires ${r.expiryDate}, only ${buffer} days after planned start ${start}.`;
      out.push(makeResult(data, site, 'lab-equipment-expiry', sev, summary,
        [evidence(r, r.type === 'lab' ? 'Lab expiry and normal ranges' : 'Calibration expiry', r.type === 'lab' ? `${r.expiryDate}, normal ranges ${r.normalRanges ? 'present' : 'missing'}` : r.expiryDate),
         { recordId: `${site.id}-start`, title: 'Planned start', link: `jira:${site.id}`, owner: site.owner, label: 'Planned start', value: start, source: 'Jira', status: null, dueDate: null, expiryDate: null, version: null, updatedAt: null }],
        r.owner, 'Renew readiness record, confirm normal ranges where needed, and confirm cover beyond planned start.', r.dueDate, now, r.id));
    }
  }

  for (const d of data.records.filter(r => r.siteId === site.id && r.type === 'delegation')) {
    const p = person(data, d.personId);
    const system = p?.requiredSystem || 'EDC';
    const a = data.records.find(r => r.siteId === site.id && r.type === 'access' && r.personId === d.personId && r.system === system);
    if (!a || a.status !== 'active') {
      out.push(makeResult(data, site, 'system-access', 'blocker',
        `${p ? p.name : d.personId} is delegated for ${d.task}, but ${system} access is ${a ? a.status : 'missing'}.`,
        [evidence(d, 'Delegated task', d.task), evidence(a, 'Access status', a ? a.status : 'missing')],
        a?.owner || d.owner, `Grant ${system} access or remove the delegation.`, a?.dueDate || d.dueDate, now, d.personId));
    }
  }

  return out.sort((a, b) => (a.severity === b.severity ? String(a.dueDate || '9999').localeCompare(String(b.dueDate || '9999')) : a.severity === 'blocker' ? -1 : 1));
}

export function evaluateChecks(data, site, now = AS_OF_DATE) {
  const results = evaluateSite(data, site, now);
  return RULES.map(rule => {
    const failures = results.filter(r => r.ruleId === rule.id);
    return {
      ruleId: rule.id,
      title: rule.title,
      plain: rule.plain,
      status: failures.some(r => r.severity === 'blocker') ? 'blocker' : failures.length ? 'warning' : 'pass',
      failures
    };
  });
}

export function scoreBreakdown(results) {
  const lines = [{ label: 'Start', points: 100 }];
  for (const r of results) {
    if (r.severity === 'blocker') lines.push({ label: `Blocker: ${r.ruleTitle}`, points: -25, resultId: r.id });
    if (r.severity === 'warning') lines.push({ label: `Warning: ${r.ruleTitle}`, points: -10, resultId: r.id });
    if (r.pastDecisions?.some(e => e.expired)) lines.push({ label: `Expired exception: ${r.ruleTitle}`, points: -15, resultId: r.id });
    if (!r.owner) lines.push({ label: `No owner: ${r.ruleTitle}`, points: -10, resultId: r.id });
  }
  const raw = lines.reduce((sum, line) => sum + line.points, 0);
  return { score: Math.max(0, raw), rawScore: raw, lines, note: SCORE_LEGEND };
}

export function readinessScore(results) {
  return scoreBreakdown(results).score;
}

export function evaluateBoard(data, now = AS_OF_DATE) {
  const sites = data.sites.map(site => {
    const results = evaluateSite(data, site, now);
    const checks = evaluateChecks(data, site, now);
    const blockers = results.filter(r => r.severity === 'blocker').length;
    const warnings = results.filter(r => r.severity === 'warning').length;
    const state = blockers ? 'Blocked' : warnings ? 'At risk' : 'Ready for human decision';
    const criticalPath = [...results].sort((a, b) => String(a.dueDate || '9999').localeCompare(String(b.dueDate || '9999')));
    const breakdown = scoreBreakdown(results);
    return {
      ...site,
      state,
      score: breakdown.score,
      scoreBreakdown: breakdown,
      blockers,
      warnings,
      passes: checks.filter(c => c.status === 'pass').length,
      checks,
      results,
      criticalPath,
      oldestBlocker: criticalPath[0] || null,
      records: data.records.filter(r => r.siteId === site.id),
      people: data.people.filter(p => p.siteId === site.id)
    };
  }).sort((a, b) => a.score - b.score || a.plannedStart.localeCompare(b.plannedStart));

  return {
    trial: data.trial,
    asOfDate: now,
    checkedAt: now,
    exampleData: EXAMPLE_DATA_LABEL,
    scoreLegend: SCORE_LEGEND,
    sites,
    summary: {
      totalSites: sites.length,
      blocked: sites.filter(s => s.state === 'Blocked').length,
      atRisk: sites.filter(s => s.state === 'At risk').length,
      readyForHumanDecision: sites.filter(s => s.state === 'Ready for human decision').length,
      blockers: sites.reduce((n, s) => n + s.blockers, 0),
      warnings: sites.reduce((n, s) => n + s.warnings, 0)
    },
    advisory: 'Advisory readiness check only. A named human records the decision in the app.'
  };
}

export function listExpiringRecords(data, beforeDate = '2027-02-15') {
  return data.records
    .filter(r => r.expiryDate && dateMs(r.expiryDate) <= dateMs(beforeDate))
    .map(r => ({ ...r, siteName: data.sites.find(s => s.id === r.siteId)?.name || r.siteId, daysFromCheck: daysBetween(AS_OF_DATE, r.expiryDate) }))
    .sort((a, b) => a.expiryDate.localeCompare(b.expiryDate));
}

export function oldestBlocker(data, now = AS_OF_DATE) {
  const board = evaluateBoard(data, now);
  const all = board.sites.flatMap(s => s.results.map(r => ({ ...r, siteName: s.name })));
  return all.sort((a, b) => String(a.dueDate || '9999').localeCompare(String(b.dueDate || '9999')))[0] || null;
}

export function simulateAmendment(data, toVersion = 'v5', now = AS_OF_DATE, options = {}) {
  const before = evaluateBoard(data, now);
  const changed = clone(data);
  changed.trial.protocolVersion = toVersion;
  if (options.consentVersion) changed.trial.consentVersion = options.consentVersion;
  changed.sites = changed.sites.map(s => ({ ...s, protocolVersion: toVersion }));
  if (options.consentVersion) {
    changed.records = changed.records.map(r => r.type === 'consentApproved' ? { ...r, version: options.consentVersion } : r);
  }
  const after = evaluateBoard(changed, now);
  const beforeIds = new Map(before.sites.flatMap(s => s.results.map(r => [r.id, r])));
  const affected = [];
  for (const site of after.sites) {
    for (const r of site.results) {
      const old = beforeIds.get(r.id);
      const change = !old ? 'new' : old.severity !== r.severity ? 'worsened' : old.summary !== r.summary ? 'changed' : 'unchanged';
      if (change !== 'unchanged') {
        affected.push({ siteId: site.id, siteName: site.name, ruleId: r.ruleId, ruleTitle: r.ruleTitle, severity: r.severity, change, summary: r.summary, owner: r.owner, nextAction: r.nextAction, dueDate: r.dueDate, evidence: r.evidence, pastDecisions: r.pastDecisions });
      }
    }
  }
  const proposedTasks = affected.map((a, i) => ({
    id: `rework-${i + 1}`,
    title: `${a.siteName}: ${a.nextAction}`,
    siteId: a.siteId,
    owner: a.owner,
    dueDate: a.dueDate,
    ruleId: a.ruleId,
    evidenceRecordIds: a.evidence.map(e => e.recordId).filter(Boolean)
  }));
  const counts = { new: 0, worsened: 0, changed: 0 };
  for (const a of affected) counts[a.change] = (counts[a.change] || 0) + 1;
  return {
    affectedCount: affected.length,
    newCount: counts.new,
    worsenedCount: counts.worsened,
    changedCount: counts.changed,
    summaryLine: `Protocol ${data.trial.protocolVersion} to ${toVersion}: ${affected.length} new, worsened or changed checks (${counts.new} new, ${counts.worsened} worsened, ${counts.changed} changed). After the change: ${after.summary.blockers} blockers and ${after.summary.warnings} warnings across ${after.summary.totalSites} sites, ${after.summary.readyForHumanDecision} ready for human decision.`,
    fromVersion: data.trial.protocolVersion,
    toVersion,
    consentVersion: options.consentVersion || data.trial.consentVersion,
    affected,
    proposedTasks,
    beforeSummary: before.summary,
    afterSummary: after.summary,
    note: 'Simulation only. No records changed and no tasks created until a named human approves the list in the app.'
  };
}

function fingerprint(value) {
  const text = JSON.stringify(value);
  let hash = 2166136261;
  for (let i = 0; i < text.length; i++) {
    hash ^= text.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return `gl-${(hash >>> 0).toString(16).padStart(8, '0')}`;
}

export function buildReadinessPack(data, siteId, now = AS_OF_DATE) {
  const board = evaluateBoard(data, now);
  const site = board.sites.find(s => s.id === siteId);
  if (!site) throw new Error(`Unknown site ${siteId}`);
  const records = data.records.filter(r => r.siteId === siteId);
  const snapshot = { siteId, protocolVersion: site.protocolVersion, plannedStart: site.plannedStart, records, results: site.results, checks: site.checks.map(c => ({ ruleId: c.ruleId, status: c.status })) };
  return {
    id: `pack-${siteId}-${now}`,
    siteId,
    siteName: site.name,
    state: site.state,
    score: site.score,
    scoreBreakdown: site.scoreBreakdown,
    protocolVersion: site.protocolVersion,
    consentVersion: data.trial.consentVersion,
    plannedStart: site.plannedStart,
    checks: site.checks,
    results: site.results,
    records,
    people: site.people,
    decision: null,
    stale: false,
    staleReason: null,
    preparedAt: now,
    fingerprint: fingerprint(snapshot),
    snapshot,
    wording: 'Readiness pack for human decision. This pack does not record a decision by itself.'
  };
}

export function checkPackStale(data, pack, now = AS_OF_DATE) {
  const fresh = buildReadinessPack(data, pack.siteId, now);
  const stale = fresh.fingerprint !== pack.fingerprint;
  return {
    ...pack,
    stale,
    staleReason: stale ? 'Linked records or rule results changed after pack preparation. Prepare a fresh pack before human decision.' : null,
    checkedAt: now,
    freshFingerprint: fresh.fingerprint
  };
}

export function markPackStale(pack, changedRecordId) {
  return { ...pack, stale: true, staleReason: `Linked record changed after pack preparation: ${changedRecordId}` };
}

export function appendAudit(state, actor, action, entityId, detail, at = new Date().toISOString()) {
  const event = { id: `audit-${(state.audit || []).length + 1}-${Date.parse(at) || 0}`, at, actor: actor || 'Named human in app', action, entityId, detail };
  state.audit = [...(state.audit || []), event];
  return event;
}

export function recordHumanDecision(state, input, now = AS_OF_DATE) {
  const decidedBy = String(input?.decidedBy || '').trim();
  const decisionText = String(input?.decision || '').trim();
  if (!decidedBy) return { recorded: false, note: 'Decision not recorded. Named human is required.' };
  if (!decisionText) return { recorded: false, note: 'Decision not recorded. Decision text is required.' };
  const pack = input.pack ? checkPackStale(state, input.pack, now) : buildReadinessPack(state, input.siteId, now);
  if (pack.stale) return { recorded: false, pack, note: 'Decision not recorded. Readiness pack is stale after change.' };
  if (pack.state !== 'Ready for human decision') return { recorded: false, pack, note: 'Decision not recorded. Site is not ready for human decision.' };
  const decision = { id: `decision-${(state.decisions || []).length + 1}`, siteId: pack.siteId, siteName: pack.siteName, decision: decisionText, decidedBy, decidedAt: now, packFingerprint: pack.fingerprint, state: 'Human decision recorded' };
  state.decisions = [...(state.decisions || []), decision];
  appendAudit(state, decidedBy, 'human-decision-recorded', pack.siteId, decisionText, `${now}T00:00:00.000Z`);
  return { recorded: true, decision, pack: { ...pack, decision }, note: 'Human decision recorded in app.' };
}

export function recordException(state, input, now = AS_OF_DATE) {
  const acceptedBy = String(input?.acceptedBy || '').trim();
  const reason = String(input?.reason || '').trim();
  if (!acceptedBy || !reason || !input?.siteId || !input?.ruleId || !input?.reviewDate) {
    return { recorded: false, note: 'Exception not recorded. Site, rule, reason, named human and review date are required.' };
  }
  if (dateMs(input.reviewDate) < dateMs(now)) return { recorded: false, note: 'Exception not recorded. Review date is already past.' };
  const exception = {
    id: `exc-${(state.exceptions || []).length + 1}`,
    siteId: input.siteId,
    ruleId: input.ruleId,
    recordIds: input.recordIds || [],
    reason,
    acceptedBy,
    acceptedAt: now,
    reviewDate: input.reviewDate,
    conditions: input.conditions || '',
    status: 'active'
  };
  state.exceptions = [...(state.exceptions || []), exception];
  appendAudit(state, acceptedBy, 'exception-recorded', input.siteId, `${input.ruleId}: ${reason}`, `${now}T00:00:00.000Z`);
  return { recorded: true, exception, board: evaluateBoard(state, now), note: 'Decision memory exception recorded. Expired exception returns the blocker.' };
}
