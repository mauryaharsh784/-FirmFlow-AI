# Technical Requirements Document (TRD) — FirmFlow AI

| Metadata | Value |
| :--- | :--- |
| **Project Name** | FirmFlow AI — AI-Powered Multi-Tenant CRM and Business Management System |
| **Document Version** | 1.1 |
| **Source BRD** | `documents/BRD.md` (v1.1) |
| **Created At** | 2026-12-11 22:22:16 +05:30 |
| **Last Updated** | 2026-12-12 00:39:40 +05:30 |
| **Author** | Senior Software Architect & Technical Reviewer |
| **Status** | Approved for Part A Implementation |

---

## 1. System Architecture Overview

FirmFlow AI follows a decoupled **Three-Tier Client–Server Architecture**:

1. **Presentation Layer (`frontend/`):** React 18+ SPA bundled with Vite, styled with Tailwind CSS, routed via React Router v6, and visualized with Recharts and Lucide icons. Communicates exclusively over REST/JSON with JWT Bearer authorization.
2. **Application & API Layer (`backend/`):** Node.js + Express.js REST API using layered separation (`routes` -> `middleware` -> `controllers` -> `services` -> `config/db`). Enforces authentication, 4-tier RBAC, tenant isolation, validation, currency conversion, and audit logging.
3. **Data Persistence Layer (`database/` + Localhost MySQL 8.0):** Schema `firmflow_ai` running on localhost MySQL 8.0, accessed via `mysql2/promise` connection pooling with parameterized prepared statements and ACID transactions.

```text
[ React + Vite + Tailwind + Recharts ]  (http://localhost:5173)
                  |
                  | HTTPS/HTTP REST JSON + Authorization: Bearer <JWT> + optional X-Firm-Id (Super Admin only)
                  v
[ Node.js + Express.js REST API ]       (http://localhost:5000/api)
  |-- Helmet, CORS, Rate Limiter, JSON Parser
  |-- Auth Middleware (JWT verify + DB active check)
  |-- Tenant Isolation Middleware (req.tenantId resolution)
  |-- RBAC Middleware (4-tier role guard)
  |-- Domain Services (Currency, Lead Conversion, Activity Logger, AI Scaffolding)
                  |
                  | mysql2/promise Pool (Parameterized SQL)
                  v
[ Localhost MySQL 8.0: firmflow_ai ]    (127.0.0.1:3306, least-privilege app user)
```

---

## 2. Technology Stack & Constraints

| Layer | Technology / Library | Purpose | Constraint |
| :--- | :--- | :--- | :--- |
| Frontend Framework | React.js + Vite | Fast SPA rendering & HMR | No SSR/Next.js required |
| Styling & Icons | Tailwind CSS + `lucide-react` | Original FirmFlow AI SaaS UI | Do not copy HubSpot assets |
| Routing | `react-router-dom` | Protected & role-gated routes | Client + server enforcement |
| Charts | `recharts` | KPI trends, funnels, pipeline charts | Always render converted base currency |
| Backend Runtime | Node.js + Express.js | REST API server | Clean modular ESM/CommonJS |
| Database Driver | `mysql2/promise` | Async connection pooling | Parameterized `?` queries only |
| Database Engine | Localhost MySQL 8.0 (`firmflow_ai`) | Relational ACID persistence | **No** MongoDB, Firebase, Supabase, or cloud DB |
| Auth & Crypto | `jsonwebtoken`, `bcryptjs` | JWT auth + salted password hashing | Never store plaintext passwords |
| Validation & Security | `express-validator`, `helmet`, `cors`, `express-rate-limit` | Input validation, headers, rate limiting | Secrets strictly in `.env` |

---

## 3. Multi-Tenant Architecture & Four-Tier RBAC

### 3.1 Tenant Isolation Design
1. Every tenant-scoped table (`users` [nullable for super admin], `customers`, `contacts`, `leads`, `deals`, `tasks`, `pipeline_stages`, `exchange_rates`, `dropdown_options`, `help_topics`, `activity_logs`, `ai_*`) carries `firm_id`.
2. **Server-Derived Tenant Context (`middleware/tenant.js`):**
   - For `firm_admin`, `manager`, and `team_user`: `req.tenantId` is **unconditionally assigned** from the authenticated user's verified database `firm_id`. Any `firm_id` supplied in `req.body`, `req.query`, or `req.params` is ignored or rejected with `403 Forbidden` if tampered.
   - For `super_app_admin`: `req.tenantId` defaults to `null` (platform view) unless explicitly scoped via `X-Firm-Id` header or `?firmId=` query parameter, which is validated against `firms.id`.
   - Every SQL `SELECT`, `UPDATE`, and `DELETE` on tenant tables includes `AND firm_id = ?` (bound to `req.tenantId`), ensuring zero cross-tenant leakage even if an ID from another firm is guessed.

