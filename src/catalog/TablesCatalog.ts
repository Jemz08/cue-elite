import type {
  CustomizationOption,
  TableCustomization,
  TableDefinition,
  TableId,
} from '../core/types';

export const TABLES_CATALOG: TableDefinition[] = [
  {
    id: 'royal_oak',
    name: 'ROYAL OAK',
    subtitle: 'Private Club Heritage',
    description:
      'Fluted dark walnut cabinetry, worsted tournament emerald cloth, and hand-brushed brass corner castings.',
    unlockCost: 0,
    minLevel: 1,
    unlockRequirementText: 'Unlocked at start',
    defaultFeltId: 'felt_emerald',
    defaultRailId: 'rail_walnut',
    defaultPocketId: 'pocket_brass',
    defaultDecorId: 'decor_brass_diamonds',
    defaultLightingId: 'light_lounge_warm',
    accentHex: '#D4AF6A',
    feltHex: '#155D3D',
    railHex: '#432818',
    apronHex: '#2B180E',
    pocketHex: '#B68E46',
    ambientHex: '#221C16',
    keyLightHex: '#FFF1D6',
    emissiveAccentHex: '#D4AF6A',
    particleType: 'none',
  },
  {
    id: 'neon_pulse',
    name: 'NEON PULSE',
    subtitle: 'Carbon Precision Arena',
    description:
      'Matte twill carbon fiber rails with recessed electric-blue optical trim and high-contrast slate tournament cloth.',
    unlockCost: 600,
    minLevel: 2,
    unlockRequirementText: '600 Coins · Level 2',
    defaultFeltId: 'felt_slate_tour',
    defaultRailId: 'rail_carbon',
    defaultPocketId: 'pocket_titanium',
    defaultDecorId: 'decor_led_strip',
    defaultLightingId: 'light_arena_cool',
    accentHex: '#38BDF8',
    feltHex: '#143147',
    railHex: '#191D24',
    apronHex: '#101319',
    pocketHex: '#2C3440',
    ambientHex: '#0F1824',
    keyLightHex: '#E6F4FF',
    emissiveAccentHex: '#1FA8FF',
    particleType: 'pulse',
  },
  {
    id: 'inferno',
    name: 'INFERNO',
    subtitle: 'Volcanic Forged Basalt',
    description:
      'Chiseled dark volcanic stone rails inlaid with muted molten copper seams over deep charcoal-crimson baize.',
    unlockCost: 1100,
    minLevel: 3,
    unlockRequirementText: '1,100 Coins · Level 3',
    defaultFeltId: 'felt_crimson_dusk',
    defaultRailId: 'rail_basalt',
    defaultPocketId: 'pocket_forged_iron',
    defaultDecorId: 'decor_ember_seams',
    defaultLightingId: 'light_ember_glow',
    accentHex: '#EA6B2C',
    feltHex: '#4A181B',
    railHex: '#221D1D',
    apronHex: '#171212',
    pocketHex: '#3B2620',
    ambientHex: '#241310',
    keyLightHex: '#FFE4CC',
    emissiveAccentHex: '#E05A1E',
    particleType: 'embers',
  },
  {
    id: 'glacier',
    name: 'GLACIER',
    subtitle: 'Nordic Crystalline Frost',
    description:
      'Beveled frosted-crystal rails paired with brushed ice-chrome bolsters and clear arctic tournament felt.',
    unlockCost: 1600,
    minLevel: 4,
    unlockRequirementText: '1,600 Coins · Level 4',
    defaultFeltId: 'felt_arctic_blue',
    defaultRailId: 'rail_frosted_ice',
    defaultPocketId: 'pocket_ice_chrome',
    defaultDecorId: 'decor_crystal_sights',
    defaultLightingId: 'light_glacier_crisp',
    accentHex: '#7DD3FC',
    feltHex: '#184A63',
    railHex: '#7D99AE',
    apronHex: '#20313F',
    pocketHex: '#C4D7E4',
    ambientHex: '#132430',
    keyLightHex: '#F0F9FF',
    emissiveAccentHex: '#67C8F5',
    particleType: 'frost',
  },
  {
    id: 'phantom',
    name: 'PHANTOM',
    subtitle: 'Nero Marquina Sanctuary',
    description:
      'Veined black marble frame with smoked pewter castings and deep plum-slate felt accented by faint spectral pockets.',
    unlockCost: 2200,
    minLevel: 5,
    unlockRequirementText: '2,200 Coins · Level 5',
    defaultFeltId: 'felt_obsidian_plum',
    defaultRailId: 'rail_black_marble',
    defaultPocketId: 'pocket_smoked_silver',
    defaultDecorId: 'decor_spectral_rings',
    defaultLightingId: 'light_phantom_dusk',
    accentHex: '#A78BFA',
    feltHex: '#281E3B',
    railHex: '#17151C',
    apronHex: '#100E14',
    pocketHex: '#474352',
    ambientHex: '#1A1426',
    keyLightHex: '#EDE9FE',
    emissiveAccentHex: '#8B5CF6',
    particleType: 'ghost',
  },
  {
    id: 'celestial',
    name: 'CELESTIAL',
    subtitle: 'Astral Observatory Salon',
    description:
      'Midnight-indigo lacquered cabinet inlaid with brass star-chart sights and deep observatory navy baize.',
    unlockCost: 3000,
    minLevel: 6,
    unlockRequirementText: '3,000 Coins · Level 6',
    defaultFeltId: 'felt_astral_navy',
    defaultRailId: 'rail_celestial_lacquer',
    defaultPocketId: 'pocket_brass',
    defaultDecorId: 'decor_star_inlays',
    defaultLightingId: 'light_celestial_salon',
    accentHex: '#C7B07B',
    feltHex: '#17284D',
    railHex: '#161B33',
    apronHex: '#0F1326',
    pocketHex: '#C7A967',
    ambientHex: '#12172C',
    keyLightHex: '#E8EEFF',
    emissiveAccentHex: '#818CF8',
    particleType: 'stars',
  },
];

