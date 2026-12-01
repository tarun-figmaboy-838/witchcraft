# Art sources and outputs

- `pipeline/` — the art pipeline (committed).
- `source/` — Figma AI source paintings, `sprites/` — the GIF/WebP sprite gallery
  (`sprites/index.html`), `previews/` — pipeline check images. These are large (~200 MB) and can
  be regenerated, so they are kept on the working machine and **not committed to Git**.
- The game's runtime art (`public/assets/art/`) is committed, so the game builds and deploys
  without them.

Rebuild: `npm run assets:art` (needs `source/`), `npm run assets:sprites` (needs `npm run dev`).
