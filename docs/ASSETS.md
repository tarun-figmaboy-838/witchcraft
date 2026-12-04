# Assets: origins, licences, export rules

## Painted art (all on-screen art)

- **Origin:** original images generated with Figma AI (`generate_image`, models
  gpt-image-2.5-flare / gpt-image-2.5-sunburst) inside the project's Figma file
  <https://www.figma.com/design/kqq943SOpNMqJiYktaTc6d> (SwiftChat team). Prompts asked for original
  designs (no franchise characters, logos or text other than the game title).
- **Sources:** full-resolution PNGs in `design/art/source/` (editable inputs; not shipped).
- **Pipeline:** `npm run assets:art` (or `node design/art/pipeline/process-art.mjs [name…]`):
  removes the chroma key (green / magenta / black) with soft edges, despills, keeps source alpha
  where the generator already returned transparency, bleeds edge colour into transparent pixels
  (prevents WebGL halos), slices sheets into separate objects (gaps, rows-first, or connected
  components), aligns character frames on one shared canvas by the feet, writes WebP to
  `public/assets/art/` and `public/assets/art/manifest.json`. `npm run assets:art` then runs
  `rig-prep.mjs` (below).
- **Characters:** the eight customers are `sheet3-<id>.png` — ten poses painted together on a real
  transparent background (Figma AI, gpt-image-2.5-flare, 1536 × 1024; no chroma key). Earlier note: one sheet per character with 4 poses painted together, `idle | talk | happy |
  oops` — the same drawing, so the design never changes between frames. Willa has a second,
  FULL-BODY sheet for the ending outside the door (`willa-door.png` → `characters/willa-door/`):
  `idle | talk | wave | thanks | sneeze | yawn` facing the viewer, then `walk-a | walk-b` (walking
  towards the viewer — she steps out of the door with them) and `back-idle | back-wave | back-a |
  back-b` (2 rows of 6, generated with Figma AI, gpt-image-2.5-flare, file node `56:2`; it matches her
  current design: teal hat with the gold crescent band, potion-pocket apron). "talk" is painted in
  exactly the idle pose with the mouth open. Frames share one canvas; `footX`/`baselineY` give the
  anchor, `contentHeight` scales the sprite to the character's world height (`WORLD_HEIGHT_M` in
  `src/content/art.ts`). Back views for the intro walk: `characters/backs/{nibbles,bolt,howlie,bolt-ring}`.
- **Rig preparation** (`design/art/pipeline/rig-prep.mjs [id…]`): removes key-colour fringes, finds
  the mouth (where talk differs from idle), aligns it and stores `mouth` in the manifest; preview
  in `design/art/previews/rig-mouths.png`. Manual anchors go in `MOUTH` if a detection is wrong.
- **Blinking** (`src/components/blink.ts`): closes the idle painting's own eyes — per pixel
  column the skin just above the eye stretches down as the lid and the painted lash line rides
  down to the bottom of the eye (half and shut stages, built once per character). Eyes are fitted
  by hand in `rig-prep.mjs` (`EYES`: centre, half-width, reach up/down, lash thickness; `skin`,
  `tilt`, `skinCols` for tricky eyes) and written to the manifest (`eyes`, `eyesSide`); check them
  with `node design/art/pipeline/blink-preview.mjs` → `design/art/previews/rig-blinks.png`. A
  repainted character needs its eyes fitted again.
- **Runtime rig** (`src/components/CharacterSprite.tsx`, `rig.ts`, `rigRender.ts`): bends one
  painting smoothly (breathing, sway, walking bob, hops, wobble, sip with a bottle) and lip-syncs by
  blending only the mouth patch, driven by the voice-over loudness.
- **Sprites for every situation** (`npm run assets:sprites`, needs `npm run dev`): GIF + animated
  WebP for idle, talk, walk, drink, happy and oops of every character, rendered by the game's own
  rig, into `design/art/sprites/` — open `design/art/sprites/index.html` to see them all.
