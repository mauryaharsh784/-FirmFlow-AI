-- ============================================================================
-- FirmFlow AI - NCLC Part B Non-Destructive Database Migration (002)
-- Preserves all existing tables, schemas, and user/demo data.
-- Created At: 2026-12-12 00:23:00 +05:30
-- Last Updated: 2026-12-12 00:23:00 +05:30
-- ============================================================================

USE firmflow_ai;

-- Note: Run via `node backend/src/db/migratePartB.js` for idempotent
-- column-existence checks compatible with MySQL 8.0, or execute once on a Part A DB.

-- 1. New AI Models Catalog Table
CREATE TABLE IF NOT EXISTS ai_models_catalog (
  id INT UNSIGNED NOT NULL AUTO_INCREMENT,
  provider VARCHAR(32) NOT NULL,
  model_id VARCHAR(100) NOT NULL,
  display_name VARCHAR(120) NOT NULL,
  supported_tasks_json JSON NOT NULL,
  is_image_capable TINYINT(1) NOT NULL DEFAULT 0,
  is_sandbox TINYINT(1) NOT NULL DEFAULT 0,
  is_active TINYINT(1) NOT NULL DEFAULT 1,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_provider_model (provider, model_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 2. New AI Failover Events Audit Table
CREATE TABLE IF NOT EXISTS ai_failover_events (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  firm_id INT UNSIGNED NULL,
  user_id INT UNSIGNED NULL,
  task_type VARCHAR(64) NOT NULL,
  from_key_id INT UNSIGNED NULL,
  from_provider VARCHAR(32) NULL,
  from_model VARCHAR(100) NULL,
  to_key_id INT UNSIGNED NULL,
  to_provider VARCHAR(32) NULL,
  to_model VARCHAR(100) NULL,
  reason TEXT NOT NULL,
  error_code VARCHAR(64) NULL,
  attempt_number INT UNSIGNED NOT NULL DEFAULT 1,
  backoff_ms INT UNSIGNED NOT NULL DEFAULT 0,
  is_sandbox TINYINT(1) NOT NULL DEFAULT 0,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  KEY idx_failover_firm_created (firm_id, created_at DESC),
  CONSTRAINT fk_failover_firm FOREIGN KEY (firm_id) REFERENCES firms(id) ON UPDATE CASCADE ON DELETE CASCADE,
  CONSTRAINT fk_failover_user FOREIGN KEY (user_id) REFERENCES users(id) ON UPDATE CASCADE ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 3. New AI Saved Email Drafts Table
CREATE TABLE IF NOT EXISTS ai_saved_drafts (
  id INT UNSIGNED NOT NULL AUTO_INCREMENT,
  firm_id INT UNSIGNED NOT NULL,
  user_id INT UNSIGNED NOT NULL,
  agent_id INT UNSIGNED NULL,
  customer_id INT UNSIGNED NULL,
  lead_id INT UNSIGNED NULL,
  deal_id INT UNSIGNED NULL,
  subject VARCHAR(255) NOT NULL,
  body MEDIUMTEXT NOT NULL,
  is_sandbox TINYINT(1) NOT NULL DEFAULT 0,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  KEY idx_drafts_firm_user (firm_id, user_id, created_at DESC),
  CONSTRAINT fk_draft_firm FOREIGN KEY (firm_id) REFERENCES firms(id) ON UPDATE CASCADE ON DELETE CASCADE,
  CONSTRAINT fk_draft_user FOREIGN KEY (user_id) REFERENCES users(id) ON UPDATE CASCADE ON DELETE CASCADE,
  CONSTRAINT fk_draft_agent FOREIGN KEY (agent_id) REFERENCES ai_agents(id) ON UPDATE CASCADE ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
