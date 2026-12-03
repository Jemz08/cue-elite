import React, { useId, useMemo, useRef, useState } from 'react';
import {
  Camera,
  Check,
  Compass,
  Crosshair,
  Eye,
  Film,
  Hand,
  Maximize2,
  Minimize2,
  RefreshCw,
  RotateCcw,
  Settings,
  Sparkles,
  Undo2,
  X,
} from 'lucide-react';
import { CUES_CATALOG, getCueDef } from '../catalog/CuesCatalog';
import type {
  AIDifficulty,
  AimWheelPosition,
  BallGroup,
  BallId,
  BallState,
  GameMode,
  MatchState,
  SpinInput,
} from '../core/types';
import type { MatchRewardResult } from '../progression/ProgressionSystem';
import { getLowestRemainingBallId } from '../rules/RotationRules';
import { RealBallIcon } from './RealBallIcon';

export type PlayCameraSelection = 'AIM' | 'TOP_VIEW' | 'FREE_VIEW';

interface GameHUDProps {
  matchState: MatchState;
  balls: readonly BallState[];
  pocketedOrder: readonly BallId[];
  playerLevel: number;
  equippedCueId: string;
  unlockedCues: readonly string[];
  spin: SpinInput;
  fineAim: boolean;
  cameraSelection: PlayCameraSelection;
  aimWheelPosition: AimWheelPosition;
  isFullscreen: boolean;
  canReplay: boolean;
  callout: { title: string; subtitle?: string; tone: 'neutral' | 'positive' | 'foul' } | null;
  lastReward: MatchRewardResult | null;
  hasNextTournamentRound: boolean;
  onPullPowerChange: (power01: number) => void;
  onReleaseShot: () => void;
  onSpinChange: (spin: SpinInput) => void;
  onWheelRotateAim: (deltaRadians: number) => void;
  onToggleFineAim: () => void;
  onSelectCameraMode: (mode: PlayCameraSelection) => void;
  onQuickEquipCue: (cueId: string) => void;
  onOpenSettings: () => void;
  onResetCamera: () => void;
  onToggleLandscapeFullscreen: () => void;
  onReplayLastShot: () => void;
  onConfirmPlacement: () => void;
  onPracticePlaceBall: () => void;
  onPracticeRepeat: () => void;
  onRematch: () => void;
  onReturnMenu: () => void;
  onContinueTournament: () => void;
}

const SOLID_IDS: BallId[] = [1, 2, 3, 4, 5, 6, 7];
const STRIPE_IDS: BallId[] = [9, 10, 11, 12, 13, 14, 15];
const ROTATION_LEFT_IDS: BallId[] = [1, 2, 3, 4, 5];
const ROTATION_RIGHT_9_IDS: BallId[] = [6, 7, 8, 9];
const ROTATION_RIGHT_10_IDS: BallId[] = [6, 7, 8, 9, 10];
const AIM_WHEEL_PITCH_PX = 28;

function hapticTap(ms: number): void {
  try {
    if (typeof navigator !== 'undefined' && 'vibrate' in navigator) {
      navigator.vibrate(ms);
    }
  } catch {
    // Graceful no-op when unsupported
  }
}

/** Apple Fluid Interfaces exact rubber-band boundary curve */
function rubberband(overshoot: number, dimension: number, constant = 0.55): number {
  return (overshoot * dimension * constant) / (dimension + constant * Math.abs(overshoot));
}

function getStakesLabel(mode: GameMode, difficulty: AIDifficulty, tournamentRound?: number): string {
  if (mode === 'practice') return 'FREE';
  if (mode === 'tournament') {
    if (tournamentRound === 1) return 'QF';
    if (tournamentRound === 2) return 'SF';
    if (tournamentRound === 3) return 'FINAL';
    return 'CUP';
  }
  switch (difficulty) {
    case 'beginner':
      return '500';
    case 'intermediate':
      return '1.5K';
    case 'advanced':
      return '5K';
    case 'expert':
      return '25K';
  }
}

function getOpponentLevel(difficulty: AIDifficulty): number {
  switch (difficulty) {
    case 'beginner':
      return 12;
    case 'intermediate':
      return 34;
    case 'advanced':
      return 68;
    case 'expert':
      return 94;
  }
}

function getInitials(name: string): string {
  const trimmed = name.trim();
  if (!trimmed) return 'P1';
  const parts = trimmed.split(/\s+/);
  if (parts.length >= 2) {
    return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
  }
  return trimmed.slice(0, 2).toUpperCase();
}

const StarLevelBadge: React.FC<{ level: number; variant: 'player' | 'opponent' }> = ({
  level,
  variant,
}) => {
  const fill = variant === 'player' ? '#76d926' : '#c9232c';
  const stroke = variant === 'player' ? '#1c4d08' : '#520b0f';
  return (
    <div className={`arena-star-badge ${variant}`} aria-label={`Level ${level}`}>
      <svg viewBox="0 0 36 36" width="28" height="28" aria-hidden="true">
        <path
          d="M18 2.2 L22.6 11.4 L32.8 12.9 L25.4 20.1 L27.1 30.2 L18 25.4 L8.9 30.2 L10.6 20.1 L3.2 12.9 L13.4 11.4 Z"
          fill={fill}
          stroke={stroke}
          strokeWidth="2.4"
          strokeLinejoin="round"
        />
      </svg>
      <span className="arena-star-num mono">{level}</span>
    </div>
  );
};

const CoinStackIcon: React.FC = () => (
  <svg viewBox="0 0 42 28" width="32" height="21" aria-hidden="true" className="arena-coins-svg">
    <ellipse cx="14" cy="21" rx="7.5" ry="3.2" fill="#b4690e" stroke="#422006" strokeWidth="1.2" />
    <ellipse cx="14" cy="17.5" rx="7.5" ry="3.2" fill="#eab308" stroke="#422006" strokeWidth="1.2" />
    <ellipse cx="14" cy="14" rx="7.5" ry="3.2" fill="#facc15" stroke="#422006" strokeWidth="1.2" />
    <ellipse cx="14" cy="10.5" rx="7.5" ry="3.2" fill="#fde047" stroke="#422006" strokeWidth="1.2" />
    <ellipse cx="27" cy="21.5" rx="7.5" ry="3.2" fill="#b4690e" stroke="#422006" strokeWidth="1.2" />
    <ellipse cx="27" cy="18" rx="7.5" ry="3.2" fill="#d97706" stroke="#422006" strokeWidth="1.2" />
    <ellipse cx="27" cy="14.5" rx="7.5" ry="3.2" fill="#eab308" stroke="#422006" strokeWidth="1.2" />
    <ellipse cx="27" cy="11" rx="7.5" ry="3.2" fill="#facc15" stroke="#422006" strokeWidth="1.2" />
    <ellipse cx="27" cy="7.5" rx="7.5" ry="3.2" fill="#fef08a" stroke="#422006" strokeWidth="1.2" />
    <circle cx="20.5" cy="18.5" r="6.4" fill="#facc15" stroke="#422006" strokeWidth="1.3" />
    <circle cx="20.5" cy="18.5" r="4.1" fill="none" stroke="#b45309" strokeWidth="1" />
  </svg>
);

const CrossedCuesIcon: React.FC = () => (
  <svg viewBox="0 0 36 36" width="28" height="28" aria-hidden="true">
    <g transform="rotate(-38 18 18)">
      <rect x="16.2" y="3" width="3.6" height="30" rx="1.6" fill="#f5e6c8" stroke="#0c192c" strokeWidth="1.1" />
      <rect x="16.2" y="18" width="3.6" height="15" rx="1.4" fill="#7c2d12" />
      <rect x="16.2" y="3" width="3.6" height="3.2" rx="1" fill="#38bdf8" />
    </g>
    <g transform="rotate(-12 18 18)">
      <rect x="16.2" y="3" width="3.6" height="30" rx="1.6" fill="#fef3c7" stroke="#0c192c" strokeWidth="1.1" />
      <rect x="16.2" y="17" width="3.6" height="16" rx="1.4" fill="#1e293b" />
      <rect x="16.2" y="3" width="3.6" height="3.2" rx="1" fill="#f59e0b" />
    </g>
    <g transform="rotate(24 18 18)">
      <rect x="16.2" y="3" width="3.6" height="30" rx="1.6" fill="#fde68a" stroke="#0c192c" strokeWidth="1.1" />
      <rect x="16.2" y="19" width="3.6" height="14" rx="1.4" fill="#b91c1c" />
      <rect x="16.2" y="3" width="3.6" height="3.2" rx="1" fill="#38bdf8" />
    </g>
  </svg>
);

/**
 * Full-length 3D tapered pool cue stick spanning the entire shooting bar track
 * (matching reference hardware: rounded ivory tip, glossy black-silver ferrule band,
 * smoothly tapered cylindrical wood shaft, decorative collar ring, and equipped cue butt).
 */
