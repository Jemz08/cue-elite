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
 * Builds visually distinct, architecturally authentic 3D pool tables for all 6 themes.
 * Features:
 * - True carved-out felt bed with 6 real recessed black pocket openings (balls visibly drop inside!)
 * - Mitered/tapered cloth-wrapped cushion jaws funneling naturally into every corner & side pocket
 * - Curved wrap-around metallic corner castings & side pocket saddle brackets
 * - Molded dark leather inner pocket liners & hanging diamond-mesh drop baskets underneath
 * - Elongated inlaid diamond sights along top rails & sculpted theme-specific aprons/legs
 * - Named OverheadLamp group so the engine automatically hides it in elevated / Top / Free views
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
  const cushionDepth = 0.044;
  const railWoodW = 0.118;
  const railH = 0.056;
  const totalOuterHL = hl + cushionDepth + railWoodW;
  const totalOuterHW = hw + cushionDepth + railWoodW;

  // =========================================================================
  // MATERIALS
  // =========================================================================
  const feltTex = createFeltTexture(feltOpt.colorHex, feltOpt.secondaryHex ?? feltOpt.colorHex);
  const feltMat = new THREE.MeshStandardMaterial({
    map: feltTex,
    roughness: feltOpt.roughness,
    metalness: 0.0,
  });

  const cushionClothMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color(feltOpt.colorHex).multiplyScalar(0.92),
    roughness: 0.88,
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
    roughness: Math.min(0.82, railOpt.roughness + 0.14),
    metalness: railOpt.metalness,
  });

  const pocketHardwareMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color(pocketOpt.colorHex),
    roughness: pocketOpt.roughness,
    metalness: pocketOpt.metalness,
  });

  const leatherMat = new THREE.MeshStandardMaterial({
    color: 0x161414,
    roughness: 0.52,
    metalness: 0.08,
  });

  const pocketAbyssMat = new THREE.MeshBasicMaterial({
    color: 0x050506,
  });

  const netWireMat = new THREE.MeshStandardMaterial({
    color: 0x1f1c1a,
    roughness: 0.72,
    metalness: 0.2,
    wireframe: true,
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
  // 1. REAL CARVED-OUT FELT BED (6 ACTUAL POCKET HOLES CUT THROUGH THE CLOTH!)
  // =========================================================================
  const feltBed = createCarvedFeltMesh(hl, hw, tableGeo, feltMat);
  feltBed.receiveShadow = true;
  root.add(feltBed);

  // Dark interior floor directly below the pocket holes so looking down shows deep shadow wells
  const pocketSubFloor = new THREE.Mesh(
    new THREE.PlaneGeometry(TABLE_PLAY_LENGTH + 0.24, TABLE_PLAY_WIDTH + 0.24),
    pocketAbyssMat
  );
  pocketSubFloor.rotation.x = -Math.PI / 2;
  pocketSubFloor.position.y = -0.155;
  root.add(pocketSubFloor);

  // Stepped solid wooden sub-cabinet & carved apron inset cleanly inside the pocket drop baskets
  const cabinetW = TABLE_PLAY_LENGTH + 0.14;
  const cabinetD = TABLE_PLAY_WIDTH + 0.14;
  const upperApron = new THREE.Mesh(new THREE.BoxGeometry(cabinetW, 0.12, cabinetD), apronMat);
  upperApron.position.set(0, -0.075, 0);
  upperApron.castShadow = true;
  upperApron.receiveShadow = true;
  root.add(upperApron);

  const lowerApron = new THREE.Mesh(
    new THREE.BoxGeometry(cabinetW - 0.14, 0.085, cabinetD - 0.14),
    apronMat
  );
  lowerApron.position.set(0, -0.175, 0);
  lowerApron.castShadow = true;
  lowerApron.receiveShadow = true;
  root.add(lowerApron);

  // Subtle brass / theme trim rail running along the stepped apron border (matching Side View!)
  const trimBarLong = new THREE.Mesh(
    new THREE.BoxGeometry(cabinetW - 0.28, 0.012, 0.012),
    decorMat
  );
  for (const sz of [-1, 1]) {
    const tb = trimBarLong.clone();
    tb.position.set(0, -0.145, sz * (cabinetD * 0.5 - 0.01));
    root.add(tb);
  }
  const trimBarShort = new THREE.Mesh(
    new THREE.BoxGeometry(0.012, 0.012, cabinetD - 0.28),
    decorMat
  );
  for (const sx of [-1, 1]) {
    const tb = trimBarShort.clone();
    tb.position.set(sx * (cabinetW * 0.5 - 0.01), -0.145, 0);
    root.add(tb);
  }

  // =========================================================================
  // 2. SIX TAPERED/MITERED CLOTH CUSHIONS + OUTER WOOD/MATERIAL RAILS + DIAMONDS
  // =========================================================================
  const addRailAndCushion = (params: {
    innerSpan: number;
    outerSpan: number;
    leftMiter: number;
    rightMiter: number;
    posX: number;
    posZ: number;
    rotY: number;
    isLong: boolean;
  }) => {
    const { innerSpan, outerSpan, leftMiter, rightMiter, posX, posZ, rotY, isLong } = params;
    const g = new THREE.Group();
    g.position.set(posX, 0, posZ);
    g.rotation.y = rotY;

    // A. Tapered green cloth cushion jaw (trapezoid in XZ extruded upward to CUSHION_HEIGHT)
    // Local +Z points INWARD toward table center, local -Z points OUTWARD toward wood rail.
    const halfIn = innerSpan * 0.5;
    const cushShape = new THREE.Shape();
    cushShape.moveTo(-halfIn, 0);
    cushShape.lineTo(halfIn, 0);
    cushShape.lineTo(halfIn + rightMiter, cushionDepth);
    cushShape.lineTo(-halfIn - leftMiter, cushionDepth);
    cushShape.closePath();

    const cushGeo = new THREE.ExtrudeGeometry(cushShape, {
      depth: CUSHION_HEIGHT,
      bevelEnabled: true,
      bevelThickness: 0.004,
      bevelSize: 0.003,
      bevelSegments: 2,
    });
    // ExtrudeGeometry builds in XY plane along +Z depth.
    // Rotate X by -PI/2 maps shape +Y -> -Z (outward toward rail) and extrude +Z -> +Y (upward)!
    cushGeo.rotateX(-Math.PI / 2);
    const cushMesh = new THREE.Mesh(cushGeo, cushionClothMat);
    cushMesh.position.y = 0.001;
    cushMesh.castShadow = true;
    cushMesh.receiveShadow = true;
    g.add(cushMesh);

    // B. Outer top rail (walnut / carbon / basalt / ice / marble / lacquer)
    const railGeo =
      tableDef.id === 'neon_pulse' || tableDef.id === 'glacier'
        ? createChamferedBarGeometry(outerSpan, railH, railWoodW)
        : createBeveledRailGeometry(outerSpan, railH, railWoodW);
    const railMesh = new THREE.Mesh(railGeo, railMat);
    railMesh.position.set(0, railH * 0.5 - 0.004, -cushionDepth - railWoodW * 0.5 + 0.006);
    railMesh.castShadow = true;
    railMesh.receiveShadow = true;
    g.add(railMesh);

    // C. Accent outer molding bead along side of rail
    const bead = new THREE.Mesh(new THREE.BoxGeometry(outerSpan, 0.009, 0.01), decorMat);
    bead.position.set(0, -0.002, -cushionDepth - railWoodW + 0.008);
    g.add(bead);

    // D. Regulation elongated diamond sights inlaid flush into top wood rail (matching Rail Detail!)
    const sightOffsets = isLong
      ? [-outerSpan * 0.32, 0, outerSpan * 0.32]
      : [-outerSpan * 0.28, 0, outerSpan * 0.28];

    for (const sx of sightOffsets) {
      const sight = createElongatedDiamondInlay(tableDef.id, decorMat);
      sight.position.set(sx, railH - 0.0032, -cushionDepth - railWoodW * 0.48);
      g.add(sight);
    }

    root.add(g);
  };

  // Exact cushion spans matching TableGeometry.ts physics segments!
  const longInner = hl - cg - sg; // 1.095m
  const longMid = (hl - cg + sg) * 0.5;
  const shortInner = TABLE_PLAY_WIDTH - cg * 2; // 1.08m

  // Corner ends flare out ~0.042m into pocket jaw; side ends flare ~0.022m into side pocket mouth
  const cornerMiter = 0.042;
  const sideMiter = 0.02;

  // Top-left & Top-right long rails (inward +Z -> rotY = 0)
  // Top-left: local -X is corner, local +X is side pocket
  addRailAndCushion({
    innerSpan: longInner,
    outerSpan: longInner + 0.02,
    leftMiter: cornerMiter,
    rightMiter: sideMiter,
    posX: -longMid,
    posZ: -hw,
    rotY: 0,
    isLong: true,
  });
  // Top-right: local -X is side pocket, local +X is corner
  addRailAndCushion({
    innerSpan: longInner,
    outerSpan: longInner + 0.02,
    leftMiter: sideMiter,
    rightMiter: cornerMiter,
    posX: longMid,
    posZ: -hw,
    rotY: 0,
    isLong: true,
  });

  // Bottom-left & Bottom-right long rails (inward -Z -> rotY = PI)
  // Under rotY = PI, local +X points world -X (corner on bottom-left!)
  addRailAndCushion({
    innerSpan: longInner,
    outerSpan: longInner + 0.02,
    leftMiter: sideMiter,
    rightMiter: cornerMiter,
    posX: -longMid,
    posZ: hw,
    rotY: Math.PI,
    isLong: true,
  });
  addRailAndCushion({
    innerSpan: longInner,
    outerSpan: longInner + 0.02,
    leftMiter: cornerMiter,
    rightMiter: sideMiter,
    posX: longMid,
    posZ: hw,
    rotY: Math.PI,
    isLong: true,
  });

  // Left short rail (inward +X -> rotY = PI/2)
  addRailAndCushion({
    innerSpan: shortInner,
    outerSpan: shortInner + 0.02,
    leftMiter: cornerMiter,
    rightMiter: cornerMiter,
    posX: -hl,
    posZ: 0,
    rotY: Math.PI / 2,
    isLong: false,
  });
  // Right short rail (inward -X -> rotY = -PI/2)
  addRailAndCushion({
    innerSpan: shortInner,
    outerSpan: shortInner + 0.02,
    leftMiter: cornerMiter,
    rightMiter: cornerMiter,
    posX: hl,
    posZ: 0,
    rotY: -Math.PI / 2,
    isLong: false,
  });

  // =========================================================================
  // 3. REALISTIC CORNER & SIDE POCKETS (CASTINGS, LEATHER LINERS & DROP NETS!)
  // =========================================================================
  for (const p of tableGeo.pockets) {
    if (p.kind === 'corner') {
      const cornerAssembly = buildCornerPocketAssembly({
        sx: Math.sign(p.x),
        sz: Math.sign(p.z),
        pocketX: p.dropX,
        pocketZ: p.dropZ,
        outerHL: totalOuterHL,
        outerHW: totalOuterHW,
        railH,
        hardwareMat: pocketHardwareMat,
        leatherMat,
        abyssMat: pocketAbyssMat,
        netMat: netWireMat,
        decorMat,
        hasGlowRim:
          tableDef.id === 'phantom' ||
          tableDef.id === 'inferno' ||
          tableDef.id === 'neon_pulse' ||
          decorOpt.id === 'decor_spectral_rings',
      });
      root.add(cornerAssembly);
    } else {
      const sideAssembly = buildSidePocketAssembly({
        sz: Math.sign(p.z),
        pocketZ: p.dropZ,
        outerHW: totalOuterHW,
        railH,
        hardwareMat: pocketHardwareMat,
        leatherMat,
        abyssMat: pocketAbyssMat,
        netMat: netWireMat,
        decorMat,
        hasGlowRim:
          tableDef.id === 'phantom' ||
          tableDef.id === 'inferno' ||
          tableDef.id === 'neon_pulse' ||
          decorOpt.id === 'decor_spectral_rings',
      });
      root.add(sideAssembly);
    }
  }

  // =========================================================================
  // 4. TABLE-UNIQUE ARCHITECTURAL PEDESTALS & LEGS
  // =========================================================================
  addUniqueTableArchitecture(root, tableDef.id, railMat, apronMat, pocketHardwareMat, decorMat);

  // =========================================================================
  // 5. OVERHEAD CHAMPIONSHIP BILLIARD LAMP (auto-hidden in Top/Free/Overview!)
  // =========================================================================
  const lampGroup = new THREE.Group();
  lampGroup.name = 'OverheadLamp';
  lampGroup.position.set(0, 1.56, 0);

  const bar = new THREE.Mesh(new THREE.BoxGeometry(1.65, 0.032, 0.05), pocketHardwareMat);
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
    const shade = new THREE.Mesh(new THREE.ConeGeometry(0.17, 0.13, 18, 1, true), shadeMat);
    shade.position.set(lx, -0.075, 0);
    lampGroup.add(shade);

    const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.042, 12, 8), bulbMat);
    bulb.position.set(lx, -0.095, 0);
    lampGroup.add(bulb);
  }
  root.add(lampGroup);

  return root;
}

