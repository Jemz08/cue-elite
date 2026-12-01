import { MAX_CUE_LEVEL } from '../core/constants';
import type { CueDefinition, CueStats } from '../core/types';

export const CUES_CATALOG: CueDefinition[] = [
  {
    id: 'golden_monarch',
    name: 'GOLDEN MONARCH',
    subtitle: 'Hand-Engraved Lacquer & Gold',
    rarity: 'Pro',
    description:
      'Piano-black lacquered maple butt inlaid with fluted 24k brushed gold crowns and balanced leather linen wrap.',
    baseStats: { power: 6, aim: 6, spin: 6, time: 6 },
    maxStats: { power: 8, aim: 8, spin: 8, time: 8 },
    unlockCost: 0,
    unlockRequirementText: 'Unlocked at start',
    minLevel: 1,
    accentColor: '#D4AF6A',
    primaryColor: '#161413',
    secondaryColor: '#D9B15F',
    effectStyle: 'gold',
  },
  {
    id: 'cyberstrike',
    name: 'CYBERSTRIKE',
    subtitle: 'Vented Carbon Precision',
    rarity: 'Pro',
    description:
      'Low-deflection aerospace carbon shaft paired with a machined titanium joint and electric-blue telemetry ribs.',
    baseStats: { power: 6, aim: 7, spin: 6, time: 6 },
    maxStats: { power: 8, aim: 9, spin: 8, time: 8 },
    unlockCost: 0,
    unlockRequirementText: 'Unlocked at start',
    minLevel: 1,
    accentColor: '#38BDF8',
    primaryColor: '#1C222B',
    secondaryColor: '#2EA8E6',
    effectStyle: 'cyber',
  },
  {
    id: 'frostbite',
    name: 'FROSTBITE',
    subtitle: 'Crystalline Glazed Shaft',
    rarity: 'Master',
    description:
      'Satin frost-finished composite shaft with faceted ice-crystal collar bands and cold steel counterbalance.',
    baseStats: { power: 6, aim: 7, spin: 7, time: 7 },
    maxStats: { power: 8, aim: 9, spin: 9, time: 9 },
    unlockCost: 550,
    unlockRequirementText: '550 Coins · Level 2',
    minLevel: 2,
    accentColor: '#7DD3FC',
    primaryColor: '#BFD9E8',
    secondaryColor: '#3B82A6',
    effectStyle: 'frost',
  },
  {
    id: 'phoenix',
    name: 'PHOENIX',
    subtitle: 'Forged Crimson Featherwork',
    rarity: 'Master',
    description:
      'Carved rosewood and burnished copper butt adorned with swept wing guards and warm ember lacquer bands.',
    baseStats: { power: 7, aim: 6, spin: 7, time: 6 },
    maxStats: { power: 9, aim: 8, spin: 9, time: 8 },
    unlockCost: 900,
    unlockRequirementText: '900 Coins · Level 2',
    minLevel: 2,
    accentColor: '#F97316',
    primaryColor: '#4A1914',
    secondaryColor: '#EA580C',
    effectStyle: 'phoenix',
  },
  {
    id: 'dragons_wrath',
    name: "DRAGON'S WRATH",
    subtitle: 'Blackened Scale & Magma Core',
    rarity: 'Elite',
    description:
      'Dark forged metallic cue wrapped in sculpted dragon-scale relief rings with recessed molten crimson vents.',
    baseStats: { power: 8, aim: 7, spin: 7, time: 7 },
    maxStats: { power: 10, aim: 9, spin: 9, time: 9 },
    unlockCost: 1400,
    unlockRequirementText: '1,400 Coins · Level 3',
    minLevel: 3,
    accentColor: '#DC2626',
    primaryColor: '#1A1617',
    secondaryColor: '#B91C1C',
    effectStyle: 'flame',
  },
  {
    id: 'soul_reaper',
    name: 'SOUL REAPER',
    subtitle: 'Obsidian & Spectral Edge',
    rarity: 'Elite',
    description:
      'Matte dark steel chassis with sculpted crescent collar fins and restrained emerald-spectral inlay rings.',
    baseStats: { power: 7, aim: 8, spin: 8, time: 7 },
    maxStats: { power: 9, aim: 10, spin: 9, time: 9 },
    unlockCost: 1900,
    unlockRequirementText: '1,900 Coins · Level 4',
    minLevel: 4,
    accentColor: '#34D399',
    primaryColor: '#141918',
    secondaryColor: '#10B981',
    effectStyle: 'spectral',
  },
  {
    id: 'voidwalker',
    name: 'VOIDWALKER',
    subtitle: 'Deep Nebula Obsidian',
    rarity: 'Mythic',
    description:
      'Anodized obsidian-violet barrel featuring floating concentric joint rings and subtle astral dust finish.',
    baseStats: { power: 8, aim: 8, spin: 8, time: 8 },
    maxStats: { power: 10, aim: 10, spin: 10, time: 9 },
    unlockCost: 2600,
    unlockRequirementText: '2,600 Coins · Level 5',
    minLevel: 5,
    accentColor: '#A78BFA',
    primaryColor: '#181326',
    secondaryColor: '#7C3AED',
    effectStyle: 'void',
  },
  {
    id: 'diamond_phantom',
    name: 'DIAMOND PHANTOM',
    subtitle: 'Faceted Refractive Crystal',
    rarity: 'Mythic',
    description:
      'Precision-cut crystal prism shaft segments joined with mirror-polished platinum collars and diamond-knurled grip.',
    baseStats: { power: 8, aim: 8, spin: 8, time: 8 },
    maxStats: { power: 10, aim: 10, spin: 10, time: 10 },
    unlockCost: 3400,
    unlockRequirementText: '3,400 Coins · Level 6',
    minLevel: 6,
    accentColor: '#E2E8F0',
    primaryColor: '#D6E0EB',
    secondaryColor: '#94A3B8',
    effectStyle: 'diamond',
  },
];

