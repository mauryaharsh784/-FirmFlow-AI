# API Key Management Documentation — FirmFlow AI

| Metadata | Value |
| :--- | :--- |
| **Created At** | 2026-12-12 00:39:40 +05:30 |
| **Last Updated** | 2026-12-12 00:39:40 +05:30 |
| **Version** | 2.0 (Part B) |

## 1. Encryption & Masking Architecture
- Implemented in `backend/src/services/cryptoService.js`.
- **At-Rest Encryption:** Every submitted API key is encrypted with **AES-256-GCM** using a 256-bit key derived from `AI_ENCRYPTION_SECRET` (`backend/.env`), stored as `iv:authTag:ciphertext` in `ai_api_keys.encrypted_key_ciphertext`.
- **Frontend Masking:** `GET /api/ai/keys` never selects or serializes `encrypted_key_ciphertext` or plaintext. Only `key_masked` (e.g., `sbx-s...9999`) is returned.

## 2. Supported Integrations & Capabilities (`Settings > API Keys & AI Failover`)
- **Providers:** Google Gemini (`google_gemini`), OpenAI (`openai`), Anthropic Claude (`anthropic`), Groq (`groq`), Compatible LLM Providers (`custom` with custom `base_url`), and Local Sandbox (`local_sandbox`).
- **Admin Operations:** Add multiple keys, edit configuration/limits, remove keys, activate/deactivate, mark **Primary Key**, set **Backup Failover Priority**, configure **Monthly Token Limits**, and click **Test Connectivity** (`POST /api/ai/keys/:id/test`) updating `connection_status`, `last_tested_at`, and `last_error`.
- **Tenant Isolation:** Firm Admins manage and view keys scoped to their `firm_id` (plus read-only fallback to global platform defaults).
