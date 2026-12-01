import * as THREE from 'three';
import { BALL_RADIUS, TABLE_SURFACE_Y } from '../core/constants';
import type { BallId, QualityPreset } from '../core/types';
import type { BallVisualPose } from '../physics/BilliardsPhysics';
import { createBallTexture, createContactShadowTexture } from './ProceduralTextures';

/**
 * Manages the 16 photoreal phenolic resin pool ball meshes and grounded contact shadows.
 * Shared sphere geometry keeps GPU draw overhead minimal on Android.
 */
export class BallRenderer {
  readonly group = new THREE.Group();
  private ballMeshes = new Map<BallId, THREE.Mesh>();
  private shadowMeshes = new Map<BallId, THREE.Mesh>();
  private sharedBallGeo: THREE.SphereGeometry;
  private sharedShadowGeo: THREE.PlaneGeometry;
  private shadowMat: THREE.MeshBasicMaterial;
  private materials: THREE.Material[] = [];
  private textures: THREE.Texture[] = [];

  constructor(quality: QualityPreset = 'balanced') {
    this.group.name = 'PoolBalls';
    const segs = quality === 'performance' ? 20 : 32;
    this.sharedBallGeo = new THREE.SphereGeometry(BALL_RADIUS, segs, Math.round(segs * 0.65));
    this.sharedShadowGeo = new THREE.PlaneGeometry(BALL_RADIUS * 2.55, BALL_RADIUS * 2.55);
    this.sharedShadowGeo.rotateX(-Math.PI / 2);

    const shadowTex = createContactShadowTexture();
    this.textures.push(shadowTex);
    this.shadowMat = new THREE.MeshBasicMaterial({
      map: shadowTex,
      transparent: true,
      depthWrite: false,
      opacity: 0.72,
    });
    this.materials.push(this.shadowMat);

    for (let i = 0; i <= 15; i++) {
      const id = i as BallId;
      const tex = createBallTexture(id);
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
              roughness: 0.13,
              metalness: 0.02,
              clearcoat: 1.0,
              clearcoatRoughness: 0.07,
              reflectivity: 0.95,
            });
      this.materials.push(mat);

      const mesh = new THREE.Mesh(this.sharedBallGeo, mat);
      mesh.name = `Ball_${id}`;
      mesh.castShadow = true;
      mesh.receiveShadow = false;
      this.group.add(mesh);
      this.ballMeshes.set(id, mesh);

      const shadow = new THREE.Mesh(this.sharedShadowGeo, this.shadowMat);
      shadow.position.y = TABLE_SURFACE_Y + 0.0006;
      this.group.add(shadow);
      this.shadowMeshes.set(id, shadow);
    }
  }

  syncPoses(poses: readonly BallVisualPose[]): void {
    for (const p of poses) {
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
  }

  setShadowsEnabled(cast: boolean): void {
    for (const mesh of this.ballMeshes.values()) {
      mesh.castShadow = cast;
    }
  }

  dispose(): void {
    this.sharedBallGeo.dispose();
    this.sharedShadowGeo.dispose();
    for (const m of this.materials) m.dispose();
    for (const t of this.textures) t.dispose();
    this.ballMeshes.clear();
    this.shadowMeshes.clear();
    this.group.removeFromParent();
  }
}
