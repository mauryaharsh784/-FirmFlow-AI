# Business Requirements Document (BRD) — FirmFlow AI

| Metadata | Value |
| :--- | :--- |
| **Project Name** | FirmFlow AI — AI-Powered Multi-Tenant CRM and Business Management System |
| **Document Version** | 1.1 |
| **Scope** | NCLC Part A (Core Multi-Tenant CRM & AI Readiness Architecture) + Part B Roadmap (External LLM Integration) |
| **Created At** | 2026-12-11 22:22:16 +05:30 |
| **Last Updated** | 2026-12-12 00:39:40 +05:30 |
| **Author** | Senior Business Analyst & Software Architect |
| **Status** | Approved for Implementation (Part A) |

---

## 1. Executive Summary

**FirmFlow AI** is an original, HubSpot CRM–inspired, multi-tenant Customer Relationship Management (CRM) and Business Management System designed for consulting firms, agencies, B2B service providers, and mid-market enterprises operating across multiple countries and currencies.

Unlike single-tenant CRMs, FirmFlow AI isolates each client organization ("Firm") inside a strict multi-tenant boundary while allowing a platform-level **Super App Admin** to onboard, monitor, and govern multiple firms from a unified control plane. Every firm operates in its own base currency (e.g., INR, USD, GBP, AED, EUR), configures its own sales pipeline stages, manages database-driven dropdown options and contextual help, and prepares role-specific AI workflows.

### 1.1 Phased Delivery Scope
- **NCLC Part A (Current Implementation Scope):** Full-stack React.js + Node.js/Express.js + Localhost MySQL 8.0 application covering all core CRM modules, 4-tier RBAC, strict tenant isolation, multi-country/multi-currency conversion, database-driven contextual help, database-driven dropdowns, prefilled demo data for 3+ firms, complete documentation, and database/UI scaffolding for AI API key management, model routing, and role-specific AI agents. External LLM API calls are **not** executed in Part A.
- **NCLC Part B (Future Scope):** Live external LLM API execution, provider-compliant failover engine, task-based model routing, and interactive role-specific AI agent assistants built directly onto the Part A database schema and service interfaces.

---

## 2. Business Objectives

1. **Multi-Tenant Governance:** Enable one platform instance to securely serve multiple independent firms with zero cross-tenant data leakage.
2. **HubSpot-Inspired Sales Velocity:** Provide an intuitive CRM lifecycle from **Lead Capture -> Lead Qualification & Conversion -> Customer & Contact Creation -> Visual Pipeline Deal Tracking -> Task Execution -> Analytics**.
3. **Global Multi-Currency Accuracy:** Allow firms in India, USA, UK, UAE, Germany, and beyond to transact in local or foreign currencies while ensuring all KPIs and pipeline totals aggregate accurately in each firm's base currency.
4. **Zero-Hardcoding Configurability:** Empower administrators to customize dropdown values, pipeline stages, exchange rates, and contextual `?` help tooltips directly from the UI, backed by MySQL.
5. **Enterprise Security & Persistence:** Enforce hashed passwords (`bcrypt`), JWT authentication, parameterized SQL, role-based authorization, and full MySQL persistence across application restarts.
6. **AI-Ready Architecture (Part B Prepared):** Model multi-key API storage, active key selection, failover priority, task-based routing, and role-specific AI agents cleanly from day one.

---

## 3. Official NCLC Business Requirements Matrix

