# Security Documentation — FirmFlow AI

| Metadata | Value |
| :--- | :--- |
| **Created At** | 2026-12-11 22:32:06 +05:30 |
| **Last Updated** | 2026-12-12 00:39:40 +05:30 |
| **Version** | 2.0 |

## 1. Authentication & Password Security
- All passwords are salted and hashed with `bcryptjs` (cost factor 10). Plaintext passwords are never stored or logged.
- Login endpoint is protected by `express-rate-limit` (50 attempts / 15 min window).
- JWTs are signed with `JWT_SECRET` from `.env` and expire in 8 hours; every request re-verifies user and firm active flags in MySQL.

## 2. Multi-Tenant Data Isolation & RBAC
- Firm roles (`firm_admin`, `manager`, `team_user`) have `req.tenantId` derived solely from the authenticated user's verified `firm_id` in MySQL. Any client attempt to pass a mismatched `X-Firm-Id` or `firm_id` receives HTTP `403`.
- Privilege escalation is prevented at API level: `firm_admin` cannot create, edit, or delete `super_app_admin` accounts.
- `team_user` cannot access Firm Management, User Management, or delete shared Customers/Contacts/Leads/Deals.

## 3. SQL Injection & Input Validation
- 100% parameterized prepared statements (`pool.execute(sql, params)`) via `mysql2/promise`.
- Dynamic sort columns are validated against explicit per-route allowlists (`parsePagination`).
- Request bodies and parameters are validated via `express-validator`.

## 4. Secrets, Encryption & Least-Privilege DB Access
- Credentials live strictly in local `.env` (excluded via `.gitignore`).
- AI provider API keys stored in `ai_api_keys` are encrypted using AES-256-GCM, decrypted only in-memory inside `aiOrchestrator.js` during authorized requests, and always returned masked (`key_masked`).
- AI agent prompts never include `password_hash`, `encrypted_key_ciphertext`, or cross-tenant rows (`WHERE firm_id = ?`).
- Dedicated MySQL user `firmflow_app` has privileges restricted solely to `firmflow_ai.*`.
