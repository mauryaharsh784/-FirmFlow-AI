# Test Cases — FirmFlow AI

| Metadata | Value |
| :--- | :--- |
| **Created At** | 2026-12-11 22:32:06 +05:30 |
| **Last Updated** | 2026-12-12 00:39:40 +05:30 |
| **Version** | 2.0 |

| Test ID | Category | Scenario | Expected Result |
| :--- | :--- | :--- | :--- |
| **TC-01** | Auth & RBAC | Sign in with all 4 demo roles (`super_app_admin`, `firm_admin`, `manager`, `team_user`) | Valid JWT returned; role-specific navigation rendered. |
| **TC-02** | Tenant Isolation | NorthStar Manager sends `X-Firm-Id` of ApexCloud India | HTTP `403 Cross-tenant access denied`. |
| **TC-03** | Privilege Escalation | Firm Admin attempts `POST /api/users` with `role: super_app_admin` | HTTP `403` rejected; account not created. |
| **TC-04** | Multi-Currency | Create Deal in `GBP` inside an `INR` firm | Stores `exchange_rate_used` and `base_amount` in `INR`; KPIs sum `base_amount` only. |
| **TC-05** | Lead Conversion | Convert unconverted Lead via `POST /api/leads/:id/convert` | Single MySQL transaction creates Customer, Contact, optional Deal, and marks Lead converted. |
| **TC-06** | Kanban Pipeline | Drag deal or change stage in Visual Sales Pipeline | `PATCH /api/deals/:id/stage` updates stage, probability, status, and column base totals. |
| **TC-07** | Dynamic Dropdowns | Add & deactivate dropdown option in Settings > Dropdown Management | New option appears in forms; deactivated option disappears from new forms while historical records stay intact. |
| **TC-08** | Contextual Help | Click `?` on Dashboard, edit topic in Settings > Contextual Help | Drawer fetches content from `help_topics` and immediately reflects admin edits. |
| **TC-09** | DB Persistence | Restart backend/frontend servers after creating a Customer/Deal | Newly created records remain intact from MySQL `firmflow_ai`. |
| **TC-10** | AI Keys & Connectivity | Add AES-256-GCM key, verify masked response, run connectivity test (`POST /api/ai/keys/:id/test`) | Key encrypted at rest, masked in response, connectivity status updated (**PASSED**). |
| **TC-11** | AI Failover | Trigger simulated 429 rate-limit on primary sandbox key | Orchestrator switches to backup key and logs event in `ai_failover_events` (**PASSED**). |
| **TC-12** | 8 AI Agents & Approval | Role guard check, Email Drafting save, Task Automation approval gate, Marketing Image SVG | `403` on unauthorized role; approved tasks persisted to MySQL `tasks` (**PASSED**). |
| **TC-13** | Dynamic Dropdown Lock | Attempt adding option to `system_role` (`is_system_locked = 1`) | HTTP `403` system-protected error returned (**PASSED**). |
