import { BALL_RADIUS, HEAD_STRING_X } from '../core/constants';
import { SeededRNG } from '../core/rng';
import type {
  AIDifficulty,
  BallGroup,
  BallId,
  BallState,
  PoolRuleSet,
  ShotInput,
  Vec2,
} from '../core/types';
import type { TableGeometry } from '../physics/TableGeometry';
import { getLegalTargetsForRuleSet } from '../rules/RotationRules';

interface DifficultyProfile {
  /** Angular aim dispersion (radians std-dev) */
  aimErrorStd: number;
  /** Power dispersion */
  powerErrorStd: number;
  /** Max cut angle cosine threshold (higher = avoids hard cuts) */
  minCutCos: number;
  /** Probability of using intentional position spin */
  spinSkill: number;
  /** Whether AI evaluates 1-rail bank shots when no direct pot exists */
  considerBanks: boolean;
  /** Weight of next-ball position & scratch avoidance */
  positionWeight: number;
  /** Simulated thinking time range in seconds */
  thinkTimeMin: number;
  thinkTimeMax: number;
}

const DIFFICULTY_PROFILES: Record<AIDifficulty, DifficultyProfile> = {
  beginner: {
    aimErrorStd: 0.048,
    powerErrorStd: 0.14,
    minCutCos: 0.42,
    spinSkill: 0.08,
    considerBanks: false,
    positionWeight: 0.1,
    thinkTimeMin: 0.9,
    thinkTimeMax: 1.4,
  },
  intermediate: {
    aimErrorStd: 0.024,
    powerErrorStd: 0.08,
    minCutCos: 0.30,
    spinSkill: 0.40,
    considerBanks: true,
    positionWeight: 0.45,
    thinkTimeMin: 1.0,
    thinkTimeMax: 1.55,
  },
  advanced: {
    aimErrorStd: 0.011,
    powerErrorStd: 0.045,
    minCutCos: 0.22,
    spinSkill: 0.78,
    considerBanks: true,
    positionWeight: 0.85,
    thinkTimeMin: 1.05,
    thinkTimeMax: 1.65,
  },
  expert: {
    aimErrorStd: 0.0042,
    powerErrorStd: 0.022,
    minCutCos: 0.16,
    spinSkill: 0.95,
    considerBanks: true,
    positionWeight: 1.25,
    thinkTimeMin: 1.1,
    thinkTimeMax: 1.7,
  },
};

export interface AIShotDecision {
  shot: ShotInput;
  cuePlacement: Vec2 | null;
  targetBallId: BallId | null;
  targetPocketId: number | null;
  strategy: 'break' | 'direct_pot' | 'bank_pot' | 'safety';
  score: number;
  thinkDuration: number;
}

interface CandidateShot {
  angle: number;
  power: number;
  spinSide: number;
  spinTop: number;
  targetBallId: BallId;
  pocketId: number;
  score: number;
  strategy: 'direct_pot' | 'bank_pot' | 'safety';
}

/**
 * Geometric billiards AI engine.
 * Computes ghost-ball aim vectors, checks ray/cylinder obstructions, evaluates cut angles,
 * scratch risk, bank reflections, cue-ball placement, and difficulty-calibrated accuracy
 * across 8-Ball, 9-Ball, and 10-Ball rule sets.
 */
export class PoolAI {
  private rng: SeededRNG;

  constructor(seed = 0x8ba11a1) {
    this.rng = new SeededRNG(seed);
  }

