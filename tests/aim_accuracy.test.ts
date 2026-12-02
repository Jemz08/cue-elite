import assert from 'node:assert/strict';
import test from 'node:test';
import { BALL_RADIUS, HEAD_STRING_X } from '../src/core/constants';
import type { BallState } from '../src/core/types';
import { predictAim } from '../src/physics/AimPredictor';
import { BilliardsPhysics } from '../src/physics/BilliardsPhysics';
import { MatchStateMachine } from '../src/rules/MatchStateMachine';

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

function angleDiffDeg(a: number, b: number): number {
  const d = Math.atan2(Math.sin(a - b), Math.cos(a - b));
  return Math.abs((d * 180) / Math.PI);
}

/**
 * Simulates a shot until the target ball acquires velocity (collision moment)
 * and measures its real post-impact travel angle vs the AimPredictor guideline!
 */
function runShotAndMeasure(
  cuePos: { x: number; z: number },
  objPos: { x: number; z: number },
  aimAngle: number,
  power = 0.62
): {
  predictedTargetAngle: number;
  actualTargetAngle: number;
  targetPocketed: boolean;
} {
  const physics = new BilliardsPhysics();
  physics.setBalls([makeBall(0, cuePos.x, cuePos.z), makeBall(1, objPos.x, objPos.z)]);

  const pred = predictAim(physics.getBalls(), physics.table, aimAngle, { side: 0, top: 0 }, 1.2, null);
  assert.ok(pred, 'Expected non-null AimPrediction');
  assert.equal(pred.hitKind, 'ball', 'Expected AimPredictor to detect object ball');
  assert.ok(
    pred.targetStart && pred.targetEnd,
    'Expected AimPredictor to output target line segment'
  );

  const predictedTargetAngle = Math.atan2(
    pred.targetEnd.z - pred.targetStart.z,
    pred.targetEnd.x - pred.targetStart.x
  );

  physics.strikeCueBall({ angle: aimAngle, power, spin: { side: 0, top: 0 } }, 1.0, 1.0);

  let actualTargetAngle: number | null = null;
  for (let step = 0; step < 1800; step++) {
    physics.update(1 / 240);
    const obj = physics.getBall(1)!;
    const spd = Math.hypot(obj.vx, obj.vz);
    if (actualTargetAngle === null && spd > 0.15) {
      actualTargetAngle = Math.atan2(obj.vz, obj.vx);
    }
    if (!physics.hasMovingBalls()) break;
  }

  assert.ok(actualTargetAngle !== null, 'Target ball was never struck by cue ball');
  const finalObj = physics.getBall(1)!;
  return {
    predictedTargetAngle,
    actualTargetAngle,
    targetPocketed: finalObj.pocketed || finalObj.dropping,
  };
}

test('AimPredictor guideline matches BilliardsPhysics within < 0.35° on straight & cut shots (15°, 30°, 45°) and pockets cleanly', () => {
  const physics = new BilliardsPhysics();
  const topRightPocket = physics.table.pockets.find((p) => p.x > 0 && p.z < 0)!;

  // Test 1: Dead-straight shot into Top-Right corner pocket
  const objStraight = { x: 0.55, z: -0.22 };
  const dirToPocket = Math.atan2(topRightPocket.z - objStraight.z, topRightPocket.x - objStraight.x);
  const cueStraight = {
    x: objStraight.x - Math.cos(dirToPocket) * 0.55,
    z: objStraight.z - Math.sin(dirToPocket) * 0.55,
  };
  const straightRes = runShotAndMeasure(cueStraight, objStraight, dirToPocket, 0.6);
  const straightErr = angleDiffDeg(straightRes.predictedTargetAngle, straightRes.actualTargetAngle);
  assert.ok(straightErr < 0.25, `Straight shot deviated by ${straightErr.toFixed(3)}°`);
  assert.equal(straightRes.targetPocketed, true, 'Dead-straight pocketed aim should sink the ball');

  // Test 2: 15°, 30°, and 45° cut shots aimed at the ghost ball aligned with the pocket!
  for (const cutDeg of [15, 30, 45]) {
    const objPos = { x: 0.62, z: -0.24 };
    const pocketAngle = Math.atan2(topRightPocket.z - objPos.z, topRightPocket.x - objPos.x);
    const ghostPos = {
      x: objPos.x - Math.cos(pocketAngle) * (2 * BALL_RADIUS),
      z: objPos.z - Math.sin(pocketAngle) * (2 * BALL_RADIUS),
    };
    const approachAngle = pocketAngle + (cutDeg * Math.PI) / 180;
    const cuePos = {
      x: ghostPos.x - Math.cos(approachAngle) * 0.48,
      z: ghostPos.z - Math.sin(approachAngle) * 0.48,
    };

    const res = runShotAndMeasure(cuePos, objPos, approachAngle, 0.64);
    const errDeg = angleDiffDeg(res.predictedTargetAngle, res.actualTargetAngle);
    assert.ok(
      errDeg < 0.35,
      `${cutDeg}° cut shot guideline deviated by ${errDeg.toFixed(3)}° (expected < 0.35°)`
    );
    assert.equal(
      res.targetPocketed,
      true,
      `${cutDeg}° cut shot aimed cleanly along guideline into pocket should pot!`
    );
  }
});

test('Opening break allows dragging white cue ball behind head string before shooting without extra confirm', () => {
  const physics = new BilliardsPhysics();
  const match = new MatchStateMachine(physics);

  match.startMatch({ mode: 'ai', difficulty: 'intermediate', playerName: 'Tester' });
  const initial = match.getState();

  assert.equal(initial.phase, 'AIMING');
  assert.equal(initial.isBreakShot, true);
  assert.equal(initial.ballInHand, true);
  assert.equal(initial.kitchenOnly, true);
  assert.equal(match.canMoveCueBall(), true);

  // Move white ball laterally behind the head string (valid break position)
  const validMove = match.moveCueBallInPlace({ x: HEAD_STRING_X - 0.14, z: 0.24 });
  assert.equal(validMove.valid, true);
  const movedCue = physics.getBall(0)!;
  assert.ok(Math.abs(movedCue.z - 0.24) < 1e-4, 'Cue ball should move to dragged break position');
  assert.ok(movedCue.x <= HEAD_STRING_X + 1e-4, 'Cue ball must remain behind head string');

  // Attempting to drag past the head string clamps cleanly at HEAD_STRING_X
  const clampedMove = match.moveCueBallInPlace({ x: 0.5, z: -0.18 });
  assert.equal(clampedMove.valid, true);
  assert.ok(
    clampedMove.clamped.x <= HEAD_STRING_X + 1e-4,
    `Opening break placement must clamp behind HEAD_STRING_X (${HEAD_STRING_X}), got ${clampedMove.clamped.x}`
  );

  // Shooting directly from the newly moved position works immediately with zero extra modal confirm!
  const fired = match.executeShot({ angle: 0.08, power: 0.85, spin: { side: 0, top: 0 } });
  assert.equal(fired, true);
  assert.equal(match.getState().phase, 'SIMULATING');
  assert.equal(match.canMoveCueBall(), false);
});
