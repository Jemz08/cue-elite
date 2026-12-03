import type {
  BallGroup,
  BallId,
  BallState,
  FoulReason,
  PlayerSeat,
  PoolRuleSet,
  ShotOutcome,
  ShotTelemetry,
} from '../core/types';
import { getLegalTargetBalls } from './EightBallRules';

/** Returns the lowest-numbered active object ball remaining on the table (1..15), or null if cleared. */
export function getLowestRemainingBallId(balls: readonly BallState[]): BallId | null {
  let lowest: number | null = null;
  for (const b of balls) {
    if (b.id === 0 || b.pocketed || b.dropping) continue;
    if (lowest === null || b.id < lowest) {
      lowest = b.id;
    }
  }
  return lowest as BallId | null;
}

/** Unified legal first-contact targets across 8-Ball, 9-Ball, and 10-Ball. */
export function getLegalTargetsForRuleSet(
  ruleSet: PoolRuleSet,
  balls: readonly BallState[],
  playerGroup: BallGroup | null,
  isBreakShot: boolean
): Set<BallId> {
  if (ruleSet === '8ball') {
    return getLegalTargetBalls(balls, playerGroup, isBreakShot);
  }
  const legal = new Set<BallId>();
  const lowest = getLowestRemainingBallId(balls);
  if (lowest !== null) {
    legal.add(lowest);
  }
  return legal;
}

export interface EvaluateRotationShotParams {
  ruleSet: '9ball' | '10ball';
  activePlayer: PlayerSeat;
  isBreakShot: boolean;
  ballsBeforeShot: readonly BallState[];
  ballsAfterShot: readonly BallState[];
  telemetry: ShotTelemetry;
}

/**
 * Pure, authoritative WPA 9-Ball & 10-Ball rotation shot adjudicator.
 * - On every shot (including break), the cue ball MUST strike the lowest-numbered remaining ball first.
 * - Any foul awards opponent Ball-in-Hand anywhere on the table; if the money ball (9 or 10) dropped on a foul, it respots.
 * - 9-Ball: legally pocketing the 9-ball on the break (Golden Break) OR via combo/direct post-break wins the frame immediately.
 * - 10-Ball: legally pocketing the 10-ball on the break respots the 10-ball and keeps turn (official WPA 10-Ball rule);
 *   legally pocketing the 10-ball on any post-break shot wins the frame immediately.
 */
