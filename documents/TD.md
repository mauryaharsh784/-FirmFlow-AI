# Technical Design Document (TD) — FirmFlow AI

| Metadata | Value |
| :--- | :--- |
| **Created At** | 2026-12-11 22:32:06 +05:30 |
| **Last Updated** | 2026-12-12 00:39:40 +05:30 |
| **Version** | 1.0 |

## 1. Component & Service Design
- **Backend Entry (`backend/src/server.js` -> `app.js`):** Configures `helmet`, `cors`, JSON parsing, `/api/health`, 16 modular route groups, 404 fallback, and centralized `errorHandler`.
- **Auth & Tenant Isolation (`middleware/auth.js`, `middleware/tenant.js`):** Every protected request validates JWT signature + queries `users` joined with `firms` to ensure active status. `resolveTenant` binds `req.tenantId` exclusively to `req.user.firmId` for firm roles and allows optional validated `X-Firm-Id` scoping only for `super_app_admin`.
- **Currency Conversion Service (`services/currencyService.js`):** Resolves FX rates in order: firm-specific rate -> global rate -> inverse rate -> USD triangulation. Stores `exchange_rate_used` and `base_amount` on every deal and lead.
- **Transactional Lead Conversion (`routes/leadRoutes.js`):** Executes `FOR UPDATE` row lock, creates/links Customer, creates primary Contact, optionally creates Deal, updates Lead conversion fields, and inserts Activity Log inside a single `mysql2/promise` transaction.
- **Crypto Service (`services/cryptoService.js`):** Uses AES-256-GCM to encrypt `ai_api_keys` at rest and returns only masked suffixes (`sk-pr...8f2a`).

## 2. Frontend Architecture (`frontend/src/`)
- **Context Providers:** `AuthContext` manages JWT session, active role, firm list, and Super App Admin firm context switching. `ToastContext` manages global feedback alerts.
- **Hooks:** `useDropdowns(categories)` dynamically retrieves active MySQL dropdown options for the current tenant.
- **Shared UX Components:** `Layout` (collapsible sidebar + role-gated navigation + firm switcher), `PageHeader` + `HelpDrawer` (`?` database-driven help), `Modal`, `ConfirmDialog`, `Pagination`, `StateBlocks`.
