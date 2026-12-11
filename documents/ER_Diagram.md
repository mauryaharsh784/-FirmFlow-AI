# Entity-Relationship Diagram (ER Diagram) — FirmFlow AI

| Metadata | Value |
| :--- | :--- |
| **Database** | `firmflow_ai` (MySQL 8.0) |
| **Created At** | 2026-12-11 22:32:06 +05:30 |
| **Last Updated** | 2026-12-12 00:39:40 +05:30 |
| **Version** | 2.0 (Part A + Part B) |

```mermaid
erDiagram
    countries ||--o{ firms : "hosts"
    currencies ||--o{ firms : "base_currency"
    firms ||--o{ users : "employs"
    firms ||--o{ pipeline_stages : "defines"
    firms ||--o{ customers : "owns"
    firms ||--o{ contacts : "owns"
    firms ||--o{ leads : "owns"
    firms ||--o{ deals : "owns"
    firms ||--o{ tasks : "owns"
    firms ||--o{ exchange_rates : "overrides"
    firms ||--o{ dropdown_options : "customizes"
    firms ||--o{ help_topics : "overrides"
    firms ||--o{ activity_logs : "audits"

    dropdown_categories ||--o{ dropdown_options : "contains"
    dropdown_options ||--o{ customers : "classifies"
    dropdown_options ||--o{ contacts : "status_and_department"
    dropdown_options ||--o{ leads : "source/status/priority"
    dropdown_options ||--o{ tasks : "type/priority/status"

    customers ||--o{ contacts : "has"
    customers ||--o{ deals : "has"
    contacts ||--o{ deals : "primary_contact"
    pipeline_stages ||--o{ deals : "stage"
    leads ||--o| customers : "converts_to"
    leads ||--o| contacts : "converts_to"
    leads ||--o| deals : "converts_to"

    firms ||--o{ ai_api_keys : "stores_encrypted"
    firms ||--o{ ai_model_routes : "configures"
    firms ||--o{ ai_agents : "scopes"
    firms ||--o{ ai_failover_events : "audits_failover"
    firms ||--o{ ai_saved_drafts : "stores_drafts"
    ai_agents ||--o{ ai_execution_logs : "executes"
    ai_agents ||--o{ ai_saved_drafts : "generates"
    ai_models_catalog ||--o{ ai_model_routes : "validates_task_models"
```
