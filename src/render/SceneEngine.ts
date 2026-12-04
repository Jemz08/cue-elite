import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { PoolAI, type AIShotDecision } from '../ai/PoolAI';
import { AudioEngine } from '../audio/AudioEngine';
import {
  getCueDef,
  getCueGameplayMultipliers,
  getCueStatsAtLevel,
} from '../catalog/CuesCatalog';
import { getLightingOption, getTableDef } from '../catalog/TablesCatalog';
import { TABLE_SURFACE_Y } from '../core/constants';
import { EventBus } from '../core/events';
import type {
  AIDifficulty,
  ActiveScreen,
  BallId,
  CameraMode,
  GameMode,
  MatchState,
  PoolRuleSet,
  QualityPreset,
  SaveData,
  SpinInput,
  TableCustomization,
  Vec2,
} from '../core/types';
import { predictAim } from '../physics/AimPredictor';
import { BilliardsPhysics } from '../physics/BilliardsPhysics';
import { MatchStateMachine } from '../rules/MatchStateMachine';
import { AimVisuals } from './AimVisuals';
import { BallRenderer } from './BallRenderer';
import { CameraController } from './CameraController';
import {
  buildCueStick3D,
  triggerCueEquipAnimation,
  triggerCueShotReaction,
  updateCueVisuals,
} from './CueBuilder';
import { getMenuCuePose, MIN_CUE_ELEVATION, solveCuePose } from './CuePlacement';
import { requestCueParticleTexture } from './CueParticles';
import { EffectsManager } from './EffectsManager';
import { requestFlipbookTexture, type FlipbookName } from './FlipbookVfx';
import { disposeObject3D } from './ProceduralTextures';
import { buildClubRoom3D, buildPoolTable3D } from './TableBuilder';

export interface EngineCallbacks {
  onMatchStateChange?: (state: MatchState) => void;
  onPocketedOrderChange?: (pocketed: BallId[]) => void;
  onCallout?: (callout: { title: string; subtitle?: string; tone: 'neutral' | 'positive' | 'foul' }) => void;
  onFpsUpdate?: (fps: number) => void;
  onMatchComplete?: (payload: {
    won: boolean;
    mode: GameMode;
    difficulty: AIDifficulty;
    ballsPotted: number;
    wonByEightBall: boolean;
  }) => void;
}

/**
 * Master 3D Game Engine orchestrating Three.js r187 rendering, 240Hz fixed-step physics,
 * 8-ball match state machine, AI opponent, procedural audio, VFX, camera, and showrooms.
 */
export class SceneEngine {
  readonly events = new EventBus();
  readonly physics: BilliardsPhysics;
  readonly match: MatchStateMachine;
  readonly ai = new PoolAI();
  readonly audio: AudioEngine;

  private canvas: HTMLCanvasElement;
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private cameraCtrl: CameraController;
  private timer: THREE.Timer;

  private keyLight: THREE.DirectionalLight;
  private hemiLight: THREE.HemisphereLight;
  private rimLight: THREE.DirectionalLight;
  private envTex: THREE.Texture;

  private roomGroup: THREE.Group;
  private tableGroup: THREE.Group | null = null;
  private overheadLamp: THREE.Object3D | null = null;
  private ballRenderer: BallRenderer;
  private aimVisuals: AimVisuals;
  private effects: EffectsManager;

  // Active gameplay cue stick
  private activeCuePivot = new THREE.Group();
  private activeCueMesh: THREE.Group | null = null;
  private activeCueId = '';
  private practiceCueOverrideId: string | null = null;
  private currentCueElevation = MIN_CUE_ELEVATION;
  private elapsedTime = 0;

  // Dedicated 3D Cue Showroom rig (elevated studio stage cleanly above room)
  private showroomOrigin = new THREE.Vector3(0, 6.0, 0);
  private showroomGroup = new THREE.Group();
  private showroomAccentLight!: THREE.PointLight;
  private showroomCueMesh: THREE.Group | null = null;
  private showroomCueId = '';
  private showroomYaw = 0.28;
  private showroomPitch = 0.14;
  private showroomAutoSpin = true;
  private showroomPreviewCharge = 0;

  // Player aiming & interaction state
  private aimAngle = 0;
  private pullPower = 0;
  private cueStrikeAnim = 0; // > 0 while cue thrusts forward into ball
  private strikeSnapshot: {
    cueBallPos: Vec2;
    aimAngle: number;
    spin: SpinInput;
    startPullback: number;
  } | null = null;
  private spin: SpinInput = { side: 0, top: 0 };
  private fineAim = false;
  private placementBallId: BallId = 0;
  private placementCandidate: Vec2 = { x: -0.635, z: 0 };
  private isDraggingCueBall = false;
  private lastDragValid = true;
  private preferredPlayCamera: 'AIM' | 'TOP_VIEW' | 'FREE_VIEW' = 'TOP_VIEW';
  private pocketedOrder: BallId[] = [];
  private storedRoomBg = new THREE.Color(0x12100e);
  private storedFogColor = new THREE.Color(0x12100e);
  private topBackdropActive = false;
  private readonly projVec = new THREE.Vector3();

  // AI turn orchestration
  private pendingAI: AIShotDecision | null = null;
  private aiTimer = 0;
  private aiStartAngle = 0;

  // Replay mode state
  private isReplaying = false;
  private replayRestoreBalls: ReturnType<BilliardsPhysics['cloneBalls']> | null = null;

