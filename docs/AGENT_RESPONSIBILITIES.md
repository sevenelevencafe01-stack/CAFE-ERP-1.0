# Agent Responsibilities & Control Charter — 7/11 Café Digital ERP 1.0

This document summarizes the binding responsibilities, deliverables, and boundaries of the **6 Mandatory Cross-Department Controllers** and the **5 Specialist Departments**. Detailed 14-field definitions for each specialist `A01`–`A40` are persisted in `/agents/specialists/`.

## 1. Mandatory Cross-Department Control Functions

| Controller Role | Assigned Agent | Binding Mandate | Required Output Artifact |
| --- | --- | --- | --- |
| **Master Monitoring Controller** | `A03` | Track every task, 24-module progress, dependencies, incomplete features, blockers, regressions, and technical debt with zero invented percentages. | `docs/TASK_REGISTRY.md`, `docs/DEVELOPMENT_STATUS.md`, `docs/RISK_REGISTER.md` |
| **Functional Verification Controller** | `A34` | Verify builds, TypeScript compilation, routes, forms, CRUD APIs, buttons, auth gates, and record executed test evidence. | `docs/TEST_RESULTS.md` |
| **Architecture Compliance Controller** | `A02` | Protect approved architecture, review dependencies, guard shared components, prevent unauthorized stack/schema changes. | `docs/ARCHITECTURE.md`, `docs/MODULE_DEPENDENCIES.md` |
| **Independent Audit Controller** | `A35` | Independently inspect specialist code for placeholders, dead logic, duplicated code, fake success notifications, and security defects. | `docs/FEATURE_STATUS_MATRIX.md`, audit notes in `docs/RISK_REGISTER.md` |
| **Integration Controller** | `A18` | Guarantee cross-module data consistency, OpenAPI/DTO parity, idempotency, and zero incompatible breaking changes. | `API_DOCUMENTATION.md`, integration checks in `docs/TEST_RESULTS.md` |
| **Release Controller** | `A40` | Enforce acceptance criteria gates, block premature production releases, and sign off Phase Readiness verdicts strictly on evidence. | `docs/ACCEPTANCE_CRITERIA.md`, `docs/CHANGELOG.md`, Phase Completion Reports |

## 2. Department Accountability Matrix

- **Department A (`A01`–`A05`) — Management & Architecture:** Strategic orchestration, architectural governance, requirement traceability, QSR domain accuracy, and owner escalation.
- **Department B (`A06`–`A13`) — Brand & UI/UX:** Brand identity guardianship, canonical design tokens (`design-tokens/tokens.json`), responsive customer/ERP/POS/KDS/Kiosk/mobile UX, menu catalog accuracy, and WCAG 2.1 AA compliance.
- **Department C (`A14`–`A21`) — Software Engineering:** Frontend TypeScript/React implementation, Express transitional backend & Django REST parity, PostgreSQL schema integrity, API contract enforcement, real-time WebSockets, POS printing, and future Next.js/Flutter tracks.
- **Department D (`A22`–`A32`) — Restaurant Business Operations:** End-to-end commercial rules across QR/Tables, Orders, Kitchen/KOT, Inventory/BOM, Procurement/GRN, Finance/GST, Offline/Future Payments, CRM/Loyalty, SEO/Marketing, HRMS, and Multi-Branch Franchise management.
- **Department E (`A33`–`A40`) — Quality, Security & Deployment:** Cybersecurity & RBAC, QA automation & regression, independent code audit, performance optimization, DevOps/Git governance, backup/DR, technical documentation, and release gating.
