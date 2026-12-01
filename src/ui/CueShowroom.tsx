import React, { useEffect, useState } from 'react';
import { ArrowLeft, ArrowUpCircle, Check, Coins, Lock, ZoomIn } from 'lucide-react';
import {
  CUES_CATALOG,
  getCueDef,
  getCueStatsAtLevel,
  getCueUpgradeCost,
} from '../catalog/CuesCatalog';
import { MAX_CUE_LEVEL } from '../core/constants';
import type { SaveData } from '../core/types';

interface CueShowroomProps {
  save: SaveData;
  onBack: () => void;
  onInspectCue: (cueId: string) => void;
  onZoomChange: (zoom01: number) => void;
  onEquipCue: (cueId: string) => void;
  onUnlockCue: (cueId: string) => { ok: boolean; reason?: string };
  onUpgradeCue: (cueId: string) => { ok: boolean; reason?: string };
}

export const CueShowroom: React.FC<CueShowroomProps> = ({
  save,
  onBack,
  onInspectCue,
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
        <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
          <button className="btn btn-ghost btn-sm" onClick={onBack}>
            <ArrowLeft size={16} strokeWidth={1.6} />
            Menu
          </button>
          <div>
            <div style={{ fontSize: 16, fontWeight: 500 }}>Cue Showroom</div>
            <div style={{ fontSize: 12, color: 'var(--text-secondary)' }}>
              Drag canvas to rotate · inspect craftsmanship
            </div>
          </div>
        </div>

        <div className="status-strip">
          <div className="stat-chip">
            <ZoomIn size={15} strokeWidth={1.5} />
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
              style={{ width: 84, accentColor: 'var(--accent)' }}
              aria-label="Inspect cue zoom"
            />
          </div>
          <div className="stat-chip">
            <Coins size={15} strokeWidth={1.5} />
            <span className="mono">{save.coins.toLocaleString()}</span>
          </div>
        </div>
      </header>

      <div className="showroom-middle">
        <aside className="panel inspector-card interactive">
          <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: 8 }}>
            <div>
              <h2 style={{ margin: 0, fontSize: 18, fontWeight: 600 }}>{cue.name}</h2>
              <div style={{ fontSize: 12, color: 'var(--text-secondary)', marginTop: 2 }}>
                {cue.subtitle}
              </div>
            </div>
            <span className="rarity-tag">{cue.rarity}</span>
          </div>

          <p style={{ margin: 0, fontSize: 12, color: 'var(--text-secondary)', lineHeight: 1.5 }}>
            {cue.description}
          </p>

          <div className="brass-rule" />

          <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12 }}>
            <span style={{ color: 'var(--text-secondary)' }}>Equipment Level</span>
            <span className="mono" style={{ color: 'var(--text-primary)' }}>
              {unlocked ? `Lv ${level} / ${MAX_CUE_LEVEL}` : cue.unlockRequirementText}
            </span>
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            {[
              { label: 'Power', val: stats.power },
              { label: 'Aim', val: stats.aim },
              { label: 'Spin', val: stats.spin },
              { label: 'Time', val: stats.time },
            ].map((row) => (
              <div key={row.label} className="stat-row">
                <span>{row.label}</span>
                <div className="stat-bar-bg">
                  <div className="stat-bar-fill" style={{ width: `${(row.val / 10) * 100}%` }} />
                </div>
                <span className="mono" style={{ textAlign: 'right', color: 'var(--text-primary)' }}>
                  {row.val.toFixed(1)}
                </span>
              </div>
            ))}
          </div>

          {feedback && (
            <div style={{ fontSize: 12, color: 'var(--negative)' }}>{feedback}</div>
          )}

          <div style={{ display: 'flex', gap: 8, marginTop: 4 }}>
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
              <button
                className="btn btn-primary"
                style={{ flex: 1 }}
                onClick={handleUnlock}
              >
                <Lock size={15} strokeWidth={1.6} />
                Unlock · {cue.unlockCost.toLocaleString()}
              </button>
            )}
          </div>
        </aside>
      </div>

      <div className="carousel-strip interactive">
        {CUES_CATALOG.map((item) => {
          const isUnlocked = save.unlockedCues.includes(item.id);
          const isEquipped = save.equippedCueId === item.id;
          return (
            <button
              key={item.id}
              className={`item-pill ${selectedId === item.id ? 'selected' : ''}`}
              onClick={() => setSelectedId(item.id)}
            >
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                <span className="item-swatch" style={{ background: item.accentColor }} />
                <span style={{ fontSize: 11, color: 'var(--text-muted)' }}>
                  {isEquipped ? 'Active' : isUnlocked ? `Lv ${save.cueLevels[item.id] ?? 1}` : 'Locked'}
                </span>
              </div>
              <span style={{ fontSize: 13, fontWeight: 500 }}>{item.name}</span>
              <span style={{ fontSize: 11, color: 'var(--text-secondary)' }}>{item.rarity}</span>
            </button>
          );
        })}
      </div>
    </div>
  );
};
