# Art sources and outputs

- `pipeline/` — the art pipeline (committed).
- `source/` — Figma AI source paintings, `sprites/` — the GIF/WebP sprite gallery
  (`sprites/index.html`), `previews/` — pipeline check images. These are large (~200 MB) and can
  be regenerated, so they are kept on the working machine and **not committed to Git**.
- The game's runtime art (`public/assets/art/`) is committed, so the game builds and deploys
  without them.

Rebuild: `npm run assets:art` (needs `source/`), `npm run assets:sprites` (needs `npm run dev`).

## Generated effect art

- `node design/art/pipeline/make-glitter.mjs` — the seamless glitter tile (`fx/glitter.webp`) used
  inside the potions, the pour stream and the bottles.
- `node design/art/pipeline/make-pour-bottle.mjs` — the pour bottle: `ui/potion-bottle-glass.webp`
  (clean toon glass drawn at 2×: ink outline, rolled lip with the open mouth, smooth highlights) and
  `ui/potion-bottle-inside.webp` (its interior mask). The game draws the live potion behind the
  glass. That potion stays level as the bottle tips, sloshes, and drains or fills.