const FullCueStickSVG: React.FC<{
  cueId: string;
  accentColor: string;
  primaryColor: string;
}> = React.memo(({ cueId, accentColor, primaryColor }) => {
  const uid = useId().replace(/:/g, '');
  const shaftId = `cue-shaft-${uid}`;
  const tipId = `cue-tip-${uid}`;
  const bandId = `cue-band-${uid}`;
  const buttShadeId = `cue-butt-shade-${uid}`;
  const isGlitch = cueId === 'glitch_monarch';

  if (isGlitch) {
    return (
      <svg
        viewBox="0 0 26 260"
        preserveAspectRatio="none"
        className="arena-full-cue-svg"
        aria-hidden="true"
      >
        <defs>
          <linearGradient id={shaftId} x1="0%" y1="0%" x2="100%" y2="0%">
            <stop offset="0%" stopColor="#070514" />
            <stop offset="22%" stopColor="#1d1848" />
            <stop offset="46%" stopColor="#38bdf8" stopOpacity="0.88" />
            <stop offset="68%" stopColor="#261447" />
            <stop offset="86%" stopColor="#d946ef" stopOpacity="0.8" />
            <stop offset="100%" stopColor="#070514" />
          </linearGradient>
          <linearGradient id={tipId} x1="0%" y1="0%" x2="100%" y2="0%">
            <stop offset="0%" stopColor="#0891b2" />
            <stop offset="45%" stopColor="#a5f3fc" />
            <stop offset="100%" stopColor="#00e5ff" />
          </linearGradient>
          <linearGradient id={buttShadeId} x1="0%" y1="0%" x2="0%" y2="100%">
            <stop offset="0%" stopColor="#00e5ff" />
            <stop offset="50%" stopColor="#a855f7" />
            <stop offset="100%" stopColor="#ec4899" />
          </linearGradient>
        </defs>

        {/* Glowing electric-cyan tip + frosted pearl ferrule */}
        <path
          d="M 8.6 9.5 L 8.6 5.0 Q 8.6 2.0 13 2.0 Q 17.4 2.0 17.4 5.0 L 17.4 9.5 Z"
          fill={`url(#${tipId})`}
        />
        <polygon points="8.5,9.5 17.5,9.5 17.7,16.5 8.3,16.5" fill="#e0fbff" />
        <line x1="8.2" y1="18.5" x2="17.8" y2="18.5" stroke="#00e5ff" strokeWidth="1.2" />
        <line x1="8.1" y1="21.0" x2="17.9" y2="21.0" stroke="#e0fbff" strokeWidth="0.9" />

        {/* Solid obsidian-indigo crystal core shaft + refractive glass edge highlights */}
        <polygon points="8.2,21.5 17.8,21.5 21.6,257 4.4,257" fill={`url(#${shaftId})`} />

        {/* Spiraling cyan-magenta holographic ribbon */}
        <path
          d="M 8.2 38 Q 18.8 54 7.8 78 Q 19.2 98 7.0 124 Q 20.0 148 6.4 176 Q 21.0 202 5.4 232"
          fill="none"
          stroke={`url(#${buttShadeId})`}
          strokeWidth="1.7"
          opacity="0.92"
        />

        {/* Tilted holographic halo ring */}
        <ellipse
          cx="13"
          cy="148"
          rx="11.2"
          ry="3.6"
          transform="rotate(-16 13 148)"
          fill="none"
          stroke="#00f2ff"
          strokeWidth="1.6"
          opacity="0.92"
        />

        {/* Crisp digital glitch pixel shards */}
        <rect x="2.2" y="56" width="4.4" height="2.2" fill="#00f5ff" opacity="0.95" />
        <rect x="19.0" y="92" width="4.6" height="2.0" fill="#ec4899" opacity="0.95" />
        <rect x="1.8" y="138" width="4.8" height="2.4" fill="#38bdf8" opacity="0.92" />
        <rect x="19.6" y="162" width="4.2" height="2.2" fill="#d946ef" opacity="0.92" />
        <rect x="2.4" y="218" width="4.2" height="2.0" fill="#00f5ff" opacity="0.92" />

        {/* Luminous 3-point Crown emblem on faceted butt */}
        <path
          d="M 8.2 238 L 7.0 229 L 10.6 233 L 13 226.5 L 15.4 233 L 19.0 229 L 17.8 238 Z"
          fill="none"
          stroke="#ffffff"
          strokeWidth="1.35"
          strokeLinejoin="round"
        />
        <line x1="8.4" y1="241" x2="17.6" y2="241" stroke="#f0abfc" strokeWidth="1.4" />

        {/* Translucent outer crystal edge specular highlights */}
        <line x1="9.6" y1="16" x2="7.2" y2="255" stroke="rgba(165,243,252,0.48)" strokeWidth="1.0" />
        <line x1="16.4" y1="16" x2="18.8" y2="255" stroke="rgba(232,121,249,0.42)" strokeWidth="0.9" />
      </svg>
    );
  }

  if (cueId === 'golden_emperor') {
    return (
      <svg
        viewBox="0 0 26 260"
        preserveAspectRatio="none"
        className="arena-full-cue-svg"
        aria-hidden="true"
      >
        <defs>
          <linearGradient id={shaftId} x1="0%" y1="0%" x2="100%" y2="0%">
            <stop offset="0%" stopColor="#050608" />
            <stop offset="32%" stopColor="#23262f" />
            <stop offset="50%" stopColor="#3b3e48" />
            <stop offset="72%" stopColor="#14161c" />
            <stop offset="100%" stopColor="#040507" />
          </linearGradient>
          <linearGradient id={tipId} x1="0%" y1="0%" x2="100%" y2="0%">
            <stop offset="0%" stopColor="#d6ccb6" />
            <stop offset="45%" stopColor="#fffdf7" />
            <stop offset="100%" stopColor="#cfc4ac" />
          </linearGradient>
          <linearGradient id={buttShadeId} x1="0%" y1="0%" x2="100%" y2="0%">
            <stop offset="0%" stopColor="#b8831f" />
            <stop offset="45%" stopColor="#ffea9c" />
            <stop offset="100%" stopColor="#9c6a12" />
          </linearGradient>
        </defs>

        {/* Cream-ivory tip + pearl ferrule + twin brushed gold collars */}
        <path
          d="M 8.6 9.5 L 8.6 5.0 Q 8.6 2.0 13 2.0 Q 17.4 2.0 17.4 5.0 L 17.4 9.5 Z"
          fill={`url(#${tipId})`}
        />
        <polygon points="8.5,9.5 17.5,9.5 17.7,16.5 8.3,16.5" fill="#faf6ee" />
        <line x1="8.2" y1="18.2" x2="17.8" y2="18.2" stroke="#f5c451" strokeWidth="1.5" />
        <line x1="8.1" y1="21.0" x2="17.9" y2="21.0" stroke="#ffe591" strokeWidth="1.1" />

        {/* Mirror-polished black metallic shaft */}
        <polygon points="8.2,21.5 17.8,21.5 21.6,257 4.4,257" fill={`url(#${shaftId})`} />

        {/* Gold diamond filigree lattice hints */}
        <path
          d="M 13 42 L 16 56 L 13 70 L 10 56 Z M 13 96 L 16.5 112 L 13 128 L 9.5 112 Z M 13 156 L 17 174 L 13 192 L 9 174 Z"
          fill="none"
          stroke="#d9a63a"
          strokeWidth="0.9"
          opacity="0.72"
        />

        {/* Living coiled ivory-and-gold 3D serpent wrapping shaft */}
        <path
          d="M 15.5 34 Q 21.5 46 6.5 64 Q 21.5 82 6.0 104 Q 22.0 126 5.5 152 Q 22.0 178 6.5 204 Q 19.5 220 12.5 230"
          fill="none"
          stroke="#f5c451"
          strokeWidth="3.6"
          strokeLinecap="round"
        />
        <path
          d="M 15.5 34 Q 21.5 46 6.5 64 Q 21.5 82 6.0 104 Q 22.0 126 5.5 152 Q 22.0 178 6.5 204 Q 19.5 220 12.5 230"
          fill="none"
          stroke="#faf6ed"
          strokeWidth="2.1"
          strokeLinecap="round"
        />

        {/* Sculpted dragon-serpent head & glowing amber eye */}
        <polygon points="10.2,30 16.5,27 19.8,34 14.5,39 9.5,36" fill="#faf6ed" stroke="#e2ae36" strokeWidth="0.8" />
        <line x1="10.5" y1="30" x2="6.5" y2="24" stroke="#f5c451" strokeWidth="1.3" strokeLinecap="round" />
        <circle cx="15.2" cy="32.8" r="1.2" fill="#ffaa00" />

        {/* Glowing Imperial Golden Crown & double gold butt cap rings */}
        <path
          d="M 8.2 246 L 7.0 237 L 10.6 241 L 13 234.5 L 15.4 241 L 19.0 237 L 17.8 246 Z"
          fill="none"
          stroke="#ffe591"
          strokeWidth="1.35"
          strokeLinejoin="round"
        />
        <rect x="4.6" y="250" width="16.8" height="2.4" fill={`url(#${buttShadeId})`} />
        <rect x="4.8" y="254" width="16.4" height="2.4" fill="#ffe591" />
      </svg>
    );
  }

  if (cueId === 'hallow_reaper') {
    return (
      <svg
        viewBox="0 0 26 260"
        preserveAspectRatio="none"
        className="arena-full-cue-svg"
        aria-hidden="true"
      >
        <defs>
          <linearGradient id={shaftId} x1="0%" y1="0%" x2="100%" y2="0%">
            <stop offset="0%" stopColor="#140c0b" />
            <stop offset="45%" stopColor="#35201d" />
            <stop offset="100%" stopColor="#12090a" />
          </linearGradient>
          <linearGradient id={bandId} x1="0%" y1="0%" x2="100%" y2="0%">
            <stop offset="0%" stopColor="#4c1d95" />
            <stop offset="45%" stopColor="#a855f7" />
            <stop offset="100%" stopColor="#3b0764" />
          </linearGradient>
          <linearGradient id={tipId} x1="0%" y1="0%" x2="0%" y2="100%">
            <stop offset="0%" stopColor="#fff3b0" />
            <stop offset="55%" stopColor="#ff8a1e" />
            <stop offset="100%" stopColor="#ea580c" />
          </linearGradient>
        </defs>

        {/* Dark slate tip + gunmetal ferrule */}
        <path
          d="M 8.6 9.5 L 8.6 5.0 Q 8.6 2.0 13 2.0 Q 17.4 2.0 17.4 5.0 L 17.4 9.5 Z"
          fill="#263144"
        />
        <polygon points="8.5,9.5 17.5,9.5 17.7,16.5 8.3,16.5" fill="#7c8596" />

        {/* Dark charred gnarled wood shaft & forearm */}
        <polygon points="8.2,16.5 17.8,16.5 19.6,144 6.4,144" fill={`url(#${shaftId})`} />

        {/* Molten glowing orange carved flame veins along forearm */}
        <path
          d="M 10.5 72 Q 16.5 84 9.5 96 Q 17 108 10.2 122"
          fill="none"
          stroke="#ff7b00"
          strokeWidth="2.1"
          strokeLinecap="round"
        />
        <path
          d="M 10.5 72 Q 16.5 84 9.5 96 Q 17 108 10.2 122"
          fill="none"
          stroke="#ffe066"
          strokeWidth="0.85"
          strokeLinecap="round"
        />

        {/* Silver cobweb hints above mini pumpkin joint */}
        <path
          d="M 7.5 130 L 18.5 138 M 18.5 130 L 7.5 138 M 8.5 134 Q 13 137 17.5 134"
          fill="none"
          stroke="rgba(226,232,240,0.68)"
          strokeWidth="0.7"
        />

        {/* Carved glowing orange mini jack-o'-lantern joint orb */}
        <ellipse cx="13" cy="150" rx="8.2" ry="7.2" fill="#ea580c" stroke="#475569" strokeWidth="1.0" />
        <polygon points="9.8,148 11.8,146.8 11.4,149.4" fill="#fff3b0" />
        <polygon points="16.2,148 14.2,146.8 14.6,149.4" fill="#fff3b0" />
        <path d="M 9.6 151.8 Q 13 154.6 16.4 151.8" fill="none" stroke="#fff3b0" strokeWidth="1.2" />

        {/* Royal purple criss-cross mummy-wrap grip with fiery orange under-cracks */}
        <polygon points="6.2,157 19.8,157 20.8,225 5.2,225" fill="#ff7b00" />
        <polygon points="6.2,157 19.8,157 20.8,225 5.2,225" fill={`url(#${bandId})`} opacity="0.92" />
        {[164, 174, 184, 194, 204, 214].map((wy, idx) => (
          <g key={wy}>
            <line
              x1="5.8"
              y1={wy}
              x2="20.2"
              y2={wy + (idx % 2 === 0 ? 7 : -7)}
              stroke="#2e1065"
              strokeWidth="1.8"
            />
            <line
              x1="6.4"
              y1={wy + 1.5}
              x2="19.6"
              y2={wy + (idx % 2 === 0 ? 8.5 : -5.5)}
              stroke="#ff9f1c"
              strokeWidth="0.9"
              opacity="0.88"
            />
          </g>
        ))}

        {/* Gnarled dark-bark carved jack-o'-lantern butt pommel */}
        <ellipse cx="13" cy="236" rx="9.6" ry="11.2" fill="#321f1c" stroke="#6b21a8" strokeWidth="0.9" />
        <polygon points="8.6,232 11.6,230.2 10.8,234.6" fill="#ffe066" />
        <polygon points="17.4,232 14.4,230.2 15.2,234.6" fill="#ffe066" />
        <path d="M 8.2 238.5 L 10.5 241.5 L 13 239.2 L 15.5 241.5 L 17.8 238.5" fill="none" stroke="#ff9f1c" strokeWidth="1.6" />

        {/* Curved blazing crescent flame horn at butt apex */}
        <path
          d="M 11.2 246 Q 13 255 18.8 258 Q 11.5 259 10.5 247 Z"
          fill={`url(#${tipId})`}
        />
      </svg>
    );
  }

  return (
    <svg
      viewBox="0 0 26 260"
      preserveAspectRatio="none"
      className="arena-full-cue-svg"
      aria-hidden="true"
    >
      <defs>
        {/* Cylindrical 3D maple wood shaft sheen */}
        <linearGradient id={shaftId} x1="0%" y1="0%" x2="100%" y2="0%">
          <stop offset="0%" stopColor="#8d5321" />
          <stop offset="22%" stopColor="#e5a75f" />
          <stop offset="44%" stopColor="#fff0cb" />
          <stop offset="66%" stopColor="#df9f57" />
          <stop offset="88%" stopColor="#a36027" />
          <stop offset="100%" stopColor="#6b3b14" />
        </linearGradient>

        {/* Rounded glossy ivory cue tip */}
        <linearGradient id={tipId} x1="0%" y1="0%" x2="100%" y2="0%">
          <stop offset="0%" stopColor="#9ea5b3" />
          <stop offset="35%" stopColor="#ffffff" />
          <stop offset="68%" stopColor="#e2e8f0" />
          <stop offset="100%" stopColor="#7c8596" />
        </linearGradient>

        {/* Glossy obsidian + chrome ferrule neck band */}
        <linearGradient id={bandId} x1="0%" y1="0%" x2="100%" y2="0%">
          <stop offset="0%" stopColor="#090c12" />
          <stop offset="32%" stopColor="#475569" />
          <stop offset="48%" stopColor="#e2e8f0" />
          <stop offset="64%" stopColor="#1e293b" />
          <stop offset="100%" stopColor="#06080c" />
        </linearGradient>

        {/* Cylindrical highlight overlay over equipped cue butt sleeve */}
        <linearGradient id={buttShadeId} x1="0%" y1="0%" x2="100%" y2="0%">
          <stop offset="0%" stopColor="rgba(0,0,0,0.48)" />
          <stop offset="30%" stopColor="rgba(255,255,255,0.22)" />
          <stop offset="48%" stopColor="rgba(255,255,255,0.38)" />
          <stop offset="72%" stopColor="rgba(0,0,0,0.16)" />
          <stop offset="100%" stopColor="rgba(0,0,0,0.58)" />
        </linearGradient>
      </defs>

      {/* Top rounded leather/ivory strike tip */}
      <path
        d="M 8.6 10.5 L 8.6 5.2 Q 8.6 2.2 13 2.2 Q 17.4 2.2 17.4 5.2 L 17.4 10.5 Z"
        fill={`url(#${tipId})`}
      />
      {/* Subtle blue chalk dome cap */}
      <path
        d="M 9.3 4.8 Q 13 1.4 16.7 4.8 L 16.4 5.6 Q 13 4.3 9.6 5.6 Z"
        fill="#3b82f6"
        opacity="0.72"
      />

      {/* Glossy dark metallic ferrule band (matching Attachment #2) */}
      <polygon points="8.5,10.5 17.5,10.5 17.8,21.5 8.2,21.5" fill={`url(#${bandId})`} />
      <line x1="8.4" y1="10.8" x2="17.6" y2="10.8" stroke="rgba(255,255,255,0.55)" strokeWidth="0.7" />
      <line x1="8.2" y1="21.3" x2="17.8" y2="21.3" stroke="rgba(0,0,0,0.65)" strokeWidth="0.8" />

      {/* Full-length smoothly tapered 3D maple cue shaft */}
      <polygon points="8.2,21.5 17.8,21.5 20.6,184 5.4,184" fill={`url(#${shaftId})`} />

      {/* Decorative metallic joint ring matching equipped cue */}
      <polygon points="5.4,184 20.6,184 20.8,191 5.2,191" fill={accentColor} />
      <polygon points="5.4,184 20.6,184 20.8,191 5.2,191" fill={`url(#${buttShadeId})`} />

      {/* Equipped cue wrap & lower butt sleeve continuing to bottom of slot */}
      <polygon points="5.2,191 20.8,191 22.0,258 4.0,258" fill={primaryColor} />
      <polygon points="5.2,191 20.8,191 22.0,258 4.0,258" fill={`url(#${buttShadeId})`} />

      {/* Specular lengthwise gloss streak along full tapered cue */}
      <line
        x1="11.6"
        y1="11"
        x2="10.2"
        y2="256"
        stroke="rgba(255,255,255,0.28)"
        strokeWidth="1.2"
        strokeLinecap="round"
      />
    </svg>
  );
});
FullCueStickSVG.displayName = 'FullCueStickSVG';

