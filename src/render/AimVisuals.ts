import * as THREE from 'three';
import { BALL_RADIUS, TABLE_SURFACE_Y } from '../core/constants';
import type { Vec2 } from '../core/types';
import type { AimPrediction } from '../physics/AimPredictor';

/**
 * Clean, high-readability tournament aim reticle:
 * - Main cue-to-ghost line
 * - Ghost ball contact ring
 * - Predicted target ball path
 * - Predicted cue ball deflection line
 * - Ball-in-hand placement ring (valid brass/emerald vs invalid crimson)
 */
export class AimVisuals {
  readonly group = new THREE.Group();

  private mainLine: THREE.Line;
  private targetLine: THREE.Line;
  private deflectLine: THREE.Line;
  private ghostRing: THREE.Mesh;
  private placementRing: THREE.Mesh;
  private illegalCrossA: THREE.Mesh;
  private illegalCrossB: THREE.Mesh;

  private mainMat: THREE.LineBasicMaterial;
  private targetMat: THREE.LineBasicMaterial;
  private deflectMat: THREE.LineBasicMaterial;
  private ghostMat: THREE.MeshBasicMaterial;
  private placementMat: THREE.MeshBasicMaterial;
  private illegalMat: THREE.MeshBasicMaterial;

  private lineY = TABLE_SURFACE_Y + BALL_RADIUS * 0.42;

