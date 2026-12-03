import { FOOT_SPOT_X, HEAD_STRING_X } from '../core/constants';
import type { EventBus } from '../core/events';
import type {
  AIDifficulty,
  BallId,
  BallState,
  GameMode,
  MatchPhase,
  MatchState,
  PlayerSeat,
  PoolRuleSet,
  ShotInput,
  ShotOutcome,
  Vec2,
} from '../core/types';
import type { BilliardsPhysics } from '../physics/BilliardsPhysics';
import { evaluateEightBallShot } from './EightBallRules';
import { buildRackForRuleSet } from './RackBuilder';
import { evaluateRotationShot, getLegalTargetsForRuleSet } from './RotationRules';

export interface ReplaySnapshot {
  ballsBefore: BallState[];
  shot: ShotInput;
  powerScale: number;
  spinScale: number;
  cueEffect: string;
}

/**
 * Authoritative Match State Machine governing 8-Ball, 9-Ball, and 10-Ball match flow,
 * turn transitions, shot clock, ball-in-hand, practice mode repeat/placement, and strict shot gating.
 */
export class MatchStateMachine {
  private physics: BilliardsPhysics;
  private events?: EventBus;
  private state: MatchState;
  private queuedPhase: MatchPhase | null = null;
  private ballsBeforeShot: BallState[] = [];
  private lastReplay: ReplaySnapshot | null = null;
  private phaseTimer = 0;

  constructor(physics: BilliardsPhysics, events?: EventBus) {
    this.physics = physics;
    this.events = events;
    this.state = this.createInitialState('quick', '8ball', 'intermediate', ['Player', 'Opponent'], 30);
  }

  private createInitialState(
    mode: GameMode,
    ruleSet: PoolRuleSet,
    difficulty: AIDifficulty,
    playerNames: [string, string],
    maxShotTimer: number,
    tournamentRound?: number
  ): MatchState {
    return {
      mode,
      ruleSet,
      difficulty,
      phase: 'MENU',
      activeTurn: 0,
      isBreakShot: true,
      groups: [null, null],
      ballInHand: true,
      kitchenOnly: true,
      shotTimer: maxShotTimer,
      maxShotTimer,
      lastFoulReason: 'NONE',
      lastSummary: '',
      winner: null,
      turnCount: 1,
      playerNames,
      tournamentRound,
      stats: {
        shotsTaken: [0, 0],
        ballsPotted: [0, 0],
        foulsCommitted: [0, 0],
        longestRun: [0, 0],
        currentRun: [0, 0],
        breakCompleted: false,
      },
    };
  }

  getState(): Readonly<MatchState> {
    return this.state;
  }

  getLastReplay(): ReplaySnapshot | null {
    return this.lastReplay;
  }

  getLegalTargetsForActive(): Set<BallId> {
    if (this.state.mode === 'practice') {
      const all = new Set<BallId>();
      for (const b of this.physics.getBalls()) {
        if (b.id !== 0 && !b.pocketed && !b.dropping) all.add(b.id);
      }
      return all;
    }
    return getLegalTargetsForRuleSet(
      this.state.ruleSet,
      this.physics.getBalls(),
      this.state.groups[this.state.activeTurn],
      this.state.isBreakShot
    );
  }

  /** Start a fresh match with an official WPA 8-Ball, 9-Ball, or 10-Ball rack */
  startMatch(options: {
    mode: GameMode;
    ruleSet?: PoolRuleSet;
    difficulty: AIDifficulty;
    playerName: string;
    opponentName?: string;
    maxShotTimer?: number;
    seed?: number;
    tournamentRound?: number;
  }): void {
    const ruleSet: PoolRuleSet = options.ruleSet ?? '8ball';
    const oppName =
      options.opponentName ??
      (options.mode === 'practice'
        ? 'Practice Table'
        : this.defaultOpponentName(options.difficulty));
    const timer = options.maxShotTimer ?? 30;

    this.state = this.createInitialState(
      options.mode,
      ruleSet,
      options.difficulty,
      [options.playerName, oppName],
      timer,
      options.tournamentRound
    );

    this.transitionTo('MATCH_INIT');
    const rack = buildRackForRuleSet(ruleSet, options.seed ?? Date.now());
    this.physics.setBalls(rack);
    this.lastReplay = null;
    this.ballsBeforeShot = this.physics.cloneBalls();

    // Break starts with cue ball movable anywhere behind the head string (or full table in practice)!
    this.state.ballInHand = true;
    this.state.kitchenOnly = options.mode !== 'practice';
    this.transitionTo('AIMING');

    const ruleLabel = ruleSet === '9ball' ? '9-Ball' : ruleSet === '10ball' ? '10-Ball' : '8-Ball';
    this.events?.emit('match:callout', {
      title: options.mode === 'practice' ? `${ruleLabel} Practice` : `${ruleLabel} Break`,
      subtitle:
        options.mode === 'practice'
          ? 'Drag white ball anywhere or pull to shoot'
          : ruleSet === '8ball'
            ? `Drag white ball behind line · ${options.playerName} to break`
            : `Hit 1-ball first · ${options.playerName} to break`,
      tone: 'neutral',
    });
  }

