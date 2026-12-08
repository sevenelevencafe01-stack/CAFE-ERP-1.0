# Agent Coordination & Phase-Gate Workflow — 7/11 Café Digital ERP 1.0

## 1. Sequential Execution Protocol (Google AI Studio Runtime)
Because Google AI Studio Build runs as a single primary engineering engine without native parallel sub-agents, every development task executes through the following **mandatory 7-step sequential control loop**:

1. **Scope & Protection Check (`A01`, `A03`, `A04`):** Confirm task ID in `docs/TASK_REGISTRY.md`, verify phase boundary, and inspect existing files before editing.
2. **Architecture & Contract Gate (`A02`, `A18`, `A17`):** Verify no unauthorized stack changes, no destructive migrations, and full API/DTO contract alignment.
3. **Domain & Brand Check (`A05`, `A06`, `A07`, `A12`):** Verify alignment with 7/11 Café brand tokens, original menu data integrity, and Baner operational policies.
4. **Incremental Implementation (`A08`–`A11`, `A14`–`A32`):** Apply minimal, reversible edits within authorized scope only.
5. **Independent Audit & Security Check (`A35`, `A33`):** Scan for placeholder logic, fake success states, PII leaks, auth bypasses, or hardcoded secrets.
6. **Functional & Regression Verification (`A34`):** Run build, TypeScript lint, live API/route checks, and record raw evidence in `docs/TEST_RESULTS.md`.
7. **Status Update, Git Checkpoint & Release Gate (`A03`, `A37`, `A39`, `A40`):** Update `docs/DEVELOPMENT_STATUS.md`, `docs/CHANGELOG.md`, create local checkpoint if applicable, and issue evidence-backed phase verdict.

## 2. Escalation Matrix

| Trigger Condition | Escalate To | Mandatory Action |
| --- | --- | --- |
| Destructive DB migration, table drop, or seed reset | `A17` → `A01` → **Business Owner** | **HARD STOP** until explicit written approval |
| Tax rate (`>0%`), Delivery enablement, or Payment Gateway activation | `A27`/`A28` → `A01` → **Business Owner** | **HARD STOP** — keep defaults locked until owner approves |
| Build error, `tsc` failure, or live route regression | `A34` → `A15`/`A16` → `A03` | Block phase completion until resolved and re-verified |
| Security vulnerability, RBAC bypass, or secret detected | `A33` → `A40` → `A01` | Immediate remediation before any commit or checkpoint |
| Unverified menu price, recipe BOM, or dietary tag | `A12` → `A05` → **Business Owner** | Log in owner approval queue; never fabricate |

## 3. Portability to Google Antigravity
When migrating to Google Antigravity:
1. Load `/agents/manifest.json` as the orchestrator agent registry.
2. Bind each agent ID (`A01`–`A40`) to its Markdown instruction file in `/agents/specialists/`.
3. Configure the 6 controllers (`A02`, `A03`, `A18`, `A34`, `A35`, `A40`) as mandatory pre-merge review gates on pull requests and phase milestones.
