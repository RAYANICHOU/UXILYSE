# Asset specifications and hand-over

Generate a share card from the product's actual interface, logo, and colors. Keep the main subject centered and leave enough clear space for cropping in previews.

- `public/og.jpg`: 1200×630 JPEG; keep it below 600 KB.
- `public/x-banner.jpg`: for games, 1200×264 JPEG; keep it below 600 KB.
- `src/lib/og/site.json`: valid JSON with the product title and description. Mark a custom card with `"card": "custom"`; for games also set `"type": "x:game"`.

Write each complete file to a temporary path under `.grok/`, then use the atomic hand-over command:

```sh
node scripts/write-atomic.mjs .grok/og.jpg.tmp public/og.jpg
node scripts/write-atomic.mjs .grok/x-banner.jpg.tmp public/x-banner.jpg
node scripts/write-atomic.mjs .grok/site.json.tmp src/lib/og/site.json
```

Run `node scripts/brand-check.mjs --placeholder-ok` for a plain utility that intentionally uses the platform card. For a custom utility card, run `node scripts/brand-check.mjs`. For a game, run `node scripts/brand-check.mjs --game`.