  planShot(params: {
    balls: readonly BallState[];
    table: TableGeometry;
    difficulty: AIDifficulty;
    aiGroup: BallGroup | null;
    ruleSet?: PoolRuleSet;
    isBreakShot: boolean;
    ballInHand: boolean;
    kitchenOnly: boolean;
  }): AIShotDecision {
    const { balls, table, difficulty, aiGroup, isBreakShot, ballInHand, kitchenOnly } = params;
    const ruleSet: PoolRuleSet = params.ruleSet ?? '8ball';
    const profile = DIFFICULTY_PROFILES[difficulty];
    const thinkDuration = this.rng.range(profile.thinkTimeMin, profile.thinkTimeMax);

    // 1. Break Shot
    if (isBreakShot) {
      const cue = balls.find((b) => b.id === 0);
      const placement: Vec2 | null = ballInHand
        ? table.findNearestValidSpot(
            { x: HEAD_STRING_X - 0.02, z: this.rng.range(-0.08, 0.08) },
            [...balls],
            0,
            true
          )
        : null;
      const startX = placement ? placement.x : cue?.x ?? HEAD_STRING_X;
      const startZ = placement ? placement.z : cue?.z ?? 0;

      // In 9-Ball & 10-Ball must hit the 1-ball first; in 8-Ball aim at apex ball
      const oneBall = ruleSet !== '8ball' ? balls.find((b) => b.id === 1 && !b.pocketed && !b.dropping) : null;
      const apex = oneBall ?? this.findApexBall(balls);
      const baseAngle = apex ? Math.atan2(apex.z - startZ, apex.x - startX) : 0;
      const angle = baseAngle + this.rng.gaussian(0, profile.aimErrorStd * 0.45);
      const power = Math.max(0.75, Math.min(1.0, 0.94 + this.rng.gaussian(0, profile.powerErrorStd * 0.5)));

      return {
        shot: {
          angle,
          power,
          spin: { side: 0, top: -0.15 * profile.spinSkill },
        },
        cuePlacement: placement,
        targetBallId: apex?.id ?? null,
        targetPocketId: null,
        strategy: 'break',
        score: 100,
        thinkDuration,
      };
    }

    const legalIds = getLegalTargetsForRuleSet(ruleSet, balls, aiGroup, false);
    const legalBalls = balls.filter((b) => legalIds.has(b.id) && !b.pocketed && !b.dropping);

    // 2. Ball-in-Hand optimal placement search
    let workingBalls = balls;
    let chosenPlacement: Vec2 | null = null;
    if (ballInHand && legalBalls.length > 0) {
      chosenPlacement = this.chooseBestCuePlacement(balls, legalBalls, table, kitchenOnly, profile);
      workingBalls = balls.map((b) =>
        b.id === 0 ? { ...b, x: chosenPlacement!.x, z: chosenPlacement!.z, pocketed: false, dropping: false } : b
      );
    }

    const cue = workingBalls.find((b) => b.id === 0);
    if (!cue || legalBalls.length === 0) {
      return {
        shot: { angle: 0, power: 0.4, spin: { side: 0, top: 0 } },
        cuePlacement: chosenPlacement,
        targetBallId: null,
        targetPocketId: null,
        strategy: 'safety',
        score: 0,
        thinkDuration,
      };
    }

    // 3. Evaluate all Direct Pot Shots (Legal Ball x 6 Pockets)
    const candidates: CandidateShot[] = [];
    for (const target of legalBalls) {
      for (const pocket of table.pockets) {
        const direct = this.evaluateDirectPot(
          cue,
          target,
          pocket.id,
          { x: pocket.aimX, z: pocket.aimZ },
          workingBalls,
          table,
          legalBalls,
          profile
        );
        if (direct) candidates.push(direct);

        // 4. Optional 1-Rail Bank Shots for Intermediate+
        if (profile.considerBanks) {
          const bank = this.evaluateBankPot(
            cue,
            target,
            pocket.id,
            { x: pocket.aimX, z: pocket.aimZ },
            workingBalls,
            table,
            profile
          );
          if (bank) candidates.push(bank);
        }
      }
    }

    // 5. Pick best candidate or compute a legal safety/contact shot
    let best: CandidateShot | null = null;
    if (candidates.length > 0) {
      candidates.sort((a, b) => b.score - a.score);
      // Beginners sometimes pick 2nd-best option if scores are close
      const pickIdx =
        difficulty === 'beginner' && candidates.length > 1 && this.rng.next() < 0.25 ? 1 : 0;
      best = candidates[pickIdx];
    } else {
      best = this.planSafetyOrKickShot(cue, legalBalls, workingBalls, table);
    }

    // 6. Apply difficulty-calibrated human-like execution noise
    const aimNoise = this.rng.gaussian(0, profile.aimErrorStd);
    const powerNoise = this.rng.gaussian(0, profile.powerErrorStd);

    return {
      shot: {
        angle: best.angle + aimNoise,
        power: Math.max(0.18, Math.min(0.96, best.power + powerNoise)),
        spin: {
          side: best.spinSide * profile.spinSkill,
          top: best.spinTop * profile.spinSkill,
        },
      },
      cuePlacement: chosenPlacement,
      targetBallId: best.targetBallId,
      targetPocketId: best.pocketId >= 0 ? best.pocketId : null,
      strategy: best.strategy,
      score: best.score,
      thinkDuration,
    };
  }

