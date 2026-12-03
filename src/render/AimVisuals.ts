import * as THREE from 'three';
import {
  BALL_RADIUS,
  HEAD_STRING_X,
  TABLE_HALF_LENGTH,
  TABLE_HALF_WIDTH,
  TABLE_SURFACE_Y,
} from '../core/constants';
import type { Vec2 } from '../core/types';
import type { AimPrediction } from '../physics/AimPredictor';
import {
  createCueGuideRibbonMaterial,
  createCueGuideRingMaterial,
  getCueGuideStyle,
  type CueGuideStyle,
} from './CueGuideStyles';

interface RibbonPair {
  outline: THREE.Mesh;
  core: THREE.Mesh;
  coreMat: THREE.ShaderMaterial;
}

/**
 * Ultra-crisp, high-brightness tournament aim guidelines with 18 unique per-cue GLSL styles:
 * - Solid 3D dual-layer ribbon quads (dark ink outer stroke + bespoke per-cue animated GLSL core)
 *   so every cue has its own unmistakable guideline aesthetic while staying razor-sharp on all felts!
 * - Zero-parallax alignment: cue line, ghost ball ring, target line, and deflection line all share
 *   the exact ball-equator plane (y = BALL_RADIUS + 0.0022).
 * - Interactive Break-Kitchen zone highlight + animated 4-arrow cue-ball drag ring!
 */
export class AimVisuals {
  readonly group = new THREE.Group();

  private mainRibbon: RibbonPair;
  private targetRibbon: RibbonPair;
  private deflectRibbon: RibbonPair;

  private ghostGroup = new THREE.Group();
  private ghostOutlineMesh: THREE.Mesh;
  private ghostCoreMesh: THREE.Mesh;
  private ghostCenterDot: THREE.Mesh;
  private illegalCrossA: THREE.Mesh;
  private illegalCrossB: THREE.Mesh;

  // Movable cue-ball drag ring (break shot in kitchen + ball-in-hand)
  private placementGroup = new THREE.Group();
  private placementRing: THREE.Mesh;
  private placementArrows: THREE.Mesh[] = [];
  private kitchenShadeMesh: THREE.Mesh;
  private kitchenLineMesh: THREE.Mesh;

  private outlineMat: THREE.MeshBasicMaterial;
  private mainCoreMat: THREE.ShaderMaterial;
  private targetCoreMat: THREE.ShaderMaterial;
  private deflectCoreMat: THREE.ShaderMaterial;
  private ghostRingMat: THREE.ShaderMaterial;
  private ghostDotMat: THREE.MeshBasicMaterial;
  private illegalMat: THREE.MeshBasicMaterial;
  private placementMat: THREE.MeshBasicMaterial;
  private kitchenMat: THREE.MeshBasicMaterial;

  private currentStyle: CueGuideStyle = getCueGuideStyle('golden_monarch');
  private baseOpacity = 1.0;
  private pulseTime = 0;

  // Exact ball-equator height eliminates perspective parallax between balls & guidelines!
  private readonly planeY = TABLE_SURFACE_Y + BALL_RADIUS + 0.0022;