/**
 * Builds the flat felt surface at y = 0 with 6 real circular pocket cutouts carved out of the cloth
 * so pockets look like true recessed dark holes and balls visibly drop INSIDE them!
 */
function createCarvedFeltMesh(
  hl: number,
  hw: number,
  tableGeo: TableGeometry,
  feltMat: THREE.Material
): THREE.Mesh {
  const padX = 0.062;
  const padZ = 0.062;
  const outerHL = hl + padX;
  const outerHW = hw + padZ;

  // Shape is constructed in XY plane, then rotated X by -PI/2 so shape (x, y) -> world (x, 0, -y).
  // Therefore world z corresponds to shape y = -z!
  const shape = new THREE.Shape();
  shape.moveTo(-outerHL, -outerHW);
  shape.lineTo(outerHL, -outerHW);
  shape.lineTo(outerHL, outerHW);
  shape.lineTo(-outerHL, outerHW);
  shape.closePath();

  // Carve 6 circular pocket holes directly out of the felt geometry
  for (const p of tableGeo.pockets) {
    const hole = new THREE.Path();
    const r = p.kind === 'corner' ? 0.074 : 0.068;
    const cx = p.dropX;
    const cy = -p.dropZ;
    hole.absarc(cx, cy, r, 0, Math.PI * 2, true);
    shape.holes.push(hole);
  }

  const geo = new THREE.ShapeGeometry(shape, 28);

  // Normalize planar UVs cleanly to [0..1] across the playable surface
  const pos = geo.attributes.position;
  const uv = geo.attributes.uv;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const u = (x + hl) / (hl * 2);
    const v = (y + hw) / (hw * 2);
    uv.setXY(i, u, v);
  }
  uv.needsUpdate = true;

  geo.rotateX(-Math.PI / 2);
  const mesh = new THREE.Mesh(geo, feltMat);
  mesh.position.y = 0;
  return mesh;
}

