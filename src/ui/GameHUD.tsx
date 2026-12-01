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
  const powerTrackRef = useRef<HTMLDivElement | null>(null);
  const spinPadRef = useRef<HTMLDivElement | null>(null);
  const pullingPointerId = useRef<number | null>(null);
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
      return <span className="group-tag">Open Table</span>;
    }
    const list = group === 'solid' ? SOLID_IDS : STRIPE_IDS;
    const allCleared = list.every((id) => pocketedSet.has(id));
    return (
      <div className="ball-rack-strip">
        {allCleared ? (
          <span
            className="mini-ball"
            style={{ background: '#17171A', color: '#F0ECE4', width: 18, height: 18 }}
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

  const updatePowerFromClientY = (clientY: number) => {
    const el = powerTrackRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const raw = (clientY - rect.top) / Math.max(1, rect.height - 40);
    const clamped = Math.max(0, Math.min(1, raw));
    setPullPct(clamped);
    onPullPowerChange(clamped);
  };

  const handlePowerDown = (e: React.PointerEvent) => {
    if (!canShoot) return;
    e.stopPropagation();
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    pullingPointerId.current = e.pointerId;
    updatePowerFromClientY(e.clientY);
  };

  const handlePowerMove = (e: React.PointerEvent) => {
    if (pullingPointerId.current !== e.pointerId) return;
    e.stopPropagation();
    updatePowerFromClientY(e.clientY);
  };

  const handlePowerUp = (e: React.PointerEvent) => {
    if (pullingPointerId.current !== e.pointerId) return;
    e.stopPropagation();
    pullingPointerId.current = null;
    setPullPct(0);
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

  return (
    <div className="hud-root">
      {/* Top Championship Scoreboard */}
      <div className="hud-top">
        <div className="scoreboard interactive">
          <div className="player-slot">
            <div className="player-header">
              <span className={`turn-pip ${matchState.activeTurn === 0 ? 'active' : ''}`} />
              <span>{matchState.playerNames[0]}</span>
            </div>
            {matchState.mode === 'practice' ? (
              <span className="group-tag">
                Practice · {matchState.stats.ballsPotted[0]} potted
              </span>
            ) : (
              renderGroupBalls(matchState.groups[0])
            )}
          </div>

          {matchState.mode !== 'practice' && (
            <div className="timer-center">
              <span
                className={`timer-num mono ${matchState.shotTimer <= 6 ? 'urgent' : ''}`}
              >
                {Math.ceil(matchState.shotTimer)}s
              </span>
              <div className="timer-bar">
                <div className="timer-fill" style={{ width: `${timerRatio * 100}%` }} />
              </div>
            </div>
          )}

          {matchState.mode !== 'practice' && (
            <div className="player-slot right">
              <div className="player-header">
                <span>{matchState.playerNames[1]}</span>
                <span className={`turn-pip ${matchState.activeTurn === 1 ? 'active' : ''}`} />
              </div>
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
              <Minimize2 size={16} strokeWidth={1.5} />
            ) : (
              <Maximize2 size={16} strokeWidth={1.5} />
            )}
          </button>
          {canReplay && !isMatchEnded && (
            <button
              className="btn btn-ghost btn-icon"
              onClick={onReplayLastShot}
              aria-label="Replay last shot"
              title="Replay last shot"
            >
              <Film size={16} strokeWidth={1.5} />
            </button>
          )}
          <button
            className="btn btn-ghost btn-icon"
            onClick={() => setPaused(true)}
            aria-label="Pause match"
          >
            <Pause size={16} strokeWidth={1.5} />
          </button>
        </div>
      </div>

      {/* Transient Non-Blocking Match Callout */}
      {callout && !isMatchEnded && (
        <div className={`callout-banner ${callout.tone}`}>
          <div className="callout-title">{callout.title}</div>
          {callout.subtitle && <div className="callout-sub">{callout.subtitle}</div>}
        </div>
      )}

      {/* Right-Edge Ergonomic Pull-Back Cue Power Slider (Active in Aim & Top View) */}
      {canShoot && !isFreeView && !paused && !isMatchEnded && (
        <div className="power-rail-wrap interactive">
          <div
            ref={powerTrackRef}
            className="power-track"
            onPointerDown={handlePowerDown}
            onPointerMove={handlePowerMove}
            onPointerUp={handlePowerUp}
            onPointerCancel={handlePowerUp}
            aria-label="Pull down to set shot power and release to strike"
          >
            <div className="power-fill" style={{ height: `${pullPct * 100}%` }} />
            <div className="power-ticks">
              {Array.from({ length: 7 }).map((_, i) => (
                <div key={i} className="power-tick" />
              ))}
            </div>
            <div
              className="power-knob mono"
              style={{ top: `calc(${pullPct * 100}% - ${pullPct * 40}px)` }}
            >
              {pullPct > 0.04 ? `${Math.round(pullPct * 100)}%` : 'PULL'}
            </div>
          </div>
          <span className="power-label mono">
            {pullPct < 0.05 && pullPct > 0 ? 'Cancel' : 'Power'}
          </span>
        </div>
      )}

      {/* Free View Indicator Bar */}
      {canShoot && isFreeView && !paused && !isMatchEnded && (
        <div className="panel free-view-hint interactive">
          <Compass size={15} strokeWidth={1.6} style={{ color: 'var(--accent)' }} />
          <span>Free View · Drag to orbit · Pinch to zoom</span>
          <button
            className="btn btn-primary btn-sm"
            style={{ minHeight: 28, padding: '0 10px' }}
            onClick={() => onSelectCameraMode('AIM')}
          >
            Back to Aim
          </button>
        </div>
      )}

      {/* Ball-in-Hand Confirmation Bar */}
      {isBallInHand && !paused && (
        <div className="panel bih-bar interactive">
          <Hand size={16} strokeWidth={1.5} style={{ color: 'var(--accent)' }} />
          <span style={{ fontSize: 13 }}>
            {matchState.kitchenOnly
              ? 'Drag cue ball behind head string'
              : 'Drag cue ball anywhere on table'}
          </span>
          <button className="btn btn-primary btn-sm" onClick={onConfirmPlacement}>
            <Check size={15} strokeWidth={2} />
            Confirm
          </button>
        </div>
      )}

      {/* Expandable Precision Spin Selector */}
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
            <span style={{ fontSize: 13, fontWeight: 500 }}>Cue Ball Spin</span>
            <button
              className="btn btn-ghost btn-sm"
              style={{ minHeight: 28, padding: '0 8px' }}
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

      {/* Bottom Controls Strip: Spin, Fine Aim, Segmented Camera Mode (Aim | Top | Free), Reset */}
      <div className="hud-bottom">
        <div className="hud-controls-left interactive">
          <button
            className="spin-trigger"
            onClick={() => setSpinOpen((v) => !v)}
            aria-label="Adjust cue ball spin"
            title="Cue Ball Spin"
          >
            <span
              className="spin-trigger-dot"
              style={{
                left: `${50 + spin.side * 34}%`,
                top: `${50 - spin.top * 34}%`,
              }}
            />
          </button>

          <button
            className={`btn btn-sm ${fineAim ? 'btn-primary' : 'btn-ghost'}`}
            onClick={onToggleFineAim}
          >
            <Crosshair size={15} strokeWidth={1.6} />
            Fine
          </button>

          {/* 3-Mode Camera Switcher: Aim | Top (lights hidden) | Free (360° orbit while aiming) */}
          <div className="cam-segment" role="group" aria-label="Camera views">
            <button
              className={`cam-seg-btn ${cameraSelection === 'AIM' ? 'active' : ''}`}
              onClick={() => onSelectCameraMode('AIM')}
            >
              <Camera size={14} strokeWidth={1.6} />
              Aim
            </button>
            <button
              className={`cam-seg-btn ${cameraSelection === 'TOP_VIEW' ? 'active' : ''}`}
              onClick={() => onSelectCameraMode('TOP_VIEW')}
            >
              <Eye size={14} strokeWidth={1.6} />
              Top
            </button>
            <button
              className={`cam-seg-btn ${cameraSelection === 'FREE_VIEW' ? 'active' : ''}`}
              onClick={() => onSelectCameraMode('FREE_VIEW')}
            >
              <Compass size={14} strokeWidth={1.6} />
              Free
            </button>
          </div>

          <button
            className="btn btn-ghost btn-icon"
            style={{ width: 36, minWidth: 36, height: 36 }}
            onClick={onResetCamera}
            aria-label="Reset camera"
            title="Reset camera"
          >
            <RotateCcw size={15} strokeWidth={1.6} />
          </button>
        </div>

        {matchState.mode === 'practice' && (
          <div className="hud-controls-right interactive">
            <button className="btn btn-ghost btn-sm" onClick={onPracticePlaceBall}>
              <Hand size={15} strokeWidth={1.6} />
              Place Ball
            </button>
            <button
              className="btn btn-ghost btn-sm"
              onClick={onPracticeRepeat}
              disabled={!canReplay}
            >
              <Undo2 size={15} strokeWidth={1.6} />
              Repeat
            </button>
            <button className="btn btn-ghost btn-sm" onClick={onRematch}>
              <RefreshCw size={15} strokeWidth={1.6} />
              Re-Rack
            </button>
          </div>
        )}
      </div>

      {/* Pause Overlay */}
      {paused && !isMatchEnded && (
        <div className="modal-backdrop interactive">
          <div className="panel modal-card" style={{ maxWidth: 340 }}>
            <div className="modal-header">
              <h2 className="modal-title">Match Paused</h2>
              <button
                className="btn btn-ghost btn-icon"
                onClick={() => setPaused(false)}
                aria-label="Resume"
              >
                <X size={18} strokeWidth={1.5} />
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

      {/* Match Victory / Defeat Result Modal */}
      {isMatchEnded && (
        <div className="modal-backdrop interactive">
          <div className="panel modal-card" style={{ maxWidth: 420 }}>
            <div className="modal-header">
              <div>
                <div
                  style={{
                    fontSize: 12,
                    color:
                      matchState.phase === 'VICTORY' ? 'var(--positive)' : 'var(--negative)',
                    fontWeight: 500,
                  }}
                >
                  {matchState.phase === 'VICTORY' ? 'Frame Won' : 'Frame Lost'}
                </div>
                <h2 className="modal-title" style={{ fontSize: 24, marginTop: 2 }}>
                  {matchState.phase === 'VICTORY' ? 'Match Victory' : 'Match Defeat'}
                </h2>
              </div>
            </div>

            <p style={{ margin: 0, color: 'var(--text-secondary)', fontSize: 13 }}>
              {matchState.lastSummary}
            </p>

            <div className="brass-rule" />

            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: 10 }}>
              <div
                style={{
                  background: 'var(--bg-card)',
                  padding: 12,
                  borderRadius: 10,
                  border: '1px solid var(--border-hairline)',
                }}
              >
                <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>Shots</div>
                <div className="mono" style={{ fontSize: 20, marginTop: 4 }}>
                  {matchState.stats.shotsTaken[0]}
                </div>
              </div>
              <div
                style={{
                  background: 'var(--bg-card)',
                  padding: 12,
                  borderRadius: 10,
                  border: '1px solid var(--border-hairline)',
                }}
              >
                <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>Pots</div>
                <div className="mono" style={{ fontSize: 20, marginTop: 4 }}>
                  {matchState.stats.ballsPotted[0]}
                </div>
              </div>
              <div
                style={{
                  background: 'var(--bg-card)',
                  padding: 12,
                  borderRadius: 10,
                  border: '1px solid var(--border-hairline)',
                }}
              >
                <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>Best Run</div>
                <div className="mono" style={{ fontSize: 20, marginTop: 4 }}>
                  {matchState.stats.longestRun[0]}
                </div>
              </div>
            </div>

            {lastReward && (
              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  padding: '10px 14px',
                  borderRadius: 10,
                  background: 'var(--bg-card)',
                  border: '1px solid var(--border-hairline)',
                  fontSize: 13,
                }}
              >
                <span style={{ color: 'var(--text-secondary)' }}>Match Reward</span>
                <span className="mono" style={{ color: 'var(--accent)' }}>
                  +{lastReward.coinsEarned} Coins · +{lastReward.xpEarned} XP
                  {lastReward.leveledUp ? ' · Level Up' : ''}
                </span>
              </div>
            )}

            <div style={{ display: 'flex', gap: 10 }}>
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
