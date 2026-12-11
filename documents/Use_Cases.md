# Use Cases — FirmFlow AI

| Metadata | Value |
| :--- | :--- |
| **Created At** | 2026-12-11 22:32:06 +05:30 |
| **Last Updated** | 2026-12-11 22:32:06 +05:30 |
| **Version** | 1.0 |

## UC-01: Multi-Role Authentication & Tenant Binding
- **Actor:** Super App Admin, Firm Admin, Manager, Team User
- **Flow:** User submits credentials to `POST /api/auth/login` -> Backend verifies bcrypt hash and active firm/user status -> Returns JWT + user profile -> Frontend routes to role-appropriate Dashboard.

## UC-02: Super App Admin Firm Onboarding & Switching
- **Actor:** Super App Admin
- **Flow:** Opens **Firm Management** -> Creates firm with country & base currency -> Backend creates firm + 6 default `pipeline_stages` -> Super App Admin selects firm in header switcher to inspect tenant data.

## UC-03: Atomic Lead Conversion
- **Actor:** Firm Admin, Manager, Team User
- **Flow:** Opens **Leads** -> Clicks **Convert** on unconverted lead -> Configures optional initial Deal -> Backend executes MySQL transaction creating Customer, Contact, optional Deal, updating Lead, and writing Activity Log.

## UC-04: Visual Sales Pipeline Stage Progression
- **Actor:** Firm Admin, Manager, Team User
- **Flow:** Opens **Sales Pipeline** -> Drags deal card or selects target stage -> `PATCH /api/deals/:id/stage` updates stage, win probability, `status` (`open`/`won`/`lost`), and recalculates column totals in firm base currency.

## UC-05: Dynamic Dropdown & Contextual Help Administration
- **Actor:** Super App Admin, Firm Admin
- **Flow:** Opens **Settings > Dropdown Management** or **Contextual Help** -> Adds, edits, reorders, or deactivates options/help topics -> Changes reflect immediately across all modules while historical records retain deactivated option labels.

## UC-06: Multi-Currency Deal Valuation & FX Configuration
- **Actor:** Firm Admin, Manager, Team User
- **Flow:** Creates Deal in foreign currency (e.g., `GBP` in an `INR` firm) -> Backend converts via `exchange_rates` and stores `base_amount` -> Reports & Dashboard aggregate `base_amount` without mixing raw currencies.
