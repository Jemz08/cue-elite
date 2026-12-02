import assert from 'node:assert/strict';
import test from 'node:test';
import * as THREE from 'three';
import {
  CUES_CATALOG,
  getCueDef,
  getCueGameplayMultipliers,
  getCueStatsAtLevel,
} from '../src/catalog/CuesCatalog';
import { BALL_RADIUS, TABLE_HALF_LENGTH, TABLE_HALF_WIDTH, TABLE_SURFACE_Y } from '../src/core/constants';
import type { BallState } from '../src/core/types';
import { buildCueStick3D, updateCueVisuals } from '../src/render/CueBuilder';
import {
  CUE_TOTAL_LENGTH,
  getCueEnvelopeRadiusAt,
  getMenuCuePose,
  getTableObstacleHeightAt,
  solveCuePose,
} from '../src/render/CuePlacement';

function installCanvasStub(): void {
  if (typeof globalThis.document !== 'undefined') return;
  const noop = () => {};
  const grad = { addColorStop: noop };
  const fakeCtx = {
    fillStyle: '',
    strokeStyle: '',
    lineWidth: 1,
    globalAlpha: 1,
    font: '',
    textAlign: 'center',
    textBaseline: 'middle',
    fillRect: noop,
    beginPath: noop,
    closePath: noop,
    moveTo: noop,
    lineTo: noop,
    bezierCurveTo: noop,
    arc: noop,
    fill: noop,
    stroke: noop,
    fillText: noop,
    createRadialGradient: () => grad,
    createLinearGradient: () => grad,
  };
  (globalThis as unknown as { document: unknown }).document = {
    createElement: () => ({ width: 512, height: 512, getContext: () => fakeCtx }),
  };
}

function makeBall(id: BallState['id'], x: number, z: number): BallState {
  return {
    id,
    x,
    y: BALL_RADIUS,
    z,
    vx: 0,
    vy: 0,
    vz: 0,
    wx: 0,
    wy: 0,
    wz: 0,
    qx: 0,
    qy: 0,
    qz: 0,
    qw: 1,
    pocketed: false,
    dropping: false,
    pocketIndex: -1,
    dropProgress: 0,
    sleeping: true,
  };
}

test('solveCuePose keeps entire 1.46m cue strictly above felt, rails, pockets, and blocking balls across 360° & all edge positions', () => {
  const hl = TABLE_HALF_LENGTH;
  const hw = TABLE_HALF_WIDTH;
  const margin = BALL_RADIUS + 0.005;

  const trickyPositions: Array<{ name: string; x: number; z: number; extraBalls?: BallState[] }> = [
    { name: 'Center table', x: 0, z: 0 },
    { name: 'Frozen to Left cushion', x: -hl + margin, z: 0 },
    { name: 'Frozen to Right cushion', x: hl - margin, z: 0 },
    { name: 'Frozen to Top cushion', x: 0.4, z: -hw + margin },
    { name: 'Frozen to Bottom cushion', x: -0.4, z: hw - margin },
    { name: 'Top-Left Corner tight', x: -hl + 0.08, z: -hw + 0.08 },
    { name: 'Bottom-Right Corner tight', x: hl - 0.08, z: hw - 0.08 },
    { name: 'Near Top Side Pocket', x: 0, z: -hw + 0.05 },
    { name: 'Near Bottom Side Pocket', x: 0.04, z: hw - 0.05 },
    {
      name: 'Blocked behind by object ball',
      x: 0,
      z: 0,
      extraBalls: [makeBall(1, -0.09, 0), makeBall(2, 0.09, 0.04)],
    },
  ];

  const spinVariants = [
    { side: 0, top: 0 },
    { side: 0, top: -1 }, // Full bottom draw spin (hardest vertical clearance!)
    { side: 1, top: -0.7 },
    { side: -1, top: 0.8 },
  ];

  const localPt = new THREE.Vector3();
  const worldPt = new THREE.Vector3();

  for (const spot of trickyPositions) {
    const balls: BallState[] = [makeBall(0, spot.x, spot.z), ...(spot.extraBalls ?? [])];

    for (let deg = 0; deg < 360; deg += 30) {
      const aimAngle = (deg * Math.PI) / 180;
      for (const spin of spinVariants) {
        for (const pullback of [0.036, 0.16, 0.286]) {
          const pose = solveCuePose({
            cueBallPos: { x: spot.x, z: spot.z },
            aimAngle,
            pullback,
            envelopePullback: 0.286,
            spin,
            balls,
          });

          // Verify 24 points along the entire 1.46m cue body never go under or intersect the table!
          for (let k = 0; k <= 24; k++) {
            const u = (k / 24) * CUE_TOTAL_LENGTH;
            localPt.set(-u, 0, 0);
            worldPt.copy(localPt).applyQuaternion(pose.quaternion).add(pose.tipPos);

            const r = getCueEnvelopeRadiusAt(u);
            const bottomY = worldPt.y - r * Math.cos(pose.elevation);

            assert.ok(
              bottomY >= TABLE_SURFACE_Y - 0.0005,
              `${spot.name} (angle=${deg}°, pb=${pullback}, spin.top=${spin.top}): cue dipped below table felt at u=${u.toFixed(2)}m (bottomY=${bottomY.toFixed(4)})`
            );

            const obsH = getTableObstacleHeightAt(worldPt.x, worldPt.z, balls, 0);
            if (obsH > -Infinity) {
              assert.ok(
                bottomY >= obsH - 0.001,
                `${spot.name} (angle=${deg}°, pb=${pullback}, spin.top=${spin.top}): cue clipped table/ball obstacle at u=${u.toFixed(2)}m (bottomY=${bottomY.toFixed(4)} < obsH=${obsH.toFixed(4)})`
              );
            }
          }
        }
      }
    }
  }
});

