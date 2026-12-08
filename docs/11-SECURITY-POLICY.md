# 11 — Enterprise Security Policy

Security is designed into every tier of **7/11 Café Digital ERP 1.0** from Phase 0 onward.

## 1. Multi-Branch Tenant Isolation
- Every branch-scoped queryset uses a centralized `BranchScopedManager` / DRF `BranchScopeMixin` enforcing `queryset.filter(branch_id=request.branch_id)` at the database level.
- Cross-branch object ID guessing (IDOR) is prevented by returning `403` / `404` whenever an entity's `branch_id` does not match the caller's authorized scope.
- Franchise Owners are strictly restricted to `branch.franchise_id == request.franchise_id`.

## 2. Authentication, Secrets & Credential Hygiene
- **Zero Hardcoded Secrets:** Database passwords, Django `SECRET_KEY`, JWT signing keys, Redis passwords, payment gateway keys, and messaging API keys live exclusively in environment variables / Vault / host secret stores—never committed to Git.
- **Password & Token Policy:** Passwords hashed with `Argon2id`; JWT access tokens expire in 15 minutes with refresh token rotation & reuse revocation; Kiosk devices use scoped rotatable device tokens.
- **No Production Credentials in Dev/Staging:** Sandbox-only payment & notification keys in non-production environments.

## 3. Payment Security & Financial Integrity
- **Zero Raw Card Storage (PCI-DSS Scope Reduction):** Raw card numbers, CVV, or bank credentials are never collected or stored by our backend or frontend.
- **Offline Counter / COD Settlement First:** Orders are never auto-marked `paid` upon placement, kitchen acceptance, or delivery; cashiers record Cash/Counter UPI explicitly, or verified gateway webhooks settle online transactions.
- **Webhook Verification:** Future payment gateway webhooks require strict HMAC-SHA256 signature validation, replay timestamp checks, raw payload logging, and idempotent settlement updates.
- **Immutable Financial Ledgers:** Refunds, voids, and discounts require elevated RBAC permissions, mandatory reasons, and append-only audit entries.

## 4. Data Privacy, PII Minimization & Input Safety
- **KDS & Public Tracking Privacy:** Kitchen Display endpoints and guest order-tracking endpoints (`tracking_token`) never expose customer phone numbers, emails, full delivery addresses, or other guests' bills.
- **ORM Parameterization & Safe Rendering:** All PostgreSQL queries use Django ORM / parameterized SQL (zero raw string interpolation); React/Next.js/Flutter use safe text bindings (no unsafe HTML injection).
- **Upload Hardening:** Product & hero media uploads validate MIME type, magic bytes, file size caps, sanitized filenames, and serve with `X-Content-Type-Options: nosniff` without script execution.
- **Edge Protection (Nginx + DRF):** Mandatory HTTPS/TLS 1.3, HSTS, strict CORS allowlists, CSRF protection on cookie routes, and Redis-backed rate limiting on OTP, login, QR scan, quote, and order endpoints.

## 5. Centralized Audit Logging & Disaster Recovery
- Every sensitive action (login failure/success, role change, price override, recipe approval, GRN posting, refund/void, channel toggle, franchise royalty edit, export download) writes an immutable `audit_logs` record capturing `actor_id`, `branch_id`, `action`, `entity_type`, `entity_id`, `before_json`, `after_json`, `ip_address`, and `timestamp`.
- **Backups & Recovery:** Automated encrypted daily PostgreSQL backups + WAL archiving (`pg_dump` / `pgBackRest`) with off-host retention and monthly documented restore drills (`RPO <= 1 hour`, `RTO <= 2 hours`).
