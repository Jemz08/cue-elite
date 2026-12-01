import * as THREE from 'three';
import { BALL_RADIUS, TABLE_HALF_LENGTH, TABLE_HALF_WIDTH } from '../core/constants';
import type { CameraMode, Vec2 } from '../core/types';

/**
 * Polished 3D billiards camera controller following camera-systems & game-feel skills:
 * - Frame-rate-independent exponential smoothing (`1 - exp(-rate * dt)`)
 * - Strict anti-clipping bounds (never passes through felt, rails, or room walls)
 * - Separated trauma shake offset composed last so follow never fights shake
 * - Supports MENU_ORBIT, AIM, OVERVIEW, SHOT_FOLLOW, REPLAY, SHOWROOM_CUE, SHOWROOM_TABLE
 */
export class CameraController {
  readonly camera: THREE.PerspectiveCamera;
  private mode: CameraMode = 'MENU_ORBIT';

  private currentPos = new THREE.Vector3(-2.1, 1.45, 1.9);
  private currentLook = new THREE.Vector3(0, 0.04, 0);
  private targetPos = new THREE.Vector3(-2.1, 1.45, 1.9);
  private targetLook = new THREE.Vector3(0, 0.04, 0);

  private orbitAngle = 0.65;
  private tablePreviewYaw = 0.6;
  private tablePreviewPitch = 0.52;
  private zoomLevel = 0.5; // 0 = close, 1 = wide
  private aimPitchOffset = 0;

  // Game-feel trauma shake (visual offset only)
  private trauma = 0;
  private shakeTime = 0;
  private shakeEnabled = true;

  // Showroom cue inspection target
  private cueShowroomCenter = new THREE.Vector3(0, 3.2, 0);
  private cueShowroomZoom = 0.5;

  constructor(aspect: number) {
    this.camera = new THREE.PerspectiveCamera(42, aspect, 0.06, 42);
    this.camera.position.copy(this.currentPos);
    this.camera.lookAt(this.currentLook);
  }

  setMode(mode: CameraMode, instant = false): void {
    this.mode = mode;
    if (instant) {
      this.currentPos.copy(this.targetPos);
      this.currentLook.copy(this.targetLook);
    }
  }

  getMode(): CameraMode {
    return this.mode;
  }

  setShakeEnabled(enabled: boolean): void {
    this.shakeEnabled = enabled;
    if (!enabled) this.trauma = 0;
  }

  addTrauma(amount: number): void {
    if (!this.shakeEnabled) return;
    this.trauma = Math.min(1, this.trauma + amount);
  }

  adjustZoom(delta: number): void {
    if (this.mode === 'SHOWROOM_CUE') {
      this.cueShowroomZoom = Math.max(0.15, Math.min(1.0, this.cueShowroomZoom + delta));
    } else {
      this.zoomLevel = Math.max(0.0, Math.min(1.0, this.zoomLevel + delta));
    }
  }

  setCueShowroomZoom(zoom01: number): void {
    this.cueShowroomZoom = Math.max(0.15, Math.min(1.0, zoom01));
  }

  getZoom(): number {
    return this.mode === 'SHOWROOM_CUE' ? this.cueShowroomZoom : this.zoomLevel;
  }

  rotateTablePreview(dx: number, dy: number): void {
    this.tablePreviewYaw -= dx * 0.008;
    this.tablePreviewPitch = Math.max(
      0.24,
      Math.min(1.18, this.tablePreviewPitch + dy * 0.006)
    );
  }

  adjustAimElevation(dy: number): void {
    this.aimPitchOffset = Math.max(-0.22, Math.min(0.42, this.aimPitchOffset + dy * 0.002));
  }

  resetCamera(): void {
    this.zoomLevel = 0.45;
    this.aimPitchOffset = 0;
    this.tablePreviewYaw = 0.6;
    this.tablePreviewPitch = 0.52;
    this.cueShowroomZoom = 0.5;
  }

  resize(aspect: number): void {
    this.camera.aspect = aspect;
    // Slightly widen FOV on narrow/portrait phones so the whole table remains cleanly framed
    this.camera.fov = aspect < 1.1 ? 52 : aspect < 1.55 ? 46 : 40;
    this.camera.updateProjectionMatrix();
  }

