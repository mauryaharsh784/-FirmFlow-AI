const test = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');
const app = require('../src/app');
const { pool, query } = require('../src/config/db');

let server;
let baseUrl;

async function api(path, { method = 'GET', token = null, body = null, headers = {} } = {}) {
  const res = await fetch(`${baseUrl}${path}`, {
    method,
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...headers,
    },
    body: body ? JSON.stringify(body) : undefined,
  });
  const json = await res.json();
  return { status: res.status, json };
}

test.before(async () => {
  await new Promise((resolve) => {
    server = http.createServer(app);
    server.listen(0, '127.0.0.1', () => {
      const addr = server.address();
      baseUrl = `http://127.0.0.1:${addr.port}`;
      resolve();
    });
  });
});

test.after(async () => {
  if (server) {
    await new Promise((resolve) => server.close(resolve));
  }
  await pool.end();
});

test('Health check connects to MySQL firmflow_ai', async () => {
  const { status, json } = await api('/api/health');
  assert.equal(status, 200);
  assert.equal(json.success, true);
  assert.equal(json.database, 'connected');
});

test('4-role RBAC, tenant isolation, CRM CRUD, FX conversion, Lead Conversion, Dropdowns & Help', async () => {
  const superLogin = await api('/api/auth/login', { method: 'POST', body: { email: 'superadmin@firmflow.ai', password: 'Demo@12345' } });
  const adminLogin = await api('/api/auth/login', { method: 'POST', body: { email: 'admin@apexcloud.in', password: 'Demo@12345' } });
  const mgrLogin = await api('/api/auth/login', { method: 'POST', body: { email: 'manager@northstar.us', password: 'Demo@12345' } });
  const userLogin = await api('/api/auth/login', { method: 'POST', body: { email: 'user@apexcloud.in', password: 'Demo@12345' } });

  assert.equal(superLogin.status, 200);
  assert.equal(adminLogin.status, 200);
  assert.equal(mgrLogin.status, 200);
  assert.equal(userLogin.status, 200);

  const superToken = superLogin.json.data.token;
  const adminToken = adminLogin.json.data.token;
  const northstarMgrToken = mgrLogin.json.data.token;
  const teamUserToken = userLogin.json.data.token;
  const apexFirmId = adminLogin.json.data.user.firmId;

  // Cross-tenant blocked
  const crossTenant = await api('/api/customers', { token: northstarMgrToken, headers: { 'x-firm-id': String(apexFirmId) } });
  assert.equal(crossTenant.status, 403);

  // Team User blocked from Firm Management
  const firmsAttempt = await api('/api/firms', { token: teamUserToken });
  assert.equal(firmsAttempt.status, 403);

  // Privilege escalation blocked
  const escAttempt = await api('/api/users', {
    method: 'POST',
    token: adminToken,
    body: { full_name: 'Escalation Test', email: 'bad@test.local', password: 'Password@123', role: 'super_app_admin' },
  });
  assert.equal(escAttempt.status, 403);

  // Super Admin lists 3+ firms
  const firmsList = await api('/api/firms', { token: superToken });
  assert.equal(firmsList.status, 200);
  assert.ok(firmsList.json.data.length >= 3);

  // System-locked dropdown category protection (Prompt 11)
  const lockedOptAttempt = await api('/api/dropdowns/options', {
    method: 'POST',
    token: adminToken,
    body: { category_key: 'system_role', option_label: 'Fake Root' },
  });
  assert.equal(lockedOptAttempt.status, 403);

  // Create & toggle a firm-specific dropdown option
  const ddCreate = await api('/api/dropdowns/options', {
    method: 'POST',
    token: adminToken,
    body: { category_key: 'lead_source', option_label: 'Temp Integration Source' },
  });
  assert.equal(ddCreate.status, 201);
  const ddOptId = ddCreate.json.data.id;
  const ddToggle = await api(`/api/dropdowns/options/${ddOptId}/toggle`, { method: 'PATCH', token: adminToken });
  assert.equal(ddToggle.status, 200);
  assert.equal(ddToggle.json.data.is_active, false);
  await query('DELETE FROM dropdown_options WHERE id = ?', [ddOptId]);

  // Contextual Help check
  const help = await api('/api/help/ai_agents', { token: teamUserToken });
  assert.equal(help.status, 200);
  assert.equal(help.json.data.section_key, 'ai_agents');

  // Create Lead -> Convert Atomically -> Clean up created artifacts
  const leadRes = await api('/api/leads', {
    method: 'POST',
    token: adminToken,
    body: { first_name: 'Smoke', last_name: 'Lead', company_name: 'SmokeTest Corp', country_code: 'GB', currency_code: 'GBP', estimated_value: 1000 },
  });
  assert.equal(leadRes.status, 201);
  const leadId = leadRes.json.data.id;
  assert.ok(Number(leadRes.json.data.base_estimated_value) > 1000); // GBP -> INR converted

  const convRes = await api(`/api/leads/${leadId}/convert`, {
    method: 'POST',
    token: adminToken,
    body: { create_deal: true, deal_title: 'Smoke Converted Deal', deal_amount: 1000, deal_currency_code: 'GBP' },
  });
  assert.equal(convRes.status, 200);
  const { customerId, contactId, dealId } = convRes.json.data;
  assert.ok(customerId && contactId && dealId);

  // Cleanup smoke CRM records
  await query('DELETE FROM leads WHERE id = ?', [leadId]);
  await query('DELETE FROM deals WHERE id = ?', [dealId]);
  await query('DELETE FROM contacts WHERE id = ?', [contactId]);
  await query('DELETE FROM customers WHERE id = ?', [customerId]);
});

