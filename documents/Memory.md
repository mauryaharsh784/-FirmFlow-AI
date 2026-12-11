# Engineering Memory & Architectural Decisions — FirmFlow AI

| Metadata | Value |
| :--- | :--- |
| **Created At** | 2026-12-11 22:32:06 +05:30 |
| **Last Updated** | 2026-12-12 00:39:40 +05:30 |
| **Version** | 2.0 |

## Key Decisions & Guardrails

1. **Part A + Part B Architecture:** Part B activates live external LLM integrations (Google Gemini, OpenAI, Anthropic Claude, Groq, compatible custom endpoints) alongside a clearly labeled `local_sandbox` provider for deterministic failover & agent verification without paid API credits.
2. **Git Repository Isolation:** The workspace sits inside a user home directory that had an unrelated `.git` in `C:\Users\Harsh Vardhan Maurya\.git`. Running `git init` directly inside `FirmFlow-AI/` prevents cross-repo contamination and keeps FirmFlow AI cleanly isolated.
2. **Tenant Isolation Guarantee:** `middleware/tenant.js` never trusts client-supplied `firm_id` for `firm_admin`, `manager`, or `team_user`. It enforces `req.user.firmId` from the database and rejects mismatched `X-Firm-Id` headers with `403`.
3. **Multi-Currency Math Rule:** Raw amounts in different currencies (`INR`, `USD`, `GBP`, `AED`, `EUR`) are never summed directly; every deal and lead stores `base_amount` converted into the firm's base currency.
4. **Dropdown History Integrity:** CRM entities store foreign keys to `dropdown_options(id)` with `ON DELETE RESTRICT`. Deactivating an option hides it from future forms without breaking existing rows.
5. **Localhost MySQL Environment:** Installed at `C:\Program Files\MySQL\MySQL Server 8.0`. Credentials remain strictly in local `.env` (never committed or documented).
