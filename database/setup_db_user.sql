-- ============================================================================
-- FirmFlow AI - Dedicated Least-Privilege Application Database User Setup
-- Run once by a MySQL DBA / root user locally.
-- Replace 'CHANGE_ME_LOCAL_DB_PASSWORD' with your chosen local password
-- matching backend/.env DB_PASSWORD.
-- Does NOT modify or drop any unrelated databases.
-- ============================================================================

CREATE DATABASE IF NOT EXISTS firmflow_ai
  CHARACTER SET utf8mb4
  COLLATE utf8mb4_unicode_ci;

CREATE USER IF NOT EXISTS 'firmflow_app'@'localhost' IDENTIFIED BY 'CHANGE_ME_LOCAL_DB_PASSWORD';
CREATE USER IF NOT EXISTS 'firmflow_app'@'127.0.0.1' IDENTIFIED BY 'CHANGE_ME_LOCAL_DB_PASSWORD';

GRANT SELECT, INSERT, UPDATE, DELETE, CREATE, ALTER, INDEX, REFERENCES
  ON firmflow_ai.* TO 'firmflow_app'@'localhost';

GRANT SELECT, INSERT, UPDATE, DELETE, CREATE, ALTER, INDEX, REFERENCES
  ON firmflow_ai.* TO 'firmflow_app'@'127.0.0.1';

FLUSH PRIVILEGES;
