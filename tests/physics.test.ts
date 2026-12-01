import assert from 'node:assert/strict';
import test from 'node:test';
import { BALL_RADIUS, HEAD_STRING_X, TABLE_HALF_LENGTH, TABLE_HALF_WIDTH } from '../src/core/constants';
import type { BallId, BallState } from '../src/core/types';
import { BilliardsPhysics } from '../src/physics/BilliardsPhysics';
import { buildEightBallRack } from '../src/rules/RackBuilder';

function makeSingleBall(id: BallId, x: number, z: number): BallState {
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

test('head-on ball-to-ball collision transfers momentum cleanly', () => {
  const physics = new BilliardsPhysics();
  physics.setBalls([makeSingleBall(0, -0.4, 0), makeSingleBall(1, 0.0, 0)]);

  assert.equal(physics.strikeCueBall({ angle: 0, power: 0.32, spin: { side: 0, top: 0 } }), true);
  physics.simulateUntilSettled(12);

  const cue = physics.getBall(0)!;
  const obj = physics.getBall(1)!;
  assert.equal(physics.getShotTelemetry().firstContactBallId, 1);
  assert.ok(obj.x > 0.45, `object ball should travel forward cleanly, got x=${obj.x}`);
  assert.ok(cue.x < obj.x - 0.3, `cue ball should stay behind object ball, cue=${cue.x}, obj=${obj.x}`);
  assert.equal(physics.hasMovingBalls(), false);
});

test('backspin (draw) pulls cue ball backward after dead-center impact, topspin (follow) pushes it forward', () => {
  // Draw shot
  const drawPhys = new BilliardsPhysics();
  drawPhys.setBalls([makeSingleBall(0, -0.35, 0), makeSingleBall(1, 0.0, 0)]);
  drawPhys.strikeCueBall({ angle: 0, power: 0.65, spin: { side: 0, top: -1.0 } });
  drawPhys.simulateUntilSettled(12);
  const drawCueX = drawPhys.getBall(0)!.x;

  // Follow shot
  const followPhys = new BilliardsPhysics();
  followPhys.setBalls([makeSingleBall(0, -0.35, 0), makeSingleBall(1, 0.0, 0)]);
  followPhys.strikeCueBall({ angle: 0, power: 0.65, spin: { side: 0, top: 1.0 } });
  followPhys.simulateUntilSettled(12);
  const followCueX = followPhys.getBall(0)!.x;

  assert.ok(drawCueX < -0.1, `draw shot should pull cue ball backward past impact, got x=${drawCueX}`);
  assert.ok(followCueX > 0.2, `follow shot should roll cue ball forward past impact, got x=${followCueX}`);
});

test('right english deflects cue ball toward +Z (right) after perpendicular hit on +X rail', () => {
  const phys = new BilliardsPhysics();
  phys.setBalls([makeSingleBall(0, 0.6, 0)]);
  phys.strikeCueBall({ angle: 0, power: 0.6, spin: { side: 1.0, top: 0 } });
  phys.simulateUntilSettled(12);

  const cue = phys.getBall(0)!;
  assert.ok(phys.getShotTelemetry().cushionedBalls.has(0), 'cue ball should hit rail');
  assert.ok(cue.z > 0.04, `right english should rebound cue ball toward +Z (right), got z=${cue.z}`);
});

test('max-power break shot never tunnels through rails, never leaves overlaps, and settles cleanly', () => {
  const physics = new BilliardsPhysics();
  physics.setBalls(buildEightBallRack(42));

  assert.equal(physics.strikeCueBall({ angle: 0.002, power: 1.0, spin: { side: 0, top: -0.1 } }), true);
  const elapsed = physics.simulateUntilSettled(20);
  assert.ok(elapsed < 19.5, `break shot should settle within 20s, took ${elapsed}s`);
  assert.equal(physics.hasMovingBalls(), false);

  const active = physics.getBalls().filter((b) => !b.pocketed && !b.dropping);
  for (const b of active) {
    assert.ok(
      Math.abs(b.x) <= TABLE_HALF_LENGTH + 0.01 && Math.abs(b.z) <= TABLE_HALF_WIDTH + 0.01,
      `ball ${b.id} escaped table bounds at (${b.x}, ${b.z})`
    );
  }

  const minDist = BALL_RADIUS * 2 - 0.0015;
  for (let i = 0; i < active.length; i++) {
    for (let j = i + 1; j < active.length; j++) {
      const d = Math.hypot(active[i].x - active[j].x, active[i].z - active[j].z);
      assert.ok(d >= minDist, `balls ${active[i].id} and ${active[j].id} overlap at dist=${d}`);
    }
  }
});

test('corner pocket cleanly captures and pockets an aimed ball', () => {
  const phys = new BilliardsPhysics();
  const topRight = phys.table.pockets[2]; // (+hl, -hw)
  const objX = topRight.aimX - 0.25;
  const objZ = topRight.aimZ + 0.25;
  const angle = Math.atan2(topRight.aimZ - objZ, topRight.aimX - objX);

  phys.setBalls([
    makeSingleBall(0, objX - Math.cos(angle) * 0.35, objZ - Math.sin(angle) * 0.35),
    makeSingleBall(2, objX, objZ),
  ]);

  phys.strikeCueBall({ angle, power: 0.45, spin: { side: 0, top: 0 } });
  phys.simulateUntilSettled(10);

  assert.equal(phys.getBall(2)!.pocketed, true, '2-ball should drop into corner pocket');
  assert.ok(phys.getShotTelemetry().pocketedBalls.includes(2));
});

test('middle (side) pocket does NOT suck a ball rolling cleanly past 2mm from the top rail', () => {
  const phys = new BilliardsPhysics();
  // Roll ball parallel to the top rail just 2mm off the cushion face straight past x = 0
  const railZ = -TABLE_HALF_WIDTH + BALL_RADIUS + 0.002;
  phys.setBalls([makeSingleBall(0, -0.35, railZ)]);

  phys.strikeCueBall({ angle: 0, power: 0.24, spin: { side: 0, top: 0 } });
  phys.simulateUntilSettled(10);

  const cue = phys.getBall(0)!;
  assert.equal(cue.pocketed, false, `ball skimming past middle pocket must NOT be sucked in (pocketIndex=${cue.pocketIndex})`);
  assert.ok(cue.x > 0.2, `ball should pass cleanly past middle pocket (x=0), got x=${cue.x}`);
});

test('middle (side) pocket cleanly captures a ball shot straight inside the hole', () => {
  const phys = new BilliardsPhysics();
  const topSide = phys.table.pockets[1];
  phys.setBalls([makeSingleBall(0, 0, -0.15), makeSingleBall(5, 0, -0.42)]);

  const angle = Math.atan2(topSide.aimZ - -0.15, topSide.aimX - 0);
  phys.strikeCueBall({ angle, power: 0.42, spin: { side: 0, top: 0 } });
  phys.simulateUntilSettled(10);

  assert.equal(phys.getBall(5)!.pocketed, true, '5-ball aimed straight into middle pocket should drop inside');
});

test('frame-rate independence probe: 30 FPS vs 144 FPS produce identical final ball positions', () => {
  const runAtFps = (fps: number) => {
    const p = new BilliardsPhysics();
    p.setBalls([
      makeSingleBall(0, HEAD_STRING_X, 0.05),
      makeSingleBall(3, 0.25, -0.02),
      makeSingleBall(11, 0.55, 0.14),
    ]);
    p.strikeCueBall({ angle: -0.08, power: 0.72, spin: { side: 0.4, top: 0.3 } });
    const frameDt = 1 / fps;
    const totalFrames = Math.ceil(6.0 * fps);
    for (let i = 0; i < totalFrames; i++) {
      p.update(frameDt);
    }
    return p.getBalls().map((b) => ({ id: b.id, x: b.x, z: b.z, pocketed: b.pocketed }));
  };

  const at30 = runAtFps(30);
  const at144 = runAtFps(144);

  for (let i = 0; i < at30.length; i++) {
    assert.equal(at30[i].pocketed, at144[i].pocketed);
    assert.ok(
      Math.abs(at30[i].x - at144[i].x) < 1e-4 && Math.abs(at30[i].z - at144[i].z) < 1e-4,
      `ball ${at30[i].id} drifted between 30fps and 144fps`
    );
  }
});