/**
 * Handcrafted Corner Pocket matching the reference photo:
 * - Wrap-around rounded brushed-metal outer corner casting with bevel wings meeting both rails
 * - Dark molded leather curved pocket liner sitting flush with rail height and sloping into pocket
 * - Deep black circular pocket well
 * - Hanging woven diamond-mesh drop basket + metallic bottom ring below the rail apron
 */
function buildCornerPocketAssembly(opts: {
  sx: number;
  sz: number;
  pocketX: number;
  pocketZ: number;
  outerHL: number;
  outerHW: number;
  railH: number;
  hardwareMat: THREE.Material;
  leatherMat: THREE.Material;
  abyssMat: THREE.Material;
  netMat: THREE.Material;
  decorMat: THREE.Material;
  hasGlowRim: boolean;
}): THREE.Group {
  const { sx, sz, pocketX, pocketZ, railH, hardwareMat, leatherMat, abyssMat, netMat, decorMat, hasGlowRim } = opts;
  const group = new THREE.Group();
  group.position.set(pocketX, 0, pocketZ);

  // Compute rotation so local +X and +Z point OUTWARD into the corner corner-elbow!
  // For (+1, +1) bottom-right: outward diagonal is (+1, +1) -> angle = +PI/4
  // Let's orient local coordinates cleanly with a single Y rotation based on quadrant:
  // Local corner elbow sits along the outer quarter-arc from angle 0 to PI/2 in local XZ!
  // In local XZ: angle 0 = +X, angle PI/2 = +Z -> quadrant (+1, +1) needs rotY = 0!
  // Let's compute exact angle to map local (+1, +1) outward corner to (sx, sz):
  let rotY = 0;
  if (sx > 0 && sz > 0) rotY = 0;
  else if (sx < 0 && sz > 0) rotY = -Math.PI / 2;
  else if (sx < 0 && sz < 0) rotY = Math.PI;
  else rotY = Math.PI / 2;
  group.rotation.y = rotY;

  const holeR = 0.073;

  // 1. Deep black inner pocket sleeve cylinder (open-ended inside, dark bottom below)
  const wellSleeve = new THREE.Mesh(
    new THREE.CylinderGeometry(holeR, holeR * 0.9, 0.16, 28, 1, true),
    leatherMat
  );
  wellSleeve.material = (leatherMat as THREE.MeshStandardMaterial).clone();
  wellSleeve.material.side = THREE.DoubleSide;
  wellSleeve.position.y = -0.072;
  group.add(wellSleeve);

  const abyssDisc = new THREE.Mesh(new THREE.CircleGeometry(holeR * 0.95, 24), abyssMat);
  abyssDisc.rotation.x = -Math.PI / 2;
  abyssDisc.position.y = -0.14;
  group.add(abyssDisc);

  // 2. Curved molded dark leather outer lip wrapping the back 235° of the pocket throat
  // (Leaving the inward-facing 125° completely open to the green playing felt!)
  const leatherArc = createArcShell(holeR + 0.002, holeR + 0.022, railH + 0.008, -0.35, Math.PI * 0.85, 24);
  const leatherRim = new THREE.Mesh(leatherArc, leatherMat);
  leatherRim.position.y = 0.001;
  leatherRim.castShadow = true;
  group.add(leatherRim);

  // Smooth rounded top bead on the leather pocket lip
  const leatherBead = new THREE.Mesh(
    new THREE.TorusGeometry(holeR + 0.011, 0.009, 10, 24, Math.PI * 1.25),
    leatherMat
  );
  leatherBead.rotation.x = Math.PI / 2;
  leatherBead.rotation.z = -Math.PI * 0.12;
  leatherBead.position.y = railH + 0.006;
  group.add(leatherBead);

  // 3. Curved brushed-gold / metallic wrap-around outer corner casting (hugging the leather & bridging both rails!)
  const castingArc = createArcShell(holeR + 0.02, holeR + 0.068, railH + 0.014, -0.45, Math.PI * 0.95, 28);
  const casting = new THREE.Mesh(castingArc, hardwareMat);
  casting.position.y = -0.006;
  casting.castShadow = true;
  casting.receiveShadow = true;
  group.add(casting);

  // Two flanged metallic side wing-plates blending flush onto the long and short wood rails
  const wingGeo = new THREE.BoxGeometry(0.088, railH + 0.008, 0.032);
  const wingA = new THREE.Mesh(wingGeo, hardwareMat);
  wingA.position.set(-0.075, railH * 0.5 - 0.004, holeR + 0.044);
  wingA.castShadow = true;
  const wingB = new THREE.Mesh(wingGeo, hardwareMat);
  wingB.rotation.y = Math.PI / 2;
  wingB.position.set(holeR + 0.044, railH * 0.5 - 0.004, -0.075);
  wingB.castShadow = true;
  group.add(wingA, wingB);

  // Decorative stepped metallic corner apron skirt cupping the drop basket
  const skirt = new THREE.Mesh(
    new THREE.CylinderGeometry(holeR + 0.045, holeR + 0.012, 0.095, 20, 1, false, -0.35, Math.PI * 0.85),
    hardwareMat
  );
  skirt.position.y = -0.052;
  skirt.castShadow = true;
  group.add(skirt);

  // 4. Hanging woven diamond-mesh drop basket + metallic bottom cap ring (visible from Side View!)
  const basketCore = new THREE.Mesh(
    new THREE.CylinderGeometry(holeR * 0.94, holeR * 0.62, 0.14, 14),
    leatherMat
  );
  basketCore.position.set(0.016, -0.145, 0.016);
  group.add(basketCore);

  const basketNet = new THREE.Mesh(
    new THREE.CylinderGeometry(holeR * 1.0, holeR * 0.68, 0.145, 12, 5, true),
    netMat
  );
  basketNet.position.set(0.016, -0.145, 0.016);
  group.add(basketNet);

  const bottomRing = new THREE.Mesh(
    new THREE.TorusGeometry(holeR * 0.64, 0.009, 8, 18),
    hardwareMat
  );
  bottomRing.rotation.x = Math.PI / 2;
  bottomRing.position.set(0.016, -0.215, 0.016);
  group.add(bottomRing);

  // Subtle recessed inner rim accent for themed tables (Inferno / Phantom / Neon Pulse)
  if (hasGlowRim) {
    const glow = new THREE.Mesh(new THREE.TorusGeometry(holeR * 0.96, 0.0038, 8, 24), decorMat);
    glow.rotation.x = Math.PI / 2;
    glow.position.y = -0.008;
    group.add(glow);
  }

  return group;
}