export const FELT_OPTIONS: CustomizationOption[] = [
  {
    id: 'felt_emerald',
    name: 'Championship Emerald',
    colorHex: '#155D3D',
    secondaryHex: '#104930',
    roughness: 0.92,
    metalness: 0.0,
    unlockCost: 0,
    textureKind: 'felt',
  },
  {
    id: 'felt_slate_tour',
    name: 'Tournament Slate',
    colorHex: '#143147',
    secondaryHex: '#0E2436',
    roughness: 0.9,
    metalness: 0.0,
    unlockCost: 200,
    textureKind: 'felt',
  },
  {
    id: 'felt_crimson_dusk',
    name: 'Bordeaux Velvet',
    colorHex: '#4A181B',
    secondaryHex: '#381114',
    roughness: 0.92,
    metalness: 0.0,
    unlockCost: 250,
    textureKind: 'felt',
  },
  {
    id: 'felt_arctic_blue',
    name: 'Arctic Steel',
    colorHex: '#184A63',
    secondaryHex: '#11374A',
    roughness: 0.88,
    metalness: 0.0,
    unlockCost: 300,
    textureKind: 'felt',
  },
  {
    id: 'felt_obsidian_plum',
    name: 'Phantom Plum',
    colorHex: '#281E3B',
    secondaryHex: '#1C142B',
    roughness: 0.91,
    metalness: 0.0,
    unlockCost: 350,
    textureKind: 'felt',
  },
  {
    id: 'felt_astral_navy',
    name: 'Observatory Navy',
    colorHex: '#17284D',
    secondaryHex: '#101C38',
    roughness: 0.9,
    metalness: 0.0,
    unlockCost: 400,
    textureKind: 'felt',
  },
];