### 3.2 Four-Tier RBAC Matrix

| Capability / Module | `super_app_admin` | `firm_admin` | `manager` | `team_user` |
| :--- | :---: | :---: | :---: | :---: |
| Platform Firms CRUD (`Firm Management`) | Full | None | None | None |
| Cross-Firm Context Switching | Full | None | None | None |
| User Management (Firm Users) | Full (All Firms) | Full (Own Firm, <= `firm_admin`) | Read-Only Team List | None |
| Customers CRUD | Scoped Firm | Full (Own Firm) | Full (Own Firm) | Read/Create/Edit Assigned; No Delete |
| Contacts CRUD | Scoped Firm | Full (Own Firm) | Full (Own Firm) | Read/Create/Edit Own/Firm; No Delete |
| Leads CRUD & Lead Conversion | Scoped Firm | Full (Own Firm) | Full (Own Firm) | Read/Create/Edit/Convert Assigned |
| Deals CRUD & Visual Sales Pipeline | Scoped Firm | Full (Own Firm) | Full (Own Firm) | Read/Create/Edit/Move Assigned |
| Tasks CRUD | Scoped Firm | Full (Own Firm) | Full (Own Firm) | Full on Own/Assigned Tasks |
| Reports & Analytics | Platform + Scoped | Full (Own Firm) | Full (Own Firm) | Scoped to Own/Firm Summary |
| Activity Logs | Platform + Scoped | Full (Own Firm) | Read (Own Firm) | Read Own Actions |
| Settings: Currency & Exchange Rates | Global + Scoped | Full (Own Firm) | Read-Only | Read-Only |
| Settings: Dropdown Management | Global + Scoped | Full (Own Firm) | Read-Only | Read-Only |
| Settings: Contextual Help Editor | Global + Scoped | Full (Own Firm) | Read-Only | Read-Only |
| Settings: AI Keys / Routing / Agents (Part A Scaffolding) | Global + Scoped | Full (Own Firm) | View Agents Only | View Own Agent Only |
| User Profile & Password Change | Own Profile | Own Profile | Own Profile | Own Profile |

---

## 4. Multi-Country & Multi-Currency Technical Design

- **Countries Seeded:** `IN` (India, `+91`, `INR`), `US` (United States, `+1`, `USD`), `GB` (United Kingdom, `+44`, `GBP`), `AE` (United Arab Emirates, `+971`, `AED`), `DE` (Germany, `+49`, `EUR`).
- **Currencies Seeded:** `INR` (`₹`, 2 decimals), `USD` (`$`, 2 decimals), `GBP` (`£`, 2 decimals), `AED` (`د.إ`, 2 decimals), `EUR` (`€`, 2 decimals).
- **Exchange Rate Lookup Resolution:**
  1. If `from_currency === to_currency`, rate = `1.000000`.
  2. Look up firm-specific active rate (`firm_id = req.tenantId AND from_currency = ? AND to_currency = ?`).
  3. Fallback to global rate (`firm_id IS NULL AND from_currency = ? AND to_currency = ?`).
  4. Fallback to inverse rate (`1 / reverse_rate`) or triangulated via `USD` if direct pair is absent.
- **Storage & Aggregation Rule:** Deals and Leads store `(amount, currency_code, exchange_rate_used, base_amount)`. All SQL `SUM(...)` queries for KPIs, pipeline columns, and Recharts series aggregate **`base_amount`** exclusively, preventing invalid mixed-currency math.
- **Demo Rate Flag:** Seeded rates set `is_demo_rate = 1`; the UI surfaces a visible `"Demo Rates"` indicator wherever converted totals or rate tables appear.

---

## 5. Database Schema Summary (`firmflow_ai`)

