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
  User,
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
    <div className="menu-layout">
      <header className="menu-topbar interactive">
        <div className="brand-lockup">
          <h1 className="brand-title">
            <span className="brand-mark" />
            CUE: ELITE
          </h1>
          <span className="brand-sub">Championship 8-Ball Billiards</span>
        </div>

        <div className="status-strip">
          <button
            className="stat-chip"
            onClick={() => onOpenScreen('PROFILE')}
            aria-label="Open player profile"
          >
            <Award size={16} strokeWidth={1.5} />
            <span className="mono">Lv {save.level}</span>
          </button>

          <div className="stat-chip">
            <Coins size={16} strokeWidth={1.5} />
            <span className="mono">{save.coins.toLocaleString()}</span>
          </div>

          <button
            className="btn btn-ghost btn-icon"
            onClick={onToggleLandscapeFullscreen}
            aria-label={isFullscreen ? 'Exit fullscreen' : 'Fullscreen landscape'}
            title={isFullscreen ? 'Exit Fullscreen' : 'Fullscreen Landscape'}
          >
            {isFullscreen ? (
              <Minimize2 size={17} strokeWidth={1.5} />
            ) : (
              <Maximize2 size={17} strokeWidth={1.5} />
            )}
          </button>

          <button
            className="btn btn-ghost btn-icon"
            onClick={() => onOpenScreen('DAILY')}
            aria-label="Daily rewards"
            style={{ position: 'relative' }}
          >
            <Gift size={18} strokeWidth={1.5} />
            {dailyAvailable && (
              <span
                className="dot-badge"
                style={{ position: 'absolute', top: 8, right: 8 }}
              />
            )}
          </button>

          <button
            className="btn btn-ghost btn-icon"
            onClick={() => onOpenScreen('SETTINGS')}
            aria-label="Settings"
          >
            <Settings size={18} strokeWidth={1.5} />
          </button>
        </div>
      </header>

      <main className="menu-body">
        <nav className="menu-rail interactive" aria-label="Primary game modes">
          <button className="btn btn-primary menu-primary-btn" onClick={onQuickPlay}>
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: 10 }}>
              <Play size={18} strokeWidth={1.8} />
              Quick Match
            </span>
            <ChevronRight size={18} strokeWidth={1.8} />
          </button>

          <div className="menu-grid">
            <button className="menu-tile" onClick={() => onOpenScreen('MATCH_SETUP')}>
              <span className="menu-tile-label">
                <Swords size={16} strokeWidth={1.5} />
                AI Match
              </span>
              <span className="menu-tile-meta">4 skill tiers</span>
            </button>

            <button className="menu-tile" onClick={onStartPractice}>
              <span className="menu-tile-label">
                <Target size={16} strokeWidth={1.5} />
                Practice
              </span>
              <span className="menu-tile-meta">Spin &amp; placement</span>
            </button>

            <button className="menu-tile" onClick={() => onOpenScreen('TOURNAMENT')}>
              <span className="menu-tile-label">
                <Trophy size={16} strokeWidth={1.5} />
                Tournament
              </span>
              <span className="menu-tile-meta">8-player bracket</span>
            </button>

            <button className="menu-tile" onClick={() => onOpenScreen('PROFILE')}>
              <span className="menu-tile-label">
                <User size={16} strokeWidth={1.5} />
                Profile
              </span>
              <span className="menu-tile-meta mono">{save.rating} ELO</span>
            </button>
          </div>

          <div className="brass-rule" />

          <div className="menu-grid">
            <button className="menu-tile" onClick={() => onOpenScreen('CUES')}>
              <span className="menu-tile-label">
                <SlidersHorizontal size={16} strokeWidth={1.5} />
                Cues
              </span>
              <span className="menu-tile-meta">{equippedCue.name}</span>
            </button>

            <button className="menu-tile" onClick={() => onOpenScreen('TABLES')}>
              <span className="menu-tile-label">
                <LayoutGrid size={16} strokeWidth={1.5} />
                Tables
              </span>
              <span className="menu-tile-meta">{equippedTable.name}</span>
            </button>
          </div>
        </nav>
      </main>

      <footer className="menu-footer interactive">
        <div className="loadout-summary">
          <span>
            Table: <strong>{equippedTable.name}</strong>
          </span>
          <span>
            Cue: <strong>{equippedCue.name}</strong>{' '}
            <span className="mono">Lv {save.cueLevels[equippedCue.id] ?? 1}</span>
          </span>
          <span>
            Record:{' '}
            <strong className="mono">
              {save.career.matchesWon}W – {save.career.matchesPlayed - save.career.matchesWon}L
            </strong>
          </span>
        </div>
      </footer>
    </div>
  );
};
