import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Maximize2, Smartphone, X } from 'lucide-react';
import { getCueDef } from './catalog/CuesCatalog';
import { getDefaultTableCustomization } from './catalog/TablesCatalog';
import type {
  AIDifficulty,
  ActiveScreen,
  BallId,
  MatchState,
  PoolRuleSet,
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
import { GameHUD, type PlayCameraSelection } from './ui/GameHUD';
import { LoadingScreen } from './ui/LoadingScreen';
import { MainMenu } from './ui/MainMenu';
import {
  DailyRewardsModal,
  LiveUpdateModal,
  MatchSetupModal,
  ProfileModal,
  SettingsModal,
  TournamentModal,
} from './ui/Modals';
import { TableShowroom } from './ui/TableShowroom';
import {
  applyLiveUpdateAndReload,
  getInstalledBundleVersion,
  isNativeAndroidApp,
  openExternalApkDownload,
  requestLiveUpdateCheck,
  startLiveResourceDownload,
  subscribeLiveUpdateEvents,
  type LiveUpdateManifest,
} from './updater/LiveUpdateBridge';

const saveManager = new SaveManager();

async function enterLandscapeFullscreen(): Promise<void> {
  try {
    const el = document.documentElement;
    if (!document.fullscreenElement && el.requestFullscreen) {
      await el.requestFullscreen();
    }
    const orientation = screen.orientation as ScreenOrientation & {
      lock?: (mode: string) => Promise<void>;
    };
    if (orientation?.lock) {
      await orientation.lock('landscape');
    }
  } catch {
    // Some browsers disallow orientation lock outside fullscreen/installed PWA — safe fallback
  }
}

async function exitFullscreenSafe(): Promise<void> {
  try {
    if (document.fullscreenElement && document.exitFullscreen) {
      await document.exitFullscreen();
    }
    const orientation = screen.orientation as ScreenOrientation & { unlock?: () => void };
    orientation?.unlock?.();
  } catch {
    // Ignore
  }
}

function preloadImageAsset(src: string, timeoutMs = 1200): Promise<void> {
  return new Promise((resolve) => {
    if (typeof Image === 'undefined') {
      resolve();
      return;
    }
    let settled = false;
    const finish = () => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      resolve();
    };
    const timer = setTimeout(finish, timeoutMs);
    const img = new Image();
    img.onload = finish;
    img.onerror = finish;
    img.src = src;
    if (img.complete) finish();
  });
}

