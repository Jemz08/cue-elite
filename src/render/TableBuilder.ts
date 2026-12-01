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
 * Every pocket is a true, completely unobstructed, deep circular pocket hole:
 * - Felt bed carved via strictly-interior Earcut holes (zero stray triangles across holes)
 * - Recessed central sub-cabinet + 6 perimeter apron rails that stop clear of all 6 pocket wells
 * - Tapered cloth-wrapped cushion jaws funneling cleanly to the pocket rim without overlapping the hole
 * - Curved wrap-around metallic corner castings, side saddles, dark molded leather liners, and drop nets
 * - Named OverheadLamp group hidden automatically in Top / Free / Shot Follow views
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

  const hl = TABLE_HALF_LENGTH; // 1.27
  const hw = TABLE_HALF_WIDTH;  // 0.635
  const cg = CORNER_POCKET_GAP; // 0.092
  const sg = SIDE_GAP;          // 0.071
  const cushionDepth = 0.044;
  const railWoodW = 0.118;
  const railH = 0.054;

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
    color: 0x151313,
    roughness: 0.48,
    metalness: 0.08,
  });

  const pocketInnerWallMat = new THREE.MeshStandardMaterial({
    color: 0x070607,
    roughness: 0.92,
    metalness: 0.02,
    side: THREE.DoubleSide,
  });

  const pocketAbyssMat = new THREE.MeshBasicMaterial({
    color: 0x020203,
  });

  const netWireMat = new THREE.MeshStandardMaterial({
    color: 0x221e1b,
    roughness: 0.7,
    metalness: 0.25,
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
  // 1. REAL CARVED-OUT FELT BED (6 STRICTLY-INTERIOR OPEN CIRCULAR HOLES!)
  // =========================================================================
  const feltBed = createCarvedFeltMesh(hl, hw, tableGeo, feltMat);
  feltBed.receiveShadow = true;
  root.add(feltBed);

  // Recessed central structural slate box — strictly inset INSIDE all 6 pocket circles
  // (never blocks any pocket hole from above or below!)
  const innerCabinetW = TABLE_PLAY_LENGTH - 0.18; // ±1.18m (corner hole inner edge is 1.225m)
  const innerCabinetD = TABLE_PLAY_WIDTH - 0.18;  // ±0.545m (side hole inner edge is 0.615m)
  const coreCabinet = new THREE.Mesh(
    new THREE.BoxGeometry(innerCabinetW, 0.21, innerCabinetD),
    apronMat
  );
  coreCabinet.position.set(0, -0.107, 0);
  coreCabinet.castShadow = true;
  coreCabinet.receiveShadow = true;
  root.add(coreCabinet);

  // =========================================================================
  // 2. SIX CUSHION RAILS + OUTER WOOD RAILS + SEGMENTED APRONS (CLEAR OF HOLES!)
  // =========================================================================
  const longCushionInner = hl - cg - sg; // 1.107m
  const longCushionMid = (hl - cg + sg) * 0.5; // 0.6245m
  const shortCushionInner = TABLE_PLAY_WIDTH - cg * 2; // 1.086m

  // Outer wood rails stop cleanly at pocket brackets (never encroaching into pocket cutouts!)
  const longRailMinX = 0.086;
  const longRailMaxX = 1.204;
  const longRailLen = longRailMaxX - longRailMinX; // 1.118m
  const longRailMidX = (longRailMinX + longRailMaxX) * 0.5; // 0.645m
  const shortRailLen = 1.132; // spans [-0.566, +0.566], strictly clear of corner pockets!

  const addRailAssembly = (params: {
    cushionInner: number;
    cushionMidLocalX: number;
    leftMiter: number;
    rightMiter: number;
    railLen: number;
    railCenterX: number;
    railCenterZ: number;
    cushCenterX: number;
    cushCenterZ: number;
    rotY: number;
    isLong: boolean;
  }) => {
    const {
      cushionInner,
      leftMiter,
      rightMiter,
      railLen,
      railCenterX,
      railCenterZ,
      cushCenterX,
      cushCenterZ,
      rotY,
      isLong,
    } = params;

    // A. Tapered green cloth cushion jaw (strictly outside pocket hole circles!)
    const cushGroup = new THREE.Group();
    cushGroup.position.set(cushCenterX, 0, cushCenterZ);
    cushGroup.rotation.y = rotY;

    const halfIn = cushionInner * 0.5;
    const cushShape = new THREE.Shape();
    cushShape.moveTo(-halfIn, 0);
    cushShape.lineTo(halfIn, 0);
    cushShape.lineTo(halfIn + rightMiter, cushionDepth);
    cushShape.lineTo(-halfIn - leftMiter, cushionDepth);
    cushShape.closePath();

    const cushGeo = new THREE.ExtrudeGeometry(cushShape, {
      depth: CUSHION_HEIGHT,
      bevelEnabled: true,
      bevelThickness: 0.0035,
      bevelSize: 0.0025,
      bevelSegments: 2,
    });
    cushGeo.rotateX(-Math.PI / 2);
    const cushMesh = new THREE.Mesh(cushGeo, cushionClothMat);
    cushMesh.position.y = 0.001;
    cushMesh.castShadow = true;
    cushMesh.receiveShadow = true;
    cushGroup.add(cushMesh);
    root.add(cushGroup);

    // B. Outer wood/material top rail + segmented skirt apron + brass trim + diamond sights
    const railGroup = new THREE.Group();
    railGroup.position.set(railCenterX, 0, railCenterZ);
    railGroup.rotation.y = rotY;

    const railGeo =
      tableDef.id === 'neon_pulse' || tableDef.id === 'glacier'
        ? createChamferedBarGeometry(railLen, railH, railWoodW)
        : createBeveledRailGeometry(railLen, railH, railWoodW);
    const railMesh = new THREE.Mesh(railGeo, railMat);
    railMesh.position.set(0, railH * 0.5 - 0.002, 0);
    railMesh.castShadow = true;
    railMesh.receiveShadow = true;
    railGroup.add(railMesh);

    // Segmented side apron board underneath ONLY this rail segment (leaves all 6 pockets open!)
    const skirtBoard = new THREE.Mesh(
      new THREE.BoxGeometry(railLen - 0.01, 0.17, railWoodW * 0.72),
      apronMat
    );
    skirtBoard.position.set(0, -0.095, 0.01);
    skirtBoard.castShadow = true;
    skirtBoard.receiveShadow = true;
    railGroup.add(skirtBoard);

    // Recessed brushed-brass / theme accent inlay line along outer skirt face
    const trimLine = new THREE.Mesh(new THREE.BoxGeometry(railLen - 0.02, 0.01, 0.01), decorMat);
    trimLine.position.set(0, -0.008, -railWoodW * 0.5 + 0.003);
    railGroup.add(trimLine);

    const lowerTrim = new THREE.Mesh(new THREE.BoxGeometry(railLen - 0.06, 0.01, 0.01), decorMat);
    lowerTrim.position.set(0, -0.145, -railWoodW * 0.36 + 0.005);
    railGroup.add(lowerTrim);

    // Elongated diamond rail sights inlaid flush into top surface (3 per segment)
    const sightOffsets = isLong
      ? [-railLen * 0.31, 0, railLen * 0.31]
      : [-railLen * 0.28, 0, railLen * 0.28];

    for (const sx of sightOffsets) {
      const sight = createElongatedDiamondInlay(tableDef.id, decorMat);
      sight.position.set(sx, railH - 0.001, 0.002);
      railGroup.add(sight);
    }

    root.add(railGroup);
  };

  // Corner ends flare 38mm outward toward corner casting; side ends flare 3mm (always clear of 63mm hole!)
  const cornerMiter = 0.038;
  const sideMiter = 0.003;
  const railZOffset = hw + cushionDepth + railWoodW * 0.5;
  const railXOffset = hl + cushionDepth + railWoodW * 0.5;

  // Top-left (inward +Z, rotY = 0; local -X = corner, local +X = side)
  addRailAssembly({
    cushionInner: longCushionInner,
    cushionMidLocalX: 0,
    leftMiter: cornerMiter,
    rightMiter: sideMiter,
    railLen: longRailLen,
    railCenterX: -longRailMidX,
    railCenterZ: -railZOffset,
    cushCenterX: -longCushionMid,
    cushCenterZ: -hw,
    rotY: 0,
    isLong: true,
  });
  // Top-right (inward +Z, rotY = 0; local -X = side, local +X = corner)
  addRailAssembly({
    cushionInner: longCushionInner,
    cushionMidLocalX: 0,
    leftMiter: sideMiter,
    rightMiter: cornerMiter,
    railLen: longRailLen,
    railCenterX: longRailMidX,
    railCenterZ: -railZOffset,
    cushCenterX: longCushionMid,
    cushCenterZ: -hw,
    rotY: 0,
    isLong: true,
  });
  // Bottom-left (inward -Z, rotY = PI; local -X = side, local +X = corner)
  addRailAssembly({
    cushionInner: longCushionInner,
    cushionMidLocalX: 0,
    leftMiter: sideMiter,
    rightMiter: cornerMiter,
    railLen: longRailLen,
    railCenterX: -longRailMidX,
    railCenterZ: railZOffset,
    cushCenterX: -longCushionMid,
    cushCenterZ: hw,
    rotY: Math.PI,
    isLong: true,
  });
  // Bottom-right (inward -Z, rotY = PI; local -X = corner, local +X = side)
  addRailAssembly({
    cushionInner: longCushionInner,
    cushionMidLocalX: 0,
    leftMiter: cornerMiter,
    rightMiter: sideMiter,
    railLen: longRailLen,
    railCenterX: longRailMidX,
    railCenterZ: railZOffset,
    cushCenterX: longCushionMid,
    cushCenterZ: hw,
    rotY: Math.PI,
    isLong: true,
  });
  // Left short rail (inward +X, rotY = PI/2)
  addRailAssembly({
    cushionInner: shortCushionInner,
    cushionMidLocalX: 0,
    leftMiter: cornerMiter,
    rightMiter: cornerMiter,
    railLen: shortRailLen,
    railCenterX: -railXOffset,
    railCenterZ: 0,
    cushCenterX: -hl,
    cushCenterZ: 0,
    rotY: Math.PI / 2,
    isLong: false,
  });
  // Right short rail (inward -X, rotY = -PI/2)
  addRailAssembly({
    cushionInner: shortCushionInner,
    cushionMidLocalX: 0,
    leftMiter: cornerMiter,
    rightMiter: cornerMiter,
    railLen: shortRailLen,
    railCenterX: railXOffset,
    railCenterZ: 0,
    cushCenterX: hl,
    cushCenterZ: 0,
    rotY: -Math.PI / 2,
    isLong: false,
  });

  // =========================================================================
  // 3. SIX UNOBSTRUCTED REAL POCKET HOLES, CASTINGS, LEATHER LINERS & DROP NETS
  // =========================================================================
  for (const p of tableGeo.pockets) {
    if (p.kind === 'corner') {
      root.add(
        buildCornerPocketAssembly({
          sx: Math.sign(p.x),
          sz: Math.sign(p.z),
          pocketX: p.dropX,
          pocketZ: p.dropZ,
          holeR: p.holeRadius,
          railH,
          hardwareMat: pocketHardwareMat,
          leatherMat,
          innerWallMat: pocketInnerWallMat,
          abyssMat: pocketAbyssMat,
          netMat: netWireMat,
          decorMat,
          hasGlowRim:
            tableDef.id === 'phantom' ||
            tableDef.id === 'inferno' ||
            tableDef.id === 'neon_pulse' ||
            decorOpt.id === 'decor_spectral_rings',
        })
      );
    } else {
      root.add(
        buildSidePocketAssembly({
          sz: Math.sign(p.z),
          pocketZ: p.dropZ,
          holeR: p.holeRadius,
          railH,
          hardwareMat: pocketHardwareMat,
          leatherMat,
          innerWallMat: pocketInnerWallMat,
          abyssMat: pocketAbyssMat,
          netMat: netWireMat,
          decorMat,
          hasGlowRim:
            tableDef.id === 'phantom' ||
            tableDef.id === 'inferno' ||
            tableDef.id === 'neon_pulse' ||
            decorOpt.id === 'decor_spectral_rings',
        })
      );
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
 * Builds the flat felt bed at y = 0 with 6 strictly-interior circular pocket holes.
 * Because outerHL = hl + 0.148 (1.418) and outerHW = hw + 0.148 (0.783) completely enclose
 * every hole with >4cm margin, Three.js Earcut triangulates 6 clean open holes with zero artifacts.
 */
function createCarvedFeltMesh(
  hl: number,
  hw: number,
  tableGeo: TableGeometry,
  feltMat: THREE.Material
): THREE.Mesh {
  // Corner center is at (±1.292, ±0.657). Using corner outer radius R = 0.118 keeps felt:
  // - 5.1cm OUTSIDE every pocket hole (zero Earcut overlap!)
  // - 2.1cm INSIDE the curved corner metal castings & outer wood rails (zero green corner peek!)
  const cx = hl + 0.022;
  const cy = hw + 0.022;
  const rOut = 0.118;
  const outerHL = cx + rOut; // 1.410 (< 1.432 outer rail)
  const outerHW = cy + rOut; // 0.775 (< 0.797 outer rail, > 0.741 side hole outer edge)

  const shape = new THREE.Shape();
  shape.moveTo(-cx, -outerHW);
  shape.lineTo(cx, -outerHW);
  shape.absarc(cx, -cy, rOut, -Math.PI / 2, 0, false);
  shape.lineTo(outerHL, cy);
  shape.absarc(cx, cy, rOut, 0, Math.PI / 2, false);
  shape.lineTo(-cx, outerHW);
  shape.absarc(-cx, cy, rOut, Math.PI / 2, Math.PI, false);
  shape.lineTo(-outerHL, -cy);
  shape.absarc(-cx, -cy, rOut, Math.PI, Math.PI * 1.5, false);
  shape.closePath();

  // Shape Y maps to world -Z after rotateX(-PI/2)
  for (const p of tableGeo.pockets) {
    const hole = new THREE.Path();
    hole.absarc(p.dropX, -p.dropZ, p.holeRadius, 0, Math.PI * 2, true);
    shape.holes.push(hole);
  }

  const geo = new THREE.ShapeGeometry(shape, 32);
  const pos = geo.attributes.position;
  const uv = geo.attributes.uv;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    uv.setXY(i, (x + hl) / (hl * 2), (y + hw) / (hw * 2));
  }
  uv.needsUpdate = true;

  geo.rotateX(-Math.PI / 2);
  const mesh = new THREE.Mesh(geo, feltMat);
  mesh.position.y = 0;
  return mesh;
}

function buildCornerPocketAssembly(opts: {
  sx: number;
  sz: number;
  pocketX: number;
  pocketZ: number;
  holeR: number;
  railH: number;
  hardwareMat: THREE.Material;
  leatherMat: THREE.Material;
  innerWallMat: THREE.Material;
  abyssMat: THREE.Material;
  netMat: THREE.Material;
  decorMat: THREE.Material;
  hasGlowRim: boolean;
}): THREE.Group {
  const {
    sx,
    sz,
    pocketX,
    pocketZ,
    holeR,
    railH,
    hardwareMat,
    leatherMat,
    innerWallMat,
    abyssMat,
    netMat,
    decorMat,
    hasGlowRim,
  } = opts;

  const group = new THREE.Group();
  group.position.set(pocketX, 0, pocketZ);

  let rotY = 0;
  if (sx > 0 && sz > 0) rotY = 0;
  else if (sx < 0 && sz > 0) rotY = -Math.PI / 2;
  else if (sx < 0 && sz < 0) rotY = Math.PI;
  else rotY = Math.PI / 2;
  group.rotation.y = rotY;

  // 1. Deep dark open cylindrical pocket well extending cleanly DOWN from y = 0 to y = -0.175
  const wellWall = new THREE.Mesh(
    new THREE.CylinderGeometry(holeR, holeR * 0.88, 0.175, 28, 1, true),
    innerWallMat
  );
  wellWall.position.y = -0.088;
  group.add(wellWall);

  const abyssDisc = new THREE.Mesh(new THREE.CircleGeometry(holeR * 0.9, 24), abyssMat);
  abyssDisc.rotation.x = -Math.PI / 2;
  abyssDisc.position.y = -0.172;
  group.add(abyssDisc);

  // 2. Curved molded dark leather inner pocket collar around the outer 225° (leaves felt mouth 100% open!)
  const leatherArc = createArcShell(
    holeR + 0.001,
    holeR + 0.02,
    railH + 0.006,
    -0.38,
    Math.PI * 0.88,
    26
  );
  const leatherRim = new THREE.Mesh(leatherArc, leatherMat);
  leatherRim.position.y = 0.0;
  leatherRim.castShadow = true;
  group.add(leatherRim);

  const leatherBead = new THREE.Mesh(
    new THREE.TorusGeometry(holeR + 0.01, 0.008, 10, 24, Math.PI * 1.24),
    leatherMat
  );
  leatherBead.rotation.x = Math.PI / 2;
  leatherBead.rotation.z = -0.36;
  leatherBead.position.y = railH + 0.005;
  group.add(leatherBead);

  // 3. Curved brushed-metal outer corner casting wrapping seamlessly onto both wood rails
  const castingArc = createArcShell(
    holeR + 0.019,
    holeR + 0.072,
    railH + 0.008,
    -0.48,
    Math.PI * 0.98,
    30
  );
  const casting = new THREE.Mesh(castingArc, hardwareMat);
  casting.position.y = -0.003;
  casting.castShadow = true;
  casting.receiveShadow = true;
  group.add(casting);

  // Curved brass outer skirt hugging the drop cup below the corner casting
  const skirt = new THREE.Mesh(
    new THREE.CylinderGeometry(
      holeR + 0.064,
      holeR + 0.018,
      0.085,
      20,
      1,
      false,
      -0.35,
      Math.PI * 0.88
    ),
    hardwareMat
  );
  skirt.position.y = -0.048;
  group.add(skirt);

  // 4. Hanging woven diamond-mesh drop basket + brass bottom ring underneath (strictly below y = -0.175 bottom!)
  const basketNet = new THREE.Mesh(
    new THREE.CylinderGeometry(holeR * 0.98, holeR * 0.62, 0.145, 14, 5, true),
    netMat
  );
  basketNet.position.set(0.012, -0.155, 0.012);
  group.add(basketNet);

  const bottomRing = new THREE.Mesh(
    new THREE.TorusGeometry(holeR * 0.63, 0.009, 8, 18),
    hardwareMat
  );
  bottomRing.rotation.x = Math.PI / 2;
  bottomRing.position.set(0.012, -0.225, 0.012);
  group.add(bottomRing);

  if (hasGlowRim) {
    const glow = new THREE.Mesh(new THREE.TorusGeometry(holeR * 0.96, 0.0035, 8, 24), decorMat);
    glow.rotation.x = Math.PI / 2;
    glow.position.y = -0.01;
    group.add(glow);
  }

  return group;
}

function buildSidePocketAssembly(opts: {
  sz: number;
  pocketZ: number;
  holeR: number;
  railH: number;
  hardwareMat: THREE.Material;
  leatherMat: THREE.Material;
  innerWallMat: THREE.Material;
  abyssMat: THREE.Material;
  netMat: THREE.Material;
  decorMat: THREE.Material;
  hasGlowRim: boolean;
}): THREE.Group {
  const {
    sz,
    pocketZ,
    holeR,
    railH,
    hardwareMat,
    leatherMat,
    innerWallMat,
    abyssMat,
    netMat,
    decorMat,
    hasGlowRim,
  } = opts;

  const group = new THREE.Group();
  group.position.set(0, 0, pocketZ);
  group.rotation.y = sz > 0 ? 0 : Math.PI;

  // 1. Deep open pitch-black circular well directly under the carved felt hole
  const wellWall = new THREE.Mesh(
    new THREE.CylinderGeometry(holeR, holeR * 0.86, 0.175, 26, 1, true),
    innerWallMat
  );
  wellWall.position.y = -0.088;
  group.add(wellWall);

  const abyssDisc = new THREE.Mesh(new THREE.CircleGeometry(holeR * 0.88, 22), abyssMat);
  abyssDisc.rotation.x = -Math.PI / 2;
  abyssDisc.position.y = -0.172;
  group.add(abyssDisc);

  // 2. Semicircular dark leather collar strictly OUTSIDE holeR along the outward rail half
  const leatherArc = createArcShell(
    holeR + 0.001,
    holeR + 0.019,
    railH + 0.005,
    0.04,
    Math.PI - 0.04,
    24
  );
  const leatherRim = new THREE.Mesh(leatherArc, leatherMat);
  leatherRim.position.y = 0.0;
  group.add(leatherRim);

  const leatherBead = new THREE.Mesh(
    new THREE.TorusGeometry(holeR + 0.009, 0.0075, 10, 22, Math.PI * 0.96),
    leatherMat
  );
  leatherBead.rotation.x = Math.PI / 2;
  leatherBead.rotation.z = 0.06;
  leatherBead.position.y = railH + 0.004;
  group.add(leatherBead);

  // 3. Brushed metallic saddle bracket + clean rail end-cap trim strictly outside holeR!
  const saddleArc = createArcShell(
    holeR + 0.018,
    holeR + 0.056,
    railH + 0.007,
    -0.06,
    Math.PI + 0.06,
    26
  );
  const saddle = new THREE.Mesh(saddleArc, hardwareMat);
  saddle.position.y = -0.003;
  saddle.castShadow = true;
  group.add(saddle);

  // Small side metallic collar plates meeting the ends of the left/right wood rails cleanly at |x| = 0.086
  for (const side of [-1, 1]) {
    const cap = new THREE.Mesh(new THREE.BoxGeometry(0.022, railH + 0.004, 0.118), hardwareMat);
    cap.position.set(side * 0.088, railH * 0.5 - 0.002, 0.06);
    cap.castShadow = true;
    group.add(cap);
  }

  // 4. Hanging woven diamond-mesh drop basket + brass bottom ring
  const basketNet = new THREE.Mesh(
    new THREE.CylinderGeometry(holeR * 0.96, holeR * 0.6, 0.15, 14, 5, true),
    netMat
  );
  basketNet.position.set(0, -0.155, 0.015);
  group.add(basketNet);

  const bottomRing = new THREE.Mesh(
    new THREE.TorusGeometry(holeR * 0.61, 0.0085, 8, 18),
    hardwareMat
  );
  bottomRing.rotation.x = Math.PI / 2;
  bottomRing.position.set(0, -0.228, 0.015);
  group.add(bottomRing);

  if (hasGlowRim) {
    const glow = new THREE.Mesh(new THREE.TorusGeometry(holeR * 0.95, 0.0035, 8, 22), decorMat);
    glow.rotation.x = Math.PI / 2;
    glow.position.y = -0.01;
    group.add(glow);
  }

  return group;
}

function createArcShell(
  innerR: number,
  outerR: number,
  height: number,
  startAngle: number,
  endAngle: number,
  segments: number
): THREE.BufferGeometry {
  const shape = new THREE.Shape();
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
    bevelThickness: 0.003,
    bevelSize: 0.0025,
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
  const legX = 0.94;
  const legZ = 0.43;

  if (tableId === 'royal_oak') {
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
