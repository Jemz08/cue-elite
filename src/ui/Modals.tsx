import React, { useState } from 'react';
import {
  Award,
  Check,
  Coins,
  Download,
  ExternalLink,
  Gift,
  Play,
  RefreshCw,
  RotateCcw,
  Trophy,
  X,
} from 'lucide-react';
import type {
  AIDifficulty,
  AimWheelPosition,
  PoolRuleSet,
  QualityPreset,
  SaveData,
  TournamentState,
} from '../core/types';
import {
  canClaimDailyReward,
  DAILY_REWARD_SCHEDULE,
  xpRequiredForLevel,
} from '../progression/ProgressionSystem';
import { getActivePlayerTournamentMatch } from '../progression/TournamentManager';
import {
  formatBytesCompact,
  type LiveUpdateManifest,
} from '../updater/LiveUpdateBridge';

/* ============================================================================
   1. AI MATCH SETUP MODAL
   ============================================================================ */
interface MatchSetupModalProps {
  ruleSet: PoolRuleSet;
  onChangeRuleSet: (ruleSet: PoolRuleSet) => void;
  onClose: () => void;
  onStartAI: (difficulty: AIDifficulty, ruleSet: PoolRuleSet) => void;
}

const AI_TIERS: Array<{ id: AIDifficulty; title: string; opponent: string; detail: string; reward: string }> = [
  {
    id: 'beginner',
    title: 'Beginner',
    opponent: 'Rookie Ethan',
    detail: 'Basic direct pots, wider shot dispersion, forgiving positioning',
    reward: '180 Coins',
  },
  {
    id: 'intermediate',
    title: 'Intermediate',
    opponent: 'Club Pro Lucas',
    detail: 'Solid cut shots, basic banks, occasional cue ball spin control',
    reward: '240 Coins',
  },
  {
    id: 'advanced',
    title: 'Advanced',
    opponent: 'Master Viktor',
    detail: 'Sharp cut accuracy, scratch avoidance, deliberate position play',
    reward: '325 Coins',
  },
  {
    id: 'expert',
    title: 'Expert',
    opponent: 'Grandmaster Sora',
    detail: 'Tournament precision, bank shots, defensive safeties & cue control',
    reward: '430 Coins',
  },
];

export const MatchSetupModal: React.FC<MatchSetupModalProps> = ({
  ruleSet,
  onChangeRuleSet,
  onClose,
  onStartAI,
}) => {
  const [selected, setSelected] = useState<AIDifficulty>('intermediate');

  return (
    <div className="modal-backdrop interactive">
      <div className="panel modal-card">
        <div className="modal-header">
          <h2 className="modal-title">AI Match</h2>
          <button className="btn btn-ghost btn-icon" onClick={onClose} aria-label="Close">
            <X size={18} strokeWidth={1.5} />
          </button>
        </div>
        <div className="brass-rule" />

        <div style={{ display: 'flex', gap: 6 }}>
          {(
            [
              { id: '8ball', label: '8-BALL' },
              { id: '9ball', label: '9-BALL' },
              { id: '10ball', label: '10-BALL' },
            ] as const
          ).map((r) => (
            <button
              key={r.id}
              className={`btn btn-sm ${ruleSet === r.id ? 'btn-primary' : 'btn-secondary'}`}
              style={{ flex: 1 }}
              onClick={() => onChangeRuleSet(r.id)}
            >
              {r.label}
            </button>
          ))}
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
          {AI_TIERS.map((tier) => (
            <button
              key={tier.id}
              className="menu-tile"
              style={{
                width: '100%',
                borderColor: selected === tier.id ? 'var(--accent)' : undefined,
                background: selected === tier.id ? 'var(--bg-raised)' : undefined,
              }}
              onClick={() => setSelected(tier.id)}
            >
              <div
                style={{
                  width: '100%',
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                }}
              >
                <span style={{ fontWeight: 600, fontSize: 14 }}>
                  {tier.title} · {tier.opponent}
                </span>
                <span className="mono" style={{ fontSize: 12, color: 'var(--accent)' }}>
                  {tier.reward}
                </span>
              </div>
              <span style={{ fontSize: 12, color: 'var(--text-secondary)' }}>{tier.detail}</span>
            </button>
          ))}
        </div>

        <button className="btn btn-primary" onClick={() => onStartAI(selected, ruleSet)}>
          <Play size={16} strokeWidth={1.8} />
          Start {ruleSet === '9ball' ? '9-Ball' : ruleSet === '10ball' ? '10-Ball' : '8-Ball'} Match
        </button>
      </div>
    </div>
  );
};

