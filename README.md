# Tide Light Keeper

A complete, original browser game made during **OpenGame Game Jam #1** (December 2026),
for the **Simulation & management** track. No assets or code from any earlier project are used;
every model is procedural low-poly Three.js geometry built in code, and every sound is
synthesized with WebAudio at runtime.

> Gather by day. Build by dusk. When the fog comes in from the sea, your lighthouse
> light is the only safe ground on the island. **Survive endless nights — how long
> can you hold the light?**

## Play online

**▶ [Play Tide Light Keeper in your browser](https://jimmy77733.github.io/Tide-Light-Keeper/)**
(desktop browser, mouse + keyboard)

![Chinese UI, day phase](docs/screenshots/i18n-zh.png)
![Night defence with spawn portal](docs/screenshots/pixelfx-night.png)
![Monster drop labels](docs/screenshots/crash-fix-drop.png)

## Play locally

```bash
cd Tide-Light-Keeper
python3 -m http.server 8765
# then open http://127.0.0.1:8765/index.html
```

Any static file server works. There is no backend, no sign-in, no payments,
and the game loads only its own local files (Three.js + pixelfx sheets) — Three.js is vendored locally
(`vendor/three.module.min.js`, Three.js r170, MIT-licensed; the license header is
preserved in the file).

## How to play

- **☀️ Day (70 s):** walk to driftwood, rocks and oil barrels and press **E** to gather
  Wood / Stone / Oil. Nodes refill each dawn, a salvage bonus arrives with it, and both
  grow as nights advance (gather yield +1 every two nights).
- **Resources are always on screen:** big Wood / Stone / Oil counters top-left, with
  floating **+N** (green) / **−N** (red) feedback and a pulse on every change, plus a
  `🔥 Flare Lv.x · DMG y · Range z | 🔦 Light Lv.w` readout. Build cards show **have/need** per
  resource (e.g. `🪵 12/8`), glow green when affordable, and mark shortfalls in red
  (`🛢️ 1/5 (−4)`). Walking up to a node shows `E — Gather 🪵 Wood +7 · you have 12`.
- **🏗️ Build:** pick from the build bar (**1–5** or click). Barricade/Turret show a
  **ghost preview following your cursor** — it snaps to the nearest pad, green when
  placeable, red when occupied/unaffordable; click the pad to place (the ghost stays
  armed while you can still afford another), **right-click / re-click the card / Esc
  cancels**. Standing by a pad and pressing **E** also builds. Clicking an occupied
  pad while in build mode upgrades it; clicking one with no build mode selected
  opens its panel (below).
  Cards show current → next level (`Lv.3 → Lv.4`) and the next level's numbers.
  **Every upgrade is endless — there is no level cap.** Costs grow geometrically
  (lighthouse ×1.45/level, keeper ×1.42/level, pad upgrades ×1.55/level after the
  first ×1.3 step) and effects always keep increasing:
  - **1 Barricade** (🪵8) — blocks fog-creatures; each upgrade adds more HP than the
    last (+110, +145, +180, …) and fully repairs it.
  - **2 Oil Lamp Turret** (🪵6 🪨4 🛢️3) — auto-shoots creatures in range; upgrades
    add damage (+9, +12, +15, …), range (diminishing, cap 22), HP/full repair, and
    fire rate (interval floor 0.34 s).
  - **3 Lighthouse Light** (🪨10 🛢️6) — wider light radius (diminishing steps,
    cap 23 ≈ island size), burn DPS grows ~18% per level forever, lighthouse max HP
    +25 and a repair (+65, +75, +85, …) on **every** upgrade, so endless runs stay
    sustainable.
  - **5 Expand Plot / 增加物件格** (🪵14 🪨10 🛢️4, cost ×1.65 per extra pad) — adds
    a new build pad on open ground (ghost preview, green = valid: on the grass,
    clear of the lighthouse, other pads and gather nodes), **max +5 pads (8 → 13)**.
    This is the one card with a MAX state; new pads work exactly like the originals.
  - **♻️ Recycle (70% refund):** click a built barricade/turret to select it — the
    panel shows its level, Upgrade cost, and **Recycle** with the exact refund:
    **70% of all materials ever invested** (build + every upgrade), floored per
    resource. Recycling frees the pad and credits the refund with floating labels.
    Keys: `U` upgrade selected, `X` recycle selected. Damaged buildings show a
    floating **durability HP bar** (green → yellow → red); the lighthouse shows
    one too when damaged, plus low-durability warnings at 50% / 25%. Lighthouse/Keeper upgrades
    and extra pads themselves are not recyclable.
  - **4 Keeper Training** (🪨6 🛢️5) — flare DMG grows ~16% per level, **range**
    grows (diminishing, cap 24), fire interval shrinks (floor 0.13 s), keeper max HP
    +10, heal 40, slightly faster feet, **and the shot visibly upgrades**: bigger
    muzzle flash, brighter trail, larger impact, colour shifts gold → orange →
    white-gold → cyan → violet → white-cyan, and splash damage from Lv.3 (radius
    2.3 → cap 5, splash fraction 35% → cap 60%).
- **🌙 Night:** fog-creatures arrive through **purple spawn portals** — a swirling
  portal and warning ring telegraph each spawn for ~1 s before the creature
  materialises (the Fogmother gets a huge portal, shockwave rings and a warning
  toast). They march on the lighthouse.
  Inside the **ground light ring** they move at ~half speed and **burn**
  (start 5/s at radius 10.5, both grow with Lighthouse Light upgrades; ember
  sparks show the burn). The rotating beam is visual — the ground ring is
  the damage area. Shieldbearer armor takes full light burn.
- **🎯 Auto-fire (default ON, `F` or the HUD button):** the keeper automatically
  shoots the nearest creature inside flare range — the faint blue ring around the
  keeper shows that range, and it grows with Keeper Training. No clicking needed.
  Manual **Click** / **Space** still overrides toward the mouse while auto-fire is
  on; turn it off for fully manual aim. The choice is remembered.
- **⏩ Game speed (`V` or the top right-side button):** cycles **1x → 2x → 3x**;
  the whole simulation (movement, shooting, spawns, day timer, AUTO countdown)
  speeds up via substepping, so nothing tunnels. Leaderboard play time still
  records **real** elapsed time. The choice is remembered.
- **🔁 AUTO next night (default OFF, `G` or the HUD button):** when on, each dawn
  starts a **5-second countdown** (shown in the objective line; you can still
  gather/build/upgrade) and then the night starts by itself. Toggling it on during
  the day starts the countdown immediately; toggling off cancels it and restores
  the normal day timer. Pause pauses the countdown. The choice is remembered.
  Press **N** (or Start Night) to start any night early by hand.
- **♾️ Endless nights:** surviving night 5 is a milestone, not the end — nights
  6, 7, 8… keep coming and the HUD shows `NIGHT N`. Nights 1–5 keep the original
  balance; from night 6 creature counts grow (concurrent-alive cap 42 for
  performance), HP compounds ~18%/night, damage ~8%/night, speed creeps up
  (cap ×1.35), spawn interval shortens (floor 0.32 s), and **the Fogmother returns
  every 5 nights** (10, 15, 20…) with extra HP/damage scaling and bigger drops.
  Dawn salvage, monster drops and score scale with the night so endless upgrades
  stay affordable. The run ends only when lighthouse HP reaches 0; the end screen
  shows nights survived, kills, score, buildings and your **best nights** record
  (localStorage). If the keeper falls, they relight at the lighthouse after 3 s.
- Escalation: night 2 adds fast skitters and **Spitters**, night 3 brutes and
  **Splitters**, night 4 **Shieldbearers**, night 5 **the Fogmother** (then every
  5 nights, stronger), and from night 6 **Fog Healers** join the endless mix.
- **👾 Creature roster** (each with its own silhouette, portal tint and a
  first-appearance toast; all scale with the endless multipliers):
  Fogling (basic) · Darter (fast, finned) · Brute (horned tank) ·
  **Spitter** (acid sac; stops at range and lobs telegraphed spit at the
  lighthouse/buildings/keeper) · **Splitter** (twin-lobed; splits into 3 fast
  **Minis** on death) · **Shieldbearer** (tower shield; flare/turret shots deal
  only 35% through its armor, but lighthouse light burn is full damage — upgrade
  the light) · **Fog Healer** (halo + cross staff; heals nearby allies, kill it
  first) · **The Fogmother** (boss).
- **🏆 Leaderboard (right side, collapsible):** every entry into a run asks your
  keeper name (**max 16 characters**, prefilled with the last one). When the run
  ends or you exit, the result is recorded automatically (once per run, runs
  under 10 s are skipped): **name · days reached · play time**, sorted by days
  desc, then play time desc, **top 20** shown in aligned columns with your latest
  entry highlighted. Records live in localStorage as encoded JSON with a salted
  checksum per entry plus plausibility checks, so naive F12 edits are rejected on
  load. Honest limit: a static page has no backend, so this deters casual
  tampering rather than making forgery impossible.
- **⬆️ Growth visuals:** buildings/lighthouse/keeper change in tiers
  (Lv.1–2 base, 3–4 reinforced, 5–7 radiant, 8–11 apex, 12+ mythic) — barricades
  gain posts/planks/stone base/braces/rune crystals/banner/gold trim; turrets grow
  a bigger lamp, side lamps, barrels, rotating crystal and halo; the lighthouse
  gains halo rings and a wider, colour-shifting beam; the keeper gains an aura
  ring, hat crystal and a bigger lantern, and flare colour keeps rotating past
  Lv.5. Effect scales are capped for performance; colour/aura keep evolving.

### Controls

| Input | Action |
|---|---|
| `WASD` / arrows | Move |
| Mouse | Aim (manual override) |
| Click / `Space` | Fire flare toward mouse (hold to keep firing) |
| `F` | Toggle auto-fire (default ON) |
| `E` | Gather / build at nearby pad |
| `1`–`5` | Select build / upgrade / expand plot (ghost preview) |
| Right-click | Cancel build placement / deselect building |
| Click building | **Directly** open its upgrade / recycle panel (no card needed; cards only choose what to build) |
| `U` / `X` | Upgrade / recycle selected building (70% refund) |
| `N` | Start night early |
| `G` | Toggle AUTO next night — 5 s countdown after dawn (default OFF) |
| `V` | Game speed 1x → 2x → 3x (button above Start Night) |
| `P` / `Esc` | Pause (Esc cancels build mode first) |
| `M` | Mute |
| Mouse wheel | Zoom |
| `R` | Restart after the run ends |

In game, the same controls are listed as a vertical panel on the left side of
the HUD (one row per key). Click its **⌨ Controls / 操作教學** header to
collapse it to a small button or expand it again; the choice is remembered.
The bottom build cards use fixed-height rows (title / level / per-resource
cost / description) so all five cards stay aligned in English and Chinese.

## Design notes

- One island arena, fixed readable camera with a gentle player follow — the whole
  defence problem is always visible, which suits a management loop.
- Light is the core resource: the ring on the ground is literally the safe zone,
  and the rotating beams sell the fantasy without gameplay ambiguity.
- Fixed build pads keep placement decisions fast and legible under time pressure;
  upgrading pads and the lighthouse gives the base an endless growth arc that has
  to keep pace with compounding monster scaling.
- Bilingual UI: the 🌐 button (top-right, on the title screen and in-game) toggles
  English / Traditional Chinese (繁體中文) mid-game without losing state, and the
  choice is remembered in localStorage. Default is the saved choice, otherwise
  Chinese for zh browsers and English for everyone else. English mode contains
  no Chinese characters anywhere (verified programmatically in headless Chromium:
  document title + body text, title/How-to/day HUD all zero).

## Visual effects (2026-12-12 playtest passes)

Jimmy asked for pixelfx.io effects (player/turret shooting, spawn portals, “add
whatever fits”) and explicitly approved executing the pixelfx tooling to integrate
its real MIT sprite sheets. Exported with `node tools/render.mjs <id> --sheet`
from patch-gg/pixelfx, frames subsampled and resized, shipped in `assets/fx/`
(PNG + Aseprite-style JSON per effect, ~353 KB total) with the full MIT notice in
`assets/fx/LICENSE-pixelfx.txt`. No paid VfxSmith Vault assets and no Patch Pixel
font are used. Effects actually integrated, as pooled billboard sprites
(36-sprite hard cap, NearestFilter) layered over the original procedural sprites:

- `arcane/portal` — monster spawn portals (boss portal larger).
- `fire/fireball` — player flare and turret muzzle/trail flame (tinted by flare tier).
- `impacts/hit-spark` — projectile impacts.
- `explosions/plasma-explosion` — brute/boss deaths.
- `spawn/poof` — normal monster deaths.
- `pickups/collect-burst` — gathering, building, dawn.
- `arcane/mana-burst` — upgrades, repairs, keeper respawn.

Plus the procedural layer from the earlier pass: muzzle flashes, glowing trails,
impact bursts, portal warning rings, death bursts, light-burn and hit sparks,
build/upgrade rings, lighthouse beam pulses, gather sparkles, respawn beam, night
fireflies. Keeper Training upgrades visibly scale/colour the shot (splash from
Lv.3); turret effects scale with turret level.

## Performance notes

Built to the `opengame-performance` guidance:

- Pixel ratio capped at 1.5; no post-processing passes.
- Fixed light set created at boot (hemisphere + directional with one 1024 px shadow
  map + two point lights); lights are never added/removed during play.
- Instanced pines and decorative rocks; shared geometries/materials for monsters,
  projectiles and particles, which are pooled (48 projectiles, 420 particles,
  110 procedural sprite billboards, 36 pixelfx sprite billboards, 18 ground rings, 70 fireflies in one Points draw).
  Effects are hard-capped and reuse canvas textures; no per-frame allocation in
  the effect update loops.
- Materials are compiled (`renderer.compile`) before the first play frame.
- HUD updates are throttled and text is only rewritten on change where practical;
  an FPS counter is shown in-game.
- Whole bundle is ~1.1 MB — far under the OpenGame caps
  (4 GB packed / 25,000 files), with `index.html` at the folder root.

## Known limitations / balance risks

- Balance (gather yields, monster HP, light DPS, boss HP) is tuned by reasoning and
  an automated idle-defence run, not yet by human playtesting — night 4–5 difficulty
  is the main risk in both directions. Long-run endless balance (night 10+, whether
  upgrade/economy growth keeps pace with ~18%/night monster HP) is 未確認 until a
  human plays deep into endless mode.
- Desktop mouse + keyboard only, per jam rules; no touch controls.
- Headless verification ran on SwiftShader (software rendering), so real-laptop GPU
  frame rates are 未確認 until Jimmy playtests on his own machine.
- Leaderboard anti-tamper is deterrence only (see above): no backend, so a user
  who reads the code can forge signed entries. Days = day/night number reached;
  play time excludes pause.
- No save/meta progression beyond the best-nights record and leaderboard; a run is self-contained
  and now lasts as long as the lighthouse holds.
- Freeze fix (2026-12-12, Jimmy reported the screen freezing on night 5): pixelfx
  sheet textures are now cached per effect and reused instead of cloning +
  `needsUpdate` on every effect switch (which invalidated the shared texture
  source and forced repeated whole-sheet GPU re-uploads under trail/hit/portal
  spam); monster/building materials and geometries are disposed on death,
  rebuild and reset; synthesized audio tones are capped (24 concurrent),
  throttled, and disconnected on end; HUD build-card DOM is cached and only
  rewritten on change. A crash guard (frame-loop try/catch, window error /
  unhandled rejection, WebGL context-lost) shows a bilingual reload overlay
  instead of a silently frozen page. Monster resource drops now float a small
  colour-coded `+🪵2`-style label at the corpse (pooled, texture-cached;
  boss drops 🪵6/🪨4/🛢️3 in three staggered lines, amounts match what is
  granted). Root cause of the original freeze is 未確認 (not reproduced in
  headless SwiftShader; no infinite loop exists in the code — the only `while`
  is guarded), so the fixes above are defensive against the most plausible
  GPU-upload/audio/DOM churn paths.

## Files

- `index.html` — page, HUD, title/pause/end screens
- `main.js` — the whole game (scene, loop, AI, audio synth)
- `vendor/three.module.min.js` — Three.js r170 (MIT), vendored for offline play
- `assets/fx/` — pixelfx MIT sprite sheets + JSON + `LICENSE-pixelfx.txt`
- `opengame.json` — OpenGame manifest (created by `opengame init`)
- `README.md` — this file
