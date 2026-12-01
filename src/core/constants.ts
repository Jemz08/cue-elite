import type { BallGroup, BallId } from './types';

/** Official WPA 9-foot regulation pool table dimensions in meters */
export const TABLE_PLAY_LENGTH = 2.54;
export const TABLE_PLAY_WIDTH = 1.27;
export const TABLE_HALF_LENGTH = TABLE_PLAY_LENGTH / 2; // 1.27m
export const TABLE_HALF_WIDTH = TABLE_PLAY_WIDTH / 2;   // 0.635m

/** Official 2.25-inch (57.15mm) phenolic pool ball */
export const BALL_DIAMETER = 0.05715;
export const BALL_RADIUS = BALL_DIAMETER / 2; // 0.028575m
export const BALL_MASS = 0.17; // kg

/** Table landmarks */
export const HEAD_STRING_X = -TABLE_HALF_LENGTH * 0.5; // -0.635m (kitchen line)
export const FOOT_SPOT_X = TABLE_HALF_LENGTH * 0.5;    // +0.635m (rack apex)
export const TABLE_SURFACE_Y = 0;
export const CUSHION_HEIGHT = 0.037; // 63.5% of ball diameter (nose height)

/** Pocket geometry constants (calibrated to real carved holes — zero magnetic suction) */
export const CORNER_POCKET_HOLE_RADIUS = 0.067;
export const SIDE_POCKET_HOLE_RADIUS = 0.063;
export const CORNER_POCKET_CAPTURE_RADIUS = 0.059;
export const SIDE_POCKET_CAPTURE_RADIUS = 0.055;
export const CORNER_POCKET_GAP = 0.092;
export const SIDE_POCKET_GAP = 0.071;
export const JAW_KNUCKLE_RADIUS = 0.015;

/** Physics simulation timing */
export const PHYSICS_HZ = 240;
export const PHYSICS_FIXED_DT = 1 / PHYSICS_HZ;
export const MAX_ACCUMULATOR_DT = 0.05; // Prevent spiral of death on Android hitch
export const GRAVITY = 9.81;

/** Standard ball visual colors (tournament Aramith Pro-Cup inspired) */
export const BALL_COLORS: Record<BallId, { primary: string; stripe: boolean; name: string }> = {
  0: { primary: '#F5F2EA', stripe: false, name: 'Cue Ball' },
  1: { primary: '#E8B828', stripe: false, name: '1 Solid' },
  2: { primary: '#1E56A8', stripe: false, name: '2 Solid' },
  3: { primary: '#C62B2B', stripe: false, name: '3 Solid' },
  4: { primary: '#56297F', stripe: false, name: '4 Solid' },
  5: { primary: '#DC611C', stripe: false, name: '5 Solid' },
  6: { primary: '#1A6B41', stripe: false, name: '6 Solid' },
  7: { primary: '#7A2029', stripe: false, name: '7 Solid' },
  8: { primary: '#17171A', stripe: false, name: '8 Ball' },
  9: { primary: '#E8B828', stripe: true, name: '9 Stripe' },
  10: { primary: '#1E56A8', stripe: true, name: '10 Stripe' },
  11: { primary: '#C62B2B', stripe: true, name: '11 Stripe' },
  12: { primary: '#56297F', stripe: true, name: '12 Stripe' },
  13: { primary: '#DC611C', stripe: true, name: '13 Stripe' },
  14: { primary: '#1A6B41', stripe: true, name: '14 Stripe' },
  15: { primary: '#7A2029', stripe: true, name: '15 Stripe' },
};

export function getBallGroup(id: BallId): BallGroup | null {
  if (id >= 1 && id <= 7) return 'solid';
  if (id >= 9 && id <= 15) return 'stripe';
  return null;
}

export const SAVE_VERSION = 1;
export const MAX_CUE_LEVEL = 5;