  // Config & performance tracking
  private saveSnapshot: SaveData;
  private currentScreen: ActiveScreen = 'MENU';
  private callbacks: EngineCallbacks;
  private running = false;
  private paused = false;
  private matchRewardClaimed = false;
  private fpsFrames = 0;
  private fpsAccum = 0;
  private currentPixelRatio = 1.25;
  private raycaster = new THREE.Raycaster();
  private feltPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), -TABLE_SURFACE_Y);
  private rayHit = new THREE.Vector3();

  private handleResizeBound: () => void;
  private handleVisibilityBound: () => void;

  constructor(canvas: HTMLCanvasElement, initialSave: SaveData, callbacks: EngineCallbacks = {}) {
    this.canvas = canvas;
    this.saveSnapshot = initialSave;
    this.callbacks = callbacks;

    this.physics = new BilliardsPhysics(undefined, this.events);
    this.match = new MatchStateMachine(this.physics, this.events);
    this.audio = new AudioEngine(initialSave.audio, this.events);

    // Three.js r187 WebGLRenderer with Android performance budget
    this.renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: initialSave.graphics.quality !== 'performance',
      powerPreference: 'high-performance',
    });
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.08;
    this.renderer.shadowMap.enabled = initialSave.graphics.quality !== 'performance';
    this.renderer.shadowMap.type = THREE.PCFShadowMap; // Soft since r182

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x12100e);
    this.scene.fog = new THREE.FogExp2(0x12100e, 0.085);

    // Procedural Studio/Lounge IBL via PMREM + RoomEnvironment (threejs-materials-lighting skill)
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    const roomEnv = new RoomEnvironment();
    this.envTex = pmrem.fromScene(roomEnv, 0.04).texture;
    this.scene.environment = this.envTex;
    this.scene.environmentIntensity = 0.75;
    roomEnv.dispose();
    pmrem.dispose();

    // Lighting rig: 1 fitted shadow-casting overhead DirectionalLight + Hemisphere fill + Rim
    this.hemiLight = new THREE.HemisphereLight(0xffebd0, 0x1f1812, 0.85);
    this.scene.add(this.hemiLight);

    this.keyLight = new THREE.DirectionalLight(0xfff1d8, 2.9);
    this.keyLight.position.set(0.35, 3.2, 0.55);
    this.keyLight.castShadow = true;
    const sc = this.keyLight.shadow.camera;
    sc.near = 0.8;
    sc.far = 6.5;
    sc.left = -1.9;
    sc.right = 1.9;
    sc.top = 1.3;
    sc.bottom = -1.3;
    this.keyLight.shadow.bias = -0.0005;
    this.keyLight.shadow.normalBias = 0.012;
    this.scene.add(this.keyLight);

    this.rimLight = new THREE.DirectionalLight(0xd4af6a, 0.7);
    this.rimLight.position.set(-2.4, 2.0, -1.8);
    this.scene.add(this.rimLight);

    const w = canvas.clientWidth || window.innerWidth;
    const h = canvas.clientHeight || window.innerHeight;
    this.cameraCtrl = new CameraController(w / Math.max(1, h));

    // Scene geometry groups
    this.roomGroup = buildClubRoom3D();
    this.scene.add(this.roomGroup);

    this.ballRenderer = new BallRenderer(initialSave.graphics.quality);
    this.scene.add(this.ballRenderer.group);

    this.aimVisuals = new AimVisuals();
    this.aimVisuals.setOpacity(initialSave.controls.guideOpacity);
    this.scene.add(this.aimVisuals.group);

    this.effects = new EffectsManager(initialSave.graphics.quality, this.events);
    this.scene.add(this.effects.group);

    this.activeCuePivot.name = 'ActiveCueRig';
    this.scene.add(this.activeCuePivot);

    // Cue Showroom studio light rig (warm key + cool specular rim + dynamic cue-accent fill!)
    this.showroomGroup.position.copy(this.showroomOrigin);
    const studioKey = new THREE.DirectionalLight(0xfff6e8, 2.75);
    studioKey.position.set(1.2, 1.9, 2.2);
    this.showroomGroup.add(studioKey);
    const studioRim = new THREE.DirectionalLight(0x9ec5ff, 1.35);
    studioRim.position.set(-1.6, -0.5, -1.6);
    this.showroomGroup.add(studioRim);
    this.showroomAccentLight = new THREE.PointLight(0xd8b572, 2.2, 4.2, 1.8);
    this.showroomAccentLight.position.set(0.0, -0.45, 0.72);
    this.showroomGroup.add(this.showroomAccentLight);
    this.scene.add(this.showroomGroup);

    // Apply initial table, cue & quality
    this.applyTableCustomization(initialSave.tableCustomization);
    this.setEquippedCue(initialSave.equippedCueId);
    this.applyQualityPreset(initialSave.graphics.quality);
    this.cameraCtrl.setShakeEnabled(initialSave.controls.cameraShake);

    // Subscribe to internal EventBus
    this.events.on('camera:trauma', ({ amount }) => this.cameraCtrl.addTrauma(amount));
    this.events.on('match:stateChanged', ({ state }) => this.handleMatchStateChange(state));
    this.events.on('match:callout', (callout) => this.callbacks.onCallout?.(callout));
    this.events.on('physics:pocketed', ({ ballId }) => {
      if (this.isReplaying || ballId === 0) return;
      if (!this.pocketedOrder.includes(ballId)) {
        this.pocketedOrder.push(ballId);
        this.callbacks.onPocketedOrderChange?.([...this.pocketedOrder]);
      }
    });

    // Three.js r187 Timer (connected to document so backgrounding never produces huge dt!)
    this.timer = new THREE.Timer();
    this.timer.connect(document);

    this.handleResizeBound = () => this.resize();
    this.handleVisibilityBound = () => this.onVisibilityChange();
    window.addEventListener('resize', this.handleResizeBound);
    document.addEventListener('visibilitychange', this.handleVisibilityBound);

    this.resize();
    this.match.enterMenu(2026);

    // Expose diagnostics for smoke checks & tuning
    if (typeof window !== 'undefined') {
      Object.assign(window, {
        renderer: this.renderer,
        scene: this.scene,
        __CUE_ELITE__: this,
      });
    }
  }

  start(): void {
    if (this.running) return;
    this.running = true;
    this.renderer.setAnimationLoop(() => this.tick());
  }

  stop(): void {
    this.running = false;
    this.renderer.setAnimationLoop(null);
  }

  /**
   * Preloads active cue particle sprite, featured Hallow Reaper sprite, core VFX flipbooks,
   * and compiles WebGL2 shaders on startup, emitting real incremental progress (0..1).
   */
  preloadStartupAssets(
    onProgress?: (fraction01: number, stage: string) => void,
    timeoutMs = 2400
  ): Promise<void> {
    const equippedId = this.activeCueId || this.saveSnapshot.equippedCueId || 'golden_monarch';
    const particleIds = Array.from(new Set([equippedId, 'hallow_reaper']));
    const flipbooks: FlipbookName[] = ['fire-burst', 'arcane-vortex', 'smoke-burst'];
    const totalSteps = particleIds.length + flipbooks.length + 1; // +1 for shader compile
    let done = 0;

    const advance = (stage: string) => {
      done = Math.min(totalSteps, done + 1);
      onProgress?.(done / totalSteps, stage);
    };

    const loadParticle = (cueId: string) =>
      new Promise<void>((resolve) => {
        let settled = false;
        const finish = () => {
          if (settled) return;
          settled = true;
          advance('Loading VFX particles');
          resolve();
        };
        const t = setTimeout(finish, 900);
        const ready = requestCueParticleTexture(cueId, () => {
          clearTimeout(t);
          finish();
        });
        if (ready) {
          clearTimeout(t);
          finish();
        }
      });

    const loadFlipbook = (name: FlipbookName) =>
      new Promise<void>((resolve) => {
        let settled = false;
        const finish = () => {
          if (settled) return;
          settled = true;
          advance('Loading VFX flipbooks');
          resolve();
        };
        const t = setTimeout(finish, 1100);
        const ready = requestFlipbookTexture(name, () => {
          clearTimeout(t);
          finish();
        });
        if (ready) {
          clearTimeout(t);
          finish();
        }
      });

    return new Promise<void>((resolve) => {
      let finished = false;
      const doneAll = () => {
        if (finished) return;
        finished = true;
        clearTimeout(hardTimer);
        // Compile all active Three.js shaders & render one clean warm-up frame
        try {
          this.renderer.compile(this.scene, this.cameraCtrl.camera);
          this.renderer.render(this.scene, this.cameraCtrl.camera);
        } catch {
          // Safe fallback on software contexts
        }
        onProgress?.(1, 'Shaders ready');
        resolve();
      };
      const hardTimer = setTimeout(doneAll, timeoutMs);

      void Promise.allSettled([
        ...particleIds.map(loadParticle),
        ...flipbooks.map(loadFlipbook),
      ]).then(doneAll);
    });
  }

  private onVisibilityChange(): void {
    if (document.hidden) {
      this.paused = true;
      this.audio.suspend();
    } else {
      this.paused = false;
      this.audio.resume();
    }
  }

  resize(): void {
    const w = window.innerWidth;
    const h = window.innerHeight;
    this.cameraCtrl.resize(w / Math.max(1, h));
    this.renderer.setPixelRatio(this.currentPixelRatio);
    this.renderer.setSize(w, h, false);
  }

  updateSaveSnapshot(save: SaveData): void {
    const tableChanged =
      JSON.stringify(save.tableCustomization) !== JSON.stringify(this.saveSnapshot.tableCustomization);
    const cueChanged = save.equippedCueId !== this.saveSnapshot.equippedCueId;
    const qualityChanged = save.graphics.quality !== this.saveSnapshot.graphics.quality;

    this.saveSnapshot = save;
    this.audio.updateSettings(save.audio);
    this.cameraCtrl.setShakeEnabled(save.controls.cameraShake);
    this.aimVisuals.setOpacity(save.controls.guideOpacity);

    if (cueChanged) this.setEquippedCue(save.equippedCueId);
    if (qualityChanged) {
      this.applyQualityPreset(save.graphics.quality, true);
    } else if (tableChanged) {
      this.applyTableCustomization(save.tableCustomization);
    }
  }

  private applySceneAnisotropy(targetAniso: number): void {
    const maxCap = Math.max(1, this.renderer.capabilities.getMaxAnisotropy());
    const aniso = Math.min(maxCap, targetAniso);
    this.scene.traverse((obj) => {
      const mesh = obj as THREE.Mesh;
      if (!mesh.material) return;
      const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
      for (const mat of mats) {
        if (!mat) continue;
        const std = mat as unknown as Record<string, unknown>;
        for (const key of ['map', 'normalMap', 'roughnessMap', 'metalnessMap', 'emissiveMap']) {
          const val = std[key];
          if (val && typeof val === 'object' && 'isTexture' in val) {
            const tex = val as THREE.Texture;
            if (tex.anisotropy !== aniso) {
              tex.anisotropy = aniso;
              tex.needsUpdate = true;
            }
          }
        }
      }
    });
  }

  applyQualityPreset(preset: QualityPreset, rebuildTable = false): void {
    const dpr = typeof window !== 'undefined' ? window.devicePixelRatio || 1 : 1;
    let targetAniso = 4;

    if (preset === 'performance') {
      this.currentPixelRatio = Math.min(dpr, 1.0);
      this.renderer.shadowMap.enabled = false;
      this.keyLight.castShadow = false;
      this.ballRenderer.setShadowsEnabled(false);
      targetAniso = 2;
    } else if (preset === 'balanced') {
      this.currentPixelRatio = Math.min(dpr, 1.5);
      this.renderer.shadowMap.enabled = true;
      this.keyLight.castShadow = true;
      this.keyLight.shadow.mapSize.set(1024, 1024);
      this.keyLight.shadow.bias = -0.0005;
      this.keyLight.shadow.normalBias = 0.014;
      this.keyLight.shadow.map?.dispose();
      this.keyLight.shadow.map = null;
      this.ballRenderer.setShadowsEnabled(true);
      targetAniso = 4;
    } else if (preset === 'high') {
      this.currentPixelRatio = Math.min(dpr, 2.25);
      this.renderer.shadowMap.enabled = true;
      this.keyLight.castShadow = true;
      this.keyLight.shadow.mapSize.set(2048, 2048);
      this.keyLight.shadow.bias = -0.00038;
      this.keyLight.shadow.normalBias = 0.011;
      this.keyLight.shadow.map?.dispose();
      this.keyLight.shadow.map = null;
      this.ballRenderer.setShadowsEnabled(true);
      targetAniso = 8;
    } else {
      // ULTRA: Full native mobile DPR up to 3.0x (min 2.0x supersampled), 4096px crisp shadows, max anisotropy
      this.currentPixelRatio = Math.min(Math.max(dpr, 2.0), 3.0);
      this.renderer.shadowMap.enabled = true;
      this.keyLight.castShadow = true;
      this.keyLight.shadow.mapSize.set(4096, 4096);
      this.keyLight.shadow.bias = -0.00028;
      this.keyLight.shadow.normalBias = 0.008;
      this.keyLight.shadow.radius = 2.0;
      this.keyLight.shadow.map?.dispose();
      this.keyLight.shadow.map = null;
      this.ballRenderer.setShadowsEnabled(true);
      targetAniso = 16;
    }

    this.ballRenderer.setQuality(preset);
    if (rebuildTable) {
      this.applyTableCustomization(this.saveSnapshot.tableCustomization);
    }
    this.applySceneAnisotropy(targetAniso);
    this.effects.setQuality(preset);
    this.resize();
  }

  applyTableCustomization(custom: TableCustomization): void {
    if (this.tableGroup) {
      disposeObject3D(this.tableGroup);
      this.tableGroup = null;
      this.overheadLamp = null;
    }
    const quality = this.saveSnapshot.graphics.quality;
    this.tableGroup = buildPoolTable3D(custom, this.physics.table, quality);
    this.overheadLamp = this.tableGroup.getObjectByName('OverheadLamp') ?? null;
    this.scene.add(this.tableGroup);

    const tableDef = getTableDef(custom.tableId);
    const lighting = getLightingOption(custom.lightingId);

    this.keyLight.color.set(lighting.keyColor);
    this.keyLight.intensity = lighting.keyIntensity;
    this.hemiLight.color.set(lighting.hemiSky);
    this.hemiLight.groundColor.set(lighting.hemiGround);
    this.hemiLight.intensity = lighting.hemiIntensity;
    this.rimLight.color.set(tableDef.accentHex);
    this.storedRoomBg.set(lighting.roomBg);
    this.storedFogColor.set(lighting.fogColor);
    if (!this.topBackdropActive) {
      this.scene.background = this.storedRoomBg.clone();
      this.scene.fog = new THREE.FogExp2(this.storedFogColor.getHex(), 0.082);
    }
    this.scene.environmentIntensity = lighting.envIntensity * (quality === 'ultra' ? 1.12 : 1.0);

    const targetAniso =
      quality === 'performance' ? 2 : quality === 'balanced' ? 4 : quality === 'high' ? 8 : 16;
    this.applySceneAnisotropy(targetAniso);
    this.effects.applyTableTheme(tableDef);
  }

  private getActivePlayCueId(): string {
    return this.practiceCueOverrideId ?? this.saveSnapshot.equippedCueId;
  }

  setEquippedCue(cueId: string): void {
    const changed = this.activeCueId !== cueId || !this.activeCueMesh;
    if (changed) {
      if (this.activeCueMesh) {
        disposeObject3D(this.activeCueMesh);
        this.activeCueMesh = null;
      }
      this.activeCueId = cueId;
      this.activeCueMesh = buildCueStick3D(cueId);
      this.activeCuePivot.add(this.activeCueMesh);
      this.effects.prewarmForCueEffect(getCueDef(cueId).effectStyle);
    }
    this.aimVisuals.setCueStyle(cueId);
    triggerCueEquipAnimation(this.activeCueMesh);
    if (this.showroomCueId === cueId && this.showroomCueMesh) {
      triggerCueEquipAnimation(this.showroomCueMesh);
    }
  }

  /** Set which cue is currently displayed inside the interactive 3D Cue Showroom */
  setShowroomCue(cueId: string): void {
    if (this.showroomCueId === cueId && this.showroomCueMesh) return;
    if (this.showroomCueMesh) {
      disposeObject3D(this.showroomCueMesh);
      this.showroomCueMesh = null;
    }
    this.showroomCueId = cueId;
    const def = getCueDef(cueId);
    this.showroomCueMesh = buildCueStick3D(cueId);
    // Center the 1.46m cue horizontally around local origin
    this.showroomCueMesh.position.x = 0.73;
    const wrapper = new THREE.Group();
    wrapper.add(this.showroomCueMesh);
    this.showroomCueMesh = wrapper;
    this.showroomGroup.add(wrapper);
    triggerCueEquipAnimation(this.showroomCueMesh);

    this.showroomAccentLight.color.set(def.accentColor);
    this.effects.prewarmForCueEffect(def.effectStyle);
  }

  /** Fires a live 3D flipbook + aura surge + signature strike sound right in the Cue Showroom */
  previewShowroomCueVfx(): void {
    this.audio.unlock();
    const def = getCueDef(this.showroomCueId || this.saveSnapshot.equippedCueId);
    this.showroomPreviewCharge = 1.0;
    triggerCueShotReaction(this.showroomCueMesh, 0.95);
    this.effects.triggerShowroomPreview(this.showroomOrigin, def.effectStyle);
    this.events.emit('audio:cuePreview', {
      cueEffect: def.effectStyle,
      rarity: def.rarity,
      power: 0.92,
    });
  }

  rotateShowroomCue(dx: number, dy: number): void {
    this.showroomAutoSpin = false;
    this.showroomYaw += dx * 0.0085;
    this.showroomPitch = Math.max(-0.55, Math.min(0.55, this.showroomPitch + dy * 0.006));
  }

  setShowroomCueZoom(zoom01: number): void {
    this.cameraCtrl.setCueShowroomZoom(zoom01);
  }

  rotateTablePreview(dx: number, dy: number): void {
    this.cameraCtrl.rotateTablePreview(dx, dy);
  }

  setScreenMode(screen: ActiveScreen): void {
    this.currentScreen = screen;
    if (screen === 'CUES') {
      this.showroomAutoSpin = true;
      this.setShowroomCue(this.showroomCueId || this.saveSnapshot.equippedCueId);
      this.cameraCtrl.setMode('SHOWROOM_CUE');
    } else if (screen === 'TABLES') {
      this.cameraCtrl.setMode('SHOWROOM_TABLE');
    } else if (screen === 'PLAYING') {
      this.syncPlayCamera();
    } else {
      this.cameraCtrl.setMode('MENU_ORBIT');
    }
  }

  /** Launch a new match (Quick Play, AI Match, Practice, or Tournament Round) in 8-Ball, 9-Ball, or 10-Ball */
  startMatch(options: {
    mode: GameMode;
    ruleSet?: PoolRuleSet;
    difficulty: AIDifficulty;
    opponentName?: string;
    tournamentRound?: number;
    practiceCueId?: string;
  }): void {
    this.audio.unlock();
    this.isReplaying = false;
    this.replayRestoreBalls = null;
    this.pendingAI = null;
    this.matchRewardClaimed = false;
    this.strikeSnapshot = null;
    this.cueStrikeAnim = 0;
    this.currentCueElevation = MIN_CUE_ELEVATION;
    this.spin = { side: 0, top: 0 };
    this.pullPower = 0;
    this.isDraggingCueBall = false;
    this.lastDragValid = true;
    this.pocketedOrder = [];
    this.callbacks.onPocketedOrderChange?.([]);
    this.preferredPlayCamera = 'TOP_VIEW';

    // Allow trying any cue (including locked Secret/Mythic/Legend cues) inside Practice Mode!
    this.practiceCueOverrideId = options.mode === 'practice' && options.practiceCueId ? options.practiceCueId : null;
    const playCueId = this.getActivePlayCueId();
    this.setEquippedCue(playCueId);

    const cueDef = getCueDef(playCueId);
    const cueLv = this.saveSnapshot.cueLevels[cueDef.id] ?? 1;
    const mult = getCueGameplayMultipliers(getCueStatsAtLevel(cueDef, cueLv));

    this.match.startMatch({
      mode: options.mode,
      ruleSet: options.ruleSet ?? '8ball',
      difficulty: options.difficulty,
      playerName: this.saveSnapshot.playerName,
      opponentName: options.opponentName,
      maxShotTimer: mult.shotClockSeconds,
      tournamentRound: options.tournamentRound,
    });

    this.aimAngle = 0; // Point straight down table at apex ball for break
    this.currentScreen = 'PLAYING';
    this.cameraCtrl.setMode('TOP_VIEW');
    this.events.emit('audio:rackLoad', {});
  }

  /** Live-update the background 3D menu table rack when switching between 8-Ball, 9-Ball, and 10-Ball */
  setMenuPreviewRuleSet(ruleSet: PoolRuleSet): void {
    if (this.currentScreen === 'PLAYING') return;
    this.match.enterMenu(2026, ruleSet);
  }

  rematch(): void {
    const s = this.match.getState();
    this.startMatch({
      mode: s.mode,
      ruleSet: s.ruleSet,
      difficulty: s.difficulty,
      opponentName: s.playerNames[1],
      tournamentRound: s.tournamentRound,
      practiceCueId: this.practiceCueOverrideId ?? undefined,
    });
  }

  returnToMenu(ruleSet?: PoolRuleSet): void {
    this.isReplaying = false;
    this.replayRestoreBalls = null;
    this.pendingAI = null;
    this.strikeSnapshot = null;
    this.cueStrikeAnim = 0;
    this.pullPower = 0;
    this.isDraggingCueBall = false;
    this.pocketedOrder = [];
    this.callbacks.onPocketedOrderChange?.([]);
    this.audio.updatePullCharge(0, 'gold');
    if (this.practiceCueOverrideId) {
      this.practiceCueOverrideId = null;
      this.setEquippedCue(this.saveSnapshot.equippedCueId);
    }
    this.currentScreen = 'MENU';
    this.match.enterMenu(2026, ruleSet);
    this.cameraCtrl.setMode('MENU_ORBIT');
  }

  getPocketedOrder(): readonly BallId[] {
    return this.pocketedOrder;
  }

  // =========================================================================
  // GAMEPLAY CONTROLS (CALLED BY TOUCH / UI LAYER)
  // =========================================================================
  rotateAim(deltaRadians: number): void {
    if (!this.match.canHumanShoot() || this.isReplaying) return;
    const sens = this.saveSnapshot.controls.aimSensitivity * (this.fineAim ? 0.24 : 1.0);
    this.aimAngle += deltaRadians * sens;
  }

  /** Micro-precision aim rotation driven 1:1 by the bottom machined Aim Wheel */
  rotateAimWheel(deltaRadians: number): void {
    if (!this.match.canHumanShoot() || this.isReplaying) return;
    const sens = this.saveSnapshot.controls.aimSensitivity * (this.fineAim ? 0.35 : 1.0);
    this.aimAngle += deltaRadians * sens;
  }

  setFineAim(enabled: boolean): void {
    this.fineAim = enabled;
  }

  getFineAim(): boolean {
    return this.fineAim;
  }

  setSpin(spin: SpinInput): void {
    const len = Math.hypot(spin.side, spin.top);
    const next = len > 1 ? { side: spin.side / len, top: spin.top / len } : { side: spin.side, top: spin.top };
    if (Math.hypot(next.side - this.spin.side, next.top - this.spin.top) > 0.12) {
      this.events.emit('audio:chalk', { intensity: 0.45 });
    }
    this.spin = next;
  }

  getSpin(): SpinInput {
    return this.spin;
  }

  setPullPower(power01: number): void {
    const cueDef = getCueDef(this.getActivePlayCueId());
    if (!this.match.canHumanShoot() || this.isReplaying) {
      this.pullPower = 0;
      this.audio.updatePullCharge(0, cueDef.effectStyle);
      return;
    }
    this.pullPower = Math.max(0, Math.min(1, power01));
    this.match.setShotPreparing(this.pullPower > 0.02);
    this.audio.updatePullCharge(this.pullPower, cueDef.effectStyle);
  }

  releaseShot(): boolean {
    const cueDef = getCueDef(this.getActivePlayCueId());
    if (!this.match.canHumanShoot() || this.isReplaying) {
      this.pullPower = 0;
      this.audio.updatePullCharge(0, cueDef.effectStyle);
      return false;
    }
    const power = this.pullPower;
    this.pullPower = 0;
    this.audio.updatePullCharge(0, cueDef.effectStyle);
    if (power < 0.05) {
      this.match.setShotPreparing(false);
      return false;
    }

    this.audio.unlock();
    const cueLv = this.saveSnapshot.cueLevels[cueDef.id] ?? 1;
    const mult = getCueGameplayMultipliers(getCueStatsAtLevel(cueDef, cueLv));

    // Lock strike origin at cue ball position BEFORE velocity moves it so the cue
    // executes a crisp physical follow-through and NEVER chases the ball through rails!
    const cueBall = this.physics.getBall(0);
    if (cueBall) {
      this.strikeSnapshot = {
        cueBallPos: { x: cueBall.x, z: cueBall.z },
        aimAngle: this.aimAngle,
        spin: { ...this.spin },
        startPullback: 0.036 + power * 0.25,
      };
    }

    this.cueStrikeAnim = 0.28;
    const ok = this.match.executeShot(
      { angle: this.aimAngle, power, spin: { ...this.spin } },
      {
        fromAI: false,
        powerScale: mult.powerScale,
        spinScale: mult.spinScale,
        cueEffect: cueDef.effectStyle,
      }
    );

    if (ok) {
      triggerCueShotReaction(this.activeCueMesh, power);
      // Reset spin gently after strike like real pool
      this.spin = { side: 0, top: 0 };
      this.isDraggingCueBall = false;
      this.aimVisuals.updatePlacementRing(false);
      // Stay rock-steady in overhead broadcast TOP_VIEW (like 8 Ball Pool), or follow in 3D AIM mode
      if (this.preferredPlayCamera !== 'TOP_VIEW') {
        this.cameraCtrl.setMode('SHOT_FOLLOW');
      }
    } else {
      this.strikeSnapshot = null;
      this.cueStrikeAnim = 0;
    }
    return ok;
  }

  getCameraMode(): CameraMode {
    return this.cameraCtrl.getMode();
  }

  setPlayCameraMode(mode: 'AIM' | 'TOP_VIEW' | 'FREE_VIEW'): CameraMode {
    if (this.currentScreen !== 'PLAYING') return this.cameraCtrl.getMode();
    if (mode === 'FREE_VIEW' && this.cameraCtrl.getMode() !== 'FREE_VIEW') {
      this.cameraCtrl.syncFreeViewToAim(this.aimAngle);
    }
    this.preferredPlayCamera = mode;
    this.cameraCtrl.setMode(mode);
    return this.cameraCtrl.getMode();
  }

  toggleCameraView(): CameraMode {
    if (this.currentScreen !== 'PLAYING') return this.cameraCtrl.getMode();
    const next: 'AIM' | 'TOP_VIEW' =
      this.preferredPlayCamera === 'TOP_VIEW' ? 'AIM' : 'TOP_VIEW';
    return this.setPlayCameraMode(next);
  }

  toggleFreeCameraView(): CameraMode {
    if (this.currentScreen !== 'PLAYING') return this.cameraCtrl.getMode();
    if (this.preferredPlayCamera === 'FREE_VIEW') {
      return this.setPlayCameraMode('TOP_VIEW');
    }
    return this.setPlayCameraMode('FREE_VIEW');
  }

  orbitFreeCamera(dx: number, dy: number): void {
    if (this.cameraCtrl.getMode() === 'FREE_VIEW') {
      this.cameraCtrl.orbitFreeView(dx, dy);
    }
  }

  setAimAngle(angle: number): void {
    if (!this.match.canHumanShoot() || this.isReplaying) return;
    this.aimAngle = angle;
  }

  getAimAngle(): number {
    return this.aimAngle;
  }

  /** Projects the white cue ball center into canvas client pixels for 1:1 radial aiming & drag hit-testing */
  getCueBallScreenPoint(): { x: number; y: number } | null {
    const cue = this.physics.getBall(0);
    if (!cue || cue.pocketed || cue.dropping) return null;
    const rect = this.canvas.getBoundingClientRect();
    this.projVec.set(cue.x, cue.y, cue.z).project(this.cameraCtrl.camera);
    if (this.projVec.z > 1) return null;
    return {
      x: rect.left + (this.projVec.x * 0.5 + 0.5) * rect.width,
      y: rect.top + (-this.projVec.y * 0.5 + 0.5) * rect.height,
    };
  }

  /** True whenever the player may directly drag the white cue ball (opening break behind head string or Ball-in-Hand) */
  canDragCueBall(): boolean {
    return this.currentScreen === 'PLAYING' && !this.isReplaying && this.match.canMoveCueBall();
  }

  /** Generous mobile touch hit-test around the white cue ball for instant drag-to-move */
  isScreenPointNearCueBall(clientX: number, clientY: number, radiusPx = 48): boolean {
    const pt = this.getCueBallScreenPoint();
    if (!pt) return false;
    return Math.hypot(clientX - pt.x, clientY - pt.y) <= radiusPx;
  }

  beginDirectCueBallDrag(): void {
    this.isDraggingCueBall = true;
    this.lastDragValid = true;
  }

  endDirectCueBallDrag(): void {
    this.isDraggingCueBall = false;
    this.lastDragValid = true;
  }

  /** Moves the white cue ball smoothly during opening break (behind head string) or Ball-in-Hand */
  dragCueBallToScreenPoint(clientX: number, clientY: number): boolean {
    if (!this.canDragCueBall()) return false;
    const pt = this.screenToFeltPoint(clientX, clientY);
    if (!pt) return false;
    const res = this.match.moveCueBallInPlace(pt);
    this.placementCandidate = res.clamped;
    this.lastDragValid = res.valid;
    const st = this.match.getState();
    this.aimVisuals.updatePlacementRing(true, res.clamped, res.valid, st.kitchenOnly);
    return res.valid;
  }

  /** Tap-to-aim in Top View: snaps aim vector smoothly toward tapped spot on the felt */
  aimAtScreenPoint(clientX: number, clientY: number): void {
    if (!this.match.canHumanShoot() || this.isReplaying) return;
    const pt = this.screenToFeltPoint(clientX, clientY);
    const cue = this.physics.getBall(0);
    if (!pt || !cue || cue.pocketed) return;
    const dx = pt.x - cue.x;
    const dz = pt.z - cue.z;
    if (Math.hypot(dx, dz) > 0.04) {
      this.aimAngle = Math.atan2(dz, dx);
    }
  }

  resetCamera(): void {
    this.cameraCtrl.resetCamera();
    if (this.currentScreen === 'PLAYING') {
      if (this.preferredPlayCamera === 'FREE_VIEW') {
        this.cameraCtrl.syncFreeViewToAim(this.aimAngle);
      }
      this.syncPlayCamera();
    }
  }

  adjustZoom(delta: number): void {
    this.cameraCtrl.adjustZoom(delta);
  }

  adjustAimElevation(dy: number): void {
    if (this.cameraCtrl.getMode() === 'AIM') {
      this.cameraCtrl.adjustAimElevation(dy);
    }
  }

  /** Raycast screen coordinates onto the felt plane for Ball-in-Hand / Practice ball dragging */
  screenToFeltPoint(clientX: number, clientY: number): Vec2 | null {
    const rect = this.canvas.getBoundingClientRect();
    const ndcX = ((clientX - rect.left) / rect.width) * 2 - 1;
    const ndcY = -((clientY - rect.top) / rect.height) * 2 + 1;
    this.raycaster.setFromCamera(new THREE.Vector2(ndcX, ndcY), this.cameraCtrl.camera);
    if (!this.raycaster.ray.intersectPlane(this.feltPlane, this.rayHit)) {
      return null;
    }
    return { x: this.rayHit.x, z: this.rayHit.z };
  }

  previewBallPlacement(clientX: number, clientY: number): boolean {
    const pt = this.screenToFeltPoint(clientX, clientY);
    if (!pt) return false;
    const st = this.match.getState();
    const kitchenOnly = st.mode === 'practice' ? false : st.kitchenOnly;
    const clamped = this.physics.table.clampPlacement(pt, kitchenOnly);
    this.placementCandidate = clamped;
    const valid = this.physics.table.isValidPlacement(
      clamped,
      this.physics.cloneBalls(),
      this.placementBallId,
      kitchenOnly
    );
    if (valid) {
      this.physics.placeBall(this.placementBallId, clamped.x, clamped.z);
    }
    this.aimVisuals.updatePlacementRing(true, clamped, valid, kitchenOnly);
    return valid;
  }

  confirmBallPlacement(): boolean {
    const ok = this.match.confirmBallPlacement(this.placementCandidate, this.placementBallId);
    if (ok) {
      this.aimVisuals.updatePlacementRing(false);
      this.syncPlayCamera();
      this.autoAimNearestLegalBall();
    }
    return ok;
  }

  beginPracticeBallPlace(): void {
    if (this.match.beginBallPlacement()) {
      this.placementBallId = 0;
      const cue = this.physics.getBall(0);
      this.placementCandidate = cue ? { x: cue.x, z: cue.z } : { x: -0.635, z: 0 };
      this.cameraCtrl.setMode('TOP_VIEW');
      this.aimVisuals.updatePlacementRing(true, this.placementCandidate, true, false);
    }
  }

  repeatLastShotPractice(): boolean {
    const ok = this.match.repeatLastShotInPractice();
    if (ok) {
      const rep = this.match.getLastReplay();
      if (rep) {
        this.aimAngle = rep.shot.angle;
        this.spin = { ...rep.shot.spin };
      }
      // Keep ball-return rack in sync with restored practice balls
      const stillPocketed = new Set<BallId>();
      for (const b of this.physics.getBalls()) {
        if (b.id !== 0 && (b.pocketed || b.dropping)) stillPocketed.add(b.id);
      }
      this.pocketedOrder = this.pocketedOrder.filter((id) => stillPocketed.has(id));
      this.callbacks.onPocketedOrderChange?.([...this.pocketedOrder]);
      this.syncPlayCamera();
    }
    return ok;
  }

  /** Optional cinematic replay of the previous shot */
  triggerReplayLastShot(): boolean {
    if (this.isReplaying || this.physics.hasMovingBalls()) return false;
    const rep = this.match.getLastReplay();
    if (!rep) return false;

    this.replayRestoreBalls = this.physics.cloneBalls();
    this.isReplaying = true;
    this.physics.setBalls(rep.ballsBefore);
    this.aimAngle = rep.shot.angle;
    this.physics.strikeCueBall(rep.shot, rep.powerScale, rep.spinScale, rep.cueEffect);
    this.cameraCtrl.setMode('REPLAY');
    this.callbacks.onCallout?.({
      title: 'Instant Replay',
      subtitle: 'Cinematic shot camera',
      tone: 'neutral',
    });
    return true;
  }

  private handleMatchStateChange(state: MatchState): void {
    this.callbacks.onMatchStateChange?.(state);

    if (state.phase === 'BALL_IN_HAND' && state.activeTurn === 0) {
      this.placementBallId = 0;
      const cue = this.physics.getBall(0);
      this.placementCandidate = cue ? { x: cue.x, z: cue.z } : { x: -0.635, z: 0 };
      this.cameraCtrl.setMode('TOP_VIEW');
      this.aimVisuals.updatePlacementRing(true, this.placementCandidate, true, state.kitchenOnly);
    } else if (state.phase === 'AIMING') {
      const cue = this.physics.getBall(0);
      if (state.ballInHand && cue && (state.activeTurn === 0 || state.mode === 'practice')) {
        this.aimVisuals.updatePlacementRing(true, { x: cue.x, z: cue.z }, true, state.kitchenOnly);
      } else {
        this.aimVisuals.updatePlacementRing(false);
      }
      if (this.saveSnapshot.controls.autoSwitchAimCamera && this.currentScreen === 'PLAYING') {
        this.syncPlayCamera();
      }
      this.autoAimNearestLegalBall();
      if (this.currentScreen === 'PLAYING' && (state.activeTurn === 0 || state.mode === 'practice')) {
        this.events.emit('audio:chalk', { intensity: 0.42 });
      }
    } else if (state.phase === 'AI_THINKING') {
      this.aimVisuals.updatePlacementRing(false);
      this.cameraCtrl.setMode('TOP_VIEW');
      this.startAITurn(state);
    } else if ((state.phase === 'VICTORY' || state.phase === 'DEFEAT') && !this.matchRewardClaimed) {
      this.matchRewardClaimed = true;
      this.aimVisuals.updatePlacementRing(false);
      this.cameraCtrl.setMode('MENU_ORBIT');
      this.callbacks.onMatchComplete?.({
        won: state.phase === 'VICTORY',
        mode: state.mode,
        difficulty: state.difficulty,
        ballsPotted: state.stats.ballsPotted[0],
        wonByEightBall: state.phase === 'VICTORY' && state.lastFoulReason === 'NONE',
      });
    }
  }

  private startAITurn(state: MatchState): void {
    const decision = this.ai.planShot({
      balls: this.physics.getBalls(),
      table: this.physics.table,
      difficulty: state.difficulty,
      aiGroup: state.groups[1],
      ruleSet: state.ruleSet,
      isBreakShot: state.isBreakShot,
      ballInHand: state.ballInHand,
      kitchenOnly: state.kitchenOnly,
    });

    if (decision.cuePlacement) {
      this.physics.placeBall(0, decision.cuePlacement.x, decision.cuePlacement.z);
    }

    this.pendingAI = decision;
    this.aiTimer = 0;
    this.aiStartAngle = this.aimAngle;
  }

  private autoAimNearestLegalBall(): void {
    const cue = this.physics.getBall(0);
    if (!cue || cue.pocketed) return;
    if (this.match.getState().isBreakShot) {
      this.aimAngle = 0;
      return;
    }
    const legal = this.match.getLegalTargetsForActive();
    let bestDist = Infinity;
    let bestAngle = this.aimAngle;
    for (const b of this.physics.getBalls()) {
      if (!legal.has(b.id) || b.pocketed || b.dropping) continue;
      const d = Math.hypot(b.x - cue.x, b.z - cue.z);
      if (d < bestDist) {
        bestDist = d;
        bestAngle = Math.atan2(b.z - cue.z, b.x - cue.x);
      }
    }
    this.aimAngle = bestAngle;
  }

  private syncPlayCamera(): void {
    const st = this.match.getState();
    if (st.phase === 'BALL_IN_HAND' || st.phase === 'AI_THINKING') {
      this.cameraCtrl.setMode('TOP_VIEW');
    } else if (st.phase === 'SIMULATING' || st.phase === 'SETTLING') {
      this.cameraCtrl.setMode(this.preferredPlayCamera === 'TOP_VIEW' ? 'TOP_VIEW' : 'SHOT_FOLLOW');
    } else {
      this.cameraCtrl.setMode(this.preferredPlayCamera);
    }
  }

  private syncTopBackdrop(): void {
    const wantBroadcastNavy =
      this.currentScreen === 'PLAYING' && this.cameraCtrl.getMode() === 'TOP_VIEW';
    if (wantBroadcastNavy === this.topBackdropActive) return;
    this.topBackdropActive = wantBroadcastNavy;
    if (wantBroadcastNavy) {
      this.roomGroup.visible = false;
      this.scene.background = new THREE.Color(0x0d1b3a);
      this.scene.fog = null;
    } else {
      this.roomGroup.visible = true;
      this.scene.background = this.storedRoomBg.clone();
      this.scene.fog = new THREE.FogExp2(this.storedFogColor.getHex(), 0.082);
    }
  }

  // =========================================================================
  // MAIN FRAME LOOP (Three.js r187 Timer + 240Hz Fixed Physics + Interpolated Render)
  // =========================================================================
  private tick(): void {
    this.timer.update();
    if (this.paused) return;

    const dt = Math.min(Math.max(this.timer.getDelta(), 0), 0.1);
    this.elapsedTime += dt;

    // FPS telemetry
    this.fpsFrames++;
    this.fpsAccum += dt;
    if (this.fpsAccum >= 0.5) {
      const fps = Math.round(this.fpsFrames / this.fpsAccum);
      this.callbacks.onFpsUpdate?.(fps);
      this.fpsFrames = 0;
      this.fpsAccum = 0;
    }

    // 1. Physics fixed-step integration
    const alpha = this.physics.update(dt);

    // Handle Replay completion cleanly
    if (this.isReplaying) {
      if (!this.physics.hasMovingBalls() && !this.physics.isShotActive()) {
        this.isReplaying = false;
        if (this.replayRestoreBalls) {
          this.physics.setBalls(this.replayRestoreBalls);
          this.replayRestoreBalls = null;
        }
        this.syncPlayCamera();
      }
    } else {
      // 2. Normal Match State Machine update
      this.match.update(dt);

      // 3. AI thinking & animated cue alignment
      if (this.pendingAI && this.match.getState().phase === 'AI_THINKING') {
        this.aiTimer += dt;
        const t = Math.min(1, this.aiTimer / Math.max(0.4, this.pendingAI.thinkDuration));
        const ease = 1 - Math.pow(1 - t, 3);
        const diff = Math.atan2(
          Math.sin(this.pendingAI.shot.angle - this.aiStartAngle),
          Math.cos(this.pendingAI.shot.angle - this.aiStartAngle)
        );
        this.aimAngle = this.aiStartAngle + diff * ease;
        // Animate AI pull-back during last 30% of think window
        this.pullPower = t > 0.72 ? ((t - 0.72) / 0.28) * this.pendingAI.shot.power : 0;

        if (this.aiTimer >= this.pendingAI.thinkDuration) {
          const decision = this.pendingAI;
          const cb = this.physics.getBall(0);
          if (cb) {
            this.strikeSnapshot = {
              cueBallPos: { x: cb.x, z: cb.z },
              aimAngle: decision.shot.angle,
              spin: { ...decision.shot.spin },
              startPullback: 0.036 + decision.shot.power * 0.25,
            };
          }
          this.pendingAI = null;
          this.pullPower = 0;
          this.cueStrikeAnim = 0.28;
          triggerCueShotReaction(this.activeCueMesh, decision.shot.power);
          this.match.executeShot(decision.shot, { fromAI: true });
          if (this.preferredPlayCamera !== 'TOP_VIEW') {
            this.cameraCtrl.setMode('SHOT_FOLLOW');
          }
        }
      }
    }

    // 4. Sync interpolated ball meshes
    const poses = this.physics.getInterpolatedPoses(alpha);
    this.ballRenderer.syncPoses(poses);

    // 5. Update 3D cue stick (collision-free elevation!) & aim guidelines + drag-ring pulse
    this.aimVisuals.update(dt);
    this.updateCueAndAim(dt);

    // 6. Animate Showroom cue & live cue VFX aura shaders / bolts / orbiting rings
    this.updateShowroomAndAccents(dt);

    // 7. Update Camera smoothly & automatically hide overhead lights whenever elevated
    const cuePose = poses.find((p) => p.id === 0);
    const cuePos: Vec2 = cuePose ? { x: cuePose.x, z: cuePose.z } : { x: -0.635, z: 0 };
    const actionFocus = this.computeActionFocus(cuePos);

    this.cameraCtrl.update(dt, {
      cuePos,
      aimAngle: this.aimAngle,
      actionFocus,
      cueShowroomOrigin: this.showroomOrigin,
    });

    if (this.overheadLamp) {
      this.overheadLamp.visible = !this.cameraCtrl.shouldHideOverheadLamp();
    }
    this.syncTopBackdrop();

    // 8. Feed cue-ball energy trail & update pooled flipbook/ribbon/bolt VFX with current camera pos
    this.effects.updateCueBallTrail(this.physics.getBall(0), dt);
    this.effects.update(dt, this.cameraCtrl.camera.position);

    // 9. Render scene
    this.renderer.render(this.scene, this.cameraCtrl.camera);
  }

  private updateCueAndAim(dt: number): void {
    const st = this.match.getState();
    const cueBall = this.physics.getBall(0);
    const cueDef = getCueDef(this.getActivePlayCueId());

    if (this.cueStrikeAnim > 0) {
      this.cueStrikeAnim = Math.max(0, this.cueStrikeAnim - dt);
      if (this.cueStrikeAnim <= 0) {
        this.strikeSnapshot = null;
      }
    }

    const showCueInMenu = this.currentScreen === 'MENU' || this.currentScreen === 'MATCH_SETUP';
    const isStrikeFollowThrough =
      this.currentScreen === 'PLAYING' && !this.isReplaying && this.cueStrikeAnim > 0 && this.strikeSnapshot !== null;
    const isAimingCue =
      this.currentScreen === 'PLAYING' &&
      !this.isReplaying &&
      cueBall !== undefined &&
      !cueBall.pocketed &&
      !cueBall.dropping &&
      (st.phase === 'AIMING' || st.phase === 'SHOT_PREP' || st.phase === 'AI_THINKING');

    if (showCueInMenu) {
      // Rest equipped cue artfully & collision-free across felt + front long rail
      const menuPose = getMenuCuePose();
      this.activeCuePivot.visible = true;
      this.activeCuePivot.position.copy(menuPose.tipPos);
      this.activeCuePivot.quaternion.copy(menuPose.quaternion);
      this.aimVisuals.hideAim();
      this.aimVisuals.updatePlacementRing(false);
      this.effects.updateCueChargeAura(dt, false, null, 0, cueDef.effectStyle);
      return;
    }

    if (!isStrikeFollowThrough && !isAimingCue) {
      this.activeCuePivot.visible = false;
      this.aimVisuals.hideAim();
      if (st.phase !== 'BALL_IN_HAND') {
        this.aimVisuals.updatePlacementRing(false);
      }
      this.effects.updateCueChargeAura(dt, false, null, 0, cueDef.effectStyle);
      return;
    }

    this.activeCuePivot.visible = true;

    const allBalls = this.physics.getBalls();
    let pose;
    if (isStrikeFollowThrough && this.strikeSnapshot) {
      // Crisp physical forward strike from strike-moment anchor (NEVER chases flying cue ball!)
      const totalDur = 0.28;
      const elapsed = totalDur - this.cueStrikeAnim;
      const thrustT = Math.min(1, elapsed / 0.068);
      const easeThrust = 1 - Math.pow(1 - thrustT, 3);
      const followThroughPb =
        this.strikeSnapshot.startPullback + (-0.024 - this.strikeSnapshot.startPullback) * easeThrust;

      pose = solveCuePose({
        cueBallPos: this.strikeSnapshot.cueBallPos,
        aimAngle: this.strikeSnapshot.aimAngle,
        pullback: followThroughPb,
        envelopePullback: this.strikeSnapshot.startPullback,
        spin: this.strikeSnapshot.spin,
        balls: allBalls,
        prevElevation: this.currentCueElevation,
        dt,
      });
    } else if (cueBall) {
      const pullback = 0.036 + this.pullPower * 0.25;
      pose = solveCuePose({
        cueBallPos: { x: cueBall.x, z: cueBall.z },
        aimAngle: this.aimAngle,
        pullback,
        envelopePullback: 0.286,
        spin: this.spin,
        balls: allBalls,
        prevElevation: this.currentCueElevation,
        dt,
      });
    }

    if (pose) {
      this.currentCueElevation = pose.elevation;
      this.activeCuePivot.position.copy(pose.tipPos);
      this.activeCuePivot.quaternion.copy(pose.quaternion);
    }

    // Render aim reticle & charge-up ground aura only when human is aiming
    const isHumanAiming =
      isAimingCue &&
      (st.phase === 'AIMING' || st.phase === 'SHOT_PREP') &&
      (st.activeTurn === 0 || st.mode === 'practice');

    if (isHumanAiming && cueBall) {
      const cueLv = this.saveSnapshot.cueLevels[cueDef.id] ?? 1;
      const mult = getCueGameplayMultipliers(getCueStatsAtLevel(cueDef, cueLv));
      const legal = this.match.getLegalTargetsForActive();
      const pred = predictAim(
        allBalls,
        this.physics.table,
        this.aimAngle,
        this.spin,
        mult.aimLengthFactor,
        legal
      );
      this.aimVisuals.updateAim(pred);

      // Show pulsing 4-arrow drag halo on opening break (before pulling back cue power!)
      if (st.ballInHand && this.pullPower < 0.02) {
        const ringPos =
          this.isDraggingCueBall && !this.lastDragValid
            ? this.placementCandidate
            : { x: cueBall.x, z: cueBall.z };
        this.aimVisuals.updatePlacementRing(
          true,
          ringPos,
          this.isDraggingCueBall ? this.lastDragValid : true,
          st.kitchenOnly
        );
      } else {
        this.aimVisuals.updatePlacementRing(false);
      }

      this.effects.updateCueChargeAura(
        dt,
        true,
        { x: cueBall.x, y: cueBall.y, z: cueBall.z },
        this.pullPower,
        cueDef.effectStyle
      );
    } else {
      this.aimVisuals.hideAim();
      if (st.phase !== 'BALL_IN_HAND') {
        this.aimVisuals.updatePlacementRing(false);
      }
      this.effects.updateCueChargeAura(dt, false, null, 0, cueDef.effectStyle);
    }
  }

  private updateShowroomAndAccents(dt: number): void {
    const quality = this.saveSnapshot.graphics.quality;

    if (this.showroomPreviewCharge > 0) {
      this.showroomPreviewCharge = Math.max(0, this.showroomPreviewCharge - dt * 1.15);
    }

    if (this.currentScreen === 'CUES' && this.showroomCueMesh) {
      if (this.showroomAutoSpin) {
        this.showroomYaw += dt * 0.42;
      }
      this.showroomCueMesh.rotation.set(this.showroomPitch, this.showroomYaw, 0.14);
      updateCueVisuals(
        this.showroomCueMesh,
        dt,
        this.elapsedTime,
        0.22 + this.showroomPreviewCharge * 0.78,
        quality
      );
    }

    if (this.activeCuePivot.visible && this.activeCueMesh) {
      updateCueVisuals(this.activeCueMesh, dt, this.elapsedTime, this.pullPower, quality);
    }
  }

  private computeActionFocus(fallback: Vec2): Vec2 {
    let sx = 0;
    let sz = 0;
    let wSum = 0;
    for (const b of this.physics.getBalls()) {
      if (b.pocketed || b.dropping || b.sleeping) continue;
      const spd = Math.hypot(b.vx, b.vz);
      const w = 0.2 + spd;
      sx += b.x * w;
      sz += b.z * w;
      wSum += w;
    }
    if (wSum > 0.01) {
      return { x: sx / wSum, z: sz / wSum };
    }
    return fallback;
  }

  dispose(): void {
    this.stop();
    window.removeEventListener('resize', this.handleResizeBound);
    document.removeEventListener('visibilitychange', this.handleVisibilityBound);
    this.timer.dispose();
    this.audio.dispose();
    this.ballRenderer.dispose();
    this.aimVisuals.dispose();
    this.effects.dispose();
    if (this.tableGroup) disposeObject3D(this.tableGroup);
    if (this.activeCueMesh) disposeObject3D(this.activeCueMesh);
    if (this.showroomCueMesh) disposeObject3D(this.showroomCueMesh);
    disposeObject3D(this.roomGroup);
    this.envTex.dispose();
    this.renderer.dispose();
  }
}