/**
 * Handcrafted Side Pocket matching the reference photo's Side Pocket Detail:
 * - Clean recessed black hole with semicircular dark leather lip
 * - Brushed metallic saddle collar + left/right rail end-flanges
 * - Hanging woven diamond-net drop basket with metallic bottom collar
 */
function buildSidePocketAssembly(opts: {
  sz: number;
  pocketZ: number;
  outerHW: number;
  railH: number;
  hardwareMat: THREE.Material;
  leatherMat: THREE.Material;
  abyssMat: THREE.Material;
  netMat: THREE.Material;
  decorMat: THREE.Material;
  hasGlowRim: boolean;
}): THREE.Group {
  const { sz, pocketZ, railH, hardwareMat, leatherMat, abyssMat, netMat, decorMat, hasGlowRim } = opts;
  const group = new THREE.Group();
  group.position.set(0, 0, pocketZ);
  // Orient so local +Z always points OUTWARD away from table center
  group.rotation.y = sz > 0 ? 0 : Math.PI;

  const holeR = 0.067;

  // 1. Dark leather inner sleeve + black bottom disc
  const sleeveMat = (leatherMat as THREE.MeshStandardMaterial).clone();
  sleeveMat.side = THREE.DoubleSide;
  const sleeve = new THREE.Mesh(
    new THREE.CylinderGeometry(holeR, holeR * 0.88, 0.16, 26, 1, true),
    sleeveMat
  );
  sleeve.position.y = -0.072;
  group.add(sleeve);

  const abyssDisc = new THREE.Mesh(new THREE.CircleGeometry(holeR * 0.94, 22), abyssMat);
  abyssDisc.rotation.x = -Math.PI / 2;
  abyssDisc.position.y = -0.14;
  group.add(abyssDisc);

  // 2. Semicircular dark leather pocket collar along the outward half (angles 0..PI in local XZ -> +Z)
  const leatherArc = createArcShell(holeR + 0.002, holeR + 0.02, railH + 0.006, 0.05, Math.PI - 0.05, 22);
  const leatherRim = new THREE.Mesh(leatherArc, leatherMat);
  leatherRim.position.y = 0.001;
  group.add(leatherRim);

  const leatherBead = new THREE.Mesh(
    new THREE.TorusGeometry(holeR + 0.01, 0.008, 10, 22, Math.PI * 0.95),
    leatherMat
  );
  leatherBead.rotation.x = Math.PI / 2;
  leatherBead.position.y = railH + 0.005;
  group.add(leatherBead);

  // 3. Brushed metallic saddle bracket + twin rail end-plates hugging the left/right rails
  const saddleArc = createArcShell(holeR + 0.018, holeR + 0.058, railH + 0.012, -0.08, Math.PI + 0.08, 24);
  const saddle = new THREE.Mesh(saddleArc, hardwareMat);
  saddle.position.y = -0.006;
  saddle.castShadow = true;
  group.add(saddle);

  for (const side of [-1, 1]) {
    const flange = new THREE.Mesh(new THREE.BoxGeometry(0.048, railH + 0.008, 0.095), hardwareMat);
    flange.position.set(side * (holeR + 0.036), railH * 0.5 - 0.004, 0.045);
    flange.castShadow = true;
    group.add(flange);
  }

  // 4. Hanging woven diamond-mesh drop basket + brass bottom ring underneath the side pocket!
  const basketCore = new THREE.Mesh(
    new THREE.CylinderGeometry(holeR * 0.92, holeR * 0.58, 0.145, 14),
    leatherMat
  );
  basketCore.position.set(0, -0.145, 0.018);
  group.add(basketCore);

  const basketNet = new THREE.Mesh(
    new THREE.CylinderGeometry(holeR * 0.98, holeR * 0.65, 0.15, 12, 5, true),
    netMat
  );
  basketNet.position.set(0, -0.145, 0.018);
  group.add(basketNet);

  const bottomRing = new THREE.Mesh(
    new THREE.TorusGeometry(holeR * 0.61, 0.0085, 8, 18),
    hardwareMat
  );
  bottomRing.rotation.x = Math.PI / 2;
  bottomRing.position.set(0, -0.218, 0.018);
  group.add(bottomRing);

  if (hasGlowRim) {
    const glow = new THREE.Mesh(new THREE.TorusGeometry(holeR * 0.95, 0.0038, 8, 22), decorMat);
    glow.rotation.x = Math.PI / 2;
    glow.position.y = -0.008;
    group.add(glow);
  }

  return group;
}

