import React, { useRef, useState } from 'react';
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
  Pause,
  RefreshCw,
  RotateCcw,
  Undo2,
  X,
} from 'lucide-react';
import { BALL_COLORS } from '../core/constants';
import type { BallGroup, BallId, BallState, MatchState, SpinInput } from '../core/types';
import type { MatchRewardResult } from '../progression/ProgressionSystem';

export type PlayCameraSelection = 'AIM' | 'TOP_VIEW' | 'FREE_VIEW';

interface GameHUDProps {
  matchState: MatchState;
  balls: readonly BallState[];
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

/** Apple Fluid Interfaces exact rubber-band boundary curve (§9) */
function rubberband(overshoot: number, dimension: number, constant = 0.55): number {
  return (overshoot * dimension * constant) / (dimension + constant * Math.abs(overshoot));
}

export const GameHUD: React.FC<GameHUDProps> = ({
  matchState,
  balls,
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

  const isMatchEnded = matchState.phase === 'VICTORY' || matchState.phase === 'DEFEAT';

  const pocketedSet = new Set<BallId>();
  for (const b of balls) {
    if (b.pocketed || b.dropping) pocketedSet.add(b.id);
  }

  const renderGroupBalls = (group: BallGroup | null) => {
    if (!group) {
      return <span className="group-pill">Open table</span>;
    }
    const list = group === 'solid' ? SOLID_IDS : STRIPE_IDS;
    const allCleared = list.every((id) => pocketedSet.has(id));
    return (
      <div className="ball-rack-strip">
        {allCleared ? (
          <span
            className="mini-ball"
            style={{ background: '#17171A', color: '#F6F3EC', width: 17, height: 17 }}
          >
            8
          </span>
        ) : (
          list.map((id) => (
            <span
              key={id}
              className={`mini-ball ${group === 'stripe' ? 'stripe' : ''} ${
                pocketedSet.has(id) ? 'potted' : ''
              }`}
              style={{ background: BALL_COLORS[id].primary }}
            />
          ))
        )}
      </div>
    );
  };

  // Apple Direct Manipulation (§2) + Rubber-Banding (§9): respects exact grab offset with zero jump!
  const updatePowerFromPointerY = (clientY: number) => {
    const el = powerTrackRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const travel = Math.max(1, rect.height - 38);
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
    // Crisp tactile haptics at 25% / 50% / 75% / 100% power detents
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
    const el = e.currentTarget as HTMLElement;
    el.setPointerCapture(e.pointerId);
    pullingPointerId.current = e.pointerId;
    grabStartYRef.current = e.clientY;
    // Respect where the user grabbed: if grabbing handle stay 1:1, else smooth direct grab
    const rect = el.getBoundingClientRect();
    const pointerLocalY = e.clientY - rect.top - 19;
    const travel = Math.max(1, rect.height - 38);
    const initialPx = Math.max(0, Math.min(travel, pointerLocalY));
    grabStartPxRef.current = Math.abs(pointerLocalY - handlePx) < 34 ? handlePx : initialPx;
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

  const camIndex = cameraSelection === 'AIM' ? 0 : cameraSelection === 'TOP_VIEW' ? 1 : 2;

  return (
    <div className="hud-root">
      {/* Top Translucent Broadcast Capsule */}
      <div className="hud-top">
        <div className="broadcast-capsule interactive">
          <div className={`seat-col ${matchState.activeTurn === 0 ? 'active' : ''}`}>
            <div className="seat-name-row">{matchState.playerNames[0]}</div>
            {matchState.mode === 'practice' ? (
              <span className="group-pill mono">
                Practice · {matchState.stats.ballsPotted[0]} potted
              </span>
            ) : (
              renderGroupBalls(matchState.groups[0])
            )}
          </div>

          {matchState.mode !== 'practice' && (
            <div className="clock-box">
              <span className={`clock-num mono ${matchState.shotTimer <= 6 ? 'urgent' : ''}`}>
                {Math.ceil(matchState.shotTimer)}s
              </span>
              <div className="clock-track">
                <div
                  className="clock-fill"
                  style={{
                    width: `${timerRatio * 100}%`,
                    background: matchState.shotTimer <= 6 ? 'var(--negative)' : 'var(--accent)',
                  }}
                />
              </div>
            </div>
          )}

          {matchState.mode !== 'practice' && (
            <div className={`seat-col right ${matchState.activeTurn === 1 ? 'active' : ''}`}>
              <div className="seat-name-row">{matchState.playerNames[1]}</div>
              {renderGroupBalls(matchState.groups[1])}
            </div>
          )}
        </div>

        <div className="hud-top-actions interactive">
          <button
            className="btn btn-ghost btn-icon"
            onClick={onToggleLandscapeFullscreen}
            aria-label={isFullscreen ? 'Exit fullscreen' : 'Fullscreen landscape'}
            title={isFullscreen ? 'Exit Fullscreen' : 'Fullscreen Landscape'}
          >
            {isFullscreen ? (
              <Minimize2 size={16} strokeWidth={1.6} />
            ) : (
              <Maximize2 size={16} strokeWidth={1.6} />
            )}
          </button>
          {canReplay && !isMatchEnded && (
            <button
              className="btn btn-ghost btn-icon"
              onClick={onReplayLastShot}
              aria-label="Replay last shot"
              title="Replay last shot"
            >
              <Film size={16} strokeWidth={1.6} />
            </button>
          )}
          <button
            className="btn btn-ghost btn-icon"
            onClick={() => setPaused(true)}
            aria-label="Pause match"
          >
            <Pause size={16} strokeWidth={1.6} />
          </button>
        </div>
      </div>

      {/* Translucent Callout Pill */}
      {callout && !isMatchEnded && (
        <div
          key={`${callout.title}-${callout.subtitle ?? ''}`}
          className={`callout-ribbon ${callout.tone}`}
        >
          <div className="callout-title">{callout.title}</div>
          {callout.subtitle && <div className="callout-sub">{callout.subtitle}</div>}
        </div>
      )}

      {/* Right-Edge Fluid 1:1 Cue-Power Gauge with Apple Rubber-Banding */}
      {canShoot && !isFreeView && !paused && !isMatchEnded && (
        <div className="power-gauge-wrap interactive">
          <div
            ref={powerTrackRef}
            className="power-gauge"
            style={{
              transform: rubberShiftPx !== 0 ? `translateY(${rubberShiftPx * 0.35}px)` : undefined,
            }}
            onPointerDown={handlePowerDown}
            onPointerMove={handlePowerMove}
            onPointerUp={handlePowerUp}
            onPointerCancel={handlePowerUp}
            aria-label="Pull down to draw cue and release to shoot"
          >
            <div className="power-gauge-fill" style={{ height: `${pullPct * 100}%` }} />
            <div className="power-scale-marks">
              {Array.from({ length: 9 }).map((_, i) => (
                <div key={i} className="power-scale-mark" />
              ))}
            </div>
            <div
              className={`power-cue-handle mono ${isDraggingPower ? '' : 'settling'}`}
              style={{ transform: `translateY(${handlePx}px)` }}
            >
              {pullPct > 0.04 ? `${Math.round(pullPct * 100)}` : 'CUE'}
            </div>
          </div>
          <span className="power-readout mono">
            {pullPct < 0.05 && pullPct > 0 ? 'Cancel' : `${Math.round(pullPct * 100)}%`}
          </span>
        </div>
      )}

      {/* Free View Pill */}
      {canShoot && isFreeView && !paused && !isMatchEnded && (
        <div className="surface-bar free-view-hint interactive">
          <Compass size={15} strokeWidth={1.6} style={{ color: 'var(--accent)' }} />
          <span>Free view · drag to orbit · pinch to zoom</span>
          <button
            className="btn btn-primary btn-sm"
            style={{ minHeight: 28, padding: '0 12px', borderRadius: 999 }}
            onClick={() => onSelectCameraMode('AIM')}
          >
            Aim
          </button>
        </div>
      )}

      {/* Ball-in-Hand Confirmation Pill */}
      {isBallInHand && !paused && (
        <div className="surface-bar bih-bar interactive">
          <Hand size={15} strokeWidth={1.6} style={{ color: 'var(--accent)' }} />
          <span>
            {matchState.kitchenOnly
              ? 'Place cue ball behind head string'
              : 'Place cue ball anywhere on table'}
          </span>
          <button
            className="btn btn-primary btn-sm"
            style={{ borderRadius: 999 }}
            onClick={onConfirmPlacement}
          >
            <Check size={14} strokeWidth={2} />
            Confirm
          </button>
        </div>
      )}

      {/* Materializing Cue-Ball Spin Popover (transform-origin: bottom left) */}
      {spinOpen && canShoot && !paused && (
        <div className="panel spin-popover interactive">
          <div
            style={{
              width: '100%',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
            }}
          >
            <span className="display" style={{ fontSize: 16, fontWeight: 600 }}>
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
          <div
            className="mono"
            style={{
              width: '100%',
              display: 'flex',
              justifyContent: 'space-between',
              fontSize: 11,
              color: 'var(--text-secondary)',
            }}
          >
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

      {/* Bottom Controls Strip with Apple Sliding Pill Segmented Control */}
      <div className="hud-bottom">
        <div className="hud-controls-left interactive">
          <button
            className="spin-ball-btn"
            onClick={() => setSpinOpen((v) => !v)}
            aria-label="Adjust cue ball spin"
            title="Cue Ball Spin"
          >
            <span
              className="spin-ball-dot"
              style={{
                left: `${50 + spin.side * 34}%`,
                top: `${50 - spin.top * 34}%`,
              }}
            />
          </button>

          <button
            className={`btn btn-sm ${fineAim ? 'btn-primary' : 'btn-ghost'}`}
            style={{ minHeight: 40, borderRadius: 999, padding: '0 14px' }}
            onClick={() => {
              hapticTap(6);
              onToggleFineAim();
            }}
          >
            <Crosshair size={14} strokeWidth={1.6} />
            Fine
          </button>

          {/* Apple Sliding Segmented Pill: Aim | Top | Free */}
          <div className="cam-segment" role="group" aria-label="Camera views">
            <div
              className="cam-seg-thumb"
              style={{ transform: `translateX(${camIndex * 64}px)` }}
            />
            <button
              className={`cam-seg-btn ${cameraSelection === 'AIM' ? 'active' : ''}`}
              onClick={() => {
                hapticTap(5);
                onSelectCameraMode('AIM');
              }}
            >
              <Camera size={13} strokeWidth={1.7} />
              Aim
            </button>
            <button
              className={`cam-seg-btn ${cameraSelection === 'TOP_VIEW' ? 'active' : ''}`}
              onClick={() => {
                hapticTap(5);
                onSelectCameraMode('TOP_VIEW');
              }}
            >
              <Eye size={13} strokeWidth={1.7} />
              Top
            </button>
            <button
              className={`cam-seg-btn ${cameraSelection === 'FREE_VIEW' ? 'active' : ''}`}
              onClick={() => {
                hapticTap(5);
                onSelectCameraMode('FREE_VIEW');
              }}
            >
              <Compass size={13} strokeWidth={1.7} />
              Free
            </button>
          </div>

          <button
            className="btn btn-ghost btn-icon"
            onClick={onResetCamera}
            aria-label="Reset camera"
            title="Reset camera"
          >
            <RotateCcw size={15} strokeWidth={1.6} />
          </button>
        </div>

        {matchState.mode === 'practice' && (
          <div className="hud-controls-right interactive">
            <button
              className="btn btn-ghost btn-sm"
              style={{ minHeight: 38, borderRadius: 999 }}
              onClick={onPracticePlaceBall}
            >
              <Hand size={14} strokeWidth={1.6} />
              Place Ball
            </button>
            <button
              className="btn btn-ghost btn-sm"
              style={{ minHeight: 38, borderRadius: 999 }}
              onClick={onPracticeRepeat}
              disabled={!canReplay}
            >
              <Undo2 size={14} strokeWidth={1.6} />
              Repeat
            </button>
            <button
              className="btn btn-ghost btn-sm"
              style={{ minHeight: 38, borderRadius: 999 }}
              onClick={onRematch}
            >
              <RefreshCw size={14} strokeWidth={1.6} />
              Re-Rack
            </button>
          </div>
        )}
      </div>

      {/* Pause Modal */}
      {paused && !isMatchEnded && (
        <div className="modal-backdrop interactive">
          <div className="panel modal-card" style={{ maxWidth: 330 }}>
            <div className="modal-header">
              <h2 className="modal-title">MATCH PAUSED</h2>
              <button
                className="btn btn-ghost btn-icon"
                onClick={() => setPaused(false)}
                aria-label="Resume"
              >
                <X size={17} strokeWidth={1.6} />
              </button>
            </div>
            <div className="brass-rule" />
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

      {/* Match Victory / Defeat Sheet */}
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
