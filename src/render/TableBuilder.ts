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
  CORNER_POCKET_HOLE_RADIUS,
  CUSHION_HEIGHT,
  SIDE_POCKET_HOLE_RADIUS,
  TABLE_HALF_LENGTH,
  TABLE_HALF_WIDTH,
  TABLE_PLAY_LENGTH,
  TABLE_PLAY_WIDTH,
} from '../core/constants';
import type { QualityPreset, TableCustomization } from '../core/types';
import { SIDE_GAP, TableGeometry } from '../physics/TableGeometry';
import {
  createFeltTexture,
  createSurfaceTexture,
  getBrushedMetalPBRMaps,
  getFeltPBRMaps,
  getLeatherPBRMaps,
  getSurfacePBRMaps,
} from './ProceduralTextures';
import { createLampLightConeMaterial, enhanceFeltMaterialWithGLSL } from './TableShaders';

/**
 * Shared exact architectural coordinates (meters) guaranteeing 0.000mm seams
 * between felt, cushions, wood rails, aprons, corner castings, and side pocket saddles.
 */
export const TABLE_FRAME_SPEC = {
  hl: TABLE_HALF_LENGTH,           // 1.270
  hw: TABLE_HALF_WIDTH,            // 0.635
  cushDepth: 0.044,                // cushion back at |x|=1.314, |z|=0.679
  railWidth: 0.118,                // outer perimeter at |x|=1.432, |z|=0.797
  railHeight: 0.054,
  outerHL: TABLE_HALF_LENGTH + 0.044 + 0.118, // 1.432
  outerHW: TABLE_HALF_WIDTH + 0.044 + 0.118,  // 0.797
  cornerCenterX: TABLE_HALF_LENGTH + 0.022,   // 1.292
  cornerCenterZ: TABLE_HALF_WIDTH + 0.022,    // 0.657
  cornerOuterR: 0.140,                        // 1.292+0.140=1.432, 0.657+0.140=0.797!
  cornerHoleR: CORNER_POCKET_HOLE_RADIUS,     // 0.067
  cornerLinerOuterR: CORNER_POCKET_HOLE_RADIUS + 0.014, // 0.081
  cornerMeetLongX: 1.150,                     // Long wood rail ends here, corner casting starts here
  cornerMeetShortZ: 0.515,                    // Short wood rail ends here, corner casting starts here
  sideCenterZ: TABLE_HALF_WIDTH + 0.043,      // 0.678
  sideHoleR: SIDE_POCKET_HOLE_RADIUS,         // 0.063
  sideLinerOuterR: SIDE_POCKET_HOLE_RADIUS + 0.013, // 0.076
  sideMeetLongX: 0.115,                       // Long wood rail starts here, side saddle ends here
} as const;

/**
 * Extrudes a 2D shape defined directly in WORLD (x, z) coordinates upward along +Y.
 * Eliminates all Euler / Y-rotation sign bugs across the 4 corners and 2 sides!
 * Note: mapping world (x, z) -> shape (x, -z) followed by rotateX(-PI/2) restores exact world (x, y, z)
 * with outward normals and positive +Y extrusion height!
 */
function extrudeWorldXZ(
  shapeInWorldXZ: THREE.Shape,
  height: number,
  bevel = true
): THREE.BufferGeometry {
  const geo = new THREE.ExtrudeGeometry(shapeInWorldXZ, {
    depth: height,
    bevelEnabled: bevel,
    bevelThickness: bevel ? 0.003 : 0,
    bevelSize: bevel ? 0.0022 : 0,
    bevelSegments: bevel ? 2 : 0,
  });
  geo.rotateX(-Math.PI / 2);
  return geo;
}

/**
 * Builds visually distinct, CAD-exact 3D pool tables for all 6 themes with full PBR
 * normal/roughness relief, lacquered clearcoat rails, brushed metal pockets, pebbled leather
 * collars, and custom GLSL worsted-wool felt + pocket/cushion ambient occlusion shaders.
 */