export function evaluateRotationShot(params: EvaluateRotationShotParams): ShotOutcome {
  const { ruleSet, activePlayer, isBreakShot, ballsBeforeShot, telemetry } = params;
  const opponent: PlayerSeat = activePlayer === 0 ? 1 : 0;
  const moneyBall: BallId = ruleSet === '9ball' ? 9 : 10;
  const moneyLabel = ruleSet === '9ball' ? '9-ball' : '10-ball';
  const lowestBefore = getLowestRemainingBallId(ballsBeforeShot);

  const pocketedMoneyBall = telemetry.pocketedBalls.includes(moneyBall);
  const anyObjectPocketed = telemetry.pocketedBalls.length > 0;
  const groups: [BallGroup | null, BallGroup | null] = [null, null];

  // =========================================================================
  // 1. BREAK SHOT RULES (9-BALL & 10-BALL)
  // =========================================================================
  if (isBreakShot) {
    const hitLowestFirst =
      lowestBefore !== null && telemetry.firstContactBallId === lowestBefore;
    const legalSpread = anyObjectPocketed || telemetry.breakRailObjectBalls.size >= 4;

    if (telemetry.cueScratched) {
      return {
        foul: true,
        foulReason: 'SCRATCH',
        ballInHand: true,
        kitchenOnly: false,
        nextTurn: opponent,
        keepTurn: false,
        assignedGroups: groups,
        newlyAssignedGroup: null,
        winner: null,
        respotEightBall: false,
        respotBallId: pocketedMoneyBall ? moneyBall : null,
        summary: pocketedMoneyBall
          ? `Break scratch — ${moneyLabel} spotted, opponent ball in hand`
          : 'Break scratch — opponent ball in hand anywhere',
      };
    }

    if (telemetry.firstContactBallId === null) {
      return {
        foul: true,
        foulReason: 'NO_CONTACT',
        ballInHand: true,
        kitchenOnly: false,
        nextTurn: opponent,
        keepTurn: false,
        assignedGroups: groups,
        newlyAssignedGroup: null,
        winner: null,
        respotEightBall: false,
        respotBallId: null,
        summary: 'No ball contacted on break — opponent ball in hand',
      };
    }

    if (!hitLowestFirst) {
      return {
        foul: true,
        foulReason: 'WRONG_BALL_FIRST',
        ballInHand: true,
        kitchenOnly: false,
        nextTurn: opponent,
        keepTurn: false,
        assignedGroups: groups,
        newlyAssignedGroup: null,
        winner: null,
        respotEightBall: false,
        respotBallId: pocketedMoneyBall ? moneyBall : null,
        summary: `Must contact the ${lowestBefore}-ball first on break — opponent ball in hand`,
      };
    }

    if (!legalSpread) {
      return {
        foul: true,
        foulReason: 'ILLEGAL_BREAK',
        ballInHand: true,
        kitchenOnly: false,
        nextTurn: opponent,
        keepTurn: false,
        assignedGroups: groups,
        newlyAssignedGroup: null,
        winner: null,
        respotEightBall: false,
        respotBallId: pocketedMoneyBall ? moneyBall : null,
        summary: 'Illegal break — fewer than 4 object balls reached a rail',
      };
    }

    // Legal break with money ball pocketed:
    // - WPA 9-Ball: Golden Break instant win!
    // - WPA 10-Ball: 10-ball respots on foot spot, breaker continues shooting!
    if (pocketedMoneyBall) {
      if (ruleSet === '9ball') {
        return {
          foul: false,
          foulReason: 'NONE',
          ballInHand: false,
          kitchenOnly: false,
          nextTurn: activePlayer,
          keepTurn: true,
          assignedGroups: groups,
          newlyAssignedGroup: null,
          winner: activePlayer,
          respotEightBall: false,
          respotBallId: null,
          summary: 'Golden Break! 9-ball pocketed cleanly on the break',
        };
      }
      return {
        foul: false,
        foulReason: 'NONE',
        ballInHand: false,
        kitchenOnly: false,
        nextTurn: activePlayer,
        keepTurn: true,
        assignedGroups: groups,
        newlyAssignedGroup: null,
        winner: null,
        respotEightBall: false,
        respotBallId: 10,
        summary: '10-ball pocketed on break — 10-ball spotted, shoot again',
      };
    }

    if (anyObjectPocketed) {
      return {
        foul: false,
        foulReason: 'NONE',
        ballInHand: false,
        kitchenOnly: false,
        nextTurn: activePlayer,
        keepTurn: true,
        assignedGroups: groups,
        newlyAssignedGroup: null,
        winner: null,
        respotEightBall: false,
        respotBallId: null,
        summary: `Clean ${ruleSet === '9ball' ? '9-Ball' : '10-Ball'} break — shoot again`,
      };
    }

    return {
      foul: false,
      foulReason: 'NONE',
      ballInHand: false,
      kitchenOnly: false,
      nextTurn: opponent,
      keepTurn: false,
      assignedGroups: groups,
      newlyAssignedGroup: null,
      winner: null,
      respotEightBall: false,
      respotBallId: null,
      summary: 'Dry break — opponent shoots lowest ball',
    };
  }

  // =========================================================================
  // 2. STANDARD ROTATION SHOT FOULS
  // =========================================================================
  let foulReason: FoulReason = 'NONE';
  if (telemetry.cueScratched) {
    foulReason = 'SCRATCH';
  } else if (telemetry.firstContactBallId === null) {
    foulReason = 'NO_CONTACT';
  } else if (lowestBefore !== null && telemetry.firstContactBallId !== lowestBefore) {
    foulReason = 'WRONG_BALL_FIRST';
  } else if (!anyObjectPocketed && telemetry.railContactsAfterFirstHit === 0) {
    foulReason = 'NO_RAIL_AFTER_CONTACT';
  }

  if (foulReason !== 'NONE') {
    const reasonText: Record<FoulReason, string> = {
      NONE: '',
      SCRATCH: 'Cue ball scratch — opponent ball in hand',
      NO_CONTACT: 'No ball contacted — opponent ball in hand',
      WRONG_BALL_FIRST: `Must hit the ${lowestBefore}-ball first — opponent ball in hand`,
      NO_RAIL_AFTER_CONTACT: 'No rail reached after contact — opponent ball in hand',
      ILLEGAL_BREAK: 'Illegal break — opponent ball in hand',
      EARLY_EIGHT_BALL: 'Foul — opponent ball in hand',
      SCRATCH_ON_EIGHT_BALL: 'Foul — opponent ball in hand',
    };
    return {
      foul: true,
      foulReason,
      ballInHand: true,
      kitchenOnly: false,
      nextTurn: opponent,
      keepTurn: false,
      assignedGroups: groups,
      newlyAssignedGroup: null,
      winner: null,
      respotEightBall: false,
      respotBallId: pocketedMoneyBall ? moneyBall : null,
      summary: pocketedMoneyBall
        ? `${reasonText[foulReason]} (${moneyLabel} spotted)`
        : reasonText[foulReason],
    };
  }

  // =========================================================================
  // 3. LEGAL SHOT: CHECK MONEY-BALL VICTORY OR CONTINUE TURN
  // =========================================================================
  if (pocketedMoneyBall) {
    const combo = lowestBefore !== null && lowestBefore !== moneyBall;
    return {
      foul: false,
      foulReason: 'NONE',
      ballInHand: false,
      kitchenOnly: false,
      nextTurn: activePlayer,
      keepTurn: true,
      assignedGroups: groups,
      newlyAssignedGroup: null,
      winner: activePlayer,
      respotEightBall: false,
      respotBallId: null,
      summary: combo
        ? `Brilliant combination! ${moneyLabel} pocketed — Frame Won`
        : `${moneyLabel} pocketed cleanly — Frame Won`,
    };
  }

  if (anyObjectPocketed) {
    return {
      foul: false,
      foulReason: 'NONE',
      ballInHand: false,
      kitchenOnly: false,
      nextTurn: activePlayer,
      keepTurn: true,
      assignedGroups: groups,
      newlyAssignedGroup: null,
      winner: null,
      respotEightBall: false,
      respotBallId: null,
      summary:
        telemetry.pocketedBalls.length > 1
          ? `Potted ${telemetry.pocketedBalls.length} balls — continue run`
          : `Potted the ${telemetry.pocketedBalls[0]}-ball — shoot again`,
    };
  }

  return {
    foul: false,
    foulReason: 'NONE',
    ballInHand: false,
    kitchenOnly: false,
    nextTurn: opponent,
    keepTurn: false,
    assignedGroups: groups,
    newlyAssignedGroup: null,
    winner: null,
    respotEightBall: false,
    respotBallId: null,
    summary: 'Legal shot — turn passes',
  };
}