  update(
    dt: number,
    context: {
      cuePos: Vec2;
      aimAngle: number;
      actionFocus: Vec2;
      cueShowroomOrigin: THREE.Vector3;
    }
  ): void {
    const aspect = this.camera.aspect;
    const portraitBoost = aspect < 1.0 ? 1.48 : aspect < 1.4 ? 1.18 : 1.0;

    if (this.mode === 'MENU_ORBIT') {
      this.orbitAngle += dt * 0.14;
      const radius = 2.65 * portraitBoost;
      this.targetPos.set(
        Math.cos(this.orbitAngle) * radius,
        1.18 + Math.sin(this.orbitAngle * 0.7) * 0.14,
        Math.sin(this.orbitAngle) * radius
      );
      this.targetLook.set(0.08, 0.02, 0);
    } else if (this.mode === 'AIM') {
      const dirX = Math.cos(context.aimAngle);
      const dirZ = Math.sin(context.aimAngle);
      const dist = (1.18 + this.zoomLevel * 1.15) * (aspect < 1.0 ? 1.15 : 1.0);
      const height = 0.44 + this.zoomLevel * 0.58 + this.aimPitchOffset;

      let px = context.cuePos.x - dirX * dist;
      let pz = context.cuePos.z - dirZ * dist;
      const py = Math.max(0.24, height);

      // Keep camera safely inside room walls and well above table rails
      px = Math.max(-5.2, Math.min(5.2, px));
      pz = Math.max(-4.5, Math.min(4.5, pz));

      this.targetPos.set(px, py, pz);
      this.targetLook.set(
        context.cuePos.x + dirX * 0.55,
        BALL_RADIUS * 1.15,
        context.cuePos.z + dirZ * 0.55
      );
    } else if (this.mode === 'OVERVIEW') {
      const height = (2.15 + this.zoomLevel * 0.85) * portraitBoost;
      const zTilt = aspect < 1.0 ? 0.55 : 0.72;
      this.targetPos.set(0, height, zTilt);
      this.targetLook.set(0, 0, 0);
    } else if (this.mode === 'SHOT_FOLLOW') {
      const clampedX = Math.max(-TABLE_HALF_LENGTH * 0.55, Math.min(TABLE_HALF_LENGTH * 0.55, context.actionFocus.x));
      const clampedZ = Math.max(-TABLE_HALF_WIDTH * 0.55, Math.min(TABLE_HALF_WIDTH * 0.55, context.actionFocus.z));
      const height = (1.55 + this.zoomLevel * 0.45) * portraitBoost;
      this.targetPos.set(clampedX * 0.55, height, 1.55 * portraitBoost + clampedZ * 0.35);
      this.targetLook.set(clampedX * 0.65, 0.02, clampedZ * 0.45);
    } else if (this.mode === 'REPLAY') {
      // Low dramatic ringside broadcast angle tracking the shot action
      const dirX = Math.cos(context.aimAngle + 0.65);
      const dirZ = Math.sin(context.aimAngle + 0.65);
      this.targetPos.set(
        context.actionFocus.x - dirX * 1.45,
        0.52,
        context.actionFocus.z - dirZ * 1.45
      );
      this.targetLook.set(context.actionFocus.x, 0.03, context.actionFocus.z);
    } else if (this.mode === 'SHOWROOM_TABLE') {
      const r = (2.45 + this.zoomLevel * 1.1) * portraitBoost;
      const horiz = Math.cos(this.tablePreviewPitch) * r;
      const y = Math.max(0.42, Math.sin(this.tablePreviewPitch) * r);
      this.targetPos.set(
        Math.cos(this.tablePreviewYaw) * horiz,
        y,
        Math.sin(this.tablePreviewYaw) * horiz
      );
      this.targetLook.set(0, -0.08, 0);
    } else if (this.mode === 'SHOWROOM_CUE') {
      this.cueShowroomCenter.copy(context.cueShowroomOrigin);
      const dist = (0.55 + this.cueShowroomZoom * 1.1) * (aspect < 1.0 ? 1.25 : 1.0);
      this.targetPos.set(
        this.cueShowroomCenter.x,
        this.cueShowroomCenter.y + 0.14,
        this.cueShowroomCenter.z + dist
      );
      this.targetLook.set(
        this.cueShowroomCenter.x,
        this.cueShowroomCenter.y - 0.02,
        this.cueShowroomCenter.z
      );
    }

    // Frame-rate-independent exponential smoothing (never fixed lerp!)
    const rate = this.mode === 'AIM' ? 8.5 : this.mode === 'SHOWROOM_CUE' ? 10 : 5.5;
    const t = 1 - Math.exp(-rate * dt);
    this.currentPos.lerp(this.targetPos, t);
    this.currentLook.lerp(this.targetLook, t);

    // Apply decaying trauma shake strictly on top of smooth follow
    let sx = 0;
    let sy = 0;
    if (this.trauma > 0.001) {
      this.trauma = Math.max(0, this.trauma - 2.4 * dt);
      const shake = this.trauma * this.trauma;
      this.shakeTime += dt * 42;
      sx = Math.sin(this.shakeTime * 1.7) * 0.025 * shake;
      sy = Math.cos(this.shakeTime * 2.3) * 0.02 * shake;
    }

    this.camera.position.set(
      this.currentPos.x + sx,
      Math.max(0.18, this.currentPos.y + sy),
      this.currentPos.z
    );
    this.camera.lookAt(this.currentLook);
  }
}
