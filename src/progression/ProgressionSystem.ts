import { getCueDef, getCueUpgradeCost } from '../catalog/CuesCatalog';
import { getDefaultTableCustomization, getTableDef } from '../catalog/TablesCatalog';
import { MAX_CUE_LEVEL } from '../core/constants';
import type { AIDifficulty, GameMode, SaveData, TableId } from '../core/types';

export interface DailyRewardTier {
  day: number; // 1..7
  coins: number;
  xp: number;
  label: string;
}

export const DAILY_REWARD_SCHEDULE: DailyRewardTier[] = [
  { day: 1, coins: 200, xp: 60, label: 'Day 1' },
  { day: 2, coins: 300, xp: 80, label: 'Day 2' },
  { day: 3, coins: 400, xp: 100, label: 'Day 3' },
  { day: 4, coins: 500, xp: 120, label: 'Day 4' },
  { day: 5, coins: 650, xp: 150, label: 'Day 5' },
  { day: 6, coins: 850, xp: 180, label: 'Day 6' },
  { day: 7, coins: 1200, xp: 260, label: 'Championship Bonus' },
];

export function xpRequiredForLevel(level: number): number {
  return Math.round(180 + (level - 1) * 140 + (level - 1) * (level - 1) * 25);
}

export function getTodayIsoDate(now = new Date()): string {
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function canClaimDailyReward(save: SaveData, now = new Date()): boolean {
  const today = getTodayIsoDate(now);
  return save.dailyRewards.lastClaimDate !== today;
}

export function claimDailyReward(
  save: SaveData,
  now = new Date()
): { updated: SaveData; reward: DailyRewardTier } | null {
  if (!canClaimDailyReward(save, now)) return null;

  const today = getTodayIsoDate(now);
  const idx = save.dailyRewards.streakDay % DAILY_REWARD_SCHEDULE.length;
  const reward = DAILY_REWARD_SCHEDULE[idx];

  const updated = addXpAndCoins(save, reward.xp, reward.coins);
  updated.dailyRewards = {
    streakDay: (idx + 1) % DAILY_REWARD_SCHEDULE.length,
    lastClaimDate: today,
  };

  return { updated, reward };
}

export function addXpAndCoins(save: SaveData, xpGain: number, coinsGain: number): SaveData {
  let level = save.level;
  let xp = save.xp + Math.max(0, Math.round(xpGain));
  while (xp >= xpRequiredForLevel(level)) {
    xp -= xpRequiredForLevel(level);
    level++;
  }

  return {
    ...save,
    level,
    xp,
    coins: Math.max(0, save.coins + Math.round(coinsGain)),
  };
}

export interface MatchRewardResult {
  coinsEarned: number;
  xpEarned: number;
  ratingDelta: number;
  leveledUp: boolean;
  updatedSave: SaveData;
}

export function applyMatchCompletion(params: {
  save: SaveData;
  mode: GameMode;
  difficulty: AIDifficulty;
  won: boolean;
  ballsPotted: number;
  wonByEightBall: boolean;
}): MatchRewardResult {
  const { save, mode, difficulty, won, ballsPotted, wonByEightBall } = params;

  const diffMult: Record<AIDifficulty, number> = {
    beginner: 1.0,
    intermediate: 1.35,
    advanced: 1.8,
    expert: 2.4,
  };

  const baseWinCoins = mode === 'tournament' ? 320 : 180;
  const baseLossCoins = 45;
  const coinsEarned =
    mode === 'practice'
      ? Math.min(40, ballsPotted * 5)
      : Math.round((won ? baseWinCoins : baseLossCoins) * diffMult[difficulty] + ballsPotted * 8);

  const xpEarned =
    mode === 'practice'
      ? Math.min(35, ballsPotted * 4)
      : Math.round((won ? 110 : 40) * diffMult[difficulty] + ballsPotted * 6);

  const ratingDelta =
    mode === 'practice'
      ? 0
      : won
        ? Math.round(18 * diffMult[difficulty])
        : -Math.round(12 / diffMult[difficulty]);

  const prevLevel = save.level;
  let updated = addXpAndCoins(save, xpEarned, coinsEarned);
  const winStreak = won ? save.career.winStreak + 1 : 0;

  updated = {
    ...updated,
    rating: Math.max(100, save.rating + ratingDelta),
    career: {
      ...save.career,
      matchesPlayed:
        mode === 'practice' ? save.career.matchesPlayed : save.career.matchesPlayed + 1,
      matchesWon:
        mode === 'practice' ? save.career.matchesWon : save.career.matchesWon + (won ? 1 : 0),
      winStreak: mode === 'practice' ? save.career.winStreak : winStreak,
      bestStreak: Math.max(save.career.bestStreak, winStreak),
      ballsPotted: save.career.ballsPotted + ballsPotted,
      eightBallWins: save.career.eightBallWins + (won && wonByEightBall ? 1 : 0),
    },
  };

  return {
    coinsEarned,
    xpEarned,
    ratingDelta,
    leveledUp: updated.level > prevLevel,
    updatedSave: updated,
  };
}

export function unlockCue(
  save: SaveData,
  cueId: string
): { ok: boolean; reason?: string; updatedSave?: SaveData } {
  if (save.unlockedCues.includes(cueId)) return { ok: true, updatedSave: save };
  const cue = getCueDef(cueId);
  if (save.level < cue.minLevel) {
    return { ok: false, reason: `Requires Level ${cue.minLevel}` };
  }
  if (save.coins < cue.unlockCost) {
    return { ok: false, reason: `Need ${cue.unlockCost - save.coins} more coins` };
  }
  return {
    ok: true,
    updatedSave: {
      ...save,
      coins: save.coins - cue.unlockCost,
      unlockedCues: [...save.unlockedCues, cueId],
      cueLevels: { ...save.cueLevels, [cueId]: 1 },
      equippedCueId: cueId,
    },
  };
}

export function upgradeCue(
  save: SaveData,
  cueId: string
): { ok: boolean; reason?: string; updatedSave?: SaveData } {
  if (!save.unlockedCues.includes(cueId)) {
    return { ok: false, reason: 'Cue is locked' };
  }
  const cue = getCueDef(cueId);
  const currLevel = save.cueLevels[cueId] ?? 1;
  if (currLevel >= MAX_CUE_LEVEL) {
    return { ok: false, reason: 'Maximum level reached' };
  }
  const cost = getCueUpgradeCost(cue, currLevel);
  if (save.coins < cost) {
    return { ok: false, reason: `Need ${cost - save.coins} more coins` };
  }
  return {
    ok: true,
    updatedSave: {
      ...save,
      coins: save.coins - cost,
      cueLevels: { ...save.cueLevels, [cueId]: currLevel + 1 },
    },
  };
}

export function unlockTable(
  save: SaveData,
  tableId: TableId
): { ok: boolean; reason?: string; updatedSave?: SaveData } {
  if (save.unlockedTables.includes(tableId)) return { ok: true, updatedSave: save };
  const table = getTableDef(tableId);
  if (save.level < table.minLevel) {
    return { ok: false, reason: `Requires Level ${table.minLevel}` };
  }
  if (save.coins < table.unlockCost) {
    return { ok: false, reason: `Need ${table.unlockCost - save.coins} more coins` };
  }
  const nextCustom = getDefaultTableCustomization(tableId);
  return {
    ok: true,
    updatedSave: {
      ...save,
      coins: save.coins - table.unlockCost,
      unlockedTables: [...save.unlockedTables, tableId],
      unlockedOptions: Array.from(
        new Set([
          ...save.unlockedOptions,
          table.defaultFeltId,
          table.defaultRailId,
          table.defaultPocketId,
          table.defaultDecorId,
          table.defaultLightingId,
        ])
      ),
      tableCustomization: nextCustom,
    },
  };
}

export function unlockCustomizationOption(
  save: SaveData,
  optionId: string,
  cost: number
): { ok: boolean; reason?: string; updatedSave?: SaveData } {
  if (save.unlockedOptions.includes(optionId)) {
    return { ok: true, updatedSave: save };
  }
  if (save.coins < cost) {
    return { ok: false, reason: `Need ${cost - save.coins} more coins` };
  }
  return {
    ok: true,
    updatedSave: {
      ...save,
      coins: save.coins - cost,
      unlockedOptions: [...save.unlockedOptions, optionId],
    },
  };
}
