const { query } = require('../config/db');
const { decryptSecret } = require('./cryptoService');

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

async function fetchWithTimeout(url, options = {}, timeoutMs = 25000) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, { ...options, signal: controller.signal });
  } finally {
    clearTimeout(timer);
  }
}

async function validateModelForTask(provider, modelId, taskType) {
  if (!modelId) return true;
  const rows = await query(
    `SELECT supported_tasks_json, is_image_capable FROM ai_models_catalog
     WHERE provider = ? AND model_id = ? AND is_active = 1 LIMIT 1`,
    [provider, modelId]
  );
  if (!rows.length) return true; // Custom/user-entered model IDs allowed for compatible providers
  const tasks = Array.isArray(rows[0].supported_tasks_json)
    ? rows[0].supported_tasks_json
    : JSON.parse(rows[0].supported_tasks_json || '[]');
  return tasks.includes(taskType);
}

async function testKeyConnectivity(keyRow) {
  const start = Date.now();
  let plaintextKey = '';
  try {
    plaintextKey = decryptSecret(keyRow.encrypted_key_ciphertext);
  } catch (err) {
    await query(
      `UPDATE ai_api_keys SET connection_status = 'error', last_tested_at = NOW(), last_error = ? WHERE id = ?`,
      ['Unable to decrypt stored API key with current AI_ENCRYPTION_SECRET', keyRow.id]
    );
    return { connected: false, status: 'error', latencyMs: 0, message: 'Decryption failed' };
  }

  try {
    if (keyRow.provider === 'local_sandbox') {
      const latencyMs = Date.now() - start + 4;
      await query(
        `UPDATE ai_api_keys SET connection_status = 'connected', rate_limit_status = 'healthy', last_tested_at = NOW(), last_error = NULL WHERE id = ?`,
        [keyRow.id]
      );
      return {
        connected: true,
        status: 'connected',
        isSandbox: true,
        latencyMs,
        message: 'Local Sandbox provider verified (demo/failover testing mode)',
      };
    }

    let res;
    if (keyRow.provider === 'google_gemini') {
      res = await fetchWithTimeout(
        `https://generativelanguage.googleapis.com/v1beta/models?key=${encodeURIComponent(plaintextKey)}`,
        { method: 'GET' },
        12000
      );
    } else if (keyRow.provider === 'openai') {
      res = await fetchWithTimeout(
        'https://api.openai.com/v1/models',
        { headers: { Authorization: `Bearer ${plaintextKey}` } },
        12000
      );
    } else if (keyRow.provider === 'anthropic') {
      res = await fetchWithTimeout(
        'https://api.anthropic.com/v1/models',
        {
          headers: {
            'x-api-key': plaintextKey,
            'anthropic-version': '2023-06-01',
          },
        },
        12000
      );
    } else if (keyRow.provider === 'groq') {
      res = await fetchWithTimeout(
        'https://api.groq.com/openai/v1/models',
        { headers: { Authorization: `Bearer ${plaintextKey}` } },
        12000
      );
    } else {
      const base = String(keyRow.base_url || '').replace(/\/$/, '');
      if (!base) throw new Error('Custom provider requires a valid Base URL');
      res = await fetchWithTimeout(
        `${base}/models`,
        { headers: { Authorization: `Bearer ${plaintextKey}` } },
        12000
      );
    }

    const latencyMs = Date.now() - start;
    if (res.ok) {
      await query(
        `UPDATE ai_api_keys SET connection_status = 'connected', rate_limit_status = 'healthy', last_tested_at = NOW(), last_error = NULL WHERE id = ?`,
        [keyRow.id]
      );
      return { connected: true, status: 'connected', isSandbox: false, latencyMs, message: `Connected (${res.status})` };
    }

    const errText = `Provider returned HTTP ${res.status}`;
    const connStatus = res.status === 429 ? 'rate_limited' : 'error';
    await query(
      `UPDATE ai_api_keys SET connection_status = ?, rate_limit_status = ?, last_tested_at = NOW(), last_error = ? WHERE id = ?`,
      [connStatus, res.status === 429 ? 'rate_limited' : keyRow.rate_limit_status, errText, keyRow.id]
    );
    return { connected: false, status: connStatus, latencyMs, message: errText };
  } catch (err) {
    const latencyMs = Date.now() - start;
    const msg = err.name === 'AbortError' ? 'Connection timed out' : err.message;
    await query(
      `UPDATE ai_api_keys SET connection_status = 'error', last_tested_at = NOW(), last_error = ? WHERE id = ?`,
      [msg, keyRow.id]
    );
    return { connected: false, status: 'error', latencyMs, message: msg };
  }
}

