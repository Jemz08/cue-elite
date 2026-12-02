import assert from 'node:assert/strict';
import test from 'node:test';
import * as THREE from 'three';
import { getDefaultTableCustomization } from '../src/catalog/TablesCatalog';
import { TableGeometry } from '../src/physics/TableGeometry';
import { buildPoolTable3D, TABLE_FRAME_SPEC } from '../src/render/TableBuilder';

// Minimal headless canvas stub so procedural textures construct cleanly in Node unit tests
function installCanvasStub(): void {
  if (typeof globalThis.document !== 'undefined') return;
  const noop = () => {};
  const grad = { addColorStop: noop };
  const fakeCtx = {
    fillStyle: '',
    strokeStyle: '',
    lineWidth: 1,
    font: '',
    textAlign: 'center',
    textBaseline: 'middle',
    fillRect: noop,
    beginPath: noop,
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

test('all 4 corner pockets and 2 side pockets face outward and connect flush with wood rails (0mm gaps)', () => {
  installCanvasStub();
  const tableGeo = new TableGeometry();
  const root = buildPoolTable3D(getDefaultTableCustomization('royal_oak'), tableGeo);
  root.updateMatrixWorld(true);

  const S = TABLE_FRAME_SPEC;
  const tol = 0.005; // 5mm tolerance covering the 2.2mm bevel

  // Verify all 4 corner castings are symmetric and mate flush with both outer rails & inner rail joins
  for (const sx of [-1, 1] as const) {
    for (const sz of [-1, 1] as const) {
      const name = `CornerPocket_${sx > 0 ? 'R' : 'L'}_${sz > 0 ? 'B' : 'T'}`;
      const pocket = root.getObjectByName(name);
      assert.ok(pocket, `Missing ${name}`);
      const casting = pocket.getObjectByName('CornerCasting') as THREE.Mesh;
      assert.ok(casting, `Missing CornerCasting inside ${name}`);

      const box = new THREE.Box3().setFromObject(casting);
      if (sx > 0) {
        assert.ok(Math.abs(box.min.x - S.cornerMeetLongX) < tol, `${name} must connect to long rail at x=${S.cornerMeetLongX}, got ${box.min.x}`);
        assert.ok(Math.abs(box.max.x - S.outerHL) < tol, `${name} outer X must align flush with table edge ${S.outerHL}, got ${box.max.x}`);
      } else {
        assert.ok(Math.abs(box.max.x - -S.cornerMeetLongX) < tol, `${name} must connect to long rail at x=${-S.cornerMeetLongX}, got ${box.max.x}`);
        assert.ok(Math.abs(box.min.x - -S.outerHL) < tol, `${name} outer X must align flush with table edge ${-S.outerHL}, got ${box.min.x}`);
      }
      if (sz > 0) {
        assert.ok(Math.abs(box.min.z - S.cornerMeetShortZ) < tol, `${name} must connect to short rail at z=${S.cornerMeetShortZ}, got ${box.min.z}`);
        assert.ok(Math.abs(box.max.z - S.outerHW) < tol, `${name} outer Z must align flush with table edge ${S.outerHW}, got ${box.max.z}`);
      } else {
        assert.ok(Math.abs(box.max.z - -S.cornerMeetShortZ) < tol, `${name} must connect to short rail at z=${-S.cornerMeetShortZ}, got ${box.max.z}`);
        assert.ok(Math.abs(box.min.z - -S.outerHW) < tol, `${name} outer Z must align flush with table edge ${-S.outerHW}, got ${box.min.z}`);
      }
    }
  }

  // Verify both side pocket saddles face outward and span [-0.115, +0.115] flush with long rails
  for (const sz of [-1, 1] as const) {
    const name = `SidePocket_${sz > 0 ? 'B' : 'T'}`;
    const pocket = root.getObjectByName(name);
    assert.ok(pocket, `Missing ${name}`);
    const saddle = pocket.getObjectByName('SideSaddle') as THREE.Mesh;
    assert.ok(saddle, `Missing SideSaddle inside ${name}`);

    const box = new THREE.Box3().setFromObject(saddle);
    assert.ok(Math.abs(box.min.x - -S.sideMeetLongX) < tol, `${name} left seam mismatch: ${box.min.x}`);
    assert.ok(Math.abs(box.max.x - S.sideMeetLongX) < tol, `${name} right seam mismatch: ${box.max.x}`);
    if (sz > 0) {
      assert.ok(box.max.z >= S.outerHW - tol, `${name} must face outward (+Z), max.z=${box.max.z}`);
      assert.ok(box.min.z >= S.hw, `${name} must not protrude onto felt, min.z=${box.min.z}`);
    } else {
      assert.ok(box.min.z <= -S.outerHW + tol, `${name} must face outward (-Z), min.z=${box.min.z}`);
      assert.ok(box.max.z <= -S.hw, `${name} must not protrude onto felt, max.z=${box.max.z}`);
    }
  }
});

test('all 6 carved felt pocket holes have zero vertices blocking inside the hole cylinder', () => {
  installCanvasStub();
  const tableGeo = new TableGeometry();
  const root = buildPoolTable3D(getDefaultTableCustomization('royal_oak'), tableGeo);
  root.updateMatrixWorld(true);

  const felt = root.getObjectByName('FeltBed') as THREE.Mesh;
  assert.ok(felt, 'FeltBed mesh missing');
  const pos = felt.geometry.attributes.position;
  const v = new THREE.Vector3();

  for (let i = 0; i < pos.count; i++) {
    v.fromBufferAttribute(pos, i).applyMatrix4(felt.matrixWorld);
    for (const p of tableGeo.pockets) {
      const dist = Math.hypot(v.x - p.dropX, v.z - p.dropZ);
      assert.ok(
        dist >= p.holeRadius - 0.002,
        `Felt vertex found INSIDE ${p.name} hole at dist=${dist} < holeRadius=${p.holeRadius}`
      );
    }
  }
});
