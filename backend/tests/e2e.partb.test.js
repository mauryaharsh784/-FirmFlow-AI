const test = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');
const app = require('../src/app');
const { pool, query } = require('../src/config/db');

let server;
let baseUrl;

async function startTestServer() {
  return new Promise((resolve) => {
    const s = http.createServer(app);
    s.listen(0, '127.0.0.1', () => {
      const addr = s.address();
      resolve({ server: s, url: `http://127.0.0.1:${addr.port}` });
    });
  });
}

async function api(url, path, { method = 'GET', token = null, body = null, headers = {} } = {}) {
  const res = await fetch(`${url}${path}`, {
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
  const started = await startTestServer();
  server = started.server;
  baseUrl = started.url;
});

test.after(async () => {
  if (server) {
    await new Promise((resolve) => server.close(resolve));
  }
  await pool.end();
});

test('E2E Full Module & Persistence Verification (All 11 NCLC Prompts)', async () => {
  // 1. Login all 4 roles
  const superL = await api(baseUrl, '/api/auth/login', { method: 'POST', body: { email: 'superadmin@firmflow.ai', password: 'Demo@12345' } });
  const adminL = await api(baseUrl, '/api/auth/login', { method: 'POST', body: { email: 'admin@apexcloud.in', password: 'Demo@12345' } });
  const mgrL = await api(baseUrl, '/api/auth/login', { method: 'POST', body: { email: 'manager@apexcloud.in', password: 'Demo@12345' } });
  const usrL = await api(baseUrl, '/api/auth/login', { method: 'POST', body: { email: 'user@apexcloud.in', password: 'Demo@12345' } });

  for (const r of [superL, adminL, mgrL, usrL]) assert.equal(r.status, 200);
  const adminToken = adminL.json.data.token;
  const mgrToken = mgrL.json.data.token;
  const usrToken = usrL.json.data.token;

  // 2. Unauthorized API access blocked
  const noAuth = await api(baseUrl, '/api/customers');
  assert.equal(noAuth.status, 401);

  // 3. Customer create & update
  const custCreate = await api(baseUrl, '/api/customers', {
    method: 'POST',
    token: adminToken,
    body: { name: 'E2E Persist Corp', country_code: 'AE', currency_code: 'AED', annual_revenue: 500000 },
  });
  assert.equal(custCreate.status, 201);
  const custId = custCreate.json.data.id;

  const custUpdate = await api(baseUrl, `/api/customers/${custId}`, {
    method: 'PUT',
    token: adminToken,
    body: { name: 'E2E Persist Corp Updated', country_code: 'AE', currency_code: 'AED', annual_revenue: 600000 },
  });
  assert.equal(custUpdate.status, 200);

  // 4. Contact create with DB-driven department dropdown
  const deptDd = await api(baseUrl, '/api/dropdowns?category=department', { token: adminToken });
  assert.ok(deptDd.json.data.length >= 4);
  const deptOpt = deptDd.json.data[0];

  const ctCreate = await api(baseUrl, '/api/contacts', {
    method: 'POST',
    token: adminToken,
    body: { customer_id: custId, first_name: 'E2E', last_name: 'Contact', department: deptOpt.option_label, department_option_id: deptOpt.id },
  });
  assert.equal(ctCreate.status, 201);
  const ctId = ctCreate.json.data.id;

  // 5. Deal create + Visual Sales Pipeline stage change + Multi-currency conversion
  const stagesRes = await api(baseUrl, '/api/pipeline-stages', { token: adminToken });
  const stage1 = stagesRes.json.data[0];
  const stage2 = stagesRes.json.data[1];

  const dealCreate = await api(baseUrl, '/api/deals', {
    method: 'POST',
    token: mgrToken,
    body: { title: 'E2E MultiCurrency Deal', customer_id: custId, contact_id: ctId, stage_id: stage1.id, amount: 1000, currency_code: 'USD' },
  });
  assert.equal(dealCreate.status, 201);
  const dealId = dealCreate.json.data.id;
  assert.equal(Number(dealCreate.json.data.base_amount), 84000); // 1000 USD * 84 INR

  const stageMove = await api(baseUrl, `/api/deals/${dealId}/stage`, {
    method: 'PATCH',
    token: mgrToken,
    body: { stage_id: stage2.id },
  });
  assert.equal(stageMove.status, 200);
  assert.equal(stageMove.json.data.stage_id, stage2.id);

  // 6. Task create + completion
  const taskDd = await api(baseUrl, '/api/dropdowns?categories=task_status,task_priority', { token: usrToken });
  const completedOpt = taskDd.json.data.task_status.find((o) => o.option_value === 'completed');
  const pendingOpt = taskDd.json.data.task_status.find((o) => o.option_value === 'pending');

  const taskCreate = await api(baseUrl, '/api/tasks', {
    method: 'POST',
    token: usrToken,
    body: { title: 'E2E Follow-up Task', entity_type: 'deal', entity_id: dealId, status_option_id: pendingOpt.id },
  });
  assert.equal(taskCreate.status, 201);
  const taskId = taskCreate.json.data.id;

  const taskDone = await api(baseUrl, `/api/tasks/${taskId}`, {
    method: 'PUT',
    token: usrToken,
    body: { title: 'E2E Follow-up Task', status_option_id: completedOpt.id },
  });
  assert.equal(taskDone.status, 200);
  assert.ok(taskDone.json.data.completed_at !== null);

  // 7. Reports & Analytics + Countries/Currencies
  const repRes = await api(baseUrl, '/api/reports/overview', { token: mgrToken });
  assert.equal(repRes.status, 200);
  assert.ok(repRes.json.data.dealsByCurrency.length >= 1);

  const ctryRes = await api(baseUrl, '/api/currencies/countries', { token: usrToken });
  assert.ok(ctryRes.json.data.length >= 5);

  // 8. Contextual help edit & restore
  const origHelp = await api(baseUrl, '/api/help/dashboard', { token: adminToken });
  const editHelp = await api(baseUrl, '/api/help/dashboard', {
    method: 'PUT',
    token: adminToken,
    body: { title: origHelp.json.data.title, summary: origHelp.json.data.summary, content_markdown: origHelp.json.data.content_markdown, tips_json: ['E2E verified tip'] },
  });
  assert.equal(editHelp.status, 200);
  await query('DELETE FROM help_topics WHERE firm_id = ? AND section_key = ?', [adminL.json.data.user.firmId, 'dashboard']);

  // 9. Remaining AI agents verification (BI, Deal Coach, Sales Report, Data Validation)
  const biRun = await api(baseUrl, '/api/ai/agents/business_intelligence_agent/run', { method: 'POST', token: adminToken, body: { params: { focus_area: 'E2E' } } });
  const dcRun = await api(baseUrl, '/api/ai/agents/deal_coach_agent/run', { method: 'POST', token: mgrToken, body: { params: {} } });
  const srRun = await api(baseUrl, '/api/ai/agents/sales_report_agent/run', { method: 'POST', token: mgrToken, body: { params: {} } });
  const dvRun = await api(baseUrl, '/api/ai/agents/data_validation_agent/run', { method: 'POST', token: adminToken, body: { params: {} } });
  for (const ar of [biRun, dcRun, srRun, dvRun]) {
    assert.equal(ar.status, 200);
    assert.ok(ar.json.data.result.text.length > 30);
  }

  // 10. Simulate server restart & verify persistence in MySQL
  await new Promise((resolve) => server.close(resolve));
  const restarted = await startTestServer();
  server = restarted.server;
  baseUrl = restarted.url;

  const afterRestart = await api(baseUrl, `/api/customers/${custId}`, { token: adminToken });
  assert.equal(afterRestart.status, 200);
  assert.equal(afterRestart.json.data.name, 'E2E Persist Corp Updated');

  // Cleanup E2E temporary records
  await query('DELETE FROM tasks WHERE id = ?', [taskId]);
  await query('DELETE FROM deals WHERE id = ?', [dealId]);
  await query('DELETE FROM contacts WHERE id = ?', [ctId]);
  await query('DELETE FROM customers WHERE id = ?', [custId]);
});