/**
 * Extrudes an annular curved arc shell from `startAngle` to `endAngle` in local XZ plane
 * (where angle 0 = +X, angle PI/2 = +Z) upward along +Y by `height`.
 */
function createArcShell(
  innerR: number,
  outerR: number,
  height: number,
  startAngle: number,
  endAngle: number,
  segments: number
): THREE.BufferGeometry {
  const shape = new THREE.Shape();
  // Map XZ angle theta -> shape (x = cos(theta), y = -sin(theta)) so rotateX(-PI/2) puts y -> -z -> +sin(theta) in +Z!
  for (let i = 0; i <= segments; i++) {
    const a = startAngle + ((endAngle - startAngle) * i) / segments;
    const x = Math.cos(a) * outerR;
    const y = -Math.sin(a) * outerR;
    if (i === 0) shape.moveTo(x, y);
    else shape.lineTo(x, y);
  }
  for (let i = segments; i >= 0; i--) {
    const a = startAngle + ((endAngle - startAngle) * i) / segments;
    const x = Math.cos(a) * innerR;
    const y = -Math.sin(a) * innerR;
    shape.lineTo(x, y);
  }
  shape.closePath();

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: height,
    bevelEnabled: true,
    bevelThickness: 0.004,
    bevelSize: 0.003,
    bevelSegments: 2,
  });
  geo.rotateX(-Math.PI / 2);
  return geo;
}

