# Menu data verification

Verified on 6 December 2026 by manually reading all 17 pages rendered with Poppler from the exact authoritative source `Seven_Eleven_Cafe_Menu_A4_Print.pdf`. The source is image-only: its lack of a text layer was checked using pypdf. No OCR-derived guesses were used. Rendered source pages are available in the workspace `tmp/pdfs/` directory for repeat inspection.

Source SHA-256: `dceb47493733d0826d1ca5b633f99083e34b56fb8fc84079e65cb7d325d5f013`.

`assets/data/menu.json` is the central editable dataset. The reproducible transcription script is in the workspace at `tools/build_menu_data.py` and is development tooling only. All menu pages should consume the JSON and use category `group` for routing. The all-combos page must include the `breakfast` group as well as `combos`.

## Coverage

154 unique product / offer records in 22 categories: 79 café items, 52 Chinese items, 5 biryani products (including the two 1 KG orders), and 18 combo offers. The 18 offers comprise 6 breakfast combos, 6 meal combos and 6 beverage combos.

| PDF page | Content | Unique records |
| --- | --- | ---: |
| 1 | Business/contact cover, including future app promotion | 0 |
| 2 | Cold Coffee | 5 |
| 3 | Signature Thick Shakes | 5 |
| 4 | Exact duplicate of page 3 | 0 |
| 5 | Beverages and Extras | 6 |
| 6 | Grill Sandwich | 19 |
| 7 | Garlic Bread | 5 |
| 8 | Wraps and Mocktails | 14 |
| 9 | Maggies and Burgers | 15 |
| 10 | Pav Bhaji & More | 10 |
| 11 | Breakfast & Tea-Time Combos | 6 |
| 12 | Veg Rice & Noodles | 20 |
| 13 | Non-Veg Rice & Noodles | 20 |
| 14 | Veg Starters and Soup | 12 |
| 15 | Biryani and 1 KG orders | 5 |
| 16 | Burger, Pizza & Sandwich Combos | 6 |
| 17 | Cafe Favourites & Beverage Combos | 6 |

The decoded embedded image streams of pages 3 and 4 were compared and are identical. The five shake records are therefore present once, with `sourcePages: [3, 4]`. Every ID is unique. The separate `Signature Thick Shakes Menu.png` and `Signature Thick Shakes Menu (1).png` attachments also do not create extra products.

## Preserved source details

- All listed numeric prices are retained. Each record carries a source page, verification status and display order.
- The 40 rice/noodle items plus Chicken Dum Biryani have two prices without named portions. Their order is retained as `Listed option 1` and `Listed option 2`. Half/Full labels are **not** established. Owner confirmation is pending.
- The two bulk products explicitly state 1 KG and are retained separately at ₹1,000 chicken / ₹800 veg.
- The source spellings `Panner Pav Bhaji`, `Egg Omletette Pav`, `Maggies`, `Maggie`, `Water Melon Mojito` and `Grill Sandwich` are preserved. No silent editorial correction was made.
- The original Mocktails category includes Strawberry Shake and Mango Shake; their category remains as printed.
- Pizza, Salted Fries, Lemon Tea, Corn Cheese Sandwich and Cheese Chilli Toast appear as combo components. They are **not** added as independently priced products.
- Breakfast Combo 3 and Beverage Combo B6 contain the same products in reverse name order and advertise the same ₹150 / ₹130 prices. Both source offer records are retained with separate IDs, categories and source pages.
- Illustrations do not establish serving size, ingredients or dietary/allergen status. Classification uses explicit Veg, Paneer, Chicken or Egg names, the Veg section headings, or printed combo symbols. Remaining items are `unknown` (51 records), including generic cheese/chocolate drinks and some bread products without dietary symbols. Paneer names are treated as vegetarian named products; no recipe or egg-free certification is implied. Ask the café about allergens and dietary needs.
- `available: true` means present in the supplied menu, not live stock confirmation. There is no stock backend.

## Printed offers and discount arithmetic

Regular and offer prices below are the printed source prices. Savings and percentages are arithmetic comparisons **against those printed regular prices**, not confirmation that they equal individually ordered component totals. No published offer price was adjusted.

