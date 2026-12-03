import assert from 'node:assert/strict';
import test from 'node:test';
import { PoolAI } from '../src/ai/PoolAI';
import { BALL_RADIUS, getBallGroup } from '../src/core/constants';
import type { BallId, BallState, ShotTelemetry } from '../src/core/types';
import { BilliardsPhysics } from '../src/physics/BilliardsPhysics';
import { evaluateEightBallShot } from '../src/rules/EightBallRules';
import { MatchStateMachine } from '../src/rules/MatchStateMachine';
import { buildEightBallRack } from '../src/rules/RackBuilder';

function makeBall(id: BallId, x: number, z: number, pocketed = false): BallState {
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
    pocketed,
    dropping: false,
    pocketIndex: pocketed ? 0 : -1,
    dropProgress: pocketed ? 1 : 0,
    sleeping: true,
  };
}

function emptyTelemetry(overrides?: Partial<ShotTelemetry>): ShotTelemetry {
  return {
    firstContactBallId: null,
    pocketedBalls: [],
    cushionedBalls: new Set<BallId>(),
    cueScratched: false,
    railContactsAfterFirstHit: 0,
    breakRailObjectBalls: new Set<BallId>(),
    ...overrides,
  };
}

test('official WPA rack has 16 balls, 8-ball in center slot, and mixed solid/stripe back corners', () => {
  for (let seed = 1; seed <= 10; seed++) {
    const rack = buildEightBallRack(seed);
    assert.equal(rack.length, 16);
    assert.equal(rack[0].id, 0);
    // Index 1..15 are the 15 object balls -> slot 4 is rack[5]
    assert.equal(rack[5].id, 8, '8-ball must occupy center of row 3');
    const cornerA = getBallGroup(rack[11].id);
    const cornerB = getBallGroup(rack[15].id);
    assert.notEqual(cornerA, cornerB, 'back two corners must be one solid and one stripe');
    assert.ok(cornerA !== null && cornerB !== null);
  }
});

test('8-ball rules assign group on first legal post-break pot and preserve open table after break', () => {
  const balls = buildEightBallRack(7);
  // Break pot of solid 2 keeps table open and keeps shooter's turn
  const breakOutcome = evaluateEightBallShot({
    activePlayer: 0,
    isBreakShot: true,
    groups: [null, null],
    ballsBeforeShot: balls,
    ballsAfterShot: balls,
    telemetry: emptyTelemetry({
      firstContactBallId: 1,
      pocketedBalls: [2],
      breakRailObjectBalls: new Set<BallId>([1, 3, 9, 11]),
    }),
  });
  assert.equal(breakOutcome.foul, false);
  assert.equal(breakOutcome.keepTurn, true);
  assert.deepEqual(breakOutcome.assignedGroups, [null, null]);

  // Next legal shot pockets stripe 11 -> assigns stripes to P0, solids to P1
  const assignOutcome = evaluateEightBallShot({
    activePlayer: 0,
    isBreakShot: false,
    groups: [null, null],
    ballsBeforeShot: balls,
    ballsAfterShot: balls,
    telemetry: emptyTelemetry({
      firstContactBallId: 11,
      pocketedBalls: [11],
      railContactsAfterFirstHit: 1,
    }),
  });
  assert.equal(assignOutcome.foul, false);
  assert.equal(assignOutcome.keepTurn, true);
  assert.deepEqual(assignOutcome.assignedGroups, ['stripe', 'solid']);
});

test('8-ball rules enforce early 8-ball loss, scratch on 8-ball loss, and clean 8-ball win', () => {
  const fullRack = buildEightBallRack(9);

  // Early 8-ball pocket while solids remain -> immediate loss
  const earlyEight = evaluateEightBallShot({
    activePlayer: 0,
    isBreakShot: false,
    groups: ['solid', 'stripe'],
    ballsBeforeShot: fullRack,
    ballsAfterShot: fullRack,
    telemetry: emptyTelemetry({
      firstContactBallId: 1,
      pocketedBalls: [8],
    }),
  });
  assert.equal(earlyEight.winner, 1);
  assert.equal(earlyEight.foulReason, 'EARLY_EIGHT_BALL');

  // Cleared solids: only cue, 8-ball, and one stripe remain
  const endgameBalls = [
    makeBall(0, -0.3, 0),
    makeBall(8, 0.4, 0),
    makeBall(12, -0.5, 0.3),
  ];

  // Scratch while pocketing 8-ball -> immediate loss
  const scratchEight = evaluateEightBallShot({
    activePlayer: 0,
    isBreakShot: false,
    groups: ['solid', 'stripe'],
    ballsBeforeShot: endgameBalls,
    ballsAfterShot: endgameBalls,
    telemetry: emptyTelemetry({
      firstContactBallId: 8,
      pocketedBalls: [8],
      cueScratched: true,
    }),
  });
  assert.equal(scratchEight.winner, 1);
  assert.equal(scratchEight.foulReason, 'SCRATCH_ON_EIGHT_BALL');

  // Clean 8-ball pocket -> victory!
  const cleanWin = evaluateEightBallShot({
    activePlayer: 0,
    isBreakShot: false,
    groups: ['solid', 'stripe'],
    ballsBeforeShot: endgameBalls,
    ballsAfterShot: [makeBall(0, 0, 0), makeBall(8, 0, 0, true), makeBall(12, -0.5, 0.3)],
    telemetry: emptyTelemetry({
      firstContactBallId: 8,
      pocketedBalls: [8],
    }),
  });
  assert.equal(cleanWin.foul, false);
  assert.equal(cleanWin.winner, 0);
});

