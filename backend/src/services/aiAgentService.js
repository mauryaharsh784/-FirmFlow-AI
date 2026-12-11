const { query, getConnection } = require('../config/db');
const { executeTask } = require('./aiOrchestrator');
const { logActivity } = require('./activityLogger');

async function buildFirmCrmContext(agentKey, firmId, user, params = {}) {
  let firmName = 'Platform Overview (All Firms)';
  let baseCurrency = 'USD';

  if (firmId) {
    const [f] = await query('SELECT id, name, base_currency_code, country_code FROM firms WHERE id = ? LIMIT 1', [firmId]);
    if (f) {
      firmName = f.name;
      baseCurrency = f.base_currency_code;
    }
  }

  // Platform-level summary for Super App Admin when no firm is selected
  if (!firmId) {
    const firms = await query(
      `SELECT f.id, f.name, f.country_code, f.base_currency_code,
              (SELECT COUNT(*) FROM customers c WHERE c.firm_id = f.id) AS customers_count,
              (SELECT COUNT(*) FROM leads l WHERE l.firm_id = f.id AND l.is_converted = 0) AS active_leads,
              (SELECT COALESCE(SUM(d.base_amount),0) FROM deals d WHERE d.firm_id = f.id AND d.status='open') AS open_pipeline_base,
              (SELECT COALESCE(SUM(d.base_amount),0) FROM deals d WHERE d.firm_id = f.id AND d.status='won') AS won_revenue_base
       FROM firms f WHERE f.is_active = 1`
    );
    return {
      firmName,
      baseCurrency,
      snapshot: { agentKey, firms, baseCurrency },
      promptContext: `Platform Firms Summary (each firm aggregates in its own base_currency_code):\n${JSON.stringify(firms, null, 2)}`,
      suggestedTasks: [],
    };
  }

  // Strictly tenant-isolated MySQL queries (firm_id = ?)
  const [custStats] = await query('SELECT COUNT(*) AS cnt FROM customers WHERE firm_id = ?', [firmId]);
  const [dealStats] = await query(
    `SELECT COUNT(*) AS totalDeals,
            SUM(CASE WHEN status='open' THEN 1 ELSE 0 END) AS openDealsCount,
            SUM(CASE WHEN status='won' THEN 1 ELSE 0 END) AS wonDealsCount,
            COALESCE(SUM(CASE WHEN status='open' THEN base_amount ELSE 0 END), 0) AS openPipelineBase,
            COALESCE(SUM(CASE WHEN status='won' THEN base_amount ELSE 0 END), 0) AS wonRevenueBase
     FROM deals WHERE firm_id = ?`,
    [firmId]
  );
  const [overdueStats] = await query(
    `SELECT COUNT(*) AS cnt FROM tasks WHERE firm_id = ? AND completed_at IS NULL AND due_date < NOW()`,
    [firmId]
  );

  const openDeals = await query(
    `SELECT d.id, d.title, d.base_amount, d.currency_code, d.amount, d.expected_close_date, d.probability_pct,
            ps.name AS stage_name, c.name AS customer_name, u.full_name AS owner_name
     FROM deals d
     LEFT JOIN pipeline_stages ps ON d.stage_id = ps.id
     LEFT JOIN customers c ON d.customer_id = c.id
     LEFT JOIN users u ON d.owner_id = u.id
     WHERE d.firm_id = ? AND d.status = 'open'
     ORDER BY d.base_amount DESC LIMIT 12`,
    [firmId]
  );

  const activeLeads = await query(
    `SELECT l.id, l.first_name, l.last_name, l.company_name, l.email, l.phone, l.country_code,
            l.currency_code, l.estimated_value, l.base_estimated_value,
            st.option_label AS status_label, src.option_label AS source_label, pr.option_label AS priority_label
     FROM leads l
     LEFT JOIN dropdown_options st ON l.status_option_id = st.id
     LEFT JOIN dropdown_options src ON l.source_option_id = src.id
     LEFT JOIN dropdown_options pr ON l.priority_option_id = pr.id
     WHERE l.firm_id = ? AND l.is_converted = 0
     ORDER BY l.base_estimated_value DESC LIMIT 12`,
    [firmId]
  );

  const snapshot = {
    agentKey,
    baseCurrency,
    customersCount: custStats.cnt,
    activeLeadsCount: activeLeads.length,
    openDealsCount: dealStats.openDealsCount || 0,
    wonDealsCount: dealStats.wonDealsCount || 0,
    openPipelineFormatted: `${Number(dealStats.openPipelineBase || 0).toLocaleString()} ${baseCurrency}`,
    wonRevenueFormatted: `${Number(dealStats.wonRevenueBase || 0).toLocaleString()} ${baseCurrency}`,
    overdueTasksCount: overdueStats.cnt || 0,
    leads: params.lead_id ? activeLeads.filter((l) => l.id === Number(params.lead_id)) : activeLeads,
    stalledDeals: openDeals.filter((d) => !d.expected_close_date || new Date(d.expected_close_date) < new Date()),
    targetName: params.target_name || activeLeads[0]?.first_name || 'Customer',
    goal: params.goal || 'schedule a follow-up strategy session',
    senderName: user.fullName,
  };

  let extraContext = '';
  let suggestedTasks = [];

  if (agentKey === 'data_validation_agent') {
    const dupCust = await query(
      `SELECT name, COUNT(*) AS cnt FROM customers WHERE firm_id = ? GROUP BY name HAVING cnt > 1`,
      [firmId]
    );
    const dupLeads = await query(
      `SELECT email, COUNT(*) AS cnt FROM leads WHERE firm_id = ? AND email IS NOT NULL GROUP BY email HAVING cnt > 1`,
      [firmId]
    );
    const [missingCust] = await query(
      `SELECT COUNT(*) AS cnt FROM customers WHERE firm_id = ? AND (email IS NULL OR email = '' OR website IS NULL OR website = '')`,
      [firmId]
    );
    const [missingClose] = await query(
      `SELECT COUNT(*) AS cnt FROM deals WHERE firm_id = ? AND status = 'open' AND expected_close_date IS NULL`,
      [firmId]
    );
    snapshot.duplicateCustomersCount = dupCust.length;
    snapshot.duplicateLeadsCount = dupLeads.length;
    snapshot.missingCustomerContactInfo = missingCust.cnt;
    snapshot.dealsMissingCloseDate = missingClose.cnt;
    extraContext = `Data Quality Metrics: duplicateCustomers=${dupCust.length}, duplicateLeads=${dupLeads.length}, missingCustomerContactInfo=${missingCust.cnt}, openDealsMissingCloseDate=${missingClose.cnt}`;
  }

  if (agentKey === 'task_automation_agent') {
    const teamUsers = await query(
      `SELECT id, full_name, role FROM users WHERE firm_id = ? AND is_active = 1`,
      [firmId]
    );
    const topDeals = openDeals.slice(0, 3);
    suggestedTasks = topDeals.map((d, idx) => ({
      title: `Follow up on ${d.title}`,
      description: `Review ${d.stage_name} milestones with ${d.customer_name || 'account'} (${d.base_amount} ${baseCurrency}).`,
      priority: idx === 0 ? 'urgent' : 'high',
      due_days: idx + 1,
      entity_type: 'deal',
      entity_id: d.id,
      recommended_assignee_id: teamUsers[idx % Math.max(1, teamUsers.length)]?.id || user.id,
    }));
    if (suggestedTasks.length === 0 && activeLeads.length > 0) {
      suggestedTasks = activeLeads.slice(0, 2).map((l, idx) => ({
        title: `Qualify lead: ${l.first_name} ${l.last_name}`,
        description: `Outbound qualification call for ${l.company_name || 'prospect'}.`,
        priority: 'high',
        due_days: idx + 1,
        entity_type: 'lead',
        entity_id: l.id,
        recommended_assignee_id: user.id,
      }));
    }
    snapshot.suggestedTasks = suggestedTasks;
    extraContext = `Team Members: ${JSON.stringify(teamUsers)}\nProposed Task Candidates: ${JSON.stringify(suggestedTasks)}`;
  }

  const promptContext = [
    `Firm Workspace: ${firmName} (Base Currency: ${baseCurrency})`,
    `KPIs: Customers=${custStats.cnt}, ActiveLeads=${activeLeads.length}, OpenDeals=${dealStats.openDealsCount || 0}, OpenPipelineBase=${dealStats.openPipelineBase || 0} ${baseCurrency}, WonRevenueBase=${dealStats.wonRevenueBase || 0} ${baseCurrency}, OverdueTasks=${overdueStats.cnt || 0}`,
    `Top Open Deals: ${JSON.stringify(openDeals.slice(0, 6))}`,
    `Top Unconverted Leads: ${JSON.stringify(snapshot.leads.slice(0, 6))}`,
    extraContext,
  ]
    .filter(Boolean)
    .join('\n\n');

  return { firmName, baseCurrency, snapshot, promptContext, suggestedTasks };
}