  /** Return to Menu cleanly (previewing the selected rule set's official rack) */
  enterMenu(seed = 2026, ruleSet: PoolRuleSet = this.state.ruleSet): void {
    this.state.ruleSet = ruleSet;
    this.state.phase = 'MENU';
    this.queuedPhase = null;
    this.physics.setBalls(buildRackForRuleSet(ruleSet, seed));
    this.emitState();
  }

  /** Re-rack current match preserving mode, ruleSet, and players */
  rematch(seed?: number): void {
    this.startMatch({
      mode: this.state.mode,
      ruleSet: this.state.ruleSet,
      difficulty: this.state.difficulty,
      playerName: this.state.playerNames[0],
      opponentName: this.state.playerNames[1],
      maxShotTimer: this.state.maxShotTimer,
      seed,
      tournamentRound: this.state.tournamentRound,
    });
  }

  /** Practice mode: restore the exact table state before the previous shot */
  repeatLastShotInPractice(): boolean {
    if (this.state.mode !== 'practice' || !this.lastReplay) return false;
    if (this.physics.hasMovingBalls()) return false;
    this.physics.setBalls(this.lastReplay.ballsBefore);
    this.state.ballInHand = false;
    this.transitionTo('AIMING');
    this.events?.emit('match:callout', {
      title: 'Position Restored',
      subtitle: 'Previous shot setup loaded',
      tone: 'neutral',
    });
    return true;
  }

  /** Returns true when human player may directly drag/reposition the white cue ball */
  canMoveCueBall(): boolean {
    if (this.physics.hasMovingBalls()) return false;
    if (this.state.mode !== 'practice' && this.state.activeTurn !== 0) return false;
    if (this.state.phase === 'BALL_IN_HAND') return true;
    return this.state.phase === 'AIMING' && (this.state.ballInHand || this.state.mode === 'practice');
  }

  /** Live in-place white cue ball positioning (e.g. break shot in kitchen or Ball-in-Hand) */
  moveCueBallInPlace(pos: Vec2): { valid: boolean; clamped: Vec2 } {
    const kitchenOnly = this.state.mode === 'practice' ? false : this.state.kitchenOnly;
    const clamped = this.physics.table.clampPlacement(pos, kitchenOnly);
    const valid = this.physics.table.isValidPlacement(
      clamped,
      this.physics.cloneBalls(),
      0,
      kitchenOnly
    );
    if (valid) {
      this.physics.placeBall(0, clamped.x, clamped.z);
    }
    return { valid, clamped };
  }

  /** Enter ball placement mode (Ball-in-Hand or Practice free placement) */
  beginBallPlacement(): boolean {
    if (this.physics.hasMovingBalls()) return false;
    if (this.state.mode === 'practice' || this.state.ballInHand) {
      this.transitionTo('BALL_IN_HAND');
      return true;
    }
    return false;
  }

  /** Confirm cue ball placement (or any ball in Practice mode) */
  confirmBallPlacement(pos: Vec2, ballId: BallId = 0): boolean {
    if (this.state.phase !== 'BALL_IN_HAND' && this.state.mode !== 'practice') {
      return false;
    }
    const kitchenOnly =
      this.state.mode === 'practice' ? false : this.state.kitchenOnly;
    const valid = this.physics.table.isValidPlacement(
      pos,
      this.physics.cloneBalls(),
      ballId,
      kitchenOnly
    );
    if (!valid) return false;

    this.physics.placeBall(ballId, pos.x, pos.z);
    if (ballId === 0) {
      this.state.ballInHand = false;
      this.state.kitchenOnly = false;
      this.transitionTo(this.state.activeTurn === 0 || this.state.mode === 'practice' ? 'AIMING' : 'AI_THINKING');
    }
    return true;
  }

