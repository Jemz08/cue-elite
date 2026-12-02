import type { ActiveScreen } from '../core/types';
import type { SceneEngine } from '../render/SceneEngine';

/**
 * Multi-touch & desktop pointer gesture controller for the 3D canvas.
 * Conflict-free routing across:
 * - AIM: horizontal drag rotates aim smoothly, vertical drag adjusts elevation
 * - TOP_VIEW: drag rotates aim smoothly, quick tap on felt snaps aim toward tapped target!
 * - FREE_VIEW: drag orbits 360° & tilts camera freely while aim stays locked!
 * - BALL_IN_HAND: drag positions cue ball on felt
 * - Two-finger pinch / mouse wheel: zooms camera in any mode
 */
export class TouchInputController {
  private canvas: HTMLCanvasElement;
  private engine: SceneEngine;
  private getScreen: () => ActiveScreen;

  private activePointers = new Map<number, { x: number; y: number }>();
  private pointerStart = new Map<number, { x: number; y: number; moved: number }>();
  private lastPinchDist = 0;
  private isDraggingPlacement = false;
  private isDraggingDirectCueBall = false;

  private onPointerDownBound: (e: PointerEvent) => void;
  private onPointerMoveBound: (e: PointerEvent) => void;
  private onPointerUpBound: (e: PointerEvent) => void;
  private onWheelBound: (e: WheelEvent) => void;
  private onKeyDownBound: (e: KeyboardEvent) => void;

  constructor(
    canvas: HTMLCanvasElement,
    engine: SceneEngine,
    getScreen: () => ActiveScreen
  ) {
    this.canvas = canvas;
    this.engine = engine;
    this.getScreen = getScreen;

    this.onPointerDownBound = (e) => this.handlePointerDown(e);
    this.onPointerMoveBound = (e) => this.handlePointerMove(e);
    this.onPointerUpBound = (e) => this.handlePointerUp(e);
    this.onWheelBound = (e) => this.handleWheel(e);
    this.onKeyDownBound = (e) => this.handleKeyDown(e);

    canvas.addEventListener('pointerdown', this.onPointerDownBound);
    window.addEventListener('pointermove', this.onPointerMoveBound);
    window.addEventListener('pointerup', this.onPointerUpBound);
    window.addEventListener('pointercancel', this.onPointerUpBound);
    canvas.addEventListener('wheel', this.onWheelBound, { passive: false });
    window.addEventListener('keydown', this.onKeyDownBound);
  }

  private handlePointerDown(e: PointerEvent): void {
    this.engine.audio.unlock();
    this.canvas.setPointerCapture?.(e.pointerId);
    this.activePointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    this.pointerStart.set(e.pointerId, { x: e.clientX, y: e.clientY, moved: 0 });

    if (this.activePointers.size === 2) {
      this.lastPinchDist = this.computePinchDistance();
      this.isDraggingPlacement = false;
      if (this.isDraggingDirectCueBall) {
        this.isDraggingDirectCueBall = false;
        this.engine.endDirectCueBallDrag();
      }
      return;
    }

    const screen = this.getScreen();
    if (screen === 'PLAYING') {
      const phase = this.engine.match.getState().phase;
      if (phase === 'BALL_IN_HAND') {
        this.isDraggingPlacement = true;
        this.engine.previewBallPlacement(e.clientX, e.clientY);
      } else if (
        this.engine.canDragCueBall() &&
        this.engine.isScreenPointNearCueBall(e.clientX, e.clientY, 50)
      ) {
        // Direct 1:1 white cue-ball dragging at the start of every rack (behind head string) or free practice!
        this.isDraggingDirectCueBall = true;
        this.engine.beginDirectCueBallDrag();
        this.engine.dragCueBallToScreenPoint(e.clientX, e.clientY);
      }
    }
  }