| Source / combo | Printed regular | Printed offer | Difference | Printed % | Calculated % |
| --- | ---: | ---: | ---: | ---: | ---: |
| p11 / 1 | ₹155 | ₹135 | ₹20 | 13 | 12.90 |
| p11 / 2 | ₹135 | ₹120 | ₹15 | 11 | 11.11 |
| p11 / 3 | ₹150 | ₹130 | ₹20 | 13 | 13.33 |
| p11 / 4 | ₹165 | ₹145 | ₹20 | 12 | 12.12 |
| p11 / 5 | ₹105 | ₹90 | ₹15 | 14 | 14.29 |
| p11 / 6 | ₹180 | ₹155 | ₹25 | 14 | 13.89 |
| p16 / 1 | ₹170 | ₹145 | ₹25 | 15 | 14.71 |
| p16 / 2 | ₹210 | ₹180 | ₹30 | 14 | 14.29 |
| p16 / 3 | ₹200 | ₹170 | ₹30 | 15 | 15.00 |
| p16 / 4 | ₹300 | ₹260 | ₹40 | 13 | 13.33 |
| p16 / 5 | ₹180 | ₹155 | ₹25 | 14 | 13.89 |
| p16 / 6 | ₹300 | ₹260 | ₹40 | 13 | 13.33 |
| p17 / B1 | ₹160 | ₹140 | ₹20 | 12 | 12.50 |
| p17 / B2 | ₹200 | ₹175 | ₹25 | 13 | 12.50 |
| p17 / B3 | ₹160 | ₹140 | ₹20 | 12 | 12.50 |
| p17 / B4 | ₹200 | ₹175 | ₹25 | 13 | 12.50 |
| p17 / B5 | ₹230 | ₹200 | ₹30 | 12 | 13.04 |
| p17 / B6 | ₹150 | ₹130 | ₹20 | 13 | 13.33 |

**Owner review required:** B5's printed 12% does not match the 13.04% reduction. B1/B3 print 12% for an exact 12.5% reduction while B2/B4 print 13% for the same reduction; the rounding convention is inconsistent. Dataset retains `advertisedDiscountPercent` and `calculatedDiscountPercent` separately. The frontend should not promote an unqualified discount percentage for these records; show original source amounts with a price-confirmation note.

## Regular totals versus standalone menu prices

| Source / combo | Printed regular | Matched standalone total | Finding |
| --- | ---: | ---: | --- |
| p11 / 1: Hot Coffee + Grill Cheese Sandwich | ₹155 | ₹55 + ₹90 = ₹145 | ₹10 difference |
| p11 / 2: Hot Coffee + Cheese Garlic Bread | ₹135 | ₹55 + ₹90 = ₹145 | ₹10 difference |
| p11 / 3: Regular Cold Coffee + Veg Wrap | ₹150 | ₹50 + ₹90 = ₹140 | ₹10 difference |
| p11 / 6: Veg Wrap + Thick Cold Coffee | ₹180 | ₹90 + ₹60 = ₹150 | Offer ₹155 is ₹5 above matched standalone total |
| p16 / 5: Grill Cheese Sandwich + Thick Cold Coffee | ₹180 | ₹90 + ₹60 = ₹150 | Offer ₹155 is ₹5 above matched standalone total |
| p16 / 6: Chicken Wrap + Ice Tea | ₹300 | ₹110 + ₹90 = ₹200 | Offer ₹260 is ₹60 above matched standalone total |
| p17 / B1: Cheese Garlic Bread + Thick Cold Coffee | ₹160 | ₹90 + ₹60 = ₹150 | ₹10 difference |
| p17 / B2: Grill Cheese Sandwich + Strawberry Shake | ₹200 | ₹90 + ₹90 = ₹180 | ₹20 difference |
| p17 / B3: Veg Cheese Aloo Tikki Burger + Regular Cold Coffee | ₹160 | ₹100 + ₹50 = ₹150 | ₹10 difference |
| p17 / B6: Veg Wrap + Regular Cold Coffee | ₹150 | ₹90 + ₹50 = ₹140 | ₹10 difference; repeated offer components from p11 / 3 |

The remaining 8 offers contain at least one component without an exact independently priced standalone record, so their component total cannot be verified. Do not infer that the combo serving and standalone serving are identical; sizes are not supplied. These differences are retained as review flags rather than business decisions.

## Outstanding owner confirmations

1. Name the two price variants on rice/noodle products and Chicken Dum Biryani.
2. Confirm printed regular totals, offer prices and serving equivalence for the 10 mismatched component totals above, especially the 3 offers above standalone totals.
3. Confirm B5 percentage and the discount-rounding convention.
4. Confirm whether the overlapping breakfast Combo 3 and beverage Combo B6 should continue as separately advertised offers.
5. Confirm dietary/allergen labels where not explicitly established and source spellings if editorial updates are desired.

No owner approval or correction is claimed. Original source prices and records remain intact. This audit covers the supplied menu, not live availability, business hours, food photography authenticity, Google ratings or deployment status.
