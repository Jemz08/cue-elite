import { getBallGroup } from '../core/constants';
import type {
  BallGroup,
  BallId,
  BallState,
  FoulReason,
  PlayerSeat,
  ShotOutcome,
  ShotTelemetry,
} from '../core/types';

/** Count remaining unpocketed balls belonging to a group */
export function countRemainingInGroup(
  balls: readonly BallState[],
  group: BallGroup
): number {
  let count = 0;
  for (const b of balls) {
    if (b.pocketed || b.dropping) continue;
    if (getBallGroup(b.id) === group) count++;
  }
  return count;
}

/** Return the set of ball IDs that are legal first-contact targets for the active player */
export function getLegalTargetBalls(
  balls: readonly BallState[],
  playerGroup: BallGroup | null,
  isBreakShot: boolean
): Set<BallId> {
  const legal = new Set<BallId>();

  if (isBreakShot) {
    for (const b of balls) {
      if (b.id !== 0 && !b.pocketed && !b.dropping) legal.add(b.id);
    }
    return legal;
  }

  if (playerGroup === null) {
    // Open table: any solid or stripe is legal first contact (not the 8-ball!)
    for (const b of balls) {
      if (b.id !== 0 && b.id !== 8 && !b.pocketed && !b.dropping) {
        legal.add(b.id);
      }
    }
    return legal;
  }

  const remaining = countRemainingInGroup(balls, playerGroup);
  if (remaining > 0) {
    for (const b of balls) {
      if (!b.pocketed && !b.dropping && getBallGroup(b.id) === playerGroup) {
        legal.add(b.id);
      }
    }
  } else {
    // Player cleared their group -> 8-ball is the sole legal target
    const eight = balls.find((b) => b.id === 8);
    if (eight && !eight.pocketed && !eight.dropping) {
      legal.add(8);
    }
  }

  return legal;
}

export interface EvaluateShotParams {
  activePlayer: PlayerSeat;
  isBreakShot: boolean;
  groups: [BallGroup | null, BallGroup | null];
  ballsBeforeShot: readonly BallState[];
  ballsAfterShot: readonly BallState[];
  telemetry: ShotTelemetry;
}

/**
 * Pure, authoritative WPA 8-ball shot adjudicator.
 * Deterministic and stateless so it works identically in single-player, tests, and multiplayer servers.
 */
