# CUE: ELITE — Championship 3D 8-Ball Billiards

A modular 3D 8-ball pool game built for Android mobile devices with **Three.js r187**, **TypeScript**, **React**, a deterministic **240Hz 3D-spin billiards physics engine with swept CCD**, procedural Web Audio acoustics, and **Capacitor Android** packaging support.

## Running on Android Right Now

1. Start the local server (bound to `127.0.0.1:3000`):
   ```bash
   npm run dev
   ```
2. Open **Chrome** (or any Chromium browser) on your Android device and visit:
   ```
   http://127.0.0.1:3000
   ```
3. Tap the top-left green **Menu → Full** button (or Chrome menu **⋮ → Add to Home screen**) to lock **CUE: ELITE** into fullscreen landscape mode.
4. Matches launch in the classic overhead broadcast **TOP** view with left vertical Cue Power Slider, right Chrome Ball-Return Rail Rack, top-right 3D Cue Ball Spin pad, and blue Quick Cue Switcher. At the start of every rack, drag the glowing white cue ball directly behind the head string before breaking! You can also toggle between **TOP**, **3D** (behind-cue), and **FREE** (360° orbit) at any time.
5. For native APK builds via Capacitor:
   ```bash
   npm run build
   npx cap add android
   npx cap sync android
   ```

## Architecture