export function buildPoolTable3D(
  customization: TableCustomization,
  tableGeo: TableGeometry,
  quality: QualityPreset = 'high'
): THREE.Group {
  const root = new THREE.Group();
  root.name = `PoolTable_${customization.tableId}`;

  const tableDef = getTableDef(customization.tableId);
  const feltOpt = getFeltOption(customization.feltId);
  const railOpt = getRailOption(customization.railId);
  const pocketOpt = getPocketOption(customization.pocketId);
  const decorOpt = getDecorOption(customization.decorId);

  const isLow = quality === 'performance';
  const isHighOrUltra = quality === 'high' || quality === 'ultra';
  const isUltra = quality === 'ultra';

  const S = TABLE_FRAME_SPEC;
  const cushBackX = S.hl + S.cushDepth; // 1.314
  const cushBackZ = S.hw + S.cushDepth; // 0.679

  // =========================================================================
  // 3D PBR + CUSTOM GLSL MATERIALS
  // =========================================================================
  const feltPbr = getFeltPBRMaps();
  const railPbr = getSurfacePBRMaps(railOpt.textureKind);
  const metalPbr = getBrushedMetalPBRMaps();
  const leatherPbr = getLeatherPBRMaps();

  const feltTex = createFeltTexture(
    feltOpt.colorHex,
    feltOpt.secondaryHex ?? feltOpt.colorHex,
    isHighOrUltra
  );
  const feltMat = new THREE.MeshStandardMaterial({
    map: feltTex,
    normalMap: isLow ? null : feltPbr.normalMap,
    normalScale: new THREE.Vector2(isUltra ? 0.56 : 0.44, isUltra ? 0.56 : 0.44),
    roughnessMap: isLow ? null : feltPbr.roughnessMap,
    roughness: feltOpt.roughness,
    metalness: 0.0,
    envMapIntensity: 0.55,
  });
  enhanceFeltMaterialWithGLSL(feltMat, feltOpt.colorHex, tableDef.keyLightHex, isHighOrUltra);

  const cushionClothMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color(feltOpt.colorHex).multiplyScalar(0.92),
    normalMap: isLow ? null : feltPbr.normalMap,
    normalScale: new THREE.Vector2(0.42, 0.42),
    roughnessMap: isLow ? null : feltPbr.roughnessMap,
    roughness: 0.88,
    metalness: 0.0,
    envMapIntensity: 0.52,
  });

  const railTex = createSurfaceTexture(
    railOpt.textureKind,
    railOpt.colorHex,
    railOpt.secondaryHex ?? tableDef.apronHex,
    isHighOrUltra
  );
  const railClearcoat =
    railOpt.textureKind === 'stone'
      ? 0.14
      : railOpt.textureKind === 'carbon'
        ? 0.92
        : railOpt.textureKind === 'ice' || railOpt.textureKind === 'marble'
          ? 0.86
          : 0.72;
  const railMat = isLow
    ? new THREE.MeshStandardMaterial({
        map: railTex,
        roughness: railOpt.roughness,
        metalness: railOpt.metalness,
      })
    : new THREE.MeshPhysicalMaterial({
        map: railTex,
        normalMap: railPbr.normalMap,
        normalScale: new THREE.Vector2(isUltra ? 0.92 : 0.78, isUltra ? 0.92 : 0.78),
        roughnessMap: railPbr.roughnessMap,
        roughness: Math.max(0.28, railOpt.roughness),
        metalness: railOpt.metalness,
        clearcoat: railClearcoat,
        clearcoatRoughness: railOpt.textureKind === 'carbon' ? 0.1 : 0.17,
        envMapIntensity: isUltra ? 1.38 : 1.15,
      });

  const apronMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color(tableDef.apronHex),
    normalMap: isLow ? null : railPbr.normalMap,
    normalScale: new THREE.Vector2(0.55, 0.55),
    roughnessMap: isLow ? null : railPbr.roughnessMap,
    roughness: Math.min(0.84, railOpt.roughness + 0.16),
    metalness: railOpt.metalness,
    envMapIntensity: 0.9,
  });

  const pocketHardwareMat = isLow
    ? new THREE.MeshStandardMaterial({
        color: new THREE.Color(pocketOpt.colorHex),
        roughness: pocketOpt.roughness,
        metalness: pocketOpt.metalness,
      })
    : new THREE.MeshPhysicalMaterial({
        color: new THREE.Color(pocketOpt.colorHex),
        normalMap: metalPbr.normalMap,
        normalScale: new THREE.Vector2(isUltra ? 0.72 : 0.58, isUltra ? 0.72 : 0.58),
        roughnessMap: metalPbr.roughnessMap,
        roughness: Math.max(0.26, pocketOpt.roughness),
        metalness: pocketOpt.metalness,
        clearcoat: 0.34,
        clearcoatRoughness: 0.22,
        envMapIntensity: isUltra ? 1.55 : 1.28,
      });

  const leatherMat = isLow
    ? new THREE.MeshStandardMaterial({
        color: 0x151314,
        roughness: 0.44,
        metalness: 0.08,
      })
    : new THREE.MeshPhysicalMaterial({
        color: 0x161415,
        normalMap: leatherPbr.normalMap,
        normalScale: new THREE.Vector2(isUltra ? 1.05 : 0.88, isUltra ? 1.05 : 0.88),
        roughnessMap: leatherPbr.roughnessMap,
        roughness: 0.58,
        metalness: 0.05,
        clearcoat: 0.2,
        clearcoatRoughness: 0.38,
        envMapIntensity: 0.95,
      });

  const pocketInnerWallMat = new THREE.MeshStandardMaterial({
    color: 0x060607,
    roughness: 0.94,
    metalness: 0.02,
    side: THREE.DoubleSide,
  });

  const pocketAbyssMat = new THREE.MeshBasicMaterial({
    color: 0x020203,
  });

  const netWireMat = new THREE.MeshStandardMaterial({
    color: 0x26211d,
    roughness: 0.68,
    metalness: 0.25,
    wireframe: true,
  });

  const isEmissiveDecor =
    decorOpt.id === 'decor_led_strip' ||
    decorOpt.id === 'decor_ember_seams' ||
    decorOpt.id === 'decor_spectral_rings';

  const decorMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color(decorOpt.colorHex),
    normalMap: isLow ? null : metalPbr.normalMap,
    normalScale: new THREE.Vector2(0.35, 0.35),
    roughness: decorOpt.roughness,
    metalness: decorOpt.metalness,
    emissive: isEmissiveDecor ? new THREE.Color(decorOpt.colorHex) : new THREE.Color(0x000000),
    emissiveIntensity: isEmissiveDecor ? 0.85 : 0.0,
  });

  const hasGlowRim =
    tableDef.id === 'phantom' ||
    tableDef.id === 'inferno' ||
    tableDef.id === 'neon_pulse' ||
    decorOpt.id === 'decor_spectral_rings';

  // =========================================================================
  // 1. REAL CARVED-OUT FELT BED (6 TRUE OPEN CIRCULAR POCKET HOLES!)
  // =========================================================================
  const feltBed = createCarvedFeltMesh(tableGeo, feltMat);
  feltBed.receiveShadow = true;
  root.add(feltBed);

  // Recessed structural slate cabinet strictly inset inside all 6 pocket wells
  const coreCabinet = new THREE.Mesh(
    new THREE.BoxGeometry(TABLE_PLAY_LENGTH - 0.18, 0.21, TABLE_PLAY_WIDTH - 0.18),
    apronMat
  );
  coreCabinet.position.set(0, -0.107, 0);
  coreCabinet.castShadow = true;
  coreCabinet.receiveShadow = true;
  root.add(coreCabinet);

  // =========================================================================
  // 2. SIX FLUSH-MITERED CLOTH CUSHIONS (EXACT 0.000mm CONTACT WITH POCKET LINERS!)
  // =========================================================================
  // Exact intersection points where corner liner outer circle (r=0.081) meets cushion back planes
  const cornerDxOnLong = Math.sqrt(S.cornerLinerOuterR ** 2 - (cushBackZ - S.cornerCenterZ) ** 2); // 0.07795
  const cornerLongBackX = S.cornerCenterX - cornerDxOnLong; // 1.21405
  const cornerDzOnShort = Math.sqrt(S.cornerLinerOuterR ** 2 - (cushBackX - S.cornerCenterX) ** 2); // 0.07795
  const cornerShortBackZ = S.cornerCenterZ - cornerDzOnShort; // 0.57905

  // Exact intersection where side liner outer circle (r=0.076) meets long cushion back plane
  const sideLongBackX = Math.sqrt(S.sideLinerOuterR ** 2 - (cushBackZ - S.sideCenterZ) ** 2); // 0.07599

  // 4 Long Cushions (built directly in world XZ coordinates — zero flip bugs!)
  for (const sx of [-1, 1] as const) {
    for (const sz of [-1, 1] as const) {
      const noseSideX = sx * SIDE_GAP;
      const noseCornerX = sx * (S.hl - CORNER_POCKET_GAP);
      const backSideX = sx * sideLongBackX;
      const backCornerX = sx * cornerLongBackX;
      const noseZ = sz * S.hw;
      const backZ = sz * cushBackZ;

      const mesh = createQuadExtrudeXZ(
        [
          [noseSideX, noseZ],
          [noseCornerX, noseZ],
          [backCornerX, backZ],
          [backSideX, backZ],
        ],
        CUSHION_HEIGHT,
        cushionClothMat
      );
      mesh.position.y = 0.001;
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      root.add(mesh);
    }
  }

  // 2 Short Cushions (left & right ends)
  for (const sx of [-1, 1] as const) {
    const noseX = sx * S.hl;
    const backX = sx * cushBackX;
    const noseZ = S.hw - CORNER_POCKET_GAP;
    const backZ = cornerShortBackZ;

    const mesh = createQuadExtrudeXZ(
      [
        [noseX, -noseZ],
        [noseX, noseZ],
        [backX, backZ],
        [backX, -backZ],
      ],
      CUSHION_HEIGHT,
      cushionClothMat
    );
    mesh.position.y = 0.001;
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    root.add(mesh);
  }

  // =========================================================================
  // 3. SIX SEAMLESS WOOD RAILS + CONNECTED SIDE APRONS + INLAID DIAMOND SIGHTS
  // =========================================================================
  const longRailLen = S.cornerMeetLongX - S.sideMeetLongX; // 1.035m
  const longRailMidX = (S.cornerMeetLongX + S.sideMeetLongX) * 0.5; // 0.6325m
  const longRailMidZ = (cushBackZ + S.outerHW) * 0.5; // 0.738m

  for (const sx of [-1, 1] as const) {
    for (const sz of [-1, 1] as const) {
      const railGeo =
        tableDef.id === 'neon_pulse' || tableDef.id === 'glacier'
          ? createChamferedBarGeometry(longRailLen, S.railHeight, S.railWidth)
          : createBeveledRailGeometry(longRailLen, S.railHeight, S.railWidth);
      const railMesh = new THREE.Mesh(railGeo, railMat);
      railMesh.name = `LongRail_${sx > 0 ? 'R' : 'L'}_${sz > 0 ? 'B' : 'T'}`;
      railMesh.position.set(sx * longRailMidX, S.railHeight * 0.5, sz * longRailMidZ);
      railMesh.castShadow = true;
      railMesh.receiveShadow = true;
      root.add(railMesh);

      // Connected wooden side apron running seamlessly from side saddle (0.115) to corner casting (1.150)
      const skirt = new THREE.Mesh(
        new THREE.BoxGeometry(longRailLen + 0.004, 0.175, S.railWidth * 0.84),
        apronMat
      );
      skirt.position.set(sx * longRailMidX, -0.088, sz * (longRailMidZ - 0.008));
      skirt.castShadow = true;
      skirt.receiveShadow = true;
      root.add(skirt);

      // Upper & lower recessed brass/theme molding beads along outer apron face
      const beadTop = new THREE.Mesh(new THREE.BoxGeometry(longRailLen, 0.01, 0.01), decorMat);
      beadTop.position.set(sx * longRailMidX, -0.006, sz * (S.outerHW - 0.008));
      root.add(beadTop);

      const beadBot = new THREE.Mesh(new THREE.BoxGeometry(longRailLen, 0.01, 0.01), decorMat);
      beadBot.position.set(sx * longRailMidX, -0.152, sz * (S.outerHW - 0.022));
      root.add(beadBot);

      // 3 regulation diamond sights inlaid flush into top of each long rail segment
      for (const f of [-0.31, 0, 0.31]) {
        const sight = createElongatedDiamondInlay(tableDef.id, decorMat, false);
        sight.position.set(
          sx * (longRailMidX + f * longRailLen),
          S.railHeight + 0.0008,
          sz * longRailMidZ
        );
        root.add(sight);
      }
    }
  }

  // 2 Short Wood Rails (spanning exactly z = -0.515 to +0.515, meeting corner castings at 0.000mm!)
  const shortRailLen = S.cornerMeetShortZ * 2; // 1.030m
  const shortRailMidX = (cushBackX + S.outerHL) * 0.5; // 1.373m

  for (const sx of [-1, 1] as const) {
    const railGeo =
      tableDef.id === 'neon_pulse' || tableDef.id === 'glacier'
        ? createChamferedBarGeometry(shortRailLen, S.railHeight, S.railWidth)
        : createBeveledRailGeometry(shortRailLen, S.railHeight, S.railWidth);
    railGeo.rotateY(Math.PI / 2);
    const railMesh = new THREE.Mesh(railGeo, railMat);
    railMesh.name = `ShortRail_${sx > 0 ? 'R' : 'L'}`;
    railMesh.position.set(sx * shortRailMidX, S.railHeight * 0.5, 0);
    railMesh.castShadow = true;
    railMesh.receiveShadow = true;
    root.add(railMesh);

    const skirt = new THREE.Mesh(
      new THREE.BoxGeometry(S.railWidth * 0.84, 0.175, shortRailLen + 0.004),
      apronMat
    );
    skirt.position.set(sx * (shortRailMidX - 0.008), -0.088, 0);
    skirt.castShadow = true;
    skirt.receiveShadow = true;
    root.add(skirt);

    const beadTop = new THREE.Mesh(new THREE.BoxGeometry(0.01, 0.01, shortRailLen), decorMat);
    beadTop.position.set(sx * (S.outerHL - 0.008), -0.006, 0);
    root.add(beadTop);

    const beadBot = new THREE.Mesh(new THREE.BoxGeometry(0.01, 0.01, shortRailLen), decorMat);
    beadBot.position.set(sx * (S.outerHL - 0.022), -0.152, 0);
    root.add(beadBot);

    for (const f of [-0.28, 0, 0.28]) {
      const sight = createElongatedDiamondInlay(tableDef.id, decorMat, true);
      sight.position.set(sx * shortRailMidX, S.railHeight + 0.0008, f * shortRailLen);
      root.add(sight);
    }
  }

  // =========================================================================
  // 4. FOUR INTEGRATED CORNER POCKETS (BUILT DIRECTLY IN WORLD XZ — 0.000mm SEAMS!)
  // =========================================================================
  for (const sx of [-1, 1] as const) {
    for (const sz of [-1, 1] as const) {
      root.add(
        buildIntegratedCornerPocket({
          sx,
          sz,
          hardwareMat: pocketHardwareMat,
          leatherMat,
          innerWallMat: pocketInnerWallMat,
          abyssMat: pocketAbyssMat,
          netMat: netWireMat,
          decorMat,
          hasGlowRim,
        })
      );
    }
  }

  // =========================================================================
  // 5. TWO INTEGRATED MIDDLE (SIDE) POCKETS (BUILT DIRECTLY IN WORLD XZ — 0.000mm SEAMS!)
  // =========================================================================
  for (const sz of [-1, 1] as const) {
    root.add(
      buildIntegratedSidePocket({
        sz,
        hardwareMat: pocketHardwareMat,
        leatherMat,
        innerWallMat: pocketInnerWallMat,
        abyssMat: pocketAbyssMat,
        netMat: netWireMat,
        decorMat,
        hasGlowRim,
      })
    );
  }

  // =========================================================================
  // 6. TABLE-UNIQUE ARCHITECTURAL PEDESTALS & LEGS
  // =========================================================================
  addUniqueTableArchitecture(root, tableDef.id, railMat, apronMat, pocketHardwareMat, decorMat);

  // =========================================================================
  // 7. OVERHEAD CHAMPIONSHIP BILLIARD LAMP (auto-hidden in Top / Free / Shot views!)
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

  const coneMat = isLow ? null : createLampLightConeMaterial(tableDef.keyLightHex, isUltra ? 0.068 : 0.052);
  const coneGeo = coneMat ? new THREE.CylinderGeometry(0.145, 0.54, 1.05, 22, 1, true) : null;

  for (const lx of [-0.62, 0, 0.62]) {
    const shade = new THREE.Mesh(new THREE.ConeGeometry(0.17, 0.13, 18, 1, true), shadeMat);
    shade.position.set(lx, -0.075, 0);
    lampGroup.add(shade);

    const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.042, 12, 8), bulbMat);
    bulb.position.set(lx, -0.095, 0);
    lampGroup.add(bulb);

    if (coneMat && coneGeo) {
      const cone = new THREE.Mesh(coneGeo, coneMat);
      cone.position.set(lx, -0.65, 0);
      lampGroup.add(cone);
    }
  }
  root.add(lampGroup);

  return root;
}

