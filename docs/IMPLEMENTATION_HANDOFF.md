# Implementation handoff

Live: <https://witchcraft-six.vercel.app> · Repository: `tarun-figmaboy-838/witchcraft` (GitHub;
Vercel deploys `main` on every push). Setup and commands: [README.md](../README.md). Conventions
and invariants: [CLAUDE.md](../CLAUDE.md). Rules: [GAME_RULES.md](GAME_RULES.md). Art:
[ASSETS.md](ASSETS.md). State as of 2 Dec 2026.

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
   back-view walk. Instead of the jug, the order's portion bottles stand on the counter like a café
   display (`PortionLineup.tsx`, no labels — each has its card's colour): when a customer has come
   in (the tray opens after the order dialogue, 6.5 s, so there is time to look) until Add or Remove
   is chosen, and again while serving (drink, celebration, coins; a wrong serve brings the jug back
   with its target line). Bottles and jug swap with sparkles and a twist, never suddenly. Fractions
   in dialogue are stacked like the cards (`StackedFraction.tsx`). The pour (`PourFx.tsx`): a glass bottle with a live potion (level with gravity,
   sloshing, draining), a glittering gravity-arc stream that lands on the jug's live surface; a pour
   past one cup fills the first jug, then the second (`pourPlan`). Undo changes the level at once.
   Correct serve: the layers swirl into one potion, the monster drinks, a magic aura and sparkles.
5. **Ending** after 8/8 orders (~47 s, skippable; `EndingScene.tsx`, `ending/EndingWorld.tsx`,
   timeline and words in `content/ending.ts`, acting in `ending/acting.ts`): outside the café at
   night (the intro's 3D world). Front view: the door opens, full-body Willa steps onto the
   doorstep and thanks the player, then the customers (the camera pulls back on the cheer). Back
   view over her shoulder from the doorway: Nibbles, Bolt, Bonnie and Howlie say bye, Willa waves,
   everyone walks home (Zuzu dozes off, wakes with a snort and runs after them). Front view: Willa
   yawns, turns, walks in; the door slams. The door sign turns from OPEN to CLOSED (Willa's magic
   from inside) and the camera zooms in on it. Comic end: a muffled ACHOO inside rattles the door,
   puffs burst out of every crack, the sign swings and ends crooked (still CLOSED), "Bless me!
   Good night, everyone!"; an iris closes on the sign and the end card shows Orders 8/8 · Coins 24
   with Play again / Title screen. Every character is a rigged
   painted billboard (`ending/RigBillboard.tsx`: the café rig drawn into a texture — breathing,
   steps, hops, mouth-patch lip-sync; front or back painting follows the camera). No WebGL or no
   art: the end card at once.

## Loading and smoothness (slow connections, slow devices)

- **One screen at a time gets the connection.** The title loads its own paintings only (phones and
  slow connections get smaller copies, `title/*-s`, from `make-small-variants.mjs`) and waits for
  them with its progress bar. Play → the intro's 3D loads alone (progress %, and after 9 s a hint
  that Skip goes straight to the café); once its forest is ready it fires `intro-ready` and the
  café (room, jug, Willa, the first customers — most needed first), the tutorial's voice and the
  house-tour panorama load behind it (`App.usePrefetchScenes`, `art.preloadCafe`). Skipping starts
  the café download at once. The ending's code and art load during the last order.
- **Characters appear early:** a character shows once its standing, talking and walking poses are
  in; its other poses load behind it (`CharacterSprite`, FIRST_POSES).
- **Drawing budget** (`components/renderBudget.ts`): painted characters redraw at 30 fps (60 on
  Quality: high) and never sharper than their painting; off-screen ones are skipped. Quality
  'auto' (the default) watches the frame rate and, if two 2-second windows in a row run under
  ~30 fps, switches to a light budget for the visit: 1× characters at 20 fps, 3D at 1× without
  depth of field / bloom / vignette, the ending's crowd at 12 fps.

## Where to change things

| Change | File |
| --- | --- |
| Orders, card colours, customers | `src/content/orders.ts`, `src/content/characters.ts` |
| Words (requests, hints, narration) | `src/content/dialogue.ts`, `intro.ts`, `tutorial.ts` |
| Voice-over lines → clips | `src/content/voice.ts`, then `npm run assets:voice` |
| Phase timings | `src/content/timings.ts` (pour 3.6 s, order 2.6 s, serve 2.2 s, success 2.8 s) |
| Ending (lines, shots, beats, crowd spots, tag words) | `src/content/ending.ts` (voice slots follow the clip lengths) |
| Screen jump for testing (`?dev=1`) | `src/app/DevJump.tsx` → the `DEV_JUMP` action in `src/game/reducer.ts` |
| Gameplay rules | `src/game/rules.ts`, `src/game/reducer.ts` (the only authority) |
| Art | `design/art/source/` → `npm run assets:art` → `public/assets/art/` + manifest |

Art and voice URLs carry a content hash (`?v=…`, `assetHashes()` in `vite.config.ts`), so a
redeploy never shows stale art; versioned files are cached for a year (`vercel.json`).

## Verification (what was actually run)

- **2 Dec 2026, the closing cutscene:** `npm run validate` (typecheck, lint, 110 unit tests — 10 new
  ending checks in `tests/unit/ending.test.ts` and 4 new contrast pairs — and build) passing.
  Frames captured on the dev server (headless Chromium + SwiftShader, the cutscene clock held at
  chosen times through a temporary dev hook, since removed) at 1440×900 for every shot, and at
  390×844 and 844×390 for the thank-you, the back view and the end card: no console errors. The
  intro re-checked after the 3D world was split into `scenes/world3d/` (forest, path, walkers,
  mist render; no errors — headless rendering is too slow to reach its porch shot). The voice
  clips were not listened to in a browser (headless); they were built with Kokoro and their
  lengths checked against the timeline. Browser test: the full journey on Chromium passed
  (8 orders → ending → Skip → "Orders 8/8 · Coins 24", focus on Play again, Play again → intro);
  the other browser tests and projects were not re-run for this change. The `?dev=1` screen jump:
  3 reducer tests, and checked on the production build in Chromium (no tab without the
  parameter; order 5 → café with 12 coins; Ending → Skip → "Orders 8/8 · Coins 24"; no errors).
- **2 Dec 2026, voice ↔ text sync (whole game):** `tests/unit/voice.test.ts` — every one of the 235
  voiced lines has a clip built from exactly its on-screen words, no stale clips, the intro's lines
  fit their slots, and (by playing every legal card sequence of all 8 orders with the real rules)
  every hint and wrong-serve sentence the bar can show has its clip. Fixed: the intro's first line
  was cut off; the tutorial showed "doesn’t" while the voice said "does not"; the hint button said
  "Follow the ghost hand!" (no ghost hand) instead of its hint; a wrong serve now voices all three
  bar sentences; "The first jug is full…" was spoken with no text; request bubbles now reveal their
  words after (or before) the spoken amount; "…left you coins" is said when its words show.
  Checked in Chromium on the production build: the first request's words wait 1.46 s for "five
  eighths of a cup"; the hint plays `tip-add-4-8` with "Try + Add 4/8."; a 6/8 serve plays the
  mishap, "Count Nibbles wanted 5/8.", "You made 6/8.", "That is too much. Try again." The ending's
  tag now turns once (OPEN → CLOSED) and the sneeze only shakes it; filmed end to end.
  Pause: the word-by-word text and the bubble's next sentence now wait while a menu is open (they
  ran on behind the menu, ahead of the paused voice), and a customer's request no longer shrinks
  away during a pause — checked in Chromium (paused 4 s mid-request: nothing moved; resumed: the
  line carried on). Browser tests on Chromium: 8/8 (full journey, wrong serve and hints, own-jug
  reset, refresh → title, pause/Help, keyboard only, no audio, art failing). Firefox, WebKit iPad
  and Chromium phone were not re-run for these changes.