  private handlePointerMove(e: PointerEvent): void {
    const prev = this.activePointers.get(e.pointerId);
    if (!prev) return;

    const prevX = prev.x;
    const prevY = prev.y;
    const dx = e.clientX - prevX;
    const dy = e.clientY - prevY;
    prev.x = e.clientX;
    prev.y = e.clientY;

    const startRec = this.pointerStart.get(e.pointerId);
    if (startRec) {
      startRec.moved += Math.hypot(dx, dy);
    }

    // Two-finger pinch zoom across gameplay & showrooms
    if (this.activePointers.size === 2) {
      const dist = this.computePinchDistance();
      if (this.lastPinchDist > 0) {
        const delta = (this.lastPinchDist - dist) * 0.0032;
        this.engine.adjustZoom(delta);
      }
      this.lastPinchDist = dist;
      return;
    }

    const screen = this.getScreen();
    if (screen === 'CUES') {
      this.engine.rotateShowroomCue(dx, dy);
      return;
    }

    if (screen === 'TABLES') {
      this.engine.rotateTablePreview(dx, dy);
      return;
    }

    if (screen === 'PLAYING') {
      const phase = this.engine.match.getState().phase;
      if (phase === 'BALL_IN_HAND' && this.isDraggingPlacement) {
        this.engine.previewBallPlacement(e.clientX, e.clientY);
        return;
      }

      if (this.isDraggingDirectCueBall) {
        this.engine.dragCueBallToScreenPoint(e.clientX, e.clientY);
        return;
      }

      const camMode = this.engine.getCameraMode();

      // FREE VIEW: drag freely orbits 360° and tilts camera without disturbing locked aim!
      if (camMode === 'FREE_VIEW') {
        this.engine.orbitFreeCamera(dx, dy);
        return;
      }

      if (phase === 'AIMING' || phase === 'SHOT_PREP') {
        if (camMode === 'TOP_VIEW') {
          // 1:1 Radial pivot rotation centered on the white cue ball (classic 8 Ball Pool precision!)
          const cuePt = this.engine.getCueBallScreenPoint();
          const distFromCue = cuePt ? Math.hypot(e.clientX - cuePt.x, e.clientY - cuePt.y) : 0;
          if (cuePt && distFromCue > 28) {
            const a0 = Math.atan2(prevY - cuePt.y, prevX - cuePt.x);
            const a1 = Math.atan2(e.clientY - cuePt.y, e.clientX - cuePt.x);
            const dAngle = Math.atan2(Math.sin(a1 - a0), Math.cos(a1 - a0));
            this.engine.rotateAim(dAngle);
          } else {
            this.engine.rotateAim(dx * 0.0042);
          }
        } else {
          // Behind-cue AIM view: horizontal drag aims, strong vertical drag tilts camera pitch
          const radPerPx = 0.0046;
          this.engine.rotateAim(dx * radPerPx);
          if (Math.abs(dy) > Math.abs(dx) * 1.45) {
            this.engine.adjustAimElevation(dy * 0.45);
          }
        }
      }
    }
  }

  private handlePointerUp(e: PointerEvent): void {
    const startRec = this.pointerStart.get(e.pointerId);
    const wasDraggingCueBall = this.isDraggingDirectCueBall;
    const wasDraggingPlacement = this.isDraggingPlacement;
    this.activePointers.delete(e.pointerId);
    this.pointerStart.delete(e.pointerId);

    if (wasDraggingCueBall && this.activePointers.size === 0) {
      this.isDraggingDirectCueBall = false;
      this.engine.endDirectCueBallDrag();
    }

    // Quick single tap in TOP_VIEW snaps aim directly toward the tapped felt spot / ball
    // (skip if the user was tapping/dragging the white cue ball itself!)
    if (
      !wasDraggingCueBall &&
      !wasDraggingPlacement &&
      startRec &&
      startRec.moved < 7 &&
      this.activePointers.size === 0 &&
      this.getScreen() === 'PLAYING' &&
      this.engine.getCameraMode() === 'TOP_VIEW' &&
      !this.engine.isScreenPointNearCueBall(e.clientX, e.clientY, 40)
    ) {
      this.engine.aimAtScreenPoint(e.clientX, e.clientY);
    }

    if (this.activePointers.size < 2) {
      this.lastPinchDist = 0;
    }
    if (this.activePointers.size === 0) {
      this.isDraggingPlacement = false;
    }
  }

  private handleWheel(e: WheelEvent): void {
    e.preventDefault();
    this.engine.adjustZoom(e.deltaY * 0.0008);
  }

  private handleKeyDown(e: KeyboardEvent): void {
    if (this.getScreen() !== 'PLAYING') return;
    if (e.key === 'ArrowLeft') {
      this.engine.rotateAim(-0.018);
    } else if (e.key === 'ArrowRight') {
      this.engine.rotateAim(0.018);
    } else if (e.key === 'c' || e.key === 'C') {
      this.engine.toggleCameraView();
    } else if (e.key === 'r' || e.key === 'R') {
      this.engine.resetCamera();
    }
  }

  private computePinchDistance(): number {
    const pts = Array.from(this.activePointers.values());
    if (pts.length < 2) return 0;
    return Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y);
  }

  dispose(): void {
    this.canvas.removeEventListener('pointerdown', this.onPointerDownBound);
    window.removeEventListener('pointermove', this.onPointerMoveBound);
    window.removeEventListener('pointerup', this.onPointerUpBound);
    window.removeEventListener('pointercancel', this.onPointerUpBound);
    this.canvas.removeEventListener('wheel', this.onWheelBound);
    window.removeEventListener('keydown', this.onKeyDownBound);
    this.activePointers.clear();
    this.pointerStart.clear();
  }
}
