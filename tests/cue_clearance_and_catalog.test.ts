import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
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
import {
  buildCueStick3D,
  triggerCueEquipAnimation,
  triggerCueShotReaction,
  updateCueVisuals,
} from '../src/render/CueBuilder';
import { CUE_PARTICLE_PROFILES, type CueParticleSystem } from '../src/render/CueParticles';
import {
  CUE_TOTAL_LENGTH,
  getCueEnvelopeRadiusAt,
  getMenuCuePose,
  getTableObstacleHeightAt,
  solveCuePose,
} from '../src/render/CuePlacement';
import { disposeObject3D } from '../src/render/ProceduralTextures';

function installCanvasStub(): void {
  if (typeof globalThis.document !== 'undefined') return;
  const noop = () => {};
  const grad = { addColorStop: noop };
  const fakeCtx = {
    fillStyle: '',
    strokeStyle: '',
    lineWidth: 1,
    lineCap: 'butt',
    globalAlpha: 1,
    font: '',
    textAlign: 'center',
    textBaseline: 'middle',
    save: noop,
    restore: noop,
    translate: noop,
    rotate: noop,
    scale: noop,
    fillRect: noop,
    beginPath: noop,
    closePath: noop,
    moveTo: noop,
    lineTo: noop,
    quadraticCurveTo: noop,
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

test('all 19 cues (including Extraordinary, Legend, Mythic, Secret, and Limited Edition tiers) build, animate VFX rigs, and preserve fair balance', () => {
  installCanvasStub();

  assert.equal(CUES_CATALOG.length, 19, 'Expected 19 total cues in CUES_CATALOG');
  const rarities = new Set(CUES_CATALOG.map((c) => c.rarity));
  assert.ok(rarities.has('Extraordinary'), 'Missing Extraordinary rarity tier');
  assert.ok(rarities.has('Legend'), 'Missing Legend rarity tier');
  assert.ok(rarities.has('Mythic'), 'Missing Mythic rarity tier');
  assert.ok(rarities.has('Secret'), 'Missing Secret rarity tier');
  assert.ok(rarities.has('Limited Edition'), 'Missing Limited Edition rarity tier');

  const starterMult = getCueGameplayMultipliers(getCueStatsAtLevel(getCueDef('golden_monarch'), 1));

  for (const cue of CUES_CATALOG) {
    const mesh = buildCueStick3D(cue.id);
    assert.ok(mesh.children.length >= 8, `Cue ${cue.id} has insufficient geometry detail`);
    assert.ok(mesh.userData.cueAnim, `Cue ${cue.id} missing runtime cueAnim state`);

    // Ensure updateCueVisuals runs smoothly at both idle and full power charge across quality tiers
    updateCueVisuals(mesh, 0.016, 1.5, 0.0, 'balanced');
    updateCueVisuals(mesh, 0.016, 2.5, 1.0, 'high');
    updateCueVisuals(mesh, 0.016, 3.5, 0.5, 'performance');
    updateCueVisuals(mesh, 0.016, 4.5, 0.8, 'ultra');

    const maxMult = getCueGameplayMultipliers(getCueStatsAtLevel(cue, 5));
    assert.ok(
      maxMult.powerScale / starterMult.powerScale < 1.15,
      `Cue ${cue.id} power multiplier exceeds fair competitive ceiling`
    );
  }
});

test('GLITCH MONARCH cue builds solid opaque core, separate transparent MeshPhysicalMaterial layers with controlled transmission, emissive chromatic shaders, animated glitch fragments, and dual Crown emblems', () => {
  installCanvasStub();

  const cue = buildCueStick3D('glitch_monarch');
  const solidCoreMeshes: THREE.Mesh[] = [];
  const transparentCrystalMats = new Set<THREE.MeshPhysicalMaterial>();
  const shaderMats: THREE.ShaderMaterial[] = [];
  let crownFront: THREE.Object3D | null = null;
  let crownBack: THREE.Object3D | null = null;

  cue.traverse((obj) => {
    if (obj.name === 'GlitchCrownEmblemFront') crownFront = obj;
    if (obj.name === 'GlitchCrownEmblemBack') crownBack = obj;
    if (obj instanceof THREE.Mesh) {
      if (obj.userData.glitchLayer === 'solidCore') {
        solidCoreMeshes.push(obj);
      }
      const mat = obj.material;
      if (
        mat instanceof THREE.MeshPhysicalMaterial &&
        mat.transparent &&
        mat.transmission > 0
      ) {
        transparentCrystalMats.add(mat);
      }
      if (mat instanceof THREE.ShaderMaterial) {
        shaderMats.push(mat);
      }
    }
  });

  // 1. Main inner shaft must stay solid & opaque for unambiguous gameplay visibility
  assert.ok(solidCoreMeshes.length >= 4, 'Expected solid opaque inner core segments across full cue');
  for (const m of solidCoreMeshes) {
    const mat = m.material as THREE.MeshPhysicalMaterial | THREE.MeshStandardMaterial;
    assert.equal(mat.transparent, false, `${m.name} solid core must be non-transparent`);
    assert.equal(mat.depthWrite, true, `${m.name} solid core must write depth`);
  }

  // 2. Separate transparent MeshPhysicalMaterial layers with controlled transmission
  assert.ok(
    transparentCrystalMats.size >= 2,
    `Expected >= 2 separate transparent MeshPhysicalMaterial layers, got ${transparentCrystalMats.size}`
  );
  for (const mat of transparentCrystalMats) {
    assert.equal(mat.transparent, true, 'Crystal shell layer must be transparent');
    assert.equal(mat.depthWrite, false, 'Transparent crystal shell must disable depthWrite');
    assert.ok(
      mat.transmission >= 0.25 && mat.transmission <= 0.72,
      `Transmission must be controlled (0.25..0.72), got ${mat.transmission}`
    );
    assert.ok(mat.ior >= 1.4 && mat.ior <= 1.65, `Expected crystal IOR 1.4..1.65, got ${mat.ior}`);
  }

  // 3. Emissive chromatic distortion & holographic ribbon/halo GLSL shaders
  assert.ok(shaderMats.length >= 4, `Expected >= 4 custom emissive GLSL shader layers, got ${shaderMats.length}`);
  const hasChromaUniform = shaderMats.some((m) => Boolean(m.uniforms.uChromaStrength));
  assert.ok(hasChromaUniform, 'Expected custom chromatic distortion shader with uChromaStrength uniform');

  // 4. Dual holographic Crown emblems on front & back of butt
  assert.ok(crownFront !== null, 'Missing front Crown emblem on faceted butt');
  assert.ok(crownBack !== null, 'Missing back Crown emblem on faceted butt');

  // 5. Animated floating glitch fragments (instanced single draw call)
  const anim = cue.userData.cueAnim;
  assert.ok(anim.glitchShards && anim.glitchShards.count >= 24, 'Expected >= 24 animated glitch fragments');
  const before = new Float32Array(anim.glitchShards.mesh.instanceMatrix.array);
  updateCueVisuals(cue, 0.016, 1.25, 0.0, 'high');
  const mid = new Float32Array(anim.glitchShards.mesh.instanceMatrix.array);
  updateCueVisuals(cue, 0.016, 2.75, 0.95, 'ultra');
  const after = new Float32Array(anim.glitchShards.mesh.instanceMatrix.array);

  let moved = false;
  for (let i = 0; i < before.length; i++) {
    if (Math.abs(before[i] - mid[i]) > 1e-5 || Math.abs(mid[i] - after[i]) > 1e-5) {
      moved = true;
      break;
    }
  }
  assert.ok(moved, 'Animated glitch fragments must update instance transforms over time & charge');

  // 6. Controlled transmission drops cleanly to 0 on performance mode and restores on high/ultra
  updateCueVisuals(cue, 0.016, 3.0, 0.2, 'performance');
  for (const mat of transparentCrystalMats) {
    assert.equal(mat.transmission, 0, 'Performance preset should disable heavy transmission pass');
  }
  updateCueVisuals(cue, 0.016, 3.2, 0.2, 'high');
  for (const mat of transparentCrystalMats) {
    assert.ok(mat.transmission > 0.25, 'High preset should restore controlled transmission');
  }
});

test('GOLDEN EMPEROR cue builds separate living 3D articulated serpent with CatmullRomCurve3 wrap, instanced scales, head/jaw/fangs/tongue, zero shaft penetration, and equip/shot/idle animations', () => {
  installCanvasStub();

  const def = getCueDef('golden_emperor');
  assert.equal(def.name, 'GOLDEN EMPEROR');

  const cue = buildCueStick3D('golden_emperor');
  const anim = cue.userData.cueAnim;
  const rig = anim.serpentRig;
  assert.ok(rig, 'Expected GoldenEmperorSerpentRig attached to golden_emperor cue');
  assert.ok(rig.initialCurve instanceof THREE.CatmullRomCurve3, 'Expected CatmullRomCurve3 initial wrap path');

  // Verify separate articulated 3D anatomy & Crown butt cap emblems exist
  const requiredNames = [
    'GoldenEmperorSerpentRig',
    'SerpentLivingBody',
    'SerpentHeadGroup',
    'SerpentJawPivot',
    'SerpentForkedTongue',
    'SerpentEyeLeft',
    'SerpentEyeRight',
    'SerpentHornLeft',
    'SerpentHornRight',
    'SerpentUpperFangLeft',
    'SerpentIvoryScalesInstanced',
    'SerpentGoldCrestsInstanced',
    'EmperorCrownFront',
    'EmperorCrownBack',
    'EmperorButtEndCrown',
  ];
  for (const name of requiredNames) {
    assert.ok(cue.getObjectByName(name), `Missing required 3D part: ${name}`);
  }

  // Verify InstancedMesh scales and MeshPhysicalMaterial craft
  assert.ok(rig.ivoryScalesInst instanceof THREE.InstancedMesh && rig.ivoryScalesInst.count >= 120);
  assert.ok(rig.goldCrestInst instanceof THREE.InstancedMesh && rig.goldCrestInst.count >= 50);
  assert.ok(rig.ivoryScalesInst.material instanceof THREE.MeshPhysicalMaterial);

  // Capture baseline vertices & scale transforms
  const posAttr = rig.bodyMesh.geometry.attributes.position as THREE.BufferAttribute;
  const bodyBefore = new Float32Array(posAttr.array as Float32Array);
  const scalesBefore = new Float32Array(rig.ivoryScalesInst.instanceMatrix.array);

  // Step autonomous idle + curiosity + tongue flick over 6.5 seconds (delta-time driven)
  let sawTongueFlick = false;
  let simTime = 0;
  for (let step = 0; step < 260; step++) {
    simTime += 0.025;
    updateCueVisuals(cue, 0.025, simTime, 0.0, 'high');
    const diag = rig.getAnimDiagnostics();
    assert.ok(
      diag.minShaftClearance >= 0.0005,
      `Serpent body intersected cue shaft at t=${simTime.toFixed(2)}s (clearance=${diag.minShaftClearance})`
    );
    if (diag.tongueExtended) sawTongueFlick = true;
  }
  assert.ok(sawTongueFlick, 'Expected autonomous serpent forked tongue flick during idle/curiosity cycle');

  // Confirm continuous body vertices & attached instanced scales genuinely moved
  const bodyAfter = posAttr.array as Float32Array;
  const scalesAfter = rig.ivoryScalesInst.instanceMatrix.array;
  let bodyMoved = false;
  let scalesMoved = false;
  for (let i = 0; i < bodyBefore.length; i++) {
    if (Math.abs(bodyBefore[i] - bodyAfter[i]) > 1e-4) {
      bodyMoved = true;
      break;
    }
  }
  for (let i = 0; i < scalesBefore.length; i++) {
    if (Math.abs(scalesBefore[i] - scalesAfter[i]) > 1e-4) {
      scalesMoved = true;
      break;
    }
  }
  assert.ok(bodyMoved, 'Serpent body geometry must slither smoothly over time');
  assert.ok(scalesMoved, 'Instanced scales must move locked to the live serpentine body');

  // Test Equip Wake-Up Animation (head raises, mouth opens wide, golden energy surges)
  const idleEyeGlow = rig.getAnimDiagnostics().eyeEmissiveIntensity;
  triggerCueEquipAnimation(cue);
  let maxWakeJaw = 0;
  let maxWakeRaise = 0;
  let maxWakeEye = 0;
  for (let step = 0; step < 90; step++) {
    simTime += 0.025;
    updateCueVisuals(cue, 0.025, simTime, 0.0, 'ultra');
    const diag = rig.getAnimDiagnostics();
    assert.ok(diag.minShaftClearance >= 0.0005, 'Equip wake animation must preserve zero shaft penetration');
    if (diag.jawOpenRad > maxWakeJaw) maxWakeJaw = diag.jawOpenRad;
    if (diag.headRaiseOffset > maxWakeRaise) maxWakeRaise = diag.headRaiseOffset;
    if (diag.eyeEmissiveIntensity > maxWakeEye) maxWakeEye = diag.eyeEmissiveIntensity;
  }
  assert.ok(maxWakeJaw > 0.35, `Expected wake-up mouth opening > 0.35 rad, got ${maxWakeJaw.toFixed(3)}`);
  assert.ok(maxWakeRaise > 0.005, `Expected wake-up head raise > 5mm, got ${maxWakeRaise.toFixed(4)}`);
  assert.ok(maxWakeEye > idleEyeGlow + 0.6, 'Expected wake-up golden eye flare');

  // Test Shot Reaction Animation (recoil + golden scale flash, then smooth settle)
  triggerCueShotReaction(cue, 0.92);
  let maxShotEye = 0;
  for (let step = 0; step < 50; step++) {
    simTime += 0.025;
    updateCueVisuals(cue, 0.025, simTime, 0.0, 'high');
    const diag = rig.getAnimDiagnostics();
    assert.ok(diag.minShaftClearance >= 0.0005, 'Shot reaction must preserve zero shaft penetration');
    if (diag.eyeEmissiveIntensity > maxShotEye) maxShotEye = diag.eyeEmissiveIntensity;
  }
  assert.ok(maxShotEye > idleEyeGlow + 0.7, 'Expected shot reaction golden eye & scale energy flare');
  assert.equal(rig.getAnimDiagnostics().shotActive, false, 'Shot reaction should settle smoothly back to idle');

  // Verify clean resource disposal when cue is unloaded
  const parent = new THREE.Group();
  parent.add(cue);
  disposeObject3D(cue);
  assert.equal(parent.children.length, 0, 'disposeObject3D must cleanly detach and release cue resources');
});

test('All 19 cues have unique particle textures, distinct motion archetypes, verified WebP assets, and smooth runtime updates', () => {
  installCanvasStub();
  const rootDir = process.cwd();
  const manifestPath = path.join(rootDir, 'public', 'fx', 'particles', 'manifest.json');
  assert.ok(fs.existsSync(manifestPath), 'public/fx/particles/manifest.json provenance manifest must exist');
  const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8')) as {
    assets: Array<{ cueId: string; file: string; pack: string; author: string; sourceUrl: string }>;
  };

  const textureSet = new Set<string>();
  const motionSet = new Set<string>();
  const motifSet = new Set<string>();

  for (const cueDef of CUES_CATALOG) {
    const profile = CUE_PARTICLE_PROFILES[cueDef.id];
    assert.ok(profile, `Missing particle profile for cue ${cueDef.id}`);
    textureSet.add(profile.textureFile);
    motionSet.add(profile.motion);
    motifSet.add(profile.motif);

    // Verify exported normalized WebP sprite exists on disk
    const assetPath = path.join(rootDir, 'public', profile.textureFile);
    assert.ok(fs.existsSync(assetPath), `Missing WebP particle texture at ${assetPath}`);
    assert.ok(fs.statSync(assetPath).size > 512, `WebP particle texture ${profile.textureFile} looks unexpectedly tiny`);

    // Verify provenance entry exists in manifest.json
    const mEntry = manifest.assets.find((a) => a.cueId === cueDef.id);
    assert.ok(mEntry, `Missing manifest.json provenance entry for ${cueDef.id}`);
    assert.equal(mEntry.file, profile.textureFile);

    // Build 3D cue mesh & verify live particle system updates cleanly across presets
    const cueObj = buildCueStick3D(cueDef.id);
    const anim = cueObj.userData.cueAnim as {
      particles?: CueParticleSystem;
      serpentRig?: { particleSys: CueParticleSystem };
    };
    const pSys = anim.particles ?? anim.serpentRig?.particleSys;
    assert.ok(pSys, `Cue ${cueDef.id} must attach a live CueParticleSystem`);
    assert.equal(pSys.profile.cueId, cueDef.id);

    const posBefore = Float32Array.from(pSys.positions);
    updateCueVisuals(cueObj, 0.016, 1.35, 0.45, 'high');
    updateCueVisuals(cueObj, 0.016, 2.75, 0.8, 'performance');
    updateCueVisuals(cueObj, 0.016, 4.15, 0.2, 'ultra');

    let moved = false;
    for (let i = 0; i < pSys.positions.length; i++) {
      assert.ok(Number.isFinite(pSys.positions[i]), `Non-finite particle position in ${cueDef.id}`);
      if (Math.abs(pSys.positions[i] - posBefore[i]) > 1e-4) moved = true;
    }
    for (let i = 0; i < pSys.count; i++) {
      assert.ok(Number.isFinite(pSys.sizes[i]) && pSys.sizes[i] >= 0, `Invalid particle size in ${cueDef.id}`);
      assert.ok(Number.isFinite(pSys.angles[i]), `Invalid particle angle in ${cueDef.id}`);
      assert.ok(Number.isFinite(pSys.alphas[i]) && pSys.alphas[i] >= 0 && pSys.alphas[i] <= 1, `Invalid particle alpha in ${cueDef.id}`);
    }
    assert.ok(moved, `Floating particles for ${cueDef.id} must animate smoothly over time`);
    disposeObject3D(cueObj);
  }

  assert.equal(textureSet.size, CUES_CATALOG.length, 'Every single cue must use a unique particle texture file');
  assert.equal(motionSet.size, CUES_CATALOG.length, 'Every single cue must have a distinct particle motion archetype');
  assert.equal(motifSet.size, CUES_CATALOG.length, 'Every single cue must have a unique particle motif');
});

test('HALLOW REAPER Limited Edition cue builds sculpted jack-o-lantern pommel, curved flame horn, purple mummy wrap, mini pumpkin joint, flapping bats, dual spectral aura, and ghost particles', () => {
  installCanvasStub();
  const def = getCueDef('hallow_reaper');
  assert.equal(def.rarity, 'Limited Edition');
  assert.equal(def.isLimitedEdition, true);
  assert.ok(def.unlockCost >= 8000, 'Limited Edition cue must be premium-priced');
  assert.equal(def.effectStyle, 'hallow');

  const cue = buildCueStick3D('hallow_reaper');
  const names = new Set<string>();
  cue.traverse((o) => {
    if (o.name) names.add(o.name);
  });

  for (const required of [
    'HallowGnarledForearm',
    'HallowFlameRoot_0',
    'HallowMiniPumpkinJoint',
    'HallowPurpleMummyWrap',
    'HallowButtPumpkinPommel',
    'HallowBlazingFlameHorn',
    'HallowDualSpectralAura',
    'HallowSpectralRibbon_0',
    'HallowBat_0',
    'HallowEmberSparks',
  ]) {
    assert.ok(names.has(required), `Missing required sculpted HALLOW REAPER part: ${required}`);
  }

  // Trigger equip wake & shot reaction and step smoothly across quality presets
  triggerCueEquipAnimation(cue);
  updateCueVisuals(cue, 0.016, 0.5, 0.25, 'ultra');
  triggerCueShotReaction(cue, 0.95);
  updateCueVisuals(cue, 0.016, 1.2, 0.95, 'high');
  updateCueVisuals(cue, 0.016, 2.0, 0.0, 'performance');

  disposeObject3D(cue);
});

test('CueShowroom displays cue name and stats cleanly without long cue captions', () => {
  const showroomSrc = fs.readFileSync(path.join(process.cwd(), 'src', 'ui', 'CueShowroom.tsx'), 'utf8');
  assert.ok(!showroomSrc.includes('cue.subtitle'), 'CueShowroom must not render cue.subtitle');
  assert.ok(!showroomSrc.includes('cue.description'), 'CueShowroom must not render cue.description');
  assert.ok(!showroomSrc.includes('cue.vfxSummary'), 'CueShowroom must not render cue.vfxSummary');
  assert.ok(!showroomSrc.includes('cue.unlockRequirementText'), 'CueShowroom must not render long unlock caption');
  assert.ok(showroomSrc.includes('cue.name'), 'CueShowroom must render cue.name');
  assert.ok(showroomSrc.includes('stats.power') && showroomSrc.includes('stats.aim'), 'CueShowroom must render cue stats');
});


test('all 19 cues have a unique bespoke aim guideline style', async () => {
  const { CUE_GUIDE_STYLES, getCueGuideStyle } = await import('../src/render/CueGuideStyles');
  assert.equal(CUES_CATALOG.length, 19);
  const patterns = new Set<number>();
  const names = new Set<string>();
  for (const cue of CUES_CATALOG) {
    const style = CUE_GUIDE_STYLES[cue.id];
    assert.ok(style, `missing guideline style for ${cue.id}`);
    assert.equal(getCueGuideStyle(cue.id).cueId, cue.id);
    assert.ok(style.patternId >= 0 && style.patternId <= 18);
    patterns.add(style.patternId);
    names.add(style.styleName);
  }
  assert.equal(patterns.size, 19, 'every cue needs a distinct shader pattern');
  assert.equal(names.size, 19, 'every cue needs a distinct style name');
});

test('GameHUD separates TOP/3D loop from the lower-left FREE button and exposes in-game settings', () => {
  const hud = fs.readFileSync(path.join(process.cwd(), 'src/ui/GameHUD.tsx'), 'utf8');
  const css = fs.readFileSync(path.join(process.cwd(), 'src/styles/theme.css'), 'utf8');
  assert.match(hud, /onClick=\{toggleTop3DCamera\}/);
  assert.match(hud, /onClick=\{toggleFreeCamera\}/);
  assert.match(hud, /arena-free-btn/);
  assert.match(hud, /onOpenSettings\(\)/);
  assert.match(hud, /aimWheelPosition === 'right'/);
  assert.match(hud, /aimWheelPosition === 'bottom'/);
  assert.match(css, /\.arena-free-btn\s*\{[^}]*left:/);
  assert.match(css, /\.arena-aim-wheel-shell\.vertical/);
});
