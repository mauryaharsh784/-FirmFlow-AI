# Changelog — FirmFlow AI

| Metadata | Value |
| :--- | :--- |
| **Created At** | 2026-12-11 22:32:06 +05:30 |
| **Last Updated** | 2026-12-12 00:39:40 +05:30 |
| **Version** | 2.0 |

## [2.0.0] — 2026-12-12 (NCLC Part B Release)
- **Database Migration (`002_part_b_upgrade.sql` / `migratePartB.js`):** Non-destructively added `ai_models_catalog`, `ai_failover_events`, `ai_saved_drafts`, plus token usage limits, connectivity status, approval workflow columns, and 8 new dynamic dropdown categories.
- **Prompt 7 (API Keys & Automatic Failover):** Implemented AES-256-GCM decrypt/mask vault, live connectivity tester, task-based model routing for 6 AI tasks, exponential backoff, provider-compliant failover, and clearly labeled Local Sandbox provider.
- **Prompt 8 (8 Role-Specific AI Agents):** Built `AiAgentsPage.jsx` & `aiAgentService.js` with Business Intelligence, Lead Scoring, Deal Coach, Email Drafting (copy/save), Task Automation (human approval gate), Sales Report, Data Validation, and Marketing Image agents grounded in real MySQL tenant data.
- **Prompt 9 & 10 (Backup, Git & E2E Testing):** Created pre-migration SQL dump, portable source backup ZIP, standalone Git repository, and 4 passing integration/E2E test suites.
- **Prompt 11 (Dynamic Dropdown Audit):** Eliminated hardcoded business dropdown arrays across all frontend modules and added category creation + `is_system_locked` RBAC protection.

## [1.0.0] — 2026-12-11 (NCLC Part A Release)
- **Documentation:** Created complete 18-file documentation suite (`BRD.md`, `TRD.md`, `Requirements_Verification.md`, `TD.md`, `Use_Cases.md`, `User_Stories.md`, `User_Manual.md`, `Database_Tables.md`, `Create_Tables.sql`, `Prompt_History.md`, `Memory.md`, `Test_Cases.md`, `API_Documentation.md`, `ER_Diagram.md`, `Frontend_Backend_Mapping.md`, `Installation_Guide.md`, `Security_Documentation.md`, `Changelog.md`).
- **Database:** Designed 19-table MySQL 8.0 schema (`firmflow_ai`) and idempotent multi-firm seed script (3 firms, 4 roles, 18 customers, 18 contacts, 30 leads, 24 deals, 36 tasks, dropdowns, help topics, FX rates, AI Part A scaffolding).
- **Backend:** Implemented Node.js + Express.js REST API with JWT auth, 4-tier RBAC, strict tenant isolation, transactional lead conversion, FX conversion, dynamic dropdowns, contextual help, and AES-256-GCM AI key vault scaffolding.
- **Frontend:** Built React.js + Vite + Tailwind CSS + Recharts SaaS application with collapsible sidebar, 4-role dashboards, full CRUD modules, Kanban Sales Pipeline, `?` Help Drawer, and Settings hubs.
