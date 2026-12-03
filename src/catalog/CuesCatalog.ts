import { MAX_CUE_LEVEL } from '../core/constants';
import type { CueDefinition, CueRarity, CueStats } from '../core/types';

export const CUES_CATALOG: CueDefinition[] = [
  {
    id: 'golden_monarch',
    name: 'GOLDEN MONARCH',
    subtitle: 'Hand-Engraved Lacquer & 24k Gold',
    rarity: 'Pro',
    description:
      'Piano-black lacquered birdseye maple butt inlaid with fluted 24k brushed gold crowns, mother-of-pearl diamonds, and balanced Irish linen wrap.',
    vfxSummary: 'Champagne Gold Spark Burst · Warm Brass Strike Resonance',
    baseStats: { power: 6, aim: 6, spin: 6, time: 6 },
    maxStats: { power: 8, aim: 8, spin: 8, time: 8 },
    unlockCost: 0,
    unlockRequirementText: 'Unlocked at start',
    minLevel: 1,
    accentColor: '#D8B572',
    primaryColor: '#161413',
    secondaryColor: '#D9B15F',
    effectStyle: 'gold',
  },
  {
    id: 'cyberstrike',
    name: 'CYBERSTRIKE',
    subtitle: '3K Vented Carbon Precision',
    rarity: 'Pro',
    description:
      'Low-deflection aerospace 3K carbon shaft paired with a CNC titanium hexagonal joint, diamond-knurled grip, and electric-cyan telemetry strips.',
    vfxSummary: 'Cyan Telemetry Pulse · Titanium Carbon Snap',
    baseStats: { power: 6, aim: 7, spin: 6, time: 6 },
    maxStats: { power: 8, aim: 9, spin: 8, time: 8 },
    unlockCost: 0,
    unlockRequirementText: 'Unlocked at start',
    minLevel: 1,
    accentColor: '#38BDF8',
    primaryColor: '#1A2029',
    secondaryColor: '#2EA8E6',
    effectStyle: 'cyber',
  },
  {
    id: 'frostbite',
    name: 'FROSTBITE',
    subtitle: 'Cryo-Crystalline Glazed Shaft',
    rarity: 'Master',
    description:
      'Satin glacial-composite shaft crowned with faceted refractive ice-crystal collars, frosted silver chevrons, and cold-steel counterbalance.',
    vfxSummary: 'Frost Flipbook Shatter · Chilling Mist Aura & Ice Chime',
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
      'Carved cocobolo rosewood and burnished copper butt adorned with swept wing guards, gilded feather inlays, and radiant ember lacquer.',
    vfxSummary: 'Phoenix Fire Flipbook Flash · Rising Ember Plume',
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
      'Dark forged Damascus-steel cue wrapped in sculpted dragon-scale relief collars with glowing recessed magma vents and crimson obsidian butt.',
    vfxSummary: 'Molten Magma Shaft Aura · Fire Burst & Ember Trail',
    baseStats: { power: 8, aim: 7, spin: 7, time: 7 },
    maxStats: { power: 10, aim: 9, spin: 9, time: 9 },
    unlockCost: 1400,
    unlockRequirementText: '1,400 Coins · Level 3',
    minLevel: 3,
    accentColor: '#EF4444',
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
      'Matte blackened-steel chassis with twin sculpted crescent collar blades, stitched obsidian leather wrap, and luminous jade-spectral inlays.',
    vfxSummary: 'Spectral Jade Wisp Aura · Ethereal Arc Trail & Glass Resonance',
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
    id: 'solaris_sovereign',
    name: 'SOLARIS SOVEREIGN',
    subtitle: 'Sunforged Aureate Corona',
    rarity: 'Extraordinary',
    description:
      'Hand-gilded white-gold & obsidian-sunburst tournament shaft crowned with an orbiting solar corona ring, radiant flame filigree, and an incandescent sunstone pommel.',
    vfxSummary: 'Solar Plasma Aura · Sunflare Flipbook Burst & Molten Gold Trail',
    baseStats: { power: 8, aim: 8, spin: 8, time: 8 },
    maxStats: { power: 10, aim: 9.5, spin: 9.5, time: 9.5 },
    unlockCost: 2400,
    unlockRequirementText: '2,400 Coins · Level 4',
    minLevel: 4,
    accentColor: '#FBBF24',
    primaryColor: '#2B1B0E',
    secondaryColor: '#F59E0B',
    effectStyle: 'solar',
  },
  {
    id: 'emerald_serpent',
    name: 'EMERALD SERPENT',
    subtitle: 'Coiled Imperial Jade & Gold',
    rarity: 'Extraordinary',
    description:
      'Hand-lacquered imperial jade cue entwined with a 3D helical golden serpent spine, twin fang joint guards, reptile-grain leather wrap, and a clawed jade pommel orb.',
    vfxSummary: 'Venomous Jade Mist Aura · Acid Spark Burst & Serpent Hiss Strike',
    baseStats: { power: 8, aim: 8.5, spin: 8.5, time: 7.5 },
    maxStats: { power: 9.5, aim: 10, spin: 10, time: 9 },
    unlockCost: 2700,
    unlockRequirementText: '2,700 Coins · Level 4',
    minLevel: 4,
    accentColor: '#10B981',
    primaryColor: '#0A241B',
    secondaryColor: '#059669',
    effectStyle: 'venom',
  },
  {
    id: 'stormbringer',
    name: 'STORMBRINGER EX',
    subtitle: 'High-Voltage Arc Conduit',
    rarity: 'Legend',
    description:
      'Aero-grade brushed storm titanium & cobalt carbon shaft armed with twin-coil Tesla arc conductors, illuminated plasma rails, and a live capacitor core.',
    vfxSummary: 'Live Shaft Lightning Arcs · Thunderclap Flipbook & Chain Sparks',
    baseStats: { power: 8.5, aim: 8, spin: 8, time: 8 },
    maxStats: { power: 10, aim: 10, spin: 9.5, time: 9.5 },
    unlockCost: 3100,
    unlockRequirementText: '3,100 Coins · Level 5',
    minLevel: 5,
    accentColor: '#60A5FA',
    primaryColor: '#0F1B2E',
    secondaryColor: '#2563EB',
    effectStyle: 'storm',
  },
  {
    id: 'sakura_katana',
    name: 'SAKURA KATANA',
    subtitle: 'Forged Tsuba & Cherry Blossom Silk',
    rarity: 'Legend',
    description:
      'Master-forged Japanese katana cue crowned with a brass-and-obsidian tsuba handguard, diamond-laced tsuka-ito silk hilt wrap, and crimson blossom lacquer.',
    vfxSummary: 'Drifting Sakura Petals · Rose-Gold Katana Slash & Koto Resonance',
    baseStats: { power: 8, aim: 9, spin: 8.5, time: 8 },
    maxStats: { power: 9.5, aim: 10, spin: 10, time: 9.5 },
    unlockCost: 3300,
    unlockRequirementText: '3,300 Coins · Level 5',
    minLevel: 5,
    accentColor: '#F472B6',
    primaryColor: '#29101C',
    secondaryColor: '#EC4899',
    effectStyle: 'sakura',
  },
  {
    id: 'voidwalker',
    name: 'VOIDWALKER',
    subtitle: 'Deep Nebula Obsidian',
    rarity: 'Mythic',
    description:
      'Anodized obsidian-violet barrel featuring three floating concentric gravity rings, starlight lacquer finish, and faceted amethyst inlays.',
    vfxSummary: 'Orbiting Void Halos · Arcane Vortex Flipbook & Nebula Ribbon',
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
      'Precision-cut crystal prism shaft segments joined with mirror-polished platinum collars, prismatic refractor rings, and diamond-knurled silver wrap.',
    vfxSummary: 'Prismatic Crystal Shimmer · Plasma Flare & Diamond Harmonic Chime',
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
  {
    id: 'abyssal_leviathan',
    name: 'ABYSSAL LEVIATHAN',
    subtitle: 'Bioluminescent Trench Trident',
    rarity: 'Mythic',
    description:
      'Deep-ocean mother-of-pearl & abyssal-teal cue armed with sculpted trident fin blades, glowing coral ribs, sharkskin wrap, and a caged luminous pearl pommel.',
    vfxSummary: 'Tidal Bioluminescent Aura · Aqua Vortex Surge & Sonar Pulse',
    baseStats: { power: 8.5, aim: 8.5, spin: 9, time: 8.5 },
    maxStats: { power: 10, aim: 10, spin: 10, time: 10 },
    unlockCost: 3900,
    unlockRequirementText: '3,900 Coins · Level 6',
    minLevel: 6,
    accentColor: '#22D3EE',
    primaryColor: '#071D26',
    secondaryColor: '#0891B2',
    effectStyle: 'abyss',
  },
  {
    id: 'chronos_celestial',
    name: 'CHRONOS CELESTIAL',
    subtitle: 'Astrolabe of Eternal Precision',
    rarity: 'Mythic',
    description:
      'Midnight-sapphire celestial wood & rose-gold cue featuring three counter-rotating armillary astrolabe rings, glowing constellation runes, and a suspended hourglass crystal.',
    vfxSummary: 'Rotating Rune Circle Aura · Celestial Vortex & Starlight Ribbon',
    baseStats: { power: 8.5, aim: 8.5, spin: 8.5, time: 9 },
    maxStats: { power: 10, aim: 10, spin: 10, time: 10 },
    unlockCost: 4200,
    unlockRequirementText: '4,200 Coins · Level 6',
    minLevel: 6,
    accentColor: '#F5D08A',
    primaryColor: '#0F1530',
    secondaryColor: '#6366F1',
    effectStyle: 'celestial',
  },
  {
    id: 'eclipse_singularity',
    name: 'ECLIPSE SINGULARITY',
    subtitle: 'Forbidden Event-Horizon Relic',
    rarity: 'Secret',
    description:
      'An impossible split-joint dark-matter cue bound by a hovering miniature singularity core, orbiting fractured obsidian shards, and a crimson-violet accretion corona.',
    vfxSummary: 'Void Singularity Core · Event-Horizon Implosion & Accretion Ribbon',
    baseStats: { power: 9, aim: 8.5, spin: 8.5, time: 8.5 },
    maxStats: { power: 10, aim: 10, spin: 10, time: 10 },
    unlockCost: 5500,
    unlockRequirementText: '5,500 Coins · Level 7 (or Win Tournament)',
    minLevel: 7,
    accentColor: '#F43F5E',
    primaryColor: '#09070D',
    secondaryColor: '#9333EA',
    effectStyle: 'eclipse',
    isSecret: true,
  },
  {
    id: 'astral_hypernova',
    name: 'ASTRAL HYPERNOVA',
    subtitle: 'Caged Prismatic Star Core',
    rarity: 'Secret',
    description:
      'Radiant white-platinum relic suspending a live miniature star inside four curved orbital blades, paired with rainbow-iridescent silk wrap and orbiting diamond satellites.',
    vfxSummary: 'Prismatic Star Aura · Supernova Dual-Flipbook & Aurora Bloom',
    baseStats: { power: 9, aim: 9, spin: 8.5, time: 9 },
    maxStats: { power: 10, aim: 10, spin: 10, time: 10 },
    unlockCost: 6200,
    unlockRequirementText: '6,200 Coins · Level 8 (or 5-Win Streak)',
    minLevel: 8,
    accentColor: '#FDE047',
    primaryColor: '#F1F5F9',
    secondaryColor: '#38BDF8',
    effectStyle: 'nova',
    isSecret: true,
  },
  {
    id: 'glitch_monarch',
    name: 'GLITCH MONARCH',
    subtitle: 'Prismatic Crystal & Chromatic Fracture',
    rarity: 'Secret',
    description:
      'Solid obsidian-indigo energy core encased inside separate refractive crystal shells with controlled transmission, spiraling cyan-magenta ribbon, orbiting prism halo, floating glitch shards, and dual holographic Crown emblems.',
    vfxSummary: 'Refractive Crystal Shells · Chromatic Glitch Sheath & Floating Shards',
    baseStats: { power: 9, aim: 9, spin: 9, time: 9 },
    maxStats: { power: 10, aim: 10, spin: 10, time: 10 },
    unlockCost: 0,
    unlockRequirementText: 'Special Prism Edition · Unlocked',
    minLevel: 1,
    accentColor: '#00E5FF',
    primaryColor: '#120E29',
    secondaryColor: '#D946EF',
    effectStyle: 'glitch',
    isSecret: true,
  },
  {
    id: 'golden_emperor',
    name: 'GOLDEN EMPEROR',
    subtitle: 'Living Serpent Cue · Imperial Edition',
    rarity: 'Secret',
    description:
      'Polished black metallic shaft inlaid with imperial gold diamond filigree and wrapped by a living 3D articulated ivory-and-gold dragon serpent that breathes, slithers, flicks its tongue, wakes on equip, and flashes golden energy on every shot.',
    vfxSummary: 'Living 3D Articulated Serpent · Equip Wake Roar & Golden Scale Surge',
    baseStats: { power: 9, aim: 9, spin: 9, time: 9 },
    maxStats: { power: 10, aim: 10, spin: 10, time: 10 },
    unlockCost: 0,
    unlockRequirementText: 'Imperial Serpent Edition · Unlocked',
    minLevel: 1,
    accentColor: '#F5C451',
    primaryColor: '#0D0E13',
    secondaryColor: '#F8F4EB',
    effectStyle: 'emperor',
    isSecret: true,
  },
  {
    id: 'hallow_reaper',
    name: 'HALLOW REAPER',
    subtitle: 'Limited Edition Spectral Jack-O’-Lantern',
    rarity: 'Limited Edition',
    description:
      'Gnarled haunted-wood forearm etched with molten flame veins, silver cobwebs, and silhouetted bats, joined by a carved glowing pumpkin orb to a royal purple mummy-wrapped grip blazing from within and crowned with a sculpted jack-o’-lantern pommel and curved flame horn.',
    vfxSummary: 'Dual Violet Ghost-Mist & Pumpkin-Fire Aura · Orbiting Spirits, Bats & Embers',
    baseStats: { power: 9.2, aim: 9.2, spin: 9.2, time: 9.0 },
    maxStats: { power: 10, aim: 10, spin: 10, time: 10 },
    unlockCost: 8500,
    unlockRequirementText: 'Limited Edition · 8,500 Coins',
    minLevel: 1,
    accentColor: '#FF8A1E',
    primaryColor: '#7E22CE',
    secondaryColor: '#2A1816',
    effectStyle: 'hallow',
    isLimitedEdition: true,
  },
];

export interface RarityTheme {
  color: string;
  bg: string;
  border: string;
  glow: string;
  tierRank: number;
}

export function getRarityTheme(rarity: CueRarity): RarityTheme {
  switch (rarity) {
    case 'Limited Edition':
      return {
        color: '#FFD07B',
        bg: 'linear-gradient(135deg, rgba(255,115,22,0.34), rgba(147,51,234,0.38))',
        border: 'rgba(255, 146, 43, 0.78)',
        glow: '0 0 22px rgba(255, 122, 24, 0.36), 0 0 14px rgba(168, 85, 247, 0.34)',
        tierRank: 8,
      };
    case 'Secret':
      return {
        color: '#FDA4AF',
        bg: 'linear-gradient(135deg, rgba(244,63,94,0.24), rgba(147,51,234,0.28))',
        border: 'rgba(244, 63, 94, 0.58)',
        glow: '0 0 18px rgba(244, 63, 94, 0.28)',
        tierRank: 7,
      };
    case 'Mythic':
      return {
        color: '#DDD6FE',
        bg: 'linear-gradient(135deg, rgba(167,139,250,0.22), rgba(245,208,138,0.18))',
        border: 'rgba(167, 139, 250, 0.52)',
        glow: '0 0 16px rgba(167, 139, 250, 0.22)',
        tierRank: 6,
      };
    case 'Legend':
      return {
        color: '#93C5FD',
        bg: 'linear-gradient(135deg, rgba(59,130,246,0.24), rgba(56,189,248,0.18))',
        border: 'rgba(96, 165, 250, 0.52)',
        glow: '0 0 16px rgba(59, 130, 246, 0.22)',
        tierRank: 5,
      };
    case 'Extraordinary':
      return {
        color: '#FDE68A',
        bg: 'linear-gradient(135deg, rgba(251,191,36,0.24), rgba(249,115,22,0.18))',
        border: 'rgba(251, 191, 36, 0.52)',
        glow: '0 0 14px rgba(251, 191, 36, 0.2)',
        tierRank: 4,
      };
    case 'Elite':
      return {
        color: '#FCA5A5',
        bg: 'rgba(239, 68, 68, 0.16)',
        border: 'rgba(239, 68, 68, 0.42)',
        glow: 'none',
        tierRank: 3,
      };
    case 'Master':
      return {
        color: '#7DD3FC',
        bg: 'rgba(56, 189, 248, 0.15)',
        border: 'rgba(125, 211, 252, 0.38)',
        glow: 'none',
        tierRank: 2,
      };
    default:
      return {
        color: '#D8B572',
        bg: 'rgba(216, 181, 114, 0.16)',
        border: 'rgba(216, 181, 114, 0.36)',
        glow: 'none',
        tierRank: 1,
      };
  }
}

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
    cue.rarity === 'Limited Edition'
      ? 760
      : cue.rarity === 'Secret'
        ? 620
        : cue.rarity === 'Mythic'
          ? 450
          : cue.rarity === 'Legend'
            ? 420
            : cue.rarity === 'Extraordinary'
              ? 380
              : cue.rarity === 'Elite'
                ? 340
                : cue.rarity === 'Master'
                  ? 240
                  : 160;
  return Math.round((rarityBase * Math.pow(1.45, currentLevel - 1)) / 10) * 10;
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
