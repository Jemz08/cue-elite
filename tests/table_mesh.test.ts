import assert from 'node:assert/strict';
import * as fs from 'node:fs';
import * as path from 'node:path';
import test from 'node:test';
import * as THREE from 'three';
import { getDefaultTableCustomization } from '../src/catalog/TablesCatalog';
import { TableGeometry } from '../src/physics/TableGeometry';
import { BallRenderer } from '../src/render/BallRenderer';
import { buildPoolTable3D, TABLE_FRAME_SPEC } from '../src/render/TableBuilder';
import { SaveManager } from '../src/save/SaveManager';

// Minimal headless canvas stub so procedural textures construct cleanly in Node unit tests
function installCanvasStub(): void {
  if (typeof globalThis.document !== 'undefined') return;
  const noop = () => {};
  const grad = { addColorStop: noop };
  const fakeCtx = new Proxy(
    {
      fillStyle: '',
      strokeStyle: '',
      lineWidth: 1,
      globalAlpha: 1,
      font: '',
      textAlign: 'center',
      textBaseline: 'middle',
      createRadialGradient: () => grad,
      createLinearGradient: () => grad,
    } as Record<string, unknown>,
    {
      get(target, prop: string) {
        if (prop in target) return target[prop];
        return noop;
      },
      set(target, prop: string, val: unknown) {
        target[prop] = val;
        return true;
      },
    }
  );
  (globalThis as unknown as { document: unknown }).document = {
    createElement: () => ({ width: 512, height: 512, getContext: () => fakeCtx }),
  };
}

