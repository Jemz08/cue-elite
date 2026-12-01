import * as THREE from 'three';
import { getCueDef } from '../catalog/CuesCatalog';
import { createSurfaceTexture } from './ProceduralTextures';

/**
 * Builds handcrafted multi-part 3D cue models for all 8 collectible cues.
 * Coordinate convention: cue runs along the -X axis (tip at x = 0, butt end at x = -1.46m),
 * so placing the cue group at the cue ball and rotating by `-aimAngle` aligns it cleanly!
 */
export function buildCueStick3D(cueId: string): THREE.Group {
  const def = getCueDef(cueId);
  const root = new THREE.Group();
  root.name = `Cue_${def.id}`;

  const totalLength = 1.46; // Official 57.5-inch cue

  // Helper to place a cylinder segment horizontally along -X from `startDist` to `endDist` from tip
  const addSegment = (
    startDist: number,
    endDist: number,
    rTip: number,
    rButt: number,
    mat: THREE.Material,
    radialSegs = 20
  ): THREE.Mesh => {
    const len = endDist - startDist;
    // Cylinder default axis is +Y (top = +len/2, bottom = -len/2).
    // Rotate Z by -PI/2 maps +Y -> +X (toward tip), -Y -> -X (toward butt).
    const geo = new THREE.CylinderGeometry(rTip, rButt, len, radialSegs);
    geo.rotateZ(-Math.PI / 2);
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.x = -(startDist + len * 0.5);
    mesh.castShadow = true;
    root.add(mesh);
    return mesh;
  };

  // Shared core materials
  const tipMat = new THREE.MeshStandardMaterial({
    color: 0x2c4870, // Chalked blue-gray layered leather tip
    roughness: 0.88,
    metalness: 0.0,
  });
  const ferruleMat = new THREE.MeshStandardMaterial({
    color: def.id === 'cyberstrike' || def.id === 'dragons_wrath' ? 0x1b1e24 : 0xf4f0e6,
    roughness: 0.22,
    metalness: 0.08,
  });

  const primaryTex = createSurfaceTexture(
    def.id === 'cyberstrike'
      ? 'carbon'
      : def.id === 'frostbite' || def.id === 'diamond_phantom'
        ? 'ice'
        : def.id === 'voidwalker'
          ? 'celestial'
          : def.id === 'golden_monarch' || def.id === 'phoenix'
            ? 'wood'
            : 'stone',
    def.primaryColor,
    def.secondaryColor
  );

  const buttMat = new THREE.MeshStandardMaterial({
    map: primaryTex,
    roughness:
      def.id === 'golden_monarch' || def.id === 'diamond_phantom'
        ? 0.14
        : def.id === 'cyberstrike'
          ? 0.28
          : 0.32,
    metalness:
      def.id === 'dragons_wrath' || def.id === 'soul_reaper'
        ? 0.72
        : def.id === 'cyberstrike'
          ? 0.35
          : 0.14,
  });

  const shaftMat = new THREE.MeshStandardMaterial({
    color:
      def.id === 'cyberstrike'
        ? 0x1e242e
        : def.id === 'frostbite'
          ? 0xcbe5f5
          : def.id === 'diamond_phantom'
            ? 0xdfe9f5
            : def.id === 'voidwalker'
              ? 0x2a233d
              : def.id === 'dragons_wrath'
                ? 0x252021
                : def.id === 'soul_reaper'
                  ? 0x202725
                  : 0xe6cda6, // Classic pro Canadian hard-rock maple
    roughness: def.id === 'diamond_phantom' ? 0.1 : def.id === 'frostbite' ? 0.2 : 0.26,
    metalness:
      def.id === 'diamond_phantom'
        ? 0.35
        : def.id === 'dragons_wrath' || def.id === 'soul_reaper'
          ? 0.52
          : 0.08,
  });

  const accentMetalMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color(def.accentColor),
    roughness: 0.22,
    metalness: 0.85,
    emissive:
      def.id === 'dragons_wrath' ||
      def.id === 'phoenix' ||
      def.id === 'voidwalker' ||
      def.id === 'soul_reaper' ||
      def.id === 'cyberstrike'
        ? new THREE.Color(def.accentColor)
        : new THREE.Color(0x000000),
    emissiveIntensity: 0.55,
  });

  const gripMat = new THREE.MeshStandardMaterial({
    color:
      def.id === 'golden_monarch'
        ? 0x1c1714
        : def.id === 'frostbite'
          ? 0x22384a
          : def.id === 'phoenix'
            ? 0x33120f
            : 0x151618,
    roughness: 0.82,
    metalness: 0.08,
  });

  const bumperMat = new THREE.MeshStandardMaterial({
    color: 0x111113,
    roughness: 0.9,
    metalness: 0.0,
  });

  // =========================================================================
  // 1. CORE TAPERED BILLIARD CUE ANATOMY (Tip -> Ferrule -> Shaft -> Joint -> Forearm -> Wrap -> Butt)
  // =========================================================================
  // Leather tip dome (0..0.008)
  addSegment(0, 0.008, 0.0056, 0.0063, tipMat, 16);
  // Ferrule (0.008..0.032)
  addSegment(0.008, 0.032, 0.0063, 0.0065, ferruleMat, 16);
  // Pro-taper shaft (0.032..0.72)
  addSegment(0.032, 0.72, 0.0065, 0.0108, shaftMat, 20);
  // Joint collar (0.72..0.76)
  addSegment(0.72, 0.76, 0.0112, 0.0115, accentMetalMat, 20);
  // Forearm (0.76..0.98)
  addSegment(0.76, 0.98, 0.0114, 0.0132, buttMat, 20);
  // Tactile handle wrap (0.98..1.28)
  addSegment(0.98, 1.28, 0.0134, 0.0148, gripMat, 20);
  // Carved butt sleeve (1.28..1.425)
  addSegment(1.28, 1.425, 0.0148, 0.0158, buttMat, 20);
  // Weighted butt cap + bumper (1.425..1.46)
  addSegment(1.425, 1.448, 0.0159, 0.016, accentMetalMat, 20);
  addSegment(1.448, totalLength, 0.0145, 0.013, bumperMat, 16);

  // =========================================================================
  // 2. SIGNATURE 3D SCULPTED DETAILS PER CUE (Distinct Silhouettes & Craft)
  // =========================================================================
  if (def.id === 'dragons_wrath') {
    // Sculpted dragon-scale overlapping collars + magma core slits along forearm & butt
    for (let i = 0; i < 6; i++) {
      const x = -0.78 - i * 0.032;
      const scaleRing = new THREE.Mesh(
        new THREE.TorusGeometry(0.0124 + i * 0.0003, 0.0018, 6, 8),
        accentMetalMat
      );
      scaleRing.rotation.y = Math.PI / 2;
      scaleRing.rotation.x = i * 0.45;
      scaleRing.position.x = x;
      root.add(scaleRing);
    }
    // Forged dragon-spine ridges along butt sleeve
    for (let k = 0; k < 4; k++) {
      const angle = (k / 4) * Math.PI * 2;
      const ridge = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.004, 0.004), accentMetalMat);
      ridge.position.set(-1.35, Math.sin(angle) * 0.0165, Math.cos(angle) * 0.0165);
      root.add(ridge);
    }
  } else if (def.id === 'frostbite') {
    // Faceted crystalline ice prism collars at joint and butt
    for (const cx of [-0.74, -0.97, -1.29]) {
      const crystal = new THREE.Mesh(
        new THREE.CylinderGeometry(0.0148, 0.0148, 0.022, 6),
        new THREE.MeshPhysicalMaterial({
          color: 0xb9e6ff,
          roughness: 0.08,
          metalness: 0.1,
          clearcoat: 1.0,
          emissive: 0x38bdf8,
          emissiveIntensity: 0.25,
        })
      );
      crystal.rotation.z = -Math.PI / 2;
      crystal.position.x = cx;
      root.add(crystal);
    }
    // Delicate frosted chevrons along forearm
    for (let i = 0; i < 4; i++) {
      const shard = new THREE.Mesh(new THREE.ConeGeometry(0.0038, 0.036, 4), accentMetalMat);
      const a = (i / 4) * Math.PI * 2;
      shard.rotation.z = Math.PI / 2;
      shard.position.set(-0.86, Math.sin(a) * 0.0135, Math.cos(a) * 0.0135);
      root.add(shard);
    }
  } else if (def.id === 'voidwalker') {
    // Floating detached obsidian-violet concentric halo rings around the joint!
    for (let i = 0; i < 3; i++) {
      const halo = new THREE.Mesh(
        new THREE.TorusGeometry(0.017 + i * 0.0022, 0.0014, 10, 24),
        accentMetalMat
      );
      halo.rotation.y = Math.PI / 2;
      halo.rotation.x = i * 0.35;
      halo.position.x = -0.73 - i * 0.024;
      halo.userData.orbitSpin = (i + 1) * 0.8;
      root.add(halo);
    }
    // Engraved nebula inlays on butt sleeve
    for (let k = 0; k < 6; k++) {
      const a = (k / 6) * Math.PI * 2;
      const gem = new THREE.Mesh(new THREE.OctahedronGeometry(0.0032, 0), accentMetalMat);
      gem.position.set(-1.35, Math.sin(a) * 0.016, Math.cos(a) * 0.016);
      root.add(gem);
    }
  } else if (def.id === 'golden_monarch') {
    // Royal gold crown rings, diamond-inlay forearm points, and fluted gold collar
    for (const cx of [-0.715, -0.765, -0.975, -1.285, -1.415]) {
      const ring = new THREE.Mesh(
        new THREE.TorusGeometry(0.0115 + Math.abs(cx + 0.7) * 0.006, 0.0013, 10, 24),
        accentMetalMat
      );
      ring.rotation.y = Math.PI / 2;
      ring.position.x = cx;
      root.add(ring);
    }
    // 4 classic handcrafted billiard inlay spears on forearm
    for (let k = 0; k < 4; k++) {
      const a = (k / 4) * Math.PI * 2;
      const spear = new THREE.Mesh(new THREE.ConeGeometry(0.0028, 0.14, 4), accentMetalMat);
      spear.rotation.z = -Math.PI / 2;
      spear.position.set(-0.88, Math.sin(a) * 0.0124, Math.cos(a) * 0.0124);
      root.add(spear);
    }
  } else if (def.id === 'cyberstrike') {
    // Vented hexagonal mechanical collar + twin illuminated telemetry strips + machined grip ribs
    const hexCollar = new THREE.Mesh(
      new THREE.CylinderGeometry(0.0135, 0.0135, 0.055, 6),
      new THREE.MeshStandardMaterial({ color: 0x384252, roughness: 0.25, metalness: 0.9 })
    );
    hexCollar.rotation.z = -Math.PI / 2;
    hexCollar.position.x = -0.74;
    root.add(hexCollar);

    for (let k = 0; k < 4; k++) {
      const a = (k / 4) * Math.PI * 2;
      const strip = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.0022, 0.0022), accentMetalMat);
      strip.position.set(-0.87, Math.sin(a) * 0.013, Math.cos(a) * 0.013);
      root.add(strip);
    }
    // Knurled tactile grip rings
    for (let r = 0; r < 8; r++) {
      const rib = new THREE.Mesh(
        new THREE.TorusGeometry(0.0144, 0.0009, 6, 20),
        new THREE.MeshStandardMaterial({ color: 0x2c3545, roughness: 0.35, metalness: 0.8 })
      );
      rib.rotation.y = Math.PI / 2;
      rib.position.x = -1.01 - r * 0.034;
      root.add(rib);
    }
  } else if (def.id === 'phoenix') {
    // Swept copper/gold wing-crest fins around the forearm joint + ember rings
    for (let k = 0; k < 3; k++) {
      const a = (k / 3) * Math.PI * 2;
      const wing = new THREE.Mesh(new THREE.BoxGeometry(0.075, 0.003, 0.008), accentMetalMat);
      wing.position.set(-0.78, Math.sin(a) * 0.014, Math.cos(a) * 0.014);
      wing.rotation.x = a;
      root.add(wing);
    }
    for (const cx of [-0.98, -1.28, -1.36]) {
      const emberRing = new THREE.Mesh(
        new THREE.TorusGeometry(0.0152, 0.0016, 8, 20),
        accentMetalMat
      );
      emberRing.rotation.y = Math.PI / 2;
      emberRing.position.x = cx;
      root.add(emberRing);
    }
  } else if (def.id === 'soul_reaper') {
    // Sculpted dark metallic scythe-blade collar fins + spectral emerald inlays
    for (let k = 0; k < 2; k++) {
      const sign = k === 0 ? 1 : -1;
      const fin = new THREE.Mesh(
        new THREE.BoxGeometry(0.09, 0.012, 0.0025),
        new THREE.MeshStandardMaterial({ color: 0x27302e, roughness: 0.25, metalness: 0.92 })
      );
      fin.position.set(-0.77, sign * 0.014, 0);
      fin.rotation.z = sign * 0.14;
      root.add(fin);
    }
    for (const cx of [-0.73, -0.84, -1.32, -1.4]) {
      const ring = new THREE.Mesh(
        new THREE.TorusGeometry(0.0135 + (cx < -1 ? 0.0024 : 0), 0.0014, 8, 20),
        accentMetalMat
      );
      ring.rotation.y = Math.PI / 2;
      ring.position.x = cx;
      root.add(ring);
    }
  } else if (def.id === 'diamond_phantom') {
    // Faceted refractive crystal prism sections along shaft & butt + platinum diamond studs
    const prismMat = new THREE.MeshPhysicalMaterial({
      color: 0xeef5fc,
      roughness: 0.05,
      metalness: 0.12,
      clearcoat: 1.0,
      clearcoatRoughness: 0.04,
      reflectivity: 1.0,
    });
    const prismSection = new THREE.Mesh(
      new THREE.CylinderGeometry(0.0118, 0.0134, 0.2, 8),
      prismMat
    );
    prismSection.rotation.z = -Math.PI / 2;
    prismSection.position.x = -0.87;
    root.add(prismSection);

    const buttPrism = new THREE.Mesh(
      new THREE.CylinderGeometry(0.0154, 0.0164, 0.13, 8),
      prismMat
    );
    buttPrism.rotation.z = -Math.PI / 2;
    buttPrism.position.x = -1.35;
    root.add(buttPrism);

    for (let k = 0; k < 8; k++) {
      const a = (k / 8) * Math.PI * 2;
      const diamond = new THREE.Mesh(new THREE.OctahedronGeometry(0.0032, 0), accentMetalMat);
      diamond.position.set(-0.74, Math.sin(a) * 0.0138, Math.cos(a) * 0.0138);
      root.add(diamond);
    }
  }

  return root;
}
