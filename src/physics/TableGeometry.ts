import {
  BALL_RADIUS,
  CORNER_POCKET_CAPTURE_RADIUS,
  CORNER_POCKET_GAP,
  CORNER_POCKET_HOLE_RADIUS,
  HEAD_STRING_X,
  JAW_KNUCKLE_RADIUS,
  SIDE_POCKET_CAPTURE_RADIUS,
  SIDE_POCKET_GAP,
  SIDE_POCKET_HOLE_RADIUS,
  TABLE_HALF_LENGTH,
  TABLE_HALF_WIDTH,
} from '../core/constants';
import type { BallState, Vec2 } from '../core/types';

export interface PocketDef {
  id: number;
  name: string;
  kind: 'corner' | 'side';
  /** Exact center of the carved circular pocket opening (x, z) */
  x: number;
  z: number;
  /** Center of drop cup (aligned identically with the carved opening) */
  dropX: number;
  dropZ: number;
  /** Visual circular cutout radius in the slate/felt */
  holeRadius: number;
  /** Radius at which the ball's center of gravity tips over the rim into the hole */
  captureRadius: number;
  /** Target point slightly inside pocket throat for AI aiming */
  aimX: number;
  aimZ: number;
}

export interface CushionSegment {
  id: string;
  axis: 'x' | 'z';
  plane: number;
  nx: number;
  nz: number;
  minSpan: number;
  maxSpan: number;
}

export interface JawKnuckle {
  x: number;
  z: number;
  radius: number;
}

export const SIDE_GAP = SIDE_POCKET_GAP;

export class TableGeometry {
  readonly halfLength = TABLE_HALF_LENGTH;
  readonly halfWidth = TABLE_HALF_WIDTH;
  readonly pockets: PocketDef[];
  readonly cushions: CushionSegment[];
  readonly knuckles: JawKnuckle[];

  constructor() {
    const hl = this.halfLength;
    const hw = this.halfWidth;
    const cg = CORNER_POCKET_GAP;
    const sg = SIDE_GAP;
    const kr = JAW_KNUCKLE_RADIUS;

    // 6 Regulation pockets — capture center matches the physical hole center so balls NEVER get sucked from outside!
    const cornerOffset = 0.022;
    const sideOffset = 0.043;

    this.pockets = [
      {
        id: 0,
        name: 'Top-Left Corner',
        kind: 'corner',
        x: -hl - cornerOffset,
        z: -hw - cornerOffset,
        dropX: -hl - cornerOffset,
        dropZ: -hw - cornerOffset,
        holeRadius: CORNER_POCKET_HOLE_RADIUS,
        captureRadius: CORNER_POCKET_CAPTURE_RADIUS,
        aimX: -hl + 0.008,
        aimZ: -hw + 0.008,
      },
      {
        id: 1,
        name: 'Top Side',
        kind: 'side',
        x: 0,
        z: -hw - sideOffset,
        dropX: 0,
        dropZ: -hw - sideOffset,
        holeRadius: SIDE_POCKET_HOLE_RADIUS,
        captureRadius: SIDE_POCKET_CAPTURE_RADIUS,
        aimX: 0,
        aimZ: -hw - 0.006,
      },
      {
        id: 2,
        name: 'Top-Right Corner',
        kind: 'corner',
        x: hl + cornerOffset,
        z: -hw - cornerOffset,
        dropX: hl + cornerOffset,
        dropZ: -hw - cornerOffset,
        holeRadius: CORNER_POCKET_HOLE_RADIUS,
        captureRadius: CORNER_POCKET_CAPTURE_RADIUS,
        aimX: hl - 0.008,
        aimZ: -hw + 0.008,
      },
      {
        id: 3,
        name: 'Bottom-Left Corner',
        kind: 'corner',
        x: -hl - cornerOffset,
        z: hw + cornerOffset,
        dropX: -hl - cornerOffset,
        dropZ: hw + cornerOffset,
        holeRadius: CORNER_POCKET_HOLE_RADIUS,
        captureRadius: CORNER_POCKET_CAPTURE_RADIUS,
        aimX: -hl + 0.008,
        aimZ: hw - 0.008,
      },
      {
        id: 4,
        name: 'Bottom Side',
        kind: 'side',
        x: 0,
        z: hw + sideOffset,
        dropX: 0,
        dropZ: hw + sideOffset,
        holeRadius: SIDE_POCKET_HOLE_RADIUS,
        captureRadius: SIDE_POCKET_CAPTURE_RADIUS,
        aimX: 0,
        aimZ: hw + 0.006,
      },
      {
        id: 5,
        name: 'Bottom-Right Corner',
        kind: 'corner',
        x: hl + cornerOffset,
        z: hw + cornerOffset,
        dropX: hl + cornerOffset,
        dropZ: hw + cornerOffset,
        holeRadius: CORNER_POCKET_HOLE_RADIUS,
        captureRadius: CORNER_POCKET_CAPTURE_RADIUS,
        aimX: hl - 0.008,
        aimZ: hw - 0.008,
      },
    ];

    // 6 Trimmed straight cushion segments
    this.cushions = [
      { id: 'left', axis: 'x', plane: -hl, nx: 1, nz: 0, minSpan: -hw + cg, maxSpan: hw - cg },
      { id: 'right', axis: 'x', plane: hl, nx: -1, nz: 0, minSpan: -hw + cg, maxSpan: hw - cg },
      { id: 'top_left', axis: 'z', plane: -hw, nx: 0, nz: 1, minSpan: -hl + cg, maxSpan: -sg },
      { id: 'top_right', axis: 'z', plane: -hw, nx: 0, nz: 1, minSpan: sg, maxSpan: hl - cg },
      { id: 'bottom_left', axis: 'z', plane: hw, nx: 0, nz: -1, minSpan: -hl + cg, maxSpan: -sg },
      { id: 'bottom_right', axis: 'z', plane: hw, nx: 0, nz: -1, minSpan: sg, maxSpan: hl - cg },
    ];

    // 12 C1-tangent circular jaw knuckles capping every cushion segment cleanly
    this.knuckles = [
      // Left rail caps
      { x: -hl - kr, z: -hw + cg, radius: kr },
      { x: -hl - kr, z: hw - cg, radius: kr },
      // Right rail caps
      { x: hl + kr, z: -hw + cg, radius: kr },
      { x: hl + kr, z: hw - cg, radius: kr },
      // Top-left rail caps
      { x: -hl + cg, z: -hw - kr, radius: kr },
      { x: -sg, z: -hw - kr, radius: kr },
      // Top-right rail caps
      { x: sg, z: -hw - kr, radius: kr },
      { x: hl - cg, z: -hw - kr, radius: kr },
      // Bottom-left rail caps
      { x: -hl + cg, z: hw + kr, radius: kr },
      { x: -sg, z: hw + kr, radius: kr },
      // Bottom-right rail caps
      { x: sg, z: hw + kr, radius: kr },
      { x: hl - cg, z: hw + kr, radius: kr },
    ];
  }

