# 7/11 Café Digital ERP 1.0 — Phase 0 Documentation Index

This directory contains the approved **Phase 0 Architecture, Governance, and Specification Package** for the **7/11 Café Digital ERP 1.0** multi-branch, franchise-ready restaurant ecosystem.

> **Governance Rule:** Do not begin Phase 1 implementation until all Phase 0 documents below have been reviewed and approved. Persistent agent and engineering rules are defined in [`/AGENTS.md`](../AGENTS.md).

## Document Map

| # | Document | Purpose |
| --- | --- | --- |
| 01 | [`01-SCOPE-OF-WORK.md`](./01-SCOPE-OF-WORK.md) | Complete functional scope across all 18 core modules, brand baseline, and out-of-scope guardrails |
| 02 | [`02-SYSTEM-ARCHITECTURE.md`](./02-SYSTEM-ARCHITECTURE.md) | Modular Monolith architecture, mandatory stack topology, real-time & async flows, and runtime alignment notes |
| 03 | [`03-REPOSITORY-STRUCTURE.md`](./03-REPOSITORY-STRUCTURE.md) | Monorepo directory layout for Django backend, Next.js web, React Ops/POS/KDS/Kiosk, Flutter app, and Docker/Nginx infra |
| 04 | [`04-MODULE-DEPENDENCY-MAP.md`](./04-MODULE-DEPENDENCY-MAP.md) | Acyclic dependency graph across all 18 domain modules and shared core services |
| 05 | [`05-DATABASE-ER-DIAGRAM.md`](./05-DATABASE-ER-DIAGRAM.md) | Normalized PostgreSQL ER diagram, multi-branch/franchise tenant isolation, and financial ledger guarantees |
| 06 | [`06-API-ARCHITECTURE.md`](./06-API-ARCHITECTURE.md) | API-first REST v1 standards, OpenAPI generation, JWT/RBAC, idempotency, webhooks, and Django Channels WebSockets |
| 07 | [`07-ROLE-PERMISSION-MATRIX.md`](./07-ROLE-PERMISSION-MATRIX.md) | Multi-tier RBAC matrix from Central Super Admin and Franchise Owner to Branch Cashier, KDS, and Kiosk |
| 08 | [`08-UI-UX-DESIGN-SYSTEM.md`](./08-UI-UX-DESIGN-SYSTEM.md) | Original 7/11 Café Maroon & Gold customer identity paired with high-efficiency ERP, POS, KDS, and Kiosk ergonomics |
| 09 | [`09-DEVELOPMENT-ROADMAP.md`](./09-DEVELOPMENT-ROADMAP.md) | Phase 0 to Phase 8 incremental delivery roadmap across all 18 modules |
| 10 | [`10-TESTING-STRATEGY.md`](./10-TESTING-STRATEGY.md) | Unit, branch-isolation, concurrency, E2E, Flutter, WebSocket, and security test pyramid |
| 11 | [`11-SECURITY-POLICY.md`](./11-SECURITY-POLICY.md) | Enterprise security controls, PCI-safe payment architecture, PII protection, audit logs, and disaster recovery |
| 12 | [`12-ACCEPTANCE-CRITERIA.md`](./12-ACCEPTANCE-CRITERIA.md) | Measurable pass/fail exit gates for every phase (Phases 0–8) |
