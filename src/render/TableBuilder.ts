import * as THREE from 'three';
import {
  getDecorOption,
  getFeltOption,
  getPocketOption,
  getRailOption,
  getTableDef,
} from '../catalog/TablesCatalog';
import {
  CORNER_POCKET_GAP,
  CUSHION_HEIGHT,
  TABLE_HALF_LENGTH,
  TABLE_HALF_WIDTH,
  TABLE_PLAY_LENGTH,
  TABLE_PLAY_WIDTH,
} from '../core/constants';
import type { TableCustomization } from '../core/types';
import { SIDE_GAP, TableGeometry } from '../physics/TableGeometry';
import { createFeltTexture, createSurfaceTexture } from './ProceduralTextures';

/**
 * Builds visually distinct, architecturally unique 3D pool tables for all 6 themes
 * while keeping exact regulation collision geometry and high competitive readability.
 */
export function buildPoolTable3D(
  customization: TableCustomization,
  tableGeo: TableGeometry
): THREE.Group {
  const root = new THREE.Group();
  root.name = `PoolTable_${customization.tableId}`;

  const tableDef = getTableDef(customization.tableId);
  const feltOpt = getFeltOption(customization.feltId);
  const railOpt = getRailOption(customization.railId);
  const pocketOpt = getPocketOption(customization.pocketId);
  const decorOpt = getDecorOption(customization.decorId);

  const hl = TABLE_HALF_LENGTH;
  const hw = TABLE_HALF_WIDTH;
  const cg = CORNER_POCKET_GAP;
  const sg = SIDE_GAP;
  const railW = 0.135;
  const railH = 0.056;

  // Materials
  const feltTex = createFeltTexture(feltOpt.colorHex, feltOpt.secondaryHex ?? feltOpt.colorHex);
  const feltMat = new THREE.MeshStandardMaterial({
    map: feltTex,
    roughness: feltOpt.roughness,
    metalness: 0.0,
  });

  const cushionClothMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color(feltOpt.colorHex).multiplyScalar(0.88),
    roughness: 0.9,
    metalness: 0.0,
  });

  const railTex = createSurfaceTexture(
    railOpt.textureKind,
    railOpt.colorHex,
    railOpt.secondaryHex ?? tableDef.apronHex
  );
  const railMat = new THREE.MeshStandardMaterial({
    map: railTex,
    roughness: railOpt.roughness,
    metalness: railOpt.metalness,
  });

  const apronMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color(tableDef.apronHex),
    roughness: Math.min(0.85, railOpt.roughness + 0.14),
    metalness: railOpt.metalness,
  });

  const pocketHardwareMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color(pocketOpt.colorHex),
    roughness: pocketOpt.roughness,
    metalness: pocketOpt.metalness,
  });

  const pocketLinerMat = new THREE.MeshStandardMaterial({
    color: 0x0a0909,
    roughness: 0.95,
    metalness: 0.05,
  });

  const isEmissiveDecor =
    decorOpt.id === 'decor_led_strip' ||
    decorOpt.id === 'decor_ember_seams' ||
    decorOpt.id === 'decor_spectral_rings';

  const decorMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color(decorOpt.colorHex),
    roughness: decorOpt.roughness,
    metalness: decorOpt.metalness,
    emissive: isEmissiveDecor ? new THREE.Color(decorOpt.colorHex) : new THREE.Color(0x000000),
    emissiveIntensity: isEmissiveDecor ? 0.85 : 0.0,
  });

  // =========================================================================
  // 1. SLATE BED & PLAYING SURFACE (y = 0)
  // =========================================================================
  const slateGeo = new THREE.BoxGeometry(TABLE_PLAY_LENGTH + 0.12, 0.04, TABLE_PLAY_WIDTH + 0.12);
  const slateMesh = new THREE.Mesh(slateGeo, feltMat);
  slateMesh.position.set(0, -0.02, 0);
  slateMesh.receiveShadow = true;
  root.add(slateMesh);

  // Dark sub-cabinet box
  const cabinetGeo = new THREE.BoxGeometry(
    TABLE_PLAY_LENGTH + railW * 1.85,
    0.16,
    TABLE_PLAY_WIDTH + railW * 1.85
  );
  const cabinetMesh = new THREE.Mesh(cabinetGeo, apronMat);
  cabinetMesh.position.set(0, -0.11, 0);
  cabinetMesh.castShadow = true;
  cabinetMesh.receiveShadow = true;
  root.add(cabinetMesh);

  // =========================================================================
  // 2. SIX CUSHION RUBBER NOSES + TOP WOOD/CARBON/STONE RAILS
  // =========================================================================
  const cushionThick = 0.042;
  const cushionH = CUSHION_HEIGHT;

  const addRailSegment = (
    len: number,
    posX: number,
    posZ: number,
    rotY: number,
    isLong: boolean
  ) => {
    const group = new THREE.Group();
    group.position.set(posX, 0, posZ);
    group.rotation.y = rotY;

    // Angled cushion nose facing inward (+Z in local coords)
    const cushGeo = new THREE.BoxGeometry(len, cushionH, cushionThick);
    const cush = new THREE.Mesh(cushGeo, cushionClothMat);
    cush.position.set(0, cushionH * 0.5, -cushionThick * 0.5);
    cush.castShadow = true;
    cush.receiveShadow = true;
    group.add(cush);

    // Outer rail cap (distinct bevel per table theme)
    const capDepth = railW;
    const capGeo =
      tableDef.id === 'neon_pulse' || tableDef.id === 'glacier'
        ? createChamferedBarGeometry(len + 0.012, railH, capDepth)
        : new THREE.BoxGeometry(len + 0.012, railH, capDepth);
    const cap = new THREE.Mesh(capGeo, railMat);
    cap.position.set(0, railH * 0.5 - 0.004, -cushionThick - capDepth * 0.5 + 0.012);
    cap.castShadow = true;
    cap.receiveShadow = true;
    group.add(cap);

    // Decorative rail trim line along outer skirt (never on the felt!)
    const trimGeo = new THREE.BoxGeometry(len + 0.01, 0.009, 0.01);
    const trim = new THREE.Mesh(trimGeo, decorMat);
    trim.position.set(0, -0.025, -cushionThick - capDepth + 0.01);
    group.add(trim);

    // Regulation diamond sights (3 sights per long half-rail, 3 on short rail)
    const sightOffsets = isLong ? [-len * 0.31, 0, len * 0.31] : [-len * 0.28, 0, len * 0.28];
    for (const sx of sightOffsets) {
      const sightGeo =
        tableDef.id === 'celestial'
          ? new THREE.OctahedronGeometry(0.0085, 0)
          : tableDef.id === 'glacier'
            ? new THREE.ConeGeometry(0.007, 0.004, 4)
            : new THREE.BoxGeometry(0.012, 0.003, 0.012);
      const sight = new THREE.Mesh(sightGeo, decorMat);
      sight.position.set(sx, railH - 0.003, -cushionThick - capDepth * 0.45);
      if (tableDef.id !== 'glacier') {
        sight.rotation.y = Math.PI * 0.25;
      }
      group.add(sight);
    }

    root.add(group);
  };

  const longHalfLen = hl - cg - sg;
  const longHalfMid = (hl - cg + sg) * 0.5;
  const shortLen = TABLE_PLAY_WIDTH - cg * 2;

  // Top-left & Top-right long rails (inward normal +Z -> rotY = 0)
  addRailSegment(longHalfLen, -longHalfMid, -hw, 0, true);
  addRailSegment(longHalfLen, longHalfMid, -hw, 0, true);
  // Bottom-left & Bottom-right long rails (inward normal -Z -> rotY = PI)
  addRailSegment(longHalfLen, -longHalfMid, hw, Math.PI, true);
  addRailSegment(longHalfLen, longHalfMid, hw, Math.PI, true);
  // Left short rail (inward normal +X -> rotY = PI/2)
  addRailSegment(shortLen, -hl, 0, Math.PI / 2, false);
  // Right short rail (inward normal -X -> rotY = -PI/2)
  addRailSegment(shortLen, hl, 0, -Math.PI / 2, false);

  // =========================================================================
  // 3. SIX POCKET CUPS, HARDWARE CASTINGS & CORNER BOLSTERS
  // =========================================================================
  for (const p of tableGeo.pockets) {
    const pGroup = new THREE.Group();
    pGroup.position.set(p.dropX, 0, p.dropZ);

    // Dark pocket well
    const wellRadius = p.kind === 'corner' ? 0.072 : 0.066;
    const wellGeo = new THREE.CylinderGeometry(wellRadius, wellRadius * 0.84, 0.14, 24);
    const well = new THREE.Mesh(wellGeo, pocketLinerMat);
    well.position.y = -0.068;
    pGroup.add(well);

    // Outer metallic/stone pocket collar ring
    const ringGeo = new THREE.TorusGeometry(wellRadius + 0.012, 0.014, 12, 24);
    const ring = new THREE.Mesh(ringGeo, pocketHardwareMat);
    ring.rotation.x = Math.PI / 2;
    ring.position.y = railH * 0.52;
    ring.castShadow = true;
    pGroup.add(ring);

    // Subtle spectral / ember / pulse inner rim accent on themed tables
    if (
      tableDef.id === 'phantom' ||
      tableDef.id === 'inferno' ||
      tableDef.id === 'neon_pulse' ||
      decorOpt.id === 'decor_spectral_rings'
    ) {
      const glowRing = new THREE.Mesh(
        new THREE.TorusGeometry(wellRadius * 0.94, 0.004, 8, 24),
        decorMat
      );
      glowRing.rotation.x = Math.PI / 2;
      glowRing.position.y = -0.008;
      pGroup.add(glowRing);
    }

    // Corner bolster cap wrapping the outer corner joint
    if (p.kind === 'corner') {
      const sx = Math.sign(p.x);
      const sz = Math.sign(p.z);
      const bolster = new THREE.Mesh(
        new THREE.CylinderGeometry(0.092, 0.098, railH + 0.012, 16),
        pocketHardwareMat
      );
      bolster.position.set(sx * 0.048, railH * 0.45, sz * 0.048);
      bolster.castShadow = true;
      pGroup.add(bolster);
    }

    root.add(pGroup);
  }

  // =========================================================================
  // 4. TABLE-UNIQUE ARCHITECTURAL PEDESTALS, LEGS & DECORATIVE TRIM
  // =========================================================================
  addUniqueTableArchitecture(root, tableDef.id, railMat, apronMat, pocketHardwareMat, decorMat);

  // =========================================================================
  // 5. OVERHEAD CHAMPIONSHIP BILLIARD LAMP CANOPY (high above table, never clips!)
  // =========================================================================
  const lampGroup = new THREE.Group();
  lampGroup.position.set(0, 1.52, 0);

  const bar = new THREE.Mesh(new THREE.BoxGeometry(1.65, 0.035, 0.055), pocketHardwareMat);
  lampGroup.add(bar);

  const shadeMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color(tableDef.apronHex).lerp(new THREE.Color(tableDef.accentHex), 0.25),
    roughness: 0.3,
    metalness: 0.55,
  });
  const bulbMat = new THREE.MeshBasicMaterial({
    color: new THREE.Color(tableDef.keyLightHex),
  });

  for (const lx of [-0.62, 0, 0.62]) {
    const shade = new THREE.Mesh(
      new THREE.ConeGeometry(0.18, 0.14, 18, 1, true),
      shadeMat
    );
    shade.position.set(lx, -0.08, 0);
    lampGroup.add(shade);

    const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.045, 12, 8), bulbMat);
    bulb.position.set(lx, -0.1, 0);
    lampGroup.add(bulb);
  }
  root.add(lampGroup);

  return root;
}