  clampPlacement(pos: Vec2, kitchenOnly: boolean, radius = BALL_RADIUS): Vec2 {
    const margin = radius + 0.004;
    const minX = -this.halfLength + margin;
    const maxX = kitchenOnly ? HEAD_STRING_X - margin : this.halfLength - margin;
    const minZ = -this.halfWidth + margin;
    const maxZ = this.halfWidth - margin;

    return {
      x: Math.max(minX, Math.min(maxX, pos.x)),
      z: Math.max(minZ, Math.min(maxZ, pos.z)),
    };
  }

  isValidPlacement(
    pos: Vec2,
    balls: BallState[],
    ignoreBallId: number,
    kitchenOnly: boolean,
    radius = BALL_RADIUS
  ): boolean {
    const clamped = this.clampPlacement(pos, kitchenOnly, radius);
    if (Math.hypot(clamped.x - pos.x, clamped.z - pos.z) > 0.002) {
      return false;
    }

    const minDistSq = (radius * 2 + 0.002) ** 2;
    for (const b of balls) {
      if (b.id === ignoreBallId || b.pocketed || b.dropping) continue;
      const dx = b.x - pos.x;
      const dz = b.z - pos.z;
      if (dx * dx + dz * dz < minDistSq) return false;
    }

    for (const p of this.pockets) {
      const dx = p.x - pos.x;
      const dz = p.z - pos.z;
      if (dx * dx + dz * dz < (p.captureRadius + radius * 0.6) ** 2) return false;
    }

    return true;
  }

  findNearestValidSpot(
    desired: Vec2,
    balls: BallState[],
    ignoreBallId: number,
    kitchenOnly: boolean,
    radius = BALL_RADIUS
  ): Vec2 {
    const base = this.clampPlacement(desired, kitchenOnly, radius);
    if (this.isValidPlacement(base, balls, ignoreBallId, kitchenOnly, radius)) {
      return base;
    }

    const stepR = radius * 0.5;
    for (let ring = 1; ring <= 24; ring++) {
      const r = ring * stepR;
      const samples = 12 + ring * 4;
      for (let i = 0; i < samples; i++) {
        const angle = (i / samples) * Math.PI * 2;
        const candidate = this.clampPlacement(
          { x: base.x + Math.cos(angle) * r, z: base.z + Math.sin(angle) * r },
          kitchenOnly,
          radius
        );
        if (this.isValidPlacement(candidate, balls, ignoreBallId, kitchenOnly, radius)) {
          return candidate;
        }
      }
    }
    return base;
  }
}
