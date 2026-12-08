# Security & Privacy Policy — 7/11 Café Digital ERP 1.0

> Owned by **Cybersecurity Architect (`A33`)** with verification by **QA (`A34`)** and **Independent Audit (`A35`)**. Expands `/docs/11-SECURITY-POLICY.md`.

## 1. Mandatory Security Controls (Current Verified Baseline)
1. **Zero Hardcoded Secrets & Credential Hygiene:**
   - All database URLs, Firebase service credentials, and runtime secrets reside strictly in server-side environment variables (`process.env`), never in frontend bundles or committed files.
   - `.env*` is strictly excluded in `.gitignore` (only secret-free `.env.example` is tracked).
2. **Authentication & 8-Role Server-Side RBAC:**
   - Every `/api/v1/admin/*` route executes `requireStaffAuth` (verifying Firebase ID token via `firebase-admin`) followed by `requirePermission(...)` against PostgreSQL `users → user_roles → role_permissions`.
   - Unauthenticated requests MUST fail closed with HTTP `401`; unauthorized role calls MUST fail closed with HTTP `403`.
3. **SQL Injection & Input Validation Protection:**
   - All PostgreSQL queries use parameterized Drizzle ORM builders (`src/db/*`).
   - Request bodies are validated via `zod` schemas before database writes.
4. **PII Minimization & Endpoint Sanitization:**
   - `/api/v1/admin/kds` returns **sanitized kitchen tickets only** — zero customer phone numbers, emails, or billing amounts.
   - `/api/v1/public/order-tracking/:token` uses unguessable random tokens scoped strictly to one order and omits raw customer phone PII.
5. **Commercial Payment & Financial Integrity:**
   - Online payment gateway integration is **disabled** (`onlineGatewayEnabled: false`). Zero credit/debit card details are collected, processed, or stored.
   - Payments, refunds (mandatory reason), stock movements, and audit logs are append-only immutable ledgers.
6. **Upload & Static Asset Safety:**
   - Admin product image uploads use Multer with file size and MIME type restrictions under `uploads/`.
7. **Backup & Disaster Recovery (`A38`):**
   - `scripts/backup-db.sh` and `scripts/restore-db.sh` use environment variables (`DATABASE_URL`) rather than hardcoded database passwords.

## 2. Target Production Hardening Requirements (Before Production Launch)
- Enforce strict HTTP security headers (HSTS, CSP, X-Frame-Options/frame-ancestors, X-Content-Type-Options) via Nginx reverse proxy (`nginx.conf`).
- Add Redis-backed rate limiting on public order submission, tracking lookup, and auth endpoints.
- Enforce branch-level row authorization (`branch_id` check) on every admin query once multi-branch migration is approved.
- Execute formal OWASP Top 10 security review and backup/restore drill before production go-live.


---

## Phase 005 Security Hardening & Dependency Audit (2026-12-08)
1. **Customer Session & Credential Hygiene**:
   - Customer passwords use Node `crypto.scryptSync` with per-user random salt and `crypto.timingSafeEqual` verification.
   - Custom customer Bearer tokens (`c711_*`) are hashed (`SHA-256`) at rest in `customer_sessions` and held **strictly in React memory** (`CustomerAuthContext.tsx`), never persisted in `localStorage` or `sessionStorage`.
   - All customer address and order reorder routes enforce strict `eq(customerAccountId, req.customerAccount.id)` ownership checks (IDOR verified blocked with `404`).
2. **QR Open-Redirect / XSS / SSRF Mitigation**:
   - `validateSafeQrDestination` blocks `javascript:`, `data:`, `http://`, protocol-relative `//`, localhost/loopback/private IPs, and non-allow-listed external domains.
3. **Fail-Closed Payment Webhook Verification**:
   - `POST /api/v1/public/payments/webhook/:provider` rejects unconfigured providers (`503`) and missing/invalid HMAC signatures (`401`).
4. **Dependency Vulnerability Audit (`bun audit` run 2026-12-08)**:
   - Reported `9` transitive advisories (`2 high`: `@grpc/grpc-js` via `firebase`/`firebase-admin`, `unzipper` via `exceljs`; `6 moderate`: `esbuild`, `glob`, `minimatch`, `uuid`; `1 low`: `@grpc/grpc-js`). None expose customer secrets in runtime storefront routes; tracked in `RISK_REGISTER.md` for scheduled upstream SDK upgrades.
