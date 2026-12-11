const fs = require('fs');
const path = require('path');
const { getConnection } = require('../config/db');
const { encryptSecret, maskApiKey } = require('../services/cryptoService');

async function columnExists(conn, tableName, columnName) {
  const [rows] = await conn.execute(
    `SELECT 1 FROM INFORMATION_SCHEMA.COLUMNS
     WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = ? AND COLUMN_NAME = ? LIMIT 1`,
    [tableName, columnName]
  );
  return rows.length > 0;
}

async function addColumnIfMissing(conn, tableName, columnName, alterSql) {
  if (!(await columnExists(conn, tableName, columnName))) {
    await conn.query(`ALTER TABLE ${tableName} ADD COLUMN ${alterSql}`);
    console.log(`[Migrate Part B] Added ${tableName}.${columnName}`);
  }
}

async function ensureDropdownOption(conn, { firmId = null, categoryKey, optionValue, optionLabel, colorHex = '#64748b', sortOrder = 0, isDefault = 0 }) {
  const [existing] = await conn.execute(
    `SELECT id FROM dropdown_options
     WHERE ((firm_id IS NULL AND ? IS NULL) OR firm_id = ?)
       AND category_key = ? AND option_value = ? LIMIT 1`,
    [firmId, firmId, categoryKey, optionValue]
  );
  if (existing.length) return existing[0].id;

  const [ins] = await conn.execute(
    `INSERT INTO dropdown_options (firm_id, category_key, option_value, option_label, color_hex, sort_order, is_active, is_default)
     VALUES (?, ?, ?, ?, ?, ?, 1, ?)`,
    [firmId, categoryKey, optionValue, optionLabel, colorHex, sortOrder, isDefault]
  );
  return ins.insertId;
}

