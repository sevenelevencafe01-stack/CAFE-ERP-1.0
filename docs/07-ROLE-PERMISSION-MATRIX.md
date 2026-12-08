# 07 — Role & Permission Matrix (RBAC + Multi-Branch Isolation)

Every protected API route enforces **two-layer authorization**:
1. **Capability Check:** Does the user hold the required permission code (`module:action`)?
2. **Tenant Scope Check:** Does the user's `user_branch_roles` assignment grant access to the requested `branch_id` or `franchise_id`? (Default deny on mismatch → `403 Forbidden`.)

## 1. Enterprise Role Hierarchy

| Role Code | Scope Level | Typical Persona |
| --- | --- | --- |
| `central_super_admin` | Organization-Wide (All Franchises & Branches) | Brand Founder / Corporate Owner |
| `franchise_owner` | Franchise-Scoped (All Branches under own Franchise) | Multi-Outlet Franchise Partner |
| `branch_admin` | Single Assigned Branch | Outlet Restaurant Manager |
| `pos_cashier` | Single Assigned Branch | Billing Counter Cashier / Waitstaff |
| `kds_operator` | Single Assigned Branch (Sanitized Kitchen Queue) | Head Chef / Wok & Barista Line |
| `inventory_procurement` | Single Branch or Central Commissary | Purchase & Storekeeper |
| `delivery_coordinator` | Single Assigned Branch | Dispatch & Delivery Rider Lead |
| `marketing_cms_manager` | Org-Wide or Assigned Branches | Brand Marketing & Content Team |
| `finance_auditor` | Org-Wide or Franchise-Scoped (Read-Only + Exports) | Chartered Accountant / Auditor |
| `kiosk_device` | Single Branch Device Token (Write Orders Only) | In-Store Self-Ordering Kiosk |
| `customer` | Own Profile & Own Orders Only | Web / QR / Flutter App Guest |

## 2. Module Permission Matrix

Legend: **F** = Full CRUD/Approve · **W** = Create/Update (scoped) · **R** = Read-Only · **S** = Sanitized View (no PII/billing) · **—** = Denied

| Module / Capability | Super Admin | Franchise Owner | Branch Admin | POS Cashier | KDS Operator | Inventory / Purchase | Delivery Coord | Marketing / CMS | Finance Auditor | Kiosk Device |
| --- | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: |
| Franchise & Branch Provisioning | **F** | R (own) | R (own) | — | — | — | — | — | R | — |
| Master Catalog & Combos | **F** | R | R | R | — | R | — | R | R | R |
| Branch Stock-Out / Price Overrides | **F** | W (bounded) | W (bounded) | — | — | — | — | — | R | — |
| Permanent Dynamic QR Mgmt | **F** | W (own) | W (own) | R | — | — | — | W | — | — |
| Service Channels & Delivery Zones | **F** | W (own) | W (own) | R | — | — | R | — | — | — |
| POS & Live Order Management | **F** | R (own) | **F** (own) | W (own) | — | — | W (delivery) | — | R | W (create) |
| Billing, Manual Payments & Shifts | **F** | R (own) | **F** (own) | W (own) | — | — | W (COD) | — | R | — |
| Refunds & Voids (Audited) | **F** | W (own) | W (own) | — | — | — | — | — | R | — |
| Kitchen Display System (KDS) | **F** | R | R | R | **S + W** (bump) | — | — | — | — | — |
| Recipes & BOM Drafts | **F** | R | W (draft) | — | — | R | — | — | R | — |
| Recipes & BOM Approval | **F** | — | — | — | — | — | — | — | R | — |
| Suppliers, PO & GRN Post | **F** | R (own) | W (own) | — | — | **F** (own) | — | — | R | — |
| Inventory Ledger & Wastage | **F** | R (own) | W (own) | — | — | **F** (own) | — | — | R | — |
| Accounting, Expenses & GST | **F** | R/W (own) | W (expenses) | — | — | — | — | — | **R + Export** | — |
| Customer CRM (PII Access) | **F** | R (own) | R (own) | R (lookup) | — | — | R (delivery only) | R (consented) | — | — |
| Loyalty Rules & Adjustments | **F** | R | R | R (redeem) | — | — | — | W | R | R (redeem) |
| Offers, Coupons & Campaigns | **F** | W (own) | W (local) | — | — | — | — | **F** | R | — |
| Website CMS, Hero & SEO | **F** | — | — | — | — | — | — | **F** | — | — |
| Reports & MIS Exports | **F** | R (own) | R (own) | R (own shift) | — | R (stock) | R (delivery) | R (promo) | **R** (all) | — |
| Centralized Audit Logs | **F** | R (own) | R (own) | — | — | — | — | — | **R** | — |

## 3. Sensitive Action Safeguards
- **Recipe Approval (`recipes:approve`):** Restricted exclusively to `central_super_admin` (or delegated Corporate Chef) to guarantee uniform brand taste and food-cost accuracy across branches.
- **Payment Refunds & Bill Voids (`payments:refund`, `bills:void`):** Mandatory non-empty reason, forbidden for standard `pos_cashier`, and immediately recorded in `audit_logs` with actor IP and timestamp.
- **KDS Zero-PII Guarantee:** `kds_operator` endpoints omit `customer_phone`, `customer_email`, `delivery_address`, `net_payable_paise`, and `payment_status`.
- **Single-Post GRN Lock:** Only `inventory_procurement` / `branch_admin` / `central_super_admin` may post a GRN, and once `status = posted`, no role can re-post or delete it.