export function getCueDef(id: string): CueDefinition {
  return CUES_CATALOG.find((c) => c.id === id) ?? CUES_CATALOG[0];
}

/** Calculate cue stats at a specific upgrade level (1..5) */
export function getCueStatsAtLevel(cue: CueDefinition, level: number): CueStats {
  const clamped = Math.max(1, Math.min(MAX_CUE_LEVEL, Math.round(level)));
  const t = (clamped - 1) / (MAX_CUE_LEVEL - 1);
  return {
    power: Number((cue.baseStats.power + (cue.maxStats.power - cue.baseStats.power) * t).toFixed(1)),
    aim: Number((cue.baseStats.aim + (cue.maxStats.aim - cue.baseStats.aim) * t).toFixed(1)),
    spin: Number((cue.baseStats.spin + (cue.maxStats.spin - cue.baseStats.spin) * t).toFixed(1)),
    time: Number((cue.baseStats.time + (cue.maxStats.time - cue.baseStats.time) * t).toFixed(1)),
  };
}

/** Coin cost to upgrade a cue from `currentLevel` to `currentLevel + 1` */
export function getCueUpgradeCost(cue: CueDefinition, currentLevel: number): number {
  if (currentLevel >= MAX_CUE_LEVEL) return 0;
  const rarityBase =
    cue.rarity === 'Mythic'
      ? 450
      : cue.rarity === 'Elite'
        ? 340
        : cue.rarity === 'Master'
          ? 240
          : 160;
  return Math.round(rarityBase * Math.pow(1.45, currentLevel - 1) / 10) * 10;
}

/**
 * Fair competitive balancing multipliers derived from cue stats.
 * High-tier cues feel noticeably refined without ever making skill unfair!
 */
export function getCueGameplayMultipliers(stats: CueStats): {
  powerScale: number;
  aimLengthFactor: number;
  spinScale: number;
  shotClockSeconds: number;
} {
  // Power: 93% (stat 5) to 102% (stat 10)
  const powerScale = 0.88 + stats.power * 0.014;
  // Aim line preview: 0.45 (stat 5) to 0.90 (stat 10)
  const aimLengthFactor = 0.25 + stats.aim * 0.065;
  // Spin precision/authority: 0.86 to 1.05
  const spinScale = 0.78 + stats.spin * 0.027;
  // Shot timer: 26s to 36s
  const shotClockSeconds = Math.round(22 + stats.time * 1.4);

  return { powerScale, aimLengthFactor, spinScale, shotClockSeconds };
}