test('Part B: AI API Keys (encryption & masking), Failover, 8 AI Agents RBAC & Task Approval Gate', async () => {
  const adminLogin = await api('/api/auth/login', { method: 'POST', body: { email: 'admin@apexcloud.in', password: 'Demo@12345' } });
  const mgrLogin = await api('/api/auth/login', { method: 'POST', body: { email: 'manager@apexcloud.in', password: 'Demo@12345' } });
  const userLogin = await api('/api/auth/login', { method: 'POST', body: { email: 'user@apexcloud.in', password: 'Demo@12345' } });

  const adminToken = adminLogin.json.data.token;
  const mgrToken = mgrLogin.json.data.token;
  const userToken = userLogin.json.data.token;

  // 1. Add masked AI key + test connectivity + delete
  const addKey = await api('/api/ai/keys', {
    method: 'POST',
    token: adminToken,
    body: {
      provider: 'local_sandbox',
      key_label: 'Smoke Sandbox Key',
      api_key: 'sbx-secret-key-9999',
      model_default: 'firmflow-sandbox-llm-v1',
      priority_order: 3,
      monthly_token_limit: 50000,
    },
  });
  assert.equal(addKey.status, 201);
  assert.equal(addKey.json.data.key_masked, 'sbx-s...9999');
  assert.equal(addKey.json.data.encrypted_key_ciphertext, undefined);

  const testConn = await api(`/api/ai/keys/${addKey.json.data.id}/test`, { method: 'POST', token: adminToken });
  assert.equal(testConn.status, 200);
  assert.equal(testConn.json.data.connected, true);

  await api(`/api/ai/keys/${addKey.json.data.id}`, { method: 'DELETE', token: adminToken });

  // 2. Role restriction: team_user cannot run Business Intelligence Agent
  const deniedBi = await api('/api/ai/agents/business_intelligence_agent/run', {
    method: 'POST',
    token: userToken,
    body: { params: {} },
  });
  assert.equal(deniedBi.status, 403);

  // 3. Team user runs Email Drafting Agent & saves draft
  const emailRun = await api('/api/ai/agents/email_drafting_agent/run', {
    method: 'POST',
    token: userToken,
    body: { params: { tone: 'Executive & Consultative', goal: 'confirm demo' } },
  });
  assert.equal(emailRun.status, 200);
  assert.equal(emailRun.json.data.result.isSandbox, true);

  const draftSave = await api('/api/ai/drafts', {
    method: 'POST',
    token: userToken,
    body: { subject: 'Smoke Test Draft', body: emailRun.json.data.result.text, is_sandbox: true },
  });
  assert.equal(draftSave.status, 201);
  await api(`/api/ai/drafts/${draftSave.json.data.id}`, { method: 'DELETE', token: userToken });

  // 4. Manager runs Lead Scoring Agent with simulated primary 429 failover -> verifies ai_failover_events
  const failRun = await api('/api/ai/agents/lead_scoring_agent/run', {
    method: 'POST',
    token: mgrToken,
    body: { params: {}, simulatePrimaryFailure: true },
  });
  assert.equal(failRun.status, 200);
  assert.equal(failRun.json.data.result.failoverOccurred, true);

  const failEvents = await api('/api/ai/failover-events', { token: adminToken });
  assert.equal(failEvents.status, 200);
  assert.ok(failEvents.json.data.length >= 1);

  // 5. Manager runs Task Automation Agent -> pending_approval -> approve -> creates tasks in MySQL
  const taskAgentRun = await api('/api/ai/agents/task_automation_agent/run', {
    method: 'POST',
    token: mgrToken,
    body: { params: { objective: 'Smoke test task plan' } },
  });
  assert.equal(taskAgentRun.status, 200);
  const execLogId = taskAgentRun.json.data.execution.id;
  assert.equal(taskAgentRun.json.data.execution.approval_status, 'pending_approval');

  const approveRes = await api(`/api/ai/agents/executions/${execLogId}/approve-tasks`, {
    method: 'POST',
    token: mgrToken,
  });
  assert.equal(approveRes.status, 200);
  assert.ok(approveRes.json.data.createdTaskIds.length >= 1);

  // Cleanup approved smoke tasks
  for (const tid of approveRes.json.data.createdTaskIds) {
    await query('DELETE FROM tasks WHERE id = ?', [tid]);
  }

  // 6. Firm Admin runs Marketing Image Agent -> returns SVG sandbox image
  const imgRun = await api('/api/ai/agents/marketing_image_agent/run', {
    method: 'POST',
    token: adminToken,
    body: { params: { campaign_theme: 'Q4 Cloud Growth', style: 'Minimalist SaaS Gradient' } },
  });
  assert.equal(imgRun.status, 200);
  assert.ok(String(imgRun.json.data.result.imageUrl).startsWith('data:image/svg+xml;base64,'));
});