Full DDL resides in `database/Create_Tables.sql` and table dictionary in `documents/Database_Tables.md`. Core tables:
1. `countries`, `currencies`, `exchange_rates` — Reference & FX rates.
2. `firms` — Tenant master table (`id`, `name`, `slug`, `country_code`, `base_currency_code`, `plan_tier`, `max_users`, `is_active`).
3. `users` — Auth & RBAC (`id`, `firm_id`, `full_name`, `email`, `password_hash`, `role`, `is_active`).
4. `dropdown_categories`, `dropdown_options` — Dynamic dropdown metadata (`firm_id` nullable for global defaults + firm overrides, `is_active`, `sort_order`).
5. `help_topics` — Contextual `?` help content per `section_key` (`firm_id` nullable for global default + firm override).
6. `pipeline_stages` — Firm-configurable Kanban columns (`firm_id`, `name`, `sort_order`, `probability_pct`, `color_hex`, `is_won`, `is_lost`).
7. `customers`, `contacts`, `leads`, `deals`, `tasks` — Core CRM entities with strict `firm_id` FK and normalized links to `dropdown_options`, `countries`, `currencies`, and `users`.
8. `activity_logs` — Immutable audit log (`firm_id`, `user_id`, `user_role`, `action`, `entity_type`, `entity_id`, `description`, `metadata_json`, `ip_address`).
9. `ai_api_keys`, `ai_model_routes`, `ai_agents`, `ai_execution_logs` — Part A schema readiness for Part B multi-key failover, task routing, and role-specific AI agents.

---

## 6. REST API Architecture (`/api/*`)

All endpoints return consistent JSON envelopes: `{ success: true, data, meta? }` or `{ success: false, message, errors? }`.

- **Auth:** `POST /api/auth/login`, `GET /api/auth/me`, `PUT /api/auth/profile`, `PUT /api/auth/password`
- **Firms (Super Admin):** `GET/POST /api/firms`, `GET/PUT/PATCH /api/firms/:id`
- **Users:** `GET/POST /api/users`, `GET/PUT/DELETE /api/users/:id`
- **Dashboard & Reports:** `GET /api/dashboard/summary`, `GET /api/reports/overview`
- **Customers:** `GET/POST /api/customers`, `GET/PUT/DELETE /api/customers/:id`
- **Contacts:** `GET/POST /api/contacts`, `GET/PUT/DELETE /api/contacts/:id`
- **Leads & Conversion:** `GET/POST /api/leads`, `GET/PUT/DELETE /api/leads/:id`, `POST /api/leads/:id/convert`
- **Deals & Pipeline:** `GET/POST /api/deals`, `GET/PUT/DELETE /api/deals/:id`, `PATCH /api/deals/:id/stage`, `GET/POST/PUT/DELETE /api/pipeline-stages`
- **Tasks:** `GET/POST /api/tasks`, `GET/PUT/DELETE /api/tasks/:id`, `PATCH /api/tasks/:id/status`
- **Activity Logs:** `GET /api/activity-logs`
- **Dynamic Dropdowns:** `GET /api/dropdowns`, `GET /api/dropdowns/categories`, `POST/PUT/PATCH/DELETE /api/dropdowns/options/:id?`
- **Contextual Help:** `GET /api/help/:sectionKey`, `GET /api/help`, `POST/PUT /api/help`
- **Countries, Currencies & FX:** `GET /api/currencies/countries`, `GET /api/currencies`, `GET/POST/PUT /api/currencies/rates`
- **AI Readiness (Part A Scaffolding):** `GET/POST/PUT/DELETE /api/ai/keys`, `GET/POST/PUT /api/ai/routes`, `GET/PUT /api/ai/agents`

---

## 7. Dynamic Help System & Database-Driven Dropdowns

### 7.1 Contextual Help (`?`)
- Reusable `<HelpDrawer sectionKey="..." />` component attached to `<PageHeader title="..." sectionKey="..." />` on every module.
- Fetches `GET /api/help/:sectionKey`, resolving firm-specific topic first, then platform default (`firm_id IS NULL`).
- Admins (`super_app_admin`, `firm_admin`) manage entries in **Settings > Help Management**.

### 7.2 Database-Driven Dropdowns
- Frontend `useDropdowns(categories)` hook queries `GET /api/dropdowns?categories=...&includeInactive=false`.
- **Settings > Dropdown Management** lets admins create, rename, color-tag, reorder (`sort_order`), and toggle `is_active`.
- Because `customers`, `contacts`, `leads`, `deals`, and `tasks` store foreign keys (`*_option_id`) to `dropdown_options(id)` with `ON DELETE RESTRICT`, deactivating an option preserves historical labels via `LEFT JOIN` while hiding inactive options from new-record selectors.

---

## 8. AI Key Management, Failover, Routing & Agents (Part A Scaffolding -> Part B)