test('match state machine prevents shooting while balls are moving', () => {
  const physics = new BilliardsPhysics();
  const sm = new MatchStateMachine(physics);
  sm.startMatch({ mode: 'quick', difficulty: 'intermediate', playerName: 'Tester', seed: 101 });

  assert.equal(sm.canHumanShoot(), true);
  assert.equal(
    sm.executeShot({ angle: 0, power: 0.7, spin: { side: 0, top: 0 } }),
    true
  );
  assert.equal(sm.getState().phase, 'SIMULATING');
  assert.equal(sm.canHumanShoot(), false);
  assert.equal(
    sm.executeShot({ angle: 0, power: 0.5, spin: { side: 0, top: 0 } }),
    false,
    'must reject shot while balls are moving'
  );
});

test('Expert AI calculates and pots a clean direct ball into a corner pocket', () => {
  const physics = new BilliardsPhysics();
  const ai = new PoolAI(12345);
  const topRight = physics.table.pockets[2];
  const targetX = topRight.aimX - 0.34;
  const targetZ = topRight.aimZ + 0.34;

  const setup = [
    makeBall(0, targetX - 0.38, targetZ + 0.22),
    makeBall(10, targetX, targetZ),
    makeBall(8, -0.6, 0.25),
  ];
  physics.setBalls(setup);

  const decision = ai.planShot({
    balls: physics.getBalls(),
    table: physics.table,
    difficulty: 'expert',
    aiGroup: 'stripe',
    isBreakShot: false,
    ballInHand: false,
    kitchenOnly: false,
  });

  assert.equal(decision.strategy, 'direct_pot');
  assert.equal(decision.targetBallId, 10);

  physics.strikeCueBall(decision.shot);
  physics.simulateUntilSettled(10);
  assert.equal(physics.getBall(10)!.pocketed, true, 'Expert AI should pot clean direct target');
});

// ============================================================================
// 9-BALL & 10-BALL (WPA ROTATION GAMES)
// ============================================================================
import { evaluateRotationShot, getLowestRemainingBallId } from '../src/rules/RotationRules';
import { buildNineBallRack, buildRackForRuleSet, buildTenBallRack } from '../src/rules/RackBuilder';

test('official 9-ball diamond rack: 10 balls, 1-ball apex on foot spot, 9-ball dead center', () => {
  for (let seed = 1; seed <= 10; seed++) {
    const rack = buildNineBallRack(seed);
    assert.equal(rack.length, 10);
    assert.deepEqual(
      rack.map((b) => b.id).sort((a, b) => a - b),
      [0, 1, 2, 3, 4, 5, 6, 7, 8, 9]
    );
    assert.equal(rack[1].id, 1, '1-ball must be the apex');
    assert.equal(rack[5].id, 9, '9-ball must be the exact diamond center');
    assert.ok(rack[1].x < rack[5].x, 'apex is nearest the head string');
  }
  assert.equal(buildRackForRuleSet('9ball', 3).length, 10);
});

test('official 10-ball triangle rack: 11 balls, 1-ball apex, 10-ball center, 2 & 3 on back corners', () => {
  for (let seed = 1; seed <= 10; seed++) {
    const rack = buildTenBallRack(seed);
    assert.equal(rack.length, 11);
    assert.equal(rack[1].id, 1, '1-ball must be the apex');
    assert.equal(rack[5].id, 10, '10-ball must be the center of row 3');
    const corners = [rack[7].id, rack[10].id].sort((a, b) => a - b);
    assert.deepEqual(corners, [2, 3], '2 and 3 must sit on the back two corners');
  }
  assert.equal(buildRackForRuleSet('10ball', 3).length, 11);
});

