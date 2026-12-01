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

/** Flat machined-brass emblem — two crossed cue tapers framing an 8-ball ring */
const BrandCrest: React.FC = () => (
  <svg width="28" height="28" viewBox="0 0 28 28" fill="none" aria-hidden="true">
    <rect
      x="1.5"
      y="1.5"
      width="25"
      height="25"
      rx="5"
      stroke="#D4AF6A"
      strokeWidth="1.4"
      fill="#121316"
    />
    <line x1="6" y1="22" x2="22" y2="6" stroke="#D4AF6A" strokeWidth="1.4" strokeLinecap="round" />
    <circle cx="14" cy="14" r="5.5" fill="#121316" stroke="#F3EFE6" strokeWidth="1.4" />
    <circle cx="14" cy="14" r="2" fill="#D4AF6A" />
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
      {/* Top Broadcast Masthead — leaves center 75% completely open to the live 3D table */}
      <header className="masthead interactive">
        <div className="brand-plate">
          <BrandCrest />
          <div>
            <h1 className="brand-wordmark">CUE: ELITE</h1>
            <div className="brand-caption">8-Ball Championship</div>
          </div>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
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

      {/* Bottom Architectural Championship Dock */}
      <nav className="menu-dock interactive" aria-label="Main navigation">
        <button className="dock-play-cta" onClick={onQuickPlay}>
          <Play size={17} strokeWidth={2.2} fill="currentColor" />
          PLAY MATCH
          <ChevronRight size={17} strokeWidth={2} />
        </button>

        <div className="dock-modes">
          <button className="dock-btn" onClick={() => onOpenScreen('MATCH_SETUP')}>
            <span className="dock-btn-title">
              <Swords size={15} strokeWidth={1.6} />
              AI Match
            </span>
            <span className="dock-btn-sub">4 skill tiers</span>
          </button>

          <button className="dock-btn" onClick={onStartPractice}>
            <span className="dock-btn-title">
              <Target size={15} strokeWidth={1.6} />
              Practice
            </span>
            <span className="dock-btn-sub">Free table &amp; spin</span>
          </button>

          <button className="dock-btn" onClick={() => onOpenScreen('TOURNAMENT')}>
            <span className="dock-btn-title">
              <Trophy size={15} strokeWidth={1.6} />
              Tournament
            </span>
            <span className="dock-btn-sub">8-player bracket</span>
          </button>

          <button className="dock-btn" onClick={() => onOpenScreen('CUES')}>
            <span className="dock-btn-title">
              <SlidersHorizontal size={15} strokeWidth={1.6} />
              Cues
            </span>
            <span className="dock-btn-sub" style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
              <span className="swatch-chip" style={{ background: equippedCue.accentColor }} />
              {equippedCue.name}
            </span>
          </button>

          <button className="dock-btn" onClick={() => onOpenScreen('TABLES')}>
            <span className="dock-btn-title">
              <LayoutGrid size={15} strokeWidth={1.6} />
              Tables
            </span>
            <span className="dock-btn-sub" style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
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