  /** Mark shot preparation phase while player is pulling back the cue */
  setShotPreparing(preparing: boolean): void {
    if (preparing && this.state.phase === 'AIMING') {
      this.transitionTo('SHOT_PREP');
    } else if (!preparing && this.state.phase === 'SHOT_PREP') {
      this.transitionTo('AIMING');
    }
  }

  /** Strict shot gate: only accepts a shot during valid stationary turn states */
  canHumanShoot(): boolean {
    if (this.physics.hasMovingBalls()) return false;
    if (this.state.mode !== 'practice' && this.state.activeTurn !== 0) return false;
    return this.state.phase === 'AIMING' || this.state.phase === 'SHOT_PREP';
  }

  /** Execute a shot (used by both human player and AI) */
  executeShot(
    shot: ShotInput,
    options?: {
      fromAI?: boolean;
      powerScale?: number;
      spinScale?: number;
      cueEffect?: string;
    }
  ): boolean {
    const fromAI = options?.fromAI ?? false;
    if (this.physics.hasMovingBalls()) return false;

    if (fromAI) {
      if (this.state.phase !== 'AI_THINKING' || this.state.activeTurn !== 1) return false;
    } else {
      if (!this.canHumanShoot()) return false;
    }

    const powerScale = options?.powerScale ?? 1.0;
    const spinScale = options?.spinScale ?? 1.0;
    const cueEffect = options?.cueEffect ?? 'gold';

    // Snapshot pre-shot balls for rules adjudication & replay/practice undo
    this.ballsBeforeShot = this.physics.cloneBalls();
    this.lastReplay = {
      ballsBefore: this.physics.cloneBalls(),
      shot: { angle: shot.angle, power: shot.power, spin: { ...shot.spin } },
      powerScale,
      spinScale,
      cueEffect,
    };

    this.transitionTo('SHOOTING');
    const struck = this.physics.strikeCueBall(shot, powerScale, spinScale, cueEffect);
    if (!struck) {
      this.transitionTo(fromAI ? 'AI_THINKING' : 'AIMING');
      return false;
    }

    this.state.stats.shotsTaken[this.state.activeTurn]++;
    this.state.ballInHand = false;
    this.state.kitchenOnly = false;
    this.transitionTo('SIMULATING');
    return true;
  }

  /** Advance state timers, settling checks, and turn evaluation */
  update(dt: number): void {
    this.flushQueuedTransition();

    if (this.state.phase === 'MENU' || this.state.phase === 'VICTORY' || this.state.phase === 'DEFEAT') {
      return;
    }

    // Track shot clock during competitive human aiming
    if (
      this.state.mode !== 'practice' &&
      this.state.activeTurn === 0 &&
      (this.state.phase === 'AIMING' ||
        this.state.phase === 'SHOT_PREP' ||
        this.state.phase === 'BALL_IN_HAND')
    ) {
      this.state.shotTimer = Math.max(0, this.state.shotTimer - dt);
      if (this.state.shotTimer <= 0) {
        this.handleShotClockViolation();
        return;
      }
    }

    if (this.state.phase === 'SIMULATING') {
      if (!this.physics.hasMovingBalls()) {
        this.phaseTimer = 0;
        this.transitionTo('SETTLING');
      }
      return;
    }

    if (this.state.phase === 'SETTLING') {
      if (this.physics.hasMovingBalls()) {
        this.transitionTo('SIMULATING');
        return;
      }
      this.phaseTimer += dt;
      if (this.phaseTimer >= 0.14) {
        this.evaluateCompletedShot();
      }
      return;
    }

    if (this.state.phase === 'FOUL_NOTICE') {
      this.phaseTimer += dt;
      if (this.phaseTimer >= 1.15) {
        this.advanceAfterFoulNotice();
      }
    }
  }

  /** Force immediate shot evaluation once physics settled (used by headless tests) */
  forceEvaluateIfSettled(): ShotOutcome | null {
    if (this.physics.hasMovingBalls()) return null;
    if (this.state.phase === 'SIMULATING' || this.state.phase === 'SETTLING') {
      return this.evaluateCompletedShot();
    }
    return null;
  }

