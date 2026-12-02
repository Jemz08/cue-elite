import React, { useMemo, useRef, useState } from 'react';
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
  Sparkles,
  Undo2,
  X,
} from 'lucide-react';
import { CUES_CATALOG, getCueDef } from '../catalog/CuesCatalog';
import { BALL_COLORS } from '../core/constants';
import type {
  AIDifficulty,
  BallGroup,
  BallId,
  BallState,
  GameMode,
  MatchState,
  SpinInput,
} from '../core/types';
import type { MatchRewardResult } from '../progression/ProgressionSystem';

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
  isFullscreen: boolean;
  canReplay: boolean;
  callout: { title: string; subtitle?: string; tone: 'neutral' | 'positive' | 'foul' } | null;
  lastReward: MatchRewardResult | null;
  hasNextTournamentRound: boolean;
  onPullPowerChange: (power01: number) => void;
  onReleaseShot: () => void;
  onSpinChange: (spin: SpinInput) => void;
  onToggleFineAim: () => void;
  onSelectCameraMode: (mode: PlayCameraSelection) => void;
  onQuickEquipCue: (cueId: string) => void;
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
    {/* Back stack */}
    <ellipse cx="14" cy="21" rx="7.5" ry="3.2" fill="#b4690e" stroke="#422006" strokeWidth="1.2" />
    <ellipse cx="14" cy="17.5" rx="7.5" ry="3.2" fill="#eab308" stroke="#422006" strokeWidth="1.2" />
    <ellipse cx="14" cy="14" rx="7.5" ry="3.2" fill="#facc15" stroke="#422006" strokeWidth="1.2" />
    <ellipse cx="14" cy="10.5" rx="7.5" ry="3.2" fill="#fde047" stroke="#422006" strokeWidth="1.2" />
    {/* Right tall stack */}
    <ellipse cx="27" cy="21.5" rx="7.5" ry="3.2" fill="#b4690e" stroke="#422006" strokeWidth="1.2" />
    <ellipse cx="27" cy="18" rx="7.5" ry="3.2" fill="#d97706" stroke="#422006" strokeWidth="1.2" />
    <ellipse cx="27" cy="14.5" rx="7.5" ry="3.2" fill="#eab308" stroke="#422006" strokeWidth="1.2" />
    <ellipse cx="27" cy="11" rx="7.5" ry="3.2" fill="#facc15" stroke="#422006" strokeWidth="1.2" />
    <ellipse cx="27" cy="7.5" rx="7.5" ry="3.2" fill="#fef08a" stroke="#422006" strokeWidth="1.2" />
    {/* Front tilted medallion coin */}
    <circle cx="20.5" cy="18.5" r="6.4" fill="#facc15" stroke="#422006" strokeWidth="1.3" />
    <circle cx="20.5" cy="18.5" r="4.1" fill="none" stroke="#b45309" strokeWidth="1" />
  </svg>
);

const CrossedCuesIcon: React.FC = () => (
  <svg viewBox="0 0 36 36" width="28" height="28" aria-hidden="true">
    {/* Left cue */}
    <g transform="rotate(-38 18 18)">
      <rect x="16.2" y="3" width="3.6" height="30" rx="1.6" fill="#f5e6c8" stroke="#0c192c" strokeWidth="1.1" />
      <rect x="16.2" y="18" width="3.6" height="15" rx="1.4" fill="#7c2d12" />
      <rect x="16.2" y="3" width="3.6" height="3.2" rx="1" fill="#38bdf8" />
    </g>
    {/* Center cue */}
    <g transform="rotate(-12 18 18)">
      <rect x="16.2" y="3" width="3.6" height="30" rx="1.6" fill="#fef3c7" stroke="#0c192c" strokeWidth="1.1" />
      <rect x="16.2" y="17" width="3.6" height="16" rx="1.4" fill="#1e293b" />
      <rect x="16.2" y="3" width="3.6" height="3.2" rx="1" fill="#f59e0b" />
    </g>
    {/* Right cue */}
    <g transform="rotate(24 18 18)">
      <rect x="16.2" y="3" width="3.6" height="30" rx="1.6" fill="#fde68a" stroke="#0c192c" strokeWidth="1.1" />
      <rect x="16.2" y="19" width="3.6" height="14" rx="1.4" fill="#b91c1c" />
      <rect x="16.2" y="3" width="3.6" height="3.2" rx="1" fill="#38bdf8" />
    </g>
  </svg>
);

