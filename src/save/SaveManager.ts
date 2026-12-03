import { getCueDef } from '../catalog/CuesCatalog';
import { getDefaultTableCustomization, TABLES_CATALOG } from '../catalog/TablesCatalog';
import { MAX_CUE_LEVEL, SAVE_VERSION } from '../core/constants';
import type { SaveData, TableId } from '../core/types';

export interface StorageAdapter {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

class MemoryStorage implements StorageAdapter {
  private map = new Map<string, string>();
  getItem(k: string): string | null {
    return this.map.get(k) ?? null;
  }
  setItem(k: string, v: string): void {
    this.map.set(k, v);
  }
  removeItem(k: string): void {
    this.map.delete(k);
  }
}

const PRIMARY_KEY = 'cue_elite_save_v1';
const BACKUP_KEY = 'cue_elite_save_v1_bak';

export function createDefaultSaveData(): SaveData {
  return {
    version: SAVE_VERSION,
    playerName: 'Player 1',
    level: 1,
    xp: 0,
    coins: 500,
    rating: 1000,
    unlockedCues: ['golden_monarch', 'cyberstrike', 'glitch_monarch', 'golden_emperor'],
    cueLevels: {
      golden_monarch: 1,
      cyberstrike: 1,
      glitch_monarch: 1,
      golden_emperor: 1,
    },
    equippedCueId: 'golden_monarch',
    unlockedTables: ['royal_oak'],
    unlockedOptions: [
      'felt_emerald',
      'rail_walnut',
      'pocket_brass',
      'decor_brass_diamonds',
      'light_lounge_warm',
    ],
    tableCustomization: getDefaultTableCustomization('royal_oak'),
    audio: {
      master: 0.88,
      sfx: 0.92,
      music: 0.62,
      ambience: 0.42,
    },
    controls: {
      aimSensitivity: 1.0,
      cameraShake: true,
      guideOpacity: 0.85,
      autoSwitchAimCamera: true,
      aimWheelPosition: 'bottom',
    },
    graphics: {
      quality: 'high',
      showFps: false,
    },
    career: {
      matchesPlayed: 0,
      matchesWon: 0,
      winStreak: 0,
      bestStreak: 0,
      ballsPotted: 0,
      eightBallWins: 0,
      tournamentsWon: 0,
    },
    dailyRewards: {
      streakDay: 0,
      lastClaimDate: null,
    },
    tournament: null,
  };
}

/**
 * Crash-safe versioned JSON save system with automatic backup fallback,
 * schema validation, and forward-compatible migration hooks.
 */
export class SaveManager {
  private storage: StorageAdapter;

  constructor(storage?: StorageAdapter) {
    if (storage) {
      this.storage = storage;
    } else if (typeof window !== 'undefined' && window.localStorage) {
      this.storage = window.localStorage;
    } else {
      this.storage = new MemoryStorage();
    }
  }

  load(): { data: SaveData; recoveredFromBackup: boolean } {
    const primary = this.tryParse(this.storage.getItem(PRIMARY_KEY));
    if (primary) {
      return { data: primary, recoveredFromBackup: false };
    }

    const backup = this.tryParse(this.storage.getItem(BACKUP_KEY));
    if (backup) {
      // Restore primary from valid backup
      this.save(backup);
      return { data: backup, recoveredFromBackup: true };
    }

    return { data: createDefaultSaveData(), recoveredFromBackup: false };
  }

  save(data: SaveData): boolean {
    try {
      const sanitized = this.validateAndSanitize(data);
      const serialized = JSON.stringify(sanitized);

      // Copy existing valid primary into backup slot first (crash safety)
      const prevPrimary = this.storage.getItem(PRIMARY_KEY);
      if (prevPrimary && this.tryParse(prevPrimary)) {
        this.storage.setItem(BACKUP_KEY, prevPrimary);
      }

      this.storage.setItem(PRIMARY_KEY, serialized);
      return true;
    } catch {
      return false;
    }
  }

  reset(): SaveData {
    this.storage.removeItem(PRIMARY_KEY);
    this.storage.removeItem(BACKUP_KEY);
    const fresh = createDefaultSaveData();
    this.save(fresh);
    return fresh;
  }

  private tryParse(raw: string | null): SaveData | null {
    if (!raw) return null;
    try {
      const parsed = JSON.parse(raw) as Partial<SaveData>;
      if (!parsed || typeof parsed !== 'object') return null;
      const version = Number(parsed.version ?? 0);
      if (!Number.isInteger(version) || version < 1 || version > SAVE_VERSION) {
        return null;
      }
      const migrated = this.migrate(parsed, version);
      return this.validateAndSanitize(migrated);
    } catch {
      return null;
    }
  }

  private migrate(raw: Partial<SaveData>, fromVersion: number): Partial<SaveData> {
    const data = { ...raw };
    let v = fromVersion;
    while (v < SAVE_VERSION) {
      // Future migrations go sequentially: v -> v+1
      v++;
    }
    data.version = SAVE_VERSION;
    return data;
  }