| Req # | Requirement | Business Description & Acceptance Criteria |
| :--- | :--- | :--- |
| **NCLC-01** | HubSpot CRM-Inspired Application | Modern SaaS CRM UX featuring unified contact/company/deal associations, visual Kanban pipeline, activity timeline, and quick conversion workflows with an original FirmFlow AI brand identity. |
| **NCLC-02** | React.js, Node.js, and Localhost MySQL | Frontend in React.js (Vite + Tailwind CSS), backend in Node.js + Express.js, persistence in localhost MySQL 8.0 (`firmflow_ai`) via `mysql2/promise`. |
| **NCLC-03** | Multi-Tenant Architecture & Isolation | Every tenant-owned record links to `firm_id`. Backend derives tenant scope from authenticated JWT/DB user record for firm users, rejecting cross-tenant access attempts. |
| **NCLC-04** | Four-Tier RBAC Logins | Distinct login experiences, permissions, and dashboards for **Super App Admin**, **Firm Admin**, **Manager**, and **Team User**. |
| **NCLC-05** | Multi-Country & Multi-Currency | Support India (`INR`), USA (`USD`), UK (`GBP`), UAE (`AED`), Germany (`EUR`) with firm base currency, transaction currency, configurable demo exchange rates, and converted aggregations. |
| **NCLC-06** | Complete Project Documentation | Maintain 17+ structured engineering, database, security, testing, and user documents in `documents/`, each stamped with accurate creation and last-updated date/time. |
| **NCLC-07** | Database-Driven Contextual Help | Every major module displays a `?` help icon fetching guidance from MySQL (`help_topics`). Authorized admins can add and edit help content in Settings. |
| **NCLC-08** | Prefilled Sample Data | Idempotent seed script populates 3+ independent firms, all 4 roles, 15+ customers, 25+ leads, 20+ deals, 30+ tasks, pipeline stages, dropdowns, help content, and activity logs without overwriting user edits. |
| **NCLC-09** | Application Restart & DB Persistence | All mutations persist to MySQL on localhost; restarting Node.js/React servers preserves every record, setting, and user-added customization. |
| **NCLC-10** | Startup URLs & Demo Credentials | `User_Manual.md` documents exact frontend/backend URLs, startup commands, and working demo credentials for all 4 roles. |
| **NCLC-11** | Multi-API Key, Failover & Model Routing | Part A defines schema, secure masking, UI management, and routing tables for multiple LLM keys, active selection, provider-compliant failover, and task-based model routing; Part B connects live LLM providers. |
| **NCLC-12** | Role-Specific AI Agents | Part A defines role-scoped AI agent profiles (`super_app_admin`, `firm_admin`, `manager`, `team_user`) and module boundaries; Part B enables live conversational execution. |
| **NCLC-13** | Portable Code & Document Backup | Project excludes `node_modules`, `.env`, and transient artifacts via `.gitignore` and clean directory layout so code + SQL + docs archive cleanly. |
| **NCLC-14** | GitHub Source Code Backup | Repository structure, `.gitignore`, and `.env.example` support safe Git commits and remote GitHub backup without leaking secrets. |
| **NCLC-15** | Frontend, Backend & DB Relationships | Every UI module maps explicitly to REST API endpoints and normalized MySQL tables (`Frontend_Backend_Mapping.md`, `ER_Diagram.md`). |
| **NCLC-16** | Database-Driven Dropdowns | All application dropdowns load dynamically from `dropdown_options` and are manageable via **Settings > Dropdown Management** (add, edit, reorder, activate/deactivate) while preserving historical references. |

---

## 4. User Personas & 4-Tier Role Matrix

| Role Key | Display Name | Scope | Primary Business Responsibilities |
| :--- | :--- | :--- | :--- |
| `super_app_admin` | Super App Admin | Platform (All Firms) | Onboard and manage firms, oversee firm admins, manage global country/currency defaults, global help defaults, platform-level AI configuration, and view cross-firm health metrics. |
| `firm_admin` | Firm Admin | Single Firm (`firm_id`) | Full control over own firm: manage Managers & Team Users, CRM modules, pipeline stages, firm currency & exchange rates, Dropdown Management, Contextual Help overrides, Activity Logs, and firm AI settings. |
| `manager` | Manager | Single Firm (`firm_id`) | Manage team sales execution: full CRM CRUD (Customers, Contacts, Leads, Conversions, Deals, Pipeline, Tasks), review Analytics & Activity Logs, and supervise Team Users. Cannot alter firm admin settings or escalate roles. |
| `team_user` | Team User | Single Firm (`firm_id`) | Execute daily sales tasks: view firm customers/contacts, manage assigned Leads, Deals, Pipeline stages, and Tasks, convert qualified leads, and update own User Profile. |

