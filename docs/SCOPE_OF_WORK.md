# Scope of Work — 7/11 Café Digital ERP 1.0

> Preserves and aligns with existing `/docs/01-SCOPE-OF-WORK.md` while mapping all 24 monitored modules to Phase 002 governance, 40 specialist owners (`A01`–`A40`), and commercial delivery phases.

## 1. Business Vision
Upgrade the approved **Seven Eleven Café & Chinese** brand (`7/11 Café — Seven Eleven`, Baner, Pune) into a scalable, multi-branch, franchise-ready restaurant digital commerce and ERP ecosystem serving:
- Café & Beverages
- Chinese Cuisine
- Breakfast & Quick Bites
- Biryani & Meals
- Fast Food & Snacks
- Value & Breakfast Combos

## 2. In-Scope Commercial Modules (24 Tracked Domains)

| # | Module | Primary Owner | Current Baseline State | Target Commercial State |
| --- | --- | --- | --- | --- |
| 1 | Public Website | `A08` / `A14` | Implemented (Vite React SPA) | Next.js SSR + PWA |
| 2 | Digital Menu | `A08` / `A12` | Implemented (22 cats / 154 items / 18 combos) | Next.js + Branch Overrides |
| 3 | Product Master | `A12` / `A15` | Implemented (CRUD + 3-image upload + variants) | Central Master + Branch Pricing |
| 4 | Customer Ordering | `A23` / `A08` | Implemented (Dine-In/Takeaway live; Delivery gated OFF) | Full Omnichannel + Scheduled Orders |
| 5 | QR Management | `A22` | Implemented (Table QR tokens + menu QR) | Permanent Dynamic QR Router + Analytics |
| 6 | Table Management | `A22` | Implemented (8 Baner tables + CRUD) | Floor Plan + Live Occupancy + Merge/Split |
| 7 | Central Admin | `A09` / `A01` | Implemented (11 ERP modules, 8-role RBAC) | Multi-Branch Central Super Admin |
| 8 | Branch Admin | `A32` / `A09` | Not Started (Single-outlet Baner mode) | Isolated Per-Branch Admin Console |
| 9 | POS Billing | `A21` / `A11` | Implemented (Cash & Counter UPI settlement) | Full POS + Hold/Recall + Split Bill + ESC/POS |
| 10 | Kitchen Display (KDS) | `A24` / `A11` | Implemented (4-col chevron, zero-PII, WS) | Multi-Station KDS (Bar/Wok/Biryani) + SLA |
| 11 | Token Display | `A24` / `A11` | Not Started (Pickup tokens generated in DB only) | Dedicated Customer Counter Token TV Screen |
| 12 | Inventory | `A25` | Implemented (Raw materials, ledger, low stock, wastage) | Branch Stock + Batch/Expiry + Auto Reorder |
| 13 | Recipe and BOM | `A25` | Implemented (Draft → Owner Approval workflow) | Auto BOM Costing + Live Consumption |
| 14 | Procurement | `A26` | Implemented (Suppliers, POs, single-post GRN) | Vendor Portals + 3-Way Invoice Match |
| 15 | Finance and Accounting | `A27` / `A28` | Partial (Collections, Expenses, Reports, 0% tax) | Full Double-Entry Ledger, GST, P&L, Balance Sheet |
| 16 | CRM | `A29` | Partial (Customer snapshots & order links) | Unified Customer Profiles, Segments & History |
| 17 | Loyalty | `A29` | Not Started | Append-Only Points Ledger, Tiers & Rewards |
| 18 | Marketing | `A30` | Partial (Hero CMS + Coupons/Offers) | Targeted Campaigns + Google Business + SEO |
| 19 | Mobile Applications | `A19` / `A10` | Not Started (Responsive mobile web only) | Native Flutter Customer & Staff Apps |
| 20 | HRMS | `A31` | Partial (8-role Staff Users only) | Shifts, Attendance, Leave & Payroll |
| 21 | Franchise | `A32` | Not Started | Franchise Onboarding, Royalties & Central MIS |
| 22 | Reports | `A27` / `A09` | Implemented (Dashboard KPIs + CSV Exports) | Cross-Branch MIS + Scheduled Reports |
| 23 | Security | `A33` | Implemented (Auth, RBAC, PII isolation, Audit) | Pentest Hardening, WAF, Rate Limits, Key Rotation |
| 24 | Deployment | `A37` / `A38` | Partial (AI Studio live + Dockerfile/Nginx drafts) | Production VPS Docker + Nginx + Automated Backups |

## 3. Out-of-Scope for Phase 002 (Strict Execution Boundary)
- No new commercial modules implemented in Phase 002.
- No complete UI/UX redesign (deferred to approved **Phase 003**).
- No automatic database or backend framework migration.
- No online payment gateway integration without explicit owner signoff.
- No production deployment or paid cloud resource provisioning.