function buildSandboxSvgImage(promptText, firmName) {
  const safeTitle = String(promptText || 'FirmFlow AI Campaign').replace(/[<>&"']/g, '').slice(0, 54);
  const safeFirm = String(firmName || 'FirmFlow AI Workspace').replace(/[<>&"']/g, '').slice(0, 42);
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="800" height="420" viewBox="0 0 800 420">
    <defs>
      <linearGradient id="bg" x1="0%" y1="0%" x2="100%" y2="100%">
        <stop offset="0%" stop-color="#312e81"/>
        <stop offset="55%" stop-color="#4f46e5"/>
        <stop offset="100%" stop-color="#0ea5e9"/>
      </linearGradient>
    </defs>
    <rect width="800" height="420" rx="24" fill="url(#bg)"/>
    <circle cx="690" cy="85" r="110" fill="rgba(255,255,255,0.08)"/>
    <circle cx="110" cy="340" r="85" fill="rgba(255,255,255,0.07)"/>
    <rect x="48" y="48" width="230" height="32" rx="16" fill="rgba(255,255,255,0.16)"/>
    <text x="64" y="69" font-family="Inter,Arial,sans-serif" font-size="13" font-weight="700" fill="#e0e7ff">LOCAL SANDBOX STUDIO</text>
    <text x="48" y="155" font-family="Inter,Arial,sans-serif" font-size="32" font-weight="800" fill="#ffffff">${safeFirm}</text>
    <text x="48" y="205" font-family="Inter,Arial,sans-serif" font-size="22" font-weight="600" fill="#c7d2fe">${safeTitle}</text>
    <rect x="48" y="255" width="704" height="96" rx="16" fill="rgba(15,23,42,0.35)"/>
    <text x="72" y="294" font-family="Inter,Arial,sans-serif" font-size="16" font-weight="600" fill="#f8fafc">Accelerate Multi-Currency Revenue &amp; Customer Growth</text>
    <text x="72" y="324" font-family="Inter,Arial,sans-serif" font-size="13" fill="#cbd5e1">Generated by FirmFlow Local Sandbox Image Provider (Configure OpenAI/Gemini key for live raster imagery)</text>
  </svg>`;
  return `data:image/svg+xml;base64,${Buffer.from(svg, 'utf8').toString('base64')}`;
}

function synthesizeSandboxResponse({ taskType, userPrompt, firmName, crmSnapshot }) {
  const promptTokens = Math.max(40, Math.round((userPrompt || '').length / 4));
  if (taskType === 'image_generation') {
    return {
      text: `Generated sandbox campaign visual for "${firmName}". Configure an OpenAI (gpt-image-1) or Google Gemini (imagen-3.0) API key in Settings > API Keys for live raster generation.`,
      imageUrl: buildSandboxSvgImage(userPrompt, firmName),
      promptTokens,
      completionTokens: 85,
      totalTokens: promptTokens + 85,
      isSandbox: true,
    };
  }

  let text = '';
  const s = crmSnapshot || {};
  if (taskType === 'lead_scoring') {
    const leads = s.leads || [];
    const scored = leads.slice(0, 8).map((l) => {
      const val = Number(l.base_estimated_value || 0);
      const score = Math.min(96, Math.max(38, 45 + (val > 50000 ? 25 : 12) + (l.email ? 10 : 0) + (l.phone ? 8 : 0)));
      return `- **${l.first_name} ${l.last_name}** (${l.company_name || 'Individual'}): **Score ${score}/100** | Status: ${l.status_label || 'New'} | Base Est: ${l.base_estimated_value} ${s.baseCurrency || ''} — *Action:* ${score >= 75 ? 'Prioritize discovery call & prepare conversion.' : 'Send qualification follow-up.'}`;
    });
    text = `### Lead Qualification Scores (Local Sandbox Analysis)\nFirm: **${firmName}** (${leads.length} unconverted leads analyzed)\n\n${scored.join('\n') || 'No unconverted leads available to score.'}`;
  } else if (taskType === 'email_generation') {
    const target = s.targetName || 'Valued Partner';
    const goal = s.goal || 'schedule a strategic review';
    text = `Subject: Next Steps with ${firmName} — ${goal}\n\nHi ${target},\n\nThank you for your time discussing your upcoming priorities. Based on our recent conversations, we would love to ${goal} and share a tailored roadmap aligned with your timeline.\n\nWould Tuesday or Thursday work for a brief 20-minute alignment call?\n\nBest regards,\n${s.senderName || 'FirmFlow CRM Team'}\n${firmName}`;
  } else if (s.agentKey === 'task_automation_agent') {
    const proposals = s.suggestedTasks || [];
    text = `### Recommended Follow-Up Task Plan (Pending Human Approval)\nAnalyzed **${s.openDealsCount || 0} open deals** and **${s.overdueTasksCount || 0} overdue tasks** for **${firmName}**.\n\n` +
      proposals.map((p, idx) => `${idx + 1}. **${p.title}** (${p.priority.toUpperCase()}) — Due in ${p.due_days} day(s): ${p.description}`).join('\n');
  } else if (s.agentKey === 'data_validation_agent') {
    text = `### CRM Data Quality & Duplicate Audit (Local Sandbox)\n**Firm:** ${firmName}\n- Potential duplicate customer names detected: **${s.duplicateCustomersCount || 0}**\n- Potential duplicate lead emails detected: **${s.duplicateLeadsCount || 0}**\n- Customers missing email/website: **${s.missingCustomerContactInfo || 0}**\n- Open deals missing expected close date: **${s.dealsMissingCloseDate || 0}**\n\n**Recommendations:**\n1. Merge or standardize duplicate company records before converting leads.\n2. Enforce expected close dates on Negotiation-stage deals for accurate base-currency forecasting.`;
  } else if (taskType === 'report_generation' || s.agentKey === 'sales_report_agent') {
    text = `### Executive Sales Performance Report (${s.baseCurrency || 'USD'})\n**Workspace:** ${firmName}\n- **Open Pipeline:** ${s.openPipelineFormatted || '0'} across ${s.openDealsCount || 0} deals\n- **Closed Won Revenue:** ${s.wonRevenueFormatted || '0'} across ${s.wonDealsCount || 0} deals\n- **Active Unconverted Leads:** ${s.activeLeadsCount || 0}\n- **Pipeline Stages Active:** ${s.stageSummary || 'Configured'}\n\n**Key Trend:** Concentrate team coaching on Negotiation and Proposal Sent deals to lift base-currency conversion velocity this quarter.`;
  } else if (s.agentKey === 'deal_coach_agent') {
    const stalled = s.stalledDeals || [];
    text = `### Deal Coaching & Stalled Opportunity Review\n**Firm:** ${firmName}\n- Open Deals Reviewed: **${s.openDealsCount || 0}**\n- Flagged Stalled/Past-Due Close Date Deals: **${stalled.length}**\n\n${stalled.slice(0, 5).map((d) => `- **${d.title}** (${d.stage_name}) — Base Value: ${d.base_amount} ${s.baseCurrency} — *Coach Tip:* Confirm executive sponsor & mutual close plan.`).join('\n') || 'All open deals have healthy close timelines. Focus on advancing Proposal Sent deals.'}`;
  } else {
    text = `### Business Intelligence Executive Summary\n**Workspace:** ${firmName}\n- Customers: **${s.customersCount || 0}** | Active Leads: **${s.activeLeadsCount || 0}**\n- Open Pipeline (${s.baseCurrency || 'USD'}): **${s.openPipelineFormatted || '0'}**\n- Won Revenue (${s.baseCurrency || 'USD'}): **${s.wonRevenueFormatted || '0'}**\n- Overdue Tasks: **${s.overdueTasksCount || 0}**\n\n**Operational Risks & Improvements:**\n1. Address overdue tasks promptly to protect late-stage deal momentum.\n2. Convert qualified leads atomically to maintain clean Customer-Contact-Deal attribution.`;
  }

  const completionTokens = Math.max(80, Math.round(text.length / 4));
  return {
    text,
    imageUrl: null,
    promptTokens,
    completionTokens,
    totalTokens: promptTokens + completionTokens,
    isSandbox: true,
  };
}

async function callLiveProvider({ provider, model, apiKey, baseUrl, systemPrompt, userPrompt, taskType }) {
  if (taskType === 'image_generation') {
    if (provider === 'openai') {
      const res = await fetchWithTimeout('https://api.openai.com/v1/images/generations', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${apiKey}`,
        },
        body: JSON.stringify({ model: model || 'gpt-image-1', prompt: userPrompt, n: 1, size: '1024x1024' }),
      });
      if (!res.ok) {
        const err = new Error(`OpenAI Image error HTTP ${res.status}`);
        err.statusCode = res.status;
        throw err;
      }
      const data = await res.json();
      const b64 = data.data?.[0]?.b64_json;
      const url = data.data?.[0]?.url;
      return {
        text: 'Generated promotional image via OpenAI.',
        imageUrl: b64 ? `data:image/png;base64,${b64}` : url,
        promptTokens: 50,
        completionTokens: 0,
        totalTokens: 50,
        isSandbox: false,
      };
    }
    throw Object.assign(new Error(`Image generation is not supported for live provider "${provider}" in this adapter`), { statusCode: 400 });
  }

  if (provider === 'google_gemini') {
    const targetModel = model || 'gemini-2.5-flash';
    const res = await fetchWithTimeout(
      `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(targetModel)}:generateContent?key=${encodeURIComponent(apiKey)}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          systemInstruction: { parts: [{ text: systemPrompt }] },
          contents: [{ role: 'user', parts: [{ text: userPrompt }] }],
        }),
      }
    );
    if (!res.ok) {
      const err = new Error(`Google Gemini error HTTP ${res.status}`);
      err.statusCode = res.status;
      throw err;
    }
    const data = await res.json();
    const text = data.candidates?.[0]?.content?.parts?.map((p) => p.text).join('\n') || 'No output returned.';
    const usage = data.usageMetadata || {};
    return {
      text,
      imageUrl: null,
      promptTokens: usage.promptTokenCount || 0,
      completionTokens: usage.candidatesTokenCount || 0,
      totalTokens: usage.totalTokenCount || 0,
      isSandbox: false,
    };
  }

  if (provider === 'anthropic') {
    const res = await fetchWithTimeout('https://api.anthropic.com/v1/messages', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-api-key': apiKey,
        'anthropic-version': '2023-06-01',
      },
      body: JSON.stringify({
        model: model || 'claude-3-5-haiku-latest',
        max_tokens: 1024,
        system: systemPrompt,
        messages: [{ role: 'user', content: userPrompt }],
      }),
    });
    if (!res.ok) {
      const err = new Error(`Anthropic error HTTP ${res.status}`);
      err.statusCode = res.status;
      throw err;
    }
    const data = await res.json();
    const text = data.content?.map((c) => c.text).join('\n') || 'No output returned.';
    const pt = data.usage?.input_tokens || 0;
    const ct = data.usage?.output_tokens || 0;
    return {
      text,
      imageUrl: null,
      promptTokens: pt,
      completionTokens: ct,
      totalTokens: pt + ct,
      isSandbox: false,
    };
  }

  // OpenAI, Groq, or OpenAI-compatible Custom endpoint
  const endpoint =
    provider === 'groq'
      ? 'https://api.groq.com/openai/v1/chat/completions'
      : provider === 'custom'
        ? `${String(baseUrl || '').replace(/\/$/, '')}/chat/completions`
        : 'https://api.openai.com/v1/chat/completions';

  if (provider === 'custom' && !baseUrl) {
    throw Object.assign(new Error('Custom compatible LLM provider requires Base URL'), { statusCode: 400 });
  }

  const res = await fetchWithTimeout(endpoint, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${apiKey}`,
    },
    body: JSON.stringify({
      model: model || (provider === 'groq' ? 'llama-3.3-70b-versatile' : 'gpt-4o-mini'),
      messages: [
        { role: 'system', content: systemPrompt },
        { role: 'user', content: userPrompt },
      ],
    }),
  });
  if (!res.ok) {
    const err = new Error(`${provider} error HTTP ${res.status}`);
    err.statusCode = res.status;
    throw err;
  }
  const data = await res.json();
  const text = data.choices?.[0]?.message?.content || 'No output returned.';
  const pt = data.usage?.prompt_tokens || 0;
  const ct = data.usage?.completion_tokens || 0;
  return {
    text,
    imageUrl: null,
    promptTokens: pt,
    completionTokens: ct,
    totalTokens: data.usage?.total_tokens || pt + ct,
    isSandbox: false,
  };
}

async function recordFailoverEvent({
  firmId,
  userId,
  taskType,
  fromKey,
  fromModel,
  toKey,
  toModel,
  reason,
  errorCode,
  attemptNumber,
  backoffMs,
  isSandbox,
}) {
  await query(
    `INSERT INTO ai_failover_events (firm_id, user_id, task_type, from_key_id, from_provider, from_model, to_key_id, to_provider, to_model, reason, error_code, attempt_number, backoff_ms, is_sandbox)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      firmId,
      userId,
      taskType,
      fromKey?.id || null,
      fromKey?.provider || null,
      fromModel || null,
      toKey?.id || null,
      toKey?.provider || null,
      toModel || null,
      reason,
      errorCode ? String(errorCode) : null,
      attemptNumber,
      backoffMs,
      isSandbox ? 1 : 0,
    ]
  );
}

