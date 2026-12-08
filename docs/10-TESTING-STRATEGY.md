# 10 — Testing Strategy

Quality assurance is automated across every layer of the stack and gated in GitHub Actions CI before any merge into `main`.

## 1. Automated Testing Pyramid

| Layer | Toolchain | Scope & Coverage Targets |
| --- | --- | --- |
| **Backend Unit & Domain Services** | `pytest`, `pytest-django`, `factory_boy` | Integer-paise math, cart pricing, offer stacking, GST calculation, BOM explosion, royalty math, state machine transitions (target ≥ 85% domain service coverage). |
| **API & Multi-Branch Isolation Tests** | `pytest` + DRF `APIClient` + real PostgreSQL container | Every `/api/v1/` endpoint tested for: `401` unauthenticated, `403` wrong role, `403` cross-branch access (Branch A user requesting Branch B resource), input validation (`400`), and OpenAPI schema conformance. |
| **Concurrency & Idempotency Tests** | `pytest` with `TransactionTestCase` & threads | Duplicate `Idempotency-Key` order submission creates exactly 1 row; concurrent `POST /goods-receipts/{id}/post/` posts stock ledger exactly once; simultaneous loyalty redemptions cannot drive wallet balance negative. |
| **WebSocket & Async Job Tests** | `channels.testing.WebsocketCommunicator` + Celery eager/worker tests | Order placement broadcasts to `branch_{id}_pos` & `branch_{id}_kds` within `< 300ms`; KDS payload asserted to contain zero phone/email/billing fields; Celery retry idempotency verified. |
| **Web & Ops Frontend Tests** | `Vitest`, React Testing Library, `Playwright` | Next.js customer browse → customize → cart → checkout → tracking; React POS billing/shift closing; KDS ticket bump; Kiosk 60s idle reset; desktop & mobile responsive viewports. |
| **Flutter Mobile Tests** | `flutter test`, widget tests, integration tests | Menu rendering, QR scan redirect, cart quote sync, order tracking stream, loyalty wallet screen, offline error handling. |
| **Security & Load Verification** | `bandit`, `pip-audit`, `npm audit`, `k6` / `Locust` | Peak rush simulation (50+ concurrent orders/min across multi-branch POS + QR + Kiosk), OWASP Top 10 checks, SQLi/XSS/IDOR regression tests. |

## 2. Mandatory Synthetic Test Data Rules
- **Zero real customer PII** (use synthetic RFC 2606 emails `@example.test` and reserved test phone numbers).
- **Zero production payment credentials** (use sandbox keys and deterministic webhook signature fixtures).
- **Menu Seed Idempotency Test:** Every CI run executes `import_approved_menu` twice consecutively against a clean PostgreSQL database and asserts exact category/product/combo counts with `0` duplicates on the second run.

## 3. Release Defect Severity Policy
- **Sev-1 (Blocker — Must Fix Before Phase Sign-Off):** Cross-branch data leak, double stock posting, monetary rounding error, duplicate order creation, broken payment reconciliation, or auth bypass.
- **Sev-2 (High):** Broken core workflow on desktop/mobile/POS/KDS/Kiosk, broken receipt/KOT print, or failed CSV export.
- **Sev-3 (Medium/Low):** Minor visual alignment or non-blocking UX polish tracked for next sprint.