/**
 * Repeating machined knurling ridge strip for the cylindrical Aim Wheel
 * (matching Attachment #1: 1 full-height embossed rib + 5 fine shorter grooves every 28px).
 */
const AimWheelKnurlStrip: React.FC<{
  offsetPx: number;
  orientation?: 'horizontal' | 'vertical';
}> = React.memo(({ offsetPx, orientation = 'horizontal' }) => {
  const uid = useId().replace(/:/g, '');
  const patId = `knurl-pat-${uid}`;
  // Wrap cleanly across one pitch so the strip scrolls infinitely with zero seam
  const wrapped = ((offsetPx % AIM_WHEEL_PITCH_PX) + AIM_WHEEL_PITCH_PX) % AIM_WHEEL_PITCH_PX;

  if (orientation === 'vertical') {
    return (
      <svg
        className="arena-aim-wheel-svg vertical"
        style={{
          transform: `translate3d(0, ${wrapped - AIM_WHEEL_PITCH_PX}px, 0)`,
        }}
        aria-hidden="true"
      >
        <defs>
          <pattern
            id={patId}
            width="36"
            height={AIM_WHEEL_PITCH_PX}
            patternUnits="userSpaceOnUse"
          >
            {/* Major full-width horizontal raised machined ridge */}
            <rect x="3.5" y="0.8" width="29" height="1.15" rx="0.55" fill="rgba(255,255,255,0.72)" />
            <rect x="3.5" y="2.0" width="29" height="1.25" rx="0.55" fill="rgba(12,16,24,0.68)" />

            {/* 5 fine shorter horizontal recessed micro-grooves */}
            {[7.0, 11.2, 15.4, 19.6, 23.8].map((gy) => (
              <g key={gy}>
                <rect x="8.5" y={gy} width="19" height="0.95" rx="0.45" fill="rgba(16,20,30,0.48)" />
                <rect x="8.5" y={gy + 0.95} width="19" height="0.7" rx="0.35" fill="rgba(255,255,255,0.28)" />
              </g>
            ))}
          </pattern>
        </defs>
        <rect x="0" y="0" width="100%" height="100%" fill={`url(#${patId})`} />
      </svg>
    );
  }

  return (
    <svg
      className="arena-aim-wheel-svg"
      style={{
        transform: `translate3d(${wrapped - AIM_WHEEL_PITCH_PX}px, 0, 0)`,
      }}
      aria-hidden="true"
    >
      <defs>
        <pattern
          id={patId}
          width={AIM_WHEEL_PITCH_PX}
          height="36"
          patternUnits="userSpaceOnUse"
        >
          {/* Major full-height raised machined ridge (highlight + shadow bevel) */}
          <rect x="0.8" y="3.5" width="1.15" height="29" rx="0.55" fill="rgba(255,255,255,0.72)" />
          <rect x="2.0" y="3.5" width="1.25" height="29" rx="0.55" fill="rgba(12,16,24,0.68)" />

          {/* 5 fine shorter recessed micro-grooves evenly spaced between major ribs */}
          {[7.0, 11.2, 15.4, 19.6, 23.8].map((gx) => (
            <g key={gx}>
              <rect x={gx} y="8.5" width="0.95" height="19" rx="0.45" fill="rgba(16,20,30,0.48)" />
              <rect x={gx + 0.95} y="8.5" width="0.7" height="19" rx="0.35" fill="rgba(255,255,255,0.28)" />
            </g>
          ))}
        </pattern>
      </defs>
      <rect x="0" y="0" width="100%" height="100%" fill={`url(#${patId})`} />
    </svg>
  );
});
AimWheelKnurlStrip.displayName = 'AimWheelKnurlStrip';