async function executeTask({
  firmId = null,
  userId = null,
  taskType,
  systemPrompt,
  userPrompt,
  firmName = 'FirmFlow Workspace',
  crmSnapshot = {},
  simulatePrimaryFailure = false,
}) {
  // 1. Resolve routing rule for taskType (firm override -> global)
  const routes = await query(
    `SELECT * FROM ai_model_routes
     WHERE task_type = ? AND is_enabled = 1 AND (firm_id = ? OR firm_id IS NULL)
     ORDER BY CASE WHEN firm_id IS NOT NULL THEN 0 ELSE 1 END ASC
     LIMIT 1`,
    [taskType, firmId || 0]
  );
  const route = routes[0] || {
    primary_provider: 'local_sandbox',
    primary_model: taskType === 'image_generation' ? 'firmflow-sandbox-svg-v1' : 'firmflow-sandbox-llm-v1',
    fallback_provider: 'local_sandbox',
    fallback_model: taskType === 'image_generation' ? 'firmflow-sandbox-svg-v1' : 'firmflow-sandbox-llm-v1',
  };

  // 2. Fetch authorized active keys for this tenant (+ global defaults) ordered by primary + priority_order
  const allKeys = await query(
    `SELECT * FROM ai_api_keys
     WHERE is_active = 1 AND (firm_id = ? OR firm_id IS NULL)
       AND (cooldown_until IS NULL OR cooldown_until <= NOW())
     ORDER BY CASE WHEN firm_id IS NOT NULL THEN 0 ELSE 1 END ASC, is_primary DESC, priority_order ASC, id ASC`,
    [firmId || 0]
  );

  // Build ordered candidate chain (Primary routed key/provider -> backup keys -> fallback provider key)
  const candidates = [];
  const usedKeyIds = new Set();

  const pushKey = (keyRow, preferredModel) => {
    if (!keyRow || usedKeyIds.has(keyRow.id)) return;
    usedKeyIds.add(keyRow.id);
    candidates.push({
      keyRow,
      model: preferredModel || keyRow.model_default || (keyRow.provider === 'local_sandbox'
        ? (taskType === 'image_generation' ? 'firmflow-sandbox-svg-v1' : 'firmflow-sandbox-llm-v1')
        : route.primary_model),
    });
  };

  if (route.primary_key_id) {
    pushKey(allKeys.find((k) => k.id === route.primary_key_id), route.primary_model);
  }
  for (const k of allKeys.filter((k) => k.provider === route.primary_provider)) {
    pushKey(k, route.primary_model);
  }
  if (route.backup_key_id) {
    pushKey(allKeys.find((k) => k.id === route.backup_key_id), route.fallback_model);
  }
  if (route.fallback_provider) {
    for (const k of allKeys.filter((k) => k.provider === route.fallback_provider)) {
      pushKey(k, route.fallback_model);
    }
  }
  for (const k of allKeys) {
    pushKey(k, k.model_default);
  }

  if (!candidates.length) {
    throw Object.assign(
      new Error('No active authorized API keys available for this firm. Add or activate a key in Settings > API Keys.'),
      { statusCode: 503 }
    );
  }

  let failoverOccurred = false;
  const failoverReasons = [];
  const errors = [];

  for (let i = 0; i < candidates.length; i++) {
    const { keyRow, model } = candidates[i];

    // Check configured usage limit
    if (Number(keyRow.token_usage_total) >= Number(keyRow.monthly_token_limit)) {
      const msg = `Usage limit reached (${keyRow.token_usage_total}/${keyRow.monthly_token_limit} tokens)`;
      errors.push(`${keyRow.key_label}: ${msg}`);
      failoverReasons.push(msg);
      const nextCand = candidates[i + 1];
      if (nextCand) {
        failoverOccurred = true;
        await recordFailoverEvent({
          firmId,
          userId,
          taskType,
          fromKey: keyRow,
          fromModel: model,
          toKey: nextCand.keyRow,
          toModel: nextCand.model,
          reason: msg,
          errorCode: 'USAGE_LIMIT_EXCEEDED',
          attemptNumber: i + 1,
          backoffMs: 0,
          isSandbox: keyRow.provider === 'local_sandbox',
        });
      }
      continue;
    }

    // Validate model supports requested task
    const supported = await validateModelForTask(keyRow.provider, model, taskType);
    if (!supported) {
      const msg = `Model "${model}" does not support task "${taskType}"`;
      errors.push(`${keyRow.key_label}: ${msg}`);
      continue;
    }

    // Attempt execution with exponential backoff for transient rate limits/errors
    const maxRetries = 2;
    for (let attempt = 1; attempt <= maxRetries; attempt++) {
      const backoffMs = attempt > 1 ? 200 * Math.pow(2, attempt - 2) : 0;
      if (backoffMs > 0) await sleep(backoffMs);

      try {
        let result;
        if (keyRow.provider === 'local_sandbox') {
          if (simulatePrimaryFailure && i === 0) {
            const simErr = new Error('Simulated 429 rate limit on primary sandbox key');
            simErr.statusCode = 429;
            throw simErr;
          }
          result = synthesizeSandboxResponse({ taskType, userPrompt, firmName, crmSnapshot });
        } else {
          const plaintextKey = decryptSecret(keyRow.encrypted_key_ciphertext);
          if (simulatePrimaryFailure && i === 0) {
            const simErr = new Error('Simulated 429 failover trigger on primary key');
            simErr.statusCode = 429;
            throw simErr;
          }
          result = await callLiveProvider({
            provider: keyRow.provider,
            model,
            apiKey: plaintextKey,
            baseUrl: keyRow.base_url,
            systemPrompt,
            userPrompt,
            taskType,
          });
        }

        // Success -> update key telemetry
        await query(
          `UPDATE ai_api_keys
           SET token_usage_total = token_usage_total + ?,
               requests_count = requests_count + 1,
               last_used_at = NOW(),
               connection_status = 'connected',
               rate_limit_status = 'healthy',
               last_error = NULL
           WHERE id = ?`,
          [result.totalTokens || 0, keyRow.id]
        );

        return {
          ...result,
          keyIdUsed: keyRow.id,
          keyLabelUsed: keyRow.key_label,
          providerUsed: keyRow.provider,
          modelUsed: model,
          failoverOccurred,
          failoverReason: failoverReasons.join(' -> ') || null,
        };
      } catch (err) {
        const status = err.statusCode || 500;
        const isTransient = status === 429 || status >= 500 || err.name === 'AbortError';

        if (isTransient && attempt < maxRetries) {
          continue; // Retry once with exponential backoff before failing over
        }

        const reasonMsg = err.name === 'AbortError' ? 'Provider request timed out' : err.message;
        errors.push(`${keyRow.key_label} (${keyRow.provider}): ${reasonMsg}`);
        failoverReasons.push(reasonMsg);

        await query(
          `UPDATE ai_api_keys
           SET rate_limit_status = ?,
               connection_status = ?,
               last_error = ?,
               cooldown_until = ${status === 429 && !simulatePrimaryFailure ? 'DATE_ADD(NOW(), INTERVAL 2 MINUTE)' : 'cooldown_until'}
           WHERE id = ?`,
          [status === 429 && !simulatePrimaryFailure ? 'rate_limited' : 'healthy', status === 429 && !simulatePrimaryFailure ? 'rate_limited' : 'error', reasonMsg, keyRow.id]
        );

        const nextCand = candidates[i + 1];
        if (nextCand) {
          failoverOccurred = true;
          await recordFailoverEvent({
            firmId,
            userId,
            taskType,
            fromKey: keyRow,
            fromModel: model,
            toKey: nextCand.keyRow,
            toModel: nextCand.model,
            reason: reasonMsg,
            errorCode: status,
            attemptNumber: i + 1,
            backoffMs,
            isSandbox: keyRow.provider === 'local_sandbox' || nextCand.keyRow.provider === 'local_sandbox',
          });
        }
        break; // Move to next authorized key/provider
      }
    }
  }

  const finalErr = new Error(`All configured AI providers failed or exceeded limits: ${errors.join(' | ')}`);
  finalErr.statusCode = 502;
  throw finalErr;
}

module.exports = {
  testKeyConnectivity,
  validateModelForTask,
  executeTask,
};
