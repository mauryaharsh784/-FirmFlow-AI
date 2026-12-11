-- ============================================================================
-- FirmFlow AI - MySQL 8.0 Relational Database Schema
-- Database: firmflow_ai
-- Created At: 2026-12-11 22:24:00 +05:30
-- Last Updated: 2026-12-11 22:24:00 +05:30
-- ============================================================================

CREATE DATABASE IF NOT EXISTS firmflow_ai
  CHARACTER SET utf8mb4
  COLLATE utf8mb4_unicode_ci;

USE firmflow_ai;

-- 1. Countries Reference Table
CREATE TABLE IF NOT EXISTS countries (
  code CHAR(2) NOT NULL,
  name VARCHAR(100) NOT NULL,
  phone_code VARCHAR(16) NOT NULL,
  default_currency_code CHAR(3) NOT NULL,
  is_active TINYINT(1) NOT NULL DEFAULT 1,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (code),
  UNIQUE KEY uq_countries_name (name)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 2. Currencies Reference Table
CREATE TABLE IF NOT EXISTS currencies (
  code CHAR(3) NOT NULL,
  name VARCHAR(80) NOT NULL,
  symbol VARCHAR(12) NOT NULL,
  decimal_places TINYINT UNSIGNED NOT NULL DEFAULT 2,
  is_active TINYINT(1) NOT NULL DEFAULT 1,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (code),
  UNIQUE KEY uq_currencies_name (name)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 3. Firms (Multi-Tenant Master Table)
CREATE TABLE IF NOT EXISTS firms (
  id INT UNSIGNED NOT NULL AUTO_INCREMENT,
  name VARCHAR(150) NOT NULL,
  slug VARCHAR(100) NOT NULL,
  country_code CHAR(2) NOT NULL,
  base_currency_code CHAR(3) NOT NULL,
  industry VARCHAR(100) NULL,
  email VARCHAR(160) NULL,
  phone VARCHAR(40) NULL,
  address TEXT NULL,
  plan_tier ENUM('starter', 'growth', 'enterprise') NOT NULL DEFAULT 'growth',
  max_users INT UNSIGNED NOT NULL DEFAULT 25,
  is_active TINYINT(1) NOT NULL DEFAULT 1,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_firms_slug (slug),
  KEY idx_firms_country (country_code),
  KEY idx_firms_currency (base_currency_code),
  CONSTRAINT fk_firms_country FOREIGN KEY (country_code) REFERENCES countries(code) ON UPDATE CASCADE ON DELETE RESTRICT,
  CONSTRAINT fk_firms_currency FOREIGN KEY (base_currency_code) REFERENCES currencies(code) ON UPDATE CASCADE ON DELETE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 4. Users (Four-Tier RBAC + Tenant Binding)
CREATE TABLE IF NOT EXISTS users (
  id INT UNSIGNED NOT NULL AUTO_INCREMENT,
  firm_id INT UNSIGNED NULL,
  full_name VARCHAR(120) NOT NULL,
  email VARCHAR(160) NOT NULL,
  password_hash VARCHAR(255) NOT NULL,
  role ENUM('super_app_admin', 'firm_admin', 'manager', 'team_user') NOT NULL,
  job_title VARCHAR(100) NULL,
  phone VARCHAR(40) NULL,
  timezone VARCHAR(64) NOT NULL DEFAULT 'UTC',
  is_active TINYINT(1) NOT NULL DEFAULT 1,
  last_login_at DATETIME NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_users_email (email),
  KEY idx_users_firm_role (firm_id, role),
  CONSTRAINT fk_users_firm FOREIGN KEY (firm_id) REFERENCES firms(id) ON UPDATE CASCADE ON DELETE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 5. Exchange Rates (Global Defaults + Firm Overrides)
CREATE TABLE IF NOT EXISTS exchange_rates (
  id INT UNSIGNED NOT NULL AUTO_INCREMENT,
  firm_id INT UNSIGNED NULL,
  from_currency CHAR(3) NOT NULL,
  to_currency CHAR(3) NOT NULL,
  rate DECIMAL(18, 6) NOT NULL,
  is_demo_rate TINYINT(1) NOT NULL DEFAULT 1,
  effective_date DATE NOT NULL,
  updated_by INT UNSIGNED NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  KEY idx_fx_lookup (firm_id, from_currency, to_currency),
  CONSTRAINT fk_fx_firm FOREIGN KEY (firm_id) REFERENCES firms(id) ON UPDATE CASCADE ON DELETE CASCADE,
  CONSTRAINT fk_fx_from_curr FOREIGN KEY (from_currency) REFERENCES currencies(code) ON UPDATE CASCADE ON DELETE RESTRICT,
  CONSTRAINT fk_fx_to_curr FOREIGN KEY (to_currency) REFERENCES currencies(code) ON UPDATE CASCADE ON DELETE RESTRICT,
  CONSTRAINT fk_fx_updated_by FOREIGN KEY (updated_by) REFERENCES users(id) ON UPDATE CASCADE ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 6. Database-Driven Dropdown Categories
CREATE TABLE IF NOT EXISTS dropdown_categories (
  id INT UNSIGNED NOT NULL AUTO_INCREMENT,
  category_key VARCHAR(64) NOT NULL,
  label VARCHAR(100) NOT NULL,
  description VARCHAR(255) NULL,
  is_system TINYINT(1) NOT NULL DEFAULT 1,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_dropdown_cat_key (category_key)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 7. Database-Driven Dropdown Options (Global Defaults + Firm-Specific)
CREATE TABLE IF NOT EXISTS dropdown_options (
  id INT UNSIGNED NOT NULL AUTO_INCREMENT,
  firm_id INT UNSIGNED NULL,
  category_key VARCHAR(64) NOT NULL,
  option_value VARCHAR(80) NOT NULL,
  option_label VARCHAR(120) NOT NULL,
  color_hex VARCHAR(16) NOT NULL DEFAULT '#64748b',
  sort_order INT NOT NULL DEFAULT 0,
  is_active TINYINT(1) NOT NULL DEFAULT 1,
  is_default TINYINT(1) NOT NULL DEFAULT 0,
  created_by INT UNSIGNED NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  KEY idx_dd_opt_firm_cat (firm_id, category_key, is_active, sort_order),
  CONSTRAINT fk_dd_opt_firm FOREIGN KEY (firm_id) REFERENCES firms(id) ON UPDATE CASCADE ON DELETE CASCADE,
  CONSTRAINT fk_dd_opt_cat FOREIGN KEY (category_key) REFERENCES dropdown_categories(category_key) ON UPDATE CASCADE ON DELETE RESTRICT,
  CONSTRAINT fk_dd_opt_creator FOREIGN KEY (created_by) REFERENCES users(id) ON UPDATE CASCADE ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 8. Contextual Help Topics (Database-Driven '?' Icons)
CREATE TABLE IF NOT EXISTS help_topics (
  id INT UNSIGNED NOT NULL AUTO_INCREMENT,
  firm_id INT UNSIGNED NULL,
  section_key VARCHAR(64) NOT NULL,
  title VARCHAR(150) NOT NULL,
  summary VARCHAR(300) NOT NULL,
  content_markdown TEXT NOT NULL,
  tips_json JSON NULL,
  is_active TINYINT(1) NOT NULL DEFAULT 1,
  updated_by INT UNSIGNED NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  KEY idx_help_firm_section (firm_id, section_key, is_active),
  CONSTRAINT fk_help_firm FOREIGN KEY (firm_id) REFERENCES firms(id) ON UPDATE CASCADE ON DELETE CASCADE,
  CONSTRAINT fk_help_updater FOREIGN KEY (updated_by) REFERENCES users(id) ON UPDATE CASCADE ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 9. Sales Pipeline Stages (Firm-Specific Kanban Columns)
CREATE TABLE IF NOT EXISTS pipeline_stages (
  id INT UNSIGNED NOT NULL AUTO_INCREMENT,
  firm_id INT UNSIGNED NOT NULL,
  name VARCHAR(80) NOT NULL,
  slug VARCHAR(80) NOT NULL,
  sort_order INT NOT NULL DEFAULT 0,
  probability_pct TINYINT UNSIGNED NOT NULL DEFAULT 10,
  color_hex VARCHAR(16) NOT NULL DEFAULT '#3b82f6',
  is_won TINYINT(1) NOT NULL DEFAULT 0,
  is_lost TINYINT(1) NOT NULL DEFAULT 0,
  is_active TINYINT(1) NOT NULL DEFAULT 1,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_stage_firm_slug (firm_id, slug),
  KEY idx_stage_firm_order (firm_id, sort_order),
  CONSTRAINT fk_stage_firm FOREIGN KEY (firm_id) REFERENCES firms(id) ON UPDATE CASCADE ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 10. Customers (Accounts / Companies)
CREATE TABLE IF NOT EXISTS customers (
  id INT UNSIGNED NOT NULL AUTO_INCREMENT,
  firm_id INT UNSIGNED NOT NULL,
  name VARCHAR(160) NOT NULL,
  industry_option_id INT UNSIGNED NULL,
  status_option_id INT UNSIGNED NULL,
  country_code CHAR(2) NOT NULL,
  currency_code CHAR(3) NOT NULL,
  annual_revenue DECIMAL(15, 2) NOT NULL DEFAULT 0.00,
  website VARCHAR(200) NULL,
  email VARCHAR(160) NULL,
  phone VARCHAR(40) NULL,
  address TEXT NULL,
  notes TEXT NULL,
  owner_id INT UNSIGNED NULL,
  created_by INT UNSIGNED NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  KEY idx_customers_firm (firm_id, name),
  KEY idx_customers_owner (firm_id, owner_id),
  CONSTRAINT fk_cust_firm FOREIGN KEY (firm_id) REFERENCES firms(id) ON UPDATE CASCADE ON DELETE CASCADE,
  CONSTRAINT fk_cust_industry FOREIGN KEY (industry_option_id) REFERENCES dropdown_options(id) ON UPDATE CASCADE ON DELETE RESTRICT,
  CONSTRAINT fk_cust_status FOREIGN KEY (status_option_id) REFERENCES dropdown_options(id) ON UPDATE CASCADE ON DELETE RESTRICT,
  CONSTRAINT fk_cust_country FOREIGN KEY (country_code) REFERENCES countries(code) ON UPDATE CASCADE ON DELETE RESTRICT,
  CONSTRAINT fk_cust_currency FOREIGN KEY (currency_code) REFERENCES currencies(code) ON UPDATE CASCADE ON DELETE RESTRICT,
  CONSTRAINT fk_cust_owner FOREIGN KEY (owner_id) REFERENCES users(id) ON UPDATE CASCADE ON DELETE SET NULL,
  CONSTRAINT fk_cust_creator FOREIGN KEY (created_by) REFERENCES users(id) ON UPDATE CASCADE ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 11. Contacts (People linked to Customers)
CREATE TABLE IF NOT EXISTS contacts (
  id INT UNSIGNED NOT NULL AUTO_INCREMENT,
  firm_id INT UNSIGNED NOT NULL,
  customer_id INT UNSIGNED NULL,
  first_name VARCHAR(80) NOT NULL,
  last_name VARCHAR(80) NOT NULL,
  email VARCHAR(160) NULL,
  phone VARCHAR(40) NULL,
  job_title VARCHAR(100) NULL,
  department VARCHAR(100) NULL,
  status_option_id INT UNSIGNED NULL,
  is_primary TINYINT(1) NOT NULL DEFAULT 0,
  notes TEXT NULL,
  owner_id INT UNSIGNED NULL,
  created_by INT UNSIGNED NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  KEY idx_contacts_firm (firm_id, last_name, first_name),
  KEY idx_contacts_customer (firm_id, customer_id),
  CONSTRAINT fk_contact_firm FOREIGN KEY (firm_id) REFERENCES firms(id) ON UPDATE CASCADE ON DELETE CASCADE,
  CONSTRAINT fk_contact_customer FOREIGN KEY (customer_id) REFERENCES customers(id) ON UPDATE CASCADE ON DELETE SET NULL,
  CONSTRAINT fk_contact_status FOREIGN KEY (status_option_id) REFERENCES dropdown_options(id) ON UPDATE CASCADE ON DELETE RESTRICT,
  CONSTRAINT fk_contact_owner FOREIGN KEY (owner_id) REFERENCES users(id) ON UPDATE CASCADE ON DELETE SET NULL,
  CONSTRAINT fk_contact_creator FOREIGN KEY (created_by) REFERENCES users(id) ON UPDATE CASCADE ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 12. Leads (Pre-Conversion Prospects)
CREATE TABLE IF NOT EXISTS leads (
  id INT UNSIGNED NOT NULL AUTO_INCREMENT,
  firm_id INT UNSIGNED NOT NULL,
  first_name VARCHAR(80) NOT NULL,
  last_name VARCHAR(80) NOT NULL,
  company_name VARCHAR(160) NULL,
  email VARCHAR(160) NULL,
  phone VARCHAR(40) NULL,
  country_code CHAR(2) NOT NULL,
  currency_code CHAR(3) NOT NULL,
  estimated_value DECIMAL(15, 2) NOT NULL DEFAULT 0.00,
  base_estimated_value DECIMAL(15, 2) NOT NULL DEFAULT 0.00,
  source_option_id INT UNSIGNED NULL,
  status_option_id INT UNSIGNED NULL,
  priority_option_id INT UNSIGNED NULL,
  owner_id INT UNSIGNED NULL,
  notes TEXT NULL,
  is_converted TINYINT(1) NOT NULL DEFAULT 0,
  converted_at DATETIME NULL,
  converted_customer_id INT UNSIGNED NULL,
  converted_contact_id INT UNSIGNED NULL,
  converted_deal_id INT UNSIGNED NULL,
  created_by INT UNSIGNED NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  KEY idx_leads_firm_status (firm_id, is_converted, status_option_id),
  KEY idx_leads_owner (firm_id, owner_id),
  CONSTRAINT fk_lead_firm FOREIGN KEY (firm_id) REFERENCES firms(id) ON UPDATE CASCADE ON DELETE CASCADE,
  CONSTRAINT fk_lead_country FOREIGN KEY (country_code) REFERENCES countries(code) ON UPDATE CASCADE ON DELETE RESTRICT,
  CONSTRAINT fk_lead_currency FOREIGN KEY (currency_code) REFERENCES currencies(code) ON UPDATE CASCADE ON DELETE RESTRICT,
  CONSTRAINT fk_lead_source FOREIGN KEY (source_option_id) REFERENCES dropdown_options(id) ON UPDATE CASCADE ON DELETE RESTRICT,
  CONSTRAINT fk_lead_status FOREIGN KEY (status_option_id) REFERENCES dropdown_options(id) ON UPDATE CASCADE ON DELETE RESTRICT,
  CONSTRAINT fk_lead_priority FOREIGN KEY (priority_option_id) REFERENCES dropdown_options(id) ON UPDATE CASCADE ON DELETE RESTRICT,
  CONSTRAINT fk_lead_owner FOREIGN KEY (owner_id) REFERENCES users(id) ON UPDATE CASCADE ON DELETE SET NULL,
  CONSTRAINT fk_lead_conv_cust FOREIGN KEY (converted_customer_id) REFERENCES customers(id) ON UPDATE CASCADE ON DELETE SET NULL,
  CONSTRAINT fk_lead_conv_contact FOREIGN KEY (converted_contact_id) REFERENCES contacts(id) ON UPDATE CASCADE ON DELETE SET NULL,
  CONSTRAINT fk_lead_creator FOREIGN KEY (created_by) REFERENCES users(id) ON UPDATE CASCADE ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 13. Deals (Sales Opportunities & Pipeline Cards)
CREATE TABLE IF NOT EXISTS deals (
  id INT UNSIGNED NOT NULL AUTO_INCREMENT,
  firm_id INT UNSIGNED NOT NULL,
  title VARCHAR(180) NOT NULL,
  customer_id INT UNSIGNED NOT NULL,
  contact_id INT UNSIGNED NULL,
  stage_id INT UNSIGNED NOT NULL,
  amount DECIMAL(15, 2) NOT NULL DEFAULT 0.00,
  currency_code CHAR(3) NOT NULL,
  exchange_rate_used DECIMAL(18, 6) NOT NULL DEFAULT 1.000000,
  base_amount DECIMAL(15, 2) NOT NULL DEFAULT 0.00,
  probability_pct TINYINT UNSIGNED NOT NULL DEFAULT 10,
  expected_close_date DATE NULL,
  status ENUM('open', 'won', 'lost') NOT NULL DEFAULT 'open',
  lost_reason_option_id INT UNSIGNED NULL,
  owner_id INT UNSIGNED NULL,
  notes TEXT NULL,
  closed_at DATETIME NULL,
  created_by INT UNSIGNED NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  KEY idx_deals_firm_stage (firm_id, stage_id, status),
  KEY idx_deals_customer (firm_id, customer_id),
  KEY idx_deals_owner (firm_id, owner_id),
  CONSTRAINT fk_deal_firm FOREIGN KEY (firm_id) REFERENCES firms(id) ON UPDATE CASCADE ON DELETE CASCADE,
  CONSTRAINT fk_deal_customer FOREIGN KEY (customer_id) REFERENCES customers(id) ON UPDATE CASCADE ON DELETE CASCADE,
  CONSTRAINT fk_deal_contact FOREIGN KEY (contact_id) REFERENCES contacts(id) ON UPDATE CASCADE ON DELETE SET NULL,
  CONSTRAINT fk_deal_stage FOREIGN KEY (stage_id) REFERENCES pipeline_stages(id) ON UPDATE CASCADE ON DELETE RESTRICT,
  CONSTRAINT fk_deal_currency FOREIGN KEY (currency_code) REFERENCES currencies(code) ON UPDATE CASCADE ON DELETE RESTRICT,
  CONSTRAINT fk_deal_lost_reason FOREIGN KEY (lost_reason_option_id) REFERENCES dropdown_options(id) ON UPDATE CASCADE ON DELETE RESTRICT,
  CONSTRAINT fk_deal_owner FOREIGN KEY (owner_id) REFERENCES users(id) ON UPDATE CASCADE ON DELETE SET NULL,
  CONSTRAINT fk_deal_creator FOREIGN KEY (created_by) REFERENCES users(id) ON UPDATE CASCADE ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Add deferred FK from leads.converted_deal_id to deals.id
ALTER TABLE leads
  ADD CONSTRAINT fk_lead_conv_deal FOREIGN KEY (converted_deal_id) REFERENCES deals(id) ON UPDATE CASCADE ON DELETE SET NULL;

-- 14. Tasks (Follow-ups & CRM Activities)
CREATE TABLE IF NOT EXISTS tasks (
  id INT UNSIGNED NOT NULL AUTO_INCREMENT,
  firm_id INT UNSIGNED NOT NULL,
  title VARCHAR(180) NOT NULL,
  description TEXT NULL,
  entity_type ENUM('general', 'customer', 'contact', 'lead', 'deal') NOT NULL DEFAULT 'general',
  entity_id INT UNSIGNED NULL,
  priority_option_id INT UNSIGNED NULL,
  status_option_id INT UNSIGNED NULL,
  type_option_id INT UNSIGNED NULL,
  due_date DATETIME NULL,
  completed_at DATETIME NULL,
  assigned_to INT UNSIGNED NULL,
  created_by INT UNSIGNED NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  KEY idx_tasks_firm_assigned (firm_id, assigned_to, due_date),
  KEY idx_tasks_entity (firm_id, entity_type, entity_id),
  CONSTRAINT fk_task_firm FOREIGN KEY (firm_id) REFERENCES firms(id) ON UPDATE CASCADE ON DELETE CASCADE,
  CONSTRAINT fk_task_priority FOREIGN KEY (priority_option_id) REFERENCES dropdown_options(id) ON UPDATE CASCADE ON DELETE RESTRICT,
  CONSTRAINT fk_task_status FOREIGN KEY (status_option_id) REFERENCES dropdown_options(id) ON UPDATE CASCADE ON DELETE RESTRICT,
  CONSTRAINT fk_task_type FOREIGN KEY (type_option_id) REFERENCES dropdown_options(id) ON UPDATE CASCADE ON DELETE RESTRICT,
  CONSTRAINT fk_task_assignee FOREIGN KEY (assigned_to) REFERENCES users(id) ON UPDATE CASCADE ON DELETE SET NULL,
  CONSTRAINT fk_task_creator FOREIGN KEY (created_by) REFERENCES users(id) ON UPDATE CASCADE ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 15. Activity Logs (Immutable Audit Trail)
CREATE TABLE IF NOT EXISTS activity_logs (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  firm_id INT UNSIGNED NULL,
  user_id INT UNSIGNED NULL,
  user_role VARCHAR(32) NULL,
  action VARCHAR(64) NOT NULL,
  entity_type VARCHAR(64) NOT NULL,
  entity_id VARCHAR(64) NULL,
  description TEXT NOT NULL,
  metadata_json JSON NULL,
  ip_address VARCHAR(45) NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  KEY idx_logs_firm_created (firm_id, created_at DESC),
  KEY idx_logs_entity (firm_id, entity_type, entity_id),
  CONSTRAINT fk_logs_firm FOREIGN KEY (firm_id) REFERENCES firms(id) ON UPDATE CASCADE ON DELETE CASCADE,
  CONSTRAINT fk_logs_user FOREIGN KEY (user_id) REFERENCES users(id) ON UPDATE CASCADE ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 16. AI API Keys (Part A Scaffolding for Part B Multi-Key & Failover)
CREATE TABLE IF NOT EXISTS ai_api_keys (
  id INT UNSIGNED NOT NULL AUTO_INCREMENT,
  firm_id INT UNSIGNED NULL,
  provider ENUM('openai', 'anthropic', 'google_gemini', 'groq', 'custom') NOT NULL,
  key_label VARCHAR(100) NOT NULL,
  encrypted_key_ciphertext TEXT NOT NULL,
  key_masked VARCHAR(64) NOT NULL,
  is_active TINYINT(1) NOT NULL DEFAULT 1,
  priority_order INT NOT NULL DEFAULT 1,
  rate_limit_status ENUM('healthy', 'rate_limited', 'disabled') NOT NULL DEFAULT 'healthy',
  cooldown_until DATETIME NULL,
  last_used_at DATETIME NULL,
  created_by INT UNSIGNED NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  KEY idx_ai_keys_firm_provider (firm_id, provider, is_active, priority_order),
  CONSTRAINT fk_aikey_firm FOREIGN KEY (firm_id) REFERENCES firms(id) ON UPDATE CASCADE ON DELETE CASCADE,
  CONSTRAINT fk_aikey_creator FOREIGN KEY (created_by) REFERENCES users(id) ON UPDATE CASCADE ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 17. AI Model Routing Rules (Part A Scaffolding for Task-Based Routing)
CREATE TABLE IF NOT EXISTS ai_model_routes (
  id INT UNSIGNED NOT NULL AUTO_INCREMENT,
  firm_id INT UNSIGNED NULL,
  task_type VARCHAR(64) NOT NULL,
  target_role ENUM('all', 'super_app_admin', 'firm_admin', 'manager', 'team_user') NOT NULL DEFAULT 'all',
  primary_provider VARCHAR(32) NOT NULL,
  primary_model VARCHAR(80) NOT NULL,
  fallback_provider VARCHAR(32) NULL,
  fallback_model VARCHAR(80) NULL,
  is_enabled TINYINT(1) NOT NULL DEFAULT 0,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  KEY idx_ai_routes_firm_task (firm_id, task_type, target_role),
  CONSTRAINT fk_airoute_firm FOREIGN KEY (firm_id) REFERENCES firms(id) ON UPDATE CASCADE ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 18. Role-Specific AI Agents (Part A Scaffolding)
CREATE TABLE IF NOT EXISTS ai_agents (
  id INT UNSIGNED NOT NULL AUTO_INCREMENT,
  firm_id INT UNSIGNED NULL,
  agent_key VARCHAR(64) NOT NULL,
  name VARCHAR(120) NOT NULL,
  target_role ENUM('super_app_admin', 'firm_admin', 'manager', 'team_user') NOT NULL,
  description TEXT NOT NULL,
  system_prompt_template TEXT NOT NULL,
  allowed_modules_json JSON NOT NULL,
  is_active TINYINT(1) NOT NULL DEFAULT 1,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  KEY idx_ai_agents_firm_role (firm_id, target_role, is_active),
  CONSTRAINT fk_aiagent_firm FOREIGN KEY (firm_id) REFERENCES firms(id) ON UPDATE CASCADE ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 19. AI Execution Logs (Part A Dry-Run / Part B Live Telemetry)
CREATE TABLE IF NOT EXISTS ai_execution_logs (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  firm_id INT UNSIGNED NULL,
  user_id INT UNSIGNED NULL,
  agent_id INT UNSIGNED NULL,
  task_type VARCHAR(64) NOT NULL,
  provider_used VARCHAR(32) NULL,
  model_used VARCHAR(80) NULL,
  status ENUM('scaffolded_dry_run', 'success', 'failed_failover') NOT NULL DEFAULT 'scaffolded_dry_run',
  latency_ms INT UNSIGNED NOT NULL DEFAULT 0,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  KEY idx_ai_exec_firm (firm_id, created_at DESC),
  CONSTRAINT fk_aiexec_firm FOREIGN KEY (firm_id) REFERENCES firms(id) ON UPDATE CASCADE ON DELETE CASCADE,
  CONSTRAINT fk_aiexec_user FOREIGN KEY (user_id) REFERENCES users(id) ON UPDATE CASCADE ON DELETE SET NULL,
  CONSTRAINT fk_aiexec_agent FOREIGN KEY (agent_id) REFERENCES ai_agents(id) ON UPDATE CASCADE ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