- `src/core/` — Shared domain types, WPA 9-foot regulation dimensions, deterministic seeded PRNG, typed pub/sub `EventBus`.
- `src/physics/` — Headless 240Hz fixed-step 3D-spin billiards physics (`BilliardsPhysics.ts`), low-throw calibrated parameters (`PhysicsConfig.ts`), 6-pocket + 12-knuckle cushion geometry (`TableGeometry.ts`), and 1:1 physics-matched swept-sphere aim predictor (`AimPredictor.ts`, zero hidden squirt, exact jaw/pocket/throw alignment).
- `src/rules/` — WPA 8-ball rack builder (`RackBuilder.ts`), pure shot rules adjudicator (`EightBallRules.ts`), and authoritative `MatchStateMachine.ts` with opening-break cue-ball dragging behind the head string (`canMoveCueBall`, `moveCueBallInPlace`).
- `src/ai/` — Geometric 4-tier billiards AI (`Beginner`, `Intermediate`, `Advanced`, `Expert`) with ghost-ball targeting, obstruction sweeps, scratch avoidance, 1-rail banks, safety play, and optimal ball-in-hand placement.
- `src/catalog/` — 6 distinct 3D pool tables (`ROYAL OAK`, `NEON PULSE`, `INFERNO`, `GLACIER`, `PHANTOM`, `CELESTIAL`), independent customization options, and **17 handcrafted 3D cues** spanning **Pro**, **Master**, **Elite**, **Extraordinary** (`SOLARIS SOVEREIGN`, `EMERALD SERPENT`), **Legend** (`STORMBRINGER EX`, `SAKURA KATANA`), **Mythic** (`VOIDWALKER`, `DIAMOND PHANTOM`, `CHRONOS CELESTIAL`, `ABYSSAL LEVIATHAN`), and **Secret** (`ECLIPSE SINGULARITY`, `ASTRAL HYPERNOVA`, `GLITCH MONARCH`).
- `src/render/` — Three.js r187 PBR renderer (`SceneEngine.ts`) with `Low | Balanced | High | Ultra HD` (up to 3.0× native DPR, 4096px soft shadows, 16× AF), Sobel tangent-space normal/roughness PBR maps + 1024px/2048px textures (`ProceduralTextures.ts`), custom GLSL ES 3.00 worsted-wool felt sheen/AO, phenolic ball Fresnel & volumetric lamp cone shaders (`TableShaders.ts`), custom GLSL chromatic distortion & holographic glitch ribbon shaders (`GlitchCueShaders.ts`), CAD-exact world-XZ table & integrated 6-pocket builder (`TableBuilder.ts`), museum-grade cue builder with bespoke 3D sculptures, separate transparent `MeshPhysicalMaterial` refractive crystal layers with controlled transmission over a solid obsidian-neon shaft core, instanced floating glitch fragments, dual holographic Crown emblems, live GLSL Fresnel & prismatic rainbow auras, coiled serpent helix, Tsuba guard, trident pearl cage, orbiting rings, Tesla arcs & singularity/star cores (`CueBuilder.ts`), exact 3D obstacle-clearing cue pose solver (`CuePlacement.ts`), mobile-optimized 64-frame WebP flipbook/ribbon/bolt/rune VFX engine (`FlipbookVfx.ts` + `public/fx/` + `EffectsManager.ts`), phenolic ball renderer (`BallRenderer.ts`), ultra-bright dual-layer dark-outlined zero-parallax ribbon aim visuals & pulsing break-drag ring (`AimVisuals.ts`), and broadcast-framed camera (`CameraController.ts`).
- `src/input/` — Conflict-free multi-touch controller (`TouchInputController.ts`) supporting direct 1:1 white-ball drag on break/ball-in-hand and true radial cue-ball pivot aiming in Top View.
- `src/audio/` — Tactile & adaptive hybrid sample + procedural Web Audio engine (`AudioEngine.ts`) with Master limiter, mastered custom clips in `public/audio/` (`ball_hit.wav`, `lobby_music.mp3`, `win.mp3`, `rack_load.mp3`, `daily_login.mp3`, `item_buy.mp3`), SFX Dry + lounge convolver reverb, spatial stereo panning, voice-limited anti-machine-gun pitch/gain variation, MusicDuck sidechain bus, smooth horizontal lobby↔match music crossfade, unique elemental strike & charge acoustics for all 17 cues, chalk scrapes, combo-streak pocket chimes, and an 8-bar Rhodes + upright-bass + brushed-swing jazz groove during matches.
- `src/save/` & `src/progression/` — Crash-safe versioned JSON save manager with `.bak` recovery (`SaveManager.ts`), XP/levels/upgrades/daily rewards (`ProgressionSystem.ts`), and 8-player Knockout Tournament (`TournamentManager.ts`, awards `ECLIPSE SINGULARITY` on championship win; 5-win streak unlocks `ASTRAL HYPERNOVA`; `GLITCH MONARCH` unlocked immediately as a Special Prism Edition).
- `src/ui/` — Classic broadcast overhead arena HUD (`GameHUD.tsx`, `RealBallIcon.tsx`) with glossy green menu button, player star level badges, 7 recessed circular ball wells showing real 3D glossy numbered billiard balls, gold coin pot badge, top-right 3D cue ball spin popover, left machined full-length tapered cue stick shooting bar with illuminated 5-zone power chamber (including custom crystal-glitch stick skin for `GLITCH MONARCH`), bottom machined knurled cylindrical precision Aim Wheel, right quick-cue switcher drawer & parallel chrome ball-return rail with gravity rolling & stacking 3D ball animation, plus `MainMenu.tsx`, `CueShowroom.tsx`, `TableShowroom.tsx`, and `Modals.tsx`.

## Verification & Tests

26 automated tests covering physics (collision, spin, CCD, middle-pocket capture), exact aim-line vs physics accuracy (`< 0.35°` on straight & 15°/30°/45° cut shots) + opening-break white-ball dragging (`tests/aim_accuracy.test.ts`), WPA 8-ball rules, AI, save recovery, progression, 3D table pocket seam/orientation/hole integrity + Ultra PBR normal/roughness maps + mastered audio assets (`tests/table_mesh.test.ts`), and 360° collision-free cue clearance + all 17 VFX cue tiers including `GLITCH MONARCH` multi-layer refractive shells & animated glitch shards (`tests/cue_clearance_and_catalog.test.ts`):

```bash
npm run typecheck
npm test
npm run build
```
