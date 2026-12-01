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
import { BALL_RADIUS, TABLE_SURFACE_Y } from '../core/constants';
import { EventBus } from '../core/events';
import type {
  AIDifficulty,
  ActiveScreen,
  BallId,
  CameraMode,
  GameMode,
  MatchState,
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
import { buildCueStick3D } from './CueBuilder';
import { EffectsManager } from './EffectsManager';
import { disposeObject3D } from './ProceduralTextures';
import { buildClubRoom3D, buildPoolTable3D } from './TableBuilder';

export interface EngineCallbacks {
  onMatchStateChange?: (state: MatchState) => void;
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

  // Dedicated 3D Cue Showroom rig (elevated studio stage cleanly above room)
  private showroomOrigin = new THREE.Vector3(0, 6.0, 0);
  private showroomGroup = new THREE.Group();
  private showroomCueMesh: THREE.Group | null = null;
  private showroomCueId = '';
  private showroomYaw = 0.28;
  private showroomPitch = 0.14;
  private showroomAutoSpin = true;

  // Player aiming & interaction state
  private aimAngle = 0;
  private pullPower = 0;
  private cueStrikeAnim = 0; // > 0 while cue thrusts forward into ball
  private spin: SpinInput = { side: 0, top: 0 };
  private fineAim = false;
  private placementBallId: BallId = 0;
  private placementCandidate: Vec2 = { x: -0.635, z: 0 };
  private preferredPlayCamera: 'AIM' | 'TOP_VIEW' | 'FREE_VIEW' = 'AIM';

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

    // Cue Showroom studio light + mount
    this.showroomGroup.position.copy(this.showroomOrigin);
    const studioKey = new THREE.DirectionalLight(0xfff6e8, 2.4);
    studioKey.position.set(1.2, 1.8, 2.0);
    this.showroomGroup.add(studioKey);
    const studioRim = new THREE.DirectionalLight(0x9ec5ff, 1.1);
    studioRim.position.set(-1.5, -0.6, -1.5);
    this.showroomGroup.add(studioRim);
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

    if (tableChanged) this.applyTableCustomization(save.tableCustomization);
    if (cueChanged) this.setEquippedCue(save.equippedCueId);
    if (qualityChanged) this.applyQualityPreset(save.graphics.quality);
  }

  applyQualityPreset(preset: QualityPreset): void {
    const dpr = typeof window !== 'undefined' ? window.devicePixelRatio || 1 : 1;
    if (preset === 'performance') {
      this.currentPixelRatio = Math.min(dpr, 1.0);
      this.renderer.shadowMap.enabled = false;
      this.keyLight.castShadow = false;
      this.ballRenderer.setShadowsEnabled(false);
    } else if (preset === 'balanced') {
      this.currentPixelRatio = Math.min(dpr, 1.35);
      this.renderer.shadowMap.enabled = true;
      this.keyLight.castShadow = true;
      this.keyLight.shadow.mapSize.set(1024, 1024);
      this.keyLight.shadow.map?.dispose();
      this.keyLight.shadow.map = null;
      this.ballRenderer.setShadowsEnabled(true);
    } else {
      this.currentPixelRatio = Math.min(dpr, 1.65);
      this.renderer.shadowMap.enabled = true;
      this.keyLight.castShadow = true;
      this.keyLight.shadow.mapSize.set(2048, 2048);
      this.keyLight.shadow.map?.dispose();
      this.keyLight.shadow.map = null;
      this.ballRenderer.setShadowsEnabled(true);
    }

    this.effects.setQuality(preset);
    this.resize();
  }

  applyTableCustomization(custom: TableCustomization): void {
    if (this.tableGroup) {
      disposeObject3D(this.tableGroup);
      this.tableGroup = null;
      this.overheadLamp = null;
    }
    this.tableGroup = buildPoolTable3D(custom, this.physics.table);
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
    this.scene.background = new THREE.Color(lighting.roomBg);
    this.scene.fog = new THREE.FogExp2(lighting.fogColor, 0.082);
    this.scene.environmentIntensity = lighting.envIntensity;

    this.effects.applyTableTheme(tableDef);
  }

  setEquippedCue(cueId: string): void {
    if (this.activeCueId === cueId && this.activeCueMesh) return;
    if (this.activeCueMesh) {
      disposeObject3D(this.activeCueMesh);
      this.activeCueMesh = null;
    }
    this.activeCueId = cueId;
    this.activeCueMesh = buildCueStick3D(cueId);
    this.activeCuePivot.add(this.activeCueMesh);
  }

  /** Set which cue is currently displayed inside the interactive 3D Cue Showroom */
  setShowroomCue(cueId: string): void {
    if (this.showroomCueId === cueId && this.showroomCueMesh) return;
    if (this.showroomCueMesh) {
      disposeObject3D(this.showroomCueMesh);
      this.showroomCueMesh = null;
    }
    this.showroomCueId = cueId;
    this.showroomCueMesh = buildCueStick3D(cueId);
    // Center the 1.46m cue horizontally around local origin
    this.showroomCueMesh.position.x = 0.73;
    const wrapper = new THREE.Group();
    wrapper.add(this.showroomCueMesh);
    this.showroomCueMesh = wrapper;
    this.showroomGroup.add(wrapper);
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

  /** Launch a new match (Quick Play, AI Match, Practice, or Tournament Round) */
  startMatch(options: {
    mode: GameMode;
    difficulty: AIDifficulty;
    opponentName?: string;
    tournamentRound?: number;
  }): void {
    this.audio.unlock();
    this.isReplaying = false;
    this.replayRestoreBalls = null;
    this.pendingAI = null;
    this.matchRewardClaimed = false;
    this.spin = { side: 0, top: 0 };
    this.pullPower = 0;
    this.preferredPlayCamera = 'AIM';

    const cueDef = getCueDef(this.saveSnapshot.equippedCueId);
    const cueLv = this.saveSnapshot.cueLevels[cueDef.id] ?? 1;
    const mult = getCueGameplayMultipliers(getCueStatsAtLevel(cueDef, cueLv));

    this.match.startMatch({
      mode: options.mode,
      difficulty: options.difficulty,
      playerName: this.saveSnapshot.playerName,
      opponentName: options.opponentName,
      maxShotTimer: mult.shotClockSeconds,
      tournamentRound: options.tournamentRound,
    });

    this.aimAngle = 0; // Point straight down table at apex ball for break
    this.currentScreen = 'PLAYING';
    this.cameraCtrl.setMode('AIM');
  }

  rematch(): void {
    const s = this.match.getState();
    this.startMatch({
      mode: s.mode,
      difficulty: s.difficulty,
      opponentName: s.playerNames[1],
      tournamentRound: s.tournamentRound,
    });
  }

  returnToMenu(): void {
    this.isReplaying = false;
    this.replayRestoreBalls = null;
    this.pendingAI = null;
    this.currentScreen = 'MENU';
    this.match.enterMenu(2026);
    this.cameraCtrl.setMode('MENU_ORBIT');
  }

  // =========================================================================
  // GAMEPLAY CONTROLS (CALLED BY TOUCH / UI LAYER)
  // =========================================================================
  rotateAim(deltaRadians: number): void {
    if (!this.match.canHumanShoot() || this.isReplaying) return;
    const sens = this.saveSnapshot.controls.aimSensitivity * (this.fineAim ? 0.24 : 1.0);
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
    if (len > 1) {
      this.spin = { side: spin.side / len, top: spin.top / len };
    } else {
      this.spin = { side: spin.side, top: spin.top };
    }
  }

  getSpin(): SpinInput {
    return this.spin;
  }

  setPullPower(power01: number): void {
    if (!this.match.canHumanShoot() || this.isReplaying) {
      this.pullPower = 0;
      return;
    }
    this.pullPower = Math.max(0, Math.min(1, power01));
    this.match.setShotPreparing(this.pullPower > 0.02);
  }

  releaseShot(): boolean {
    if (!this.match.canHumanShoot() || this.isReplaying) {
      this.pullPower = 0;
      return false;
    }
    const power = this.pullPower;
    this.pullPower = 0;
    if (power < 0.05) {
      this.match.setShotPreparing(false);
      return false;
    }

    this.audio.unlock();
    const cueDef = getCueDef(this.saveSnapshot.equippedCueId);
    const cueLv = this.saveSnapshot.cueLevels[cueDef.id] ?? 1;
    const mult = getCueGameplayMultipliers(getCueStatsAtLevel(cueDef, cueLv));

    this.cueStrikeAnim = 0.22;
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
      // Reset spin gently after strike like real pool
      this.spin = { side: 0, top: 0 };
      this.cameraCtrl.setMode('SHOT_FOLLOW');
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
    const next: 'AIM' | 'TOP_VIEW' | 'FREE_VIEW' =
      this.preferredPlayCamera === 'AIM'
        ? 'TOP_VIEW'
        : this.preferredPlayCamera === 'TOP_VIEW'
          ? 'FREE_VIEW'
          : 'AIM';
    return this.setPlayCameraMode(next);
  }

  orbitFreeCamera(dx: number, dy: number): void {
    if (this.cameraCtrl.getMode() === 'FREE_VIEW') {
      this.cameraCtrl.orbitFreeView(dx, dy);
    }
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
    this.aimVisuals.updatePlacementRing(true, clamped, valid);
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
      this.aimVisuals.updatePlacementRing(true, this.placementCandidate, true);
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
      this.aimVisuals.updatePlacementRing(true, this.placementCandidate, true);
    } else if (state.phase === 'AIMING') {
      this.aimVisuals.updatePlacementRing(false);
      if (this.saveSnapshot.controls.autoSwitchAimCamera && this.currentScreen === 'PLAYING') {
        this.syncPlayCamera();
      }
      this.autoAimNearestLegalBall();
    } else if (state.phase === 'AI_THINKING') {
      this.aimVisuals.updatePlacementRing(false);
      this.cameraCtrl.setMode('TOP_VIEW');
      this.startAITurn(state);
    } else if ((state.phase === 'VICTORY' || state.phase === 'DEFEAT') && !this.matchRewardClaimed) {
      this.matchRewardClaimed = true;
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
      this.cameraCtrl.setMode('SHOT_FOLLOW');
    } else {
      this.cameraCtrl.setMode(this.preferredPlayCamera);
    }
  }

  // =========================================================================
  // MAIN FRAME LOOP (Three.js r187 Timer + 240Hz Fixed Physics + Interpolated Render)
  // =========================================================================
  private tick(): void {
    this.timer.update();
    if (this.paused) return;

    const dt = Math.min(Math.max(this.timer.getDelta(), 0), 0.1);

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
          this.pendingAI = null;
          this.pullPower = 0;
          this.cueStrikeAnim = 0.22;
          this.match.executeShot(decision.shot, { fromAI: true });
          this.cameraCtrl.setMode('SHOT_FOLLOW');
        }
      }
    }

    // 4. Sync interpolated ball meshes
    const poses = this.physics.getInterpolatedPoses(alpha);
    this.ballRenderer.syncPoses(poses);

    // 5. Update 3D cue stick & aim guidelines
    this.updateCueAndAim(dt);

    // 6. Animate Showroom cue & floating cue ring accents
    this.updateShowroomAndAccents(dt);

    // 7. Update pooled VFX
    this.effects.update(dt);

    // 8. Update Camera smoothly & automatically hide overhead lights whenever elevated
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

    // 9. Render scene
    this.renderer.render(this.scene, this.cameraCtrl.camera);
  }

  private updateCueAndAim(dt: number): void {
    const st = this.match.getState();
    const cueBall = this.physics.getBall(0);

    if (this.cueStrikeAnim > 0) {
      this.cueStrikeAnim = Math.max(0, this.cueStrikeAnim - dt);
    }

    const showCueInMenu = this.currentScreen === 'MENU' || this.currentScreen === 'MATCH_SETUP';
    const showCueInPlay =
      this.currentScreen === 'PLAYING' &&
      !this.isReplaying &&
      cueBall &&
      !cueBall.pocketed &&
      (st.phase === 'AIMING' ||
        st.phase === 'SHOT_PREP' ||
        st.phase === 'AI_THINKING' ||
        this.cueStrikeAnim > 0);

    if (showCueInMenu) {
      // Rest the equipped cue artfully along the side of the table in the Main Menu showcase
      this.activeCuePivot.visible = true;
      this.activeCuePivot.position.set(0.35, 0.068, 0.72);
      this.activeCuePivot.rotation.set(0, 0.06, -0.02);
      this.aimVisuals.hideAim();
      return;
    }

    if (!showCueInPlay || !cueBall) {
      this.activeCuePivot.visible = false;
      this.aimVisuals.hideAim();
      return;
    }

    this.activeCuePivot.visible = true;
    const pullback =
      this.cueStrikeAnim > 0
        ? -0.045 * (this.cueStrikeAnim / 0.22)
        : 0.036 + this.pullPower * 0.26;

    const dirX = Math.cos(this.aimAngle);
    const dirZ = Math.sin(this.aimAngle);

    // Offset cue tip subtly to visually reflect applied Spin (english/top/bottom)!
    const rightX = -dirZ;
    const rightZ = dirX;
    const spinOffsetSide = this.spin.side * BALL_RADIUS * 0.45;
    const spinOffsetTop = this.spin.top * BALL_RADIUS * 0.42;

    this.activeCuePivot.position.set(
      cueBall.x - dirX * (BALL_RADIUS + pullback) + rightX * spinOffsetSide,
      TABLE_SURFACE_Y + BALL_RADIUS + spinOffsetTop + 0.008,
      cueBall.z - dirZ * (BALL_RADIUS + pullback) + rightZ * spinOffsetSide
    );
    // Align cue's -X butt axis opposite to aim direction (+X points toward ball)
    this.activeCuePivot.rotation.set(0, -this.aimAngle, -0.055);

    // Render aim reticle only when human is aiming
    if (
      (st.phase === 'AIMING' || st.phase === 'SHOT_PREP') &&
      (st.activeTurn === 0 || st.mode === 'practice')
    ) {
      const cueDef = getCueDef(this.saveSnapshot.equippedCueId);
      const cueLv = this.saveSnapshot.cueLevels[cueDef.id] ?? 1;
      const mult = getCueGameplayMultipliers(getCueStatsAtLevel(cueDef, cueLv));
      const legal = this.match.getLegalTargetsForActive();
      const pred = predictAim(
        this.physics.getBalls(),
        this.physics.table,
        this.aimAngle,
        this.spin,
        mult.aimLengthFactor,
        legal
      );
      this.aimVisuals.updateAim(pred);
    } else {
      this.aimVisuals.hideAim();
    }
  }

  private updateShowroomAndAccents(dt: number): void {
    if (this.currentScreen === 'CUES' && this.showroomCueMesh) {
      if (this.showroomAutoSpin) {
        this.showroomYaw += dt * 0.45;
      }
      this.showroomCueMesh.rotation.set(this.showroomPitch, this.showroomYaw, 0.14);
    }

    // Subtle animated floating rings on mythic Voidwalker cue
    const animateOrbit = (obj: THREE.Object3D | null) => {
      if (!obj) return;
      obj.traverse((child) => {
        if (child.userData.orbitSpin) {
          child.rotation.x += dt * child.userData.orbitSpin;
        }
      });
    };
    animateOrbit(this.activeCueMesh);
    animateOrbit(this.showroomCueMesh);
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
