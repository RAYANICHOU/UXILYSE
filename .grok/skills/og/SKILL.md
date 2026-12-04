---
name: og
description: "Create or update Open Graph share cards, X game banners, and the app's share metadata. Use when a brand-asset check reports a missing card or banner."
---

# Open Graph and brand assets

Use the app's own visual identity. Do not invent a logo, product promise, or brand details that are not present in the project.

## Brand-asset pass:

- Create a 1200×630 share card at `public/og.jpg`, preferably a JPEG under 600 KB.
- For a game, also create a 1200×264 JPEG at `public/x-banner.jpg` and set `"type": "x:game"` in `src/lib/og/site.json`. A custom card must be declared with `"card": "custom"`.
- Use the matching recipes and hand-over commands in [asset specifications](./references/asset-specifications.md).
- Stage generated files under `.grok/`, never under `public/`. Hand them over with `scripts/write-atomic.mjs` so builds cannot read a partially written file.
- The in-progress marker is `/workspace/.grok/og-pending`. It suppresses brand warnings while work is active and expires after 10 minutes.
- Never `wait_tasks` and never `get_task_output` for this pass; continue the app work and finish without polling for background work.
- Run `node scripts/brand-check.mjs` before handing over a custom utility card, or `node scripts/brand-check.mjs --game` for a game. Use `node scripts/brand-check.mjs --placeholder-ok` only when a plain utility intentionally keeps the platform placeholder.

## Completion

Confirm the final asset dimensions, file size, and `site.json` metadata. Report any unavailable image-generation capability rather than claiming that an asset was produced.
