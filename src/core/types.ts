export interface Vec2 {
  x: number;
  z: number;
}

export interface Vec3 {
  x: number;
  y: number;
  z: number;
}

export interface Quat {
  x: number;
  y: number;
  z: number;
  w: number;
}

export type BallGroup = 'solid' | 'stripe';

export type BallId =
  | 0
  | 1
  | 2
  | 3
  | 4
  | 5
  | 6
  | 7
  | 8
  | 9
  | 10
  | 11
  | 12
  | 13
  | 14
  | 15;

export interface BallState {
  id: BallId;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  wx: number;
  wy: number;
  wz: number;
  qx: number;
  qy: number;
  qz: number;
  qw: number;
  pocketed: boolean;
  dropping: boolean;
  pocketIndex: number; // -1 if not pocketed
  dropProgress: number; // 0..1 animation while dropping into cup
  sleeping: boolean;
}

export interface SpinInput {
  /** -1 (full left english) to +1 (full right english) */
  side: number;
  /** -1 (full bottom/draw) to +1 (full top/follow) */
  top: number;
}

export interface ShotInput {
  /** Angle in radians on XZ plane: 0 = +X, PI/2 = +Z */
  angle: number;
  /** Normalized shot power 0.05..1.0 */
  power: number;
  spin: SpinInput;
}

export type GameMode = 'quick' | 'ai' | 'practice' | 'tournament';

export type PoolRuleSet = '8ball' | '9ball' | '10ball';

export type AimWheelPosition = 'bottom' | 'right';

export type AIDifficulty = 'beginner' | 'intermediate' | 'advanced' | 'expert';

export type PlayerSeat = 0 | 1; // 0 = human player, 1 = AI (or P2 in future multiplayer)

export type MatchPhase =
  | 'MENU'
  | 'MATCH_INIT'
  | 'AIMING'
  | 'SHOT_PREP'
  | 'SHOOTING'
  | 'SIMULATING'
  | 'SETTLING'
  | 'EVALUATING'
  | 'FOUL_NOTICE'
  | 'BALL_IN_HAND'
  | 'AI_THINKING'
  | 'VICTORY'
  | 'DEFEAT';

export type FoulReason =
  | 'NONE'
  | 'SCRATCH'
  | 'NO_CONTACT'
  | 'WRONG_BALL_FIRST'
  | 'NO_RAIL_AFTER_CONTACT'
  | 'ILLEGAL_BREAK'
  | 'EARLY_EIGHT_BALL'
  | 'SCRATCH_ON_EIGHT_BALL';

export interface ShotTelemetry {
  firstContactBallId: BallId | null;
  pocketedBalls: BallId[];
  cushionedBalls: Set<BallId>;
  cueScratched: boolean;
  railContactsAfterFirstHit: number;
  breakRailObjectBalls: Set<BallId>;
}

export interface ShotOutcome {
  foul: boolean;
  foulReason: FoulReason;
  ballInHand: boolean;
  kitchenOnly: boolean;
  nextTurn: PlayerSeat;
  keepTurn: boolean;
  assignedGroups: [BallGroup | null, BallGroup | null];
  newlyAssignedGroup: BallGroup | null;
  winner: PlayerSeat | null;
  respotEightBall: boolean;
  /** General money-ball respot target (8-ball on break, 9-ball on foul, 10-ball on break/foul) */
  respotBallId?: BallId | null;
  summary: string;
}

export interface MatchStats {
  shotsTaken: [number, number];
  ballsPotted: [number, number];
  foulsCommitted: [number, number];
  longestRun: [number, number];
  currentRun: [number, number];
  breakCompleted: boolean;
}

export interface MatchState {
  mode: GameMode;
  ruleSet: PoolRuleSet;
  difficulty: AIDifficulty;
  phase: MatchPhase;
  activeTurn: PlayerSeat;
  isBreakShot: boolean;
  groups: [BallGroup | null, BallGroup | null];
  ballInHand: boolean;
  kitchenOnly: boolean;
  shotTimer: number;
  maxShotTimer: number;
  lastFoulReason: FoulReason;
  lastSummary: string;
  winner: PlayerSeat | null;
  turnCount: number;
  playerNames: [string, string];
  stats: MatchStats;
  tournamentRound?: number;
}

export type CameraMode =
  | 'MENU_ORBIT'
  | 'AIM'
  | 'TOP_VIEW'
  | 'FREE_VIEW'
  | 'OVERVIEW'
  | 'SHOT_FOLLOW'
  | 'REPLAY'
  | 'SHOWROOM_CUE'
  | 'SHOWROOM_TABLE';

export type CueRarity =
  | 'Standard'
  | 'Pro'
  | 'Master'
  | 'Elite'
  | 'Extraordinary'
  | 'Legend'
  | 'Mythic'
  | 'Secret'
  | 'Limited Edition';