/* ============================================================================
   2. TOURNAMENT BRACKET MODAL
   ============================================================================ */
interface TournamentModalProps {
  save: SaveData;
  onClose: () => void;
  onEnterTournament: () => { ok: boolean; reason?: string };
  onPlayRound: (opponentName: string, difficulty: AIDifficulty, round: number) => void;
}

export const TournamentModal: React.FC<TournamentModalProps> = ({
  save,
  onClose,
  onEnterTournament,
  onPlayRound,
}) => {
  const [error, setError] = useState<string | null>(null);
  const t: TournamentState | null = save.tournament;
  const activeMatch = t ? getActivePlayerTournamentMatch(t) : null;
  const roundLabels = ['Quarterfinal', 'Semifinal', 'Championship Final'];

  const handleEnter = () => {
    const res = onEnterTournament();
    if (!res.ok && res.reason) {
      setError(res.reason);
      setTimeout(() => setError(null), 2400);
    }
  };

  return (
    <div className="modal-backdrop interactive">
      <div className="panel modal-card" style={{ maxWidth: 620 }}>
        <div className="modal-header">
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <Trophy size={18} strokeWidth={1.6} style={{ color: 'var(--accent)' }} />
            <h2 className="modal-title">Grand Masters Open</h2>
          </div>
          <button className="btn btn-ghost btn-icon" onClick={onClose} aria-label="Close">
            <X size={18} strokeWidth={1.5} />
          </button>
        </div>
        <div className="brass-rule" />

        {!t ? (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            <p style={{ margin: 0, color: 'var(--text-secondary)', fontSize: 13 }}>
              8-player single-elimination 8-ball bracket across three escalating rounds. Win all
              three matches to claim the Championship trophy and grand purse.
            </p>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
              <div className="panel" style={{ padding: 12, background: 'var(--bg-card)' }}>
                <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>Entry Fee</div>
                <div className="mono" style={{ fontSize: 18, marginTop: 4 }}>
                  150 Coins
                </div>
              </div>
              <div className="panel" style={{ padding: 12, background: 'var(--bg-card)' }}>
                <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>Champion Purse</div>
                <div className="mono" style={{ fontSize: 18, marginTop: 4, color: 'var(--accent)' }}>
                  1,200 Coins
                </div>
              </div>
            </div>
            {error && <div style={{ fontSize: 12, color: 'var(--negative)' }}>{error}</div>}
            <button className="btn btn-primary" onClick={handleEnter}>
              Enter Tournament · 150 Coins
            </button>
          </div>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <span style={{ fontSize: 13, color: 'var(--text-secondary)' }}>
                {t.champion
                  ? 'Tournament Champion'
                  : t.eliminated
                    ? 'Eliminated from Bracket'
                    : `Current Stage: ${roundLabels[t.currentRound]}`}
              </span>
              <span className="mono" style={{ fontSize: 12, color: 'var(--accent)' }}>
                Purse {t.grandPrize.toLocaleString()} Coins
              </span>
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 8 }}>
              {[0, 1, 2].map((round) => (
                <div key={round} style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                  <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>
                    {roundLabels[round]}
                  </div>
                  {t.matches
                    .filter((m) => m.round === round)
                    .map((m) => (
                      <div
                        key={m.id}
                        style={{
                          padding: '8px 10px',
                          borderRadius: 8,
                          background: 'var(--bg-card)',
                          border: `1px solid ${
                            m.isPlayerMatch && m.round === t.currentRound && t.active
                              ? 'var(--accent)'
                              : 'var(--border-hairline)'
                          }`,
                          fontSize: 12,
                          display: 'flex',
                          flexDirection: 'column',
                          gap: 3,
                        }}
                      >
                        <span
                          style={{
                            color: m.winner === m.playerA ? 'var(--positive)' : 'var(--text-primary)',
                            fontWeight: m.isPlayerMatch ? 600 : 400,
                          }}
                        >
                          {m.playerA}
                        </span>
                        <span
                          style={{
                            color: m.winner === m.playerB ? 'var(--positive)' : 'var(--text-secondary)',
                          }}
                        >
                          {m.playerB}
                        </span>
                      </div>
                    ))}
                </div>
              ))}
            </div>

            {error && <div style={{ fontSize: 12, color: 'var(--negative)' }}>{error}</div>}

            {activeMatch ? (
              <button
                className="btn btn-primary"
                onClick={() =>
                  onPlayRound(activeMatch.playerB, activeMatch.difficultyB, activeMatch.round)
                }
              >
                <Play size={16} strokeWidth={1.8} />
                Play {roundLabels[activeMatch.round]} vs {activeMatch.playerB}
              </button>
            ) : (
              <button className="btn btn-primary" onClick={handleEnter}>
                Start New Tournament · 150 Coins
              </button>
            )}
          </div>
        )}
      </div>
    </div>
  );
};