function createChamferedBarGeometry(w: number, h: number, d: number): THREE.BufferGeometry {
  const shape = new THREE.Shape();
  const ch = 0.012;
  const hw = d * 0.5;
  const hh = h * 0.5;
  shape.moveTo(-hw + ch, -hh);
  shape.lineTo(hw - ch, -hh);
  shape.lineTo(hw, -hh + ch);
  shape.lineTo(hw, hh - ch);
  shape.lineTo(hw - ch, hh);
  shape.lineTo(-hw + ch, hh);
  shape.lineTo(-hw, hh - ch);
  shape.lineTo(-hw, -hh + ch);
  shape.closePath();

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: w,
    bevelEnabled: false,
  });
  geo.center();
  geo.rotateY(Math.PI / 2);
  return geo;
}

function addUniqueTableArchitecture(
  root: THREE.Group,
  tableId: TableCustomization['tableId'],
  railMat: THREE.Material,
  apronMat: THREE.Material,
  metalMat: THREE.Material,
  decorMat: THREE.Material
): void {
  const legY = -0.5;
  const legX = 0.92;
  const legZ = 0.44;

  if (tableId === 'royal_oak') {
    // Classic turned fluted heritage club legs with brass claw feet
    for (const sx of [-1, 1]) {
      for (const sz of [-1, 1]) {
        const leg = new THREE.Group();
        leg.position.set(sx * legX, legY, sz * legZ);
        const upper = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.062, 0.34, 16), railMat);
        upper.position.y = 0.16;
        const bulge = new THREE.Mesh(new THREE.SphereGeometry(0.078, 16, 12), railMat);
        bulge.position.y = 0.0;
        const lower = new THREE.Mesh(new THREE.CylinderGeometry(0.056, 0.042, 0.3, 16), railMat);
        lower.position.y = -0.17;
        const foot = new THREE.Mesh(new THREE.CylinderGeometry(0.052, 0.065, 0.055, 16), metalMat);
        foot.position.y = -0.34;
        leg.add(upper, bulge, lower, foot);
        root.add(leg);
      }
    }
    // Carved center brass apron plaques
    for (const sz of [-1, 1]) {
      const plaque = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.065, 0.014), metalMat);
      plaque.position.set(0, -0.11, sz * (TABLE_HALF_WIDTH + 0.125));
      root.add(plaque);
    }
  } else if (tableId === 'neon_pulse') {
    // Futuristic canted carbon twin-monolith A-frame legs with recessed light rails
    for (const sx of [-1, 1]) {
      const frame = new THREE.Group();
      frame.position.set(sx * 0.78, -0.48, 0);
      const strut = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.68, 0.96), railMat);
      strut.rotation.z = sx * 0.16;
      const spine = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.04, 1.02), metalMat);
      spine.position.y = -0.32;
      const led = new THREE.Mesh(new THREE.BoxGeometry(0.018, 0.56, 0.025), decorMat);
      led.position.set(sx * 0.075, 0, 0.46);
      const ledBack = led.clone();
      ledBack.position.z = -0.46;
      frame.add(strut, spine, led, ledBack);
      root.add(frame);
    }
    // Horizontal crossbeam
    const beam = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.06, 0.16), apronMat);
    beam.position.set(0, -0.58, 0);
    root.add(beam);
  } else if (tableId === 'inferno') {
    // Heavy chiseled octagonal volcanic stone plinths with molten magma channels
    for (const sx of [-1, 1]) {
      const plinth = new THREE.Group();
      plinth.position.set(sx * 0.72, -0.5, 0);
      const body = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.3, 0.64, 8), railMat);
      const collar = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.26, 0.05, 8), metalMat);
      collar.position.y = 0.28;
      const magmaBand = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.26, 0.032, 8), decorMat);
      magmaBand.position.y = 0.0;
      plinth.add(body, collar, magmaBand);
      root.add(plinth);
    }
    // Forged iron under-apron rivets
    for (let i = -3; i <= 3; i++) {
      for (const sz of [-1, 1]) {
        const rivet = new THREE.Mesh(new THREE.OctahedronGeometry(0.016, 0), decorMat);
        rivet.position.set(i * 0.34, -0.11, sz * (TABLE_HALF_WIDTH + 0.125));
        root.add(rivet);
      }
    }
  } else if (tableId === 'glacier') {
    // Angular faceted crystalline V-supports with ice-chrome foot plates
    for (const sx of [-1, 1]) {
      const support = new THREE.Group();
      support.position.set(sx * 0.76, -0.48, 0);
      const shardA = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.72, 0.22), railMat);
      shardA.position.set(0, 0, 0.24);
      shardA.rotation.x = 0.26;
      const shardB = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.72, 0.22), railMat);
      shardB.position.set(0, 0, -0.24);
      shardB.rotation.x = -0.26;
      const base = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.04, 0.92), metalMat);
      base.position.y = -0.34;
      support.add(shardA, shardB, base);
      root.add(support);
    }
  } else if (tableId === 'phantom') {
    // Sculpted arched Nero Marquina black marble pedestals with spectral rings
    for (const sx of [-1, 1]) {
      const col = new THREE.Group();
      col.position.set(sx * 0.74, -0.5, 0);
      const main = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.64, 0.76), railMat);
      const trim = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.025, 0.78), decorMat);
      trim.position.y = 0.14;
      const trim2 = trim.clone();
      trim2.position.y = -0.18;
      const plinth = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.06, 0.88), metalMat);
      plinth.position.y = -0.32;
      col.add(main, trim, trim2, plinth);
      root.add(col);
    }
  } else {
    // CELESTIAL: Twin observatory ring pedestals with concentric brass astrolabe arcs
    for (const sx of [-1, 1]) {
      const astro = new THREE.Group();
      astro.position.set(sx * 0.74, -0.49, 0);
      const pillar = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.18, 0.64, 24), railMat);
      const outerRing = new THREE.Mesh(new THREE.TorusGeometry(0.28, 0.016, 12, 32), decorMat);
      outerRing.rotation.y = Math.PI / 2;
      const innerRing = new THREE.Mesh(new THREE.TorusGeometry(0.21, 0.012, 10, 28), metalMat);
      innerRing.rotation.x = Math.PI / 3;
      const base = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.32, 0.055, 24), metalMat);
      base.position.y = -0.32;
      astro.add(pillar, outerRing, innerRing, base);
      root.add(astro);
    }
  }
}

