import React from 'react';
import {
  Award,
  ChevronRight,
  Coins,
  Gift,
  LayoutGrid,
  Maximize2,
  Minimize2,
  Play,
  Settings,
  SlidersHorizontal,
  Swords,
  Target,
  Trophy,
} from 'lucide-react';
import { getCueDef } from '../catalog/CuesCatalog';
import { getTableDef } from '../catalog/TablesCatalog';
import type { ActiveScreen, SaveData } from '../core/types';
import { canClaimDailyReward } from '../progression/ProgressionSystem';

interface MainMenuProps {
  save: SaveData;
  isFullscreen: boolean;
  onToggleLandscapeFullscreen: () => void;
  onQuickPlay: () => void;
  onOpenScreen: (screen: ActiveScreen) => void;
  onStartPractice: () => void;
}

/** Precision machined-brass crest — flat geometric vector */
const BrandCrest: React.FC = () => (
  <svg width="28" height="28" viewBox="0 0 28 28" fill="none" aria-hidden="true">
    <circle cx="14" cy="14" r="12.5" stroke="#D8B572" strokeWidth="1.25" fill="#121418" />
    <line x1="6.5" y1="21.5" x2="21.5" y2="6.5" stroke="#D8B572" strokeWidth="1.35" strokeLinecap="round" />
    <circle cx="14" cy="14" r="5" fill="#121418" stroke="#F6F3EC" strokeWidth="1.35" />
    <circle cx="14" cy="14" r="1.8" fill="#D8B572" />
  </svg>
);

export const MainMenu: React.FC<MainMenuProps> = ({
  save,
  isFullscreen,
  onToggleLandscapeFullscreen,
  onQuickPlay,
  onOpenScreen,
  onStartPractice,
}) => {
  const equippedCue = getCueDef(save.equippedCueId);
  const equippedTable = getTableDef(save.tableCustomization.tableId);
  const dailyAvailable = canClaimDailyReward(save);

  return (
    <div className="menu-shell">
      {/* Top Floating Vibrancy Pills */}
      <header className="masthead interactive">
        <div className="brand-plate">
          <BrandCrest />
          <div>
            <h1 className="brand-wordmark">CUE: ELITE</h1>
            <div className="brand-caption">Championship 8-Ball</div>
          </div>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: 7 }}>
          <div className="telemetry-bar">
            <button
              className="telemetry-item"
              onClick={() => onOpenScreen('PROFILE')}
              aria-label="Open player profile"
            >
              <Award size={15} strokeWidth={1.6} />
              <span>{save.playerName}</span>
              <span className="mono" style={{ color: 'var(--text-secondary)', fontSize: 12 }}>
                Lv {save.level}
              </span>
            </button>
            <span className="v-divider" />
            <div className="telemetry-item" style={{ cursor: 'default' }}>
              <Coins size={15} strokeWidth={1.6} />
              <span className="mono">{save.coins.toLocaleString()}</span>
            </div>
          </div>

          <div className="telemetry-actions">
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

            <button
              className="btn btn-ghost btn-icon"
              onClick={() => onOpenScreen('DAILY')}
              aria-label="Daily rewards"
              style={{ position: 'relative' }}
            >
              <Gift size={16} strokeWidth={1.6} />
              {dailyAvailable && <span className="dot-badge" />}
            </button>

            <button
              className="btn btn-ghost btn-icon"
              onClick={() => onOpenScreen('SETTINGS')}
              aria-label="Settings"
            >
              <Settings size={16} strokeWidth={1.6} />
            </button>
          </div>
        </div>
      </header>

      {/* Floating Apple-Style Translucent Command Island — leaves live 3D pool club completely open */}
      <nav className="command-island interactive" aria-label="Main navigation">
        <button className="island-play" onClick={onQuickPlay}>
          <Play size={16} strokeWidth={2.2} fill="currentColor" />
          PLAY MATCH
          <ChevronRight size={16} strokeWidth={2} />
        </button>

        <span className="v-divider" />

        <div className="island-group">
          <button className="island-btn" onClick={() => onOpenScreen('MATCH_SETUP')}>
            <span className="island-btn-title">
              <Swords size={14} strokeWidth={1.6} />
              AI Match
            </span>
            <span className="island-btn-sub">4 tiers</span>
          </button>

          <button className="island-btn" onClick={onStartPractice}>
            <span className="island-btn-title">
              <Target size={14} strokeWidth={1.6} />
              Practice
            </span>
            <span className="island-btn-sub">Free table</span>
          </button>

          <button className="island-btn" onClick={() => onOpenScreen('TOURNAMENT')}>
            <span className="island-btn-title">
              <Trophy size={14} strokeWidth={1.6} />
              Tournament
            </span>
            <span className="island-btn-sub">8-player</span>
          </button>

          <button className="island-btn" onClick={() => onOpenScreen('CUES')}>
            <span className="island-btn-title">
              <SlidersHorizontal size={14} strokeWidth={1.6} />
              Cues
            </span>
            <span className="island-btn-sub">
              <span className="swatch-chip" style={{ background: equippedCue.accentColor }} />
              {equippedCue.name}
            </span>
          </button>

          <button className="island-btn" onClick={() => onOpenScreen('TABLES')}>
            <span className="island-btn-title">
              <LayoutGrid size={14} strokeWidth={1.6} />
              Tables
            </span>
            <span className="island-btn-sub">
              <span className="swatch-pair">
                <span className="swatch-chip" style={{ background: equippedTable.feltHex }} />
                <span className="swatch-chip" style={{ background: equippedTable.accentHex }} />
              </span>
              {equippedTable.name}
            </span>
          </button>
        </div>
      </nav>
    </div>
  );
};