  constructor() {
    this.group.name = 'AimVisuals';

    // Dark ink border + bespoke un-tonemapped GLSL core = 10:1 readability on any felt
    this.outlineMat = new THREE.MeshBasicMaterial({
      color: this.currentStyle.outlineColor,
      transparent: true,
      opacity: 0.9,
      depthWrite: false,
      depthTest: false,
      toneMapped: false,
      side: THREE.DoubleSide,
    });

    this.mainCoreMat = createCueGuideRibbonMaterial(false);
    this.targetCoreMat = createCueGuideRibbonMaterial(false);
    this.deflectCoreMat = createCueGuideRibbonMaterial(true);
    this.ghostRingMat = createCueGuideRingMaterial();

    this.ghostDotMat = new THREE.MeshBasicMaterial({
      color: this.currentStyle.coreColor,
      transparent: true,
      opacity: 0.98,
      depthWrite: false,
      depthTest: false,
      toneMapped: false,
      side: THREE.DoubleSide,
    });

    this.mainRibbon = this.createRibbonPair(this.mainCoreMat, 12, 13);
    this.targetRibbon = this.createRibbonPair(this.targetCoreMat, 12, 13);
    this.deflectRibbon = this.createRibbonPair(this.deflectCoreMat, 12, 13);

    // Crisp double-rimmed ghost ball impact circle matching exact BALL_RADIUS
    const ghostOutGeo = new THREE.RingGeometry(BALL_RADIUS * 0.84, BALL_RADIUS * 1.13, 40);
    ghostOutGeo.rotateX(-Math.PI / 2);
    this.ghostOutlineMesh = new THREE.Mesh(ghostOutGeo, this.outlineMat);
    this.ghostOutlineMesh.renderOrder = 14;

    const ghostCoreGeo = new THREE.RingGeometry(BALL_RADIUS * 0.9, BALL_RADIUS * 1.05, 40);
    ghostCoreGeo.rotateX(-Math.PI / 2);
    this.ghostCoreMesh = new THREE.Mesh(ghostCoreGeo, this.ghostRingMat);
    this.ghostCoreMesh.renderOrder = 15;

    const dotGeo = new THREE.CircleGeometry(0.0052, 16);
    dotGeo.rotateX(-Math.PI / 2);
    this.ghostCenterDot = new THREE.Mesh(dotGeo, this.ghostDotMat);
    this.ghostCenterDot.renderOrder = 15;

    // Illegal target crisp red X inside ghost ring
    this.illegalMat = new THREE.MeshBasicMaterial({
      color: 0xff3b47,
      transparent: true,
      opacity: 0.98,
      depthWrite: false,
      depthTest: false,
      toneMapped: false,
      side: THREE.DoubleSide,
    });
    const barGeo = new THREE.PlaneGeometry(BALL_RADIUS * 1.38, 0.0075);
    barGeo.rotateX(-Math.PI / 2);
    this.illegalCrossA = new THREE.Mesh(barGeo, this.illegalMat);
    this.illegalCrossA.rotation.y = Math.PI / 4;
    this.illegalCrossA.renderOrder = 16;
    this.illegalCrossB = new THREE.Mesh(barGeo.clone(), this.illegalMat);
    this.illegalCrossB.rotation.y = -Math.PI / 4;
    this.illegalCrossB.renderOrder = 16;

    this.ghostGroup.add(
      this.ghostOutlineMesh,
      this.ghostCoreMesh,
      this.ghostCenterDot,
      this.illegalCrossA,
      this.illegalCrossB
    );

    // Interactive Cue-Ball Movable Drag Ring (4 directional chevron arrows + glowing halo)
    const placeGeo = new THREE.RingGeometry(BALL_RADIUS * 1.24, BALL_RADIUS * 1.5, 40);
    placeGeo.rotateX(-Math.PI / 2);
    this.placementMat = new THREE.MeshBasicMaterial({
      color: 0x38e896,
      transparent: true,
      opacity: 0.92,
      side: THREE.DoubleSide,
      depthWrite: false,
      toneMapped: false,
    });
    this.placementRing = new THREE.Mesh(placeGeo, this.placementMat);
    this.placementRing.renderOrder = 9;
    this.placementGroup.add(this.placementRing);

    const arrowShape = new THREE.Shape();
    arrowShape.moveTo(0, 0.015);
    arrowShape.lineTo(0.011, 0);
    arrowShape.lineTo(-0.011, 0);
    arrowShape.closePath();
    const arrowGeo = new THREE.ShapeGeometry(arrowShape);
    arrowGeo.rotateX(-Math.PI / 2);

    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * Math.PI * 2;
      const arr = new THREE.Mesh(arrowGeo, this.placementMat);
      const r = BALL_RADIUS * 1.72;
      arr.position.set(Math.sin(a) * r, 0.001, -Math.cos(a) * r);
      arr.rotation.y = -a;
      arr.renderOrder = 9;
      this.placementGroup.add(arr);
      this.placementArrows.push(arr);
    }
    this.placementGroup.position.y = TABLE_SURFACE_Y + 0.004;
    this.placementGroup.visible = false;

