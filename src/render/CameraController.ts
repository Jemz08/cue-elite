import * as THREE from 'three';
import { BALL_RADIUS, TABLE_HALF_LENGTH, TABLE_HALF_WIDTH } from '../core/constants';
import type { CameraMode, Vec2 } from '../core/types';

/**
 * Polished 3D billiards camera controller following camera-systems & game-feel skills:
 * - Frame-rate-independent exponential smoothing (`1 - exp(-rate * dt)`)
 * - Strict anti-clipping bounds (never passes through felt, rails, or room walls)
 * - Dedicated AIM, TOP_VIEW (true overhead broadcast view), and FREE_VIEW (360° orbit while aiming)
 * - Automatic overhead-lamp hiding signal whenever camera is elevated so lights never block the view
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
  private zoomLevel = 0.45; // 0 = close, 1 = wide
  private aimPitchOffset = 0;

  // Free-view inspection camera while aiming (360° yaw + rail-to-overhead pitch)
  private freeYaw = 0.65;
  private freePitch = 0.56;
  private freeZoom = 0.42;

  // Game-feel trauma shake (visual offset only)
  private trauma = 0;
  private shakeTime = 0;
  private shakeEnabled = true;

  // Showroom cue inspection target
  private cueShowroomCenter = new THREE.Vector3(0, 6.0, 0);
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

  /** Sync Free View starting angle cleanly to the current aim angle so there is no jarring snap */
  syncFreeViewToAim(aimAngle: number): void {
    this.freeYaw = aimAngle + Math.PI;
    this.freePitch = 0.48;
    this.freeZoom = 0.38;
  }

  getMode(): CameraMode {
    return this.mode;
  }

  /** Returns true whenever the overhead lamp fixture would obstruct the camera's sightline */
  shouldHideOverheadLamp(): boolean {
    if (
      this.mode === 'TOP_VIEW' ||
      this.mode === 'OVERVIEW' ||
      this.mode === 'SHOT_FOLLOW' ||
      this.mode === 'FREE_VIEW'
    ) {
      return true;
    }
    return this.currentPos.y > 0.92;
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
    } else if (this.mode === 'FREE_VIEW') {
      this.freeZoom = Math.max(0.0, Math.min(1.0, this.freeZoom + delta));
    } else {
      this.zoomLevel = Math.max(0.0, Math.min(1.0, this.zoomLevel + delta));
    }
  }

  setCueShowroomZoom(zoom01: number): void {
    this.cueShowroomZoom = Math.max(0.15, Math.min(1.0, zoom01));
  }

  getZoom(): number {
    if (this.mode === 'SHOWROOM_CUE') return this.cueShowroomZoom;
    if (this.mode === 'FREE_VIEW') return this.freeZoom;
    return this.zoomLevel;
  }

  orbitFreeView(dx: number, dy: number): void {
    this.freeYaw += dx * 0.0068;
    // Allow orbiting smoothly from low rail-eye sightline (0.14 rad) up to near-vertical top view (1.46 rad)
    this.freePitch = Math.max(0.14, Math.min(1.46, this.freePitch + dy * 0.0055));
  }

  rotateTablePreview(dx: number, dy: number): void {
    this.tablePreviewYaw -= dx * 0.008;
    this.tablePreviewPitch = Math.max(
      0.24,
      Math.min(1.22, this.tablePreviewPitch + dy * 0.006)
    );
  }

  adjustAimElevation(dy: number): void {
    this.aimPitchOffset = Math.max(-0.18, Math.min(0.42, this.aimPitchOffset + dy * 0.002));
  }

  resetCamera(): void {
    this.zoomLevel = 0.42;
    this.aimPitchOffset = 0;
    this.tablePreviewYaw = 0.6;
    this.tablePreviewPitch = 0.52;
    this.freePitch = 0.52;
    this.freeZoom = 0.42;
    this.cueShowroomZoom = 0.5;
  }

  resize(aspect: number): void {
    this.camera.aspect = aspect;
    // Landscape phones (~1.9-2.2 aspect) get crisp 40-42° broadcast FOV; narrower gets slightly wider
    this.camera.fov = aspect < 1.1 ? 52 : aspect < 1.55 ? 45 : 40;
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
    const aspect = Math.max(0.45, this.camera.aspect);
    const portraitBoost = aspect < 1.0 ? 1.52 : aspect < 1.45 ? 1.15 : 1.0;

    if (this.mode === 'MENU_ORBIT') {
      this.orbitAngle += dt * 0.14;
      const radius = 2.55 * portraitBoost;
      this.targetPos.set(
        Math.cos(this.orbitAngle) * radius,
        1.08 + Math.sin(this.orbitAngle * 0.7) * 0.1,
        Math.sin(this.orbitAngle) * radius
      );
      this.targetLook.set(0.08, 0.0, 0);
    } else if (this.mode === 'AIM') {
      const dirX = Math.cos(context.aimAngle);
      const dirZ = Math.sin(context.aimAngle);
      const dist = (1.12 + this.zoomLevel * 1.08) * (aspect < 1.0 ? 1.15 : 1.0);
      const height = 0.4 + this.zoomLevel * 0.54 + this.aimPitchOffset;

      let px = context.cuePos.x - dirX * dist;
      let pz = context.cuePos.z - dirZ * dist;
      const py = Math.max(0.22, height);

      px = Math.max(-5.2, Math.min(5.2, px));
      pz = Math.max(-4.5, Math.min(4.5, pz));

      this.targetPos.set(px, py, pz);
      this.targetLook.set(
        context.cuePos.x + dirX * 0.55,
        BALL_RADIUS * 1.15,
        context.cuePos.z + dirZ * 0.55
      );
    } else if (this.mode === 'TOP_VIEW') {
      // Exact broadcast overhead Top View framed cleanly between top scoreboard, left power bar, and right ball rail!
      const vFovRad = THREE.MathUtils.degToRad(this.camera.fov);
      const hFovRad = 2 * Math.atan(Math.tan(vFovRad / 2) * aspect);
      // Leave clean breathing room on left/right (power slider + ball return rack) & top (scoreboard bar)
      const neededHeightX = 1.72 / Math.tan(hFovRad / 2);
      const neededHeightZ = 1.04 / Math.tan(vFovRad / 2);
      const fitHeight = Math.max(neededHeightX, neededHeightZ) * 1.06;
      const zoomScale = 0.84 + this.zoomLevel * 0.36;
      const height = Math.max(1.82, fitHeight * zoomScale);

      // Shift look target slightly toward -Z so the table sits comfortably below the top broadcast header!
      this.targetPos.set(0, height, -0.055);
      this.targetLook.set(0, 0, -0.075);
    } else if (this.mode === 'FREE_VIEW') {
      // 360° Free Orbit Camera centered gently between cue ball and table center for complete tactical inspection
      const pivotX = context.cuePos.x * 0.35;
      const pivotZ = context.cuePos.z * 0.35;
      const r = (1.25 + this.freeZoom * 2.15) * (aspect < 1.0 ? 1.25 : 1.0);
      const horiz = Math.cos(this.freePitch) * r;
      const y = Math.max(0.2, Math.sin(this.freePitch) * r);

      const px = Math.max(-5.3, Math.min(5.3, pivotX + Math.cos(this.freeYaw) * horiz));
      const pz = Math.max(-4.6, Math.min(4.6, pivotZ + Math.sin(this.freeYaw) * horiz));

      this.targetPos.set(px, y, pz);
      this.targetLook.set(pivotX, BALL_RADIUS, pivotZ);
    } else if (this.mode === 'OVERVIEW') {
      const height = (2.1 + this.zoomLevel * 0.75) * portraitBoost;
      const zTilt = aspect < 1.0 ? 0.45 : 0.62;
      this.targetPos.set(0, height, zTilt);
      this.targetLook.set(0, 0, 0);
    } else if (this.mode === 'SHOT_FOLLOW') {
      const clampedX = Math.max(
        -TABLE_HALF_LENGTH * 0.55,
        Math.min(TABLE_HALF_LENGTH * 0.55, context.actionFocus.x)
      );
      const clampedZ = Math.max(
        -TABLE_HALF_WIDTH * 0.55,
        Math.min(TABLE_HALF_WIDTH * 0.55, context.actionFocus.z)
      );
      const height = (1.58 + this.zoomLevel * 0.42) * portraitBoost;
      this.targetPos.set(clampedX * 0.5, height, 1.48 * portraitBoost + clampedZ * 0.32);
      this.targetLook.set(clampedX * 0.6, 0.02, clampedZ * 0.42);
    } else if (this.mode === 'REPLAY') {
      const dirX = Math.cos(context.aimAngle + 0.65);
      const dirZ = Math.sin(context.aimAngle + 0.65);
      this.targetPos.set(
        context.actionFocus.x - dirX * 1.45,
        0.52,
        context.actionFocus.z - dirZ * 1.45
      );
      this.targetLook.set(context.actionFocus.x, 0.03, context.actionFocus.z);
    } else if (this.mode === 'SHOWROOM_TABLE') {
      const r = (2.35 + this.zoomLevel * 1.1) * portraitBoost;
      const horiz = Math.cos(this.tablePreviewPitch) * r;
      const y = Math.max(0.36, Math.sin(this.tablePreviewPitch) * r);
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

    const rate =
      this.mode === 'AIM' || this.mode === 'FREE_VIEW'
        ? 9.5
        : this.mode === 'SHOWROOM_CUE'
          ? 10
          : 6.2;
    const t = 1 - Math.exp(-rate * dt);
    this.currentPos.lerp(this.targetPos, t);
    this.currentLook.lerp(this.targetLook, t);

    let sx = 0;
    let sy = 0;
    if (this.trauma > 0.001) {
      this.trauma = Math.max(0, this.trauma - 2.4 * dt);
      const shake = this.trauma * this.trauma;
      this.shakeTime += dt * 42;
      sx = Math.sin(this.shakeTime * 1.7) * 0.024 * shake;
      sy = Math.cos(this.shakeTime * 2.3) * 0.018 * shake;
    }

    this.camera.position.set(
      this.currentPos.x + sx,
      Math.max(0.18, this.currentPos.y + sy),
      this.currentPos.z
    );
    this.camera.lookAt(this.currentLook);
  }
}