test('all 4 corner pockets and 2 side pockets face outward and connect flush with wood rails (0mm gaps)', () => {
  installCanvasStub();
  const tableGeo = new TableGeometry();
  const root = buildPoolTable3D(getDefaultTableCustomization('royal_oak'), tableGeo, 'ultra');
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
  const root = buildPoolTable3D(getDefaultTableCustomization('royal_oak'), tableGeo, 'ultra');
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

test('Ultra 3D PBR attaches normal & roughness maps to felt, rails, pockets, leather, and phenolic balls', () => {
  installCanvasStub();
  const tableGeo = new TableGeometry();
  const root = buildPoolTable3D(getDefaultTableCustomization('royal_oak'), tableGeo, 'ultra');

  const feltMat = (root.getObjectByName('FeltBed') as THREE.Mesh).material as THREE.MeshStandardMaterial;
  const railMat = (root.getObjectByName('LongRail_R_B') as THREE.Mesh).material as THREE.MeshPhysicalMaterial;
  const corner = root.getObjectByName('CornerPocket_R_B')!;
  const castMat = (corner.getObjectByName('CornerCasting') as THREE.Mesh).material as THREE.MeshPhysicalMaterial;
  const leatherMat = (corner.getObjectByName('CornerLeatherLiner') as THREE.Mesh).material as THREE.MeshPhysicalMaterial;

  assert.ok(feltMat.normalMap && feltMat.roughnessMap, 'Felt missing 3D PBR normal/roughness maps');
  assert.ok(railMat.normalMap && railMat.roughnessMap && railMat.clearcoat > 0.5, 'Wood rail missing PBR clearcoat/normal maps');
  assert.ok(castMat.normalMap && castMat.roughnessMap, 'Pocket brass casting missing brushed metal PBR maps');
  assert.ok(leatherMat.normalMap && leatherMat.roughnessMap, 'Pocket leather collar missing pebbled leather PBR maps');

  const balls = new BallRenderer('ultra');
  const cueBall = balls.group.getObjectByName('Ball_0') as THREE.Mesh;
  assert.ok(cueBall, 'Cue ball missing');
  const ballMat = cueBall.material as THREE.MeshPhysicalMaterial;
  assert.equal(ballMat.clearcoat, 1.0);
  assert.ok(ballMat.ior >= 1.5, 'Ball material should use phenolic IOR');
  balls.dispose();
});

test('all 6 custom mastered audio assets exist and SaveManager persists ultra quality preset', () => {
  const expectedFiles = [
    'ball_hit.wav',
    'lobby_music.mp3',
    'win.mp3',
    'rack_load.mp3',
    'daily_login.mp3',
    'item_buy.mp3',
  ];
  for (const name of expectedFiles) {
    const fp = path.resolve(process.cwd(), 'public/audio', name);
    assert.ok(fs.existsSync(fp), `Missing audio asset: ${fp}`);
    const stat = fs.statSync(fp);
    assert.ok(stat.size > 4096, `Audio asset too small/corrupt: ${name} (${stat.size} bytes)`);
  }

  const mem = new Map<string, string>();
  const mgr = new SaveManager({
    getItem: (k) => mem.get(k) ?? null,
    setItem: (k, v) => mem.set(k, v),
    removeItem: (k) => mem.delete(k),
  });
  const loaded = mgr.load().data;
  loaded.graphics.quality = 'ultra';
  mgr.save(loaded);
  const reloaded = mgr.load().data;
  assert.equal(reloaded.graphics.quality, 'ultra');
});

test('resolveAudioUrl preserves /www/ prefix for Android WebViewAssetLoader and never emits root /audio/', async () => {
  const { resolveAudioUrl, SAMPLE_PATHS } = await import('../src/audio/AudioEngine');
  const androidEntry = 'https://appassets.androidplatform.net/www/index.html';
  const localhostEntry = 'http://127.0.0.1:3000/';

  for (const rel of Object.values(SAMPLE_PATHS)) {
    const androidUrl = resolveAudioUrl(rel, androidEntry);
    assert.equal(
      androidUrl,
      `https://appassets.androidplatform.net/www/${rel}`,
      `Android WebView audio URL must include /www/: ${androidUrl}`
    );

    const localUrl = resolveAudioUrl(rel, localhostEntry);
    assert.equal(localUrl, `http://127.0.0.1:3000/${rel}`);

    const relativeFallback = resolveAudioUrl(rel, '');
    assert.equal(relativeFallback, `./${rel}`, 'Fallback audio URL must be ./ relative, never /');
  }
});

test('LoadingScreen uses cleaned loading-bg.webp splash art and real incremental audio/engine boot progress', async () => {
  const splashPath = path.join(process.cwd(), 'public', 'loading-bg.webp');
  assert.ok(fs.existsSync(splashPath), 'public/loading-bg.webp must exist');
  assert.ok(fs.statSync(splashPath).size > 20000, 'loading-bg.webp must be a real high-res image');

  const lsSrc = fs.readFileSync(path.join(process.cwd(), 'src', 'ui', 'LoadingScreen.tsx'), 'utf8');
  assert.match(lsSrc, /\.\/loading-bg\.webp/);
  assert.match(lsSrc, /role="progressbar"/);
  assert.match(lsSrc, /aria-valuenow=/);

  const appSrc = fs.readFileSync(path.join(process.cwd(), 'src', 'App.tsx'), 'utf8');
  assert.match(appSrc, /preloadAllSamplesWithProgress/);
  assert.match(appSrc, /preloadStartupAssets/);

  const { AudioEngine, SAMPLE_PATHS } = await import('../src/audio/AudioEngine');
  const engine = new AudioEngine({ master: 0.8, sfx: 0.8, music: 0.5, ambience: 0.4 });
  const events: Array<[number, number]> = [];
  await engine.preloadAllSamplesWithProgress((loaded, total) => {
    events.push([loaded, total]);
  }, 500);
  const totalSamples = Object.keys(SAMPLE_PATHS).length;
  assert.ok(events.length >= 1, 'preloadAllSamplesWithProgress must emit progress');
  assert.equal(events[events.length - 1][1], totalSamples);
  assert.equal(events[events.length - 1][0], totalSamples);
  engine.dispose();
});