export const RAIL_OPTIONS: CustomizationOption[] = [
  {
    id: 'rail_walnut',
    name: 'Dark Walnut',
    colorHex: '#432818',
    secondaryHex: '#2A170D',
    roughness: 0.36,
    metalness: 0.05,
    unlockCost: 0,
    textureKind: 'wood',
  },
  {
    id: 'rail_carbon',
    name: 'Twill Carbon',
    colorHex: '#1B1F26',
    secondaryHex: '#12151A',
    roughness: 0.28,
    metalness: 0.22,
    unlockCost: 250,
    textureKind: 'carbon',
  },
  {
    id: 'rail_basalt',
    name: 'Volcanic Basalt',
    colorHex: '#262120',
    secondaryHex: '#181414',
    roughness: 0.68,
    metalness: 0.12,
    unlockCost: 300,
    textureKind: 'stone',
  },
  {
    id: 'rail_frosted_ice',
    name: 'Frosted Crystal',
    colorHex: '#89A6BC',
    secondaryHex: '#59748A',
    roughness: 0.22,
    metalness: 0.18,
    unlockCost: 350,
    textureKind: 'ice',
  },
  {
    id: 'rail_black_marble',
    name: 'Nero Marble',
    colorHex: '#19171F',
    secondaryHex: '#353142',
    roughness: 0.18,
    metalness: 0.08,
    unlockCost: 400,
    textureKind: 'marble',
  },
  {
    id: 'rail_celestial_lacquer',
    name: 'Astral Lacquer',
    colorHex: '#181E38',
    secondaryHex: '#313966',
    roughness: 0.16,
    metalness: 0.2,
    unlockCost: 450,
    textureKind: 'celestial',
  },
];

export const POCKET_OPTIONS: CustomizationOption[] = [
  {
    id: 'pocket_brass',
    name: 'Brushed Brass',
    colorHex: '#C59E56',
    roughness: 0.28,
    metalness: 0.88,
    unlockCost: 0,
    textureKind: 'metal',
  },
  {
    id: 'pocket_titanium',
    name: 'Machined Titanium',
    colorHex: '#4B5563',
    roughness: 0.3,
    metalness: 0.85,
    unlockCost: 180,
    textureKind: 'metal',
  },
  {
    id: 'pocket_forged_iron',
    name: 'Forged Iron',
    colorHex: '#2D2523',
    roughness: 0.52,
    metalness: 0.78,
    unlockCost: 220,
    textureKind: 'metal',
  },
  {
    id: 'pocket_ice_chrome',
    name: 'Ice Chrome',
    colorHex: '#C6DCE8',
    roughness: 0.14,
    metalness: 0.94,
    unlockCost: 260,
    textureKind: 'metal',
  },
  {
    id: 'pocket_smoked_silver',
    name: 'Smoked Pewter',
    colorHex: '#575264',
    roughness: 0.26,
    metalness: 0.84,
    unlockCost: 280,
    textureKind: 'metal',
  },
];

export const DECOR_OPTIONS: CustomizationOption[] = [
  {
    id: 'decor_brass_diamonds',
    name: 'Brass Inlay Diamonds',
    colorHex: '#D4AF6A',
    roughness: 0.24,
    metalness: 0.9,
    unlockCost: 0,
    textureKind: 'metal',
  },
  {
    id: 'decor_led_strip',
    name: 'Pulse Fiber Trim',
    colorHex: '#38BDF8',
    roughness: 0.2,
    metalness: 0.4,
    unlockCost: 240,
    textureKind: 'metal',
  },
  {
    id: 'decor_ember_seams',
    name: 'Magma Copper Seams',
    colorHex: '#EA6B2C',
    roughness: 0.35,
    metalness: 0.6,
    unlockCost: 280,
    textureKind: 'metal',
  },
  {
    id: 'decor_crystal_sights',
    name: 'Crystal Sights',
    colorHex: '#BAE6FD',
    roughness: 0.12,
    metalness: 0.3,
    unlockCost: 300,
    textureKind: 'ice',
  },
  {
    id: 'decor_spectral_rings',
    name: 'Spectral Pocket Halos',
    colorHex: '#A78BFA',
    roughness: 0.25,
    metalness: 0.5,
    unlockCost: 320,
    textureKind: 'metal',
  },
  {
    id: 'decor_star_inlays',
    name: 'Constellation Brass',
    colorHex: '#E2C98A',
    roughness: 0.2,
    metalness: 0.92,
    unlockCost: 350,
    textureKind: 'metal',
  },
];