async function runAgent({ agentKey, firmId, user, params = {}, simulatePrimaryFailure = false, ipAddress = null }) {
  const start = Date.now();
  const agents = await query('SELECT * FROM ai_agents WHERE agent_key = ? AND is_active = 1 LIMIT 1', [agentKey]);
  if (!agents.length) {
    throw Object.assign(new Error(`AI Agent "${agentKey}" not found or inactive`), { statusCode: 404 });
  }
  const agent = agents[0];

  const supportedRoles = Array.isArray(agent.supported_roles_json)
    ? agent.supported_roles_json
    : JSON.parse(agent.supported_roles_json || `["${agent.target_role}"]`);

  if (!supportedRoles.includes(user.role)) {
    throw Object.assign(
      new Error(`Role "${user.role}" is not authorized to execute "${agent.name}". Allowed: ${supportedRoles.join(', ')}`),
      { statusCode: 403 }
    );
  }

  if (!firmId && user.role !== 'super_app_admin') {
    throw Object.assign(new Error('Tenant firm context is required'), { statusCode: 403 });
  }

  if (!firmId && !['business_intelligence_agent', 'sales_report_agent'].includes(agentKey)) {
    throw Object.assign(new Error('Please select a target firm in the top header before running this firm-level agent'), { statusCode: 400 });
  }

  const { firmName, snapshot, promptContext, suggestedTasks } = await buildFirmCrmContext(agentKey, firmId, user, params);
  const userPrompt =
    agent.task_type === 'image_generation'
      ? `${params.campaign_theme || 'Enterprise CRM Innovation'} in ${params.style || 'Minimalist SaaS Gradient'} style for ${firmName}`
      : `User Parameters: ${JSON.stringify(params)}\n\nAuthorized CRM Data:\n${promptContext}`;

  let result;
  try {
    result = await executeTask({
      firmId,
      userId: user.id,
      taskType: agent.task_type,
      systemPrompt: agent.system_prompt_template,
      userPrompt,
      firmName,
      crmSnapshot: snapshot,
      simulatePrimaryFailure,
    });
  } catch (err) {
    const latency = Date.now() - start;
    await query(
      `INSERT INTO ai_execution_logs (firm_id, user_id, agent_id, task_type, input_params_json, status, error_message, latency_ms)
       VALUES (?, ?, ?, ?, ?, 'error', ?, ?)`,
      [firmId, user.id, agent.id, agent.task_type, JSON.stringify({ params, suggestedTasks }), err.message, latency]
    );
    throw err;
  }

  const latency = Date.now() - start;
  const approvalStatus = agent.requires_approval && suggestedTasks.length > 0 ? 'pending_approval' : 'not_required';
  const storedParams = { params, suggestedTasks };

  const ins = await query(
    `INSERT INTO ai_execution_logs (
       firm_id, user_id, agent_id, key_id_used, task_type, provider_used, model_used,
       input_params_json, output_text, output_image_url, prompt_tokens, completion_tokens, total_tokens,
       failover_occurred, failover_reason, is_sandbox, status, latency_ms, approval_status
     ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'success', ?, ?)`,
    [
      firmId,
      user.id,
      agent.id,
      result.keyIdUsed,
      agent.task_type,
      result.providerUsed,
      result.modelUsed,
      JSON.stringify(storedParams),
      result.text,
      result.imageUrl || null,
      result.promptTokens || 0,
      result.completionTokens || 0,
      result.totalTokens || 0,
      result.failoverOccurred ? 1 : 0,
      result.failoverReason || null,
      result.isSandbox ? 1 : 0,
      latency,
      approvalStatus,
    ]
  );

  await logActivity({
    firmId,
    userId: user.id,
    userRole: user.role,
    action: 'RUN_AI_AGENT',
    entityType: 'ai_agent',
    entityId: agent.agent_key,
    description: `Executed ${agent.name} via ${result.providerUsed}/${result.modelUsed}${result.failoverOccurred ? ' (failover triggered)' : ''}`,
    ipAddress,
  });

  const [createdLog] = await query('SELECT * FROM ai_execution_logs WHERE id = ?', [ins.insertId]);
  return {
    execution: createdLog,
    agent,
    suggestedTasks,
    result,
  };
}

