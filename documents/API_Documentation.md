# API Documentation — FirmFlow AI

| Metadata | Value |
| :--- | :--- |
| **Base URL** | `http://localhost:5000/api` |
| **Created At** | 2026-12-11 22:32:06 +05:30 |
| **Last Updated** | 2026-12-12 00:39:40 +05:30 |
| **Version** | 2.0 (Part A + Part B) |

All protected endpoints require `Authorization: Bearer <token>`. Super App Admin may optionally pass `X-Firm-Id: <firmId>`.

## Endpoints Summary

| Module | Method & Path | Allowed Roles | Purpose |
| :--- | :--- | :--- | :--- |
| Health | `GET /api/health` | Public | Verify Express + MySQL connectivity |
| Auth | `POST /api/auth/login` | Public | Authenticate user & issue JWT |
| Auth | `GET /api/auth/me` | All Auth | Current authenticated user context |
| Auth | `PUT /api/auth/profile`, `PUT /api/auth/password` | All Auth | Update profile or change password |
| Firms | `GET/POST /api/firms`, `PUT /api/firms/:id`, `PATCH /api/firms/:id/toggle-active` | `super_app_admin` | Multi-tenant firm governance |
| Users | `GET /api/users` | All Auth (firm-scoped) | List/filter users |
| Users | `POST/PUT/DELETE /api/users/:id?` | `super_app_admin`, `firm_admin` | User CRUD with anti-escalation |
| Dashboard | `GET /api/dashboard/summary` | All Auth | Platform or firm KPIs & charts |
| Customers | `GET/POST/PUT/DELETE /api/customers/:id?` | All Auth (Delete: >= Manager) | Customer CRUD + 360° detail |
| Contacts | `GET/POST/PUT/DELETE /api/contacts/:id?` | All Auth (Delete: >= Manager) | Contact CRUD |
| Leads | `GET/POST/PUT/DELETE /api/leads/:id?` | All Auth (Delete: >= Manager) | Lead CRUD |
| Lead Convert | `POST /api/leads/:id/convert` | All Auth | Transactional Lead -> Customer/Contact/Deal |
| Deals | `GET/POST/PUT/DELETE /api/deals/:id?` | All Auth (Delete: >= Manager) | Deal CRUD with FX conversion |
| Deal Stage | `PATCH /api/deals/:id/stage` | All Auth | Move Kanban stage & status |
| Pipeline | `GET /api/pipeline-stages`, `POST/PUT /api/pipeline-stages/:id?` | Read: All; Write: Admins | Firm pipeline stages |
| Tasks | `GET/POST/PUT/DELETE /api/tasks/:id?` | All Auth (Team User: own/assigned) | Task CRUD |
| Reports | `GET /api/reports/overview` | All Auth | Multi-currency FX & rep analytics |
| Logs | `GET /api/activity-logs` | All Auth (scoped by role/firm) | Immutable audit trail |
| Dropdowns | `GET /api/dropdowns`, `GET /api/dropdowns/categories` | All Auth | Fetch active/all DB dropdowns |
| Dropdowns | `POST /api/dropdowns/categories`, `POST/PUT/PATCH /api/dropdowns/options/...` | `super_app_admin`, `firm_admin` | Create categories & manage options (`is_system_locked` protected) |
| Help | `GET /api/help`, `GET /api/help/:sectionKey` | All Auth | Fetch contextual `?` help |
| Help | `PUT /api/help/:sectionKey` | `super_app_admin`, `firm_admin` | Create/update contextual help |
| Currencies | `GET /api/currencies/countries`, `currencies`, `rates` | All Auth | Reference countries, currencies, FX |
| Currencies | `POST /api/currencies/rates`, `PUT /api/currencies/firm-base-currency` | `super_app_admin`, `firm_admin` | Configure FX & base currency |
| AI Keys & Routing | `GET /api/ai/catalog`, `GET/POST/PUT/DELETE /api/ai/keys`, `PATCH /primary`, `PATCH /toggle`, `POST /:id/test`, `PUT /api/ai/routes/:taskType`, `GET /api/ai/failover-events` | `super_app_admin`, `firm_admin` (catalog/routes/events readable by auth) | Encrypted key vault, connectivity test, task routing, failover logs |
| AI Agents & Drafts | `GET /api/ai/agents`, `POST /api/ai/agents/:agentKey/run`, `GET /api/ai/agents/executions`, `POST /approve-tasks`, `POST /reject-tasks`, `GET/POST/DELETE /api/ai/drafts` | Role-scoped per agent | Execute 8 CRM AI agents, human task approval gate, email draft persistence |
