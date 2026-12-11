# Database Relationships — FirmFlow AI

| Metadata | Value |
| :--- | :--- |
| **Database** | `firmflow_ai` (MySQL 8.0, InnoDB) |
| **Created At** | 2026-12-12 00:39:40 +05:30 |
| **Last Updated** | 2026-12-12 00:39:40 +05:30 |
| **Version** | 1.0 |

## Module-to-Table Primary Key, Foreign Key & Relationship Map

| Module | Primary Table | Primary Key | Foreign Keys | Related Tables |
| :--- | :--- | :--- | :--- | :--- |
| **Firms** | `firms` | `id` | `country_code -> countries(code)`, `base_currency_code -> currencies(code)` | `users`, `pipeline_stages`, `customers`, `contacts`, `leads`, `deals`, `tasks`, `exchange_rates`, `dropdown_options`, `help_topics`, `activity_logs`, `ai_api_keys`, `ai_model_routes`, `ai_agents`, `ai_failover_events`, `ai_saved_drafts` |
| **Users & RBAC** | `users` | `id` | `firm_id -> firms(id)` | `customers(owner_id)`, `contacts(owner_id)`, `leads(owner_id)`, `deals(owner_id)`, `tasks(assigned_to)`, `activity_logs(user_id)`, `ai_execution_logs(user_id)` |
| **Customers** | `customers` | `id` | `firm_id -> firms(id)`, `industry_option_id -> dropdown_options(id)`, `status_option_id -> dropdown_options(id)`, `country_code -> countries(code)`, `currency_code -> currencies(code)`, `owner_id -> users(id)` | `contacts`, `deals`, `leads(converted_customer_id)` |
| **Contacts** | `contacts` | `id` | `firm_id -> firms(id)`, `customer_id -> customers(id)`, `status_option_id -> dropdown_options(id)`, `department_option_id`, `owner_id -> users(id)` | `customers`, `deals`, `leads(converted_contact_id)` |
| **Leads & Conversion** | `leads` | `id` | `firm_id -> firms(id)`, `country_code`, `currency_code`, `source_option_id`, `status_option_id`, `priority_option_id -> dropdown_options(id)`, `converted_customer_id`, `converted_contact_id`, `converted_deal_id` | `customers`, `contacts`, `deals`, `dropdown_options` |
| **Deals & Pipeline** | `deals` | `id` | `firm_id -> firms(id)`, `customer_id -> customers(id)`, `contact_id -> contacts(id)`, `stage_id -> pipeline_stages(id)`, `currency_code -> currencies(code)`, `lost_reason_option_id -> dropdown_options(id)`, `owner_id -> users(id)` | `pipeline_stages`, `customers`, `contacts`, `exchange_rates` |
| **Tasks** | `tasks` | `id` | `firm_id -> firms(id)`, `priority_option_id`, `status_option_id`, `type_option_id -> dropdown_options(id)`, `assigned_to -> users(id)` | `deals`, `leads`, `customers`, `contacts`, `dropdown_options` |
| **Dynamic Dropdowns** | `dropdown_options` | `id` | `firm_id -> firms(id)`, `category_key -> dropdown_categories(category_key)` | `customers`, `contacts`, `leads`, `deals`, `tasks` (`ON DELETE RESTRICT` preserves historical refs) |
| **Contextual Help** | `help_topics` | `id` | `firm_id -> firms(id)`, `updated_by -> users(id)` | `firms`, `users` |
| **AI Keys & Routing** | `ai_api_keys`, `ai_model_routes`, `ai_models_catalog` | `id` | `firm_id -> firms(id)`, `created_by -> users(id)` | `ai_failover_events`, `ai_execution_logs` |
| **AI Agents & Logs** | `ai_agents`, `ai_execution_logs`, `ai_failover_events`, `ai_saved_drafts` | `id` | `firm_id -> firms(id)`, `user_id -> users(id)`, `agent_id -> ai_agents(id)` | `tasks` (via human-approved Task Automation), `users`, `firms` |
