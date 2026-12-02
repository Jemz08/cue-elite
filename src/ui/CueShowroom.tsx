import React, { useEffect, useState } from 'react';
import {
  ArrowLeft,
  ArrowUpCircle,
  Check,
  Coins,
  Lock,
  Play,
  Sparkles,
  ZoomIn,
} from 'lucide-react';
import {
  CUES_CATALOG,
  getCueDef,
  getCueStatsAtLevel,
  getCueUpgradeCost,
  getRarityTheme,
} from '../catalog/CuesCatalog';
import { MAX_CUE_LEVEL } from '../core/constants';
import type { SaveData } from '../core/types';

interface CueShowroomProps {
  save: SaveData;
  onBack: () => void;
  onInspectCue: (cueId: string) => void;
  onPreviewVfx: () => void;
  onTryInPractice: (cueId: string) => void;
  onZoomChange: (zoom01: number) => void;
  onEquipCue: (cueId: string) => void;
  onUnlockCue: (cueId: string) => { ok: boolean; reason?: string };
  onUpgradeCue: (cueId: string) => { ok: boolean; reason?: string };
}

const PipGauge: React.FC<{ value: number; accent: string }> = ({ value, accent }) => {
  const full = Math.floor(value);
  const hasHalf = value - full >= 0.4;
  return (
    <div className="pip-bar">
      {Array.from({ length: 10 }).map((_, idx) => (
        <span
          key={idx}
          className={`pip-cell ${
            idx < full ? 'filled' : idx === full && hasHalf ? 'partial' : ''
          }`}
          style={
            idx < full
              ? { background: accent }
              : idx === full && hasHalf
                ? { background: accent, opacity: 0.48 }
                : undefined
          }
        />
      ))}
    </div>
  );
};

