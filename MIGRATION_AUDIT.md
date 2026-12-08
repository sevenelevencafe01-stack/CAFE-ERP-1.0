# Menu Migration Audit Report — 7/11 Café Digital ERP 1.0

- **Source Dataset**: `/site/assets/data/menu.json` (restored from `seven-eleven-cafe-github (1) (1).zip` in `sevenelevencafe01-stack/CAFE-ERP-1.0`)
- **Target Database**: Cloud SQL PostgreSQL `ai-studio-dd5a4755` (`asia-southeast1`)
- **Migration Runner**: `runIdempotentSeed()` in `/src/db/seed.ts` (also invokable via `POST /api/v1/admin/migrate-menu`)

## Two-Run Idempotency Verification

| Metric | Run 1 (Initial Seed) | Run 2 (Repeat Run) | Live PostgreSQL Count |
| --- | ---: | ---: | ---: |
| Categories Imported | 22 | 0 | 22 |
| Products Imported | 154 | 0 | 154 |
| Variants Imported | 82 | 0 | 82 |
| Combos Imported | 18 | 0 | 18 |
| Roles Provisioned | 8 | 0 | 8 |
| Service Channels | 3 | 0 | 3 |
| Dining Tables | 8 | 0 | 8 |
| Hero Slides | 5 | 0 | 5 |

## Integrity Rules Enforced
1. Original INR prices preserved in exact integer paise (`rupees * 100`).
2. Unlabeled dual-price items preserved as neutral options without inventing "Half/Full" labels.
3. All original WebP product images and hero assets linked directly to `/assets/images/*`.
4. Delivery channel initialized to `OFF` (`isEnabled = false`) and default Tax initialized to `0%` (`rateBps = 0`) per confirmed owner requirements.
5. Zero fabricated recipes, customer reviews, operating hours, or unverified café coordinates inserted.
