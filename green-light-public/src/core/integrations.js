export const esc = value => String(value ?? '')
  .replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;')
  .replaceAll('"', '&quot;').replaceAll("'", '&#39;');

export async function failSoft(label, fn, fallback = null) {
  try {
    const value = await fn();
    return { ok: true, label, value };
  } catch (error) {
    return { ok: false, label, value: fallback, error: String(error?.message || error), note: `${label} unavailable. Core readiness check continues with seeded or stored records.` };
  }
}

export function jiraRecordJql(projectKey = 'GL') {
  return 'labels = green-light-record ORDER BY updated DESC';
}

export function parseGreenLightSummary(summary = '') {
  const match = String(summary).match(/\[GL:([^:\]]+):([^:\]]+):([^\]]+)\]/);
  return match ? { siteId: match[1], type: match[2], recordId: match[3] } : null;
}

export function mapJiraIssueToRecord(issue) {
  const fields = issue?.fields || {};
  const parsed = parseGreenLightSummary(fields.summary || '');
  if (!parsed) return null;
  const labels = fields.labels || [];
  const labelValue = prefix => labels.find(l => l.startsWith(prefix))?.slice(prefix.length) || null;
  return {
    id: parsed.recordId,
    siteId: parsed.siteId,
    type: parsed.type,
    title: String(fields.summary || parsed.recordId).replace(/\[GL:[^\]]+\]\s*/, ''),
    status: labelValue('gl-status-') || fields.status?.name?.toLowerCase() || null,
    owner: fields.assignee?.displayName || labelValue('gl-owner-') || null,
    dueDate: fields.duedate || labelValue('gl-due-') || null,
    expiryDate: labelValue('gl-expiry-') || null,
    version: labelValue('gl-version-') || null,
    protocolVersion: labelValue('gl-protocol-') || null,
    personId: labelValue('gl-person-') || null,
    task: labelValue('gl-task-')?.replaceAll('-', ' ') || null,
    system: labelValue('gl-system-') || null,
    normalRanges: labels.includes('gl-normal-ranges-present') ? true : labels.includes('gl-normal-ranges-missing') ? false : undefined,
    link: `jira:${issue.key}`,
    source: 'Jira',
    externalId: issue.key,
    updatedAt: fields.updated || null
  };
}

export function mapConfluencePageToRecord(page, siteId = 'lagos-04') {
  const title = page?.title || 'Confluence consent page';
  const version = title.match(/\b(v\d+)\b/i)?.[1]?.toLowerCase() || page?.version?.number && `v${page.version.number}` || null;
  return {
    id: `${siteId.split('-')[0]}-consent-page`,
    siteId,
    type: 'consentPage',
    title,
    version,
    owner: page?.version?.by?.displayName || null,
    dueDate: null,
    link: `confluence:${page?.id || title}`,
    source: 'Confluence',
    externalId: page?.id || null,
    updatedAt: page?.version?.when || null
  };
}

export function mergeSyncedRecords(state, syncedRecords) {
  const clean = (syncedRecords || []).filter(Boolean);
  if (!clean.length) return { state, merged: 0, note: 'No Green Light records found in Jira or Confluence. Stored or seeded records remain in use.' };
  const byId = new Map(state.records.map(r => [r.id, r]));
  for (const record of clean) byId.set(record.id, { ...byId.get(record.id), ...Object.fromEntries(Object.entries(record).filter(([, v]) => v !== null && v !== undefined)) });
  state.records = [...byId.values()];
  return { state, merged: clean.length, note: `Merged ${clean.length} Jira or Confluence records into Green Light state.` };
}

function adfParagraph(text) {
  return { type: 'paragraph', content: [{ type: 'text', text: String(text) }] };
}

export function buildJiraTaskPayload(task, config = {}) {
  return {
    fields: {
      project: { key: config.jiraProjectKey || 'GL' },
      issuetype: { name: config.jiraIssueType || 'Task' },
      summary: `[GL:${task.siteId}:rework:${task.id}] ${task.title}`,
      duedate: task.dueDate || undefined,
      labels: ['green-light-rework', `gl-rule-${task.ruleId}`],
      description: {
        type: 'doc', version: 1,
        content: [
          adfParagraph('Green Light advisory readiness rework. A named human approved this task list in the app.'),
          adfParagraph(`Owner named in evidence: ${task.owner || 'missing'}. Due: ${task.dueDate || 'missing'}.`),
          adfParagraph(`Evidence records: ${(task.evidenceRecordIds || []).join(', ') || 'see Green Light evidence panel'}.`)
        ]
      }
    }
  };
}