test('rotation rules: lowest ball first, wrong-first is a foul with ball-in-hand', () => {
  const balls = [makeBall(0, -0.5, 0), makeBall(2, 0.4, 0), makeBall(3, 0.6, 0.1), makeBall(9, 0.8, 0)];
  assert.equal(getLowestRemainingBallId(balls), 2);
  const outcome = evaluateRotationShot({
    ruleSet: '9ball',
    activePlayer: 0,
    isBreakShot: false,
    ballsBeforeShot: balls,
    ballsAfterShot: balls,
    telemetry: emptyTelemetry({ firstContactBallId: 3, railContactsAfterFirstHit: 1 }),
  });
  assert.equal(outcome.foul, true);
  assert.equal(outcome.foulReason, 'WRONG_BALL_FIRST');
  assert.equal(outcome.ballInHand, true);
  assert.equal(outcome.nextTurn, 1);
});

test('9-ball: Golden Break wins instantly, 9-ball on a foul respots, legal combo wins', () => {
  const before = buildNineBallRack(5);
  const spread = new Set<BallId>([1, 2, 3, 4]);
  const golden = evaluateRotationShot({
    ruleSet: '9ball',
    activePlayer: 0,
    isBreakShot: true,
    ballsBeforeShot: before,
    ballsAfterShot: before,
    telemetry: emptyTelemetry({ firstContactBallId: 1, pocketedBalls: [9], breakRailObjectBalls: spread }),
  });
  assert.equal(golden.winner, 0);

  const mid = [makeBall(0, -0.5, 0), makeBall(1, 0.4, 0), makeBall(9, 0.8, 0.1)];
  const foul = evaluateRotationShot({
    ruleSet: '9ball',
    activePlayer: 0,
    isBreakShot: false,
    ballsBeforeShot: mid,
    ballsAfterShot: mid,
    telemetry: emptyTelemetry({ firstContactBallId: 9, pocketedBalls: [9] }),
  });
  assert.equal(foul.foul, true);
  assert.equal(foul.winner, null);
  assert.equal(foul.respotBallId, 9);

  const combo = evaluateRotationShot({
    ruleSet: '9ball',
    activePlayer: 1,
    isBreakShot: false,
    ballsBeforeShot: mid,
    ballsAfterShot: mid,
    telemetry: emptyTelemetry({ firstContactBallId: 1, pocketedBalls: [9], railContactsAfterFirstHit: 1 }),
  });
  assert.equal(combo.winner, 1);
});

test('10-ball: 10 on the break respots and keeps turn; legal post-break 10 wins', () => {
  const before = buildTenBallRack(5);
  const spread = new Set<BallId>([1, 2, 3, 4]);
  const brk = evaluateRotationShot({
    ruleSet: '10ball',
    activePlayer: 0,
    isBreakShot: true,
    ballsBeforeShot: before,
    ballsAfterShot: before,
    telemetry: emptyTelemetry({ firstContactBallId: 1, pocketedBalls: [10], breakRailObjectBalls: spread }),
  });
  assert.equal(brk.winner, null);
  assert.equal(brk.keepTurn, true);
  assert.equal(brk.respotBallId, 10);

  const mid = [makeBall(0, -0.5, 0), makeBall(1, 0.4, 0), makeBall(10, 0.8, 0.1)];
  const win = evaluateRotationShot({
    ruleSet: '10ball',
    activePlayer: 0,
    isBreakShot: false,
    ballsBeforeShot: mid,
    ballsAfterShot: mid,
    telemetry: emptyTelemetry({ firstContactBallId: 1, pocketedBalls: [10], railContactsAfterFirstHit: 1 }),
  });
  assert.equal(win.winner, 0);
});

test('MatchStateMachine builds 9-ball and 10-ball racks and AI targets the lowest ball', () => {
  const menuPhysics = new BilliardsPhysics();
  const match = new MatchStateMachine(menuPhysics);
  match.enterMenu(7, '9ball');
  assert.equal(match.getState().ruleSet, '9ball');
  assert.equal(menuPhysics.getBalls().length, 10);
  match.enterMenu(7, '10ball');
  assert.equal(match.getState().ruleSet, '10ball');
  assert.equal(menuPhysics.getBalls().length, 11);

  for (const ruleSet of ['9ball', '10ball'] as const) {
    const physics = new BilliardsPhysics();
    const ai = new PoolAI(99);
    physics.setBalls([
      makeBall(0, -0.6, 0),
      makeBall(3, 0.2, 0.1),
      makeBall(5, 0.5, -0.2),
      makeBall(ruleSet === '9ball' ? 9 : 10, 0.7, 0.3),
    ]);
    const decision = ai.planShot({
      balls: physics.getBalls(),
      table: physics.table,
      difficulty: 'expert',
      aiGroup: null,
      ruleSet,
      isBreakShot: false,
      ballInHand: false,
      kitchenOnly: false,
    });
    assert.equal(decision.targetBallId, 3, `${ruleSet} AI must aim at lowest ball`);
  }
});
