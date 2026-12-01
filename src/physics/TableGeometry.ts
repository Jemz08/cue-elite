import {
  BALL_RADIUS,
  CORNER_POCKET_CAPTURE_RADIUS,
  CORNER_POCKET_GAP,
  HEAD_STRING_X,
  JAW_KNUCKLE_RADIUS,
  SIDE_POCKET_CAPTURE_RADIUS,
  TABLE_HALF_LENGTH,
  TABLE_HALF_WIDTH,
} from '../core/constants';
import type { BallState, Vec2 } from '../core/types';

export interface PocketDef {
  id: number;
  name: string;
  kind: 'corner' | 'side';
  x: number;
  z: number;
  /** Center of drop cup */
  dropX: number;
  dropZ: number;
  /** Radius at which the ball begins falling into pocket */
  captureRadius: number;
  /** Aim target point slightly inside pocket mouth for AI & guidelines */
  aimX: number;
  aimZ: number;
}

export interface CushionSegment {
  id: string;
  axis: 'x' | 'z';
  /** Plane position along the normal axis */
  plane: number;
  /** Inward normal pointing into playing surface */
  nx: number;
  nz: number;
  /** Span along the tangent axis */
  minSpan: number;
  maxSpan: number;
}

export interface JawKnuckle {
  x: number;
  z: number;
  radius: number;
}

export const SIDE_GAP = 0.080;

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

    // 6 Regulation pockets (4 corners + 2 sides)
    this.pockets = [
      {
        id: 0,
        name: 'Top-Left Corner',
        kind: 'corner',
        x: -hl - 0.008,
        z: -hw - 0.008,
        dropX: -hl - 0.025,
        dropZ: -hw - 0.025,
        captureRadius: CORNER_POCKET_CAPTURE_RADIUS,
        aimX: -hl + 0.015,
        aimZ: -hw + 0.015,
      },
      {
        id: 1,
        name: 'Top Side',
        kind: 'side',
        x: 0,
        z: -hw - 0.022,
        dropX: 0,
        dropZ: -hw - 0.045,
        captureRadius: SIDE_POCKET_CAPTURE_RADIUS,
        aimX: 0,
        aimZ: -hw + 0.005,
      },
      {
        id: 2,
        name: 'Top-Right Corner',
        kind: 'corner',
        x: hl + 0.008,
        z: -hw - 0.008,
        dropX: hl + 0.025,
        dropZ: -hw - 0.025,
        captureRadius: CORNER_POCKET_CAPTURE_RADIUS,
        aimX: hl - 0.015,
        aimZ: -hw + 0.015,
      },
      {
        id: 3,
        name: 'Bottom-Left Corner',
        kind: 'corner',
        x: -hl - 0.008,
        z: hw + 0.008,
        dropX: -hl - 0.025,
        dropZ: hw + 0.025,
        captureRadius: CORNER_POCKET_CAPTURE_RADIUS,
        aimX: -hl + 0.015,
        aimZ: hw - 0.015,
      },
      {
        id: 4,
        name: 'Bottom Side',
        kind: 'side',
        x: 0,
        z: hw + 0.022,
        dropX: 0,
        dropZ: hw + 0.045,
        captureRadius: SIDE_POCKET_CAPTURE_RADIUS,
        aimX: 0,
        aimZ: hw - 0.005,
      },
      {
        id: 5,
        name: 'Bottom-Right Corner',
        kind: 'corner',
        x: hl + 0.008,
        z: hw + 0.008,
        dropX: hl + 0.025,
        dropZ: hw + 0.025,
        captureRadius: CORNER_POCKET_CAPTURE_RADIUS,
        aimX: hl - 0.015,
        aimZ: hw - 0.015,
      },
    ];

    // 6 Trimmed straight cushion segments
    this.cushions = [
      // Left short rail (x = -hl, inward normal +X)
      { id: 'left', axis: 'x', plane: -hl, nx: 1, nz: 0, minSpan: -hw + cg, maxSpan: hw - cg },
      // Right short rail (x = +hl, inward normal -X)
      { id: 'right', axis: 'x', plane: hl, nx: -1, nz: 0, minSpan: -hw + cg, maxSpan: hw - cg },
      // Top-left long rail (z = -hw, inward normal +Z)
      { id: 'top_left', axis: 'z', plane: -hw, nx: 0, nz: 1, minSpan: -hl + cg, maxSpan: -sg },
      // Top-right long rail (z = -hw, inward normal +Z)
      { id: 'top_right', axis: 'z', plane: -hw, nx: 0, nz: 1, minSpan: sg, maxSpan: hl - cg },
      // Bottom-left long rail (z = +hw, inward normal -Z)
      { id: 'bottom_left', axis: 'z', plane: hw, nx: 0, nz: -1, minSpan: -hl + cg, maxSpan: -sg },
      // Bottom-right long rail (z = +hw, inward normal -Z)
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

  /** Clamp a proposed cue-ball placement inside legal table (or kitchen) bounds */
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

  /** Validate whether a ball position overlaps any active object ball or pocket mouth */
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
      if (dx * dx + dz * dz < (p.captureRadius + radius * 0.5) ** 2) return false;
    }

    return true;
  }

  /** Find nearest legal spot around a desired position (used for respotting 8-ball or cue ball) */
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

    // Spiral outward search in small increments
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