/** Builds the luxury dark championship club hall environment around the table */
export function buildClubRoom3D(): THREE.Group {
  const room = new THREE.Group();
  room.name = 'ClubEnvironment';

  // Wide low-gloss architectural dark hardwood floor
  const floorTex = createSurfaceTexture('wood', '#1A1614', '#100E0D');
  floorTex.repeat.set(6, 6);
  const floorMat = new THREE.MeshStandardMaterial({
    map: floorTex,
    roughness: 0.65,
    metalness: 0.08,
  });
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(18, 18), floorMat);
  floor.rotation.x = -Math.PI / 2;
  floor.position.y = -0.84;
  floor.receiveShadow = true;
  room.add(floor);

  // Subtle woven dark rug directly beneath the pool table
  const rugMat = new THREE.MeshStandardMaterial({
    color: 0x161413,
    roughness: 0.94,
    metalness: 0.0,
  });
  const rug = new THREE.Mesh(new THREE.BoxGeometry(3.9, 0.008, 2.55), rugMat);
  rug.position.y = -0.835;
  rug.receiveShadow = true;
  room.add(rug);

  const rugTrim = new THREE.Mesh(
    new THREE.BoxGeometry(3.96, 0.006, 2.61),
    new THREE.MeshStandardMaterial({ color: 0x4a3d28, roughness: 0.7, metalness: 0.25 })
  );
  rugTrim.position.y = -0.837;
  room.add(rugTrim);

  // Distant club lounge walls (subtle architectural depth, never blocks camera!)
  const wallMat = new THREE.MeshStandardMaterial({
    color: 0x131110,
    roughness: 0.88,
    metalness: 0.04,
  });
  const wallConfigs: Array<[number, number, number, number]> = [
    [0, 1.5, -5.8, 0],
    [0, 1.5, 5.8, Math.PI],
    [-6.6, 1.5, 0, Math.PI / 2],
    [6.6, 1.5, 0, -Math.PI / 2],
  ];
  for (const [x, y, z, ry] of wallConfigs) {
    const wall = new THREE.Mesh(new THREE.PlaneGeometry(14, 5.2), wallMat);
    wall.position.set(x, y, z);
    wall.rotation.y = ry;
    room.add(wall);
  }

  // Architectural wall pilasters & warm brass wainscot rail for depth
  const trimMat = new THREE.MeshStandardMaterial({
    color: 0x26201a,
    roughness: 0.55,
    metalness: 0.15,
  });
  for (const x of [-4.2, -1.4, 1.4, 4.2]) {
    const pil = new THREE.Mesh(new THREE.BoxGeometry(0.18, 4.8, 0.12), trimMat);
    pil.position.set(x, 1.4, -5.72);
    room.add(pil);
    const pilBack = pil.clone();
    pilBack.position.z = 5.72;
    room.add(pilBack);
  }

  return room;
}