/**
 * Helper to extrude a 4-vertex polygon specified in world (x, z) coordinates upward by `height`.
 * Automatically guarantees CCW winding in Shape XY space (where shapeY = -worldZ).
 */
function createQuadExtrudeXZ(
  ptsWorldXZ: Array<[number, number]>,
  height: number,
  mat: THREE.Material
): THREE.Mesh {
  const pts2D = ptsWorldXZ.map(([x, z]) => new THREE.Vector2(x, -z));
  // Ensure positive signed area (CCW) so normals always point cleanly outward!
  let area = 0;
  for (let i = 0; i < pts2D.length; i++) {
    const a = pts2D[i];
    const b = pts2D[(i + 1) % pts2D.length];
    area += a.x * b.y - b.x * a.y;
  }
  if (area < 0) pts2D.reverse();

  const shape = new THREE.Shape(pts2D);
  const geo = extrudeWorldXZ(shape, height, true);
  return new THREE.Mesh(geo, mat);
}

/**
 * Felt bed at y = 0 with 6 strictly-interior circular pocket holes and rounded outer corners
 * tucked cleanly inside the continuous outer wood & brass frame.
 */
function createCarvedFeltMesh(
  tableGeo: TableGeometry,
  feltMat: THREE.Material
): THREE.Mesh {
  const S = TABLE_FRAME_SPEC;
  const cx = S.cornerCenterX;
  const cy = S.cornerCenterZ;
  const rOut = 0.122; // 5.5cm outside hole (0.067), 1.8cm inside outer corner casting (0.140)
  const outerHL = cx + rOut; // 1.414 (< 1.432)
  const outerHW = cy + rOut; // 0.779 (< 0.797, > 0.741 side hole outer edge)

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
    uv.setXY(i, (x + S.hl) / (S.hl * 2), (y + S.hw) / (S.hw * 2));
  }
  uv.needsUpdate = true;

  geo.rotateX(-Math.PI / 2);
  const mesh = new THREE.Mesh(geo, feltMat);
  mesh.name = 'FeltBed';
  mesh.position.y = 0;
  return mesh;
}

