# ⚡ Enterprise n8n Lead Automation, Deduplication & ERP Sync (`n8n-lead-pipeline`)

[![n8n](https://img.shields.io/badge/Platform-n8n_v1+-EA4B71.svg)](https://n8n.io)
[![Workflow](https://img.shields.io/badge/Workflow-Ready_to_Import-10B981.svg)](workflow.json)
[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](LICENSE)
[![Security: Enterprise](https://img.shields.io/badge/Security-HMAC_Authentication-10B981.svg)](#security--credentials)

Production-ready **n8n enterprise automation pipeline** designed for high-reliability lead intake, atomic event deduplication, and bidirectional ERP/CRM synchronization. Built with modular error boundaries, dead-letter queue (DLQ) alerts, and custom JavaScript data normalizers.

---

## 🎯 Target Production Use Cases

- **ERP & CRM Lead Orchestration:** Ingesting inbound webhooks, sanitizing contact data, and dispatching structured payloads into enterprise backends (SAP / Salesforce / HubSpot / PostgreSQL).
- **High-Volume Deduplication:** Preventing race conditions and redundant entries across multiple landing pages and partner webhooks using composite key hashing (`email + phone`).
- **Resilient Error Handling & DLQ:** Isolating API timeouts, network hiccups, and malformed JSON payloads into dedicated alert channels without interrupting live operations.

---

## 🏗️ Workflow Architecture

```mermaid
flowchart LR
    Inbound["🌐 Inbound Webhook\nPOST /b2b-lead-intake"] --> Validate{"⚙️ Code Node\nValidate & Sanitize"}
    
    Validate -->|❌ Invalid Payload| BadReq["🛑 HTTP 400\nValidation Error Response"]
    Validate -->|✅ Valid Data| Dedup{"⚙️ Code Node\nHash Deduplication"}
    
    Dedup -->|🔁 Duplicate Event| SkipResp["⚠️ HTTP 200\nDuplicate Alert Sent"]
    Dedup -->|✨ New Record| Sync["📊 ERP / CRM Sync\nGoogle Sheets / SAP"]
    
    Sync --> Notify["🔔 Multichannel Alert\nTelegram / Slack / Email"]
    Notify --> GoodResp["✅ HTTP 200\nSuccess Registered"]

    subgraph ErrorHandling ["Global Error Boundary"]
        ErrorNode["🚨 Error Trigger"] --> DLQ["Dead-Letter Queue Alert\nExecution Log & Node Trace"]
    end
```

---

## 📦 What's Inside

1. **`workflow.json`**: Complete, import-ready n8n workflow definition (can be imported directly into n8n via copy-paste or file upload).
2. **Custom JavaScript Normalizer (`Code Node`)**:
   - RFC-compliant email validation regex.
   - E.164 international phone formatting.
   - Payload sanitization and default fallback handling.
3. **Atomic Deduplication Engine (`Code Node`)**:
   - Prevents duplicate entries from repeated form submissions within a sliding time window.
4. **Dead-Letter Queue (DLQ) Fallback**:
   - Captures any downstream HTTP/API timeout and alerts the engineering team with full execution metadata.

---

## 🚀 How to Import into n8n

1. Download or copy [workflow.json](workflow.json).
2. Open your n8n workspace (Cloud or Self-Hosted).
3. Click **Workflows** ➔ **Import from File** (or press `Ctrl+V` on the workflow canvas).
4. Configure your credentials (Webhook URL, ERP/CRM connection, notification tokens).
5. Click **Save** and toggle **Active**.

---

## 💼 Commercial Licensing & Deployment

This production module is developed and maintained by **Nataliia Zyma**.

Available for **turnkey integration**, **custom node development**, or **enterprise workflow audits**:
- **Direct Email:** [`areonixsupport@gmail.com`](mailto:areonixsupport@gmail.com)
- **GitHub:** [@zymaneta-eng](https://github.com/zymaneta-eng)
- **Turnkey Integration:** Full setup, Docker self-hosted deployment, or n8n Cloud configuration within 24–48 hours.