test('getMenuCuePose rests cleanly above felt, cushions, and rails with zero penetration', () => {
  const pose = getMenuCuePose();
  const localPt = new THREE.Vector3();
  const worldPt = new THREE.Vector3();

  for (let k = 0; k <= 32; k++) {
    const u = (k / 32) * CUE_TOTAL_LENGTH;
    localPt.set(-u, 0, 0);
    worldPt.copy(localPt).applyQuaternion(pose.quaternion).add(pose.tipPos);

    const bottomY = worldPt.y - getCueEnvelopeRadiusAt(u);
    assert.ok(bottomY >= TABLE_SURFACE_Y, `Menu cue below felt at u=${u.toFixed(2)}`);

    const obsH = getTableObstacleHeightAt(worldPt.x, worldPt.z);
    if (obsH > -Infinity) {
      assert.ok(
        bottomY >= obsH - 0.001,
        `Menu cue clipped table at u=${u.toFixed(2)} (bottomY=${bottomY.toFixed(4)} < obsH=${obsH.toFixed(4)})`
      );
    }
  }
});

test('all 16 cues (including Extraordinary, Legend, Mythic, and Secret tiers) build, animate VFX rigs, and preserve fair balance', () => {
  installCanvasStub();

  assert.equal(CUES_CATALOG.length, 16, 'Expected 16 total cues in CUES_CATALOG');
  const rarities = new Set(CUES_CATALOG.map((c) => c.rarity));
  assert.ok(rarities.has('Extraordinary'), 'Missing Extraordinary rarity tier');
  assert.ok(rarities.has('Legend'), 'Missing Legend rarity tier');
  assert.ok(rarities.has('Mythic'), 'Missing Mythic rarity tier');
  assert.ok(rarities.has('Secret'), 'Missing Secret rarity tier');

  const starterMult = getCueGameplayMultipliers(getCueStatsAtLevel(getCueDef('golden_monarch'), 1));

  for (const cue of CUES_CATALOG) {
    const mesh = buildCueStick3D(cue.id);
    assert.ok(mesh.children.length >= 8, `Cue ${cue.id} has insufficient geometry detail`);
    assert.ok(mesh.userData.cueAnim, `Cue ${cue.id} missing runtime cueAnim state`);

    // Ensure updateCueVisuals runs smoothly at both idle and full power charge across quality tiers
    updateCueVisuals(mesh, 0.016, 1.5, 0.0, 'balanced');
    updateCueVisuals(mesh, 0.016, 2.5, 1.0, 'high');
    updateCueVisuals(mesh, 0.016, 3.5, 0.5, 'performance');

    const maxMult = getCueGameplayMultipliers(getCueStatsAtLevel(cue, 5));
    assert.ok(
      maxMult.powerScale / starterMult.powerScale < 1.15,
      `Cue ${cue.id} power multiplier exceeds fair competitive ceiling`
    );
  }
});