/**
 * Builds a 100% flush, zero-gap Corner Pocket Assembly directly in world (x, z) coordinates
 * for quadrant (sx, sz). Every point is sampled cleanly in world XZ, guaranteeing:
 * - Flush 0.000mm vertical mating against BOTH the long wood rail (|x|=1.150) and short wood rail (|z|=0.515)
 * - Exact outer corner curve (R=0.140) tangent to both outer table rails (1.432 & 0.797)
 * - Exact symmetric molded leather collar hugging the open circular hole (r=0.067)
 * - Connected outer brass apron shroud + hanging woven drop basket
 */
function buildIntegratedCornerPocket(opts: {
  sx: 1 | -1;
  sz: 1 | -1;
  hardwareMat: THREE.Material;
  leatherMat: THREE.Material;
  innerWallMat: THREE.Material;
  abyssMat: THREE.Material;
  netMat: THREE.Material;
  decorMat: THREE.Material;
  hasGlowRim: boolean;
}): THREE.Group {
  const { sx, sz, hardwareMat, leatherMat, innerWallMat, abyssMat, netMat, decorMat, hasGlowRim } =
    opts;
  const S = TABLE_FRAME_SPEC;
  const group = new THREE.Group();
  group.name = `CornerPocket_${sx > 0 ? 'R' : 'L'}_${sz > 0 ? 'B' : 'T'}`;

  const cx = S.cornerCenterX; // 1.292
  const cz = S.cornerCenterZ; // 0.657
  const cushBackX = S.hl + S.cushDepth; // 1.314
  const cushBackZ = S.hw + S.cushDepth; // 0.679
  const holeR = S.cornerHoleR;          // 0.067
  const linerR = S.cornerLinerOuterR;   // 0.081

  // Helper: map canonical (+1, +1) bottom-right quadrant point (u, v) to target quadrant (sx*u, sz*v)
  // and into Shape 2D space (shapeX = worldX, shapeY = -worldZ)
  const toShapePt = (u: number, v: number): THREE.Vector2 => new THREE.Vector2(sx * u, -sz * v);

  // Compute exact symmetric angles where linerR circle meets cushBackX and cushBackZ in canonical (+1,+1)
  const thetaShort = Math.atan2(
    -Math.sqrt(linerR * linerR - (cushBackX - cx) ** 2),
    cushBackX - cx
  ); // ≈ -1.2956 rad (-74.2°)
  const thetaLong = Math.atan2(
    cushBackZ - cz,
    -Math.sqrt(linerR * linerR - (cushBackZ - cz) ** 2)
  ); // ≈ +2.866 rad (+164.2°)

  // 1. SOLID INTEGRATED CORNER BRASS CASTING (flush with both wood rails & outer corner!)
  const castPts: THREE.Vector2[] = [];
  // Outer edge along long rail from x=1.150 to corner arc start (1.292, 0.797)
  castPts.push(toShapePt(S.cornerMeetLongX, S.outerHW));
  castPts.push(toShapePt(cx, S.outerHW));
  // Smooth quarter-circle outer corner (from angle +PI/2 down to 0 in canonical +u,+v)
  const arcSegs = 22;
  for (let i = 1; i <= arcSegs; i++) {
    const a = (Math.PI / 2) * (1 - i / arcSegs);
    castPts.push(toShapePt(cx + Math.cos(a) * S.cornerOuterR, cz + Math.sin(a) * S.cornerOuterR));
  }
  // Outer edge along short rail down to z=0.515, then across short wood rail width to cushBackX
  castPts.push(toShapePt(S.outerHL, S.cornerMeetShortZ));
  castPts.push(toShapePt(cushBackX, S.cornerMeetShortZ));
  // Inner pocket throat arc sweeping symmetrically from thetaShort -> thetaLong around (cx, cz)
  const innerSegs = 26;
  for (let i = 0; i <= innerSegs; i++) {
    const a = thetaShort + ((thetaLong - thetaShort) * i) / innerSegs;
    castPts.push(toShapePt(cx + Math.cos(a) * linerR, cz + Math.sin(a) * linerR));
  }
  // Back along long cushion lip to long wood rail join (1.150, 0.679)
  castPts.push(toShapePt(S.cornerMeetLongX, cushBackZ));

  const castShape = makeCCWShape(castPts);
  const castMesh = new THREE.Mesh(extrudeWorldXZ(castShape, S.railHeight + 0.002, true), hardwareMat);
  castMesh.name = 'CornerCasting';
  castMesh.position.y = -0.001;
  castMesh.castShadow = true;
  castMesh.receiveShadow = true;
  group.add(castMesh);

  // 2. CONNECTED CORNER APRON SKIRT (drops seamlessly below the corner casting & connects both side aprons!)
  const skirtPts: THREE.Vector2[] = [];
  const skirtOuterR = S.cornerOuterR - 0.012;
  skirtPts.push(toShapePt(S.cornerMeetLongX, S.outerHW - 0.012));
  skirtPts.push(toShapePt(cx, S.outerHW - 0.012));
  for (let i = 1; i <= 18; i++) {
    const a = (Math.PI / 2) * (1 - i / 18);
    skirtPts.push(toShapePt(cx + Math.cos(a) * skirtOuterR, cz + Math.sin(a) * skirtOuterR));
  }
  skirtPts.push(toShapePt(S.outerHL - 0.012, S.cornerMeetShortZ));
  skirtPts.push(toShapePt(S.outerHL - 0.052, S.cornerMeetShortZ));
  for (let i = 0; i <= 18; i++) {
    const a = thetaShort + ((thetaLong - thetaShort) * i) / 18;
    skirtPts.push(toShapePt(cx + Math.cos(a) * (holeR + 0.006), cz + Math.sin(a) * (holeR + 0.006)));
  }
  skirtPts.push(toShapePt(S.cornerMeetLongX, S.outerHW - 0.052));

  const skirtShape = makeCCWShape(skirtPts);
  const skirtMesh = new THREE.Mesh(extrudeWorldXZ(skirtShape, 0.145, false), hardwareMat);
  skirtMesh.position.y = -0.145;
  skirtMesh.castShadow = true;
  group.add(skirtMesh);

  // 3. MOLDED DARK LEATHER POCKET LINER COLLAR (sits flush inside linerR..holeR, raised 4mm above brass!)
  const linerPts: THREE.Vector2[] = [];
  const linerSegs = 24;
  for (let i = 0; i <= linerSegs; i++) {
    const a = thetaShort + ((thetaLong - thetaShort) * i) / linerSegs;
    linerPts.push(toShapePt(cx + Math.cos(a) * (linerR + 0.002), cz + Math.sin(a) * (linerR + 0.002)));
  }
  for (let i = linerSegs; i >= 0; i--) {
    const a = thetaShort + ((thetaLong - thetaShort) * i) / linerSegs;
    linerPts.push(toShapePt(cx + Math.cos(a) * holeR, cz + Math.sin(a) * holeR));
  }
  const linerShape = makeCCWShape(linerPts);
  const linerMesh = new THREE.Mesh(extrudeWorldXZ(linerShape, S.railHeight + 0.006, true), leatherMat);
  linerMesh.name = 'CornerLeatherLiner';
  linerMesh.position.y = 0.0;
  linerMesh.castShadow = true;
  group.add(linerMesh);

  // 4. DEEP OPEN PITCH-BLACK POCKET WELL + HANGING DROP BASKET (centered at exact world pocket position!)
  const wx = sx * cx;
  const wz = sz * cz;

  const wellWall = new THREE.Mesh(
    new THREE.CylinderGeometry(holeR, holeR * 0.88, 0.178, 28, 1, true),
    innerWallMat
  );
  wellWall.position.set(wx, -0.089, wz);
  group.add(wellWall);

  const abyssDisc = new THREE.Mesh(new THREE.CircleGeometry(holeR * 0.9, 24), abyssMat);
  abyssDisc.rotation.x = -Math.PI / 2;
  abyssDisc.position.set(wx, -0.175, wz);
  group.add(abyssDisc);

  const basketNet = new THREE.Mesh(
    new THREE.CylinderGeometry(holeR * 0.98, holeR * 0.62, 0.12, 14, 4, true),
    netMat
  );
  basketNet.position.set(wx, -0.185, wz);
  group.add(basketNet);

  const bottomRing = new THREE.Mesh(
    new THREE.TorusGeometry(holeR * 0.63, 0.0085, 8, 18),
    hardwareMat
  );
  bottomRing.rotation.x = Math.PI / 2;
  bottomRing.position.set(wx, -0.244, wz);
  group.add(bottomRing);

  if (hasGlowRim) {
    const glow = new THREE.Mesh(new THREE.TorusGeometry(holeR * 0.96, 0.0035, 8, 24), decorMat);
    glow.rotation.x = Math.PI / 2;
    glow.position.set(wx, -0.009, wz);
    group.add(glow);
  }

  return group;
}

