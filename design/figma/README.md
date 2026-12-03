# Willa’s Potion Café — Figma design system

**File:** https://www.figma.com/design/kqq943SOpNMqJiYktaTc6d

The Figma file mirrors the game as it is built in this repo. **The code is the source of truth**
(`src/styles/tokens.css`, `src/styles/ui.css`, `src/styles/cafe.css`, `src/styles/screens.css`,
`src/components/*.tsx`, `public/assets/art/manifest.json`). If the two disagree, the code wins.

Snapshot: the Tokens, Components and Screens pages reflect the code as of **30 Nov 2026, about 20:30**. The game was being edited
while the file was built, so anything changed after that time is not in Figma (see
[Limitations](#limitations)).

## Pages

| Page | Node id | Contents |
|---|---|---|
| Tokens | `13:2` | Local variables (Color, Spacing, Radius), text styles, and the specimen board **Tokens / Foundations** (`16:130`): colour swatches bound to the variables, plus spacing, radius, type ramp, motion and elevation. |
| Components | `13:3` | One section per component (sets with variants and properties) and the shared icons. |
| Screens | `13:4` | 11 frames, each 1920 × 1080, built from separate art layers and component instances, with an annotation card under each frame. |

## Variables (local)

| Collection | Id | Mode | Variables |
|---|---|---|---|
| Color | `VariableCollectionId:16:2` | Default | 87 colours. `palette/*` (midnight #252039, plum #63458C, teal #367C78, brass #D9B66F, lavender #A997D8, parchment #F6EBD8). `support/*` (ink, ink-soft, night, plum-deep, teal-deep, brass-deep, brass-light, parchment-deep, parchment-edge, white). `feedback/*` (success, error, hint and warn, each with a `-bg`). `operation/*` (add #2F7A63, remove #9A3A52, each with a `-bg`). `focus/ring` #FFD66B. `toy/*` (the ui.css top / bottom / lip colours: ink, gold, teal, rose, plum, parch). `label/on-paint` (an alias of `toy/ink`) and `label/on-plum` #FFFAF0: the label colours measured on the painted buttons. `surface/*`, `fraction/*`, `bubble/*`, `dialog/*`, `status/*`, `recipe/*`, `stamp/*`, `jug/*`, `potion/*`. |
| Spacing | `VariableCollectionId:16:90` | Default | `space/1 2 3 4 5 6 8 10` (4px grid: 4 … 40), `size/target-min` 48 |
| Radius | `VariableCollectionId:16:100` | Default | `radius/s` 8, `radius/m` 14, `radius/l` 20, `radius/pill` 999 |

Every variable has explicit scopes; none uses All scopes. Variables that exist in CSS carry a WEB code
syntax such as `var(--c-midnight)`, `var(--space-4)`, `var(--radius-pill)` or `var(--gold-top)`. The
`surface/`, `fraction/`, `bubble/`, `dialog/`, `status/`, `recipe/`, `stamp/`, `jug/` and `potion/`
groups are hex values written directly in ui.css and cafe.css. They have no CSS variable, so they have
no code syntax.

**Text styles (24):**

- Title/Logo fallback, Title/Results: Cinzel Decorative Black.
- Heading/Display, Heading/Dialog: Cinzel Bold.
- Story/Line, Story/Caption, Story/Willa intro bubble: Cormorant Garamond Bold / Bold Italic.
- Magic/Door sign: MedievalSharp.
- Spellbook/Dialog title: IM FELL English.
- UI/*: Nunito. Body (600), Instruction, Small, Caption caps, Button, Button large, Card numerator
  (32), Card denominator (24), Bubble, Bubble amount, Recipe, Jug mark, Jug tag, Stamp, Stats.

All six families are available in Figma. Figma lists IM Fell English as **"IM FELL English"**.

## Components (page `13:3`)

| Component | Node id | Variants | Properties / notes |
|---|---|---|---|
| Icon/* (15) | `16:659` Pause, `16:662` Play, `16:665` Sound, `16:668` Mute, `16:671` Help, `16:674` Undo, `16:677` Plus, `16:680` Minus, `16:683` Drop, `16:686` Check, `16:689` Close, `16:692` Skip, `16:695` Hint, `16:698` Bottle, `16:701` Settings | — | Drawn from the paths in `Icon.tsx` (24px, stroke 2.4). Used through instance swap. |
| **Button** | `16:919` | Variant = Primary, Secondary, Quiet × State = Default, Hover, Pressed, Disabled, Focus × Size = Default (52px), Large (64px): 30 | `Label` (text), `Show icon` (boolean), `Icon` (instance swap). Painted 3-slice fills from `ui/buttons/{gold,plum,parchment}`: the rounded ends keep their shape and the middle stretches. |
| **RoundIconButton** | `18:86` | Icon = Menu, Hint, Close × State = Default, Disabled: 6 | `ui/buttons/round-plum`. Hint is the teal gradient bulb. |
| **PlayButton** | `18:101` | State = Default, Hover, Pressed, Focus | `ui/play-button` plus a warm glow. Focus is a gold glow, as in the code. |
| ModeSwitch/Option | `18:141` | Op = Add, Remove × Selected = Off, On | `Spotlit` (boolean). Off = parchment paint; On = teal (Add) or rose (Remove) paint plus a glow. The code removed the ✓ badge, so there is none. 64px tall. |
| **ModeSwitch** | `18:199` | Mode = None, Add, Remove | The two options are exposed nested instances. |
| PortionCard/Vial | `18:353` | Denominator = 4, 8 × Filled = 1…n: 12 | The card's vial (the `<Vial>` SVG). |
| **PortionCard** | `18:427` | State = Default, Used, Spotlit, Disabled | Text properties `Fraction numerator` and `Fraction denominator`: the code stacks the numerator over the denominator, so the "Fraction" property is split into two. The nested Vial instance is exposed. 150 × 88 horizontal card; `ui/card-front` as a 9-slice fill; Used shows the plum card back drawn in CSS. |
| **RecipeStrip** | `19:129` | Tone = Normal, Right, Wrong | `Start`, `Sign`, `Portion`, `Result`, `Empty text` (text); `Show equation`, `Show empty text` (boolean). |
| **SpeechBubble** | `19:201` | Speaker = Customer, Willa × Tone = Normal, Happy, Oops × Size = Full, Compact: 12 | `Text`, `Amount` (text); `Show amount`, `Show action` (boolean). The Willa action button (Next / Open the café!) is an exposed Button instance. |
| **CoinGroup** | `19:219` | Teaching = No, Yes | Three `ui/coin` sprites plus the Collect pill. The pointer shows when Teaching = Yes. |
| **GhostHand** | `19:226` | State = Point, Tap | `ui/ghost-hand`. Tap adds the ripple. |
| CounterChip | `19:228` | — | `Coins` (text). |
| SkipChip | `19:231` | — | `Label` (text), e.g. "Skip practice". |
| ServeButton | `19:254` | State = Ready, Disabled, Retry | 76px gold paint with `ui/flask`. Retry is the plum "Try again". |
| Toggle | `19:263` | On = Off, On | `Label` (text). |
| **TopBar** | `20:199` | Tone = Info, Warn, Hint, Good, Bad | `Instruction` (text), `Show skip` (boolean). The Hint, Coins and Skip instances are exposed. |
| **Tray** | `25:249` | Placement = Counter (landscape: controls sit on the counter front), Bar (narrow screens and the Help dialog: wooden bar; cards wrap like `flex-wrap`) | `Show card 3`, `Show card 4` (boolean). The nested ModeSwitch, PortionCards, Undo and Serve are exposed. |
| **PotionJug** | `21:363` | State = Empty, Partial, Wrong, Right × Parts = 8, 4: 8 | `Level label`, `Target label`, `Gap label` (text). Built from `ui/jug-glass`, one cell per part, tick scale, and the gold dashed target line. |

The bold rows are the 12 components the brief asked for. Each component set's description gives its
sizes, states, motion (durations and easing) and source file. Fills, strokes and text colours are
bound to the Color variables wherever a token exists. Gaps use the Spacing variables where the value
sits on the grid.

## Screens (page `13:4`)

Every screen is separate layers: painted art rectangles, each named with its `public/assets/art/…`
path, plus live component instances. None is a flattened screenshot.

The **café world set** is the layer stack every café screen shares:

- **Outside:** `sky/moon`, `sky/cloud-a`, `sky/cloud-c`, `fx/bat-down`, `forest/far`, `forest/pine-a`,
  `forest/twisted-a`, `forest/pine-b`, `forest/dead-a`, `forest/lantern-post`, `forest/mushrooms`, plus
  the CSS sky gradient, stars and fog.
- **Room:** `scene/interior-wall`, `scene/door` (with the OPEN / CLOSED sign as live MedievalSharp
  text), `scene/lantern`, `fx/cobweb` ×2, `fx/spider`, `scene/shelf`, `scene/cauldron`.
- **Front:** the room scrim, the characters, `scene/counter`, `scene/candles`, then the light pools and
  vignette.

| Screen | Frame id | Component instances | Art layers (`public/assets/art/`) |
|---|---|---|---|
| Title | `23:2` | PlayButton, Button (Start over, hidden) | `characters/willa/happy.webp`, `forest/cafe-exterior.webp`, `forest/dead-a.webp`, `forest/far.webp`, `forest/ground-front.webp`, `forest/lantern-post.webp`, `forest/pine-a.webp`, `forest/pine-b.webp`, `forest/twisted-a.webp`, `fx/bat-up.webp`, `fx/cat.webp`, `fx/crow-down.webp`, `fx/owl-perch.webp`, `fx/pumpkin.webp`, `sky/cloud-a.webp`, `sky/cloud-b.webp`, `sky/moon.webp`, `ui/title-logo.webp` |
| Intro – forest top view | `29:1355` | Button (Skip) | `forest/aerial.webp` |
| Intro – porch/bell | `29:1383` | Button (Skip) | `sky/panorama.webp`, `forest/far.webp`, `forest/pine-a.webp`, `forest/twisted-a.webp`, `forest/ground-tile.webp`, `forest/cafe-exterior.webp`, `scene/door.webp`, `props/bell-bracket.webp`, `props/bell-swing.webp`, `forest/mushrooms.webp`, `characters/backs/gloop.webp`, `characters/backs/borka.webp`, `characters/backs/mossy.webp` |
| Intro – inside with Willa | `28:1575` | SpeechBubble, Button (Skip) | café world set, `characters/willa/happy.webp`, `props/scoop.webp` |
| Tutorial | `28:1224` | TopBar, SpeechBubble, PotionJug, RecipeStrip, Tray, ModeSwitch, PortionCard, Button, ServeButton, RoundIconButton, CounterChip, SkipChip, GhostHand | café world set, `characters/willa/talk.webp`, `characters/gloop/idle.webp` |
| Gameplay – input | `24:11` | TopBar, SpeechBubble, PotionJug, RecipeStrip, Tray, ModeSwitch, PortionCard, Button, ServeButton, RoundIconButton, CounterChip | café world set, `characters/willa/idle.webp`, `characters/gloop/idle.webp` |
| Gameplay – wrong serve feedback | `26:280` | TopBar, SpeechBubble, PotionJug, RecipeStrip, Tray, ServeButton (Retry), PortionCard, RoundIconButton, CounterChip | café world set, `characters/willa/oops.webp`, `characters/gloop/oops.webp` |
| Gameplay – reward coins | `26:629` | TopBar, SpeechBubble, PotionJug, RecipeStrip, CoinGroup, GhostHand, Tray, PortionCard, ServeButton, RoundIconButton, CounterChip | café world set, `characters/willa/happy.webp`, `characters/gloop/happy.webp` |
| Pause menu | `27:642` | (gameplay layers), Button, Toggle, RoundIconButton (Close) | café world set, `characters/willa/idle.webp`, `characters/gloop/idle.webp` |
| Help practice | `27:766` | (gameplay layers), PotionJug (Parts=4), RecipeStrip, Tray (Placement=Bar), Button, RoundIconButton (Close) | café world set, `characters/willa/talk.webp` |
| Completion | `28:1825` | Button | café world set, `characters/willa/happy.webp` |

Layout follows the CSS. The café world is a 16:9 box, 1920 × 1080 at 1080p, where 1 cqh is 10.8px.
It is anchored to the counter, sits below the 67px top bar, and in landscape the controls ride the
counter front. Characters are sized from `WORLD_HEIGHT_M` and their feet anchor from the manifest.

## Art

The **Art library** page (raw Figma-AI images and two catalogs of the original cast) was removed on
1 Dec 2026: it showed art the game no longer uses. Every source image the game uses is kept in
`design/art/source/` and processed by the pipeline (`design/art/README.md`); the runtime art and its
manifest are in `public/assets/art/`.

## Ending art (2 Dec 2026)

Two Figma AI images (gpt-image-2.5-flare) made for the closing cutscene, on the Tokens page:
`56:2` (the Willa door pose sheet, willa-door.png; generated 3 Dec 2026, not yet renamed or moved
next to the other ending art) — Willa's full-body door poses, 2 rows of 6 (front: idle, talk, wave, thanks, sneeze, yawn; walk-a, walk-b towards the viewer; back views:
idle, wave, two walking steps; it replaced the first 10-pose sheet `53:2`, which had no front walk)
and `54:2` "Ending art / Door tag + sneeze puff (ending-props.png)" — the blank door tag and the
sneeze puff.
Their PNGs are `design/art/source/willa-door.png` and `ending-props.png`. The ending itself is not
drawn in the Screens page (it is a 3D cutscene; see docs/IMPLEMENTATION_HANDOFF.md).

## Limitations

- **Live code changes.** The game code and art pipeline changed several times during the build. The
  file was resynced for the changes below. Anything changed after about 20:30 on 30 Nov 2026 is not in
  Figma.
  - Painted potion cards, later the horizontal 150 × 88 cards with a CSS card back.
  - The ✓ badge removed from the mode switch.
  - Bigger controls: 64px mode switch and Undo, 76px Serve.
  - Landscape "controls on the counter" layout and the room scrim.
  - New sprites: card-front, panorama, ground-tile, bell-bracket, bell-swing, back-walk frames.
- **Character move frames.** `walk-a`, `walk-b`, `drink` / `cast` and `talk-b` are listed in the
  manifest, but their files were absent at sync time.
- **WebP rendering.** Images uploaded as WebP through the Figma MCP did not render. Every runtime
  sprite was therefore converted losslessly to PNG (same pixels) before upload. Layer names still give
  the shipped `.webp` path.
- **Intro Part A is real-time 3D** (three.js with Blender models). "Intro – forest top view" and
  "Intro – porch/bell" are 2D storyboards built from the same painted layers. They are not renders of
  the 3D scene.
- **CSS effects are approximated.**
  - `brightness` / `grayscale` filters: image exposure and saturation filters, or a saturation-blend
    overlay.
  - `repeating-linear-gradient` stripes: vector stripes.
  - `border-image` 9-slice: cropped image rectangles with constraints.
  - `color-mix()`: precomputed hex values.
  - `text-shadow`: drop-shadow effects.
  - Animations: described in component descriptions and screen annotations; the frames are static.
  - Not drawn: pointer parallax, the flying-bottle pour effect (`PourFx.tsx`), the liquid swirl, mist
    and sparkle overlay, and most NightLife flyers.
- **Component property defaults** apply to every variant. The SpeechBubble `Text` default shows the
  same line in every variant, and PotionJug Parts=4 / Wrong shows the eighths labels until you
  override them on the instance.
- **Fraction styling.** The muted "/den" style (#574D6E) inside a fraction is mixed styling.
  Overriding the text on an instance applies one colour; re-apply the denominator colour if needed.
- **Approximate sizes.** The title "Start over" button uses the 52px Button (the code uses 48px). The
  tray's Undo is Button Size=Large with a 19.2px label override.
- **Overlap copied from the code.** On "Completion", the results card overlaps the top of the centred
  Willa at 1080p. The code renders it the same way.
- No Code Connect mappings (not requested).

## Crisp customers (3 Dec 2026)

On the Tokens page: the eight new transparent pose sheets `60:2` (Nibbles), `60:3` (Bolt), `60:4`
(Tutu), `60:5` (Howlie), `60:6` (Bonnie), `60:7` (Zuzu), `60:8` (Snaggle), `60:9` (Hissa) — saved as
`design/art/source/sheet3-<id>.png`. Also there: the previous keyed sheets uploaded for an upscale
test (`57:2`–`57:11`) and four test generations (`58:2`, `58:3`, `59:2`, `59:3`); none of those are
used by the game.
