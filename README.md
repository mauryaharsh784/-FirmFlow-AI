# FirmFlow AI — AI-Powered Multi-Tenant CRM & Business Management System

**FirmFlow AI** is a HubSpot CRM–inspired, multi-tenant Customer Relationship Management (CRM) and Business Management platform built with **React.js (Vite + Tailwind CSS)**, **Node.js / Express.js**, and **Localhost MySQL 8.0** (`firmflow_ai`).

## Core Capabilities (NCLC Part A)
- **Multi-Tenant Architecture:** Strict firm-wise data isolation (`firm_id` enforcement across middleware and parameterized SQL queries).
- **Four-Tier RBAC:** `Super App Admin`, `Firm Admin`, `Manager`, and `Team User` logins with role-specific dashboards and anti-escalation guards.
- **Full CRM Modules:** Firm Management, User Management, Customer Accounts (360° view), Contacts, Leads & Transactional Lead Conversion, Deals, Visual Kanban Sales Pipeline, Tasks, Recharts Reports & Analytics, Activity Logs, Settings, and User Profile.
- **Multi-Country & Multi-Currency:** Supports India (`INR`), USA (`USD`), UK (`GBP`), UAE (`AED`), and Germany (`EUR`) with firm base currencies, transaction currencies, demonstration FX rates, and converted aggregations.
- **Database-Driven Configurability:** Dynamic dropdown options (**Settings > Dropdown Management**) and contextual `?` help drawers (**Settings > Contextual Help**) backed by MySQL.
- **Part B AI Orchestration & 8 CRM Agents:** AES-256-GCM encrypted API key vault, connectivity tests, task-based model routing, exponential backoff & provider-compliant failover (`local_sandbox` + Google Gemini, OpenAI, Anthropic Claude, Groq, compatible LLMs), and 8 role-scoped CRM AI agents with human-in-the-loop task approval.

## Project Structure
```text
FirmFlow-AI/
  frontend/       # React.js + Vite + Tailwind CSS + Recharts SPA
  backend/        # Node.js + Express.js REST API + mysql2/promise
  database/       # Create_Tables.sql + migrations/002_part_b_upgrade.sql + setup_db_user.sql
  documents/      # Complete 25-file engineering, AI, database & user documentation suite
  screenshots/    # Verification screenshots directory
  .env.example    # Environment template (copy to backend/.env locally)
  .gitignore      # Excludes node_modules, .env, builds, backups, logs
```

## Quick Start
See [documents/Installation_Guide.md](documents/Installation_Guide.md) and [documents/User_Manual.md](documents/User_Manual.md) for setup commands, server URLs (`http://localhost:5173` / `http://localhost:5000`), and local demo credentials for all 4 roles.