  private evaluateDirectPot(
    cue: BallState,
    target: BallState,
    pocketId: number,
    pocketAim: Vec2,
    allBalls: readonly BallState[],
    table: TableGeometry,
    otherLegalBalls: readonly BallState[],
    profile: DifficultyProfile
  ): CandidateShot | null {
    const toPocketX = pocketAim.x - target.x;
    const toPocketZ = pocketAim.z - target.z;
    const targetToPocketDist = Math.hypot(toPocketX, toPocketZ);
    if (targetToPocketDist < 1e-4) return null;

    const pDirX = toPocketX / targetToPocketDist;
    const pDirZ = toPocketZ / targetToPocketDist;

    // Ghost ball center sits exactly 2*R behind target ball along pocket line
    const ghostX = target.x - pDirX * (BALL_RADIUS * 2);
    const ghostZ = target.z - pDirZ * (BALL_RADIUS * 2);

    // Ensure ghost ball is inside cushions
    if (
      Math.abs(ghostX) > table.halfLength - BALL_RADIUS * 0.9 ||
      Math.abs(ghostZ) > table.halfWidth - BALL_RADIUS * 0.9
    ) {
      return null;
    }

    const toGhostX = ghostX - cue.x;
    const toGhostZ = ghostZ - cue.z;
    const cueToGhostDist = Math.hypot(toGhostX, toGhostZ);
    if (cueToGhostDist < BALL_RADIUS * 1.1) return null;

    const cDirX = toGhostX / cueToGhostDist;
    const cDirZ = toGhostZ / cueToGhostDist;

    // Cut angle alignment: 1.0 = dead straight, 0.0 = impossible 90 deg graze
    const cutCos = cDirX * pDirX + cDirZ * pDirZ;
    if (cutCos < profile.minCutCos) return null;

    // Path obstruction checks (cue -> ghost ball, and target -> pocket)
    if (
      this.isPathBlocked(
        { x: cue.x, z: cue.z },
        { x: ghostX, z: ghostZ },
        allBalls,
        cue.id,
        target.id,
        BALL_RADIUS * 1.96
      )
    ) {
      return null;
    }

    if (
      this.isPathBlocked(
        { x: target.x, z: target.z },
        pocketAim,
        allBalls,
        cue.id,
        target.id,
        BALL_RADIUS * 1.94
      )
    ) {
      return null;
    }

    // Estimate shot power cleanly from travel distance and cut angle
    const rawPower =
      0.24 +
      (cueToGhostDist * 0.16 + targetToPocketDist * 0.24) / Math.max(0.35, cutCos);
    const power = Math.max(0.24, Math.min(0.84, rawPower));

    // Scratch risk check: project cue ball tangent after contact toward pockets
    const tangentX = cDirX - cutCos * pDirX;
    const tangentZ = cDirZ - cutCos * pDirZ;
    const tLen = Math.hypot(tangentX, tangentZ);
    let scratchPenalty = 0;
    let spinTop = 0;

    if (tLen > 0.08) {
      const tx = tangentX / tLen;
      const tz = tangentZ / tLen;
      for (const p of table.pockets) {
        const px = p.x - ghostX;
        const pz = p.z - ghostZ;
        const proj = px * tx + pz * tz;
        if (proj > 0 && proj < 1.3) {
          const perp = Math.abs(px * (-tz) + pz * tx);
          if (perp < p.captureRadius * 1.15) {
            scratchPenalty += 38;
            // Skilled AI alters follow/draw to bend cue ball away from the scratch pocket!
            spinTop = cutCos > 0.7 ? -0.55 : 0.45;
          }
        }
      }
    } else if (cutCos > 0.94 && targetToPocketDist < 0.7) {
      // Dead straight shot near pocket: use gentle stun/draw so cue doesn't follow in
      spinTop = -0.35;
    }

    // Position bonus: prefer leaving cue ball near center of table / remaining legal balls
    let positionBonus = 0;
    if (otherLegalBalls.length > 1 && profile.positionWeight > 0) {
      let cx = 0;
      let cz = 0;
      let count = 0;
      for (const ob of otherLegalBalls) {
        if (ob.id === target.id) continue;
        cx += ob.x;
        cz += ob.z;
        count++;
      }
      if (count > 0) {
        cx /= count;
        cz /= count;
        const distAfter = Math.hypot(ghostX - cx, ghostZ - cz);
        positionBonus = Math.max(0, (1.2 - distAfter) * 14) * profile.positionWeight;
      }
    }

    // Compute overall quality score
    const score =
      100 * Math.pow(cutCos, 1.45) -
      cueToGhostDist * 18 -
      targetToPocketDist * 26 -
      scratchPenalty * profile.positionWeight +
      positionBonus;

    return {
      angle: Math.atan2(cDirZ, cDirX),
      power,
      spinSide: 0,
      spinTop,
      targetBallId: target.id,
      pocketId,
      score,
      strategy: 'direct_pot',
    };
  }