export const App: React.FC = () => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const engineRef = useRef<SceneEngine | null>(null);
  const inputRef = useRef<TouchInputController | null>(null);

  const [save, setSave] = useState<SaveData>(() => saveManager.load().data);
  const [screen, setScreen] = useState<ActiveScreen>('MENU');
  const screenRef = useRef<ActiveScreen>('MENU');
  screenRef.current = screen;

  const [bootProgress, setBootProgress] = useState(4);
  const [bootStage, setBootStage] = useState('Initializing championship arena');
  const [bootExiting, setBootExiting] = useState(false);
  const [bootDone, setBootDone] = useState(false);

  const [selectedRuleSet, setSelectedRuleSet] = useState<PoolRuleSet>('8ball');
  const [inGameSettingsOpen, setInGameSettingsOpen] = useState(false);

  const [matchState, setMatchState] = useState<MatchState | null>(null);
  const [pocketedOrder, setPocketedOrder] = useState<BallId[]>([]);
  const [spin, setSpin] = useState<SpinInput>({ side: 0, top: 0 });
  const [fineAim, setFineAim] = useState(false);
  const [cameraSelection, setCameraSelection] = useState<PlayCameraSelection>('TOP_VIEW');
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [isPortrait, setIsPortrait] = useState(() =>
    typeof window !== 'undefined' ? window.innerHeight > window.innerWidth : false
  );
  const [dismissedPortraitHint, setDismissedPortraitHint] = useState(false);

  const [fps, setFps] = useState(60);
  const [lastReward, setLastReward] = useState<MatchRewardResult | null>(null);
  const [callout, setCallout] = useState<{
    title: string;
    subtitle?: string;
    tone: 'neutral' | 'positive' | 'foul';
  } | null>(null);
  const calloutTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Native Android OTA Live Resource Update state
  const nativeApp = isNativeAndroidApp();
  const [bundleVersion, setBundleVersion] = useState<string>(() => getInstalledBundleVersion());
  const [updateStatusText, setUpdateStatusText] = useState<string | null>(null);
  const [updatePrompt, setUpdatePrompt] = useState<{
    currentVersion: string;
    manifest: LiveUpdateManifest;
    phase: 'prompt' | 'downloading' | 'verifying' | 'extracting' | 'ready' | 'error';
    progressPct: number;
    downloadedBytes: number;
    totalBytes: number;
    errorMessage: string | null;
  } | null>(null);

  useEffect(() => {
    if (!nativeApp) return;
    const unsub = subscribeLiveUpdateEvents((ev) => {
      if (ev.type === 'checking') {
        setUpdateStatusText('Checking GitHub for live updates...');
      } else if (ev.type === 'up_to_date') {
        setBundleVersion(ev.currentVersion);
        setUpdateStatusText('Up to date');
      } else if (ev.type === 'available') {
        setBundleVersion(ev.currentVersion);
        setUpdateStatusText(`Update ${ev.manifest.version} available`);
        setUpdatePrompt({
          currentVersion: ev.currentVersion,
          manifest: ev.manifest,
          phase: 'prompt',
          progressPct: 0,
          downloadedBytes: 0,
          totalBytes: ev.manifest.zipSizeBytes,
          errorMessage: null,
        });
      } else if (ev.type === 'progress') {
        setUpdatePrompt((prev) =>
          prev
            ? {
                ...prev,
                phase: ev.stage,
                progressPct: ev.percent,
                downloadedBytes: ev.downloadedBytes,
                totalBytes: ev.totalBytes,
              }
            : prev
        );
      } else if (ev.type === 'ready') {
        setBundleVersion(ev.version);
        setUpdateStatusText(`Installed ${ev.version} — reload ready`);
        setUpdatePrompt((prev) =>
          prev
            ? {
                ...prev,
                phase: 'ready',
                progressPct: 100,
                errorMessage: null,
              }
            : prev
        );
      } else if (ev.type === 'error') {
        setUpdateStatusText(ev.message);
        setUpdatePrompt((prev) =>
          prev
            ? {
                ...prev,
                phase: 'error',
                errorMessage: ev.message,
              }
            : prev
        );
      }
    });

    // Silently check for fresh GitHub live resources shortly after 3D engine boots
    const checkTimer = setTimeout(() => {
      requestLiveUpdateCheck();
    }, 1600);

    return () => {
      clearTimeout(checkTimer);
      unsub();
    };
  }, [nativeApp]);

  const commitSave = useCallback((updater: (prev: SaveData) => SaveData) => {
    setSave((prev) => {
      const next = updater(prev);
      saveManager.save(next);
      return next;
    });
  }, []);

  // Track screen orientation & fullscreen changes for responsive landscape UX
  useEffect(() => {
    const syncViewport = () => {
      setIsPortrait(window.innerHeight > window.innerWidth);
      setIsFullscreen(Boolean(document.fullscreenElement));
      engineRef.current?.resize();
    };
    window.addEventListener('resize', syncViewport);
    window.addEventListener('orientationchange', syncViewport);
    document.addEventListener('fullscreenchange', syncViewport);
    return () => {
      window.removeEventListener('resize', syncViewport);
      window.removeEventListener('orientationchange', syncViewport);
      document.removeEventListener('fullscreenchange', syncViewport);
    };
  }, []);

  const handleToggleLandscapeFullscreen = useCallback(() => {
    if (document.fullscreenElement) {
      void exitFullscreenSafe();
    } else {
      void enterLandscapeFullscreen();
    }
  }, []);

  // Initialize Three.js r187 SceneEngine and Multi-Touch Input Controller with real boot progress
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    let cancelled = false;
    let engine: SceneEngine | null = null;
    let input: TouchInputController | null = null;
    let unlockOnGesture: (() => void) | null = null;
    let finishExitTimer: ReturnType<typeof setTimeout> | null = null;
    let finishHoldTimer: ReturnType<typeof setTimeout> | null = null;
    let maxBootFailsafe: ReturnType<typeof setTimeout> | null = null;
    let finalized = false;

    const reportBoot = (pct: number, stage: string) => {
      if (cancelled) return;
      setBootProgress((prev) => Math.max(prev, Math.min(100, pct)));
      setBootStage(stage);
    };

    const completeBoot = () => {
      if (cancelled || finalized) return;
      finalized = true;
      if (maxBootFailsafe) {
        clearTimeout(maxBootFailsafe);
        maxBootFailsafe = null;
      }
      setBootProgress(100);
      setBootStage('Ready');
      // Let the player see the molten bar cleanly hit 100% before crossfading into the 3D table
      finishHoldTimer = setTimeout(() => {
        if (cancelled) return;
        setBootExiting(true);
        finishExitTimer = setTimeout(() => {
          if (!cancelled) setBootDone(true);
        }, 420);
      }, 280);
    };

    // Absolute safety ceiling so a stalled network or unusual WebView can never trap the loading screen
    maxBootFailsafe = setTimeout(completeBoot, 5800);

    const runBootPipeline = async () => {
      // Stage 1: Paint splash art immediately & preload key brand imagery
      reportBoot(10, 'Loading splash & profile');
      await Promise.all([
        preloadImageAsset('./loading-bg.webp', 900),
        preloadImageAsset('./logo.webp', 700),
      ]);
      if (cancelled) return;

      // Yield one frame so the loading screen renders visibly before WebGL allocates 3D meshes & PBR textures
      reportBoot(18, 'Building 3D arena & table');
      await new Promise<void>((r) => requestAnimationFrame(() => r()));
      if (cancelled) return;

      const initialSave = saveManager.load().data;
      engine = new SceneEngine(canvas, initialSave, {
        onMatchStateChange: (nextState) => {
          setMatchState({ ...nextState });
        },
        onPocketedOrderChange: (ordered) => {
          setPocketedOrder(ordered);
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
                const unlockedSecret = !finalSave.unlockedCues.includes('eclipse_singularity');
                finalSave = {
                  ...finalSave,
                  unlockedCues: unlockedSecret
                    ? [...finalSave.unlockedCues, 'eclipse_singularity']
                    : finalSave.unlockedCues,
                  cueLevels: unlockedSecret
                    ? { ...finalSave.cueLevels, eclipse_singularity: 1 }
                    : finalSave.cueLevels,
                  career: {
                    ...finalSave.career,
                    tournamentsWon: finalSave.career.tournamentsWon + 1,
                  },
                };
                if (unlockedSecret) {
                  engineRef.current?.events.emit('audio:cueEquip', {
                    cueEffect: 'eclipse',
                    rarity: 'Secret',
                  });
                  setCallout({
                    title: 'Secret Relic Unlocked',
                    subtitle: 'ECLIPSE SINGULARITY added to your showroom',
                    tone: 'positive',
                  });
                }
              }
            }

            // Unlock Secret relic ASTRAL HYPERNOVA on a 5-win streak!
            if (
              won &&
              finalSave.career.winStreak >= 5 &&
              !finalSave.unlockedCues.includes('astral_hypernova')
            ) {
              finalSave = {
                ...finalSave,
                unlockedCues: [...finalSave.unlockedCues, 'astral_hypernova'],
                cueLevels: { ...finalSave.cueLevels, astral_hypernova: 1 },
              };
              engineRef.current?.events.emit('audio:cueEquip', {
                cueEffect: 'nova',
                rarity: 'Secret',
              });
              setCallout({
                title: 'Secret Relic Unlocked',
                subtitle: 'ASTRAL HYPERNOVA unlocked via 5-win streak!',
                tone: 'positive',
              });
            }

            setLastReward(result);
            saveManager.save(finalSave);
            return finalSave;
          });
        },
      });

      input = new TouchInputController(canvas, engine, () => screenRef.current);
      engineRef.current = engine;
      inputRef.current = input;
      engine.start();

      // Eagerly boot & decode all 6 custom audio clips on launch (Android WebView allows autoplay immediately;
      // desktop browsers still decode all samples in RAM and resume cleanly on first tap/keypress)
      engine.audio.unlock();
      unlockOnGesture = () => {
        engine?.audio.unlock();
      };
      window.addEventListener('pointerdown', unlockOnGesture, { passive: true });
      window.addEventListener('keydown', unlockOnGesture);

      reportBoot(40, 'Loading custom audio (0/6)');

      // Stage 3: Track real fetch & decode of all 6 user-supplied audio clips (40% -> 68%)
      await engine.audio.preloadAllSamplesWithProgress((loaded, total) => {
        const pct = 40 + (loaded / Math.max(1, total)) * 28;
        reportBoot(pct, `Loading audio (${loaded}/${total})`);
      }, 2200);
      if (cancelled) return;

      // Stage 4: Preload VFX particle/flipbook WebP assets & compile WebGL2 shaders (68% -> 94%)
      reportBoot(70, 'Prewarming VFX & shaders');
      await engine.preloadStartupAssets((fraction, stage) => {
        reportBoot(70 + fraction * 24, stage);
      }, 2200);
      if (cancelled) return;

      // Stage 5: Confirm two live 3D frames have presented cleanly before lifting the curtain
      reportBoot(96, 'Finishing setup');
      await new Promise<void>((r) =>
        requestAnimationFrame(() => requestAnimationFrame(() => r()))
      );
      completeBoot();
    };

    void runBootPipeline();

    return () => {
      cancelled = true;
      if (maxBootFailsafe) clearTimeout(maxBootFailsafe);
      if (finishHoldTimer) clearTimeout(finishHoldTimer);
      if (finishExitTimer) clearTimeout(finishExitTimer);
      if (unlockOnGesture) {
        window.removeEventListener('pointerdown', unlockOnGesture);
        window.removeEventListener('keydown', unlockOnGesture);
      }
      if (calloutTimer.current) clearTimeout(calloutTimer.current);
      input?.dispose();
      engine?.dispose();
      engineRef.current = null;
      inputRef.current = null;
    };
  }, []);

  useEffect(() => {
    engineRef.current?.updateSaveSnapshot(save);
  }, [save]);

  const navigateScreen = useCallback((next: ActiveScreen) => {
    engineRef.current?.audio.unlock();
    engineRef.current?.events.emit('ui:click', { intensity: 'light' });
    engineRef.current?.events.emit('audio:screenChanged', { screen: next });
    setInGameSettingsOpen(false);
    setScreen(next);
    engineRef.current?.setScreenMode(next);
  }, []);

  const handleSelectRuleSet = useCallback((nextRuleSet: PoolRuleSet) => {
    setSelectedRuleSet(nextRuleSet);
    engineRef.current?.audio.unlock();
    engineRef.current?.events.emit('ui:click', { intensity: 'light' });
    engineRef.current?.setMenuPreviewRuleSet(nextRuleSet);
  }, []);

  const launchMatch = useCallback(
    (
      mode: 'quick' | 'ai' | 'practice' | 'tournament',
      difficulty: AIDifficulty,
      opponentName?: string,
      tournamentRound?: number,
      practiceCueId?: string,
      ruleSetOverride?: PoolRuleSet
    ) => {
      // Request landscape fullscreen automatically on Android mobile when launching a match
      if (window.innerHeight > window.innerWidth) {
        void enterLandscapeFullscreen();
      }
      const ruleSet = ruleSetOverride ?? selectedRuleSet;
      setInGameSettingsOpen(false);
      setLastReward(null);
      setPocketedOrder([]);
      setSpin({ side: 0, top: 0 });
      setFineAim(false);
      setCameraSelection('TOP_VIEW');
      setScreen('PLAYING');
      engineRef.current?.events.emit('audio:screenChanged', { screen: 'PLAYING' });
      engineRef.current?.startMatch({
        mode,
        ruleSet,
        difficulty,
        opponentName,
        tournamentRound,
        practiceCueId,
      });
    },
    [selectedRuleSet]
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
        engineRef.current?.audio.unlock();
        engineRef.current?.events.emit('audio:itemBuy', { category: 'cue' });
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
        engineRef.current?.audio.unlock();
        engineRef.current?.events.emit('audio:itemBuy', { category: 'upgrade' });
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
        engineRef.current?.audio.unlock();
        engineRef.current?.events.emit('audio:itemBuy', { category: 'table' });
      }
      return { ok: res.ok, reason: res.reason };
    },
    [save, commitSave]
  );

  const handleSelectTableOption = useCallback(
    (field: keyof Omit<TableCustomization, 'tableId'>, optionId: string, cost: number) => {
      const wasAlreadyOwned = save.unlockedOptions.includes(optionId) || cost <= 0;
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
      engineRef.current?.audio.unlock();
      if (!wasAlreadyOwned) {
        engineRef.current?.events.emit('audio:itemBuy', { category: 'option' });
      } else {
        engineRef.current?.events.emit('ui:click', { intensity: 'light' });
      }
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

      {!bootDone && (
        <LoadingScreen
          progress={bootProgress}
          stageLabel={bootStage}
          exiting={bootExiting}
        />
      )}

      {bootDone && save.graphics.showFps && <div className="fps-badge mono">{fps} FPS</div>}

      {/* One-Tap Android Landscape Fullscreen Prompt when held vertically */}
      {bootDone && isPortrait && !dismissedPortraitHint && (
        <div className="landscape-banner interactive">
          <Smartphone
            size={16}
            strokeWidth={1.6}
            style={{ color: 'var(--accent)', transform: 'rotate(90deg)' }}
          />
          <span style={{ fontSize: 12, color: 'var(--text-primary)' }}>
            Landscape view recommended
          </span>
          <button
            className="btn btn-primary btn-sm"
            style={{ minHeight: 30, padding: '0 10px' }}
            onClick={() => void enterLandscapeFullscreen()}
          >
            <Maximize2 size={13} strokeWidth={1.8} />
            Landscape
          </button>
          <button
            className="btn btn-ghost btn-icon"
            style={{ width: 28, minWidth: 28, height: 28 }}
            onClick={() => setDismissedPortraitHint(true)}
            aria-label="Dismiss"
          >
            <X size={14} strokeWidth={1.6} />
          </button>
        </div>
      )}

      <div className="ui-layer">
        {screen === 'MENU' && (
          <MainMenu
            save={save}
            selectedRuleSet={selectedRuleSet}
            onSelectRuleSet={handleSelectRuleSet}
            isFullscreen={isFullscreen}
            onToggleLandscapeFullscreen={handleToggleLandscapeFullscreen}
            onQuickPlay={() => launchMatch('quick', 'intermediate')}
            onOpenScreen={navigateScreen}
            onStartPractice={() => launchMatch('practice', 'beginner')}
          />
        )}

        {screen === 'PLAYING' && matchState && (
          <GameHUD
            matchState={matchState}
            balls={engineRef.current?.physics.getBalls() ?? []}
            pocketedOrder={pocketedOrder}
            playerLevel={save.level}
            equippedCueId={save.equippedCueId}
            unlockedCues={save.unlockedCues}
            spin={spin}
            fineAim={fineAim}
            cameraSelection={cameraSelection}
            aimWheelPosition={save.controls.aimWheelPosition}
            isFullscreen={isFullscreen}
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
            onWheelRotateAim={(deltaRad) => {
              engineRef.current?.rotateAimWheel(deltaRad);
            }}
            onToggleFineAim={() => {
              const next = !fineAim;
              setFineAim(next);
              engineRef.current?.setFineAim(next);
            }}
            onSelectCameraMode={(mode) => {
              setCameraSelection(mode);
              engineRef.current?.setPlayCameraMode(mode);
            }}
            onQuickEquipCue={(cueId) => {
              commitSave((prev) => ({ ...prev, equippedCueId: cueId }));
              const def = getCueDef(cueId);
              engineRef.current?.setEquippedCue(cueId);
              engineRef.current?.events.emit('audio:cueEquip', {
                cueEffect: def.effectStyle,
                rarity: def.rarity,
              });
            }}
            onOpenSettings={() => {
              engineRef.current?.audio.unlock();
              engineRef.current?.events.emit('ui:click', { intensity: 'light' });
              setInGameSettingsOpen(true);
            }}
            onResetCamera={() => {
              engineRef.current?.resetCamera();
            }}
            onToggleLandscapeFullscreen={handleToggleLandscapeFullscreen}
            onReplayLastShot={() => engineRef.current?.triggerReplayLastShot()}
            onConfirmPlacement={() => engineRef.current?.confirmBallPlacement()}
            onPracticePlaceBall={() => engineRef.current?.beginPracticeBallPlace()}
            onPracticeRepeat={() => engineRef.current?.repeatLastShotPractice()}
            onRematch={() => {
              setInGameSettingsOpen(false);
              setLastReward(null);
              setPocketedOrder([]);
              setSpin({ side: 0, top: 0 });
              setCameraSelection('TOP_VIEW');
              engineRef.current?.rematch();
            }}
            onReturnMenu={() => {
              setInGameSettingsOpen(false);
              engineRef.current?.returnToMenu(selectedRuleSet);
              engineRef.current?.events.emit('audio:screenChanged', { screen: 'MENU' });
              setScreen('MENU');
            }}
            onContinueTournament={() => {
              setInGameSettingsOpen(false);
              engineRef.current?.returnToMenu(selectedRuleSet);
              navigateScreen('TOURNAMENT');
            }}
          />
        )}

        {screen === 'CUES' && (
          <CueShowroom
            save={save}
            onBack={() => navigateScreen('MENU')}
            onInspectCue={(id) => engineRef.current?.setShowroomCue(id)}
            onPreviewVfx={() => engineRef.current?.previewShowroomCueVfx()}
            onTryInPractice={(id) => launchMatch('practice', 'beginner', undefined, undefined, id)}
            onZoomChange={(z) => engineRef.current?.setShowroomCueZoom(z)}
            onEquipCue={(id) => {
              commitSave((prev) => ({ ...prev, equippedCueId: id }));
              const def = getCueDef(id);
              engineRef.current?.events.emit('audio:cueEquip', {
                cueEffect: def.effectStyle,
                rarity: def.rarity,
              });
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
            ruleSet={selectedRuleSet}
            onChangeRuleSet={handleSelectRuleSet}
            onClose={() => navigateScreen('MENU')}
            onStartAI={(diff, rs) => launchMatch('ai', diff, undefined, undefined, undefined, rs)}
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
                engineRef.current?.audio.unlock();
                engineRef.current?.events.emit('audio:dailyReward', {});
              }
            }}
          />
        )}

        {(screen === 'SETTINGS' || (screen === 'PLAYING' && inGameSettingsOpen)) && (
          <SettingsModal
            save={save}
            onClose={() => {
              if (screen === 'SETTINGS') {
                navigateScreen('MENU');
              } else {
                engineRef.current?.events.emit('ui:click', { intensity: 'light' });
                setInGameSettingsOpen(false);
              }
            }}
            onUpdateSave={commitSave}
            onResetProgress={() => {
              const fresh = saveManager.reset();
              setSave(fresh);
            }}
            bundleVersion={bundleVersion}
            updateStatusText={updateStatusText}
            isNativeApp={nativeApp}
            onCheckLiveUpdates={() => requestLiveUpdateCheck()}
          />
        )}

        {updatePrompt && (
          <LiveUpdateModal
            currentVersion={updatePrompt.currentVersion}
            manifest={updatePrompt.manifest}
            phase={updatePrompt.phase}
            progressPct={updatePrompt.progressPct}
            downloadedBytes={updatePrompt.downloadedBytes}
            totalBytes={updatePrompt.totalBytes}
            errorMessage={updatePrompt.errorMessage}
            onDownload={() => {
              setUpdatePrompt((prev) =>
                prev ? { ...prev, phase: 'downloading', progressPct: 2, errorMessage: null } : prev
              );
              startLiveResourceDownload(updatePrompt.manifest);
            }}
            onApplyReload={() => applyLiveUpdateAndReload()}
            onOpenApk={
              updatePrompt.manifest.apkUrl
                ? () => openExternalApkDownload(updatePrompt.manifest.apkUrl!)
                : undefined
            }
            onDismiss={() => setUpdatePrompt(null)}
          />
        )}
      </div>
    </div>
  );
};