async function approveSuggestedTasks({ logId, firmId, user, ipAddress = null }) {
  const conn = await getConnection();
  try {
    await conn.beginTransaction();
    const [rows] = await conn.execute(
      `SELECT * FROM ai_execution_logs WHERE id = ? AND firm_id = ? FOR UPDATE`,
      [logId, firmId]
    );
    if (!rows.length) {
      await conn.rollback();
      throw Object.assign(new Error('Execution log not found for this firm'), { statusCode: 404 });
    }
    const log = rows[0];
    if (log.approval_status !== 'pending_approval') {
      await conn.rollback();
      throw Object.assign(new Error(`Execution is already "${log.approval_status}"`), { statusCode: 400 });
    }

    const parsed = typeof log.input_params_json === 'string' ? JSON.parse(log.input_params_json) : log.input_params_json;
    const tasks = parsed?.suggestedTasks || [];
    if (!tasks.length) {
      await conn.rollback();
      throw Object.assign(new Error('No suggested tasks found in execution payload'), { statusCode: 400 });
    }

    const [pendingOpt] = await conn.execute(
      `SELECT id FROM dropdown_options WHERE category_key = 'task_status' AND option_value = 'pending' LIMIT 1`
    );
    const [callOpt] = await conn.execute(
      `SELECT id FROM dropdown_options WHERE category_key = 'task_type' AND option_value = 'call' LIMIT 1`
    );

    const createdIds = [];
    for (const t of tasks) {
      const [prioOpt] = await conn.execute(
        `SELECT id FROM dropdown_options WHERE category_key = 'task_priority' AND option_value = ? LIMIT 1`,
        [t.priority || 'high']
      );
      const [ins] = await conn.execute(
        `INSERT INTO tasks (firm_id, title, description, entity_type, entity_id, priority_option_id, status_option_id, type_option_id, due_date, assigned_to, created_by)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, DATE_ADD(NOW(), INTERVAL ? DAY), ?, ?)`,
        [
          firmId,
          t.title,
          t.description,
          t.entity_type || 'general',
          t.entity_id || null,
          prioOpt[0]?.id || null,
          pendingOpt[0]?.id || null,
          callOpt[0]?.id || null,
          t.due_days || 2,
          t.recommended_assignee_id || user.id,
          user.id,
        ]
      );
      createdIds.push(ins.insertId);
    }

    await conn.execute(
      `UPDATE ai_execution_logs SET approval_status = 'approved', approved_by = ?, approved_at = NOW() WHERE id = ?`,
      [user.id, logId]
    );

    await logActivity(
      {
        firmId,
        userId: user.id,
        userRole: user.role,
        action: 'APPROVE_AI_TASKS',
        entityType: 'ai_agent',
        entityId: String(logId),
        description: `Approved and created ${createdIds.length} AI-recommended tasks in MySQL`,
        metadata: { createdIds },
        ipAddress,
      },
      conn
    );

    await conn.commit();
    return { createdTaskIds: createdIds };
  } catch (err) {
    await conn.rollback();
    throw err;
  } finally {
    conn.release();
  }
}

module.exports = {
  runAgent,
  approveSuggestedTasks,
};