  private evaluateBankPot(
    cue: BallState,
    target: BallState,
    pocketId: number,
    pocketAim: Vec2,
    allBalls: readonly BallState[],
    table: TableGeometry,
    profile: DifficultyProfile
  ): CandidateShot | null {
    // Mirror pocket across top (-halfWidth) or bottom (+halfWidth) long cushion
    const bankZ = pocketAim.z > 0 ? -table.halfWidth + BALL_RADIUS : table.halfWidth - BALL_RADIUS;
    const mirroredZ = 2 * bankZ - pocketAim.z;

    const toMirrorX = pocketAim.x - target.x;
    const toMirrorZ = mirroredZ - target.z;
    const totalDist = Math.hypot(toMirrorX, toMirrorZ);
    if (totalDist < 0.3 || totalDist > 2.6) return null;

    const bDirX = toMirrorX / totalDist;
    const bDirZ = toMirrorZ / totalDist;

    // Ghost ball behind target along bank line
    const ghostX = target.x - bDirX * (BALL_RADIUS * 2);
    const ghostZ = target.z - bDirZ * (BALL_RADIUS * 2);
    const toGhostX = ghostX - cue.x;
    const toGhostZ = ghostZ - cue.z;
    const cueDist = Math.hypot(toGhostX, toGhostZ);
    if (cueDist < BALL_RADIUS * 1.2) return null;

    const cDirX = toGhostX / cueDist;
    const cDirZ = toGhostZ / cueDist;
    const cutCos = cDirX * bDirX + cDirZ * bDirZ;
    if (cutCos < Math.max(0.5, profile.minCutCos + 0.2)) return null;

    if (
      this.isPathBlocked(
        { x: cue.x, z: cue.z },
        { x: ghostX, z: ghostZ },
        allBalls,
        cue.id,
        target.id,
        BALL_RADIUS * 1.98
      )
    ) {
      return null;
    }

    // Cushion bounce point
    const tRail = (bankZ - target.z) / bDirZ;
    if (tRail <= 0) return null;
    const bounceX = target.x + bDirX * tRail;
    if (Math.abs(bounceX) > table.halfLength - 0.14) return null;

    if (
      this.isPathBlocked(
        { x: target.x, z: target.z },
        { x: bounceX, z: bankZ },
        allBalls,
        cue.id,
        target.id,
        BALL_RADIUS * 1.95
      )
    ) {
      return null;
    }

    const score = 45 * cutCos - cueDist * 16 - totalDist * 15;
    if (score < 4) return null;

    return {
      angle: Math.atan2(cDirZ, cDirX),
      power: Math.min(0.86, 0.44 + totalDist * 0.18),
      spinSide: 0,
      spinTop: 0,
      targetBallId: target.id,
      pocketId,
      score,
      strategy: 'bank_pot',
    };
  }

  private planSafetyOrKickShot(
    cue: BallState,
    legalBalls: readonly BallState[],
    allBalls: readonly BallState[],
    table: TableGeometry
  ): CandidateShot {
    // 1. Prefer a clean legal hit onto the closest unobstructed legal ball
    let bestTarget = legalBalls[0];
    let bestDist = Infinity;
    let foundDirect = false;

    for (const target of legalBalls) {
      const dist = Math.hypot(target.x - cue.x, target.z - cue.z);
      const blocked = this.isPathBlocked(
        { x: cue.x, z: cue.z },
        { x: target.x, z: target.z },
        allBalls,
        cue.id,
        target.id,
        BALL_RADIUS * 1.9
      );
      if (!blocked && (!foundDirect || dist < bestDist)) {
        foundDirect = true;
        bestDist = dist;
        bestTarget = target;
      } else if (!foundDirect && dist < bestDist) {
        bestDist = dist;
        bestTarget = target;
      }
    }

    if (foundDirect) {
      const angle = Math.atan2(bestTarget.z - cue.z, bestTarget.x - cue.x);
      return {
        angle,
        power: Math.min(0.62, Math.max(0.36, 0.34 + bestDist * 0.16)),
        spinSide: 0,
        spinTop: 0,
        targetBallId: bestTarget.id,
        pocketId: -1,
        score: 5,
        strategy: 'safety',
      };
    }

    // 2. Try a 1-rail kick shot around snookering balls onto a legal ball
    const railZs = [-table.halfWidth + BALL_RADIUS, table.halfWidth - BALL_RADIUS];
    for (const target of legalBalls) {
      for (const rz of railZs) {
        const mirZ = 2 * rz - target.z;
        const angle = Math.atan2(mirZ - cue.z, target.x - cue.x);
        const dirX = Math.cos(angle);
        const dirZ = Math.sin(angle);
        const t = (rz - cue.z) / dirZ;
        if (t <= 0) continue;
        const hitX = cue.x + dirX * t;
        if (Math.abs(hitX) > table.halfLength - 0.12) continue;

        if (
          !this.isPathBlocked(
            { x: cue.x, z: cue.z },
            { x: hitX, z: rz },
            allBalls,
            cue.id,
            target.id,
            BALL_RADIUS * 1.85
          )
        ) {
          return {
            angle,
            power: 0.62,
            spinSide: 0,
            spinTop: 0,
            targetBallId: target.id,
            pocketId: -1,
            score: 2,
            strategy: 'safety',
          };
        }
      }
    }

    // Fallback direct toward nearest legal ball
    return {
      angle: Math.atan2(bestTarget.z - cue.z, bestTarget.x - cue.x),
      power: 0.55,
      spinSide: 0,
      spinTop: 0,
      targetBallId: bestTarget.id,
      pocketId: -1,
      score: 1,
      strategy: 'safety',
    };
  }

