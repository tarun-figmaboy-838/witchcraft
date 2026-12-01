# QA report

Date: 2026-11-30. Project directory: `/Users/tarundiwedi/Downloads/witchcraft` (not a git repo).
Test hardware: Apple M5, 16 GB RAM, macOS 26.7; Node 24.22.3; Playwright 1.65.1 browsers
(Chromium, Firefox, WebKit). **No real phones or tablets were tested** — mobile/tablet results
below are emulated viewports.

## Executed checks

| Check | Command | Result |
| --- | --- | --- |
| Type check (strict) | `npm run typecheck` | ✔ no errors |
| Lint | `npm run lint` | ✔ no problems |
| Unit tests | `npm test` | ✔ 96 passed (rules · reducer · save · contrast · potion mixing) |
| Production build | `npm run build` | ✔ |
| Browser tests, 4 projects | `npx playwright test --workers=4` | ✔ 32/32 passed (8 tests × Chromium desktop, Firefox desktop, WebKit iPad-landscape emulation, Chromium Pixel-7 emulation), 4.6 min — Dec 1, final build |
| Clean deploy build (Vercel simulation) | `npm ci && npm run build` on app files only | ✔ 10 MB `dist/` |

Browser tests cover: the full journey to **8/8 orders and exactly 24 coins**; wrong serve with
target line + gap tag, reset, second-miss hint, third-miss ghost hand, no coin loss; own-jug reset
to the starting fill; a pending reward surviving reload and claimable once; pause + Help practice
preserving the exact state; keyboard-only play; no Web Audio; painted art failing to load.

Unit tests cover: every order's data and solvability; every example and unlisted valid solution
(exhaustive search over all legal sequences); single-use cards; Undo; rejected removal below zero;
two one-cup vessels and capacity; equation/mixed-number formatting with the shared denominator;
the solver (shortest path, dead ends → Undo); reducer phases, stale timer tokens, rapid repeated
taps, idempotent rewards; save round trip, validation, newer-version protection, unavailable
storage; WCAG contrast for 17 text/background pairs including measured painted-button faces.

## Performance (measured)

Headless Chromium with Metal-backed WebGL (`ANGLE Metal Renderer: Apple M5`), 1440×900, DPR 1:

| Screen | Frame rate | p95 frame |
| --- | --- | --- |
| Title (painted layers, night life) | 60 fps | 16.8 ms |
| Intro Part A (3D multiplane forest, DOF + bloom) | 60 fps | 16.8 ms |
| Gameplay (layered café, characters, jug) | 60 fps | 16.8 ms |

Not measured: low-end phones/tablets (no device available). A `quality: 'low'` setting disables
post-processing and caps DPR at 1 for weaker devices.

## Sizes

| Item | Size |
| --- | --- |
| Main JS (index) | ≈ 284 KB (≈ 90 KB gzip) |
| Intro chunk (Three.js + R3F + postprocessing), lazy | ≈ 1.08 MB (≈ 294 KB gzip) |
| CSS | ≈ 71 KB (≈ 16 KB gzip) |
| Painted runtime art (`public/assets/art`) | 6.2 MB (WebP) |
| Voice-over (`public/assets/audio/vo`, Kokoro-82M, one clip per line) | ≈ 2.4 MB (AAC) |
| Whole `dist/` | 12 MB |
| Title screen initial transfer (sum of content-length) | ≈ 1.5 MB |
| Transferred by first gameplay (incl. intro) | ≈ 6.1 MB |

Within the targets (initial < 8 MB, runtime assets < 30 MB). Editable sources (`design/`) are not
shipped.

## Contrast

Automated in `tests/unit/contrast.test.ts` (WCAG AA ≥ 4.5:1). Painted-button label colours were
measured against the darkest/lightest pixel of each button's label area:
gold 7.4:1 (ink), teal 4.9:1 (ink), rose 4.5:1 (ink), parchment 10.6:1 (ink), plum 5.5:1 (cream).

## Visual review (screenshots)

Reviewed at 1440×900 and 390×844 (and the intro frame sequence at 1280×720): title, intro
(top view → drone → tracking → café → bell → door → inside), tutorial in the café, gameplay
input, wrong-serve feedback, reward, ending. Issues found and fixed during review include: jug
liquid not reaching the glass floor, title text legibility, painted ground fringe, cat placement,
cabinet blocking the door, busy background, card clutter.

## Visual review — Dec 1 pass (screenshots, 1440×900 and 390×844)

- **Characters:** one painting per pose. The rig bends one painting, so bodies never jump between
  drawings. The mouth-patch preview (`design/art/previews/rig-mouths.png`) was checked for all
  9 characters.
- **Placement:** customers stand with their faces above the counter. Willa faces the counter.
  Two-cup orders get a wider layout.
- **Phone framing:** the speech bubble sits above the customer, and the jug tags stay inside the
  view.
- **Jug and pour:**
  - Realistic potion: shading, meniscus, bubbles, painted swirl texture.
  - Etched graduations and one amount tag.
  - The pour was checked frame by frame: the bottle tips about its mouth at the rim, the stream
    lands on the rising surface, and the level and tag wait for the stream.
- **Colours:** the potion bottle is painted and tinted per order. The pour, cards, Serve and the
  customer's drink all show the same potion as the jug.
- **Title:** the café is whole; the title sign hangs from a signpost; the cat and owl sit on the
  post; Play sits under the sign.
- **Intro:** monsters face the camera, then turn and walk (back views); the house tour was checked
  frame by frame.
- **Painted UI and light:**
  - The bubble, board, tags and coin plaque are painted.
  - Fog, lamp light, moonbeams and motes are painted and screen-blended.
  - No pointer parallax.

## Known gaps

- No real-device testing (iOS Safari, Android Chrome, touch latency).
- Voice-over is synthetic (Kokoro-82M, Apache-2.0). Casting per speaker is in `VOICE_CAST`;
  it has been checked for timing (clip lengths fit their slots) but not listened to on speakers by
  a reviewer.
- Firefox on Linux may not decode AAC voice clips (the game stays fully playable; text is shown).
- The intro was reviewed via screenshots, not watched end-to-end on a device.
