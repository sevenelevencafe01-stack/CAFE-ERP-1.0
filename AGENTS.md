# AGENTS.md — Master Project Protection, Governance & Specialist Organization
## 7/11 Café Digital ERP 1.0 (`7/11 Café — Seven Eleven`)

This file is the permanent engineering, architectural, and governance constitution for **7/11 Café Digital ERP 1.0**. Every engineer and AI coding agent (in Google AI Studio Build today and Google Antigravity in the future) MUST follow every rule in this file without exception.

---

## 1. Master Development Protection Rules (Non-Negotiable)

- **Never** restart the application from scratch.
- **Never** delete existing working modules.
- **Never** replace the complete existing application unnecessarily.
- **Never** remove existing menu products, prices, or verified food/brand images.
- **Never** reset existing business data.
- **Never** change the approved brand identity (`7/11 Café — Seven Eleven`).
- **Never** introduce a generic unrelated UI template.
- **Never** break existing routes or navigation.
- **Never** perform destructive database migrations without explicit owner approval.
- **Never** silently change the technology stack.
- **Never** hardcode production credentials or expose API keys in frontend code.
- **Never** report untested features as working.
- **Never** mark UI-only or mock modules as commercially complete.
- **Always** inspect existing file implementations and dependencies before editing.
- **Always** use incremental, reversible development and maintain version-control checkpoints when Git is available.

---

## 2. Execution Mode & Antigravity Portability

- **Current Environment (Google AI Studio Build):** Single primary coding agent. Independent parallel multi-agent execution is **NOT** natively supported in this runtime. All 40 specialist profiles (`/agents/manifest.json` and `/agents/specialists/A01-*.md`–`A40-*.md`) operate as persistent project instructions executed **sequentially** according to each specialist's authorized scope and controller gates.
- **Future Portability (Google Antigravity):** Every specialist profile uses standardized YAML frontmatter + structured Markdown sections + `/agents/manifest.json` so native multi-agent orchestrators can import `A01`–`A40` directly without rewriting governance rules.

---

## 3. Permanent 40-Specialist Organization & 6 Cross-Department Controllers

Full definitions live in `/agents/manifest.json`, `/agents/specialists/`, `/docs/AGENT_REGISTRY.md`, `/docs/AGENT_RESPONSIBILITIES.md`, and `/docs/AGENT_COORDINATION.md`.

### Active Cross-Department Control Functions (Mandatory on Every Phase)
1. **Master Monitoring Controller — `A03`** (Project Manager): Tracks all tasks (`docs/TASK_REGISTRY.md`), 24-module progress (`docs/DEVELOPMENT_STATUS.md`), blockers, regressions, and technical debt using evidence-backed denominators only.
2. **Functional Verification Controller — `A34`** (QA Automation Engineer): Verifies builds, TypeScript checks, routes, forms, API responses, CRUD flows, and records actual test evidence in `docs/TEST_RESULTS.md`.
3. **Architecture Compliance Controller — `A02`** (Enterprise Solution Architect): Protects approved architecture, reviews dependencies, guards shared components, and reviews database/API designs.
4. **Independent Audit Controller — `A35`** (Independent Code Auditor): Audits specialist output for incomplete logic, placeholders, duplicated code, fake success notifications, and security defects.
5. **Integration Controller — `A18`** (API Integration Architect): Verifies inter-module contracts, shared data consistency, OpenAPI parity, and prevents breaking payload changes.
6. **Release Controller — `A40`** (Release & UAT Manager): Validates phase acceptance criteria and prevents premature production releases without verifiable evidence.

---

## 4. Architecture Continuity (Current Transitional vs. Locked Long-Term Target)

- **Current AI Studio Runtime (Preserved until Migration Phase Approval):** React 19 + TypeScript + Vite SPA + Tailwind CSS v4 + Node.js/Express (`server.ts`) + WebSockets (`ws`) + Drizzle ORM + Google Cloud SQL PostgreSQL (66 normalized tables) + Firebase Google Sign-In paired with 8-role PostgreSQL RBAC.
- **Approved Long-Term Target Commercial Architecture (Locked):**
  - Customer Website & PWA: Next.js + TypeScript + Tailwind CSS
  - Admin Panel, POS Billing, KDS & Self-Order Kiosk: React + TypeScript + Tailwind CSS
  - Mobile Applications: Flutter (iOS & Android)
  - Backend: Django REST Framework (API-first, multi-branch modular monolith)
  - Database: PostgreSQL (never Firebase as primary DB)
  - Real-Time: Django Channels | Cache & Jobs: Redis + Celery | API Docs: OpenAPI
  - Media Storage: S3-compatible | Deployment: Docker + Nginx on Independent VPS | VCS: GitHub
- **Rule:** Do NOT perform an automatic framework or database migration until the migration phase (`docs/MIGRATION_PLAN.md`) is explicitly approved.

---

## 5. Core Engineering, Data, Brand & Security Invariants

1. **Integer Monetary Precision:** Store all currency values in integer **paise** (`INR`, `Asia/Kolkata`). Never use floating-point math for prices, tax, discounts, payments, or ledgers.
2. **Authoritative Menu Protection:** Preserve all verified data from the 29-page menu (`22` categories, `154` products, `82` variants, `18` combos, original `/assets/images/brand/logo.webp`, verified food/hero WebP assets, and `/assets/documents/cafe-menu.pdf`). Never fabricate missing prices, ingredients, recipes, or dietary tags (`docs/MENU_DATA_POLICY.md`).
3. **Commercial Policy Guardrails (Owner Defaults):**
   - Online payment gateway disabled (`onlineGatewayEnabled: false`) — offline Cash & Manual Counter UPI / COD settlement only until authorized.
   - Tax default `0%` (`rateBps: 0`) until accountant/owner configures GST in Admin Settings.
   - Delivery channel `OFF` until verified café coordinates & delivery zones are configured.
4. **Approved Brand Tokens (`design-tokens/tokens.json` & `docs/DESIGN_SYSTEM.md`):** Primary Dark `#321508`, Primary Brand `#652900`, Secondary Brand `#A65B26`, Accent `#D99A58`, Surface Beige `#F5DCC0`, Surface Cream `#FFF5E9`, White `#FFFFFF`, Primary Text `#321508`.
5. **Security & Privacy (`docs/SECURITY_POLICY.md`):** Enforce server-side auth & RBAC on all `/api/v1/admin/*` routes, parameterized ORM queries, zero PII on KDS and public tracking endpoints, append-only financial/stock/audit ledgers, and zero secrets in Git or frontend bundles.
6. **Separation of Concerns:** Keep internal development reports (`docs/DEVELOPMENT_STATUS.md`, `docs/TASK_REGISTRY.md`) strictly separate from customer-facing pages and operational restaurant dashboards.
