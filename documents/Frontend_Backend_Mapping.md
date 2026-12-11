# Frontend, Backend & Database Mapping — FirmFlow AI

| Metadata | Value |
| :--- | :--- |
| **Created At** | 2026-12-11 22:32:06 +05:30 |
| **Last Updated** | 2026-12-12 00:39:40 +05:30 |
| **Version** | 2.0 (Part A + Part B) |

| Frontend Route & Page | Backend API Endpoints | Primary MySQL Tables | Primary Key | Key Foreign Keys & Related Tables |
| :--- | :--- | :--- | :--- | :--- |
| `/login` (`LoginPage.jsx`) | `POST /api/auth/login` | `users` | `id` | `firm_id -> firms(id)`, writes `activity_logs` |
| `/` (`DashboardPage.jsx`) | `GET /api/dashboard/summary` | `firms`, `deals`, `leads`, `tasks` | `id` | `firm_id`, `stage_id`, `owner_id`, `activity_logs` |
| `/firms` (`FirmsPage.jsx`) | `GET/POST/PUT /api/firms`, `PATCH /toggle-active` | `firms` | `id` | `country_code -> countries`, `base_currency_code -> currencies` |
| `/users` (`UsersPage.jsx`) | `GET/POST/PUT/DELETE /api/users` | `users` | `id` | `firm_id -> firms(id)`, role from `dropdown_options(system_role)` |
| `/customers` (`CustomersPage.jsx`) | `GET/POST/PUT/DELETE /api/customers` | `customers` | `id` | `firm_id`, `industry_option_id`, `status_option_id`, `contacts`, `deals` |
| `/contacts` (`ContactsPage.jsx`) | `GET/POST/PUT/DELETE /api/contacts` | `contacts` | `id` | `firm_id`, `customer_id -> customers(id)`, `department_option_id`, `status_option_id` |
| `/leads` (`LeadsPage.jsx`) | `GET/POST/PUT/DELETE /api/leads`, `POST /:id/convert` | `leads` | `id` | `firm_id`, `converted_customer_id`, `converted_contact_id`, `converted_deal_id` |
| `/deals` (`DealsPage.jsx`) | `GET/POST/PUT/DELETE /api/deals` | `deals` | `id` | `firm_id`, `customer_id`, `contact_id`, `stage_id`, `currency_code` |
| `/pipeline` (`PipelinePage.jsx`) | `GET /api/pipeline-stages`, `PATCH /api/deals/:id/stage` | `pipeline_stages`, `deals` | `id` | `firm_id -> firms(id)`, `stage_id -> pipeline_stages(id)` |
| `/tasks` (`TasksPage.jsx`) | `GET/POST/PUT/DELETE /api/tasks` | `tasks` | `id` | `firm_id`, `priority_option_id`, `status_option_id`, `type_option_id`, `assigned_to` |
| `/ai-agents` (`AiAgentsPage.jsx`) | `GET /api/ai/agents`, `POST /agents/:key/run`, `/approve-tasks`, `/drafts` | `ai_agents`, `ai_execution_logs`, `ai_saved_drafts` | `id` | `firm_id`, `agent_id`, `user_id`, inserts approved `tasks` |
| `/reports` (`ReportsPage.jsx`) | `GET /api/reports/overview` | `deals`, `leads`, `users` | `id` | `firm_id`, `stage_id`, `currency_code`, `exchange_rates` |
| `/activity-logs` (`ActivityLogsPage.jsx`) | `GET /api/activity-logs` | `activity_logs` | `id` | `firm_id -> firms(id)`, `user_id -> users(id)` |
| `/settings` (`SettingsPage.jsx`) | `/api/ai/keys`, `/api/ai/routes`, `/api/ai/failover-events`, `/api/dropdowns/*`, `/api/currencies/*`, `/api/help/*`, `/api/pipeline-stages/*` | `ai_api_keys`, `ai_model_routes`, `ai_failover_events`, `ai_models_catalog`, `dropdown_categories`, `dropdown_options`, `exchange_rates`, `help_topics`, `pipeline_stages` | `id` | `firm_id`, `category_key`, `primary_key_id`, `backup_key_id` |
| `/profile` (`ProfilePage.jsx`) | `PUT /api/auth/profile`, `PUT /api/auth/password` | `users` | `id` | `firm_id -> firms(id)` |
| `?` Help Drawer (`HelpDrawer.jsx`) | `GET /api/help/:sectionKey` | `help_topics` | `id` | `firm_id -> firms(id)`, `updated_by -> users(id)` |