export interface LightingTheme {
  id: string;
  name: string;
  keyColor: string;
  keyIntensity: number;
  hemiSky: string;
  hemiGround: string;
  hemiIntensity: number;
  roomBg: string;
  fogColor: string;
  envIntensity: number;
  unlockCost: number;
}

export const LIGHTING_OPTIONS: LightingTheme[] = [
  {
    id: 'light_lounge_warm',
    name: 'Heritage Salon',
    keyColor: '#FFF1D8',
    keyIntensity: 2.9,
    hemiSky: '#FFEBD0',
    hemiGround: '#1F1812',
    hemiIntensity: 0.85,
    roomBg: '#12100E',
    fogColor: '#12100E',
    envIntensity: 0.72,
    unlockCost: 0,
  },
  {
    id: 'light_arena_cool',
    name: 'Broadcast Arena',
    keyColor: '#EFF7FF',
    keyIntensity: 3.1,
    hemiSky: '#C9E4FF',
    hemiGround: '#11161F',
    hemiIntensity: 0.9,
    roomBg: '#0C1017',
    fogColor: '#0C1017',
    envIntensity: 0.8,
    unlockCost: 200,
  },
  {
    id: 'light_ember_glow',
    name: 'Volcanic Hearth',
    keyColor: '#FFE4C7',
    keyIntensity: 2.85,
    hemiSky: '#FFC59E',
    hemiGround: '#24120F',
    hemiIntensity: 0.8,
    roomBg: '#140D0C',
    fogColor: '#140D0C',
    envIntensity: 0.7,
    unlockCost: 250,
  },
  {
    id: 'light_glacier_crisp',
    name: 'Nordic Daylight',
    keyColor: '#F3FAFF',
    keyIntensity: 3.05,
    hemiSky: '#CBEBFF',
    hemiGround: '#16242E',
    hemiIntensity: 0.95,
    roomBg: '#0E171F',
    fogColor: '#0E171F',
    envIntensity: 0.85,
    unlockCost: 250,
  },
  {
    id: 'light_phantom_dusk',
    name: 'Midnight Velvet',
    keyColor: '#F0EBFF',
    keyIntensity: 2.8,
    hemiSky: '#D5C7FA',
    hemiGround: '#191324',
    hemiIntensity: 0.82,
    roomBg: '#100D16',
    fogColor: '#100D16',
    envIntensity: 0.74,
    unlockCost: 300,
  },
  {
    id: 'light_celestial_salon',
    name: 'Observatory Hall',
    keyColor: '#ECF1FF',
    keyIntensity: 2.95,
    hemiSky: '#C7D2FE',
    hemiGround: '#13172B',
    hemiIntensity: 0.85,
    roomBg: '#0C1020',
    fogColor: '#0C1020',
    envIntensity: 0.78,
    unlockCost: 300,
  },
];

export function getTableDef(id: TableId): TableDefinition {
  return TABLES_CATALOG.find((t) => t.id === id) ?? TABLES_CATALOG[0];
}

export function getDefaultTableCustomization(tableId: TableId): TableCustomization {
  const def = getTableDef(tableId);
  return {
    tableId: def.id,
    feltId: def.defaultFeltId,
    railId: def.defaultRailId,
    pocketId: def.defaultPocketId,
    decorId: def.defaultDecorId,
    lightingId: def.defaultLightingId,
  };
}

export function getFeltOption(id: string): CustomizationOption {
  return FELT_OPTIONS.find((f) => f.id === id) ?? FELT_OPTIONS[0];
}

export function getRailOption(id: string): CustomizationOption {
  return RAIL_OPTIONS.find((r) => r.id === id) ?? RAIL_OPTIONS[0];
}

export function getPocketOption(id: string): CustomizationOption {
  return POCKET_OPTIONS.find((p) => p.id === id) ?? POCKET_OPTIONS[0];
}

export function getDecorOption(id: string): CustomizationOption {
  return DECOR_OPTIONS.find((d) => d.id === id) ?? DECOR_OPTIONS[0];
}

export function getLightingOption(id: string): LightingTheme {
  return LIGHTING_OPTIONS.find((l) => l.id === id) ?? LIGHTING_OPTIONS[0];
}
