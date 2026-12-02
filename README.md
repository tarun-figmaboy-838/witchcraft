# Willa’s Potion Café

A browser game for Grade 7 practice of **adding and subtracting like fractions**. The player
measures potions at Willa Wisteria's midnight café — her automatic magic has the hiccups, so every
portion is poured by hand. Eight monster customers, one shared denominator per order, a jug split
into equal parts.

- **Stack:** Vite 8, React 19, strict TypeScript 6, Three.js + React Three Fiber (intro and the
  360° house tour), Web Audio (music and sound effects synthesised; voice-over clips made with
  Kokoro-82M), Vitest, Playwright.
- **Art:** painted 2.5D layers generated with Figma AI, processed by a local pipeline. Every scene
  element is a separate layer (no flattened screenshots). Figma file:
  <https://www.figma.com/design/kqq943SOpNMqJiYktaTc6d>.

## Setup

Requires Node.js ≥ 20.19 (developed with 24.22.3) and npm.

```sh
npm install
npm run dev            # http://localhost:5173
```

## Commands

| Command | What it does |
| --- | --- |
| `npm run dev` | Development server with hot reload |
| `npm run typecheck` | Strict TypeScript check |
| `npm run lint` | ESLint |
| `npm test` | Unit tests (rules, reducer, save, contrast, potion mixing) |
| `npm run build` | Type-check + production build into `dist/` |
| `npm run preview` | Serve the production build |
| `npm run test:e2e` | Browser tests (builds must exist; run `npx playwright install` once) |
| `npm run validate` | typecheck + lint + unit tests + build |
| `npm run assets:art` | Re-process painted art from `design/art/source/` into `public/assets/art/` (+ mouth rig) |
| `npm run assets:sprites` | GIF + WebP sprites, every character × state (needs `npm run dev`) |
| `npm run assets:voice` | Rebuild voice-over with Kokoro-82M (installs its tool in `design/audio/`) |

**Screen jump (for testing):** add `?dev=1` to the URL (e.g.
<https://witchcraft-six.vercel.app/?dev=1>) for a small **Dev** tab on the left edge that jumps to
the title, intro, tutorial, any café order (earlier orders counted as served) or the ending.
Without the parameter players never see it.

## Project map

```
src/app/         App shell, screen selection, overlays (pause, settings, help)
src/content/     orders, characters, dialogue, intro timeline, tutorial script, timings, art manifest access
src/game/        types, pure rules, reducer, selectors, save, practice hook, React context
src/scenes/      Title, Intro (+ intro/IntroWorld 3D), Tutorial, Café (gameplay), Ending (+ ending/ 3D
                 closing cutscene and end card), world/CafeWorld, world3d/ (shared 3D exterior)
src/components/  Jug, tray, HUD, bubbles, character rig, potion bottle, pour, magic FX, ghost hand, icons
src/audio/       Procedural audio engine and state→sound hook
src/styles/      Design tokens and component styles
public/assets/   Runtime painted art (WebP) + manifest
design/          Editable sources (not deployed): art sources + pipeline, sprites gallery, voice tool, Figma notes
tests/           unit/ (Vitest) and e2e/ (Playwright)
docs/            Rules, assets, implementation handoff (status + verification)
```

## Deploy to Vercel

The project is ready as is (`vercel.json`, `.vercelignore`):

1. Live at <https://witchcraft-six.vercel.app>: every push to `main` on GitHub deploys. For a new
   project, **Import Project** in Vercel, or run `npx vercel` in this folder (then `npx vercel --prod`).
2. Vercel detects Vite: install `npm ci`, build `npm run build`, output `dist` (all set in
   `vercel.json`). No environment variables are needed.

All routes fall back to `index.html`. Hashed JS/CSS and content-hashed art and voice (`?v=…`) are
cached for a year; anything without a version is always revalidated, so a redeploy never shows
stale art. `.vercelignore` keeps `design/`, tests and local outputs out of the upload.

**Play offline:** after `npm run build`, double-click `Play Potion Cafe.command` (Mac) to serve
`dist/` locally.

More: [CLAUDE.md](CLAUDE.md) (conventions and invariants) ·
[docs/IMPLEMENTATION_HANDOFF.md](docs/IMPLEMENTATION_HANDOFF.md) (status, where to edit, contracts) ·
[docs/GAME_RULES.md](docs/GAME_RULES.md) · [docs/ASSETS.md](docs/ASSETS.md)
