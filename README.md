# ⚡ Enterprise n8n Lead Automation, Deduplication & ERP Sync (`n8n-lead-pipeline`)

[![n8n](https://img.shields.io/badge/Platform-n8n_v1+-EA4B71.svg)](https://n8n.io)
[![License: MIT](https://img.shields.io/badge/License-MIT-green.svg)](LICENSE)
[![Security: Enterprise](https://img.shields.io/badge/Security-HMAC_Authentication-10B981.svg)](#security--credentials)
[![Architecture: Event-Driven](https://img.shields.io/badge/Architecture-Event--Driven-blue.svg)](#)

A production-ready **n8n enterprise automation pipeline** designed for high-reliability lead intake, atomic event deduplication, and bidirectional ERP/CRM synchronization. Built with modular error boundaries, dead-letter queue (DLQ) alerts, and custom JavaScript data normalizers.

---

## 🎯 Target Production Use Cases

- **ERP & CRM Lead Orchestration:** Ingesting inbound webhooks, sanitizing contact data, and dispatching structured payloads into enterprise backends (SAP / Salesforce / HubSpot / PostgreSQL).
- **High-Volume Deduplication:** Preventing race conditions and redundant entries across multiple landing pages and partner webhooks using composite key hashing (`email + phone`).
- **Resilient Error Handling & DLQ:** Isolating API timeouts, network hiccups, and malformed JSON payloads into dedicated alert channels without interrupting live operations.

---

## 🏗️ Workflow Architecture

```mermaid
flowchart TD
    Inbound[🌐 Inbound Webhook / ERP Trigger] --> Validate{Code Node: Email & Phone Validation}
    
    Validate -->|❌ Invalid Payload| BadReq[HTTP 400 Response + Alert]
    Validate -->|✅ Valid Data| Dedup{Code Node: Hash-Based Deduplication}
    
    Dedup -->|🔁 Duplicate Event| SkipResp[HTTP 200: Existing Record Noted]
    Dedup -->|✨ New Record| Sync[ERP / CRM Database Sync]
    
    Sync --> Notify[Instant Multichannel Alert: Telegram / Slack / Email]
    Notify --> GoodResp[HTTP 200: Successfully Processed]

    subgraph Error Handling [Global Error Trigger]
        ErrorNode[🚨 Error Trigger] --> DLQ[Dead-Letter Queue Alert & Payload Dump]
    end
```

---

## ✨ Key Capabilities

- **Strict Payload Sanitization:** Custom JS / Python nodes enforce E.164 phone normalization, RFC-compliant email regex, and nested JSON parsing.
- **Atomic Idempotency:** Eliminates double-charges, duplicate order creation, and CRM contact pollution.
- **Fail-Safe Operation:** Dedicated global error-handling workflows notify operations teams with stack trace and execution ID for one-click replaying.

---

## 🖼️ Workflow Canvas & Execution Preview

*(Visual UI screenshots and pipeline architecture previews from `/screenshots`).*

```
+------------------------------------------------------------------------------------+
|  n8n WORKFLOW: ENTERPRISE LEAD INGESTION & ERP SYNC                                |
+------------------------------------------------------------------------------------+
|  [ Webhook Node ]  -->  [ Code: Data Sanitizer ]  -->  [ IF: Deduplication Check ] |
|                                                                                    |
|  * Status: ACTIVE (Production)         * Execution Time: < 85 ms                   |
|  * Error Trigger: CONFIGURED (DLQ)     * Target: SAP / ERP Endpoint + CRM Database |
+------------------------------------------------------------------------------------+
```

---

## 💼 Commercial Licensing & Deployment

This production module is developed and maintained by **Nataliia Zyma**.

Available for **turnkey integration**, **custom node development**, or **enterprise workflow audits**:
- **Direct Email:** [`zymaneta@gmail.com`](mailto:zymaneta@gmail.com)
- **GitHub:** [@zymaneta-eng](https://github.com/zymaneta-eng)
- **Turnkey Integration:** Full setup, Docker self-hosted deployment, or n8n Cloud configuration within 24–48 hours.
