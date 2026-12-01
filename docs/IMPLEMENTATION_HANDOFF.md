# Implementation handoff

Live: <https://witchcraft-six.vercel.app> · Repository: `tarun-figmaboy-838/witchcraft` (GitHub;
Vercel deploys `main` on every push). Setup and commands: [README.md](../README.md). Conventions
and invariants: [CLAUDE.md](../CLAUDE.md). Rules: [GAME_RULES.md](GAME_RULES.md). Art:
[ASSETS.md](ASSETS.md). State as of 1 Dec 2026.

## What the game does

1. **Title banner** (`TitleScene.tsx`, "title banner v5" in `screens.css`): one bright painted
   scene (wide art for landscape, tall art for phones) with the two-tier logo plate — the name is
   real SVG text on the plate's curves — Willa on her cobblestone platform, and the round Play
   button. Entrance: glitter forms the logo, then Willa (masked by their own art), then Play pops
   in. Play always starts a new game; a refresh always opens the banner (only settings persist).
2. **Intro** (~68 s, skippable; `IntroScene.tsx`, `intro/IntroWorld.tsx`, `intro/TourView.tsx`,
   timeline in `content/intro.ts`): 3D painted forest, all eight monsters walk to the café, the
   door opens, a half-cylinder first-person house tour, then Willa's glitter entrance and the
   broken-scoop gag.
3. **Tutorial** (`TutorialScene.tsx`, script in `content/tutorial.ts`): runs by itself; each line
   pops in word by word with Willa's voice clip; practice makes 1/4 cup with Add, Remove and Undo.
4. **Café** (`CafeScene.tsx`, `world/CafeWorld.tsx`): eight orders. Customers walk in through the
   door (bubble and voice wait until they are drawn and at the counter) and leave showing their
   back-view walk. The pour (`PourFx.tsx`): a glass bottle with a live potion (level with gravity,
   sloshing, draining), a glittering gravity-arc stream that lands on the jug's live surface; a pour
   past one cup fills the first jug, then the second (`pourPlan`). Undo changes the level at once.
   Correct serve: the layers swirl into one potion, the monster drinks, a magic aura and sparkles.
5. **Results** after 8/8 orders (24 coins).

## Where to change things

| Change | File |
| --- | --- |
| Orders, card colours, customers | `src/content/orders.ts`, `src/content/characters.ts` |
| Words (requests, hints, narration) | `src/content/dialogue.ts`, `intro.ts`, `tutorial.ts` |
| Voice-over lines → clips | `src/content/voice.ts`, then `npm run assets:voice` |
| Phase timings | `src/content/timings.ts` (pour 3.6 s, order 2.6 s, serve 2.2 s, success 2.8 s) |
| Gameplay rules | `src/game/rules.ts`, `src/game/reducer.ts` (the only authority) |
| Art | `design/art/source/` → `npm run assets:art` → `public/assets/art/` + manifest |

Art and voice URLs carry a content hash (`?v=…`, `assetHashes()` in `vite.config.ts`), so a
redeploy never shows stale art; versioned files are cached for a year (`vercel.json`).

## Verification (what was actually run)

- `npm run validate` (typecheck, lint, 96 unit tests, build): passing on the final code.
- Browser tests (Playwright, `tests/e2e/journey.spec.ts`, run with reduced motion): 32/32 on four
  projects (Chromium, Firefox, WebKit iPad, Chromium phone) at `f59f5fc`; 8/8 on Chromium after the
  title banner and the cleanup (`ece3c98`). Covered: the full journey to 8/8 and 24 coins, wrong
  serve and Try again, Undo, refresh → title, pause/Help, keyboard only, no audio, art failing to
  load.
- Screenshots and frame-by-frame captures at 1440×900, 1280×720, 1024×768, 768×1024, 844×390 and
  390×844 for the banner, intro, tutorial, pour, two-jug pour, customer swap and voice sync.

## Known limits

- **No real phones or tablets were tested** — only emulated viewports. Frame rates were measured
  in a headless browser without a GPU (title 60 fps, intro ≈ 55 fps; the pour lower there); check
  smoothness on a real phone.
- Browser tests run with reduced motion, so they check flow and state, not animation.
- The Figma file's Tokens, Components and Screens pages are a 30 Nov snapshot
  (`design/figma/README.md`); the code is the source of truth.
