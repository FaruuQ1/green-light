import {
  failSoft, jiraRecordJql, mapJiraIssueToRecord, mapConfluencePageToRecord,
  mergeSyncedRecords, buildJiraTaskPayload, buildConfluencePackPayload, buildRealRecordChangePayload
} from '../core/integrations.js';

async function forgeApi() {
  return import('@forge/api');
}

async function readJson(response, label) {
  const text = await response.text();
  let body = null;
  try { body = text ? JSON.parse(text) : null; } catch { body = { text }; }
  if (!response.ok) throw new Error(`${label} failed with HTTP ${response.status}: ${JSON.stringify(body).slice(0, 500)}`);
  return body;
}

async function resolveJiraProjectKey(state) {
  const config = state.integration || {};
  if (config.jiraProjectKeyResolved) return config.jiraProjectKey;
  const found = await failSoft('Jira project discovery', async () => {
    const { asUser, assumeTrustedRoute } = await forgeApi();
    const response = await asUser().requestJira(assumeTrustedRoute('/rest/api/3/project/search?maxResults=50'), { headers: { Accept: 'application/json' } });
    const body = await readJson(response, 'Jira project discovery');
    const projects = body.values || body || [];
    const preferred = projects.find(p => p.key === (config.jiraProjectKey || 'GL')) || projects[0];
    return preferred?.key || null;
  }, null);
  if (found.ok && found.value) {
    state.integration = { ...config, jiraProjectKey: found.value, jiraProjectKeyResolved: true };
    return found.value;
  }
  return config.jiraProjectKey || 'GL';
}

async function resolveConfluenceSpaceId(state) {
  const config = state.integration || {};
  if (config.confluenceSpaceId) return config.confluenceSpaceId;
  const found = await failSoft('Confluence space discovery', async () => {
    const { asUser, assumeTrustedRoute } = await forgeApi();
    const response = await asUser().requestConfluence(assumeTrustedRoute('/wiki/api/v2/spaces?limit=25'), { headers: { Accept: 'application/json' } });
    const body = await readJson(response, 'Confluence space discovery');
    const spaces = body.results || [];
    const preferred = spaces.find(s => s.key === (config.confluenceSpaceKey || 'GL')) || spaces[0];
    return preferred?.id ? String(preferred.id) : null;
  }, null);
  if (found.ok && found.value) {
    state.integration = { ...(state.integration || {}), confluenceSpaceId: found.value };
    return found.value;
  }
  return '';
}

export async function createRealRecordChange(state) {
  const projectKey = await resolveJiraProjectKey(state);
  const result = await failSoft('Jira real record change', async () => {
    const { asUser, assumeTrustedRoute } = await forgeApi();
    const response = await asUser().requestJira(assumeTrustedRoute('/rest/api/3/issue'), {
      method: 'POST',
      headers: { Accept: 'application/json', 'Content-Type': 'application/json' },
      body: JSON.stringify(buildRealRecordChangePayload({ ...(state.integration || {}), jiraProjectKey: projectKey }))
    });
    return readJson(response, 'Jira real record change');
  });
  return result.ok
    ? { created: true, key: result.value.key, id: result.value.id, note: `Real Jira record created: ${result.value.key} sets Kano training expiry 2026-12-31. Now press Sync Jira and Confluence records. Board should change and prepared Kano pack should go stale.` }
    : { created: false, error: result.error, note: `Real Jira record could not be created. ${result.error}. Create a Jira issue manually with summary [GL:kano-12:training:kano-training] Protocol training record and labels green-light-record gl-expiry-2026-12-31 gl-protocol-v4 gl-person-p-kano-doctor gl-task-medical-assessment, then sync.` };
}

export async function syncAtlassianRecords(state) {
  const config = state.integration || {};
  const jira = await failSoft('Jira record sync', async () => {
    const { asUser, assumeTrustedRoute } = await forgeApi();
    const jql = encodeURIComponent(jiraRecordJql(config.jiraProjectKey || 'GL'));
    const response = await asUser().requestJira(assumeTrustedRoute(`/rest/api/3/search/jql?jql=${jql}&maxResults=100&fields=summary,status,assignee,duedate,labels,updated`), {
      headers: { Accept: 'application/json' }
    });
    const body = await readJson(response, 'Jira record sync');
    return (body.issues || []).map(mapJiraIssueToRecord).filter(Boolean);
  }, []);

  const confluence = await failSoft('Confluence consent sync', async () => {
    const { asUser, assumeTrustedRoute } = await forgeApi();
    const cql = encodeURIComponent('type=page AND label="green-light-consent"');
    const response = await asUser().requestConfluence(assumeTrustedRoute(`/wiki/rest/api/content/search?cql=${cql}&limit=25&expand=version`), {
      headers: { Accept: 'application/json' }
    });
    const body = await readJson(response, 'Confluence consent sync');
    return (body.results || []).map(page => {
      const siteId = page.title?.toLowerCase().includes('abuja') ? 'abuja-07' : page.title?.toLowerCase().includes('kano') ? 'kano-12' : 'lagos-04';
      return mapConfluencePageToRecord(page, siteId);
    });
  }, []);

  const merged = mergeSyncedRecords(state, [...(jira.value || []), ...(confluence.value || [])]);
  return {
    ...merged,
    sources: [
      { label: jira.label, ok: jira.ok, count: jira.value?.length || 0, error: jira.error || null },
      { label: confluence.label, ok: confluence.ok, count: confluence.value?.length || 0, error: confluence.error || null }
    ]
  };
}

export async function createJiraReworkTasks(state, tasks) {
  const projectKey = await resolveJiraProjectKey(state);
  const config = { ...(state.integration || {}), jiraProjectKey: projectKey };
  const created = [];
  const failures = [];
  for (const task of tasks || []) {
    const result = await failSoft(`Jira rework task ${task.id}`, async () => {
      const { asUser, assumeTrustedRoute } = await forgeApi();
      const response = await asUser().requestJira(assumeTrustedRoute('/rest/api/3/issue'), {
        method: 'POST',
        headers: { Accept: 'application/json', 'Content-Type': 'application/json' },
        body: JSON.stringify(buildJiraTaskPayload(task, config))
      });
      return readJson(response, 'Jira rework task create');
    });
    if (result.ok) created.push({ taskId: task.id, key: result.value.key, id: result.value.id, self: result.value.self });
    else failures.push({ taskId: task.id, title: task.title, error: result.error, note: 'Task kept as proposed rework in Green Light. Create it manually in Jira or fix project and issue type config.' });
  }
  return { created, failures, ok: failures.length === 0 };
}

export async function publishConfluencePack(state, pack) {
  await resolveConfluenceSpaceId(state);
  const built = buildConfluencePackPayload(pack, state.integration || {});
  if (!built.ok) return { published: false, error: built.error, body: built.body, note: 'Pack preview is ready. Confluence publish needs a configured space ID after deploy.' };
  const result = await failSoft('Confluence readiness pack publish', async () => {
    const { asUser, assumeTrustedRoute } = await forgeApi();
    const response = await asUser().requestConfluence(assumeTrustedRoute('/wiki/api/v2/pages'), {
      method: 'POST',
      headers: { Accept: 'application/json', 'Content-Type': 'application/json' },
      body: JSON.stringify(built.payload)
    });
    return readJson(response, 'Confluence readiness pack publish');
  });
  return result.ok
    ? { published: true, page: result.value, note: 'Readiness pack published to Confluence. Human decision still recorded in Green Light.' }
    : { published: false, error: result.error, body: built.payload.body.value, note: result.note };
}
