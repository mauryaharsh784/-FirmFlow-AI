# User Manual — FirmFlow AI

| Metadata | Value |
| :--- | :--- |
| **Created At** | 2026-12-11 22:32:06 +05:30 |
| **Last Updated** | 2026-12-12 00:39:40 +05:30 |
| **Version** | 2.0 (Part A + Part B) |

---

## 1. Application URLs & Startup Commands

- **Frontend Application URL:** `http://localhost:5173`
- **Backend REST API Base URL:** `http://localhost:5000/api`
- **Backend Health Check URL:** `http://localhost:5000/api/health`

### Server Startup Commands
From the project root `FirmFlow-AI/`:
```powershell
# 1. Start Backend Server (Terminal 1)
cd backend
npm run dev

# 2. Start Frontend Vite Server (Terminal 2)
cd frontend
npm run dev
```

---

## 2. Local Demo Login Credentials (All 4 Roles)

All demonstration accounts share the local demo password: **`Demo@12345`**

| Role | Email | Password | Firm Workspace & Base Currency |
| :--- | :--- | :--- | :--- |
| **Super App Admin** | `superadmin@firmflow.ai` | `Demo@12345` | Platform Governance (All Firms) |
| **Firm Admin** | `admin@apexcloud.in` | `Demo@12345` | ApexCloud Technologies Pvt. Ltd. (India · `INR`) |
| **Manager** | `manager@northstar.us` | `Demo@12345` | NorthStar Growth Partners LLC (USA · `USD`) |
| **Team User** | `user@eurobridge.de` | `Demo@12345` | EuroBridge Advisory GmbH (Germany · `EUR`) |

---

## 3. Using CRM & AI Features (Part A + Part B)
1. **Settings > API Keys & AI Failover:** Add Google Gemini, OpenAI, Anthropic Claude, Groq, or compatible LLM keys (encrypted with AES-256-GCM and masked), click **Test Connectivity** (plug icon), set **Primary Key** and **Backup Priority**, configure **Monthly Token Limits**, and assign task-compatible models per task category.
2. **AI Agents Studio (`/ai-agents`):** Select any agent authorized for your role (e.g., *Business Intelligence*, *Lead Scoring*, *Deal Coach*, *Email Drafting*, *Task Automation*, *Sales Report*, *Data Validation*, or *Marketing Image*).
3. **Human Approval & Drafts:**
   - *Task Automation Agent* generates structured follow-up proposals and waits for you to click **Approve & Create Tasks** before writing into MySQL `tasks`.
   - *Email Drafting Agent* provides **Copy** and **Save Draft to MySQL**.
4. **Testing Failover Without Paid Credits:** Check *"Simulate primary key 429 rate-limit"* in AI Agents Studio to watch exponential backoff, automatic failover to the backup key, and audit logging in **Settings > API Keys & AI Failover > Failover Events Log**.
5. **Dynamic Dropdowns & Contextual Help:** Manage categories/options in **Settings > Dropdown Management** and edit `?` drawer content in **Settings > Contextual Help**.
