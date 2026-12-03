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
5. **Native Android APK (AI IDE on-device OR GitHub Actions Cloud + Live OTA Resource Updates):**
   - **On Android via AI IDE (`Koala 9.0.9`, SDK 34) or Android Studio Quail 4:** Open the pre-synced `android/` Gradle project (or `/storage/emulated/0/Documents/cue-elite-android/`) and tap **Build / Run** (`compileSdk 34`, auto-selected Build Tools, AGP `8.4.2`, pure Java 17).
   - **Automatic Cloud APK & Live Resource Prompts:** Installed APKs check GitHub Releases (`releases/download/latest/ota-manifest.json`, with automatic fallback to `raw.githubusercontent.com/.../main/ota/ota-manifest.json`) on launch and display an in-app **Live Resource Update** prompt with progress bar, SHA-256 verification, and instant hot-reload without reinstalling the APK!
   ```bash
   npm run android:sync     # Build dist/ and sync into android/app/src/main/assets/www/
   npm run android:ota      # Build dist/, sync Android assets, and generate ota/ zip + manifest
   npm run android:publish  # Build OTA pack and publish directly to GitHub Releases (tag: latest)
   ```

## Architecture

- `android/` — Lightweight pure-Java SDK 34 Android Gradle project (`MainActivity.java`, `LiveResourceUpdater.java`) tuned for AI IDE Koala 9.0.9, Android Studio Quail 4 & GitHub Actions, serving offline-first assets via AndroidX `WebViewAssetLoader` with SHA-256 verified OTA hot-updates and dual-source manifest fallback.
- `.github/workflows/build-apk.yml` — Automated cloud CI building `cue-elite-latest.apk` and publishing `cue-elite-web-bundle.zip` + `ota-manifest.json` to `releases/tag/latest` on every push to `main`.
- `src/updater/` — Typed Android native bridge (`LiveUpdateBridge.ts`) powering the in-game **Live Resource Update** modal prompt and Settings update checker.
- `src/core/` — Shared domain types, WPA 9-foot regulation dimensions, deterministic seeded PRNG, typed pub/sub `EventBus`.
- `src/physics/` — Headless 240Hz fixed-step 3D-spin billiards physics (`BilliardsPhysics.ts`), low-throw calibrated parameters (`PhysicsConfig.ts`), 6-pocket + 12-knuckle cushion geometry (`TableGeometry.ts`), and 1:1 physics-matched swept-sphere aim predictor (`AimPredictor.ts`, zero hidden squirt, exact jaw/pocket/throw alignment).
- `src/rules/` — Official WPA racks for **8-Ball**, **9-Ball** (1-2-3-2-1 diamond) and **10-Ball** (4-row triangle) (`RackBuilder.ts`), pure shot rules adjudicators (`EightBallRules.ts`, plus `RotationRules.ts` for lowest-ball-first 9/10-Ball with Golden Break, 10-ball break respot and money-ball foul respot), and authoritative `MatchStateMachine.ts` with opening-break cue-ball dragging behind the head string (`canMoveCueBall`, `moveCueBallInPlace`).
- `src/ai/` — Geometric 4-tier billiards AI (`Beginner`, `Intermediate`, `Advanced`, `Expert`) with ghost-ball targeting, obstruction sweeps, scratch avoidance, 1-rail banks, safety play, and optimal ball-in-hand placement.
- `src/catalog/` — 6 distinct 3D pool tables (`ROYAL OAK`, `NEON PULSE`, `INFERNO`, `GLACIER`, `PHANTOM`, `CELESTIAL`), independent customization options, and **18 handcrafted 3D cues** spanning **Pro**, **Master**, **Elite**, **Extraordinary** (`SOLARIS SOVEREIGN`, `EMERALD SERPENT`), **Legend** (`STORMBRINGER EX`, `SAKURA KATANA`), **Mythic** (`VOIDWALKER`, `DIAMOND PHANTOM`, `CHRONOS CELESTIAL`, `ABYSSAL LEVIATHAN`), and **Secret** (`ECLIPSE SINGULARITY`, `ASTRAL HYPERNOVA`, `GLITCH MONARCH`, `GOLDEN EMPEROR`).
- `src/render/` — Three.js r187 PBR renderer (`SceneEngine.ts`) with `Low | Balanced | High | Ultra HD` (up to 3.0× native DPR, 4096px soft shadows, 16× AF), Sobel tangent-space normal/roughness PBR maps + 1024px/2048px textures (`ProceduralTextures.ts`), custom GLSL ES 3.00 worsted-wool felt sheen/AO, phenolic ball Fresnel & volumetric lamp cone shaders (`TableShaders.ts`), custom GLSL chromatic distortion & holographic glitch ribbon shaders (`GlitchCueShaders.ts`), living 3D articulated Golden Emperor Serpent rig (`GoldenEmperorSerpent.ts` + `GoldenEmperorShaders.ts` with `CatmullRomCurve3` helical wrap, live-deforming tubular body, instanced ivory scales & gold dorsal crests, sculpted head/horns/eyes/jaw/fangs/forked tongue, and 5-mode Idle/Curiosity/Slither/Equip-Wake/Shot-Reaction animation), **per-cue unique floating particle engine** (`CueParticles.ts` + 18 normalized 128×128 RGBA WebP sprites in `public/fx/particles/` with provenance manifest sourced from Kronbits & jellyfish0 itch.io particle packs, custom GLSL rotating textured point-sprite shader, and 18 distinct motion archetypes), CAD-exact world-XZ table & integrated 6-pocket builder (`TableBuilder.ts`), museum-grade cue builder (`CueBuilder.ts`), exact 3D obstacle-clearing cue pose solver (`CuePlacement.ts`), mobile-optimized 64-frame WebP flipbook/ribbon/bolt/rune VFX engine (`FlipbookVfx.ts` + `public/fx/` + `EffectsManager.ts`), phenolic ball renderer (`BallRenderer.ts`), ultra-bright dual-layer dark-outlined zero-parallax ribbon aim visuals & pulsing break-drag ring (`AimVisuals.ts`), **18 unique per-cue animated GLSL aim guidelines + ghost-ball impact reticles** (`CueGuideStyles.ts`, one bespoke motif per cue while keeping a crisp precision core), and broadcast-framed camera (`CameraController.ts`).
- `src/input/` — Conflict-free multi-touch controller (`TouchInputController.ts`) supporting direct 1:1 white-ball drag on break/ball-in-hand and true radial cue-ball pivot aiming in Top View.
- `src/audio/` — Tactile & adaptive hybrid sample + procedural Web Audio engine (`AudioEngine.ts`) with Master limiter, mastered custom clips in `public/audio/` (`ball_hit.wav`, `lobby_music.mp3`, `win.mp3`, `rack_load.mp3`, `daily_login.mp3`, `item_buy.mp3`), SFX Dry + lounge convolver reverb, spatial stereo panning, voice-limited anti-machine-gun pitch/gain variation, MusicDuck sidechain bus, smooth horizontal lobby↔match music crossfade, unique elemental strike & charge acoustics for all 18 cues, chalk scrapes, combo-streak pocket chimes, and an 8-bar Rhodes + upright-bass + brushed-swing jazz groove during matches.
- `src/save/` & `src/progression/` — Crash-safe versioned JSON save manager with `.bak` recovery (`SaveManager.ts`), XP/levels/upgrades/daily rewards (`ProgressionSystem.ts`), and 8-player Knockout Tournament (`TournamentManager.ts`, awards `ECLIPSE SINGULARITY` on championship win; 5-win streak unlocks `ASTRAL HYPERNOVA`; `GLITCH MONARCH` & `GOLDEN EMPEROR` unlocked immediately).
- `src/ui/` — Classic broadcast overhead arena HUD (`GameHUD.tsx`, `RealBallIcon.tsx`) with glossy green menu button, player star level badges, 7 recessed circular ball wells showing real 3D glossy numbered billiard balls, gold coin pot badge, top-right 3D cue ball spin popover, left machined full-length tapered cue stick shooting bar with illuminated 5-zone power chamber (including custom skins for `GLITCH MONARCH` and `GOLDEN EMPEROR`), machined knurled cylindrical precision Aim Wheel (placed **Bottom** or **Right** via Settings > Aim Wheel Position), 9-Ball/10-Ball rotation ball tracker, quick **in-game Settings** gear (plus Settings inside the Match Menu), right-rail `TOP ↔ 3D` camera chip with a separate lower-left **FREE** orbit button, an `8-BALL | 9-BALL | 10-BALL` mode switcher on the Main Menu and AI Match setup, right quick-cue switcher drawer & parallel chrome ball-return rail with gravity rolling & stacking 3D ball animation, plus `MainMenu.tsx`, clean name-and-stats `CueShowroom.tsx`, `TableShowroom.tsx`, and `Modals.tsx` (including `LiveUpdateModal`).

## Verification & Tests

Automated tests covering 9-Ball/10-Ball racks, rules & AI targeting, `aimWheelPosition` save persistence, 18 unique cue guideline styles, HUD camera/settings layout, plus physics (collision, spin, CCD, middle-pocket capture), exact aim-line vs physics accuracy (`< 0.35°` on straight & 15°/30°/45° cut shots) + opening-break white-ball dragging (`tests/aim_accuracy.test.ts`), WPA 8-ball rules, AI, save recovery, progression, 3D table pocket seam/orientation/hole integrity + Ultra PBR normal/roughness maps + mastered audio assets (`tests/table_mesh.test.ts`), and 360° collision-free cue clearance + all 18 VFX cue tiers, unique itch.io per-cue particle textures & motion archetypes, clean name-and-stats Cue Showroom UI, `GLITCH MONARCH` refractive shells, and `GOLDEN EMPEROR` living articulated 3D serpent rig (`tests/cue_clearance_and_catalog.test.ts`):

```bash
npm run typecheck
npm test
npm run build
```
