# FlagForge

**Multi-Tenant Feature Flag, Progressive Rollout & A/B Experimentation Platform**

[![CI](https://img.shields.io/github/actions/workflow/status/YOUR_USERNAME/flagforge/ci.yml?label=CI&logo=github)](./.github/workflows/ci.yml)
[![FastAPI](https://img.shields.io/badge/Backend-FastAPI-009688?logo=fastapi&logoColor=white)](https://fastapi.tiangolo.com/)
[![Next.js](https://img.shields.io/badge/Frontend-Next.js_16-000000?logo=nextdotjs&logoColor=white)](https://nextjs.org/)
[![PostgreSQL](https://img.shields.io/badge/Database-PostgreSQL-4169E1?logo=postgresql&logoColor=white)](https://www.postgresql.org/)
[![Redis](https://img.shields.io/badge/Cache-Redis-DC382D?logo=redis&logoColor=white)](https://redis.io/)

FlagForge separates management operations (**Control Plane**) from high-throughput runtime flag evaluation (**Evaluation Plane**), enabling engineering teams to ship dark launches, run deterministic percentage rollouts, trigger instant kill-switches, and maintain full compliance audit trails across isolated organizations and environments.

---

## Architecture Overview

```text
+-------------------------------------------------------------------+
|                        Next.js Control UI                         |
|   Feature Flags  |  Live Playground  |  API Keys  |  Audit Logs   |
+---------------------------------+---------------------------------+
                                  | JWT Bearer (RBAC: Admin/Dev/Viewer)
                                  v
+-------------------------------------------------------------------+
|                     Control Plane (FastAPI)                       |
|  - Multi-tenant Org & Environment Isolation (dev / staging / prod)|
|  - SHA-256 Hashed Scoped API Key Lifecycle                        |
|  - Diff-Based Immutable Audit Logging + Cache Invalidation        |
+---------------------------------+---------------------------------+
                                  |
                 +----------------+----------------+
                 v                                 v
   +---------------------------+     +---------------------------+
   |   PostgreSQL (Supabase)   |     |      Redis (Upstash)      |
   |  Source of Truth (9 ORM   |     |  Read-Through Env Config  |
   |  Models + Alembic)        |     |  Cache (Instant Busting)  |
   +---------------------------+     +-------------+-------------+
                                                   ^
                                                   | Cache Hit (~33ms p50)
+--------------------------------------------------+----------------+
|                   Evaluation Plane (POST /v1/evaluate)            |
|  - X-API-Key Environment Auth (No JWT Overhead)                   |
|  - Deterministic MurmurHash3 (mmh3) User Bucketing (0-99)         |
|  - Global Kill-Switch & Attribute Targeting Rules                 |
+-------------------------------------------------------------------+
                 ^                                 ^
                 |                                 |
      +----------+----------+           +----------+----------+
      |  Python Client SDK  |           | TypeScript/JS SDK   |
      |  (TTL Fallback)     |           | (TTL Fallback)      |
      +---------------------+           +---------------------+