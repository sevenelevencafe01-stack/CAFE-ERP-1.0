# Asset provenance

All food, hero, logo and menu imagery comes from the supplied local café files. No stock restaurant interiors, staff photographs or generated replacements were introduced.

- `images/original-menu/`: 18 original PNG files, including the two byte-identical Signature Thick Shakes filenames. Original source PNGs are excluded from this GitHub package; optimized WebP versions are retained.
- `images/hero/originals/`: the five supplied cinematic still images (original PNGs excluded from this package). These are still illustrations, not a video or verified product photography.
- `images/hero/hero-1.webp` through `hero-5.webp`: optimized full-width images in burger, pizza/sandwich, Chinese noodles, biryani, feast sequence. Each has a `-small.webp` responsive version.
- `images/posters/`: 17 optimized menu/brand posters. Their source names, dimensions and output sizes are recorded in `asset-manifest.json`.
- `images/food/`: food artwork cropped from the supplied posters and resized for category cards. These illustrations do not establish precise ingredients or serving presentation.
- `images/brand/logo.webp`: optimized `711 Cafe Seven Eleven Coffee Emblem.png`; the original PNG is excluded from this package. `favicon.ico` is derived from this supplied emblem.
- `documents/cafe-menu.pdf`: optimized 180 DPI JPEG-based copy of the source menu PDF, with all 17 A4 pages retained. Keep the original separately for print.
- `qr/`: both supplied QR assets are retained. `digital-menu-qr.png` is a byte-for-byte copy of the supplied `Seven_Eleven_Menu_QR.png`.

## QR verification

The menu QR matrix was decoded locally using its Version 5 byte-mode data (mask 6, H error correction; data blocks 11, 11, 12, 12). Decoded content:

`https://www.sevenelevencafe.com/menu/`

This matches the permanent menu URL in the brief. No replacement QR was necessary. This verifies its encoded destination, not website deployment or availability.

## Asset preparation

Source images are converted with Pillow using WebP quality 85–90. Resizing preserves aspect ratio; card thumbnails use food-region crops. The optimized posters and PDF load through explicit viewer/download links, avoiding their download during normal initial page loading.

Reproduction scripts are in the workspace `tools/prepare_assets.py` and `tools/check_qr.py`. Their runtime is a local development dependency; the delivered website requires no Python or Node.js server in production.