  private validateAndSanitize(raw: Partial<SaveData>): SaveData {
    const defaults = createDefaultSaveData();
    const validTableIds = new Set<TableId>(TABLES_CATALOG.map((t) => t.id));

    const unlockedCues = Array.isArray(raw.unlockedCues) && raw.unlockedCues.length > 0
      ? Array.from(
          new Set([
            ...raw.unlockedCues.filter((c): c is string => typeof c === 'string'),
            'glitch_monarch',
            'golden_emperor',
          ])
        )
      : defaults.unlockedCues;

    const equippedCueId =
      typeof raw.equippedCueId === 'string' && unlockedCues.includes(raw.equippedCueId)
        ? getCueDef(raw.equippedCueId).id
        : unlockedCues[0];

    const cueLevels: Record<string, number> = { ...defaults.cueLevels };
    if (raw.cueLevels && typeof raw.cueLevels === 'object') {
      for (const [k, v] of Object.entries(raw.cueLevels)) {
        cueLevels[k] = Math.max(1, Math.min(MAX_CUE_LEVEL, Math.round(Number(v) || 1)));
      }
    }
    for (const c of unlockedCues) {
      if (!cueLevels[c]) cueLevels[c] = 1;
    }

    const unlockedTables =
      Array.isArray(raw.unlockedTables) && raw.unlockedTables.length > 0
        ? Array.from(
            new Set(raw.unlockedTables.filter((t): t is TableId => validTableIds.has(t as TableId)))
          )
        : defaults.unlockedTables;

    const tc = raw.tableCustomization;
    const activeTableId: TableId =
      tc && validTableIds.has(tc.tableId) && unlockedTables.includes(tc.tableId)
        ? tc.tableId
        : unlockedTables[0];

    const tableDefault = getDefaultTableCustomization(activeTableId);
    const tableCustomization = {
      tableId: activeTableId,
      feltId: typeof tc?.feltId === 'string' ? tc.feltId : tableDefault.feltId,
      railId: typeof tc?.railId === 'string' ? tc.railId : tableDefault.railId,
      pocketId: typeof tc?.pocketId === 'string' ? tc.pocketId : tableDefault.pocketId,
      decorId: typeof tc?.decorId === 'string' ? tc.decorId : tableDefault.decorId,
      lightingId: typeof tc?.lightingId === 'string' ? tc.lightingId : tableDefault.lightingId,
    };

    const clamp01 = (v: unknown, fallback: number): number => {
      const n = Number(v);
      return Number.isFinite(n) ? Math.max(0, Math.min(1, n)) : fallback;
    };

    return {
      version: SAVE_VERSION,
      playerName:
        typeof raw.playerName === 'string' && raw.playerName.trim().length > 0
          ? raw.playerName.trim().slice(0, 18)
          : defaults.playerName,
      level: Math.max(1, Math.round(Number(raw.level) || 1)),
      xp: Math.max(0, Math.round(Number(raw.xp) || 0)),
      coins: Math.max(0, Math.round(Number(raw.coins) ?? defaults.coins)),
      rating: Math.max(100, Math.round(Number(raw.rating) || defaults.rating)),
      unlockedCues,
      cueLevels,
      equippedCueId,
      unlockedTables,
      unlockedOptions: Array.isArray(raw.unlockedOptions)
        ? Array.from(new Set([...defaults.unlockedOptions, ...raw.unlockedOptions]))
        : defaults.unlockedOptions,
      tableCustomization,
      audio: {
        master: clamp01(raw.audio?.master, defaults.audio.master),
        sfx: clamp01(raw.audio?.sfx, defaults.audio.sfx),
        music: clamp01(raw.audio?.music, defaults.audio.music),
        ambience: clamp01(raw.audio?.ambience, defaults.audio.ambience),
      },
      controls: {
        aimSensitivity: Math.max(
          0.5,
          Math.min(2.0, Number(raw.controls?.aimSensitivity) || defaults.controls.aimSensitivity)
        ),
        cameraShake:
          typeof raw.controls?.cameraShake === 'boolean'
            ? raw.controls.cameraShake
            : defaults.controls.cameraShake,
        guideOpacity: Math.max(
          0.35,
          Math.min(1.0, Number(raw.controls?.guideOpacity) || defaults.controls.guideOpacity)
        ),
        autoSwitchAimCamera:
          typeof raw.controls?.autoSwitchAimCamera === 'boolean'
            ? raw.controls.autoSwitchAimCamera
            : defaults.controls.autoSwitchAimCamera,
        aimWheelPosition:
          raw.controls?.aimWheelPosition === 'right' || raw.controls?.aimWheelPosition === 'bottom'
            ? raw.controls.aimWheelPosition
            : defaults.controls.aimWheelPosition,
      },
      graphics: {
        quality:
          raw.graphics?.quality === 'performance' ||
          raw.graphics?.quality === 'balanced' ||
          raw.graphics?.quality === 'high' ||
          raw.graphics?.quality === 'ultra'
            ? raw.graphics.quality
            : defaults.graphics.quality,
        showFps: Boolean(raw.graphics?.showFps),
      },
      career: {
        matchesPlayed: Math.max(0, Math.round(Number(raw.career?.matchesPlayed) || 0)),
        matchesWon: Math.max(0, Math.round(Number(raw.career?.matchesWon) || 0)),
        winStreak: Math.max(0, Math.round(Number(raw.career?.winStreak) || 0)),
        bestStreak: Math.max(0, Math.round(Number(raw.career?.bestStreak) || 0)),
        ballsPotted: Math.max(0, Math.round(Number(raw.career?.ballsPotted) || 0)),
        eightBallWins: Math.max(0, Math.round(Number(raw.career?.eightBallWins) || 0)),
        tournamentsWon: Math.max(0, Math.round(Number(raw.career?.tournamentsWon) || 0)),
      },
      dailyRewards: {
        streakDay: Math.max(0, Math.min(6, Math.round(Number(raw.dailyRewards?.streakDay) || 0))),
        lastClaimDate:
          typeof raw.dailyRewards?.lastClaimDate === 'string'
            ? raw.dailyRewards.lastClaimDate
            : null,
      },
      tournament: raw.tournament && typeof raw.tournament === 'object' ? raw.tournament : null,
    };
  }
}