export function buildConfluencePackBody(pack) {
  const rows = pack.checks.map(check => {
    const detail = check.failures.length ? check.failures.map(f => esc(f.summary)).join('<br/>') : 'Pass. No mismatch from this check.';
    return `<tr><td>${esc(check.title)}</td><td>${esc(check.status)}</td><td>${detail}</td></tr>`;
  }).join('');
  const evidence = pack.results.length
    ? pack.results.map(r => `<li><strong>${esc(r.severity.toUpperCase())}</strong> ${esc(r.summary)} Owner: ${esc(r.owner || 'missing')}. Next: ${esc(r.nextAction)} Due: ${esc(r.dueDate || 'missing')}.</li>`).join('')
    : '<li>All six checks pass. Ready for human decision.</li>';
  return [
    `<h1>Green Light readiness pack: ${esc(pack.siteName)}</h1>`,
    `<p><strong>Advisory readiness check only.</strong> ${esc(pack.wording)}</p>`,
    `<p>State: <strong>${esc(pack.state)}</strong>. Score: ${pack.score}. Protocol: ${esc(pack.protocolVersion)}. Consent: ${esc(pack.consentVersion)}. Planned start: ${esc(pack.plannedStart)}. Prepared: ${esc(pack.preparedAt)}. Fingerprint: ${esc(pack.fingerprint)}.</p>`,
    `<h2>Six checks</h2><table><tbody><tr><th>Check</th><th>Status</th><th>Evidence</th></tr>${rows}</tbody></table>`,
    `<h2>Blockers and warnings</h2><ul>${evidence}</ul>`,
    '<p>Fake seeded demo data. No patient data. A named human records the decision in Green Light.</p>'
  ].join('');
}

export function buildConfluencePackPayload(pack, config = {}) {
  if (!config.confluenceSpaceId) {
    return { ok: false, error: 'Confluence space ID is not configured. Set integration.confluenceSpaceId after deploy, or copy the pack preview manually.', body: buildConfluencePackBody(pack) };
  }
  return {
    ok: true,
    payload: {
      spaceId: config.confluenceSpaceId,
      status: 'current',
      title: `Green Light readiness pack: ${pack.siteName} ${pack.preparedAt}`,
      body: { representation: 'storage', value: buildConfluencePackBody(pack) }
    }
  };
}

export function graphObjects(board, siteUrl = 'https://your-site.atlassian.net') {
  const now = new Date().toISOString();
  const siteObjects = board.sites.map(site => ({
    schemaVersion: '1.0',
    id: `green-light-site-${site.id}`,
    updateSequenceNumber: Date.now(),
    displayName: `${site.name} readiness: ${site.state}`,
    url: `${siteUrl}/jira/apps`,
    createdAt: now,
    lastUpdatedAt: now,
    permissions: [{ accessControls: [{ principals: [{ type: 'EVERYONE' }] }] }],
    'atlassian:document': {
      type: { category: 'DOCUMENT', mimeType: 'text/plain' },
      content: { mimeType: 'text/plain', text: `${site.name}. State ${site.state}. Score ${site.score}. Blockers ${site.blockers}. Warnings ${site.warnings}. Owner ${site.owner}. Planned start ${site.plannedStart}. Advisory readiness check only, fake seeded data, no patient data.` },
      extractedText: `${site.name} readiness ${site.state} score ${site.score} blockers ${site.blockers} warnings ${site.warnings}`
    }
  }));
  const blockerObjects = board.sites.flatMap(site => site.results.map(result => ({
    schemaVersion: '1.0',
    id: `green-light-result-${result.id.replaceAll(':', '-')}`,
    updateSequenceNumber: Date.now(),
    displayName: `${site.name}: ${result.ruleTitle}`,
    url: `${siteUrl}/jira/apps`,
    createdAt: now,
    lastUpdatedAt: now,
    permissions: [{ accessControls: [{ principals: [{ type: 'EVERYONE' }] }] }],
    'atlassian:document': {
      type: { category: 'DOCUMENT', mimeType: 'text/plain' },
      content: { mimeType: 'text/plain', text: `${site.name}. ${result.severity.toUpperCase()}. ${result.summary} Owner ${result.owner || 'missing'}. Next action ${result.nextAction} Due ${result.dueDate || 'missing'}. Evidence ${result.evidence.map(e => `${e.title} ${e.label} ${e.value}`).join('; ')}.` },
      extractedText: `${site.name} ${result.ruleTitle} ${result.summary}`
    }
  })));
  return [...siteObjects, ...blockerObjects];
}

export function buildRealRecordChangePayload(config = {}) {
  // One real Jira record that changes Kano training expiry. Sync reads it
  // back through the same label mapping as any judge created record, so the
  // board change and stale pack come from a live Jira issue, not a preview.
  return {
    fields: {
      project: { key: config.jiraProjectKey || 'GL' },
      issuetype: { name: config.jiraIssueType || 'Task' },
      summary: '[GL:kano-12:training:kano-training] Protocol training record',
      duedate: '2026-12-20',
      labels: ['green-light-record', 'gl-expiry-2026-12-31', 'gl-protocol-v4', 'gl-person-p-kano-doctor', 'gl-task-medical-assessment'],
      description: {
        type: 'doc', version: 1,
        content: [
          adfParagraph('Green Light real record loop demo. Fake seeded site, fake names only, no patient data.'),
          adfParagraph('This Jira issue sets Kano Site 12 protocol training expiry to 2026-12-31. Press Sync Jira and Confluence records in Green Light. The board should change and any prepared Kano readiness pack should be marked stale.')
        ]
      }
    }
  };
}