- **Part A Implementation:**
  - `ai_api_keys` stores encrypted/masked keys (`AES-256-GCM` using `AI_ENCRYPTION_SECRET` from `.env`, returning only `key_masked` such as `sk-proj-****8f2a` to the frontend).
  - Supports multiple keys per provider, `is_active` selection, `priority_order` for provider-compliant failover (automatic cooldown tracking on rate limits without violating provider terms), and `ai_model_routes` mapping `task_type` + `target_role` to primary/fallback models.
  - `ai_agents` defines 4 role-specific agents (`Platform Governance Copilot`, `Firm Operations Strategist`, `Sales Pipeline Manager AI`, `Deal & Task Productivity Assistant`).
  - **Part A Safeguard:** Backend exposes configuration CRUD and a deterministic dry-run preview endpoint (`mode: "PART_A_SCAFFOLDING"`). **Zero outbound HTTP calls** to OpenAI/Anthropic/Gemini/Groq are made in Part A.

---

## 9. Security Architecture

1. **Passwords:** `bcryptjs` with salt rounds = 10; password hashes never serialized in API responses.
2. **JWT:** Signed with `JWT_SECRET`, 8h expiry, verified on every protected request alongside live DB `is_active` check on both `users` and `firms`.
3. **SQL Injection Defense:** 100% parameterized queries (`pool.execute(sql, params)`); dynamic `ORDER BY` columns validated against an explicit allowlist.
4. **Least-Privilege DB User:** `firmflow_app@localhost` granted permissions strictly on `firmflow_ai.*`.
5. **HTTP Hardening:** `helmet()`, strict `cors({ origin: process.env.FRONTEND_URL })`, `express-rate-limit` on `/api/auth/login`, input validation via `express-validator`.

---

## 10. Testing & Implementation Roadmap

### 10.1 Verification & Testing Scope
- Database schema creation & idempotent seed verification.
- API integration verification across all 4 roles (login, CRUD, cross-tenant `403`/`404` isolation, role escalation prevention, lead conversion transaction, FX conversion math, dropdown deactivation preservation, help CRUD, persistence across restart).
- Frontend UI build (`npm run build`) and live end-to-end verification in browser/API.

### 10.2 Implementation Roadmap
1. **Phase 1:** Documentation baseline (`BRD.md`, `TRD.md`, `Requirements_Verification.md`) & repository hygiene (`.gitignore`, `.env.example`).
2. **Phase 2:** MySQL DDL (`Create_Tables.sql`) & idempotent multi-firm seed (`seed.js` / `seed.sql`).
3. **Phase 3:** Express.js backend (auth, tenant/RBAC middleware, all 15+ route groups, services).
4. **Phase 4:** React + Vite + Tailwind frontend (layout, 4-role dashboards, CRM CRUD, Kanban pipeline, Recharts analytics, Settings hubs, `?` help system).
5. **Phase 5:** Complete 17-file documentation suite + `README.md`.
6. **Phase 6:** Local dependency installation, DB initialization, server startup, automated & manual verification.

---

## 11. Identified BRD Gaps & Resolutions (Review Findings)

Because the workspace initially contained no pre-existing `documents/BRD.md` or `documents/TRD.md`, the following ambiguities were identified and explicitly resolved across both `BRD.md` and `TRD.md`:

| # | Gap / Ambiguity | Resolution Applied in BRD & TRD |
| :--- | :--- | :--- |
| 1 | **Missing Initial `BRD.md` and `TRD.md`** | Authored aligned `BRD.md` and `TRD.md` from scratch covering all 16 official NCLC requirements and Part A/B boundaries. |
| 2 | **Mixed-Currency Aggregation Risk** | Mandated `base_amount` storage at transaction save/update using `exchange_rates`, forbidding raw cross-currency summation. |
| 3 | **Part A vs. Part B AI Boundary** | Clearly separated Part A (DB schema, encrypted key storage, routing rules, role-agent definitions, Settings UI scaffolding) from Part B (live external LLM API calls). |
| 4 | **Deactivated Dropdown History** | Used `dropdown_options(id)` foreign keys with `ON DELETE RESTRICT` + `is_active` filtering so historical records retain labels. |
| 5 | **Super Admin Tenant Scope** | Specified `firm_id = NULL` for `super_app_admin` with optional validated `X-Firm-Id` / `?firmId=` scoping, while locking firm roles to JWT/DB `firm_id`. |