export const CueShowroom: React.FC<CueShowroomProps> = ({
  save,
  onBack,
  onInspectCue,
  onPreviewVfx,
  onTryInPractice,
  onZoomChange,
  onEquipCue,
  onUnlockCue,
  onUpgradeCue,
}) => {
  const [selectedId, setSelectedId] = useState(save.equippedCueId);
  const [zoom, setZoom] = useState(0.5);
  const [feedback, setFeedback] = useState<string | null>(null);

  useEffect(() => {
    onInspectCue(selectedId);
  }, [selectedId, onInspectCue]);

  const cue = getCueDef(selectedId);
  const rarityTheme = getRarityTheme(cue.rarity);
  const unlocked = save.unlockedCues.includes(cue.id);
  const equipped = save.equippedCueId === cue.id;
  const level = save.cueLevels[cue.id] ?? 1;
  const stats = getCueStatsAtLevel(cue, level);
  const upgradeCost = getCueUpgradeCost(cue, level);
  const isMaxLevel = level >= MAX_CUE_LEVEL;

  const handleUnlock = () => {
    const res = onUnlockCue(cue.id);
    if (!res.ok && res.reason) {
      setFeedback(res.reason);
      setTimeout(() => setFeedback(null), 2200);
    }
  };

  const handleUpgrade = () => {
    const res = onUpgradeCue(cue.id);
    if (!res.ok && res.reason) {
      setFeedback(res.reason);
      setTimeout(() => setFeedback(null), 2200);
    }
  };

  return (
    <div className="showroom-layout">
      <header className="showroom-header interactive">
        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          <button className="btn btn-ghost btn-sm" onClick={onBack}>
            <ArrowLeft size={15} strokeWidth={1.6} />
            Menu
          </button>
          <div>
            <div className="display" style={{ fontSize: 19, fontWeight: 600, lineHeight: 1 }}>
              CUE SHOWROOM
            </div>
            <div style={{ fontSize: 11, color: 'var(--text-secondary)', marginTop: 2 }}>
              Drag to inspect finish &amp; aura · tap Test VFX to fire strike
            </div>
          </div>
        </div>

        <div className="telemetry-bar">
          <button
            className="btn btn-secondary btn-sm"
            style={{
              minHeight: 28,
              padding: '0 10px',
              fontSize: 12,
              borderColor: rarityTheme.border,
              color: rarityTheme.color,
            }}
            onClick={onPreviewVfx}
          >
            <Sparkles size={13} strokeWidth={1.8} />
            Test VFX
          </button>
          <span className="v-divider" />
          <div className="telemetry-item" style={{ cursor: 'default' }}>
            <ZoomIn size={14} strokeWidth={1.6} />
            <input
              type="range"
              min={0.15}
              max={1.0}
              step={0.02}
              value={1.15 - zoom}
              onChange={(e) => {
                const z = 1.15 - Number(e.target.value);
                setZoom(z);
                onZoomChange(z);
              }}
              style={{ width: 72, accentColor: cue.accentColor }}
              aria-label="Inspect cue zoom"
            />
          </div>
          <span className="v-divider" />
          <div className="telemetry-item" style={{ cursor: 'default' }}>
            <Coins size={14} strokeWidth={1.6} />
            <span className="mono">{save.coins.toLocaleString()}</span>
          </div>
        </div>
      </header>

      <div className="showroom-middle">
        <aside
          className="panel inspector-card interactive"
          style={{ borderColor: rarityTheme.tierRank >= 4 ? rarityTheme.border : undefined }}
        >
          <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: 8 }}>
            <div>
              <h2 className="display" style={{ margin: 0, fontSize: 22, fontWeight: 600, lineHeight: 1.05 }}>
                {cue.name}
              </h2>
              <div style={{ fontSize: 12, color: 'var(--text-secondary)', marginTop: 2 }}>
                {cue.subtitle}
              </div>
            </div>
            <span
              className="rarity-tag"
              style={{
                color: rarityTheme.color,
                background: rarityTheme.bg,
                borderColor: rarityTheme.border,
                boxShadow: rarityTheme.glow,
              }}
            >
              {cue.rarity}
            </span>
          </div>

          <p style={{ margin: 0, fontSize: 12, color: 'var(--text-secondary)', lineHeight: 1.46 }}>
            {cue.description}
          </p>

          <div
            className="vfx-signature-pill"
            style={{
              borderColor: rarityTheme.border,
              background: rarityTheme.tierRank >= 4 ? 'rgba(255,255,255,0.045)' : 'rgba(255,255,255,0.03)',
            }}
          >
            <Sparkles size={13} strokeWidth={1.7} style={{ color: rarityTheme.color, flexShrink: 0 }} />
            <span>{cue.vfxSummary}</span>
          </div>

          <div className="brass-rule" />

          <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12 }}>
            <span style={{ color: 'var(--text-secondary)' }}>Spec Tier</span>
            <span className="mono" style={{ color: 'var(--text-primary)' }}>
              {unlocked ? `Lv ${level} / ${MAX_CUE_LEVEL}` : cue.unlockRequirementText}
            </span>
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: 7 }}>
            {[
              { label: 'Power', val: stats.power },
              { label: 'Aim', val: stats.aim },
              { label: 'Spin', val: stats.spin },
              { label: 'Time', val: stats.time },
            ].map((row) => (
              <div key={row.label} className="stat-row">
                <span>{row.label}</span>
                <PipGauge value={row.val} accent={cue.accentColor} />
                <span className="mono" style={{ textAlign: 'right', color: 'var(--text-primary)' }}>
                  {row.val.toFixed(1)}
                </span>
              </div>
            ))}
          </div>

          {feedback && <div style={{ fontSize: 12, color: 'var(--negative)' }}>{feedback}</div>}

          <div style={{ display: 'flex', gap: 8, marginTop: 2 }}>
            {unlocked ? (
              <>
                <button
                  className={`btn ${equipped ? 'btn-secondary' : 'btn-primary'}`}
                  style={{ flex: 1 }}
                  disabled={equipped}
                  onClick={() => onEquipCue(cue.id)}
                >
                  {equipped ? (
                    <>
                      <Check size={15} strokeWidth={1.8} />
                      Equipped
                    </>
                  ) : (
                    'Equip Cue'
                  )}
                </button>
                <button
                  className="btn btn-secondary"
                  disabled={isMaxLevel || save.coins < upgradeCost}
                  onClick={handleUpgrade}
                >
                  <ArrowUpCircle size={15} strokeWidth={1.6} />
                  {isMaxLevel ? 'Max' : `${upgradeCost}`}
                </button>
              </>
            ) : (
              <>
                <button className="btn btn-primary" style={{ flex: 1 }} onClick={handleUnlock}>
                  <Lock size={14} strokeWidth={1.6} />
                  {cue.unlockCost.toLocaleString()}
                </button>
                <button
                  className="btn btn-secondary"
                  title="Test-drive this cue on the 3D table in Practice Mode"
                  onClick={() => onTryInPractice(cue.id)}
                >
                  <Play size={14} strokeWidth={1.7} />
                  Try
                </button>
              </>
            )}
          </div>
        </aside>
      </div>

      <div className="carousel-strip interactive">
        {CUES_CATALOG.map((item) => {
          const isUnlocked = save.unlockedCues.includes(item.id);
          const isEquipped = save.equippedCueId === item.id;
          const theme = getRarityTheme(item.rarity);
          return (
            <button
              key={item.id}
              className={`item-pill ${selectedId === item.id ? 'selected' : ''}`}
              style={
                selectedId === item.id
                  ? { borderColor: theme.border, boxShadow: theme.glow }
                  : theme.tierRank >= 5
                    ? { borderColor: 'rgba(255,255,255,0.14)' }
                    : undefined
              }
              onClick={() => setSelectedId(item.id)}
            >
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 6 }}>
                <span
                  className="item-swatch"
                  style={{
                    background: item.accentColor,
                    boxShadow: theme.tierRank >= 4 ? `0 0 8px ${item.accentColor}` : undefined,
                  }}
                />
                <span className="mono" style={{ fontSize: 10, color: 'var(--text-muted)' }}>
                  {isEquipped ? 'Active' : isUnlocked ? `Lv ${save.cueLevels[item.id] ?? 1}` : 'Locked'}
                </span>
              </div>
              <span style={{ fontSize: 13, fontWeight: 500, whiteSpace: 'nowrap' }}>{item.name}</span>
              <span style={{ fontSize: 11, color: theme.color, fontWeight: theme.tierRank >= 4 ? 600 : 400 }}>
                {item.rarity}
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
};