  constructor() {
    this.group.name = 'AimVisuals';

    this.mainMat = new THREE.LineBasicMaterial({
      color: 0xf4f0e6,
      transparent: true,
      opacity: 0.82,
      depthWrite: false,
    });
    this.targetMat = new THREE.LineBasicMaterial({
      color: 0xd4af6a,
      transparent: true,
      opacity: 0.9,
      depthWrite: false,
    });
    this.deflectMat = new THREE.LineBasicMaterial({
      color: 0xcbd5e1,
      transparent: true,
      opacity: 0.55,
      depthWrite: false,
    });

    this.mainLine = new THREE.Line(this.makeTwoPointGeo(), this.mainMat);
    this.targetLine = new THREE.Line(this.makeTwoPointGeo(), this.targetMat);
    this.deflectLine = new THREE.Line(this.makeTwoPointGeo(), this.deflectMat);

    // Ghost ball impact circle
    const ringGeo = new THREE.RingGeometry(BALL_RADIUS * 0.88, BALL_RADIUS * 1.04, 32);
    ringGeo.rotateX(-Math.PI / 2);
    this.ghostMat = new THREE.MeshBasicMaterial({
      color: 0xf4f0e6,
      transparent: true,
      opacity: 0.78,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    this.ghostRing = new THREE.Mesh(ringGeo, this.ghostMat);
    this.ghostRing.position.y = TABLE_SURFACE_Y + 0.002;

    // Illegal target X indicator inside ghost ring
    this.illegalMat = new THREE.MeshBasicMaterial({
      color: 0xe5484d,
      transparent: true,
      opacity: 0.92,
      depthWrite: false,
    });
    const barGeo = new THREE.PlaneGeometry(BALL_RADIUS * 1.3, 0.006);
    barGeo.rotateX(-Math.PI / 2);
    this.illegalCrossA = new THREE.Mesh(barGeo, this.illegalMat);
    this.illegalCrossA.rotation.y = Math.PI / 4;
    this.illegalCrossB = new THREE.Mesh(barGeo.clone(), this.illegalMat);
    this.illegalCrossB.rotation.y = -Math.PI / 4;
    this.ghostRing.add(this.illegalCrossA, this.illegalCrossB);

    // Ball-in-hand placement halo
    const placeGeo = new THREE.RingGeometry(BALL_RADIUS * 1.28, BALL_RADIUS * 1.56, 36);
    placeGeo.rotateX(-Math.PI / 2);
    this.placementMat = new THREE.MeshBasicMaterial({
      color: 0x4cc38a,
      transparent: true,
      opacity: 0.85,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    this.placementRing = new THREE.Mesh(placeGeo, this.placementMat);
    this.placementRing.position.y = TABLE_SURFACE_Y + 0.0025;
    this.placementRing.visible = false;

    this.group.add(
      this.mainLine,
      this.targetLine,
      this.deflectLine,
      this.ghostRing,
      this.placementRing
    );
    this.hideAim();
  }

  private makeTwoPointGeo(): THREE.BufferGeometry {
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(6), 3));
    return geo;
  }

  private setLinePoints(line: THREE.Line, a: Vec2, b: Vec2, y: number): void {
    const pos = line.geometry.getAttribute('position') as THREE.BufferAttribute;
    pos.setXYZ(0, a.x, y, a.z);
    pos.setXYZ(1, b.x, y, b.z);
    pos.needsUpdate = true;
    line.geometry.computeBoundingSphere();
  }

  setOpacity(opacity: number): void {
    const o = Math.max(0.3, Math.min(1.0, opacity));
    this.mainMat.opacity = 0.82 * o;
    this.targetMat.opacity = 0.92 * o;
    this.deflectMat.opacity = 0.55 * o;
    this.ghostMat.opacity = 0.8 * o;
  }

  updateAim(prediction: AimPrediction | null): void {
    if (!prediction) {
      this.hideAim();
      return;
    }

    this.mainLine.visible = true;
    this.setLinePoints(this.mainLine, prediction.cueStart, prediction.ghostBall, this.lineY);

    this.ghostRing.visible = true;
    this.ghostRing.position.set(
      prediction.ghostBall.x,
      TABLE_SURFACE_Y + 0.0022,
      prediction.ghostBall.z
    );

    if (prediction.isIllegalTarget) {
      this.ghostMat.color.setHex(0xe5484d);
      this.mainMat.color.setHex(0xe5484d);
      this.illegalCrossA.visible = true;
      this.illegalCrossB.visible = true;
      this.targetLine.visible = false;
      this.deflectLine.visible = false;
      return;
    }

    this.ghostMat.color.setHex(0xf4f0e6);
    this.mainMat.color.setHex(0xf4f0e6);
    this.illegalCrossA.visible = false;
    this.illegalCrossB.visible = false;

    if (prediction.targetStart && prediction.targetEnd) {
      this.targetLine.visible = true;
      this.setLinePoints(
        this.targetLine,
        prediction.targetStart,
        prediction.targetEnd,
        this.lineY
      );
    } else {
      this.targetLine.visible = false;
    }

    if (prediction.cueDeflectEnd) {
      this.deflectLine.visible = true;
      this.setLinePoints(
        this.deflectLine,
        prediction.ghostBall,
        prediction.cueDeflectEnd,
        this.lineY
      );
    } else {
      this.deflectLine.visible = false;
    }
  }

  hideAim(): void {
    this.mainLine.visible = false;
    this.targetLine.visible = false;
    this.deflectLine.visible = false;
    this.ghostRing.visible = false;
  }

  updatePlacementRing(visible: boolean, pos?: Vec2, isValid = true): void {
    this.placementRing.visible = visible;
    if (visible && pos) {
      this.placementRing.position.set(pos.x, TABLE_SURFACE_Y + 0.0025, pos.z);
      this.placementMat.color.setHex(isValid ? 0x4cc38a : 0xe5484d);
    }
  }

  dispose(): void {
    this.mainLine.geometry.dispose();
    this.targetLine.geometry.dispose();
    this.deflectLine.geometry.dispose();
    this.ghostRing.geometry.dispose();
    this.illegalCrossA.geometry.dispose();
    this.illegalCrossB.geometry.dispose();
    this.placementRing.geometry.dispose();
    this.mainMat.dispose();
    this.targetMat.dispose();
    this.deflectMat.dispose();
    this.ghostMat.dispose();
    this.placementMat.dispose();
    this.illegalMat.dispose();
    this.group.removeFromParent();
  }
}