/**
 * Builds a 100% flush, zero-gap Side (Middle) Pocket Assembly directly in world (x, z) coordinates
 * for sz = +1 (bottom side) or sz = -1 (top side).
 * Mates at 0.000mm with both left and right long wood rails at x = ±0.115!
 */
function buildIntegratedSidePocket(opts: {
  sz: 1 | -1;
  hardwareMat: THREE.Material;
  leatherMat: THREE.Material;
  innerWallMat: THREE.Material;
  abyssMat: THREE.Material;
  netMat: THREE.Material;
  decorMat: THREE.Material;
  hasGlowRim: boolean;
}): THREE.Group {
  const { sz, hardwareMat, leatherMat, innerWallMat, abyssMat, netMat, decorMat, hasGlowRim } = opts;
  const S = TABLE_FRAME_SPEC;
  const group = new THREE.Group();
  group.name = `SidePocket_${sz > 0 ? 'B' : 'T'}`;

  const cz = S.sideCenterZ; // 0.678
  const cushBackZ = S.hw + S.cushDepth; // 0.679
  const holeR = S.sideHoleR;            // 0.063
  const linerR = S.sideLinerOuterR;     // 0.076

  const toShapePt = (x: number, zPos: number): THREE.Vector2 => new THREE.Vector2(x, -sz * zPos);

  const startAngle = Math.atan2(cushBackZ - cz, linerR); // ≈ +0.013 rad
  const endAngle = Math.PI - startAngle;                 // ≈ PI - 0.013 rad

  // 1. SOLID INTEGRATED SIDE SADDLE BRACKET (spans x = -0.115..+0.115 flush with BOTH long rails!)
  const saddlePts: THREE.Vector2[] = [];
  // Outer face along z = 0.797 with subtle sculpted 8mm outward curve over pocket center
  const outerSegs = 18;
  for (let i = 0; i <= outerSegs; i++) {
    const t = i / outerSegs;
    const x = -S.sideMeetLongX + t * (S.sideMeetLongX * 2);
    const bulge = Math.sin(t * Math.PI) * 0.008;
    saddlePts.push(toShapePt(x, S.outerHW + bulge));
  }
  // Right rail mating face down to cushion back line (x = +0.115, z = 0.679)
  saddlePts.push(toShapePt(S.sideMeetLongX, cushBackZ));
  // Semicircular pocket throat cutout hugging linerR (sweeping right -> outward -> left)
  const innerSegs = 24;
  for (let i = 0; i <= innerSegs; i++) {
    const a = startAngle + ((endAngle - startAngle) * i) / innerSegs;
    saddlePts.push(toShapePt(Math.cos(a) * linerR, cz + Math.sin(a) * linerR));
  }
  // Left rail mating face back to outer rail (x = -0.115, z = 0.679)
  saddlePts.push(toShapePt(-S.sideMeetLongX, cushBackZ));

  const saddleShape = makeCCWShape(saddlePts);
  const saddleMesh = new THREE.Mesh(
    extrudeWorldXZ(saddleShape, S.railHeight + 0.002, true),
    hardwareMat
  );
  saddleMesh.name = 'SideSaddle';
  saddleMesh.position.y = -0.001;
  saddleMesh.castShadow = true;
  saddleMesh.receiveShadow = true;
  group.add(saddleMesh);

  // 2. CONNECTED SIDE POCKET APRON SHROUD (bridges left & right wooden aprons seamlessly!)
  const shroudPts: THREE.Vector2[] = [];
  for (let i = 0; i <= 14; i++) {
    const t = i / 14;
    const x = -S.sideMeetLongX + t * (S.sideMeetLongX * 2);
    const bulge = Math.sin(t * Math.PI) * 0.008;
    shroudPts.push(toShapePt(x, S.outerHW - 0.012 + bulge));
  }
  shroudPts.push(toShapePt(S.sideMeetLongX, S.outerHW - 0.05));
  for (let i = 0; i <= 16; i++) {
    const a = startAngle + ((endAngle - startAngle) * i) / 16;
    shroudPts.push(toShapePt(Math.cos(a) * (holeR + 0.006), cz + Math.sin(a) * (holeR + 0.006)));
  }
  shroudPts.push(toShapePt(-S.sideMeetLongX, S.outerHW - 0.05));

  const shroudShape = makeCCWShape(shroudPts);
  const shroudMesh = new THREE.Mesh(extrudeWorldXZ(shroudShape, 0.145, false), hardwareMat);
  shroudMesh.position.y = -0.145;
  shroudMesh.castShadow = true;
  group.add(shroudMesh);

  // 3. MOLDED DARK LEATHER SEMICIRCULAR LINER COLLAR (raised 4mm flush inside saddle!)
  const linerPts: THREE.Vector2[] = [];
  const linerSegs = 22;
  for (let i = 0; i <= linerSegs; i++) {
    const a = startAngle + ((endAngle - startAngle) * i) / linerSegs;
    linerPts.push(toShapePt(Math.cos(a) * (linerR + 0.002), cz + Math.sin(a) * (linerR + 0.002)));
  }
  for (let i = linerSegs; i >= 0; i--) {
    const a = startAngle + ((endAngle - startAngle) * i) / linerSegs;
    linerPts.push(toShapePt(Math.cos(a) * holeR, cz + Math.sin(a) * holeR));
  }
  const linerShape = makeCCWShape(linerPts);
  const linerMesh = new THREE.Mesh(
    extrudeWorldXZ(linerShape, S.railHeight + 0.006, true),
    leatherMat
  );
  linerMesh.name = 'SideLeatherLiner';
  linerMesh.position.y = 0.0;
  group.add(linerMesh);

  // 4. DEEP OPEN PITCH-BLACK POCKET WELL + HANGING DROP BASKET
  const wz = sz * cz;

  const wellWall = new THREE.Mesh(
    new THREE.CylinderGeometry(holeR, holeR * 0.86, 0.178, 26, 1, true),
    innerWallMat
  );
  wellWall.position.set(0, -0.089, wz);
  group.add(wellWall);

  const abyssDisc = new THREE.Mesh(new THREE.CircleGeometry(holeR * 0.88, 22), abyssMat);
  abyssDisc.rotation.x = -Math.PI / 2;
  abyssDisc.position.set(0, -0.175, wz);
  group.add(abyssDisc);

  const basketNet = new THREE.Mesh(
    new THREE.CylinderGeometry(holeR * 0.96, holeR * 0.6, 0.125, 14, 4, true),
    netMat
  );
  basketNet.position.set(0, -0.186, wz);
  group.add(basketNet);

  const bottomRing = new THREE.Mesh(
    new THREE.TorusGeometry(holeR * 0.61, 0.0085, 8, 18),
    hardwareMat
  );
  bottomRing.rotation.x = Math.PI / 2;
  bottomRing.position.set(0, -0.246, wz);
  group.add(bottomRing);

  if (hasGlowRim) {
    const glow = new THREE.Mesh(new THREE.TorusGeometry(holeR * 0.95, 0.0035, 8, 22), decorMat);
    glow.rotation.x = Math.PI / 2;
    glow.position.set(0, -0.009, wz);
    group.add(glow);
  }

  return group;
}

