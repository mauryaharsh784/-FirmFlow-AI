# AI Orchestration & Automatic Failover Documentation — FirmFlow AI

| Metadata | Value |
| :--- | :--- |
| **Created At** | 2026-12-12 00:39:40 +05:30 |
| **Last Updated** | 2026-12-12 00:39:40 +05:30 |
| **Version** | 2.0 (Part B) |

## 1. Task-Based Model Routing (`ai_model_routes` + `ai_models_catalog`)
Admins configure primary and fallback provider/model pairs for all 6 official task categories:
1. `text_generation`
2. `email_generation`
3. `lead_scoring`
4. `data_analysis`
5. `report_generation`
6. `image_generation`

The backend (`validateModelForTask`) and Settings UI filter models from `ai_models_catalog` so only task-compatible models (e.g., `imagen-3.0-generate-002`, `gpt-image-1`, or `firmflow-sandbox-svg-v1` for `image_generation`) can be assigned.

## 2. Provider-Compliant Failover Sequence (`aiOrchestrator.js`)
1. **Resolve Candidate Chain:** Load enabled route for `taskType`, followed by firm-authorized active keys ordered by `is_primary DESC, priority_order ASC`.
2. **Enforce Usage Limits:** Skip any key where `token_usage_total >= monthly_token_limit` and log `USAGE_LIMIT_EXCEEDED`.
3. **Execute with Timeout & Exponential Backoff:** Run provider HTTP call (`25s` timeout via `AbortController`). On transient `429` or `5xx`, apply exponential backoff (`200ms * 2^(attempt-2)`) before failing over.
4. **Authorized Failover Transition:** Switch to the next authorized backup key or fallback provider configured by the administrator (never rotating unauthorized accounts to bypass quotas).
5. **Persist Audit Event:** Insert every transition into `ai_failover_events` (`from_provider`, `from_model`, `to_provider`, `to_model`, `reason`, `error_code`, `backoff_ms`, `is_sandbox`).
6. **Sandbox Failover Verification:** Users can toggle *"Simulate primary key 429 rate-limit"* in AI Agents Studio to demonstrate and verify real exponential backoff, failover switching, and `ai_failover_events` logging without paid API credits.
