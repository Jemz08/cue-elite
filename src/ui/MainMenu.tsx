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
import type { ActiveScreen, PoolRuleSet, SaveData } from '../core/types';
import { canClaimDailyReward } from '../progression/ProgressionSystem';

interface MainMenuProps {
  save: SaveData;
  selectedRuleSet: PoolRuleSet;
  onSelectRuleSet: (ruleSet: PoolRuleSet) => void;
  isFullscreen: boolean;
  onToggleLandscapeFullscreen: () => void;
  onQuickPlay: () => void;
  onOpenScreen: (screen: ActiveScreen) => void;
  onStartPractice: () => void;
}

const RULE_SET_OPTIONS: Array<{ id: PoolRuleSet; label: string; caption: string }> = [
  { id: '8ball', label: '8-BALL', caption: 'Championship 8-Ball' },
  { id: '9ball', label: '9-BALL', caption: 'Championship 9-Ball' },
  { id: '10ball', label: '10-BALL', caption: 'Championship 10-Ball' },
];

/** Official CUE: ELITE championship game logo */
const OfficialGameLogo: React.FC = () => (
  <img
    src="./logo.webp"
    alt="CUE: ELITE"
    width={40}
    height={40}
    className="brand-logo-img"
    draggable={false}
  />
);

export const MainMenu: React.FC<MainMenuProps> = ({
  save,
  selectedRuleSet,
  onSelectRuleSet,
  isFullscreen,
  onToggleLandscapeFullscreen,
  onQuickPlay,
  onOpenScreen,
  onStartPractice,
}) => {
  const equippedCue = getCueDef(save.equippedCueId);
  const equippedTable = getTableDef(save.tableCustomization.tableId);
  const dailyAvailable = canClaimDailyReward(save);
  const activeRuleOption =
    RULE_SET_OPTIONS.find((r) => r.id === selectedRuleSet) ?? RULE_SET_OPTIONS[0];

  return (
    <div className="menu-shell">
      {/* Top Floating Vibrancy Pills */}
      <header className="masthead interactive">
        <div className="brand-plate">
          <OfficialGameLogo />
          <div>
            <h1 className="brand-wordmark">CUE: ELITE</h1>
            <div className="brand-caption">{activeRuleOption.caption}</div>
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

      {/* Bottom Dock: Mode Switcher (8-BALL / 9-BALL / 10-BALL) + Translucent Command Island */}
      <div className="menu-bottom-dock">
        <div
          className="ruleset-switcher interactive"
          role="radiogroup"
          aria-label="Select billiards game mode"
        >
          {RULE_SET_OPTIONS.map((opt) => {
            const active = selectedRuleSet === opt.id;
            return (
              <button
                key={opt.id}
                role="radio"
                aria-checked={active}
                className={`ruleset-pill ${active ? 'active' : ''}`}
                onClick={() => onSelectRuleSet(opt.id)}
              >
                {opt.label}
              </button>
            );
          })}
        </div>

        <nav className="command-island interactive" aria-label="Main navigation">
          <button className="island-play" onClick={onQuickPlay}>
            <Play size={16} strokeWidth={2.2} fill="currentColor" />
            PLAY {activeRuleOption.label}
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
    </div>
  );
};