/** Ensures polygon vertices are wound counter-clockwise before building a THREE.Shape */
function makeCCWShape(pts: THREE.Vector2[]): THREE.Shape {
  let area = 0;
  for (let i = 0; i < pts.length; i++) {
    const a = pts[i];
    const b = pts[(i + 1) % pts.length];
    area += a.x * b.y - b.x * a.y;
  }
  const ordered = area < 0 ? [...pts].reverse() : pts;
  return new THREE.Shape(ordered);
}

function createElongatedDiamondInlay(
  tableId: TableCustomization['tableId'],
  mat: THREE.Material,
  rotatedForShortRail: boolean
): THREE.Mesh {
  if (tableId === 'celestial') {
    const mesh = new THREE.Mesh(new THREE.OctahedronGeometry(0.0085, 0), mat);
    mesh.scale.set(1.2, 0.25, 0.7);
    if (rotatedForShortRail) mesh.rotation.y = Math.PI / 2;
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
  const mesh = new THREE.Mesh(geo, mat);
  if (rotatedForShortRail) mesh.rotation.y = Math.PI / 2;
  return mesh;
}

function createBeveledRailGeometry(w: number, h: number, d: number): THREE.BufferGeometry {
  const shape = new THREE.Shape();
  const b = 0.007;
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
  const ch = 0.011;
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

  const woodPbr = getSurfacePBRMaps('wood');
  const feltPbr = getFeltPBRMaps();

  const floorTex = createSurfaceTexture('wood', '#1E1814', '#100D0B', true);
  floorTex.repeat.set(6, 6);
  const floorNormal = woodPbr.normalMap.clone();
  floorNormal.repeat.set(6, 6);
  floorNormal.needsUpdate = true;
  const floorRough = woodPbr.roughnessMap.clone();
  floorRough.repeat.set(6, 6);
  floorRough.needsUpdate = true;

  const floorMat = new THREE.MeshStandardMaterial({
    map: floorTex,
    normalMap: floorNormal,
    normalScale: new THREE.Vector2(0.8, 0.8),
    roughnessMap: floorRough,
    roughness: 0.62,
    metalness: 0.08,
  });
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(18, 18), floorMat);
  floor.rotation.x = -Math.PI / 2;
  floor.position.y = -0.84;
  floor.receiveShadow = true;
  room.add(floor);

  const rugMat = new THREE.MeshStandardMaterial({
    color: 0x181513,
    normalMap: feltPbr.normalMap,
    normalScale: new THREE.Vector2(0.75, 0.75),
    roughnessMap: feltPbr.roughnessMap,
    roughness: 0.94,
    metalness: 0.0,
  });
  const rug = new THREE.Mesh(new THREE.BoxGeometry(3.9, 0.008, 2.55), rugMat);
  rug.position.y = -0.835;
  rug.receiveShadow = true;
  room.add(rug);

  const rugTrim = new THREE.Mesh(
    new THREE.BoxGeometry(3.96, 0.006, 2.61),
    new THREE.MeshStandardMaterial({
      color: 0x5c4b30,
      normalMap: getBrushedMetalPBRMaps().normalMap,
      roughness: 0.48,
      metalness: 0.45,
    })
  );
  rugTrim.position.y = -0.837;
  room.add(rugTrim);

  const wallMat = new THREE.MeshStandardMaterial({
    color: 0x141210,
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
    color: 0x2a2119,
    normalMap: woodPbr.normalMap,
    normalScale: new THREE.Vector2(0.65, 0.65),
    roughness: 0.52,
    metalness: 0.16,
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