export function evaluateEightBallShot(params: EvaluateShotParams): ShotOutcome {
  const {
    activePlayer,
    isBreakShot,
    groups,
    ballsBeforeShot,
    ballsAfterShot,
    telemetry,
  } = params;

  const opponent: PlayerSeat = activePlayer === 0 ? 1 : 0;
  const playerGroup = groups[activePlayer];
  const nextGroups: [BallGroup | null, BallGroup | null] = [groups[0], groups[1]];

  const pocketedEight = telemetry.pocketedBalls.includes(8);
  const pocketedSolids = telemetry.pocketedBalls.filter((id) => getBallGroup(id) === 'solid');
  const pocketedStripes = telemetry.pocketedBalls.filter((id) => getBallGroup(id) === 'stripe');
  const anyObjectPocketed = telemetry.pocketedBalls.length > 0;

  // Were all balls of activePlayer's group ALREADY cleared BEFORE this shot?
  const shootingForEight =
    !isBreakShot &&
    playerGroup !== null &&
    countRemainingInGroup(ballsBeforeShot, playerGroup) === 0;

  // =========================================================================
  // 1. BREAK SHOT RULES
  // =========================================================================
  if (isBreakShot) {
    const breakRailCount = telemetry.breakRailObjectBalls.size;
    const legalBreakSpread = anyObjectPocketed || breakRailCount >= 4;

    if (telemetry.cueScratched) {
      return {
        foul: true,
        foulReason: 'SCRATCH',
        ballInHand: true,
        kitchenOnly: true,
        nextTurn: opponent,
        keepTurn: false,
        assignedGroups: nextGroups,
        newlyAssignedGroup: null,
        winner: null,
        respotEightBall: pocketedEight,
        summary: pocketedEight
          ? 'Break scratch — 8-ball spotted, opponent ball in hand in kitchen'
          : 'Break scratch — opponent ball in hand behind head string',
      };
    }

    if (!legalBreakSpread) {
      return {
        foul: true,
        foulReason: 'ILLEGAL_BREAK',
        ballInHand: true,
        kitchenOnly: true,
        nextTurn: opponent,
        keepTurn: false,
        assignedGroups: nextGroups,
        newlyAssignedGroup: null,
        winner: null,
        respotEightBall: pocketedEight,
        summary: 'Illegal break — fewer than 4 object balls reached a rail',
      };
    }

    // Legal break: table ALWAYS remains open after break in WPA 8-ball.
    // If 8-ball dropped cleanly on break, spot the 8-ball and keep turn!
    if (pocketedEight) {
      return {
        foul: false,
        foulReason: 'NONE',
        ballInHand: false,
        kitchenOnly: false,
        nextTurn: activePlayer,
        keepTurn: true,
        assignedGroups: nextGroups,
        newlyAssignedGroup: null,
        winner: null,
        respotEightBall: true,
        summary: '8-ball pocketed on break — 8-ball spotted, table remains open',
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
        assignedGroups: nextGroups,
        newlyAssignedGroup: null,
        winner: null,
        respotEightBall: false,
        summary: 'Clean break — table remains open, shoot again',
      };
    }

    return {
      foul: false,
      foulReason: 'NONE',
      ballInHand: false,
      kitchenOnly: false,
      nextTurn: opponent,
      keepTurn: false,
      assignedGroups: nextGroups,
      newlyAssignedGroup: null,
      winner: null,
      respotEightBall: false,
      summary: 'Dry break — table is open',
    };
  }

  // =========================================================================
  // 2. STANDARD PLAY: DETERMINE FOULS
  // =========================================================================
  let foulReason: FoulReason = 'NONE';
  const legalTargets = getLegalTargetBalls(ballsBeforeShot, playerGroup, false);

  if (telemetry.cueScratched) {
    foulReason = pocketedEight ? 'SCRATCH_ON_EIGHT_BALL' : 'SCRATCH';
  } else if (telemetry.firstContactBallId === null) {
    foulReason = 'NO_CONTACT';
  } else if (!legalTargets.has(telemetry.firstContactBallId)) {
    foulReason = 'WRONG_BALL_FIRST';
  } else if (!anyObjectPocketed && telemetry.railContactsAfterFirstHit === 0) {
    foulReason = 'NO_RAIL_AFTER_CONTACT';
  }

  const isFoul = foulReason !== 'NONE';

  // =========================================================================
  // 3. 8-BALL POCKETED EVALUATION (WIN / LOSS)
  // =========================================================================
  if (pocketedEight) {
    if (!shootingForEight) {
      // Pocketed 8-ball prematurely before clearing own group -> immediate loss
      return {
        foul: true,
        foulReason: 'EARLY_EIGHT_BALL',
        ballInHand: false,
        kitchenOnly: false,
        nextTurn: opponent,
        keepTurn: false,
        assignedGroups: nextGroups,
        newlyAssignedGroup: null,
        winner: opponent,
        respotEightBall: false,
        summary: 'Early 8-ball pocketed — loss of frame',
      };
    }

    if (isFoul) {
      // Scratched or fouled while pocketing the 8-ball -> immediate loss
      return {
        foul: true,
        foulReason: telemetry.cueScratched ? 'SCRATCH_ON_EIGHT_BALL' : foulReason,
        ballInHand: false,
        kitchenOnly: false,
        nextTurn: opponent,
        keepTurn: false,
        assignedGroups: nextGroups,
        newlyAssignedGroup: null,
        winner: opponent,
        respotEightBall: false,
        summary: 'Foul on the 8-ball — loss of frame',
      };
    }

    // Legal 8-ball pocket after clearing group -> VICTORY!
    return {
      foul: false,
      foulReason: 'NONE',
      ballInHand: false,
      kitchenOnly: false,
      nextTurn: activePlayer,
      keepTurn: false,
      assignedGroups: nextGroups,
      newlyAssignedGroup: null,
      winner: activePlayer,
      respotEightBall: false,
      summary: '8-ball pocketed cleanly — match victory',
    };
  }

  // =========================================================================
  // 4. STANDARD FOUL (NON-8-BALL LOSS) -> OPPONENT BALL IN HAND ANYWHERE
  // =========================================================================
  if (isFoul) {
    const labelMap: Record<FoulReason, string> = {
      NONE: '',
      SCRATCH: 'Cue ball scratch — ball in hand',
      NO_CONTACT: 'Foul: no ball contacted — ball in hand',
      WRONG_BALL_FIRST: 'Foul: wrong ball struck first — ball in hand',
      NO_RAIL_AFTER_CONTACT: 'Foul: no rail after contact — ball in hand',
      ILLEGAL_BREAK: 'Illegal break — ball in hand',
      EARLY_EIGHT_BALL: 'Early 8-ball pocketed',
      SCRATCH_ON_EIGHT_BALL: 'Scratch on 8-ball',
    };

    return {
      foul: true,
      foulReason,
      ballInHand: true,
      kitchenOnly: false,
      nextTurn: opponent,
      keepTurn: false,
      assignedGroups: nextGroups,
      newlyAssignedGroup: null,
      winner: null,
      respotEightBall: false,
      summary: labelMap[foulReason],
    };
  }

  // =========================================================================
  // 5. LEGAL SHOT — GROUP ASSIGNMENT & TURN CONTINUATION
  // =========================================================================
  let newlyAssignedGroup: BallGroup | null = null;
  let pocketedOwnGroup = false;

  if (playerGroup === null) {
    // Table is open: assign based on first legally pocketed group ball
    const firstGroupBall = telemetry.pocketedBalls.find((id) => getBallGroup(id) !== null);
    if (firstGroupBall !== undefined) {
      const assigned = getBallGroup(firstGroupBall)!;
      const other: BallGroup = assigned === 'solid' ? 'stripe' : 'solid';
      nextGroups[activePlayer] = assigned;
      nextGroups[opponent] = other;
      newlyAssignedGroup = assigned;
      pocketedOwnGroup = true;
    }
  } else {
    pocketedOwnGroup =
      playerGroup === 'solid' ? pocketedSolids.length > 0 : pocketedStripes.length > 0;
  }

  // Edge case: check if remaining balls of newly/currently assigned group are now 0
  const activeGroupNow = nextGroups[activePlayer];
  const nowOnEight =
    activeGroupNow !== null && countRemainingInGroup(ballsAfterShot, activeGroupNow) === 0;

  if (pocketedOwnGroup) {
    let summary = newlyAssignedGroup
      ? `${newlyAssignedGroup === 'solid' ? 'Solids' : 'Stripes'} assigned — shoot again`
      : 'Clean pot — continue turn';
    if (nowOnEight && !newlyAssignedGroup) {
      summary = 'Group cleared — shoot for the 8-ball';
    }
    return {
      foul: false,
      foulReason: 'NONE',
      ballInHand: false,
      kitchenOnly: false,
      nextTurn: activePlayer,
      keepTurn: true,
      assignedGroups: nextGroups,
      newlyAssignedGroup,
      winner: null,
      respotEightBall: false,
      summary,
    };
  }

  return {
    foul: false,
    foulReason: 'NONE',
    ballInHand: false,
    kitchenOnly: false,
    nextTurn: opponent,
    keepTurn: false,
    assignedGroups: nextGroups,
    newlyAssignedGroup: null,
    winner: null,
    respotEightBall: false,
    summary: 'Turn switches',
  };
}
