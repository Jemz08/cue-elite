import * as THREE from 'three';
import { BALL_RADIUS, TABLE_SURFACE_Y } from '../core/constants';
import type { BallId, QualityPreset } from '../core/types';
import type { BallVisualPose } from '../physics/BilliardsPhysics';
import { createBallTexture, createContactShadowTexture } from './ProceduralTextures';
import { enhanceBallMaterialWithGLSL } from './TableShaders';

/**
 * Manages the 16 photoreal phenolic resin pool ball meshes and grounded contact shadows.
 * Shared sphere geometry keeps GPU draw overhead minimal on Android while scaling up to
 * 48-segment Ultra spheres, 1024px decals, IOR 1.54 clearcoat, and Fresnel rim lighting.
 */
export class BallRenderer {
  readonly group = new THREE.Group();
  private ballMeshes = new Map<BallId, THREE.Mesh>();
  private shadowMeshes = new Map<BallId, THREE.Mesh>();
  private sharedBallGeo!: THREE.SphereGeometry;
  private sharedShadowGeo: THREE.PlaneGeometry;
  private shadowMat: THREE.MeshBasicMaterial;
  private materials: THREE.Material[] = [];
  private textures: THREE.Texture[] = [];
  private currentQuality: QualityPreset;
  private castShadows = true;

  constructor(quality: QualityPreset = 'high') {
    this.group.name = 'PoolBalls';
    this.currentQuality = quality;
    this.sharedShadowGeo = new THREE.PlaneGeometry(BALL_RADIUS * 2.65, BALL_RADIUS * 2.65);
    this.sharedShadowGeo.rotateX(-Math.PI / 2);

    const shadowTex = createContactShadowTexture();
    this.textures.push(shadowTex);
    this.shadowMat = new THREE.MeshBasicMaterial({
      map: shadowTex,
      transparent: true,
      depthWrite: false,
      opacity: 0.78,
    });

    this.buildBallMeshes(quality);
  }

  private buildBallMeshes(quality: QualityPreset): void {
    const segs =
      quality === 'performance' ? 20 : quality === 'balanced' ? 32 : quality === 'high' ? 40 : 48;
    const isHighOrUltra = quality === 'high' || quality === 'ultra';
    const isUltra = quality === 'ultra';

    this.sharedBallGeo = new THREE.SphereGeometry(BALL_RADIUS, segs, Math.round(segs * 0.68));

    for (let i = 0; i <= 15; i++) {
      const id = i as BallId;
      const tex = createBallTexture(id, isHighOrUltra);
      this.textures.push(tex);

      const mat =
        quality === 'performance'
          ? new THREE.MeshStandardMaterial({
              map: tex,
              roughness: 0.14,
              metalness: 0.04,
            })
          : new THREE.MeshPhysicalMaterial({
              map: tex,
              roughness: isUltra ? 0.085 : 0.11,
              metalness: 0.015,
              ior: 1.54,
              clearcoat: 1.0,
              clearcoatRoughness: isUltra ? 0.04 : 0.06,
              reflectivity: 1.0,
              envMapIntensity: isUltra ? 1.45 : 1.2,
            });

      if (quality !== 'performance') {
        enhanceBallMaterialWithGLSL(mat, isUltra ? 0.24 : 0.18);
      }
      this.materials.push(mat);

      const existingMesh = this.ballMeshes.get(id);
      if (existingMesh) {
        existingMesh.geometry = this.sharedBallGeo;
        existingMesh.material = mat;
        existingMesh.castShadow = this.castShadows;
      } else {
        const mesh = new THREE.Mesh(this.sharedBallGeo, mat);
        mesh.name = `Ball_${id}`;
        mesh.castShadow = this.castShadows;
        mesh.receiveShadow = false;
        this.group.add(mesh);
        this.ballMeshes.set(id, mesh);

        const shadow = new THREE.Mesh(this.sharedShadowGeo, this.shadowMat);
        shadow.position.y = TABLE_SURFACE_Y + 0.0006;
        this.group.add(shadow);
        this.shadowMeshes.set(id, shadow);
      }
    }
  }

  /** Rebuilds sphere tessellation & decal resolution live when changing Graphics Preset */
  setQuality(quality: QualityPreset): void {
    if (this.currentQuality === quality) return;
    this.currentQuality = quality;
    const oldGeo = this.sharedBallGeo;
    const oldMats = this.materials;
    // Keep shadowTex at index 0, dispose old ball textures
    const shadowTex = this.textures[0];
    const oldBallTextures = this.textures.slice(1);
    this.materials = [];
    this.textures = shadowTex ? [shadowTex] : [];

    this.buildBallMeshes(quality);

    oldGeo?.dispose();
    for (const m of oldMats) m.dispose();
    for (const t of oldBallTextures) t.dispose();
  }

  syncPoses(poses: readonly BallVisualPose[]): void {
    // Track active rack ball IDs so switching from 8-Ball -> 9-Ball/10-Ball hides unused balls cleanly
    let activeMask = 0;
    for (const p of poses) {
      activeMask |= 1 << p.id;
      const mesh = this.ballMeshes.get(p.id);
      const shadow = this.shadowMeshes.get(p.id);
      if (!mesh || !shadow) continue;

      if (p.pocketed) {
        mesh.visible = false;
        shadow.visible = false;
        continue;
      }

      mesh.visible = true;
      mesh.position.set(p.x, p.y, p.z);
      mesh.quaternion.set(p.qx, p.qy, p.qz, p.qw);

      // Hide ground contact shadow once ball drops below felt level
      const aboveFelt = !p.dropping && p.y >= TABLE_SURFACE_Y + BALL_RADIUS * 0.4;
      shadow.visible = aboveFelt;
      if (aboveFelt) {
        shadow.position.set(p.x, TABLE_SURFACE_Y + 0.0007, p.z);
      }
    }

    for (let id = 0; id <= 15; id++) {
      if ((activeMask & (1 << id)) !== 0) continue;
      const mesh = this.ballMeshes.get(id as BallId);
      const shadow = this.shadowMeshes.get(id as BallId);
      if (mesh) mesh.visible = false;
      if (shadow) shadow.visible = false;
    }
  }

  setShadowsEnabled(cast: boolean): void {
    this.castShadows = cast;
    for (const mesh of this.ballMeshes.values()) {
      mesh.castShadow = cast;
    }
  }

  dispose(): void {
    this.sharedBallGeo.dispose();
    this.sharedShadowGeo.dispose();
    this.shadowMat.dispose();
    for (const m of this.materials) m.dispose();
    for (const t of this.textures) t.dispose();
    this.ballMeshes.clear();
    this.shadowMeshes.clear();
    this.group.removeFromParent();
  }
}