const RealisticMiniBall: React.FC<{
  id: BallId;
  size?: number;
  dimmed?: boolean;
}> = ({ id, size = 18, dimmed = false }) => {
  const spec = BALL_COLORS[id];
  const isStripe = spec.stripe;
  return (
    <span
      className={`arena-ball-chip ${isStripe ? 'stripe' : ''} ${dimmed ? 'dimmed' : ''}`}
      style={{
        width: size,
        height: size,
        backgroundColor: spec.primary,
      }}
      title={`Ball ${id}`}
    >
      <span className="arena-ball-number">{id}</span>
    </span>
  );
};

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
  isFullscreen,
  canReplay,
  callout,
  lastReward,
  hasNextTournamentRound,
  onPullPowerChange,
  onReleaseShot,
  onSpinChange,
  onToggleFineAim,
  onSelectCameraMode,
  onQuickEquipCue,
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

  const powerTrackRef = useRef<HTMLDivElement | null>(null);
  const spinPadRef = useRef<HTMLDivElement | null>(null);
  const pullingPointerId = useRef<number | null>(null);
  const grabStartYRef = useRef(0);
  const grabStartPxRef = useRef(0);
  const lastDetentBucketRef = useRef(0);
  const spinPointerId = useRef<number | null>(null);

  const canShoot =
    (matchState.phase === 'AIMING' || matchState.phase === 'SHOT_PREP') &&
    (matchState.activeTurn === 0 || matchState.mode === 'practice');

  const isFreeView = cameraSelection === 'FREE_VIEW';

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

  const activeCueDef = getCueDef(equippedCueId);

  const unlockedCueDefs = useMemo(() => {
    const unlockedSet = new Set(unlockedCues);
    return CUES_CATALOG.filter((c) => unlockedSet.has(c.id));
  }, [unlockedCues]);

  // Render the 7 recessed circular ball slots exactly under each player's name bar
  const renderBallSlots = (group: BallGroup | null, isPracticeSelf = false) => {
    if (isPracticeSelf) {
      return (
        <div className="arena-ball-slots" aria-label="Practice progress">
          {Array.from({ length: 7 }).map((_, idx) => {
            const pottedCount = matchState.stats.ballsPotted[0];
            const filled = idx < Math.min(7, pottedCount);
            return (
              <div key={idx} className={`arena-ball-well ${filled ? 'practice-lit' : ''}`} />
            );
          })}
        </div>
      );
    }

    if (!group) {
      // Open table: 7 empty dark recessed wells exactly like the reference broadcast header!
      return (
        <div className="arena-ball-slots" aria-label="Open table">
          {Array.from({ length: 7 }).map((_, idx) => (
            <div key={idx} className="arena-ball-well" />
          ))}
        </div>
      );
    }

    const list = group === 'solid' ? SOLID_IDS : STRIPE_IDS;
    const allCleared = list.every((id) => pocketedSet.has(id));

    return (
      <div className="arena-ball-slots" aria-label={allCleared ? 'Shoot 8-ball' : `${group}s`}>
        {list.map((id, idx) => {
          const isPotted = pocketedSet.has(id);
          return (
            <div key={id} className="arena-ball-well">
              {allCleared ? (
                idx === 3 ? (
                  <RealisticMiniBall id={8} size={17} />
                ) : null
              ) : !isPotted ? (
                <RealisticMiniBall id={id} size={17} />
              ) : null}
            </div>
          );
        })}
      </div>
    );
  };

  // Apple Direct Manipulation + Rubber-Banding on the LEFT vertical cue power slider
  const updatePowerFromPointerY = (clientY: number) => {
    const el = powerTrackRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const handleH = 68;
    const travel = Math.max(1, rect.height - handleH);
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
    const bucket = Math.floor(pct * 4);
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
    const rect = el.getBoundingClientRect();
    const handleH = 68;
    const pointerLocalY = e.clientY - rect.top - handleH * 0.5;
    const travel = Math.max(1, rect.height - handleH);
    const initialPx = Math.max(0, Math.min(travel, pointerLocalY));
    grabStartPxRef.current = Math.abs(pointerLocalY - handlePx) < 42 ? handlePx : initialPx;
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

  const cycleCameraMode = () => {
    hapticTap(5);
    const next: PlayCameraSelection =
      cameraSelection === 'TOP_VIEW'
        ? 'AIM'
        : cameraSelection === 'AIM'
          ? 'FREE_VIEW'
          : 'TOP_VIEW';
    onSelectCameraMode(next);
  };

  // Stack up to 8 most recently pocketed balls cleanly inside the right chrome return trough
  const returnedBalls = pocketedOrder.slice(-8);

  return (
    <div className="hud-root hud-arena">
      {/* =====================================================================
          TOP BROADCAST BAR (Green Menu | Scoreboard + 7 Ball Wells | 3D Spin Ball)
          ===================================================================== */}
      <div className="hud-arena-top">
        {/* Top-Left Glossy Green Hamburger Menu Button */}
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

        {/* Center Arena Broadcast Scoreboard */}
        <div className="arena-scoreboard interactive">
          {/* Left Wing: Human Player */}
          <div className={`arena-player left ${playerActive ? 'active' : ''}`}>
            <div className="arena-player-info">
              <div className="arena-name-bar left">
                <StarLevelBadge level={playerLevel} variant="player" />
                <span className="arena-player-name">{matchState.playerNames[0]}</span>
              </div>
              {renderBallSlots(matchState.groups[0], matchState.mode === 'practice')}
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
            <span className="arena-pot-text mono">{stakesText}</span>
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
                  {matchState.mode === 'practice' ? '8B' : getInitials(matchState.playerNames[1])}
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
              {renderBallSlots(matchState.mode === 'practice' ? null : matchState.groups[1])}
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
          LEFT EDGE: VERTICAL CUE-POWER SLIDER (Reference Yellow->Orange->Red + Mini Cue)
          ===================================================================== */}
      {!isMatchEnded && !paused && (
        <div className={`hud-left-rail ${!canShoot || isFreeView ? 'disabled' : ''}`}>
          <div
            ref={powerTrackRef}
            className="arena-power-shell interactive"
            style={{
              transform: rubberShiftPx !== 0 ? `translateY(${rubberShiftPx * 0.32}px)` : undefined,
            }}
            onPointerDown={handlePowerDown}
            onPointerMove={handlePowerMove}
            onPointerUp={handlePowerUp}
            onPointerCancel={handlePowerUp}
            aria-label="Pull down to draw cue and release to shoot"
          >
            <div className="arena-power-slot">
              {/* Vibrant Yellow -> Amber -> Crimson graduated gauge (composite scaleY only!) */}
              <div className="arena-power-gradient" />
              <div
                className="arena-power-mask"
                style={{
                  transform: `scaleY(${Math.max(0, 1 - pullPct)})`,
                }}
              />
              {/* Crisp horizontal gauge ticks matching the reference bar */}
              <div className="arena-power-ticks" aria-hidden="true">
                {Array.from({ length: 6 }).map((_, i) => (
                  <span key={i} className="arena-power-tick" />
                ))}
              </div>

              {/* Miniature Vertical Cue Stick Handle tracking finger 1:1 */}
              <div
                className={`arena-mini-cue ${isDraggingPower ? '' : 'settling'}`}
                style={{ transform: `translateY(${handlePx}px)` }}
              >
                <span className="mini-cue-tip" />
                <span className="mini-cue-ferrule" />
                <span className="mini-cue-shaft" />
                <span
                  className="mini-cue-collar"
                  style={{ background: activeCueDef.accentColor }}
                />
                <span
                  className="mini-cue-butt"
                  style={{ background: activeCueDef.primaryColor }}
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
          RIGHT EDGE: BLUE QUICK-CUE BUTTON + CAMERA TOGGLE + CHROME BALL-RETURN RAIL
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

          {/* Compact Camera Switcher Chip (TOP / 3D / FREE) */}
          <button
            className="arena-cam-chip interactive"
            onClick={cycleCameraMode}
            aria-label="Switch camera view"
            title="Switch Camera (Top / 3D Aim / Free Orbit)"
          >
            {cameraSelection === 'TOP_VIEW' ? (
              <Eye size={13} strokeWidth={2} />
            ) : cameraSelection === 'AIM' ? (
              <Camera size={13} strokeWidth={2} />
            ) : (
              <Compass size={13} strokeWidth={2} />
            )}
            <span>
              {cameraSelection === 'TOP_VIEW' ? 'TOP' : cameraSelection === 'AIM' ? '3D' : 'FREE'}
            </span>
          </button>

          {/* Parallel Chrome Ball-Return Rail Rack with Stacked Pocketed Balls! */}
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
                fill="rgba(5, 11, 24, 0.72)"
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
              {returnedBalls.map((ballId) => (
                <RealisticMiniBall key={ballId} id={ballId} size={20} />
              ))}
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
          BOTTOM CONTEXT PILLS (Never overlap the table felt!)
          ===================================================================== */}
      <div className="hud-arena-bottom">
        {canBreakDragCueBall && !isFreeView && !paused && !isMatchEnded && (
          <div className="surface-bar arena-context-pill">
            <Hand size={14} strokeWidth={1.8} style={{ color: '#22c55e' }} />
            <span>
              {matchState.kitchenOnly
                ? 'Drag white ball behind line · Aim & pull left bar to break'
                : 'Drag white ball anywhere · Pull left bar to shoot'}
            </span>
          </div>
        )}

        {canShoot && isFreeView && !paused && !isMatchEnded && (
          <div className="surface-bar arena-context-pill interactive">
            <Compass size={14} strokeWidth={1.8} style={{ color: 'var(--accent)' }} />
            <span>Free orbit · drag to rotate · pinch to zoom</span>
            <button
              className="btn btn-primary btn-sm"
              style={{ minHeight: 26, padding: '0 11px', borderRadius: 999 }}
              onClick={() => onSelectCameraMode('TOP_VIEW')}
            >
              Top View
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
              Move Ball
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
              Re-Rack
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