    // Subtle translucent kitchen-zone highlight behind the head string on opening break
    const kitchenLen = HEAD_STRING_X - -TABLE_HALF_LENGTH; // 0.635m
    const kitchenGeo = new THREE.PlaneGeometry(kitchenLen, TABLE_HALF_WIDTH * 2);
    kitchenGeo.rotateX(-Math.PI / 2);
    this.kitchenMat = new THREE.MeshBasicMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 0.065,
      depthWrite: false,
      toneMapped: false,
    });
    this.kitchenShadeMesh = new THREE.Mesh(kitchenGeo, this.kitchenMat);
    this.kitchenShadeMesh.position.set(
      -TABLE_HALF_LENGTH + kitchenLen * 0.5,
      TABLE_SURFACE_Y + 0.002,
      0
    );
    this.kitchenShadeMesh.renderOrder = 2;
    this.kitchenShadeMesh.visible = false;

    const lineGeo = new THREE.PlaneGeometry(0.006, TABLE_HALF_WIDTH * 2);
    lineGeo.rotateX(-Math.PI / 2);
    const lineMat = new THREE.MeshBasicMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 0.55,
      depthWrite: false,
      toneMapped: false,
    });
    this.kitchenLineMesh = new THREE.Mesh(lineGeo, lineMat);
    this.kitchenLineMesh.position.set(HEAD_STRING_X, TABLE_SURFACE_Y + 0.003, 0);
    this.kitchenLineMesh.renderOrder = 3;
    this.kitchenLineMesh.visible = false;

    this.group.add(
      this.kitchenShadeMesh,
      this.kitchenLineMesh,
      this.mainRibbon.outline,
      this.mainRibbon.core,
      this.targetRibbon.outline,
      this.targetRibbon.core,
      this.deflectRibbon.outline,
      this.deflectRibbon.core,
      this.ghostGroup,
      this.placementGroup
    );
    this.setCueStyle('golden_monarch');
    this.hideAim();
  }

  /** Switch the aim guideline & ghost-ball reticle aesthetic to match the active equipped cue. */
  setCueStyle(cueId: string): void {
    const style = getCueGuideStyle(cueId);
    this.currentStyle = style;
    this.outlineMat.color.setHex(style.outlineColor);
    this.ghostDotMat.color.setHex(style.coreColor);

    const ribbonMats = [this.mainCoreMat, this.targetCoreMat, this.deflectCoreMat];
    for (const mat of ribbonMats) {
      mat.uniforms.uColorCore.value.setHex(style.coreColor);
      mat.uniforms.uColorAccent.value.setHex(style.accentColor);
      mat.uniforms.uPatternId.value = style.patternId;
    }
    this.ghostRingMat.uniforms.uColorCore.value.setHex(style.ghostRingColor);
    this.ghostRingMat.uniforms.uColorAccent.value.setHex(style.accentColor);
    this.ghostRingMat.uniforms.uPatternId.value = style.patternId;
  }

  getCurrentCueStyle(): CueGuideStyle {
    return this.currentStyle;
  }

  private createRibbonPair(
    coreMat: THREE.ShaderMaterial,
    outlineOrder: number,
    coreOrder: number
  ): RibbonPair {
    const unitQuad = new THREE.PlaneGeometry(1, 1);
    unitQuad.rotateX(-Math.PI / 2);

    const outline = new THREE.Mesh(unitQuad, this.outlineMat);
    outline.renderOrder = outlineOrder;
    outline.frustumCulled = false;

    const core = new THREE.Mesh(unitQuad.clone(), coreMat);
    core.renderOrder = coreOrder;
    core.frustumCulled = false;

    return { outline, core, coreMat };
  }

  private placeRibbon(
    pair: RibbonPair,
    a: Vec2,
    b: Vec2,
    coreWidth: number,
    outlineWidth: number,
    y: number
  ): void {
    const dx = b.x - a.x;
    const dz = b.z - a.z;
    const len = Math.hypot(dx, dz);
    if (len < 0.004) {
      pair.outline.visible = false;
      pair.core.visible = false;
      return;
    }

    const wScale = this.currentStyle.widthScale;
    const scaledCore = coreWidth * wScale;
    const scaledOut = outlineWidth * (0.65 + 0.35 * wScale);

    const midX = (a.x + b.x) * 0.5;
    const midZ = (a.z + b.z) * 0.5;
    const yaw = -Math.atan2(dz, dx);

    pair.outline.visible = true;
    pair.outline.position.set(midX, y - 0.0005, midZ);
    pair.outline.rotation.set(0, yaw, 0);
    pair.outline.scale.set(len + scaledOut * 0.45, 1, scaledOut);

    pair.core.visible = true;
    pair.core.position.set(midX, y, midZ);
    pair.core.rotation.set(0, yaw, 0);
    pair.core.scale.set(len, 1, scaledCore);
    pair.coreMat.uniforms.uLength.value = len;
  }

  private hideRibbon(pair: RibbonPair): void {
    pair.outline.visible = false;
    pair.core.visible = false;
  }

  setOpacity(opacity: number): void {
    this.baseOpacity = Math.max(0.45, Math.min(1.0, opacity));
    this.outlineMat.opacity = 0.88 * this.baseOpacity;
    this.mainCoreMat.uniforms.uOpacity.value = 0.98 * this.baseOpacity;
    this.targetCoreMat.uniforms.uOpacity.value = 0.98 * this.baseOpacity;
    this.deflectCoreMat.uniforms.uOpacity.value = 0.92 * this.baseOpacity;
    this.ghostRingMat.uniforms.uOpacity.value = 0.98 * this.baseOpacity;
    this.ghostDotMat.opacity = 0.98 * this.baseOpacity;
  }

  update(dt: number): void {
    this.pulseTime += dt;
    this.mainCoreMat.uniforms.uTime.value = this.pulseTime;
    this.targetCoreMat.uniforms.uTime.value = this.pulseTime;
    this.deflectCoreMat.uniforms.uTime.value = this.pulseTime;
    this.ghostRingMat.uniforms.uTime.value = this.pulseTime;

    if (this.placementGroup.visible) {
      const pulse = 1 + Math.sin(this.pulseTime * 4.8) * 0.08;
      this.placementRing.scale.setScalar(pulse);
      const offset = BALL_RADIUS * (1.72 + Math.sin(this.pulseTime * 4.8) * 0.16);
      for (let i = 0; i < this.placementArrows.length; i++) {
        const a = (i / 4) * Math.PI * 2;
        this.placementArrows[i].position.set(Math.sin(a) * offset, 0.001, -Math.cos(a) * offset);
      }
    }
  }

  updateAim(prediction: AimPrediction | null): void {
    if (!prediction) {
      this.hideAim();
      return;
    }

    const dx = prediction.ghostBall.x - prediction.cueStart.x;
    const dz = prediction.ghostBall.z - prediction.cueStart.z;
    const fullDist = Math.hypot(dx, dz);

    // Start crisp line right at cue ball surface and stop right at ghost circle rim
    const trimStart = Math.min(fullDist * 0.35, BALL_RADIUS * 0.95);
    const trimEnd = Math.min(fullDist * 0.35, BALL_RADIUS * 0.98);
    const ux = fullDist > 1e-5 ? dx / fullDist : 1;
    const uz = fullDist > 1e-5 ? dz / fullDist : 0;

    const lineStart: Vec2 = {
      x: prediction.cueStart.x + ux * trimStart,
      z: prediction.cueStart.z + uz * trimStart,
    };
    const lineEnd: Vec2 = {
      x: prediction.ghostBall.x - ux * trimEnd,
      z: prediction.ghostBall.z - uz * trimEnd,
    };

    this.placeRibbon(this.mainRibbon, lineStart, lineEnd, 0.008, 0.014, this.planeY);

    this.ghostGroup.visible = true;
    this.ghostGroup.position.set(prediction.ghostBall.x, this.planeY, prediction.ghostBall.z);

    if (prediction.isIllegalTarget) {
      this.mainCoreMat.uniforms.uIllegal.value = 1.0;
      this.ghostRingMat.uniforms.uIllegal.value = 1.0;
      this.ghostCenterDot.visible = false;
      this.illegalCrossA.visible = true;
      this.illegalCrossB.visible = true;
      this.hideRibbon(this.targetRibbon);
      this.hideRibbon(this.deflectRibbon);
      return;
    }

    this.mainCoreMat.uniforms.uIllegal.value = 0.0;
    this.targetCoreMat.uniforms.uIllegal.value = 0.0;
    this.deflectCoreMat.uniforms.uIllegal.value = 0.0;
    this.ghostRingMat.uniforms.uIllegal.value = 0.0;
    this.ghostCenterDot.visible = true;
    this.illegalCrossA.visible = false;
    this.illegalCrossB.visible = false;

    if (prediction.targetStart && prediction.targetEnd) {
      this.placeRibbon(
        this.targetRibbon,
        prediction.targetStart,
        prediction.targetEnd,
        0.0082,
        0.0144,
        this.planeY + 0.0004
      );
    } else {
      this.hideRibbon(this.targetRibbon);
    }

    if (prediction.cueDeflectEnd) {
      // Branch cue-ball deflection cleanly from ghost circle rim outward!
      const ddx = prediction.cueDeflectEnd.x - prediction.ghostBall.x;
      const ddz = prediction.cueDeflectEnd.z - prediction.ghostBall.z;
      const dLen = Math.hypot(ddx, ddz);
      if (dLen > BALL_RADIUS * 1.15) {
        const dStart: Vec2 = {
          x: prediction.ghostBall.x + (ddx / dLen) * BALL_RADIUS * 0.98,
          z: prediction.ghostBall.z + (ddz / dLen) * BALL_RADIUS * 0.98,
        };
        this.placeRibbon(
          this.deflectRibbon,
          dStart,
          prediction.cueDeflectEnd,
          0.0064,
          0.0118,
          this.planeY
        );
      } else {
        this.hideRibbon(this.deflectRibbon);
      }
    } else {
      this.hideRibbon(this.deflectRibbon);
    }
  }

  hideAim(): void {
    this.hideRibbon(this.mainRibbon);
    this.hideRibbon(this.targetRibbon);
    this.hideRibbon(this.deflectRibbon);
    this.ghostGroup.visible = false;
  }

  updatePlacementRing(visible: boolean, pos?: Vec2, isValid = true, showKitchenZone = false): void {
    this.placementGroup.visible = visible;
    this.kitchenShadeMesh.visible = visible && showKitchenZone;
    this.kitchenLineMesh.visible = visible && showKitchenZone;
    if (visible && pos) {
      this.placementGroup.position.set(pos.x, TABLE_SURFACE_Y + 0.004, pos.z);
      this.placementMat.color.setHex(isValid ? 0x38e896 : 0xff4757);
    }
  }

  dispose(): void {
    const disposePair = (p: RibbonPair) => {
      p.outline.geometry.dispose();
      p.core.geometry.dispose();
    };
    disposePair(this.mainRibbon);
    disposePair(this.targetRibbon);
    disposePair(this.deflectRibbon);
    this.ghostOutlineMesh.geometry.dispose();
    this.ghostCoreMesh.geometry.dispose();
    this.ghostCenterDot.geometry.dispose();
    this.illegalCrossA.geometry.dispose();
    this.illegalCrossB.geometry.dispose();
    this.placementRing.geometry.dispose();
    for (const a of this.placementArrows) a.geometry.dispose();
    this.kitchenShadeMesh.geometry.dispose();
    this.kitchenLineMesh.geometry.dispose();
    (this.kitchenLineMesh.material as THREE.Material).dispose();
    this.outlineMat.dispose();
    this.mainCoreMat.dispose();
    this.targetCoreMat.dispose();
    this.deflectCoreMat.dispose();
    this.ghostRingMat.dispose();
    this.ghostDotMat.dispose();
    this.illegalMat.dispose();
    this.placementMat.dispose();
    this.kitchenMat.dispose();
    this.group.removeFromParent();
  }
}