  private chooseBestCuePlacement(
    balls: readonly BallState[],
    legalBalls: readonly BallState[],
    table: TableGeometry,
    kitchenOnly: boolean,
    profile: DifficultyProfile
  ): Vec2 {
    let bestPos: Vec2 = table.findNearestValidSpot(
      { x: HEAD_STRING_X - 0.12, z: 0 },
      [...balls],
      0,
      kitchenOnly
    );
    let bestScore = -Infinity;

    for (const target of legalBalls) {
      for (const pocket of table.pockets) {
        const dx = pocket.aimX - target.x;
        const dz = pocket.aimZ - target.z;
        const dist = Math.hypot(dx, dz);
        if (dist < 0.05) continue;
        const nx = dx / dist;
        const nz = dz / dist;

        // Place cue ball straight behind target at comfortable 0.35m - 0.55m standoff
        for (const standoff of [0.32, 0.50, 0.72]) {
          const candidate: Vec2 = {
            x: target.x - nx * standoff,
            z: target.z - nz * standoff,
          };
          if (!table.isValidPlacement(candidate, [...balls], 0, kitchenOnly)) continue;
          if (
            this.isPathBlocked(
              candidate,
              { x: target.x - nx * BALL_RADIUS * 2, z: target.z - nz * BALL_RADIUS * 2 },
              balls,
              0,
              target.id,
              BALL_RADIUS * 1.98
            )
          ) {
            continue;
          }
          if (
            this.isPathBlocked(
              { x: target.x, z: target.z },
              { x: pocket.aimX, z: pocket.aimZ },
              balls,
              0,
              target.id,
              BALL_RADIUS * 1.96
            )
          ) {
            continue;
          }

          const score = 120 - dist * 35 - standoff * 12 + profile.positionWeight * 5;
          if (score > bestScore) {
            bestScore = score;
            bestPos = candidate;
          }
        }
      }
    }

    return bestPos;
  }

  private findApexBall(balls: readonly BallState[]): BallState | null {
    let apex: BallState | null = null;
    let minX = Infinity;
    for (const b of balls) {
      if (b.id === 0 || b.pocketed || b.dropping) continue;
      if (b.x < minX) {
        minX = b.x;
        apex = b;
      }
    }
    return apex;
  }

  private isPathBlocked(
    start: Vec2,
    end: Vec2,
    balls: readonly BallState[],
    ignoreA: number,
    ignoreB: number,
    clearanceRadius: number
  ): boolean {
    const segX = end.x - start.x;
    const segZ = end.z - start.z;
    const segLenSq = segX * segX + segZ * segZ;
    if (segLenSq < 1e-8) return false;
    const clearSq = clearanceRadius * clearanceRadius;

    for (const b of balls) {
      if (b.id === ignoreA || b.id === ignoreB || b.pocketed || b.dropping) continue;
      const t = ((b.x - start.x) * segX + (b.z - start.z) * segZ) / segLenSq;
      if (t <= 0.02 || t >= 0.98) continue;
      const closestX = start.x + segX * t;
      const closestZ = start.z + segZ * t;
      const dx = b.x - closestX;
      const dz = b.z - closestZ;
      if (dx * dx + dz * dz < clearSq) {
        return true;
      }
    }
    return false;
  }
}