export type CueEffectStyle =
  | 'flame'
  | 'frost'
  | 'void'
  | 'gold'
  | 'cyber'
  | 'phoenix'
  | 'spectral'
  | 'diamond'
  | 'solar'
  | 'storm'
  | 'celestial'
  | 'eclipse'
  | 'venom'
  | 'sakura'
  | 'abyss'
  | 'nova'
  | 'glitch'
  | 'emperor'
  | 'hallow';

export interface CueStats {
  power: number; // 1..10
  aim: number;   // 1..10
  spin: number;  // 1..10
  time: number;  // 1..10
}

export interface CueDefinition {
  id: string;
  name: string;
  subtitle: string;
  rarity: CueRarity;
  description: string;
  vfxSummary: string;
  baseStats: CueStats;
  maxStats: CueStats;
  unlockCost: number;
  unlockRequirementText: string;
  minLevel: number;
  accentColor: string;
  primaryColor: string;
  secondaryColor: string;
  effectStyle: CueEffectStyle;
  isSecret?: boolean;
  isLimitedEdition?: boolean;
}

export type TableId =
  | 'royal_oak'
  | 'neon_pulse'
  | 'inferno'
  | 'glacier'
  | 'phantom'
  | 'celestial';

export interface TableDefinition {
  id: TableId;
  name: string;
  subtitle: string;
  description: string;
  unlockCost: number;
  minLevel: number;
  unlockRequirementText: string;
  defaultFeltId: string;
  defaultRailId: string;
  defaultPocketId: string;
  defaultDecorId: string;
  defaultLightingId: string;
  accentHex: string;
  feltHex: string;
  railHex: string;
  apronHex: string;
  pocketHex: string;
  ambientHex: string;
  keyLightHex: string;
  emissiveAccentHex: string;
  particleType: 'none' | 'embers' | 'frost' | 'ghost' | 'stars' | 'pulse';
}

export interface CustomizationOption {
  id: string;
  name: string;
  colorHex: string;
  secondaryHex?: string;
  roughness: number;
  metalness: number;
  unlockCost: number;
  textureKind: 'felt' | 'wood' | 'carbon' | 'stone' | 'ice' | 'marble' | 'celestial' | 'metal';
}

export interface TableCustomization {
  tableId: TableId;
  feltId: string;
  railId: string;
  pocketId: string;
  decorId: string;
  lightingId: string;
}

export type QualityPreset = 'performance' | 'balanced' | 'high' | 'ultra';

export interface AudioSettings {
  master: number;   // 0..1
  sfx: number;      // 0..1
  music: number;    // 0..1
  ambience: number; // 0..1
}

export interface ControlSettings {
  aimSensitivity: number; // 0.5..2.0
  cameraShake: boolean;
  guideOpacity: number;   // 0.4..1.0
  autoSwitchAimCamera: boolean;
  aimWheelPosition: AimWheelPosition;
}

export interface GraphicsSettings {
  quality: QualityPreset;
  showFps: boolean;
}

export interface PlayerCareerStats {
  matchesPlayed: number;
  matchesWon: number;
  winStreak: number;
  bestStreak: number;
  ballsPotted: number;
  eightBallWins: number;
  tournamentsWon: number;
}

export interface TournamentMatchSlot {
  id: string;
  round: 0 | 1 | 2; // 0 = QF, 1 = SF, 2 = Final
  playerA: string;
  playerB: string;
  difficultyB: AIDifficulty;
  winner: string | null;
  isPlayerMatch: boolean;
}

export interface TournamentState {
  active: boolean;
  name: string;
  entryFee: number;
  grandPrize: number;
  currentRound: 0 | 1 | 2;
  eliminated: boolean;
  champion: boolean;
  matches: TournamentMatchSlot[];
}

export interface DailyRewardState {
  streakDay: number; // 0..6
  lastClaimDate: string | null; // YYYY-MM-DD
}

export interface SaveData {
  version: number;
  playerName: string;
  level: number;
  xp: number;
  coins: number;
  rating: number;
  unlockedCues: string[];
  cueLevels: Record<string, number>; // cueId -> 1..5
  equippedCueId: string;
  unlockedTables: TableId[];
  unlockedOptions: string[];
  tableCustomization: TableCustomization;
  audio: AudioSettings;
  controls: ControlSettings;
  graphics: GraphicsSettings;
  career: PlayerCareerStats;
  dailyRewards: DailyRewardState;
  tournament: TournamentState | null;
}

export type ActiveScreen =
  | 'MENU'
  | 'PLAYING'
  | 'CUES'
  | 'TABLES'
  | 'TOURNAMENT'
  | 'PROFILE'
  | 'SETTINGS'
  | 'DAILY'
  | 'MATCH_SETUP';