- **Keyed holes inside a painting** (`holeRims: true`, the café's doorway): the rim of a hole keyed
  out inside the art takes the colour of the paint just beyond it, and so do the hole's edge
  pixels (lossy WebP stores colour at half resolution and would bleed the hidden key colour back
  in); written with `exact` so the encoder keeps it. Removed the green/magenta line round the door.
- **Clean edges on outlined UI art:** jobs with `flood: true` remove only the flat background
  connected to the image border (so mint/teal parts inside the art are never keyed out), and
  `ink: '#…'` gives every soft edge pixel the outline colour (no thin white ring).
- **Licence:** generated for this project; check your Figma plan's AI terms before commercial use.

### Replacing an asset

1. Put the new source PNG in `design/art/source/` with the same file name (or add a job in
   `JOBS` in `process-art.mjs`).
2. Generate it on a flat key colour (`#00FF00`, or `#FF00FF` for green subjects), or with real
   transparency. Character sheets: four poses in one row, same size and pose, feet on one line.
3. Run `npm run assets:art <name>` and check `design/art/previews/` / the game.
4. Positions that were measured from art (e.g. the café doorway `DOORWAY` in
   `src/scenes/intro/IntroWorld.tsx`, the jug calibration `CUP_TOP/CUP_BOTTOM` in
   `src/components/PotionJug.tsx`, wall openings in `src/styles/cafe.css`) must be re-measured if
   the art changes.

### Runtime layers (key → use)

| Key | Used for |
| --- | --- |
| `scene/interior-wall` | Café wall; door/window openings are transparent |
| `scene/door` | Door leaf (café interior and intro exterior), hinged |
| `scene/counter`, `scene/shelf`, `scene/lantern`, `scene/cauldron`, `scene/candles` | Room layers |
| `sky/moon`, `sky/cloud-a…d` | Sky (title, windows, intro) |
| `forest/far`, `forest/pine-a`, `forest/pine-b`, `forest/twisted-a`, `forest/dead-a` | Trees |
| `forest/floor`, `forest/aerial`, `forest/ground-tile` | Path texture, intro top view |
| `forest/cafe-exterior`, `forest/lantern-post`, `forest/mushrooms`, `forest/bush`, `forest/stones` | Exterior |
| `props/scoop`, `props/scoop-popped`, `props/bell-bracket`, `props/bell-swing`, `props/sign` | Intro props |
| `title/banner-wide`, `title/banner-tall` | Title banner scene (landscape / phones): the witch-hat café, moon, path and props |
| `title/banner-tall-s`, `title/banner-wide-s`, `title/logo-s` | Smaller copies of the title art (`make-small-variants.mjs`) for phones, ordinary laptops and slow connections; the title picks them when sharp enough |
| `title/logo`, `title/platform` | Title logo plate (blank — the name is real SVG text on its curves) and Willa's platform |
| `characters/willa-title` | Willa on the title banner |
| `ui/jug-glass`, `ui/coin`, `ui/flask`, `ui/ghost-hand`, `ui/play-button` | UI |
| `ui/buttons/{gold,teal,rose,parchment,plum}` (424×159 pills, 80 px caps), `ui/buttons/round-{plum,teal}` | Comic toy buttons. Drawn as two cap pseudo-elements + a clipped middle band (no 9-slice seams), see "seamless painted pills" in `ui.css` |
| `ui/card-front` | Bubbly portion-card frame |
| `ui/potion-bottle-glass`, `ui/potion-bottle-cork`, `ui/potion-bottle-inside` | Clean toon potion bottle (cards, Serve, the pour): glass, matching cork and the interior mask for the live potion (`make-pour-bottle.mjs`) |
| `ui/potion-bottle`, `ui/potion-bottle-liquid` | Painted bottle + liquid mask, tinted for the characters' drinking pose |
| `ui/board`, `ui/tag`, `ui/plaque` | Painted UI kit (9-slice): equation board, amount tags, coin counter (speech bubbles are pure CSS) |
| `fx/potion-texture` | Swirl texture inside the potion (tinted by the potion colour) |
| `fx/fog-a…d`, `fx/lamp-pool`, `fx/candle`, `fx/moonbeam`, `fx/magic-glow`, `fx/motes` | Painted fog and light as colour + transparency (`glow-alpha.mjs`), screen/additive blended — no black boxes |
| `fx/glitter` | Seamless glitter tile in the potions, pour stream and magic entrances (`make-glitter.mjs`) |
| `characters/willa-door/*` | Willa full-body at the café door (ending): front poses, yawn, a front walk and back views |
| `props/door-tag` | Blank hanging wooden door tag (ending; `ending-props.png`, Figma AI node `54:2`); OPEN / CLOSED are real text drawn on it (`ending/DoorTag.tsx`) |
| `props/sneeze-puff` | Comic sneeze puff that bursts round the door (ending; same sheet) |
| `tour/pano`, `tour/interior` | Intro house tour (half-cylinder walk-through) and the café seen through the open door |

## Fonts

From `@fontsource` (SIL Open Font License 1.1): Cinzel Decorative (titles), Cinzel (headings),
Cormorant Garamond (storytelling), MedievalSharp (magical labels), IM Fell English (spellbook),
Nunito (gameplay text), Lilita One (chunky game labels and numbers) — the type roles of the visual research reference.

## Audio

- **Music and sound effects** are synthesised at runtime by `src/audio/AudioEngine.ts` and
  `src/audio/music.ts` (Web Audio). No files, no licences.
- **Voice-over** (`public/assets/audio/vo/*.m4a`, one clip per line id in `src/content/voice.ts`):
  built by `npm run assets:voice` with **Kokoro-82M** (open-weight TTS, Apache-2.0) run locally via
  `kokoro-js`; each speaker has a Kokoro voice and speed, character pitch comes from the playback
  rate. Speech bubbles/captions always carry the words too. Replace any clip with a recording of
  the same id to upgrade it.