export const GameHUD: React.FC<GameHUDProps> = ({
  matchState,
  balls,
  pocketedOrder,
  playerLevel,
  equippedCueId,
  unlockedCues,
  spin,
  fineAim,
  cameraSelection,
  aimWheelPosition,
  isFullscreen,
  canReplay,
  callout,
  lastReward,
  hasNextTournamentRound,
  onPullPowerChange,
  onReleaseShot,
  onSpinChange,
  onWheelRotateAim,
  onToggleFineAim,
  onSelectCameraMode,
  onQuickEquipCue,
  onOpenSettings,
  onResetCamera,
  onToggleLandscapeFullscreen,
  onReplayLastShot,
  onConfirmPlacement,
  onPracticePlaceBall,
  onPracticeRepeat,
  onRematch,
  onReturnMenu,
  onContinueTournament,
}) => {
  const [spinOpen, setSpinOpen] = useState(false);
  const [cueDrawerOpen, setCueDrawerOpen] = useState(false);
  const [paused, setPaused] = useState(false);
  const [pullPct, setPullPct] = useState(0);
  const [handlePx, setHandlePx] = useState(0);
  const [rubberShiftPx, setRubberShiftPx] = useState(0);
  const [isDraggingPower, setIsDraggingPower] = useState(false);
  const [wheelOffsetPx, setWheelOffsetPx] = useState(0);
  const [isRollingWheel, setIsRollingWheel] = useState(false);

  const powerTrackRef = useRef<HTMLDivElement | null>(null);
  const spinPadRef = useRef<HTMLDivElement | null>(null);
  const pullingPointerId = useRef<number | null>(null);
  const grabStartYRef = useRef(0);
  const grabStartPxRef = useRef(0);
  const lastDetentBucketRef = useRef(0);
  const spinPointerId = useRef<number | null>(null);
  const wheelPointerId = useRef<number | null>(null);
  const wheelLastAxisRef = useRef(0);
  const wheelAccumNotchRef = useRef(0);
  const lastStandardCamRef = useRef<'TOP_VIEW' | 'AIM'>('TOP_VIEW');

  const canShoot =
    (matchState.phase === 'AIMING' || matchState.phase === 'SHOT_PREP') &&
    (matchState.activeTurn === 0 || matchState.mode === 'practice');

  const isFreeView = cameraSelection === 'FREE_VIEW';
  if (cameraSelection === 'TOP_VIEW' || cameraSelection === 'AIM') {
    lastStandardCamRef.current = cameraSelection;
  }

  const isBallInHand =
    matchState.phase === 'BALL_IN_HAND' &&
    (matchState.activeTurn === 0 || matchState.mode === 'practice');

  const canBreakDragCueBall =
    matchState.phase === 'AIMING' &&
    matchState.ballInHand &&
    (matchState.activeTurn === 0 || matchState.mode === 'practice');

  const isMatchEnded = matchState.phase === 'VICTORY' || matchState.phase === 'DEFEAT';

  const pocketedSet = useMemo(() => {
    const set = new Set<BallId>();
    for (const b of balls) {
      if (b.pocketed || b.dropping) set.add(b.id);
    }
    return set;
  }, [balls]);

  const isRotationMode = matchState.ruleSet === '9ball' || matchState.ruleSet === '10ball';
  const lowestRotationBall = useMemo(
    () => (isRotationMode ? getLowestRemainingBallId(balls) : null),
    [balls, isRotationMode]
  );

  const activeCueDef = getCueDef(equippedCueId);

  const unlockedCueDefs = useMemo(() => {
    const unlockedSet = new Set(unlockedCues);
    return CUES_CATALOG.filter((c) => unlockedSet.has(c.id));
  }, [unlockedCues]);

  // Render recessed circular ball slots:
  // - 8-Ball: 7 Solids (1..7) on left & 7 Stripes (9..15) on right
  // - 9-Ball / 10-Ball: Rotation rack tracker (1..5 left, 6..9 or 6..10 right) highlighting lowest target ball
  const renderBallSlots = (group: BallGroup | null, slotSide: 'left' | 'right') => {
    if (isRotationMode) {
      const list =
        slotSide === 'left'
          ? ROTATION_LEFT_IDS
          : matchState.ruleSet === '10ball'
            ? ROTATION_RIGHT_10_IDS
            : ROTATION_RIGHT_9_IDS;
      return (
        <div
          className="arena-ball-slots rotation-slots"
          aria-label={`${matchState.ruleSet === '9ball' ? '9-Ball' : '10-Ball'} remaining balls`}
        >
          {list.map((id) => {
            const isPotted = pocketedSet.has(id);
            const isNext = !isPotted && lowestRotationBall === id;
            return (
              <div key={id} className={`arena-ball-well ${isNext ? 'next-target-well' : ''}`}>
                {!isPotted ? (
                  <span className={`arena-well-ball ${isNext ? 'eight-ready' : ''}`}>
                    <RealBallIcon id={id} size={18} />
                  </span>
                ) : null}
              </div>
            );
          })}
        </div>
      );
    }

    const isPractice = matchState.mode === 'practice';
    const isOpenTable = !isPractice && !group;

    // Show real 3D Solids (1..7) on left & Stripes (9..15) on right when open/practice,
    // brightening to 100% locked group vibrance once assigned!
    const effectiveGroup: BallGroup = group ?? (slotSide === 'left' ? 'solid' : 'stripe');
    const list = effectiveGroup === 'solid' ? SOLID_IDS : STRIPE_IDS;
    const allCleared = !isOpenTable && !isPractice && list.every((id) => pocketedSet.has(id));

    return (
      <div
        className={`arena-ball-slots ${isOpenTable ? 'open-table' : ''}`}
        aria-label={
          allCleared ? 'Shoot 8-ball' : isOpenTable ? `Open table (${effectiveGroup}s)` : `${effectiveGroup}s`
        }
      >
        {list.map((id, idx) => {
          const isPotted = pocketedSet.has(id);
          return (
            <div key={id} className="arena-ball-well">
              {allCleared ? (
                idx === 3 ? (
                  <span className="arena-well-ball eight-ready">
                    <RealBallIcon id={8} size={18} />
                  </span>
                ) : null
              ) : !isPotted ? (
                <span className="arena-well-ball">
                  <RealBallIcon id={id} size={18} dimmed={isOpenTable} />
                </span>
              ) : null}
            </div>
          );
        })}
      </div>
    );
  };

  // Apple Direct Manipulation + Rubber-Banding on the LEFT full-length cue power bar
  const updatePowerFromPointerY = (clientY: number) => {
    const el = powerTrackRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    // Reserve 34px at the bottom so the cue tip & ferrule collar remain cleanly visible at 100% power
    const tipReservePx = 34;
    const travel = Math.max(1, rect.height - tipReservePx);
    const rawPx = grabStartPxRef.current + (clientY - grabStartYRef.current);

    let clampedPx = rawPx;
    let overshoot = 0;
    if (rawPx < 0) {
      clampedPx = 0;
      overshoot = rubberband(rawPx, 48, 0.55);
    } else if (rawPx > travel) {
      clampedPx = travel;
      overshoot = rubberband(rawPx - travel, 48, 0.55);
    }

    const pct = clampedPx / travel;
    const bucket = Math.floor(pct * 5);
    if (bucket !== lastDetentBucketRef.current && pct >= 0.05) {
      lastDetentBucketRef.current = bucket;
      hapticTap(6);
    }

    setHandlePx(clampedPx);
    setRubberShiftPx(overshoot);
    setPullPct(pct);
    onPullPowerChange(pct);
  };

  const handlePowerDown = (e: React.PointerEvent) => {
    if (!canShoot) return;
    e.stopPropagation();
    setSpinOpen(false);
    setCueDrawerOpen(false);
    const el = e.currentTarget as HTMLElement;
    el.setPointerCapture(e.pointerId);
    pullingPointerId.current = e.pointerId;
    grabStartYRef.current = e.clientY;
    // Start cleanly from current cue tip position so grabbing anywhere along the full stick feels 1:1
    grabStartPxRef.current = handlePx;
    lastDetentBucketRef.current = 0;
    setIsDraggingPower(true);
    hapticTap(5);
    updatePowerFromPointerY(e.clientY);
  };

  const handlePowerMove = (e: React.PointerEvent) => {
    if (pullingPointerId.current !== e.pointerId) return;
    e.stopPropagation();
    updatePowerFromPointerY(e.clientY);
  };

  const handlePowerUp = (e: React.PointerEvent) => {
    if (pullingPointerId.current !== e.pointerId) return;
    e.stopPropagation();
    const committed = pullPct >= 0.05;
    pullingPointerId.current = null;
    setIsDraggingPower(false);
    setHandlePx(0);
    setRubberShiftPx(0);
    setPullPct(0);
    if (committed) hapticTap(14);
    onReleaseShot();
  };

  // 1:1 Direct Manipulation on the Machined Metallic Knurled Aim Wheel (Bottom Horizontal OR Right Vertical)
  const handleWheelDown = (e: React.PointerEvent) => {
    if (!canShoot || isFreeView) return;
    e.stopPropagation();
    setSpinOpen(false);
    setCueDrawerOpen(false);
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    wheelPointerId.current = e.pointerId;
    wheelLastAxisRef.current = aimWheelPosition === 'right' ? e.clientY : e.clientX;
    wheelAccumNotchRef.current = 0;
    setIsRollingWheel(true);
  };

  const handleWheelMove = (e: React.PointerEvent) => {
    if (wheelPointerId.current !== e.pointerId) return;
    e.stopPropagation();
    const currentAxis = aimWheelPosition === 'right' ? e.clientY : e.clientX;
    const delta = currentAxis - wheelLastAxisRef.current;
    wheelLastAxisRef.current = currentAxis;
    if (delta === 0) return;

    setWheelOffsetPx((prev) => prev + delta);
    // Silky micro-precision rotation (~0.00095 rad per CSS pixel)
    onWheelRotateAim(delta * 0.00095);

    wheelAccumNotchRef.current += delta;
    if (Math.abs(wheelAccumNotchRef.current) >= AIM_WHEEL_PITCH_PX) {
      wheelAccumNotchRef.current %= AIM_WHEEL_PITCH_PX;
      hapticTap(4);
    }
  };

  const handleWheelUp = (e: React.PointerEvent) => {
    if (wheelPointerId.current !== e.pointerId) return;
    e.stopPropagation();
    wheelPointerId.current = null;
    setIsRollingWheel(false);
  };

  const updateSpinFromEvent = (clientX: number, clientY: number) => {
    const el = spinPadRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const cx = rect.left + rect.width * 0.5;
    const cy = rect.top + rect.height * 0.5;
    const maxR = rect.width * 0.42;
    let nx = (clientX - cx) / maxR;
    let ny = -(clientY - cy) / maxR;
    const len = Math.hypot(nx, ny);
    if (len > 1) {
      nx /= len;
      ny /= len;
    }
    onSpinChange({ side: nx, top: ny });
  };

  const timerRatio =
    matchState.maxShotTimer > 0
      ? Math.max(0, Math.min(1, matchState.shotTimer / matchState.maxShotTimer))
      : 1;
  const timerUrgent = matchState.mode !== 'practice' && matchState.shotTimer <= 6;
  const timerColor = timerUrgent
    ? '#ef4444'
    : matchState.shotTimer <= 12
      ? '#f59e0b'
      : '#22c55e';

  const playerActive = matchState.activeTurn === 0 || matchState.mode === 'practice';
  const opponentActive = matchState.mode !== 'practice' && matchState.activeTurn === 1;
  const stakesText = getStakesLabel(
    matchState.mode,
    matchState.difficulty,
    matchState.tournamentRound
  );
  const opponentLevel = getOpponentLevel(matchState.difficulty);
  const ruleBadgeShort =
    matchState.ruleSet === '9ball' ? '9B' : matchState.ruleSet === '10ball' ? '10B' : '8B';

  // Right-rail camera button ONLY toggles TOP <-> 3D (FREE is separated on lower-left!)
  const toggleTop3DCamera = () => {
    hapticTap(5);
    const next: 'TOP_VIEW' | 'AIM' =
      cameraSelection === 'TOP_VIEW'
        ? 'AIM'
        : cameraSelection === 'AIM'
          ? 'TOP_VIEW'
          : lastStandardCamRef.current;
    lastStandardCamRef.current = next;
    onSelectCameraMode(next);
  };

  // Dedicated lower-left FREE 360-orbit toggle button
  const toggleFreeCamera = () => {
    hapticTap(6);
    if (cameraSelection === 'FREE_VIEW') {
      onSelectCameraMode(lastStandardCamRef.current);
    } else {
      onSelectCameraMode('FREE_VIEW');
    }
  };

  // Stack up to 11 pocketed balls cleanly ball-to-ball inside the right chrome return rail
  const returnedBalls = pocketedOrder.slice(-11);

  return (
    <div className="hud-root hud-arena">
      {/* =====================================================================
          TOP BROADCAST BAR (Green Menu + Settings | Scoreboard | 3D Spin Ball)
          ===================================================================== */}
      <div className="hud-arena-top">
        {/* Top-Left Glossy Green Menu + Quick In-Game Settings Gear */}
        <div className="arena-top-left-group">
          <button
            className="arena-menu-btn interactive"
            onClick={() => {
              hapticTap(6);
              setSpinOpen(false);
              setCueDrawerOpen(false);
              setPaused(true);
            }}
            aria-label="Open match menu"
            title="Match Menu"
          >
            <span className="arena-hamburger">
              <span />
              <span />
              <span />
            </span>
          </button>

          <button
            className="arena-settings-btn interactive"
            onClick={() => {
              hapticTap(5);
              setSpinOpen(false);
              setCueDrawerOpen(false);
              onOpenSettings();
            }}
            aria-label="Open settings"
            title="In-Game Settings"
          >
            <Settings size={17} strokeWidth={1.9} />
          </button>
        </div>

        {/* Center Arena Broadcast Scoreboard */}
        <div className="arena-scoreboard interactive">
          {/* Left Wing: Human Player */}
          <div className={`arena-player left ${playerActive ? 'active' : ''}`}>
            <div className="arena-player-info">
              <div className="arena-name-bar left">
                <StarLevelBadge level={playerLevel} variant="player" />
                <span className="arena-player-name">{matchState.playerNames[0]}</span>
              </div>
              {renderBallSlots(matchState.groups[0], 'left')}
            </div>

            <div className={`arena-avatar-box ${playerActive ? 'active' : ''}`}>
              <svg className="arena-timer-svg" viewBox="0 0 48 48" aria-hidden="true">
                <rect
                  x="2"
                  y="2"
                  width="44"
                  height="44"
                  rx="8"
                  fill="none"
                  stroke="rgba(15, 23, 42, 0.85)"
                  strokeWidth="3.5"
                />
                {playerActive && (
                  <rect
                    x="2"
                    y="2"
                    width="44"
                    height="44"
                    rx="8"
                    fill="none"
                    stroke={matchState.mode === 'practice' ? '#22c55e' : timerColor}
                    strokeWidth="3.5"
                    pathLength={100}
                    strokeDasharray={
                      matchState.mode === 'practice'
                        ? '100 0'
                        : `${Math.max(0, timerRatio * 100)} 100`
                    }
                    strokeLinecap="round"
                  />
                )}
              </svg>
              <div className="arena-avatar-portrait player">
                <span>{getInitials(matchState.playerNames[0])}</span>
              </div>
            </div>
          </div>

          {/* Center Stakes / Pot Medallion */}
          <div className="arena-pot-badge" aria-label={`Match stakes ${stakesText}`}>
            <CoinStackIcon />
            <span className="arena-pot-text mono">
              {isRotationMode ? `${ruleBadgeShort} · ${stakesText}` : stakesText}
            </span>
          </div>

          {/* Right Wing: Opponent (or Practice Rack Info) */}
          <div className={`arena-player right ${opponentActive ? 'active' : ''}`}>
            <div className={`arena-avatar-box ${opponentActive ? 'active' : ''}`}>
              <svg className="arena-timer-svg" viewBox="0 0 48 48" aria-hidden="true">
                <rect
                  x="2"
                  y="2"
                  width="44"
                  height="44"
                  rx="8"
                  fill="none"
                  stroke="rgba(15, 23, 42, 0.85)"
                  strokeWidth="3.5"
                />
                {opponentActive && (
                  <rect
                    x="2"
                    y="2"
                    width="44"
                    height="44"
                    rx="8"
                    fill="none"
                    stroke={timerColor}
                    strokeWidth="3.5"
                    pathLength={100}
                    strokeDasharray={`${Math.max(0, timerRatio * 100)} 100`}
                    strokeLinecap="round"
                  />
                )}
              </svg>
              <div className="arena-avatar-portrait opponent">
                <span>
                  {matchState.mode === 'practice' ? ruleBadgeShort : getInitials(matchState.playerNames[1])}
                </span>
              </div>
            </div>

            <div className="arena-player-info">
              <div className="arena-name-bar right">
                <span className="arena-player-name">
                  {matchState.mode === 'practice' ? 'Practice Table' : matchState.playerNames[1]}
                </span>
                <StarLevelBadge
                  level={matchState.mode === 'practice' ? 8 : opponentLevel}
                  variant="opponent"
                />
              </div>
              {renderBallSlots(matchState.mode === 'practice' ? null : matchState.groups[1], 'right')}
            </div>
          </div>
        </div>

        {/* Top-Right Large 3D White Cue-Ball Spin Button */}
        <button
          className={`arena-spin-btn interactive ${spinOpen ? 'open' : ''}`}
          onClick={() => {
            hapticTap(5);
            setCueDrawerOpen(false);
            setSpinOpen((v) => !v);
          }}
          aria-label="Adjust cue ball spin"
          title="Cue Ball English / Spin"
        >
          <span
            className="arena-spin-dot"
            style={{
              left: `${50 + spin.side * 34}%`,
              top: `${50 - spin.top * 34}%`,
            }}
          />
        </button>
      </div>

      {/* =====================================================================
          CALLOUT RIBBON (Non-intrusive floating match feedback)
          ===================================================================== */}
      {callout && !isMatchEnded && (
        <div
          key={`${callout.title}-${callout.subtitle ?? ''}`}
          className={`callout-ribbon arena-callout ${callout.tone}`}
        >
          <div className="callout-title">{callout.title}</div>
          {callout.subtitle && <div className="callout-sub">{callout.subtitle}</div>}
        </div>
      )}

      {/* =====================================================================
          LEFT EDGE: FULL-LENGTH TAPERED CUE STICK SHOOTING BAR (Matching Ref #2)
          ===================================================================== */}
      {!isMatchEnded && !paused && (
        <div className={`hud-left-rail ${!canShoot || isFreeView ? 'disabled' : ''}`}>
          <div
            ref={powerTrackRef}
            className={`arena-power-shell interactive ${isDraggingPower ? 'pulling' : ''}`}
            style={{
              transform: rubberShiftPx !== 0 ? `translateY(${rubberShiftPx * 0.32}px)` : undefined,
            }}
            onPointerDown={handlePowerDown}
            onPointerMove={handlePowerMove}
            onPointerUp={handlePowerUp}
            onPointerCancel={handlePowerUp}
            aria-label="Pull down to draw full cue stick and release to shoot"
          >
            <div className="arena-power-slot">
              {/* Base recessed olive-to-crimson segmented chamber (visible behind stick at rest) */}
              <div className="arena-power-chamber-base" />

              {/* Bright yellow -> orange -> blazing crimson meter revealed as cue pulls down! */}
              <div
                className="arena-power-lit"
                style={{
                  transform: `scaleY(${pullPct})`,
                }}
              />

              {/* 5 crisp dark horizontal segment dividers matching reference gauge */}
              <div className="arena-power-ticks" aria-hidden="true">
                {Array.from({ length: 4 }).map((_, i) => (
                  <span key={i} className="arena-power-tick" />
                ))}
              </div>

              {/* FULL-LENGTH Tapered 3D Cue Stick spanning entire slot, retracting 1:1 downward */}
              <div
                className={`arena-full-cue ${isDraggingPower ? '' : 'settling'}`}
                style={{ transform: `translate3d(0, ${handlePx}px, 0)` }}
              >
                <FullCueStickSVG
                  cueId={activeCueDef.id}
                  accentColor={activeCueDef.accentColor}
                  primaryColor={activeCueDef.primaryColor}
                />
              </div>
            </div>
          </div>

          <button
            className={`arena-fine-btn interactive ${fineAim ? 'active' : ''}`}
            onClick={() => {
              hapticTap(6);
              onToggleFineAim();
            }}
            aria-label="Toggle fine aim"
            title="Fine Aim (Precision)"
          >
            <Crosshair size={13} strokeWidth={2} />
            <span>{pullPct > 0.04 ? `${Math.round(pullPct * 100)}%` : 'Fine'}</span>
          </button>
        </div>
      )}

      {/* =====================================================================
          LOWER-LEFT DEDICATED FREE ORBIT VIEW BUTTON (Separated from TOP <-> 3D!)
          ===================================================================== */}
      {!isMatchEnded && !paused && (
        <button
          className={`arena-free-btn interactive ${isFreeView ? 'active' : ''}`}
          onClick={toggleFreeCamera}
          aria-label={isFreeView ? 'Exit free orbit view' : 'Enter free orbit view'}
          title="Free 360° Orbit View"
        >
          <Compass size={14} strokeWidth={2} />
          <span>FREE</span>
        </button>
      )}

      {/* =====================================================================
          RIGHT-SIDE VERTICAL PRECISION AIM WHEEL (When enabled in Settings!)
          ===================================================================== */}
      {aimWheelPosition === 'right' &&
        canShoot &&
        !isFreeView &&
        !isBallInHand &&
        !paused &&
        !isMatchEnded && (
          <div
            className={`arena-aim-wheel-shell vertical interactive ${isRollingWheel ? 'rolling' : ''}`}
            onPointerDown={handleWheelDown}
            onPointerMove={handleWheelMove}
            onPointerUp={handleWheelUp}
            onPointerCancel={handleWheelUp}
            role="slider"
            aria-label="Precision aim wheel — drag up or down to fine-tune aim"
            aria-valuetext="Fine aim vertical roller"
          >
            <div className="arena-aim-wheel-drum vertical">
              <AimWheelKnurlStrip offsetPx={wheelOffsetPx} orientation="vertical" />
              <div className="arena-aim-wheel-lighting vertical" aria-hidden="true" />
            </div>
          </div>
        )}

      {/* =====================================================================
          RIGHT EDGE: BLUE QUICK-CUE BUTTON + TOP/3D CAMERA TOGGLE + CHROME BALL-RETURN RAIL
          ===================================================================== */}
      {!isMatchEnded && !paused && (
        <div className="hud-right-rail">
          {/* Upper-Right Glossy Blue Crossed-Cues Quick Switcher */}
          <button
            className={`arena-cue-btn interactive ${cueDrawerOpen ? 'open' : ''}`}
            onClick={() => {
              hapticTap(6);
              setSpinOpen(false);
              setCueDrawerOpen((v) => !v);
            }}
            aria-label="Switch cue stick"
            title={`Equipped: ${activeCueDef.name}`}
          >
            <CrossedCuesIcon />
          </button>

          {/* Compact TOP <-> 3D Camera Loop Chip (FREE is separated on lower-left!) */}
          <button
            className={`arena-cam-chip interactive ${!isFreeView ? 'active-view' : ''}`}
            onClick={toggleTop3DCamera}
            aria-label="Switch between Top and 3D camera"
            title="Toggle Top View / 3D Aim Camera"
          >
            {(isFreeView ? lastStandardCamRef.current : cameraSelection) === 'TOP_VIEW' ? (
              <Eye size={13} strokeWidth={2} />
            ) : (
              <Camera size={13} strokeWidth={2} />
            )}
            <span>
              {(isFreeView ? lastStandardCamRef.current : cameraSelection) === 'TOP_VIEW'
                ? 'TOP'
                : '3D'}
            </span>
          </button>

          {/* Parallel Chrome Ball-Return Rail Rack with Real Rolling & Stacking 3D Balls! */}
          <div className="arena-ball-rail" aria-label="Pocketed ball return rack">
            <svg
              className="arena-rail-svg"
              viewBox="0 0 46 250"
              preserveAspectRatio="none"
              aria-hidden="true"
            >
              <defs>
                <linearGradient id="chromeRailGrad" x1="0%" y1="0%" x2="100%" y2="0%">
                  <stop offset="0%" stopColor="#94a3b8" />
                  <stop offset="45%" stopColor="#f8fafc" />
                  <stop offset="100%" stopColor="#475569" />
                </linearGradient>
              </defs>
              {/* Dark recessed channel backing */}
              <path
                d="M0 10 L20 10 Q38 10 38 28 L38 232 Q38 244 26 244 Q14 244 14 232 L14 34 Q14 26 6 26 L0 26 Z"
                fill="rgba(5, 11, 24, 0.78)"
              />
              {/* Outer parallel chrome rail */}
              <path
                d="M0 7 L21 7 Q40 7 40 27 L40 232 Q40 246 26 246 Q12 246 12 232 L12 34 Q12 27 5 27 L0 27"
                fill="none"
                stroke="url(#chromeRailGrad)"
                strokeWidth="3.2"
                strokeLinecap="round"
              />
              {/* Inner center guide wire */}
              <path
                d="M0 17 L18 17 Q26 17 26 26 L26 236"
                fill="none"
                stroke="rgba(226, 232, 240, 0.58)"
                strokeWidth="2"
                strokeLinecap="round"
              />
            </svg>

            <div className="arena-rail-balls">
              {returnedBalls.map((ballId, stackIdx) => {
                // Calculate physically accurate roll distance & revolutions from top chute down to stack top
                const ballDiameter = 19;
                const dropPx = Math.max(44, 210 - stackIdx * ballDiameter);
                const rollDeg = -Math.round((dropPx / (ballDiameter * 0.5)) * (180 / Math.PI));
                const durMs = Math.round(370 + dropPx * 1.65);
                return (
                  <div
                    key={ballId}
                    className="arena-rail-ball-roll"
                    style={
                      {
                        '--roll-from-y': `${-dropPx}px`,
                        '--roll-from-rot': `${rollDeg}deg`,
                        '--roll-dur': `${durMs}ms`,
                      } as React.CSSProperties
                    }
                  >
                    <RealBallIcon id={ballId} size={19} />
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* =====================================================================
          SPIN POPOVER (Anchored cleanly under top-right Cue Ball button!)
          ===================================================================== */}
      {spinOpen && canShoot && !paused && !isMatchEnded && (
        <div className="panel arena-spin-popover interactive">
          <div className="arena-pop-head">
            <span className="display" style={{ fontSize: 15, fontWeight: 700 }}>
              CUE BALL SPIN
            </span>
            <button
              className="btn btn-ghost btn-sm"
              style={{ minHeight: 26, padding: '0 10px', fontSize: 11, borderRadius: 999 }}
              onClick={() => onSpinChange({ side: 0, top: 0 })}
            >
              Center
            </button>
          </div>
          <div
            ref={spinPadRef}
            className="spin-pad"
            onPointerDown={(e) => {
              e.stopPropagation();
              (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
              spinPointerId.current = e.pointerId;
              updateSpinFromEvent(e.clientX, e.clientY);
            }}
            onPointerMove={(e) => {
              if (spinPointerId.current !== e.pointerId) return;
              e.stopPropagation();
              updateSpinFromEvent(e.clientX, e.clientY);
            }}
            onPointerUp={(e) => {
              if (spinPointerId.current !== e.pointerId) return;
              spinPointerId.current = null;
            }}
          >
            <div
              className="spin-pad-marker"
              style={{
                left: `${50 + spin.side * 42}%`,
                top: `${50 - spin.top * 42}%`,
              }}
            />
          </div>
          <div className="arena-spin-readout mono">
            <span>
              {spin.side < -0.08
                ? `L ${Math.round(-spin.side * 100)}%`
                : spin.side > 0.08
                  ? `R ${Math.round(spin.side * 100)}%`
                  : 'Side 0%'}
            </span>
            <span>
              {spin.top > 0.08
                ? `Top ${Math.round(spin.top * 100)}%`
                : spin.top < -0.08
                  ? `Draw ${Math.round(-spin.top * 100)}%`
                  : 'Center'}
            </span>
          </div>
        </div>
      )}

      {/* =====================================================================
          QUICK CUE SWITCHER DRAWER (Anchored under right-side Blue Cue Button!)
          ===================================================================== */}
      {cueDrawerOpen && !paused && !isMatchEnded && (
        <div className="panel arena-cue-drawer interactive">
          <div className="arena-pop-head">
            <span className="display" style={{ fontSize: 15, fontWeight: 700 }}>
              <Sparkles size={13} style={{ marginRight: 5, verticalAlign: -2, color: 'var(--accent)' }} />
              QUICK CUE SWAP
            </span>
            <button
              className="btn btn-ghost btn-icon"
              style={{ width: 28, height: 28, minWidth: 28 }}
              onClick={() => setCueDrawerOpen(false)}
              aria-label="Close cue drawer"
            >
              <X size={14} />
            </button>
          </div>
          <div className="arena-cue-list">
            {unlockedCueDefs.map((cue) => {
              const active = cue.id === equippedCueId;
              return (
                <button
                  key={cue.id}
                  className={`arena-cue-item ${active ? 'active' : ''}`}
                  onClick={() => {
                    hapticTap(7);
                    onQuickEquipCue(cue.id);
                    setCueDrawerOpen(false);
                  }}
                >
                  <span
                    className="arena-cue-swatch"
                    style={{
                      background: `linear-gradient(90deg, ${cue.secondaryColor}, ${cue.accentColor}, ${cue.primaryColor})`,
                    }}
                  />
                  <span className="arena-cue-meta">
                    <span className="arena-cue-name">{cue.name}</span>
                    <span className="arena-cue-sub">
                      {cue.rarity} · Pow {cue.baseStats.power} · Aim {cue.baseStats.aim}
                    </span>
                  </span>
                  {active && <Check size={14} style={{ color: '#22c55e', flexShrink: 0 }} />}
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* =====================================================================
          BOTTOM PRECISION AIM WHEEL (When position='bottom') + CONTEXT PILLS
          ===================================================================== */}
      <div className="hud-arena-bottom">
        {aimWheelPosition === 'bottom' &&
          canShoot &&
          !isFreeView &&
          !isBallInHand &&
          !paused &&
          !isMatchEnded && (
            <div
              className={`arena-aim-wheel-shell interactive ${isRollingWheel ? 'rolling' : ''}`}
              onPointerDown={handleWheelDown}
              onPointerMove={handleWheelMove}
              onPointerUp={handleWheelUp}
              onPointerCancel={handleWheelUp}
              role="slider"
              aria-label="Precision aim wheel — drag left or right to fine-tune aim"
              aria-valuetext="Fine aim roller"
            >
              <div className="arena-aim-wheel-drum">
                <AimWheelKnurlStrip offsetPx={wheelOffsetPx} orientation="horizontal" />
                <div className="arena-aim-wheel-lighting" aria-hidden="true" />
              </div>
            </div>
          )}

        {canBreakDragCueBall && !isFreeView && !paused && !isMatchEnded && (
          <div className="surface-bar arena-context-pill arena-break-chip">
            <Hand size={13} strokeWidth={1.9} style={{ color: '#22c55e', flexShrink: 0 }} />
            <span>{matchState.kitchenOnly ? 'Drag white ball behind line' : 'Drag white ball'}</span>
          </div>
        )}

        {canShoot && isFreeView && !paused && !isMatchEnded && (
          <div className="surface-bar arena-context-pill interactive">
            <Compass size={14} strokeWidth={1.8} style={{ color: 'var(--accent)' }} />
            <span>Free orbit · drag to rotate · pinch to zoom</span>
            <button
              className="btn btn-primary btn-sm"
              style={{ minHeight: 26, padding: '0 11px', borderRadius: 999 }}
              onClick={toggleFreeCamera}
            >
              Exit Free
            </button>
          </div>
        )}

        {isBallInHand && !paused && (
          <div className="surface-bar arena-context-pill interactive">
            <Hand size={14} strokeWidth={1.8} style={{ color: '#22c55e' }} />
            <span>
              {matchState.kitchenOnly
                ? 'Drag cue ball behind head string'
                : 'Drag cue ball anywhere on table'}
            </span>
            <button
              className="btn btn-primary btn-sm"
              style={{ minHeight: 28, borderRadius: 999 }}
              onClick={onConfirmPlacement}
            >
              <Check size={14} strokeWidth={2.2} />
              Confirm
            </button>
          </div>
        )}

        {matchState.mode === 'practice' && !isBallInHand && !paused && !isMatchEnded && (
          <div className="arena-practice-bar interactive">
            <button className="btn btn-ghost btn-sm arena-mini-pill" onClick={onPracticePlaceBall}>
              <Hand size={13} />
              Move
            </button>
            <button
              className="btn btn-ghost btn-sm arena-mini-pill"
              onClick={onPracticeRepeat}
              disabled={!canReplay}
            >
              <Undo2 size={13} />
              Repeat
            </button>
            <button className="btn btn-ghost btn-sm arena-mini-pill" onClick={onRematch}>
              <RefreshCw size={13} />
              Rack
            </button>
          </div>
        )}
      </div>

      {/* =====================================================================
          PAUSE / MATCH MENU MODAL (Triggered by Top-Left Green Menu Button)
          ===================================================================== */}
      {paused && !isMatchEnded && (
        <div className="modal-backdrop interactive">
          <div className="panel modal-card" style={{ maxWidth: 350 }}>
            <div className="modal-header">
              <h2 className="modal-title">MATCH MENU</h2>
              <button
                className="btn btn-ghost btn-icon"
                onClick={() => setPaused(false)}
                aria-label="Resume"
              >
                <X size={17} strokeWidth={1.6} />
              </button>
            </div>
            <div className="brass-rule" />

            {/* Quick In-Menu Utility Row: Fullscreen, Instant Replay, Reset Camera */}
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: 8 }}>
              <button
                className="btn btn-ghost btn-sm"
                onClick={() => {
                  onToggleLandscapeFullscreen();
                }}
              >
                {isFullscreen ? <Minimize2 size={14} /> : <Maximize2 size={14} />}
                {isFullscreen ? 'Window' : 'Full'}
              </button>
              <button
                className="btn btn-ghost btn-sm"
                disabled={!canReplay}
                onClick={() => {
                  setPaused(false);
                  onReplayLastShot();
                }}
              >
                <Film size={14} />
                Replay
              </button>
              <button
                className="btn btn-ghost btn-sm"
                onClick={() => {
                  onResetCamera();
                  setPaused(false);
                }}
              >
                <RotateCcw size={14} />
                Reset
              </button>
            </div>

            <button className="btn btn-primary" onClick={() => setPaused(false)}>
              Resume Match
            </button>
            <button
              className="btn btn-secondary"
              onClick={() => {
                setPaused(false);
                onOpenSettings();
              }}
            >
              <Settings size={15} strokeWidth={1.8} />
              Settings
            </button>
            <button
              className="btn btn-secondary"
              onClick={() => {
                setPaused(false);
                onRematch();
              }}
            >
              Restart Rack
            </button>
            <button
              className="btn btn-ghost"
              onClick={() => {
                setPaused(false);
                onReturnMenu();
              }}
            >
              Exit to Main Menu
            </button>
          </div>
        </div>
      )}

      {/* =====================================================================
          MATCH VICTORY / DEFEAT SHEET
          ===================================================================== */}
      {isMatchEnded && (
        <div className="modal-backdrop interactive">
          <div className="panel modal-card" style={{ maxWidth: 410 }}>
            <div className="modal-header">
              <div>
                <div
                  style={{
                    fontSize: 12,
                    color: matchState.phase === 'VICTORY' ? 'var(--positive)' : 'var(--negative)',
                    fontWeight: 600,
                  }}
                >
                  {matchState.phase === 'VICTORY' ? 'Frame Won' : 'Frame Lost'}
                </div>
                <h2 className="modal-title" style={{ fontSize: 30, marginTop: 2 }}>
                  {matchState.phase === 'VICTORY' ? 'MATCH VICTORY' : 'MATCH DEFEAT'}
                </h2>
              </div>
            </div>

            <p style={{ margin: 0, color: 'var(--text-secondary)', fontSize: 13 }}>
              {matchState.lastSummary}
            </p>

            <div className="brass-rule" />

            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: 8 }}>
              {[
                { label: 'Shots', val: matchState.stats.shotsTaken[0] },
                { label: 'Pots', val: matchState.stats.ballsPotted[0] },
                { label: 'Best Run', val: matchState.stats.longestRun[0] },
              ].map((s) => (
                <div
                  key={s.label}
                  style={{
                    background: 'var(--mat-card)',
                    padding: '10px 12px',
                    borderRadius: 10,
                    border: '1px solid var(--border-hairline)',
                  }}
                >
                  <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>{s.label}</div>
                  <div className="mono" style={{ fontSize: 20, marginTop: 2 }}>
                    {s.val}
                  </div>
                </div>
              ))}
            </div>

            {lastReward && (
              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  padding: '10px 14px',
                  borderRadius: 10,
                  background: 'var(--mat-card)',
                  border: '1px solid var(--border-hairline)',
                  fontSize: 13,
                }}
              >
                <span style={{ color: 'var(--text-secondary)' }}>Match Purse</span>
                <span className="mono" style={{ color: 'var(--accent)' }}>
                  +{lastReward.coinsEarned} Coins · +{lastReward.xpEarned} XP
                  {lastReward.leveledUp ? ' · Level Up' : ''}
                </span>
              </div>
            )}

            <div style={{ display: 'flex', gap: 8 }}>
              {matchState.mode === 'tournament' && hasNextTournamentRound ? (
                <button
                  className="btn btn-primary"
                  style={{ flex: 1 }}
                  onClick={onContinueTournament}
                >
                  Tournament Bracket
                </button>
              ) : (
                <button className="btn btn-primary" style={{ flex: 1 }} onClick={onRematch}>
                  Rematch
                </button>
              )}
              <button className="btn btn-secondary" style={{ flex: 1 }} onClick={onReturnMenu}>
                Main Menu
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
