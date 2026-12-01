import React, { useCallback, useEffect, useRef, useState } from 'react';
import { getDefaultTableCustomization } from './catalog/TablesCatalog';
import type {
  AIDifficulty,
  ActiveScreen,
  MatchState,
  SaveData,
  SpinInput,
  TableCustomization,
  TableId,
} from './core/types';
import { TouchInputController } from './input/TouchInputController';
import {
  addXpAndCoins,
  applyMatchCompletion,
  claimDailyReward,
  type MatchRewardResult,
  unlockCue,
  unlockCustomizationOption,
  unlockTable,
  upgradeCue,
} from './progression/ProgressionSystem';
import {
  createTournament,
  getActivePlayerTournamentMatch,
  recordTournamentPlayerResult,
} from './progression/TournamentManager';
import { SceneEngine } from './render/SceneEngine';
import { SaveManager } from './save/SaveManager';
import { CueShowroom } from './ui/CueShowroom';
import { GameHUD } from './ui/GameHUD';
import { MainMenu } from './ui/MainMenu';
import {
  DailyRewardsModal,
  MatchSetupModal,
  ProfileModal,
  SettingsModal,
  TournamentModal,
} from './ui/Modals';
import { TableShowroom } from './ui/TableShowroom';

const saveManager = new SaveManager();

