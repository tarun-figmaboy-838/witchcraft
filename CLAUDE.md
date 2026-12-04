# CLAUDE.md — conventions for this project

Setup and commands are in [README.md](README.md); current status and next steps are in
[docs/IMPLEMENTATION_HANDOFF.md](docs/IMPLEMENTATION_HANDOFF.md).

## Gameplay invariants (do not break)

- **Integer units.** Every amount in an order is an integer count of 1/denominator parts. One
  denominator per order. Floats are used only to draw liquid levels. Never simplify fractions in
  the UI (4/8 stays 4/8).
- **Derived state.** Quantity, used cards and the equation are derived from `startUnits` +
  `history`. Never store them separately.
- **Single-use cards.** A card appears in an attempt's history at most once (add *or* remove).
  Undo removes only the last action. Starting liquid never consumes a card.
- **Reject, don't punish.** Tapping a card with no mode, removing below zero, or overfilling two
  cups is rejected without changing history or counting a miss.
- **Serve judges.** Only Serve evaluates; Serve is enabled after any action. Every legal sequence
  that reaches the target is correct — no answer whitelists.
- **One authority.** `src/game/reducer.ts` owns gameplay. UI dispatches commands; scenes, animation
  and audio read state and never decide answers or award coins.
- **Idempotent rewards.** Coins are derived (3 × claimed orders). `CLAIM_REWARD` only works for the
  current, completed, unclaimed order in the `reward` phase.
- **Timed phases carry a token.** `PHASE_TIMER_DONE` is ignored unless its token matches, so stale
  timers (skip, undo, reload) can't advance the game.
- **Practice is local.** Tutorial/Help practice uses `usePractice` local state; it is never saved
  and never touches the main state.

## Code conventions

- Strict TypeScript, explicit imports, small focused files, descriptive names
  (`applyPortion`, `undoLastPortion`, `evaluateOrder`).
- Content (orders, dialogue, timings, intro beats, tutorial script) lives in `src/content/` —
  change words and numbers there, not in engine code.
- Per-frame animation never goes through React state: R3F `useFrame`, CSS animations or refs.
- Animate `transform`/`opacity` only; static `filter` is fine for lighting.
- All on-screen art is painted (Figma AI) and listed in `public/assets/art/manifest.json`. Don't add
  flat vector art or flattened scene screenshots; add separate layers through the pipeline.
  Fog and light are painted, stored as colour + transparency (`glow-alpha.mjs`) and screen/additive
  blended — never CSS gradient blobs, never black boxes.
- Characters: one pose sheet per character, every pose painted together (idle, talk, happy, oops,
  walk-a/b, drink, pay, back-a/b; Willa also has side-* poses, and a full-body `willa-door` sheet
  for the ending). The rig bends the current painting (in 3D too: `ending/RigBillboard.tsx`);
  talking only changes the mouth patch; blinking closes the idle painting's own eyes (`blink.ts`;
  eyes fitted in `rig-prep.mjs`, refit after a repaint); pose changes swap instantly with a
  squash-pop (no cross-fade ghosting). See docs/ASSETS.md.
- Every interactive control: real `<button>`, visible focus, ≥ 48 px target, label contrast ≥ 4.5:1
  (add new pairs to `tests/unit/contrast.test.ts`).

## Before handing over

Run `npm run validate` (and `npm run test:e2e` after a build), then update the Verification
section of `docs/IMPLEMENTATION_HANDOFF.md` with what was actually executed.