  private handleShotClockViolation(): void {
    const opponent: PlayerSeat = this.state.activeTurn === 0 ? 1 : 0;
    this.state.stats.foulsCommitted[this.state.activeTurn]++;
    this.state.stats.currentRun[this.state.activeTurn] = 0;
    this.state.lastFoulReason = 'NO_CONTACT';
    this.state.lastSummary = 'Shot clock expired — ball in hand';
    this.state.activeTurn = opponent;
    this.state.ballInHand = true;
    this.state.kitchenOnly = false;
    this.state.shotTimer = this.state.maxShotTimer;
    this.phaseTimer = 0;

    this.events?.emit('match:callout', {
      title: 'Time Foul',
      subtitle: 'Shot clock expired — opponent ball in hand',
      tone: 'foul',
    });

    this.transitionTo('FOUL_NOTICE');
  }

  private evaluateCompletedShot(): ShotOutcome {
    this.transitionTo('EVALUATING');
    const telemetry = this.physics.getShotTelemetry();

    // Practice Mode: forgiving sandbox rules (just respawn scratched cue ball & auto-rerack if empty)
    if (this.state.mode === 'practice') {
      if (telemetry.cueScratched) {
        const spot = this.physics.table.findNearestValidSpot(
          { x: HEAD_STRING_X, z: 0 },
          this.physics.cloneBalls(),
          0,
          false
        );
        this.physics.placeBall(0, spot.x, spot.z);
        this.events?.emit('match:callout', {
          title: 'Cue Ball Respotted',
          subtitle: 'Drag cue ball anytime using Place Ball',
          tone: 'neutral',
        });
      }

      const remainingObjects = this.physics
        .getBalls()
        .filter((b) => b.id !== 0 && !b.pocketed && !b.dropping);

      if (remainingObjects.length === 0) {
        this.physics.setBalls(buildRackForRuleSet(this.state.ruleSet, Date.now()));
        this.events?.emit('match:callout', {
          title: 'Table Cleared',
          subtitle: 'Fresh rack ready',
          tone: 'positive',
        });
      }

      this.state.isBreakShot = false;
      this.state.stats.ballsPotted[0] += telemetry.pocketedBalls.length;
      const practiceOutcome: ShotOutcome = {
        foul: telemetry.cueScratched,
        foulReason: telemetry.cueScratched ? 'SCRATCH' : 'NONE',
        ballInHand: false,
        kitchenOnly: false,
        nextTurn: 0,
        keepTurn: true,
        assignedGroups: [null, null],
        newlyAssignedGroup: null,
        winner: null,
        respotEightBall: false,
        respotBallId: null,
        summary:
          telemetry.pocketedBalls.length > 0
            ? `Potted ${telemetry.pocketedBalls.length} ball${telemetry.pocketedBalls.length > 1 ? 's' : ''}`
            : 'Practice shot complete',
      };
      this.state.lastSummary = practiceOutcome.summary;
      this.events?.emit('match:shotEvaluated', { outcome: practiceOutcome });
      this.transitionTo('AIMING');
      return practiceOutcome;
    }

    // Competitive 8-Ball / 9-Ball / 10-Ball evaluation
    const outcome =
      this.state.ruleSet === '8ball'
        ? evaluateEightBallShot({
            activePlayer: this.state.activeTurn,
            isBreakShot: this.state.isBreakShot,
            groups: this.state.groups,
            ballsBeforeShot: this.ballsBeforeShot,
            ballsAfterShot: this.physics.getBalls(),
            telemetry,
          })
        : evaluateRotationShot({
            ruleSet: this.state.ruleSet,
            activePlayer: this.state.activeTurn,
            isBreakShot: this.state.isBreakShot,
            ballsBeforeShot: this.ballsBeforeShot,
            ballsAfterShot: this.physics.getBalls(),
            telemetry,
          });

    const shooter = this.state.activeTurn;
    this.state.isBreakShot = false;
    this.state.stats.breakCompleted = true;
    this.state.groups = outcome.assignedGroups;
    this.state.lastFoulReason = outcome.foulReason;
    this.state.lastSummary = outcome.summary;

    // Update match statistics
    if (outcome.foul) {
      this.state.stats.foulsCommitted[shooter]++;
      this.state.stats.currentRun[shooter] = 0;
    } else if (telemetry.pocketedBalls.length > 0 && outcome.keepTurn) {
      this.state.stats.ballsPotted[shooter] += telemetry.pocketedBalls.length;
      this.state.stats.currentRun[shooter] += telemetry.pocketedBalls.length;
      if (this.state.stats.currentRun[shooter] > this.state.stats.longestRun[shooter]) {
        this.state.stats.longestRun[shooter] = this.state.stats.currentRun[shooter];
      }
    } else {
      this.state.stats.currentRun[shooter] = 0;
    }

    // Respot money ball (8-ball on break, 9-ball on foul, or 10-ball on break/foul) on foot spot
    const respotId = outcome.respotBallId ?? (outcome.respotEightBall ? 8 : null);
    if (respotId !== null) {
      const spot = this.physics.table.findNearestValidSpot(
        { x: FOOT_SPOT_X, z: 0 },
        this.physics.cloneBalls(),
        respotId,
        false
      );
      this.physics.placeBall(respotId, spot.x, spot.z);
    }

    // Respot cue ball if scratched (and match hasn't ended)
    if (telemetry.cueScratched && outcome.winner === null) {
      const spot = this.physics.table.findNearestValidSpot(
        { x: HEAD_STRING_X, z: 0 },
        this.physics.cloneBalls(),
        0,
        outcome.kitchenOnly
      );
      this.physics.placeBall(0, spot.x, spot.z);
    }

    this.events?.emit('match:shotEvaluated', { outcome });

    // Check match victory/defeat
    if (outcome.winner !== null) {
      this.state.winner = outcome.winner;
      const humanWon = outcome.winner === 0;
      this.events?.emit('match:callout', {
        title: humanWon ? 'Frame Victory' : 'Frame Defeat',
        subtitle: outcome.summary,
        tone: humanWon ? 'positive' : 'foul',
      });
      this.transitionTo(humanWon ? 'VICTORY' : 'DEFEAT');
      return outcome;
    }

    // Turn & foul transition
    this.state.activeTurn = outcome.nextTurn;
    this.state.ballInHand = outcome.ballInHand;
    this.state.kitchenOnly = outcome.kitchenOnly;
    this.state.shotTimer = this.state.maxShotTimer;
    this.state.turnCount++;

    if (outcome.foul) {
      this.phaseTimer = 0;
      this.events?.emit('match:callout', {
        title: outcome.foulReason === 'SCRATCH' ? 'Scratch' : 'Foul',
        subtitle: outcome.summary,
        tone: 'foul',
      });
      this.transitionTo('FOUL_NOTICE');
      return outcome;
    }

    if (outcome.newlyAssignedGroup) {
      const playerGroupLabel =
        this.state.groups[0] === 'solid' ? 'You are Solids (1–7)' : 'You are Stripes (9–15)';
      this.events?.emit('match:callout', {
        title: outcome.newlyAssignedGroup === 'solid' ? 'Solids Claimed' : 'Stripes Claimed',
        subtitle: playerGroupLabel,
        tone: 'positive',
      });
    } else if (!outcome.keepTurn) {
      this.events?.emit('match:callout', {
        title: `${this.state.playerNames[this.state.activeTurn]}'s Turn`,
        subtitle: outcome.summary,
        tone: 'neutral',
      });
    } else if (telemetry.pocketedBalls.length > 0) {
      this.events?.emit('match:callout', {
        title: outcome.summary,
        tone: 'positive',
      });
    }

    this.transitionTo(this.state.activeTurn === 0 ? 'AIMING' : 'AI_THINKING');
    return outcome;
  }

  private advanceAfterFoulNotice(): void {
    if (this.state.activeTurn === 0) {
      this.transitionTo(this.state.ballInHand ? 'BALL_IN_HAND' : 'AIMING');
    } else {
      this.transitionTo('AI_THINKING');
    }
  }

  private transitionTo(next: MatchPhase): void {
    this.queuedPhase = next;
    this.flushQueuedTransition();
  }

  private flushQueuedTransition(): void {
    if (this.queuedPhase === null) return;
    const next = this.queuedPhase;
    this.queuedPhase = null;
    this.state.phase = next;
    this.emitState();
  }

  private emitState(): void {
    this.events?.emit('match:stateChanged', { state: { ...this.state } });
  }

  private defaultOpponentName(diff: AIDifficulty): string {
    switch (diff) {
      case 'beginner':
        return 'Rookie Ethan';
      case 'intermediate':
        return 'Club Pro Lucas';
      case 'advanced':
        return 'Master Viktor';
      case 'expert':
        return 'Grandmaster Sora';
    }
  }
}
