# Implementation handoff

Project directory: `/Users/tarundiwedi/Downloads/witchcraft` (not a git repository — no revision
id; the tested state is the files as of 2026-11-30). Setup: [README.md](../README.md). Conventions
and invariants: [CLAUDE.md](../CLAUDE.md). QA evidence: [QA_REPORT.md](QA_REPORT.md).

## Verified status

**Implemented and checked** (unit tests, browser tests and/or screenshots — see QA report):

- Pure like-fraction rules (integer units, single-use cards, Undo, rejections, two one-cup vessels,
  equation formatting, mixed numbers) and the solver used for hints/ghost hand.
- Reducer with explicit phases (title, intro, tutorial, orderDialogue, input, pouring, serving,
  feedback, success, reward, complete), phase tokens, pause overlays, idempotent rewards.
- Versioned, validated local save; resume at a safe phase; pending reward survives reload.
- All eight orders, wrong-serve feedback with target line and gap tag, second-miss hints,
  third-miss ghost hand, requested hints (incl. "try Undo" at dead ends), coins → 8/8 and 24.
- Title screen: the whole café on the left with its path; the title sign (painted board, real
  gold lettering) hangs from a painted signpost — cat on the post, owl on the arm, lantern at the
  tip; Play under the sign; Willa on the path. **Play always starts a new game from the intro**
  (no Continue / Start over). A game in progress resumes straight away after a reload.
