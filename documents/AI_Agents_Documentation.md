# AI Agents Documentation — FirmFlow AI (NCLC Part B)

| Metadata | Value |
| :--- | :--- |
| **Created At** | 2026-12-12 00:39:40 +05:30 |
| **Last Updated** | 2026-12-12 00:39:40 +05:30 |
| **Version** | 2.0 (Part B Live & Sandbox) |

## 1. Overview
The **CRM AI Agents Studio** (`frontend/src/pages/AiAgentsPage.jsx` + `backend/src/services/aiAgentService.js`) delivers 8 role-scoped, database-grounded AI agents. Every agent queries **only authorized firm records from MySQL** (`WHERE firm_id = ?`), strips sensitive credentials (`password_hash`, `encrypted_key_ciphertext`), routes through the centralized AI Orchestrator (`aiOrchestrator.js`), and persists full telemetry to `ai_execution_logs`.

## 2. Official 8 CRM AI Agents Matrix

| # | Agent Key | Name | Supported Roles | Task Type | Human Approval / Persistence |
| :---: | :--- | :--- | :--- | :--- | :--- |
| 1 | `business_intelligence_agent` | **Business Intelligence Agent** | `super_app_admin`, `firm_admin` | `data_analysis` | Analyzes firm/platform KPIs, operational risks, and strategic improvements. |
| 2 | `lead_scoring_agent` | **Lead Scoring Agent** | `manager`, `team_user` | `lead_scoring` | Evaluates unconverted leads, assigns 0–100 qualification scores, recommends follow-ups. |
| 3 | `deal_coach_agent` | **Deal Coach Agent** | `firm_admin`, `manager`, `team_user` | `text_generation` | Detects stalled/overdue open deals, suggests sales tactics & next actions. |
| 4 | `email_drafting_agent` | **Email Drafting Agent** | `manager`, `team_user` | `email_generation` | Generates outreach/follow-up drafts; supports copy & **Save Draft to MySQL** (`ai_saved_drafts`). |
| 5 | `task_automation_agent` | **Task Automation Agent** | `firm_admin`, `manager` | `text_generation` | Proposes prioritized tasks; **requires explicit human approval** (`POST /approve-tasks`) before inserting into MySQL `tasks`. |
| 6 | `sales_report_agent` | **Sales Report Agent** | `super_app_admin`, `firm_admin`, `manager` | `report_generation` | Generates executive pipeline & revenue reports in converted firm base currency. |
| 7 | `data_validation_agent` | **Data Validation Agent** | `firm_admin`, `manager` | `data_analysis` | Detects duplicate customers/leads and missing email/website/close-date fields. |
| 8 | `marketing_image_agent` | **Marketing Image Agent** | `firm_admin`, `manager` | `image_generation` | Generates campaign graphics via configured image-capable provider or clearly labeled Local Sandbox SVG studio. |

## 3. Live vs. Local Sandbox Execution
- **Live LLM Mode:** Executes against Google Gemini, OpenAI, Anthropic Claude, Groq, or compatible endpoints using decrypted firm/global keys.
- **Local Sandbox Mode:** Clearly badged `Local Sandbox Mode` (`is_sandbox = 1`) in UI and `ai_execution_logs`. Synthesizes outputs directly from real MySQL CRM records without paid API credits.