### 4.1 Role Boundaries & Escalation Prevention
- A `firm_admin` **cannot** create, view, or modify `super_app_admin` accounts or access any other firm's data.
- A `manager` or `team_user` **cannot** access User Management, Firm Management, Dropdown Management, or Help Content editing.
- A `team_user` **cannot** delete shared Customer/Deal records owned by other users unless granted ownership.

---

## 5. Functional Business Rules

### 5.1 Multi-Country & Multi-Currency Rules
1. **Supported Baseline:** India (`IN` / `INR` ₹), USA (`US` / `USD` $), UK (`GB` / `GBP` £), UAE (`AE` / `AED` د.إ), Germany (`DE` / `EUR` €).
2. **Base vs. Transaction Currency:** Each firm selects one `base_currency_code`. Individual Customers, Leads, and Deals may specify any active `currency_code`.
3. **Conversion Integrity:** Whenever a Deal or Lead value is saved, the backend looks up the firm-specific or global exchange rate (`from_currency -> firm.base_currency_code`), stores `exchange_rate_used` and `base_amount`, and uses `base_amount` for all totals, charts, and KPI cards.
4. **No Cross-Currency Addition:** Raw `INR` and `USD` amounts must **never** be summed together without first converting to the firm's base currency.
5. **Demo Rate Disclosure:** Seeded exchange rates carry `is_demo_rate = TRUE` and must be visibly badged as demonstration rates in Settings and Reports.

### 5.2 Lead Conversion Workflow
1. Only an unconverted Lead belonging to the active tenant (`firm_id`) can be converted.
2. Converting a Lead atomically (within a single SQL transaction):
   - Creates a **Customer** (or links to an existing firm Customer chosen by the user).
   - Creates a **Contact** linked to that Customer.
   - Optionally creates an initial **Deal** in the chosen Pipeline Stage with converted base currency value.
   - Marks the Lead `is_converted = TRUE`, timestamps `converted_at`, and records foreign keys to the created Customer, Contact, and Deal.
   - Writes an immutable **Activity Log** entry.

### 5.3 Database-Driven Dropdown Integrity
1. Frontend forms and filters must fetch dropdown options from `/api/dropdowns`—never from static JavaScript arrays.
2. Deactivating a dropdown option hides it from **new** selection lists while keeping existing historical Customers, Leads, Deals, and Tasks intact and readable.
3. Editing dropdowns must never grant permissions or alter RBAC role definitions (RBAC roles remain strictly enforced server-side).

### 5.4 Database-Driven Contextual Help (`?`)
1. Every primary page/module renders a `?` Help button in its page header.
2. Clicking `?` opens a slide-over/modal populated from MySQL (`help_topics`) for that `section_key` (with firm-specific override falling back to platform default).
3. `super_app_admin` and `firm_admin` can create/edit help content through **Settings > Help Management** (Super App Admin edits global defaults; Firm Admin edits firm overrides).

---

## 6. Non-Functional Requirements

- **Usability:** Responsive SaaS layout (desktop, tablet, mobile) with collapsible sidebar, loading skeletons, empty states, error banners, and toast notifications.
- **Security:** `bcrypt` password hashing (cost >= 10), signed JWT tokens, input validation, parameterized `mysql2/promise` SQL queries, restricted CORS, `.env` secrets management, and dedicated least-privilege MySQL app user.
- **Reliability:** Acid transactions for lead conversion; idempotent database seeding; persistent storage across server restarts.
- **Maintainability:** Modular React components, layered Express architecture (routes -> middleware -> controllers -> services/models), clean SQL schema, and complete documentation.

---

## 7. Business Assumptions & Constraints

1. Localhost MySQL 8.0 is installed and reachable on `127.0.0.1:3306` (credentials configured locally by the developer/user in `backend/.env`).
2. External LLM API keys are **not** invoked in NCLC Part A; Part A provides database, API, and UI readiness for Part B.
3. All seeded financial figures and exchange rates are fictional demonstration values.