- **2 Dec 2026, speech-bubble pointer:** the pointer (a turned square) poked into the bubble and
  painted a flat diamond over its bottom edge; it is now clipped to the triangle below the bubble,
  and the bubble's outline and bottom band open into it (seamless at 4× zoom). Positions: on narrow
  screens the bubble was centred using its maximum width instead of its real one (Willa's tutorial
  bubble pointed at empty space on a landscape phone); on portrait phones it hung ~140 px above the
  speaker; the pointer aimed at the feet, not the mouth (≈ 30 px off on Bolt); the bubble re-fitted
  only when the scene resized, so for ~0.5 s after each new sentence it sat in the wrong place (off
  screen on a landscape phone); the intro's zoom was ignored. Now it aims at the speaker's mouth
  (from the rig), sits just above their head without covering the jug, and re-fits in the same frame
  when the bubble or the speaker changes size; the pointer ends just above the head (the box is
  lifted by the pointer's length) and slides along the bubble's edge when the bubble is kept on
  screen. Measured (pointer tip vs the speaker's mouth / head top): all 8 customers at 1440×900
  (within 5 px, 5–6 px above the head), 390×844 (within 1 px, 8 px above) and 844×390 (within 3 px;
  Bolt's hair and Howlie's ears touch the pointer); the tutorial and the intro (zoomed, normal
  motion) at 1280×720, 844×390 and 1440×900 (pointer on Willa, at her hat); plus 1024×768 and
  768×1024 for the request, compact, mishap and success bubbles. Every bubble on screen. On a
  landscape phone the tutorial bubble overlaps the tip of Willa's hat (no room under the top bar).
- **2 Dec 2026, slow connection + slow device:** the production build served with brotli locally,
  Chromium as a phone (390×844 @2×) on 3G (750 kbps, 300 ms) with the CPU slowed 4×, empty cache,
  before → after: title complete 32.8 s (Play was enabled at 14.5 s without its picture) → 12.4 s
  with it (phone title art 843 → 332 KB); intro ready after Play 55.5 → 28.8 s; whole journey
  8.4 → 7.5 MB; worst intro main-thread stall 2.0 → 0.15 s; café frame rate 7–8 → 15 fps (headless
  renders in software, so absolute numbers are pessimistic; hiding the character canvases alone
  took it 8 → 52 fps, which is what the drawing budget targets); ending 4 → 30–60 fps (auto
  switched to the light budget). Skipping the intro the moment it is ready: first café customer
  16.4 s after Skip (was 7.3 s, because the café used to download during the old 55 s intro load);
  Play → first customer 69.9 → 55.5 s. Not measured: a real phone's GPU. After these changes:
  `npm run validate` (118 unit tests) and the Chromium browser tests (8/8) pass.
- **2 Dec 2026, words in flow with the voice; no grey jug:** the bubble used to show a line one
  sentence at a time with the words spread evenly and each sentence held ≥ 1.3 s + 0.25 s, so the
  text fell behind the voice (tutorial line 1: "Quick…" at 1.55 s, spoken at 0.92 s). Every clip's
  speech and pauses are now measured (`design/audio/voice-timing.mjs` → `speech` in the voice
  manifest) and words appear when they are said (`audio/wordTiming.ts`; a new sentence snaps to
  where the voice resumes): measured in Chromium, "Achoo!" 0.24 s / spoken 0.30 s, "Quick" 0.87 s /
  0.92 s. Unit tests check every one of the 235 lines. The jug drew its new (lower) layers at once
  while the level was still sliding down, so the leaving parts showed as a grey see-through band
  (≈ 2 s when scooping out, ≈ 0.5 s on Undo, Try again and in the Help practice); it now keeps the
  old layers until the level has moved — measured 126 px of grey band on the old build, 0 px on
  the new one in all seven cases (tutorial remove / undo / remove again, café undo, try again,
  remove, Help practice). The tutorial's scoop-out stream was the card's colour (pink over teal);
  scooping out now shows the colour of the potion taken (the top layer), as in the café.
- **3 Dec 2026, ending polish, two-jug pour, fractions, portion bottles:** `npm run validate`
  (typecheck, lint, 123 unit tests, build) and the Chromium browser tests (8/8) pass; Firefox,
  WebKit iPad and Chromium phone were not re-run. Ending, filmed frame by frame on the dev server
  (clock held at chosen times through a temporary hook, since removed): Willa now walks out of the
  door on two painted front steps (her door sheet was repainted with Figma AI as 12 poses — the
  old one had no front walk, so she slid out standing) and her footsteps land on her steps; Zuzu's
  wake-up used his "happy" painting, a sideways zoomies dash with stars, which popped in like a
  glitch — he now startles awake in his standing painting (also for the cheers) and turns on the
  next beat of the group's turning (25.3 s, 0.16 s after the last one; it was 27.4 s, 2.1 s
  after) and catches up by the cut; the sneeze hit 0.6 s after the voice's "achoo" — it now lands
  on the "CHOO" (38.75 s, measured from the clip's loudness), with a slow push-in and the sign
  trembling on "Ah… ahh…", the camera blown back with a fast-start ease, a damped shake that
  starts from rest (the old one jumped on its first frame), a smooth door rattle with matching
  wooden knocks, and puffs blasting out of the gaps round the door, slowing, swelling and thinning.
  Unit tests: the sneeze lands within 0.4 s after "achoo"; the dozer turns within one stagger
  beat of the group and never shows his dash painting. Two jugs: a pour past one cup showed the
  second jug already holding its share before the stream reached it (CSS can't animate a level on
  a just-added element) — measured in Chromium, the second jug now stays at 0 px until the stream
  moves to it at ≈ 2.7 s, then fills (5 → 47 px). Dialogue fractions are drawn stacked like the
  cards (amount chip, word-by-word lines, Help practice line). The portion bottles (no labels, big,
  standing on the counter — their box is now exactly the painting; the shared bottle box has empty
  space under the glass and they looked like floating: measured, the front bottles' glass ends on
  the jug's base line, 547 px at 1280×720 and 476 px at 390×844): shown from the customer's arrival
  — the tray opens at 6.5 s (orderDialogue, was 2.6 s, which ended before a new customer had even
  walked in) — until Add or Remove, and again from Serve through the coins; a wrong serve shows the
  jug (target line and gap). Filmed: bottles grow in one by one, vanish in sparkles as the jug grows
  in with a twist, and come back the same way on Serve; the customer stops walking once they are at
  the counter (the longer phase used to keep their walk going). Checked at 1280×720 and 390×844 (it
  slides and shrinks to stay on screen). The tutorial and the Help practice start the same way: the bottles until the player
  taps a button (the jug never comes in on its own); the tutorial's "Make 1/4 cup. First choose +
  Add." now comes before "This jug is 1 cup in 4 equal parts…" (said once the jug is there; the two
  voice clips swapped with their lines, voice tests pass). Intro: the lantern halos were centred on
  the post, not its lantern, and drawn in the post's own plane, so the post's silhouette cut a dark
  shape out of the glow; each halo now sits on its lantern glass (measured in the painting: 80 %
  across, 33 % down) and a little in front of the post — filmed at 13.5, 17.25 and 21 s: round,
  soft, no cut-out. Layout review of the bottles on the counter (1440×900, 1024×768, 844×390, 390×844,
  360×740; arrival and serving): with four bottles the row crowded the customer's shoulder (and
  covered Nibbles' cape when he celebrates) and the bottles overlapped into one blob; the row now
  sits a little towards Willa's side, a bit smaller, with small gaps. On portrait phones the big
  bottles covered the customer's face — they are smaller there and line up from the jug's right
  edge. While serving, the equation comes down to sit just above the bottles. Validate (122 tests)
  and the Chromium browser tests (8/8) pass. On portrait phones the second jug used to stick out of the screen
  (right edge 416 px on a 390 px screen); the two-jug layout is now smaller and further left
  (356 px).
- **3 Dec 2026, revised levels 7 and 8; auto jug; bubble pointer; fog and clouds:** (The revised
  storyboard is the source of truth for these targets: they were briefly matched back to an older
  feedback sheet's 5/6 and 4/7, then re-applied on request.) Snaggle's target
  is now 4/6 (start 1/6, cards 1/6, 3/6, 5/6 — e.g. 1/6 + 3/6) and Hissa's 3/7 (start 1/7, cards 2/7,
  4/7, 5/7 — 1/7 + 2/7, or 1/7 + 4/7 − 2/7). Bolt already matched the revised spec (7/10 − 4/10 =
  3/10); the reviewer's "1/10 + 3/10 + 4/10" makes 8/10 and there is no 3/10 card — not accepted.
  Request amounts, second-miss hints, "wanted", Undo tips and the reachable "You made …" lines were
  rebuilt with Kokoro (12 clips; 2 stale ones removed) and their speech measured; unit tests cover
  the new tables, solver lengths, both Hissa paths and the dead-end Undo; the browser journey plays
  all eight orders with the new answers (8/8, 24 coins). Played in Chromium: Bolt wrong serve →
  "Bolt wanted 3/10. You made 1/10. That is too little. Try again." The jug now comes in by itself
  3.5 s after the bottles appear (café, from the customer's arrival — measured bottles 3.7 → 7.2 s;
  Help practice 3.5 s; tutorial with "This jug is 1 cup…", its lines back in their first order);
  Add / Remove brings it sooner. Speech-bubble pointer: two exact triangles (ink, and a fill inset by
  one line width) instead of a turned square plus a patch, which showed a box and a step at 3× zoom;
  the darker bottom lip was removed (it stopped short on both sides of the pointer like a tab); the
  pointer stays clear of the rounded corners and the bubble shifts so its tip still hits the
  speaker. Intro: the pale column in the opening dive was a sky cloud seen from above (proved by
  hiding the clouds); clouds now fade out when the camera is above them and their cut-off painting
  edges are feathered; ground-mist sheets stand upright like the trees (a sheet tilted to a camera
  looking down sliced through the treetops) and fade when the camera looks steeply down.
- **3 Dec 2026, focus words in dialogue:** speech bubbles (and the Help practice line) mark the
  words to focus on — amounts (purple), + Add (green) and − Remove (red) like their buttons, Undo /
  Serve (blue), key ideas such as "too much", "just right", "top number", "equal parts", "1 cup"
  (amber) and potion names (plum) — bold, no fill behind them; a phrase is one highlight that pops in
  with its first spoken word (`components/emphasis.ts`, word lists in `EMPHASIS`,
  `content/dialogue.ts`). Every colour ≥ 4.5:1 on the plain, happy and oops bubbles
  (contrast test); a unit test checks which words are marked. Screenshotted: Bolt's and Nibbles'
  requests, the tutorial, the Help practice line.
- **3 Dec 2026, crisp customers (new transparent art):** the eight monsters looked soft and damaged
  at the counter: each pose had only ~300 × 400 px in its sheet (Figma AI caps at 1536 px wide —
  tested flare / sunburst 1536 × 864, gemini 1376 × 768), the chroma key left a magenta / green
  fringe and the pipeline sharpened the alpha (jagged outlines), and on 2× screens the canvas was
  capped at the painting's size and stretched again. Now: every monster repainted with Figma AI as
  one sheet of all ten poses with a real transparent background (`sheet3-<id>.png`, 1536 × 1024,
  ~470 px per pose; no keying at all), upscaled with colour and alpha apart (colour bled under the
  transparent pixels first; alpha never sharpened), WebP quality 92; character canvases drawn at
  the screen's pixel ratio. Mouths found automatically except Bonnie and Hissa (manual anchors in
  `rig-prep.mjs`; Bonnie's patch enlarged so her open mouth isn't clipped). Checked at 1440 × 900 @2×:
  all eight at the counter, Bonnie and Hissa talking (8 frames each). Characters' art 3.8 → 6.0 MB.
  Then: Bonnie repainted as a clearly young girl (the first transparent sheet gave her a puffy flower
  cap that read as an old lady): a big round bare skull with a small daisy crown, baby face, rosy
  cheeks; her mouth is found automatically now (only Hissa keeps a manual anchor). A review of all
  80 frames found loose effects cut by the straight column slicing — a petal in Bonnie's pay pose, a
  star in Howlie's oops, half a puff in Nibbles' oops: `wholePieces` now gives every separate piece
  of a transparent sheet whole to one pose, and floating effects to the nearest happy / oops pose
  (held things — coins, bottles — touch the body and stay). All 80 frames re-checked: clean.
- **3 Dec 2026, equation board and walk-in:** the equation board's fractions are stacked like the
  cards and the dialogue (top number dark, bar, bottom number grey; the answer green; screen readers
  still read "3/4"). Focus words in dialogue lost their shaded fill (colour and bold only). The
  customer kept walking in place at the counter for about a second after the walk-in (measured:
  walk-in ends at 2.67 s, arms swung until 3.6 s — the motion waited for the arrival timer, which
  also waits for the art); the walk now stops when the walk-in animation ends (filmed: standing
  still from 2.8 s).
- **4 Dec 2026, blinking eyes and a crisper intro:** every character blinks every few seconds
  (sometimes twice) in the café and in the 3D intro and ending — Willa (front, side and door
  paintings), Nibbles, Bolt, Tutu, Howlie, Bonnie and Snaggle. The blink is made from the
  painting itself (`src/components/blink.ts`): per pixel column the skin above the eye stretches
  down as the lid and the painted lash line rides down to the bottom of the eye; two stages (half,
  shut) are built once per character and drawn over the idle painting like the mouth patch. Eyes
  are fitted by hand in `rig-prep.mjs` (`EYES`) and checked with `blink-preview.mjs`
  (`design/art/previews/rig-blinks.png`). Hissa (sunglasses) and Zuzu (his big eye has hair, not
  skin, above it) do not blink. Intro vs ending: both use the same world, but the intro's high
  opening shots looked down on upright tree paintings (smeared slivers) with jagged cut-out edges.
  Now the 3D post-processing is multisampled (4×) and every cut-out painting uses alpha to
  coverage (smooth edges, both scenes), billboard textures use full anisotropic filtering, and
  billboards lean back towards a high camera (from 8 m up; ground shots unchanged). Executed:
  `npm run validate` (136 unit tests incl. 3 new blink tests) passing; `npx playwright test
  --project=chromium` 8/8 passing (under `caffeinate`); blinks and the intro checked in
  screenshots (no new console errors).
- **4 Dec 2026, level review fixes and crisp Willa:** a review of all eight levels found no maths
  errors (every level solvable, all legal routes accepted, hints match) but some story gaps, fixed:
  on Try again a customer's own jug (levels 2, 7, 8) is visibly magicked back to its start with
  sparkles (they had drunk it); while serving, the bottles poured into the jug stand empty; Bolt
  (Un-Buzz) now says "Ahh… no more buzzing! Just right!" and Hissa (Calm-Hiss) "Sss… my snakes are
  calm and happy!" (new Kokoro clips; captions to match). The Remove pour already showed an empty
  bottle filling. Not changed (storyboard numbers): levels 7 and 8 are one-step levels after the
  two-jug level 6. Willa repainted like the customers — café sheet (8 waist-up poses) and door sheet
  (12 full-body poses) on real transparent backgrounds (`willa-poses3.png`, `willa-door3.png`);
  transparent sheets are now sliced by figure (straight cuts failed on her tightly packed waist-up
  rows); wand sparkle moved onto the new wand tips (checked on screen). Executed: `npm run
  validate` (typecheck, lint, 133 unit tests, build) passing; `npx playwright test
  --project=chromium` 8/8 passing (run under `caffeinate` — earlier failures were the Mac
  sleeping mid-run).
- Before that: `npm run validate` (typecheck, lint, 96 unit tests, build): passing.
- Browser tests (Playwright, `tests/e2e/journey.spec.ts`, run with reduced motion): 32/32 on four
  projects (Chromium, Firefox, WebKit iPad, Chromium phone) at `f59f5fc`; 8/8 on Chromium after the
  title banner and the cleanup (`ece3c98`). Covered: the full journey to 8/8 and 24 coins, wrong
  serve and Try again, Undo, refresh → title, pause/Help, keyboard only, no audio, art failing to
  load.
- Screenshots and frame-by-frame captures at 1440×900, 1280×720, 1024×768, 768×1024, 844×390 and
  390×844 for the banner, intro, tutorial, pour, two-jug pour, customer swap and voice sync.

## Known limits

- **Ending:** the eight customers and Willa are canvas-rigged billboards whose textures refresh
  every frame (the crowd at 30 fps, 12 fps on Quality: low): smooth on a desktop GPU, but check a
  real phone. Kokoro reads "Bzzt", "Awooo" and "achoo" in a synthetic way; replace those clips with
  recordings of the same ids to improve them.

- **No real phones or tablets were tested** — only emulated viewports. Frame rates were measured
  in a headless browser without a GPU (title 60 fps, intro ≈ 55 fps; the pour lower there); check
  smoothness on a real phone.
- Browser tests run with reduced motion, so they check flow and state, not animation.
- The Figma file's Tokens, Components and Screens pages are a 30 Nov snapshot
  (`design/figma/README.md`); the code is the source of truth.