function createElongatedDiamondInlay(
  tableId: TableCustomization['tableId'],
  mat: THREE.Material
): THREE.Mesh {
  if (tableId === 'celestial') {
    const mesh = new THREE.Mesh(new THREE.OctahedronGeometry(0.0085, 0), mat);
    mesh.scale.set(1.2, 0.25, 0.7);
    return mesh;
  }
  // Classic elongated diamond sight (matching Rail Detail in reference photo!)
  const shape = new THREE.Shape();
  shape.moveTo(0, 0.011);
  shape.lineTo(0.0055, 0);
  shape.lineTo(0, -0.011);
  shape.lineTo(-0.0055, 0);
  shape.closePath();
  const geo = new THREE.ExtrudeGeometry(shape, { depth: 0.0025, bevelEnabled: false });
  geo.rotateX(-Math.PI / 2);
  return new THREE.Mesh(geo, mat);
}

function createBeveledRailGeometry(w: number, h: number, d: number): THREE.BufferGeometry {
  const shape = new THREE.Shape();
  const b = 0.008;
  const hw = d * 0.5;
  const hh = h * 0.5;
  shape.moveTo(-hw, -hh);
  shape.lineTo(hw, -hh);
  shape.lineTo(hw, hh - b);
  shape.lineTo(hw - b, hh);
  shape.lineTo(-hw + b, hh);
  shape.lineTo(-hw, hh - b);
  shape.closePath();
  const geo = new THREE.ExtrudeGeometry(shape, { depth: w, bevelEnabled: false });
  geo.center();
  geo.rotateY(Math.PI / 2);
  return geo;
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

  const geo = new THREE.ExtrudeGeometry(shape, { depth: w, bevelEnabled: false });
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
  const legX = 0.95;
  const legZ = 0.44;

  if (tableId === 'royal_oak') {
    // Classic turned fluted pedestal legs with twin brushed-gold rings & foot caps (matching Leg Detail!)
    for (const sx of [-1, 1]) {
      for (const sz of [-1, 1]) {
        const leg = new THREE.Group();
        leg.position.set(sx * legX, legY, sz * legZ);

        const topCap = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.08, 0.18), railMat);
        topCap.position.y = 0.28;
        const upperRing = new THREE.Mesh(new THREE.CylinderGeometry(0.095, 0.095, 0.032, 20), metalMat);
        upperRing.position.y = 0.22;
        const taperedColumn = new THREE.Mesh(new THREE.CylinderGeometry(0.086, 0.056, 0.38, 20), railMat);
        taperedColumn.position.y = 0.02;
        const lowerCollar = new THREE.Mesh(new THREE.CylinderGeometry(0.064, 0.068, 0.032, 20), metalMat);
        lowerCollar.position.y = -0.19;
        const footPad = new THREE.Mesh(new THREE.CylinderGeometry(0.062, 0.072, 0.085, 20), railMat);
        footPad.position.y = -0.25;
        const footBrass = new THREE.Mesh(new THREE.CylinderGeometry(0.073, 0.076, 0.038, 20), metalMat);
        footBrass.position.y = -0.31;

        leg.add(topCap, upperRing, taperedColumn, lowerCollar, footPad, footBrass);
        root.add(leg);
      }
    }
  } else if (tableId === 'neon_pulse') {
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
    const beam = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.06, 0.16), apronMat);
    beam.position.set(0, -0.58, 0);
    root.add(beam);
  } else if (tableId === 'inferno') {
    for (const sx of [-1, 1]) {
      const plinth = new THREE.Group();
      plinth.position.set(sx * 0.72, -0.5, 0);
      const body = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.3, 0.64, 8), railMat);
      const collar = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.26, 0.05, 8), metalMat);
      collar.position.y = 0.28;
      const magmaBand = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.26, 0.032, 8), decorMat);
      plinth.add(body, collar, magmaBand);
      root.add(plinth);
    }
  } else if (tableId === 'glacier') {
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
