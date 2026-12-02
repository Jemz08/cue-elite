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
3. Tap the **Landscape / Fullscreen** icon (or Chrome menu **⋮ → Add to Home screen**) to lock **CUE: ELITE** into fullscreen landscape mode.
4. During any shot, switch instantly between **Aim**, **Top** (overhead broadcast view with overhead lights automatically hidden), and **Free** (360° orbit + tilt + zoom inspection while keeping your aim locked).
5. For native APK builds via Capacitor:
   ```bash
   npm run build
   npx cap add android
   npx cap sync android
   ```

## Architecture

- `src/core/` — Shared domain types, WPA 9-foot regulation dimensions, deterministic seeded PRNG, typed pub/sub `EventBus`.
- `src/physics/` — Headless 240Hz fixed-step 3D-spin billiards physics (`BilliardsPhysics.ts`), tunable parameters (`PhysicsConfig.ts`), 6-pocket + 12-knuckle cushion geometry (`TableGeometry.ts`), and ghost-ball aim predictor (`AimPredictor.ts`).
- `src/rules/` — WPA 8-ball rack builder (`RackBuilder.ts`), pure shot rules adjudicator (`EightBallRules.ts`), and authoritative `MatchStateMachine.ts` (multiplayer-ready separation).
- `src/ai/` — Geometric 4-tier billiards AI (`Beginner`, `Intermediate`, `Advanced`, `Expert`) with ghost-ball targeting, obstruction sweeps, scratch avoidance, 1-rail banks, safety play, and optimal ball-in-hand placement.
- `src/catalog/` — 6 distinct 3D pool tables (`ROYAL OAK`, `NEON PULSE`, `INFERNO`, `GLACIER`, `PHANTOM`, `CELESTIAL`), independent customization options, and 8 multi-part collectible 3D cues (`DRAGON'S WRATH`, `FROSTBITE`, `VOIDWALKER`, `GOLDEN MONARCH`, `CYBERSTRIKE`, `PHOENIX`, `SOUL REAPER`, `DIAMOND PHANTOM`).
- `src/render/` — Three.js r187 PBR renderer (`SceneEngine.ts`), procedural textures (`ProceduralTextures.ts`), CAD-exact world-XZ table & integrated 6-pocket builder (`TableBuilder.ts`), sculpted cue builder (`CueBuilder.ts`), phenolic ball renderer (`BallRenderer.ts`), aim visuals (`AimVisuals.ts`), pooled VFX (`EffectsManager.ts`), and frame-rate-independent camera (`CameraController.ts`).
- `src/input/` — Conflict-free multi-touch controller (`TouchInputController.ts`).
- `src/audio/` — Procedural Web Audio mixing graph with Master/SFX/Music/Ambience/UI buses and master limiter (`AudioEngine.ts`).
- `src/save/` & `src/progression/` — Crash-safe versioned JSON save manager with `.bak` recovery (`SaveManager.ts`), XP/levels/upgrades/daily rewards (`ProgressionSystem.ts`), and 8-player Knockout Tournament (`TournamentManager.ts`).
- `src/ui/` — Translucent dark-obsidian fluid UI shell (`MainMenu.tsx`, `GameHUD.tsx`, `CueShowroom.tsx`, `TableShowroom.tsx`, `Modals.tsx`) with 1:1 rubber-banded Cue Power Gauge, sliding segmented camera control, specular catchlights, and reduced-motion/transparency/contrast accessibility.

## Verification & Tests

18 automated tests covering physics (collision, spin, CCD, middle-pocket capture), WPA 8-ball rules, AI, save recovery, progression, and 3D table pocket seam/orientation/hole integrity (`tests/table_mesh.test.ts`):

```bash
npm run typecheck
npm test
npm run build
```