export const App: React.FC = () => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const engineRef = useRef<SceneEngine | null>(null);
  const inputRef = useRef<TouchInputController | null>(null);

  const [save, setSave] = useState<SaveData>(() => saveManager.load().data);
  const [screen, setScreen] = useState<ActiveScreen>('MENU');
  const screenRef = useRef<ActiveScreen>('MENU');
  screenRef.current = screen;

  const [matchState, setMatchState] = useState<MatchState | null>(null);
  const [spin, setSpin] = useState<SpinInput>({ side: 0, top: 0 });
  const [fineAim, setFineAim] = useState(false);
  const [cameraLabel, setCameraLabel] = useState('Overview');
  const [fps, setFps] = useState(60);
  const [lastReward, setLastReward] = useState<MatchRewardResult | null>(null);
  const [callout, setCallout] = useState<{
    title: string;
    subtitle?: string;
    tone: 'neutral' | 'positive' | 'foul';
  } | null>(null);
  const calloutTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const commitSave = useCallback((updater: (prev: SaveData) => SaveData) => {
    setSave((prev) => {
      const next = updater(prev);
      saveManager.save(next);
      return next;
    });
  }, []);

  // Initialize Three.js r187 SceneEngine and Multi-Touch Input Controller once
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const initialSave = saveManager.load().data;
    const engine = new SceneEngine(canvas, initialSave, {
      onMatchStateChange: (nextState) => {
        setMatchState({ ...nextState });
      },
      onCallout: (nextCallout) => {
        setCallout(nextCallout);
        if (calloutTimer.current) clearTimeout(calloutTimer.current);
        calloutTimer.current = setTimeout(() => setCallout(null), 2600);
      },
      onFpsUpdate: (val) => setFps(val),
      onMatchComplete: ({ won, mode, difficulty, ballsPotted, wonByEightBall }) => {
        setSave((prev) => {
          const result = applyMatchCompletion({
            save: prev,
            mode,
            difficulty,
            won,
            ballsPotted,
            wonByEightBall,
          });
          let finalSave = result.updatedSave;

          if (mode === 'tournament' && finalSave.tournament) {
            const updatedBracket = recordTournamentPlayerResult(finalSave.tournament, won);
            finalSave = { ...finalSave, tournament: updatedBracket };
            if (updatedBracket.champion) {
              finalSave = addXpAndCoins(finalSave, 350, updatedBracket.grandPrize);
              finalSave = {
                ...finalSave,
                career: {
                  ...finalSave.career,
                  tournamentsWon: finalSave.career.tournamentsWon + 1,
                },
              };
            }
          }

          setLastReward(result);
          saveManager.save(finalSave);
          return finalSave;
        });
      },
    });

    const input = new TouchInputController(canvas, engine, () => screenRef.current);
    engine.start();

    engineRef.current = engine;
    inputRef.current = input;

    return () => {
      if (calloutTimer.current) clearTimeout(calloutTimer.current);
      input.dispose();
      engine.dispose();
      engineRef.current = null;
      inputRef.current = null;
    };
  }, []);

  // Sync updated SaveData into the live 3D engine (audio, graphics, table, cue)
  useEffect(() => {
    engineRef.current?.updateSaveSnapshot(save);
  }, [save]);

  const navigateScreen = useCallback((next: ActiveScreen) => {
    engineRef.current?.audio.unlock();
    engineRef.current?.events.emit('ui:click', { intensity: 'light' });
    setScreen(next);
    engineRef.current?.setScreenMode(next);
  }, []);

  const launchMatch = useCallback(
    (mode: 'quick' | 'ai' | 'practice' | 'tournament', difficulty: AIDifficulty, opponentName?: string, tournamentRound?: number) => {
      setLastReward(null);
      setSpin({ side: 0, top: 0 });
      setFineAim(false);
      setCameraLabel('Overview');
      setScreen('PLAYING');
      engineRef.current?.startMatch({ mode, difficulty, opponentName, tournamentRound });
    },
    []
  );

  const handleEnterTournament = useCallback(() => {
    const fee = 150;
    if (save.coins < fee) {
      return { ok: false, reason: `Need ${fee - save.coins} more coins to enter` };
    }
    commitSave((prev) => ({
      ...prev,
      coins: prev.coins - fee,
      tournament: createTournament(prev.playerName),
    }));
    return { ok: true };
  }, [save.coins, commitSave]);

  const handleUnlockCue = useCallback(
    (cueId: string) => {
      const res = unlockCue(save, cueId);
      if (res.ok && res.updatedSave) {
        commitSave(() => res.updatedSave!);
        engineRef.current?.events.emit('ui:click', { intensity: 'confirm' });
      }
      return { ok: res.ok, reason: res.reason };
    },
    [save, commitSave]
  );

  const handleUpgradeCue = useCallback(
    (cueId: string) => {
      const res = upgradeCue(save, cueId);
      if (res.ok && res.updatedSave) {
        commitSave(() => res.updatedSave!);
        engineRef.current?.events.emit('ui:click', { intensity: 'confirm' });
      }
      return { ok: res.ok, reason: res.reason };
    },
    [save, commitSave]
  );

  const handleUnlockTable = useCallback(
    (tableId: TableId) => {
      const res = unlockTable(save, tableId);
      if (res.ok && res.updatedSave) {
        commitSave(() => res.updatedSave!);
        engineRef.current?.events.emit('ui:click', { intensity: 'confirm' });
      }
      return { ok: res.ok, reason: res.reason };
    },
    [save, commitSave]
  );

  const handleSelectTableOption = useCallback(
    (field: keyof Omit<TableCustomization, 'tableId'>, optionId: string, cost: number) => {
      const res = unlockCustomizationOption(save, optionId, cost);
      if (!res.ok || !res.updatedSave) {
        return { ok: false, reason: res.reason };
      }
      const nextSave: SaveData = {
        ...res.updatedSave,
        tableCustomization: {
          ...res.updatedSave.tableCustomization,
          [field]: optionId,
        },
      };
      commitSave(() => nextSave);
      engineRef.current?.events.emit('ui:click', { intensity: 'light' });
      return { ok: true };
    },
    [save, commitSave]
  );

  const hasNextTournamentRound = Boolean(
    save.tournament && getActivePlayerTournamentMatch(save.tournament)
  );

  return (
    <div className="app-root">
      <canvas ref={canvasRef} className="webgl-canvas" />

      {save.graphics.showFps && <div className="fps-badge mono">{fps} FPS</div>}

      <div className="ui-layer">
        {screen === 'MENU' && (
          <MainMenu
            save={save}
            onQuickPlay={() => launchMatch('quick', 'intermediate')}
            onOpenScreen={navigateScreen}
            onStartPractice={() => launchMatch('practice', 'beginner')}
          />
        )}

        {screen === 'PLAYING' && matchState && (
          <GameHUD
            matchState={matchState}
            balls={engineRef.current?.physics.getBalls() ?? []}
            spin={spin}
            fineAim={fineAim}
            cameraLabel={cameraLabel}
            canReplay={Boolean(engineRef.current?.match.getLastReplay())}
            callout={callout}
            lastReward={lastReward}
            hasNextTournamentRound={hasNextTournamentRound}
            onPullPowerChange={(p) => engineRef.current?.setPullPower(p)}
            onReleaseShot={() => {
              engineRef.current?.releaseShot();
              setSpin({ side: 0, top: 0 });
            }}
            onSpinChange={(s) => {
              setSpin(s);
              engineRef.current?.setSpin(s);
            }}
            onToggleFineAim={() => {
              const next = !fineAim;
              setFineAim(next);
              engineRef.current?.setFineAim(next);
            }}
            onToggleCamera={() => {
              const mode = engineRef.current?.toggleCameraView();
              setCameraLabel(mode === 'OVERVIEW' ? 'Aim View' : 'Overview');
            }}
            onResetCamera={() => {
              engineRef.current?.resetCamera();
              setCameraLabel('Overview');
            }}
            onReplayLastShot={() => engineRef.current?.triggerReplayLastShot()}
            onConfirmPlacement={() => engineRef.current?.confirmBallPlacement()}
            onPracticePlaceBall={() => engineRef.current?.beginPracticeBallPlace()}
            onPracticeRepeat={() => engineRef.current?.repeatLastShotPractice()}
            onRematch={() => {
              setLastReward(null);
              setSpin({ side: 0, top: 0 });
              engineRef.current?.rematch();
            }}
            onReturnMenu={() => {
              engineRef.current?.returnToMenu();
              setScreen('MENU');
            }}
            onContinueTournament={() => {
              engineRef.current?.returnToMenu();
              navigateScreen('TOURNAMENT');
            }}
          />
        )}

        {screen === 'CUES' && (
          <CueShowroom
            save={save}
            onBack={() => navigateScreen('MENU')}
            onInspectCue={(id) => engineRef.current?.setShowroomCue(id)}
            onZoomChange={(z) => engineRef.current?.setShowroomCueZoom(z)}
            onEquipCue={(id) => {
              commitSave((prev) => ({ ...prev, equippedCueId: id }));
              engineRef.current?.events.emit('ui:click', { intensity: 'confirm' });
            }}
            onUnlockCue={handleUnlockCue}
            onUpgradeCue={handleUpgradeCue}
          />
        )}

        {screen === 'TABLES' && (
          <TableShowroom
            save={save}
            onBack={() => navigateScreen('MENU')}
            onPreviewCustomization={(c) => engineRef.current?.applyTableCustomization(c)}
            onSelectTable={(tableId) => {
              commitSave((prev) => ({
                ...prev,
                tableCustomization: getDefaultTableCustomization(tableId),
              }));
              engineRef.current?.events.emit('ui:click', { intensity: 'confirm' });
            }}
            onUnlockTable={handleUnlockTable}
            onSelectOption={handleSelectTableOption}
          />
        )}

        {screen === 'MATCH_SETUP' && (
          <MatchSetupModal
            onClose={() => navigateScreen('MENU')}
            onStartAI={(diff) => launchMatch('ai', diff)}
          />
        )}

        {screen === 'TOURNAMENT' && (
          <TournamentModal
            save={save}
            onClose={() => navigateScreen('MENU')}
            onEnterTournament={handleEnterTournament}
            onPlayRound={(opp, diff, round) => launchMatch('tournament', diff, opp, round)}
          />
        )}

        {screen === 'PROFILE' && (
          <ProfileModal
            save={save}
            onClose={() => navigateScreen('MENU')}
            onRename={(playerName) => commitSave((prev) => ({ ...prev, playerName }))}
          />
        )}

        {screen === 'DAILY' && (
          <DailyRewardsModal
            save={save}
            onClose={() => navigateScreen('MENU')}
            onClaim={() => {
              const res = claimDailyReward(save);
              if (res) {
                commitSave(() => res.updated);
                engineRef.current?.events.emit('ui:click', { intensity: 'confirm' });
              }
            }}
          />
        )}

        {screen === 'SETTINGS' && (
          <SettingsModal
            save={save}
            onClose={() => navigateScreen('MENU')}
            onUpdateSave={commitSave}
            onResetProgress={() => {
              const fresh = saveManager.reset();
              setSave(fresh);
            }}
          />
        )}
      </div>
    </div>
  );
};