async function migratePartB() {
  const conn = await getConnection();
  try {
    console.log('[Migrate Part B] Applying non-destructive Part B schema & data upgrades...');

    // 1. Execute base new tables SQL (CREATE TABLE IF NOT EXISTS)
    const sqlPath = path.resolve(__dirname, '../../../database/migrations/002_part_b_upgrade.sql');
    const rawSql = fs.readFileSync(sqlPath, 'utf8');
    const cleanedSql = rawSql
      .split(/\r?\n/)
      .filter((line) => !line.trim().startsWith('--'))
      .join('\n');
    const statements = cleanedSql
      .split(';')
      .map((s) => s.trim())
      .filter((s) => s && !s.toUpperCase().startsWith('USE '));
    for (const stmt of statements) {
      await conn.query(stmt);
    }

    // 2. Non-destructive ALTERs on ai_api_keys
    await conn.query(
      `ALTER TABLE ai_api_keys MODIFY COLUMN provider ENUM('openai','anthropic','google_gemini','groq','custom','local_sandbox') NOT NULL`
    );
    await addColumnIfMissing(conn, 'ai_api_keys', 'model_default', 'model_default VARCHAR(100) NULL AFTER key_masked');
    await addColumnIfMissing(conn, 'ai_api_keys', 'base_url', 'base_url VARCHAR(255) NULL AFTER model_default');
    await addColumnIfMissing(conn, 'ai_api_keys', 'is_primary', 'is_primary TINYINT(1) NOT NULL DEFAULT 0 AFTER is_active');
    await addColumnIfMissing(conn, 'ai_api_keys', 'token_usage_total', 'token_usage_total BIGINT UNSIGNED NOT NULL DEFAULT 0 AFTER priority_order');
    await addColumnIfMissing(conn, 'ai_api_keys', 'monthly_token_limit', 'monthly_token_limit BIGINT UNSIGNED NOT NULL DEFAULT 1000000 AFTER token_usage_total');
    await addColumnIfMissing(conn, 'ai_api_keys', 'requests_count', 'requests_count INT UNSIGNED NOT NULL DEFAULT 0 AFTER monthly_token_limit');
    await addColumnIfMissing(
      conn,
      'ai_api_keys',
      'connection_status',
      "connection_status ENUM('untested','connected','error','rate_limited') NOT NULL DEFAULT 'untested' AFTER rate_limit_status"
    );
    await addColumnIfMissing(conn, 'ai_api_keys', 'last_tested_at', 'last_tested_at DATETIME NULL AFTER connection_status');
    await addColumnIfMissing(conn, 'ai_api_keys', 'last_error', 'last_error TEXT NULL AFTER last_tested_at');

    // 3. Non-destructive ALTERs on ai_model_routes
    await addColumnIfMissing(conn, 'ai_model_routes', 'primary_key_id', 'primary_key_id INT UNSIGNED NULL AFTER primary_model');
    await addColumnIfMissing(conn, 'ai_model_routes', 'backup_key_id', 'backup_key_id INT UNSIGNED NULL AFTER fallback_model');
    await addColumnIfMissing(conn, 'ai_model_routes', 'task_label', 'task_label VARCHAR(100) NULL AFTER task_type');

    // 4. Non-destructive ALTERs on ai_agents
    await addColumnIfMissing(conn, 'ai_agents', 'supported_roles_json', 'supported_roles_json JSON NULL AFTER target_role');
    await addColumnIfMissing(conn, 'ai_agents', 'task_type', "task_type VARCHAR(64) NOT NULL DEFAULT 'text_generation' AFTER supported_roles_json");
    await addColumnIfMissing(conn, 'ai_agents', 'automated_task_desc', 'automated_task_desc TEXT NULL AFTER description');
    await addColumnIfMissing(conn, 'ai_agents', 'input_schema_json', 'input_schema_json JSON NULL AFTER automated_task_desc');
    await addColumnIfMissing(conn, 'ai_agents', 'requires_approval', 'requires_approval TINYINT(1) NOT NULL DEFAULT 0 AFTER is_active');

    // 5. Non-destructive ALTERs on ai_execution_logs
    await conn.query(
      `ALTER TABLE ai_execution_logs MODIFY COLUMN status ENUM('scaffolded_dry_run','success','failed_failover','error') NOT NULL DEFAULT 'success'`
    );
    await addColumnIfMissing(conn, 'ai_execution_logs', 'key_id_used', 'key_id_used INT UNSIGNED NULL AFTER agent_id');
    await addColumnIfMissing(conn, 'ai_execution_logs', 'input_params_json', 'input_params_json JSON NULL AFTER model_used');
    await addColumnIfMissing(conn, 'ai_execution_logs', 'output_text', 'output_text MEDIUMTEXT NULL AFTER input_params_json');
    await addColumnIfMissing(conn, 'ai_execution_logs', 'output_image_url', 'output_image_url MEDIUMTEXT NULL AFTER output_text');
    await addColumnIfMissing(conn, 'ai_execution_logs', 'prompt_tokens', 'prompt_tokens INT UNSIGNED NOT NULL DEFAULT 0 AFTER output_image_url');
    await addColumnIfMissing(conn, 'ai_execution_logs', 'completion_tokens', 'completion_tokens INT UNSIGNED NOT NULL DEFAULT 0 AFTER prompt_tokens');
    await addColumnIfMissing(conn, 'ai_execution_logs', 'total_tokens', 'total_tokens INT UNSIGNED NOT NULL DEFAULT 0 AFTER completion_tokens');
    await addColumnIfMissing(conn, 'ai_execution_logs', 'failover_occurred', 'failover_occurred TINYINT(1) NOT NULL DEFAULT 0 AFTER total_tokens');
    await addColumnIfMissing(conn, 'ai_execution_logs', 'failover_reason', 'failover_reason TEXT NULL AFTER failover_occurred');
    await addColumnIfMissing(conn, 'ai_execution_logs', 'is_sandbox', 'is_sandbox TINYINT(1) NOT NULL DEFAULT 0 AFTER failover_reason');
    await addColumnIfMissing(conn, 'ai_execution_logs', 'error_message', 'error_message TEXT NULL AFTER is_sandbox');
    await addColumnIfMissing(
      conn,
      'ai_execution_logs',
      'approval_status',
      "approval_status ENUM('not_required','pending_approval','approved','rejected') NOT NULL DEFAULT 'not_required' AFTER latency_ms"
    );
    await addColumnIfMissing(conn, 'ai_execution_logs', 'approved_by', 'approved_by INT UNSIGNED NULL AFTER approval_status');
    await addColumnIfMissing(conn, 'ai_execution_logs', 'approved_at', 'approved_at DATETIME NULL AFTER approved_by');

    // 6. Non-destructive ALTERs on dropdown_categories + contacts department link
    await addColumnIfMissing(conn, 'dropdown_categories', 'is_system_locked', 'is_system_locked TINYINT(1) NOT NULL DEFAULT 0 AFTER is_system');
    await addColumnIfMissing(conn, 'contacts', 'department_option_id', 'department_option_id INT UNSIGNED NULL AFTER department');

    // 7. Non-destructive ALTERs on help_topics + seed AI Agents help topic
    const [aiHelpExists] = await conn.execute(
      `SELECT id FROM help_topics WHERE firm_id IS NULL AND section_key = 'ai_agents' LIMIT 1`
    );
    if (!aiHelpExists.length) {
      await conn.execute(
        `INSERT INTO help_topics (firm_id, section_key, title, summary, content_markdown, tips_json, is_active)
         VALUES (NULL, 'ai_agents', 'CRM AI Agents Studio', 'Run 8 role-scoped AI agents backed by live MySQL CRM data and provider failover.',
                 'Select any authorized AI agent for your role, customize input parameters, and run live or clearly labeled sandbox analysis on your firm CRM data. Task Automation Agent requires explicit human approval before inserting tasks into MySQL.',
                 ?, 1)`,
        [JSON.stringify(['Cross-tenant data is strictly excluded from all AI prompts.', 'Sensitive actions like creating tasks require human confirmation.', 'Local Sandbox mode lets you verify failover and agents without paid API credits.'])]
      );
    }

    // 8. Seed AI Models Catalog
    const catalog = [
      ['google_gemini', 'gemini-2.5-flash', 'Gemini 2.5 Flash', ['text_generation', 'email_generation', 'lead_scoring', 'data_analysis', 'report_generation'], 0, 0],
      ['google_gemini', 'gemini-2.5-pro', 'Gemini 2.5 Pro', ['text_generation', 'email_generation', 'lead_scoring', 'data_analysis', 'report_generation'], 0, 0],
      ['google_gemini', 'imagen-3.0-generate-002', 'Imagen 3.0', ['image_generation'], 1, 0],
      ['openai', 'gpt-4o-mini', 'GPT-4o Mini', ['text_generation', 'email_generation', 'lead_scoring', 'data_analysis', 'report_generation'], 0, 0],
      ['openai', 'gpt-4o', 'GPT-4o', ['text_generation', 'email_generation', 'lead_scoring', 'data_analysis', 'report_generation'], 0, 0],
      ['openai', 'gpt-image-1', 'GPT Image 1', ['image_generation'], 1, 0],
      ['anthropic', 'claude-3-5-haiku-latest', 'Claude 3.5 Haiku', ['text_generation', 'email_generation', 'lead_scoring', 'data_analysis'], 0, 0],
      ['anthropic', 'claude-3-7-sonnet-latest', 'Claude 3.7 Sonnet', ['text_generation', 'email_generation', 'lead_scoring', 'data_analysis', 'report_generation'], 0, 0],
      ['groq', 'llama-3.3-70b-versatile', 'Llama 3.3 70B (Groq)', ['text_generation', 'email_generation', 'lead_scoring', 'data_analysis', 'report_generation'], 0, 0],
      ['custom', 'custom-openai-compatible', 'Custom Compatible LLM', ['text_generation', 'email_generation', 'lead_scoring', 'data_analysis', 'report_generation'], 0, 0],
      ['local_sandbox', 'firmflow-sandbox-llm-v1', 'FirmFlow Local Sandbox LLM', ['text_generation', 'email_generation', 'lead_scoring', 'data_analysis', 'report_generation'], 0, 1],
      ['local_sandbox', 'firmflow-sandbox-svg-v1', 'FirmFlow Local Sandbox Image Studio', ['image_generation'], 1, 1],
    ];
    for (const [prov, modId, disp, tasks, imgCap, isSbx] of catalog) {
      await conn.execute(
        `INSERT IGNORE INTO ai_models_catalog (provider, model_id, display_name, supported_tasks_json, is_image_capable, is_sandbox, is_active)
         VALUES (?, ?, ?, ?, ?, ?, 1)`,
        [prov, modId, disp, JSON.stringify(tasks), imgCap, isSbx]
      );
    }

    // 9. Seed Missing Dynamic Dropdown Categories & Options (Prompt 11)
    const newCategories = [
      ['department', 'Department', 'Organizational departments for contacts and team members', 1, 0],
      ['deal_status', 'Deal Status', 'Deal lifecycle outcomes (open, won, lost)', 1, 1],
      ['firm_plan_tier', 'Firm Plan Tier', 'Subscription tiers for tenant firms', 1, 0],
      ['system_role', 'System Role', 'Four-tier RBAC role definitions (System Locked)', 1, 1],
      ['task_entity_type', 'Task Related Entity', 'CRM entity types linked to tasks', 1, 0],
      ['audit_entity_type', 'Audit Log Entity Type', 'Entity filters for activity logs', 1, 0],
      ['ai_provider', 'AI Provider', 'Supported LLM and image provider integrations', 1, 1],
      ['ai_task_category', 'AI Task Category', 'Task types supported by AI orchestration routing', 1, 1],
    ];
    for (const [key, lbl, desc, isSys, isLocked] of newCategories) {
      await conn.execute(
        `INSERT IGNORE INTO dropdown_categories (category_key, label, description, is_system, is_system_locked)
         VALUES (?, ?, ?, ?, ?)`,
        [key, lbl, desc, isSys, isLocked]
      );
      if (isLocked) {
        await conn.execute(
          `UPDATE dropdown_categories SET is_system_locked = 1 WHERE category_key = ?`,
          [key]
        );
      }
    }

    const newOptions = [
      ['department', 'executive', 'Executive & Leadership', '#6366f1', 1, 0],
      ['department', 'technology', 'Technology & Engineering', '#3b82f6', 2, 1],
      ['department', 'revenue', 'Sales & Revenue', '#10b981', 3, 0],
      ['department', 'operations', 'Operations & Procurement', '#f59e0b', 4, 0],
      ['department', 'finance', 'Finance & Investments', '#0ea5e9', 5, 0],
      ['department', 'marketing', 'Marketing & Growth', '#ec4899', 6, 0],

      ['deal_status', 'open', 'Open', '#3b82f6', 1, 1],
      ['deal_status', 'won', 'Closed Won', '#10b981', 2, 0],
      ['deal_status', 'lost', 'Closed Lost', '#ef4444', 3, 0],

      ['firm_plan_tier', 'starter', 'Starter', '#64748b', 1, 0],
      ['firm_plan_tier', 'growth', 'Growth', '#3b82f6', 2, 1],
      ['firm_plan_tier', 'enterprise', 'Enterprise', '#6366f1', 3, 0],

      ['system_role', 'super_app_admin', 'Super App Admin', '#7c3aed', 1, 0],
      ['system_role', 'firm_admin', 'Firm Admin', '#4f46e5', 2, 0],
      ['system_role', 'manager', 'Manager', '#0284c7', 3, 0],
      ['system_role', 'team_user', 'Team User', '#059669', 4, 1],

      ['task_entity_type', 'general', 'General Task', '#64748b', 1, 1],
      ['task_entity_type', 'customer', 'Customer Account', '#3b82f6', 2, 0],
      ['task_entity_type', 'contact', 'Contact Person', '#0ea5e9', 3, 0],
      ['task_entity_type', 'lead', 'Lead Prospect', '#f59e0b', 4, 0],
      ['task_entity_type', 'deal', 'Sales Deal', '#10b981', 5, 0],

      ['audit_entity_type', 'user', 'User / Auth', '#6366f1', 1, 0],
      ['audit_entity_type', 'firm', 'Firm', '#7c3aed', 2, 0],
      ['audit_entity_type', 'customer', 'Customer', '#3b82f6', 3, 0],
      ['audit_entity_type', 'contact', 'Contact', '#0ea5e9', 4, 0],
      ['audit_entity_type', 'lead', 'Lead', '#f59e0b', 5, 0],
      ['audit_entity_type', 'deal', 'Deal', '#10b981', 6, 0],
      ['audit_entity_type', 'task', 'Task', '#14b8a6', 7, 0],
      ['audit_entity_type', 'dropdown_option', 'Dropdown', '#8b5cf6', 8, 0],
      ['audit_entity_type', 'help_topic', 'Help Topic', '#ec4899', 9, 0],
      ['audit_entity_type', 'exchange_rate', 'Exchange Rate', '#f97316', 10, 0],
      ['audit_entity_type', 'ai_agent', 'AI Agent / Key', '#4f46e5', 11, 0],

      ['ai_provider', 'google_gemini', 'Google Gemini', '#4f46e5', 1, 1],
      ['ai_provider', 'openai', 'OpenAI', '#10b981', 2, 0],
      ['ai_provider', 'anthropic', 'Anthropic Claude', '#f59e0b', 3, 0],
      ['ai_provider', 'groq', 'Groq', '#f97316', 4, 0],
      ['ai_provider', 'custom', 'Compatible LLM Provider', '#6366f1', 5, 0],
      ['ai_provider', 'local_sandbox', 'Local Sandbox Provider (Demo)', '#64748b', 6, 0],

      ['ai_task_category', 'text_generation', 'Text Generation', '#3b82f6', 1, 1],
      ['ai_task_category', 'email_generation', 'Email Generation', '#6366f1', 2, 0],
      ['ai_task_category', 'lead_scoring', 'Lead Scoring', '#f59e0b', 3, 0],
      ['ai_task_category', 'data_analysis', 'Data Analysis', '#0ea5e9', 4, 0],
      ['ai_task_category', 'report_generation', 'Report Generation', '#10b981', 5, 0],
      ['ai_task_category', 'image_generation', 'Image Generation', '#ec4899', 6, 0],
    ];
    for (const [cat, val, lbl, col, ord, def] of newOptions) {
      await ensureDropdownOption(conn, {
        firmId: null,
        categoryKey: cat,
        optionValue: val,
        optionLabel: lbl,
        colorHex: col,
        sortOrder: ord,
        isDefault: def,
      });
    }

    // 10. Seed Global Local Sandbox Primary + Backup Demo Keys (ONLY if none exist yet, so admins can test failover out-of-the-box)
    const [existingKeys] = await conn.execute('SELECT COUNT(*) AS c FROM ai_api_keys');
    if (existingKeys[0].c === 0) {
      const sbxCipher1 = encryptSecret('sandbox-demo-primary-token');
      const sbxCipher2 = encryptSecret('sandbox-demo-backup-token');
      await conn.execute(
        `INSERT INTO ai_api_keys (firm_id, provider, key_label, encrypted_key_ciphertext, key_masked, model_default, is_active, is_primary, priority_order, monthly_token_limit, connection_status)
         VALUES (NULL, 'local_sandbox', 'Sandbox Primary Demo Key', ?, ?, 'firmflow-sandbox-llm-v1', 1, 1, 1, 5000000, 'connected')`,
        [sbxCipher1, maskApiKey('sandbox-demo-primary-token')]
      );
      await conn.execute(
        `INSERT INTO ai_api_keys (firm_id, provider, key_label, encrypted_key_ciphertext, key_masked, model_default, is_active, is_primary, priority_order, monthly_token_limit, connection_status)
         VALUES (NULL, 'local_sandbox', 'Sandbox Backup Failover Key', ?, ?, 'firmflow-sandbox-llm-v1', 1, 0, 2, 5000000, 'connected')`,
        [sbxCipher2, maskApiKey('sandbox-demo-backup-token')]
      );
    }

    // 11. Ensure all 6 Official AI Task Routing Rules exist globally
    const officialRoutes = [
      ['text_generation', 'Text Generation', 'all', 'local_sandbox', 'firmflow-sandbox-llm-v1', 'google_gemini', 'gemini-2.5-flash'],
      ['email_generation', 'Email Generation', 'all', 'local_sandbox', 'firmflow-sandbox-llm-v1', 'openai', 'gpt-4o-mini'],
      ['lead_scoring', 'Lead Scoring', 'all', 'local_sandbox', 'firmflow-sandbox-llm-v1', 'google_gemini', 'gemini-2.5-flash'],
      ['data_analysis', 'Data Analysis', 'all', 'local_sandbox', 'firmflow-sandbox-llm-v1', 'anthropic', 'claude-3-7-sonnet-latest'],
      ['report_generation', 'Report Generation', 'all', 'local_sandbox', 'firmflow-sandbox-llm-v1', 'openai', 'gpt-4o'],
      ['image_generation', 'Image Generation', 'all', 'local_sandbox', 'firmflow-sandbox-svg-v1', 'openai', 'gpt-image-1'],
    ];
    for (const [taskType, taskLabel, role, pProv, pMod, fProv, fMod] of officialRoutes) {
      const [ex] = await conn.execute(
        `SELECT id FROM ai_model_routes WHERE firm_id IS NULL AND task_type = ? LIMIT 1`,
        [taskType]
      );
      if (ex.length) {
        await conn.execute(
          `UPDATE ai_model_routes SET task_label = ?, is_enabled = 1 WHERE id = ?`,
          [taskLabel, ex[0].id]
        );
      } else {
        await conn.execute(
          `INSERT INTO ai_model_routes (firm_id, task_type, task_label, target_role, primary_provider, primary_model, fallback_provider, fallback_model, is_enabled)
           VALUES (NULL, ?, ?, ?, ?, ?, ?, ?, 1)`,
          [taskType, taskLabel, role, pProv, pMod, fProv, fMod]
        );
      }
    }

    // 12. Seed / Upsert the 8 Official CRM-Specific AI Agents (Prompt 8)
    const agents8 = [
      {
        agent_key: 'business_intelligence_agent',
        name: 'Business Intelligence Agent',
        target_role: 'firm_admin',
        supported_roles: ['super_app_admin', 'firm_admin'],
        task_type: 'data_analysis',
        description: 'Analyzes authorized firm performance, generates executive business summaries, flags operational risks, and recommends strategic improvements.',
        automated_task_desc: 'Synthesizes firm KPIs, customer health, open vs. won pipeline, and overdue task ratios from MySQL.',
        system_prompt: 'You are the FirmFlow Business Intelligence Agent. Produce concise executive KPI analysis, operational risk alerts, and actionable recommendations strictly from the provided firm data.',
        input_schema: [{ key: 'focus_area', label: 'Focus Area', type: 'text', placeholder: 'e.g., Q4 Revenue Growth & Operational Risks' }],
        modules: ['dashboard', 'firms', 'customers', 'deals', 'reports'],
        requires_approval: 0,
      },
      {
        agent_key: 'lead_scoring_agent',
        name: 'Lead Scoring Agent',
        target_role: 'manager',
        supported_roles: ['manager', 'team_user'],
        task_type: 'lead_scoring',
        description: 'Evaluates lead attributes, estimated value, and engagement stage to compute qualification scores (0-100) and next-step actions.',
        automated_task_desc: 'Scores unconverted leads in the active firm and prioritizes high-conversion prospects.',
        system_prompt: 'You are the FirmFlow Lead Scoring Agent. Score each lead from 0 to 100, explain drivers, and recommend immediate follow-up actions.',
        input_schema: [{ key: 'lead_id', label: 'Specific Lead (optional)', type: 'lead_select', placeholder: 'All active unconverted leads' }],
        modules: ['leads', 'contacts'],
        requires_approval: 0,
      },
      {
        agent_key: 'deal_coach_agent',
        name: 'Deal Coach Agent',
        target_role: 'manager',
        supported_roles: ['firm_admin', 'manager', 'team_user'],
        task_type: 'text_generation',
        description: 'Reviews open deal stages, close dates, and base currency value to spot stalled deals and coach sales strategy.',
        automated_task_desc: 'Inspects open pipeline deals, flags overdue/stalled opportunities, and suggests winning tactics and follow-up tasks.',
        system_prompt: 'You are the FirmFlow Deal Coach Agent. Identify stalled or at-risk deals and provide tailored negotiation tactics and follow-up plans.',
        input_schema: [{ key: 'deal_id', label: 'Specific Deal (optional)', type: 'deal_select', placeholder: 'Analyze all open deals' }],
        modules: ['deals', 'pipeline', 'tasks'],
        requires_approval: 0,
      },
      {
        agent_key: 'email_drafting_agent',
        name: 'Email Drafting Agent',
        target_role: 'team_user',
        supported_roles: ['manager', 'team_user'],
        task_type: 'email_generation',
        description: 'Crafts personalized customer outreach, proposal follow-ups, and renewal emails ready to copy or save in MySQL.',
        automated_task_desc: 'Pulls authorized customer, lead, or deal context to draft tailored B2B sales emails.',
        system_prompt: 'You are the FirmFlow Email Drafting Agent. Write a clear, professional B2B email with Subject and Body based on the provided CRM context and goal.',
        input_schema: [
          { key: 'tone', label: 'Email Tone', type: 'select', options: ['Executive & Consultative', 'Warm Follow-Up', 'Urgent Closing Nudge'] },
          { key: 'goal', label: 'Outreach Goal', type: 'text', placeholder: 'e.g., Schedule technical architecture review' },
        ],
        modules: ['customers', 'leads', 'deals', 'contacts'],
        requires_approval: 0,
      },
      {
        agent_key: 'task_automation_agent',
        name: 'Task Automation Agent',
        target_role: 'manager',
        supported_roles: ['firm_admin', 'manager'],
        task_type: 'text_generation',
        description: 'Audits pending/overdue tasks and open deals, recommends prioritized assignments, and creates approved tasks in MySQL after human confirmation.',
        automated_task_desc: 'Proposes structured CRM follow-up tasks; persists to MySQL only after explicit user approval.',
        system_prompt: 'You are the FirmFlow Task Automation Agent. Analyze pending tasks and open deals, recommend workload balancing, and output structured follow-up task proposals.',
        input_schema: [{ key: 'objective', label: 'Planning Objective', type: 'text', placeholder: 'e.g., Clear overdue Q4 deal follow-ups' }],
        modules: ['tasks', 'deals', 'users'],
        requires_approval: 1,
      },
      {
        agent_key: 'sales_report_agent',
        name: 'Sales Report Agent',
        target_role: 'firm_admin',
        supported_roles: ['super_app_admin', 'firm_admin', 'manager'],
        task_type: 'report_generation',
        description: 'Generates structured revenue & pipeline reports normalized in firm base currency with stage trends and rep leaderboard commentary.',
        automated_task_desc: 'Aggregates converted deal values, win/loss ratios, and team performance directly from MySQL.',
        system_prompt: 'You are the FirmFlow Sales Report Agent. Generate an executive sales performance report using converted base currency figures only.',
        input_schema: [{ key: 'report_period', label: 'Report Focus', type: 'text', placeholder: 'e.g., Q4 Executive Pipeline & Win-Rate Review' }],
        modules: ['reports', 'deals', 'pipeline'],
        requires_approval: 0,
      },
      {
        agent_key: 'data_validation_agent',
        name: 'Data Validation Agent',
        target_role: 'firm_admin',
        supported_roles: ['firm_admin', 'manager'],
        task_type: 'data_analysis',
        description: 'Detects potential duplicate leads/customers, missing emails/phones/close dates, and recommends CRM data-hygiene fixes.',
        automated_task_desc: 'Scans authorized firm customers, contacts, and leads for duplicates and incomplete fields.',
        system_prompt: 'You are the FirmFlow Data Validation Agent. Summarize duplicate candidates, missing critical fields, and actionable hygiene steps.',
        input_schema: [{ key: 'scope', label: 'Audit Scope', type: 'select', options: ['All CRM Entities', 'Leads Only', 'Customers & Contacts'] }],
        modules: ['customers', 'contacts', 'leads'],
        requires_approval: 0,
      },
      {
        agent_key: 'marketing_image_agent',
        name: 'Marketing Image Agent',
        target_role: 'firm_admin',
        supported_roles: ['firm_admin', 'manager'],
        task_type: 'image_generation',
        description: 'Generates promotional campaign visuals using an image-capable provider (or clearly labeled Local Sandbox SVG studio).',
        automated_task_desc: 'Produces campaign artwork tailored to your firm branding and product message.',
        system_prompt: 'Generate a clean, modern B2B SaaS promotional campaign graphic.',
        input_schema: [
          { key: 'campaign_theme', label: 'Campaign Prompt / Theme', type: 'text', placeholder: 'e.g., Q4 Enterprise Cloud Modernization Summit' },
          { key: 'style', label: 'Visual Style', type: 'select', options: ['Minimalist SaaS Gradient', 'Corporate Geometric', 'Executive Keynote Banner'] },
        ],
        modules: ['customers', 'leads'],
        requires_approval: 0,
      },
    ];

    for (const ag of agents8) {
      const [ex] = await conn.execute(
        `SELECT id FROM ai_agents WHERE firm_id IS NULL AND agent_key = ? LIMIT 1`,
        [ag.agent_key]
      );
      if (ex.length) {
        await conn.execute(
          `UPDATE ai_agents
           SET name = ?, target_role = ?, supported_roles_json = ?, task_type = ?, description = ?, automated_task_desc = ?, system_prompt_template = ?, input_schema_json = ?, allowed_modules_json = ?, requires_approval = ?, is_active = 1
           WHERE id = ?`,
          [
            ag.name,
            ag.target_role,
            JSON.stringify(ag.supported_roles),
            ag.task_type,
            ag.description,
            ag.automated_task_desc,
            ag.system_prompt,
            JSON.stringify(ag.input_schema),
            JSON.stringify(ag.modules),
            ag.requires_approval,
            ex[0].id,
          ]
        );
      } else {
        await conn.execute(
          `INSERT INTO ai_agents (firm_id, agent_key, name, target_role, supported_roles_json, task_type, description, automated_task_desc, system_prompt_template, input_schema_json, allowed_modules_json, requires_approval, is_active)
           VALUES (NULL, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1)`,
          [
            ag.agent_key,
            ag.name,
            ag.target_role,
            JSON.stringify(ag.supported_roles),
            ag.task_type,
            ag.description,
            ag.automated_task_desc,
            ag.system_prompt,
            JSON.stringify(ag.input_schema),
            JSON.stringify(ag.modules),
            ag.requires_approval,
          ]
        );
      }
    }

    // 13. Deactivate older Part A placeholder agent keys if not in the 8 official agents (preserving logs via is_active = 0)
    await conn.execute(
      `UPDATE ai_agents SET is_active = 0 WHERE agent_key NOT IN (?, ?, ?, ?, ?, ?, ?, ?)`,
      agents8.map((a) => a.agent_key)
    );

    console.log('[Migrate Part B] Completed non-destructive Part B upgrade successfully.');
  } finally {
    conn.release();
  }
}

if (require.main === module) {
  migratePartB()
    .then(() => process.exit(0))
    .catch((err) => {
      console.error('[Migrate Part B Error]:', err.message);
      process.exit(1);
    });
}

module.exports = { migratePartB };