- Words: narration, instructions, hints, wrong-serve line and ending follow the concept sheet
  ("First choose + Add or − Remove. Then tap a portion. Each portion works once.", "___ wanted 5/8.
  You made 6/8. That is too much. Try again.", "The first jug is full. The rest flows into the
  next one."…); customer lines are one short comic sentence each.
- Pacing: intro ≈ 68 s with line slots fitted to the Kokoro clip lengths; gameplay beats slowed
  (customer walk-in 2.4 s, order 2.6 s, pour 1.8 s, drink 2.2 s, celebration 2.8 s).
- **Many-coloured magic potions** (`src/game/mix.ts`): every card is its own ingredient colour
  (`cardColors` in `orders.ts`, one per card); each pour is its own coloured layer in the jug
  (every term of the sum is visible), Remove scoops from the top, and a correct serve swirls all
  the layers into one finished potion colour.
- One comic painted potion bottle (chubby, short neck, big cork), tinted per card
  (`PotionBottle.tsx`): the pour (the cork pops off, the open neck pours the card's colour), the
  cards, Serve and the customer's drink (the blended potion).
- Comic, gamified UI: chunky glossy toy buttons (Figma AI, 9-sliced), bubbly card frame, chunky
  "Lilita One" lettering, squash/wiggle/bounce/pop motion on controls.
- Tutorial runs by itself: no Next button; each line pops in word by word in time with Willa's
  voice clip (`WordReveal.tsx`, `lineSeconds()` in `audio/vo.ts`) and moves on after it. Customer
  and intro bubbles use the same voice-synced reveal; every bubble sits on its speaker's head.
- Intro (~50 s, skippable): painted multiplane 3D in R3F — top view → drone dive → the three
  monsters face the camera and say hello → they turn and walk to the café (back views) → bell gag
  (Bolt rings) → door → a first-person **house tour** (painted café interior from the front door,
  head-bob, glance at the fireplace and the window, near props sweeping past) → a turn to the
  counter, Willa's curse gag and the UI reveal. Then in-café guided practice, Help practice,
  pause/settings, ending.
- **Cast:** 8 original "lil monsters" on classic-monster archetypes (Count Nibbles, Bolt, Tutu,
  Howlie, Bonnie Bones, Zuzu, Snaggle, Hissa) + Willa. Each is ONE Figma AI pose sheet
  (`design/art/source/sheet2-<id>.png`) with all 10 poses painted together, so the design never
  changes: idle, talk, walk A/B, drink, pay (Willa: cast), happy (big magical success effect),
  oops (comic side effect), back-walk A/B (Bolt: back + doorbell ring).
- **Character rig** (`CharacterSprite.tsx`, `rig.ts`, `rigRender.ts`): shows the painted action
  pose (walk steps alternate, drink, pay) and bends it smoothly every frame (breathing, sway,
  walking bob, hops, wobble); lip-sync blends only an aligned, feathered mouth patch, driven by the
  voice loudness, while the bubble's words appear.
- Sprites for every situation: GIF + animated WebP for all 9 characters × 8 states (idle, talk,
  walk, drink, happy, oops, pay, back-walk) rendered by the same rig —
  `design/art/sprites/index.html` (missing ones are flagged in red).
- 360° house tour: a painted panorama of the café interior on a sphere; the camera stands inside
  and turns a full circle (counter, windows, fireplace, lantern, tables, door) with a walking
  head-bob. Through the open front door you see the same painted interior (no flat colour).
- Voice-over: every line (narrator, Willa, every customer, hints, instructions) built with
  **Kokoro-82M** (Apache-2.0, local) — `npm run assets:voice`; music: three composed themes
  (night / café / finale) with ducking under speech; SFX and night-life calls.
- Gameplay presentation: HUD floats (no banner); equation on a painted board above the jug;
  realistic potion (depth shading, meniscus, rising bubbles, swirl texture, light cast on the
  counter), etched graduations and one amount tag; a 1.8 s pour (bottle arcs over the rim, tips
  about its mouth, the stream lands on the rising surface with a splash); painted bubble, tags
  and coin plaque; painted fog, lamp light, moonbeams and motes (screen-blended); customers stand
  so their face clears the counter; two-cup orders get a wider layout; no pointer parallax.

**Implemented but only partly verified**

- Intro visuals were checked with headless Chromium screenshots (frame contact sheet); not watched
  on a real device. Firefox/WebKit intro rendering is exercised only via Skip in browser tests.
- Lip-sync, music and voice-over were verified in code and by ear on this Mac only; automated
  tests cannot hear audio.
- Reduced motion: CSS honours it; the intro holds/cuts shots — checked by code review only.

**Not done / limitations** — see "Remaining work".

## Run and verify

From the project directory, with Node ≥ 20.19 (tested with Node 24.22.3 installed user-locally at
`~/.local/node`; add `~/.local/node/bin` to `PATH` if `node` is not found):

```sh
npm install
npm run dev                  # development
npm run typecheck            # executed ✔
npm run lint                 # executed ✔
npm test                     # executed ✔ (92 tests)
npm run build                # executed ✔ (output: dist/)
npm run preview              # serves dist/ on :4173
npx playwright install chromium webkit firefox   # once
npm run test:e2e             # executed ✔ (see QA report for per-browser results)
npm run assets:art           # rebuild painted art from design/art/source/
npm run assets:voice         # rebuild voice-over clips (macOS `say` + `afconvert`)
npm run assets:sprites       # GIF + WebP sprites for every character × state (dev server running)
```

No environment variables or secrets are required.

## Where to edit

| What | File |
| --- | --- |
| Orders (numbers, cards, potion, colours) | `src/content/orders.ts` |
| Characters (names, reaction lines, voice blips) | `src/content/characters.ts` |
| Dialogue, instructions, hints, ending | `src/content/dialogue.ts` |
| Tutorial script | `src/content/tutorial.ts` |
| Intro beats, camera keys, lines, timings | `src/content/intro.ts` |
| Phase timings | `src/content/timings.ts` |
| Visual tokens (colour, type roles, spacing) | `src/styles/tokens.css` |
| Painted art manifest access / world heights | `src/content/art.ts`, `public/assets/art/manifest.json` |
| Rules / solver | `src/game/rules.ts` |
| Reducer / state / selectors / save | `src/game/reducer.ts`, `state.ts`, `selectors.ts`, `save.ts` |
| Practice logic | `src/game/usePractice.ts` |
| Gameplay screen | `src/scenes/CafeScene.tsx`, `src/scenes/world/CafeWorld.tsx`, `src/styles/cafe.css` |
| Controls / UI pieces | `src/components/Tray.tsx`, `GameUi.tsx`, `PotionJug.tsx`, `GhostHand.tsx` |
| Intro | `src/scenes/IntroScene.tsx`, `src/scenes/intro/IntroWorld.tsx` |
| Title / ending | `src/scenes/TitleScene.tsx`, `src/scenes/ResultsScene.tsx` |
| Audio engine, music themes, VO helpers | `src/audio/AudioEngine.ts`, `src/audio/music.ts`, `src/audio/vo.ts`, `src/audio/useGameAudio.ts` |
| Voice-over catalogue and casting | `src/content/voice.ts` (clips in `public/assets/audio/vo/`) |
| Pour effect / cards / ghost hand | `src/components/PourFx.tsx`, `src/components/Tray.tsx`, `src/components/GhostHand.tsx` |

Examples:

- **Change an order:** edit its entry in `ORDERS` (keep one denominator, everything within two
  cups); `npm test` verifies it's solvable. Update `SECOND_MISS_HINTS` and `ORDER_REQUESTS` in
  `dialogue.ts` for that customer.
- **Replace a character's art:** generate a 4-pose sheet (idle, talk, happy, oops) on a flat key
  colour, save as `design/art/source/sheet-<id>.png`, run `npm run assets:art <id>`.
- **Adjust an intro beat:** change times in `src/content/intro.ts` (e.g. `BELL_RING_AT`,
  `CAMERA_KEYS[i].t`, `PART_B_LINES[i].at`) — the engine reads only this data.

## System contracts

- **Fraction model:** order = `{ denominator, startUnits, targetUnits, cards[{id, units}] }`; card ids
  `o<order>-c<n>` (practice `p-c<n>`). Quantity = `startUnits + Σ(±units)` over `history`
  (`{cardId, op}`); max two cups (`2 × denominator`).
- **Reducer actions:** `NEW_GAME, CONTINUE, REPLAY_INTRO, INTRO_FINISHED, TUTORIAL_FINISHED,
  SELECT_MODE, APPLY_PORTION, UNDO, SERVE, RETRY, CLAIM_REWARD, REQUEST_HINT, PHASE_TIMER_DONE{token},
  OPEN_OVERLAY, CLOSE_OVERLAY, UPDATE_SETTINGS, GO_TO_TITLE, DISMISS_NOTICE`.
- **Phases:** `title → intro → tutorial → orderDialogue → input ⇄ pouring → serving →
  (feedback → input) | (success → reward → orderDialogue | complete)`. Timed phases
  (orderDialogue, pouring, serving, success) end only through `PHASE_TIMER_DONE` with the current
  `phaseToken`, scheduled by the PhaseDirector in `GameContext.tsx` (paused by overlays, resumed with
  the remaining time). The intro and tutorial finish through `INTRO_FINISHED` / `TUTORIAL_FINISHED`.
- **Presentation never decides:** animations, audio and the ghost hand read state; a reward is
  claimable only via `CLAIM_REWARD` (current order, completed, unclaimed, `reward` phase). Coins =
  3 × claimed orders.
- **Cancellation:** Skip stops all one-shot audio and speech and dispatches `INTRO_FINISHED` once;
  leaving a scene stops its timers (effects clean up); stale timers are ignored by token.
- **Save format v1** (`localStorage["potions-and-portions/save"]`): `{ version, savedAt, orderIndex,
  history, mode, missCounts[8], completed[8], claimed[8], introSeen, tutorialDone, settings }`.
  Validation replays history through the real rules and checks order sequencing; invalid → ignored.
  A newer version is never overwritten. Bump `SAVE_VERSION` and add a migration in `migrate()` when
  the format changes.

## Design and asset handoff

- **Figma file:** <https://www.figma.com/design/kqq943SOpNMqJiYktaTc6d> — pages: Art library `0:1`,
  Tokens `13:2` (87 colour variables, spacing, radius, 24 text styles), Components `13:3` (Button
  `16:919`, ModeSwitch `18:199`, PortionCard `18:427`, RoundIconButton `18:86`, PlayButton
  `18:101`, RecipeStrip `19:129`, SpeechBubble `19:201`, TopBar `20:199`, Tray `25:249`, PotionJug
  `21:363`, CoinGroup `19:219`, GhostHand `19:226`), Screens `13:4` (11 screens). Details:
  `design/figma/README.md`. Note: it mirrors the game as of 30 Nov 20:30 — the new cast, painted UI
  kit, floating HUD and house tour are not yet in those pages.
- **Runtime art:** `public/assets/art/**` (WebP) + `manifest.json`; sources `design/art/source/`;
  pipeline `design/art/pipeline/process-art.mjs`; previews `design/art/previews/`; sprite
  animations (GIF + animated WebP, every state) `design/art/sprites/`. Details:
  [ASSETS.md](ASSETS.md).
- **Characters:** frames `idle | talk | happy | oops` (one sheet each), anchored at
  `footX/baselineY`, scaled by `contentHeight` to `WORLD_HEIGHT_M`, `mouth` patch from
  `rig-prep.mjs`. Sprites: `npm run assets:sprites` (dev server running).
- **Deploy:** Vercel — see README "Deploy to Vercel" (`vercel.json`, `.vercelignore`). A clean
  `npm ci && npm run build` from only the app files was verified (10 MB `dist`).

## Evidence and deliverables

- Build: `dist/` (production). Executed checks, browsers, sizes and screenshots:
  [QA_REPORT.md](QA_REPORT.md).

## Remaining work

Required:

1. **Real-device testing** (phone/tablet, Safari on iOS): only emulated viewports were tested.
   Next action: open the preview build on an iPad and a phone; play order 1 and the intro.
2. **Figma pages refresh:** update the Components/Screens pages for the new cast, painted UI kit,
   floating HUD and house tour (the art itself is in the file's Art library).
3. **Listen-through of the Kokoro voices** on speakers: casting/speed per speaker is in
   `VOICE_CAST` (`src/content/voice.ts`); rebuild one speaker with
   `node design/audio/build-voice.mjs <id>`.

Optional ideas: recorded voice lines; per-customer arrival lines from Willa; a stats screen
(misses per order) for teachers.

### Next three steps

1. `npm run build && npm run test:e2e` after any change.
2. Real-device pass (iPad Safari, Android Chrome) and note results in QA_REPORT.md.
3. Review the Figma file pages and link component node ids into this document.