/* ============================================================================
   3. PROFILE MODAL
   ============================================================================ */
interface ProfileModalProps {
  save: SaveData;
  onClose: () => void;
  onRename: (name: string) => void;
}

export const ProfileModal: React.FC<ProfileModalProps> = ({ save, onClose, onRename }) => {
  const [nameInput, setNameInput] = useState(save.playerName);
  const xpNeeded = xpRequiredForLevel(save.level);
  const winRate =
    save.career.matchesPlayed > 0
      ? Math.round((save.career.matchesWon / save.career.matchesPlayed) * 100)
      : 0;

  return (
    <div className="modal-backdrop interactive">
      <div className="panel modal-card">
        <div className="modal-header">
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <Award size={18} strokeWidth={1.6} style={{ color: 'var(--accent)' }} />
            <h2 className="modal-title">Player Profile</h2>
          </div>
          <button className="btn btn-ghost btn-icon" onClick={onClose} aria-label="Close">
            <X size={18} strokeWidth={1.5} />
          </button>
        </div>
        <div className="brass-rule" />

        <div className="field-row">
          <span style={{ color: 'var(--text-secondary)' }}>Display Name</span>
          <div style={{ display: 'flex', gap: 8 }}>
            <input
              className="text-input"
              value={nameInput}
              maxLength={18}
              onChange={(e) => setNameInput(e.target.value)}
            />
            <button
              className="btn btn-secondary btn-sm"
              onClick={() => onRename(nameInput.trim() || 'Player 1')}
            >
              Save
            </button>
          </div>
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12 }}>
            <span>Level {save.level}</span>
            <span className="mono" style={{ color: 'var(--text-secondary)' }}>
              {save.xp} / {xpNeeded} XP
            </span>
          </div>
          <div className="stat-bar-bg" style={{ height: 8 }}>
            <div
              className="stat-bar-fill"
              style={{ width: `${Math.min(100, (save.xp / xpNeeded) * 100)}%` }}
            />
          </div>
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 8 }}>
          {[
            { label: 'Rating', val: String(save.rating) },
            { label: 'Win Rate', val: `${winRate}%` },
            { label: 'Wins', val: String(save.career.matchesWon) },
            { label: 'Best Streak', val: String(save.career.bestStreak) },
            { label: 'Balls Potted', val: String(save.career.ballsPotted) },
            { label: 'Trophies', val: String(save.career.tournamentsWon) },
          ].map((item) => (
            <div
              key={item.label}
              style={{
                padding: 12,
                borderRadius: 10,
                background: 'var(--bg-card)',
                border: '1px solid var(--border-hairline)',
              }}
            >
              <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>{item.label}</div>
              <div className="mono" style={{ fontSize: 18, marginTop: 4 }}>
                {item.val}
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};

/* ============================================================================
   4. DAILY REWARDS MODAL
   ============================================================================ */
interface DailyRewardsModalProps {
  save: SaveData;
  onClose: () => void;
  onClaim: () => void;
}

export const DailyRewardsModal: React.FC<DailyRewardsModalProps> = ({
  save,
  onClose,
  onClaim,
}) => {
  const claimable = canClaimDailyReward(save);
  const currentIdx = save.dailyRewards.streakDay;

  return (
    <div className="modal-backdrop interactive">
      <div className="panel modal-card">
        <div className="modal-header">
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <Gift size={18} strokeWidth={1.6} style={{ color: 'var(--accent)' }} />
            <h2 className="modal-title">Daily Club Rewards</h2>
          </div>
          <button className="btn btn-ghost btn-icon" onClick={onClose} aria-label="Close">
            <X size={18} strokeWidth={1.5} />
          </button>
        </div>
        <div className="brass-rule" />

        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 8 }}>
          {DAILY_REWARD_SCHEDULE.map((tier, idx) => {
            const isPast = idx < currentIdx;
            const isToday = idx === currentIdx;
            return (
              <div
                key={tier.day}
                style={{
                  padding: 10,
                  borderRadius: 10,
                  background: isToday ? 'var(--bg-raised)' : 'var(--bg-card)',
                  border: `1px solid ${isToday ? 'var(--accent)' : 'var(--border-hairline)'}`,
                  gridColumn: idx === 6 ? 'span 2' : undefined,
                  display: 'flex',
                  flexDirection: 'column',
                  gap: 4,
                  opacity: isPast ? 0.55 : 1,
                }}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 11, color: 'var(--text-secondary)' }}>
                  <span>{tier.label}</span>
                  {isPast && <Check size={13} strokeWidth={2} style={{ color: 'var(--positive)' }} />}
                </div>
                <div className="mono" style={{ fontSize: 15, color: 'var(--accent)', display: 'flex', alignItems: 'center', gap: 4 }}>
                  <Coins size={13} strokeWidth={1.6} />
                  {tier.coins}
                </div>
                <div className="mono" style={{ fontSize: 11, color: 'var(--text-muted)' }}>
                  +{tier.xp} XP
                </div>
              </div>
            );
          })}
        </div>

        <button className="btn btn-primary" disabled={!claimable} onClick={onClaim}>
          {claimable
            ? `Claim ${DAILY_REWARD_SCHEDULE[currentIdx].coins} Coins`
            : 'Already Claimed Today'}
        </button>
      </div>
    </div>
  );
};

/* ============================================================================
   5. SETTINGS MODAL (Audio, Android Quality, Controls, Reset Save)
   ============================================================================ */
interface SettingsModalProps {
  save: SaveData;
  onClose: () => void;
  onUpdateSave: (updater: (prev: SaveData) => SaveData) => void;
  onResetProgress: () => void;
  bundleVersion?: string;
  updateStatusText?: string | null;
  isNativeApp?: boolean;
  onCheckLiveUpdates?: () => void;
}

export const SettingsModal: React.FC<SettingsModalProps> = ({
  save,
  onClose,
  onUpdateSave,
  onResetProgress,
  bundleVersion,
  updateStatusText,
  isNativeApp,
  onCheckLiveUpdates,
}) => {
  const [confirmReset, setConfirmReset] = useState(false);

  return (
    <div className="modal-backdrop interactive" style={{ zIndex: 85 }}>
      <div className="panel modal-card">
        <div className="modal-header">
          <h2 className="modal-title">Settings</h2>
          <button className="btn btn-ghost btn-icon" onClick={onClose} aria-label="Close">
            <X size={18} strokeWidth={1.5} />
          </button>
        </div>
        <div className="brass-rule" />

        {/* Audio Section */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
          <div style={{ fontSize: 12, color: 'var(--accent)', fontWeight: 500 }}>Audio Mix</div>
          {(
            [
              ['master', 'Master Volume'],
              ['sfx', 'Table & Ball SFX'],
              ['music', 'Lounge Music'],
              ['ambience', 'Club Ambience'],
            ] as const
          ).map(([key, label]) => (
            <div key={key} className="field-row">
              <span style={{ color: 'var(--text-secondary)' }}>{label}</span>
              <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                <input
                  type="range"
                  className="range-input"
                  min={0}
                  max={1}
                  step={0.05}
                  value={save.audio[key]}
                  onChange={(e) => {
                    const val = Number(e.target.value);
                    onUpdateSave((prev) => ({
                      ...prev,
                      audio: { ...prev.audio, [key]: val },
                    }));
                  }}
                />
                <span className="mono" style={{ width: 34, textAlign: 'right', fontSize: 12 }}>
                  {Math.round(save.audio[key] * 100)}%
                </span>
              </div>
            </div>
          ))}
        </div>

        <div className="brass-rule" />

        {/* Android Graphics Quality */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
          <div style={{ fontSize: 12, color: 'var(--accent)', fontWeight: 500 }}>
            Android Rendering &amp; Performance
          </div>
          <div className="field-row" style={{ flexWrap: 'wrap', gap: 8 }}>
            <span style={{ color: 'var(--text-secondary)' }}>Resolution &amp; Quality</span>
            <div style={{ display: 'flex', gap: 5, flexWrap: 'wrap' }}>
              {(
                [
                  ['performance', 'Low'],
                  ['balanced', 'Balanced'],
                  ['high', 'High'],
                  ['ultra', 'Ultra HD'],
                ] as Array<[QualityPreset, string]>
              ).map(([preset, label]) => (
                <button
                  key={preset}
                  className={`btn btn-sm ${
                    save.graphics.quality === preset ? 'btn-primary' : 'btn-secondary'
                  }`}
                  onClick={() =>
                    onUpdateSave((prev) => ({
                      ...prev,
                      graphics: { ...prev.graphics, quality: preset },
                    }))
                  }
                >
                  {label}
                </button>
              ))}
            </div>
          </div>
          {(() => {
            const dpr = typeof window !== 'undefined' ? window.devicePixelRatio || 1 : 1;
            const q = save.graphics.quality;
            const scale =
              q === 'performance'
                ? Math.min(dpr, 1.0)
                : q === 'balanced'
                  ? Math.min(dpr, 1.5)
                  : q === 'high'
                    ? Math.min(dpr, 2.25)
                    : Math.min(Math.max(dpr, 2.0), 3.0);
            const rw = Math.round((typeof window !== 'undefined' ? window.innerWidth : 1280) * scale);
            const rh = Math.round((typeof window !== 'undefined' ? window.innerHeight : 720) * scale);
            const detail =
              q === 'ultra'
                ? '4K Shadows · 16× AF · 48-Seg Balls · Full 3D PBR'
                : q === 'high'
                  ? '2K Shadows · 8× AF · 40-Seg Balls · 3D PBR'
                  : q === 'balanced'
                    ? '1K Shadows · 4× AF · 32-Seg Balls'
                    : 'Battery Saver · Fast Shaders';
            return (
              <div
                className="mono"
                style={{
                  fontSize: 11,
                  color: 'var(--text-muted)',
                  padding: '6px 10px',
                  borderRadius: 8,
                  background: 'var(--bg-card)',
                  border: '1px solid var(--border-hairline)',
                  display: 'flex',
                  justifyContent: 'space-between',
                  gap: 8,
                  flexWrap: 'wrap',
                }}
              >
                <span style={{ color: 'var(--accent)' }}>
                  {rw} × {rh} ({scale.toFixed(1)}× DPR)
                </span>
                <span>{detail}</span>
              </div>
            );
          })()}

          <div className="field-row">
            <span style={{ color: 'var(--text-secondary)' }}>Show FPS Counter</span>
            <button
              className={`btn btn-sm ${save.graphics.showFps ? 'btn-primary' : 'btn-secondary'}`}
              onClick={() =>
                onUpdateSave((prev) => ({
                  ...prev,
                  graphics: { ...prev.graphics, showFps: !prev.graphics.showFps },
                }))
              }
            >
              {save.graphics.showFps ? 'On' : 'Off'}
            </button>
          </div>
        </div>

        <div className="brass-rule" />

        {/* Touch Controls */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
          <div style={{ fontSize: 12, color: 'var(--accent)', fontWeight: 500 }}>
            Touch &amp; Camera
          </div>
          <div className="field-row">
            <span style={{ color: 'var(--text-secondary)' }}>Aim Sensitivity</span>
            <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
              <input
                type="range"
                className="range-input"
                min={0.5}
                max={2.0}
                step={0.1}
                value={save.controls.aimSensitivity}
                onChange={(e) => {
                  const val = Number(e.target.value);
                  onUpdateSave((prev) => ({
                    ...prev,
                    controls: { ...prev.controls, aimSensitivity: val },
                  }));
                }}
              />
              <span className="mono" style={{ width: 34, textAlign: 'right', fontSize: 12 }}>
                {save.controls.aimSensitivity.toFixed(1)}x
              </span>
            </div>
          </div>

          <div className="field-row">
            <span style={{ color: 'var(--text-secondary)' }}>Aim Wheel Position</span>
            <div style={{ display: 'flex', gap: 6 }}>
              {(
                [
                  ['bottom', 'Bottom'],
                  ['right', 'Right'],
                ] as Array<[AimWheelPosition, string]>
              ).map(([pos, label]) => (
                <button
                  key={pos}
                  className={`btn btn-sm ${
                    save.controls.aimWheelPosition === pos ? 'btn-primary' : 'btn-secondary'
                  }`}
                  onClick={() =>
                    onUpdateSave((prev) => ({
                      ...prev,
                      controls: { ...prev.controls, aimWheelPosition: pos },
                    }))
                  }
                >
                  {label}
                </button>
              ))}
            </div>
          </div>

          <div className="field-row">
            <span style={{ color: 'var(--text-secondary)' }}>Impact Camera Shake</span>
            <button
              className={`btn btn-sm ${
                save.controls.cameraShake ? 'btn-primary' : 'btn-secondary'
              }`}
              onClick={() =>
                onUpdateSave((prev) => ({
                  ...prev,
                  controls: { ...prev.controls, cameraShake: !prev.controls.cameraShake },
                }))
              }
            >
              {save.controls.cameraShake ? 'On' : 'Off'}
            </button>
          </div>
        </div>

        <div className="brass-rule" />

        {/* Live Resource Updates (Android APK OTA) */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
          <div style={{ fontSize: 12, color: 'var(--accent)', fontWeight: 500 }}>
            Live Resource Updates
          </div>
          <div className="field-row">
            <div style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
              <span style={{ color: 'var(--text-secondary)', fontSize: 12 }}>
                Bundle <span className="mono">{bundleVersion ?? 'web-live'}</span>
              </span>
              {updateStatusText && (
                <span style={{ color: 'var(--text-muted)', fontSize: 11 }}>{updateStatusText}</span>
              )}
            </div>
            {isNativeApp && onCheckLiveUpdates ? (
              <button className="btn btn-secondary btn-sm" onClick={onCheckLiveUpdates}>
                <RefreshCw size={13} strokeWidth={1.8} />
                Check Updates
              </button>
            ) : (
              <span className="mono" style={{ fontSize: 11, color: 'var(--text-muted)' }}>
                Android APK OTA
              </span>
            )}
          </div>
        </div>

        <div className="brass-rule" />

        <div className="field-row">
          <span style={{ color: 'var(--text-muted)', fontSize: 12 }}>Local Save Data</span>
          {!confirmReset ? (
            <button
              className="btn btn-ghost btn-sm"
              onClick={() => setConfirmReset(true)}
            >
              <RotateCcw size={14} strokeWidth={1.6} />
              Reset Progress
            </button>
          ) : (
            <div style={{ display: 'flex', gap: 8 }}>
              <button
                className="btn btn-sm"
                style={{ background: 'var(--negative)', color: '#fff', border: 'none' }}
                onClick={() => {
                  onResetProgress();
                  setConfirmReset(false);
                }}
              >
                Confirm Reset
              </button>
              <button className="btn btn-secondary btn-sm" onClick={() => setConfirmReset(false)}>
                Cancel
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

/* ============================================================================
   6. LIVE RESOURCE DOWNLOAD PROMPT MODAL (Android OTA Hot-Updater)
   ============================================================================ */
export interface LiveUpdateModalProps {
  currentVersion: string;
  manifest: LiveUpdateManifest;
  phase: 'prompt' | 'downloading' | 'verifying' | 'extracting' | 'ready' | 'error';
  progressPct: number;
  downloadedBytes: number;
  totalBytes: number;
  errorMessage: string | null;
  onDownload: () => void;
  onApplyReload: () => void;
  onOpenApk?: () => void;
  onDismiss: () => void;
}

export const LiveUpdateModal: React.FC<LiveUpdateModalProps> = ({
  currentVersion,
  manifest,
  phase,
  progressPct,
  downloadedBytes,
  totalBytes,
  errorMessage,
  onDownload,
  onApplyReload,
  onOpenApk,
  onDismiss,
}) => {
  const isBusy = phase === 'downloading' || phase === 'verifying' || phase === 'extracting';
  const clampedPct = Math.max(0, Math.min(100, Math.round(progressPct)));
  const stageLabel =
    phase === 'downloading'
      ? `Downloading resources · ${clampedPct}% (${formatBytesCompact(downloadedBytes)} / ${formatBytesCompact(
          totalBytes || manifest.zipSizeBytes
        )})`
      : phase === 'verifying'
        ? 'Verifying SHA-256 checksum...'
        : phase === 'extracting'
          ? 'Installing live game resources...'
          : phase === 'ready'
            ? 'Resources updated — ready to launch!'
            : null;

  return (
    <div className="modal-backdrop interactive" style={{ zIndex: 90 }}>
      <div className="panel modal-card" style={{ maxWidth: 440 }}>
        <div className="modal-header">
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <img
              src="./logo.webp"
              alt="CUE: ELITE"
              width={28}
              height={28}
              style={{ borderRadius: 7, display: 'block', flexShrink: 0 }}
              draggable={false}
            />
            <h2 className="modal-title">Live Resource Update</h2>
          </div>
          {!isBusy && (
            <button className="btn btn-ghost btn-icon" onClick={onDismiss} aria-label="Dismiss">
              <X size={18} strokeWidth={1.5} />
            </button>
          )}
        </div>
        <div className="brass-rule" />

        <p style={{ margin: 0, fontSize: 13, color: 'var(--text-secondary)', lineHeight: 1.48 }}>
          A fresh update for <strong style={{ color: 'var(--text-primary)' }}>CUE: ELITE</strong> is
          ready to download — new cues, visuals, and fixes apply immediately without reinstalling
          the APK.
        </p>

        <div
          className="panel"
          style={{
            padding: '10px 12px',
            background: 'var(--bg-card)',
            display: 'flex',
            flexDirection: 'column',
            gap: 6,
          }}
        >
          <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12 }}>
            <span style={{ color: 'var(--text-muted)' }}>Version</span>
            <span className="mono" style={{ color: 'var(--accent)' }}>
              {currentVersion} → {manifest.version}
            </span>
          </div>
          <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12 }}>
            <span style={{ color: 'var(--text-muted)' }}>Resource Pack Size</span>
            <span className="mono">{formatBytesCompact(manifest.zipSizeBytes)}</span>
          </div>
          {manifest.commitMessage && (
            <div
              style={{
                fontSize: 12,
                color: 'var(--text-secondary)',
                borderTop: '1px solid rgba(255,255,255,0.08)',
                paddingTop: 6,
                marginTop: 2,
              }}
            >
              {manifest.commitMessage}
            </div>
          )}
        </div>

        {(isBusy || phase === 'ready') && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
            <div
              style={{
                width: '100%',
                height: 8,
                borderRadius: 999,
                background: 'rgba(255,255,255,0.1)',
                overflow: 'hidden',
              }}
            >
              <div
                style={{
                  width: `${phase === 'ready' ? 100 : Math.max(4, clampedPct)}%`,
                  height: '100%',
                  borderRadius: 999,
                  background: 'linear-gradient(90deg, #d8b572, #ffe399)',
                  transition: 'width 160ms ease-out',
                }}
              />
            </div>
            {stageLabel && (
              <div className="mono" style={{ fontSize: 11, color: 'var(--text-secondary)' }}>
                {stageLabel}
              </div>
            )}
          </div>
        )}

        {phase === 'error' && errorMessage && (
          <div style={{ fontSize: 12, color: 'var(--negative)' }}>{errorMessage}</div>
        )}

        <div style={{ display: 'flex', gap: 8, marginTop: 4 }}>
          {phase === 'ready' ? (
            <button className="btn btn-primary" style={{ flex: 1 }} onClick={onApplyReload}>
              <RefreshCw size={15} strokeWidth={1.8} />
              Reload Into Update
            </button>
          ) : (
            <>
              <button
                className="btn btn-primary"
                style={{ flex: 1 }}
                disabled={isBusy}
                onClick={onDownload}
              >
                <Download size={15} strokeWidth={1.8} />
                {isBusy ? 'Updating...' : phase === 'error' ? 'Retry Download' : 'Download Now'}
              </button>
              {!isBusy && (
                <button className="btn btn-secondary" onClick={onDismiss}>
                  Later
                </button>
              )}
            </>
          )}
        </div>

        {!isBusy && manifest.apkUrl && onOpenApk && (
          <button
            className="btn btn-ghost btn-sm"
            style={{ alignSelf: 'center', fontSize: 11, color: 'var(--text-muted)' }}
            onClick={onOpenApk}
          >
            <ExternalLink size={12} strokeWidth={1.6} />
            Or download full updated APK
          </button>
        )}
      </div>
    </div>
  );
};
