export type FactionId = 'alliance' | 'citadel' | 'freefolk' | 'syndicate';

export type RoleType =
  | 'civilian'
  | 'builder'
  | 'scholar'
  | 'hero'
  | 'villain'
  | 'leader';

export type EmotionType =
  | 'calm'
  | 'joy'
  | 'determined'
  | 'anger'
  | 'fear'
  | 'grief';

export type QuirkRank = 'C' | 'B' | 'A' | 'S' | 'EX';

export type QuirkElement =
  | 'power'
  | 'fire'
  | 'ice'
  | 'shadow'
  | 'light'
  | 'lightning'
  | 'gravity'
  | 'wind'
  | 'steel'
  | 'sound';

export type EraLevel = 1 | 2 | 3 | 4 | 5;

export type BuildingType =
  | 'tent'
  | 'hut'
  | 'shop'
  | 'apartment'
  | 'park'
  | 'shrine'
  | 'farm'
  | 'hall'
  | 'factory'
  | 'academy'
  | 'tower'
  | 'spire'
  | 'monument'
  | 'ua_campus'
  | 'usj_dome'
  | 'kamino_vault'
  | 'hosu_tower'
  | 'tartarus';

export type BuildingDamageState = 'intact' | 'damaged' | 'ruined' | 'rebuilding';

export type IconicCategory = 'student_1a' | 'pro_hero' | 'villain';

export type GodTool =
  | 'inspect'
  | 'awaken'
  | 'bless'
  | 'raid'
  | 'meteor'
  | 'settle'
  | 'reclaim'
  | 'deployHero';

export type LightingPreset = 'noon' | 'sunset' | 'night';

export type SelectionTarget =
  | { kind: 'person'; id: string }
  | { kind: 'settlement'; id: string }
  | null;

export interface QuirkInfo {
  id: string;
  name: string;
  element: QuirkElement;
  rank: QuirkRank;
  color: string;
  powerScore: number;
  description: string;
  signatureMove?: string;
}

export interface MemoryEntry {
  id: string;
  year: number;
  text: string;
  kind: 'life' | 'quirk' | 'battle' | 'build' | 'era' | 'hero' | 'loss' | 'story';
}

export type HeroStyleType = 'spiky' | 'allmight' | 'wings' | 'dual' | 'mask';

export type CustomBodyBuild = 'slim' | 'standard' | 'athletic' | 'muscular' | 'tall';

export type CustomHairStyle =
  | 'spiky'
  | 'deku_curls'
  | 'bakugo_spikes'
  | 'todoroki_split'
  | 'allmight_v'
  | 'bob'
  | 'long_back'
  | 'ponytail'
  | 'buns'
  | 'tall_mohawk'
  | 'afro_shaggy'
  | 'short'
  | 'hood'
  | 'skull_helmet';

export type CustomEyeStyle = 'normal' | 'sharp' | 'big' | 'cat' | 'glow' | 'allmight' | 'tired';

export type CustomMouthStyle = 'smile' | 'grin' | 'smirk' | 'serious' | 'shark' | 'fang';

export type CustomFaceAccessory =
  | 'none'
  | 'domino_mask'
  | 'visor'
  | 'glasses'
  | 'half_mask'
  | 'scar_eye'
  | 'scar_burn'
  | 'freckles';

export type CustomCostumeStyle =
  | 'hero_suit'
  | 'ua_uniform'
  | 'tactical_armor'
  | 'trench_coat'
  | 'stealth_ops'
  | 'streetwear';

export type CustomBackGear =
  | 'none'
  | 'cape'
  | 'wings'
  | 'jetpack'
  | 'scarf'
  | 'tail'
  | 'katana';

export type CustomHeadGear =
  | 'none'
  | 'horns'
  | 'rabbit_ears'
  | 'crown'
  | 'halo'
  | 'tophat';

export type CustomHandGear =
  | 'none'
  | 'gauntlets'
  | 'flame_aura'
  | 'ice_aura'
  | 'blade';

export interface CustomAppearance {
  suitColor: string;
  suitSecondaryColor?: string;
  bootsColor?: string;
  capeColor: string;
  auraColor: string;
  scale: number;
  heroStyle?: HeroStyleType;
  isNomu?: boolean;
  // Detailed custom hero styling
  bodyBuild?: CustomBodyBuild;
  skinTone?: string;
  hairStyle?: CustomHairStyle;
  hairColor?: string;
  hairSecondaryColor?: string;
  eyeStyle?: CustomEyeStyle;
  eyeColor?: string;
  rightEyeColor?: string;
  mouthStyle?: CustomMouthStyle;
  faceAccessory?: CustomFaceAccessory;
  costumeStyle?: CustomCostumeStyle;
  backGear?: CustomBackGear;
  headGear?: CustomHeadGear;
  handGear?: CustomHandGear;
}

export type ScheduleState =
  | 'commute'
  | 'shop'
  | 'park'
  | 'shrine'
  | 'chat'
  | 'home'
  | 'patrol'
  | 'repair'
  | 'evacuate'
  | 'combat';

export interface Person {
  id: string;
  iconicId?: string;
  iconicCategory?: IconicCategory;
  civilianJob?: string;
  name: string;
  heroName?: string;
  title?: string;
  isCustomHero: boolean;
  isIconic?: boolean;
  customAppearance?: CustomAppearance;
  gender: 'M' | 'F';
  age: number;
  lifespan: number;
  alive: boolean;
  generation: number;
  factionId: FactionId;
  settlementId: string;
  role: RoleType;
  personality: string;
  quirk: QuirkInfo | null;
  alignment: number; // -100 villain ... +100 hero
  emotion: EmotionType;
  morale: number; // 0..100
  hp: number;
  maxHp: number;
  energy: number; // 0..100
  fame: number;
  rescues: number;
  defeats: number;
  buildingsContributed: number;
  researchContributed: number;
  x: number;
  z: number;
  targetX: number;
  targetZ: number;
  facing: number;
  walkPhase: number;
  walkSpeed: number; // individualized pacing (0.74..1.16)
  homeBuildingId?: string;
  targetBuildingId?: string;
  dwellTimer: number;
  scheduleState: ScheduleState;
  action: 'wander' | 'gather' | 'build' | 'research' | 'patrol' | 'fight' | 'rest' | 'social' | 'raid';
  actionTimer: number;
  combatCooldown: number;
  lungeTimer?: number;
  knockbackX?: number;
  knockbackZ?: number;
  shieldTimer?: number;
  powerBuffTimer?: number;
  partnerId?: string;
  mentorId?: string;
  rivalId?: string;
  memories: MemoryEntry[];
}

export interface Building {
  id: string;
  settlementId: string;
  factionId: FactionId;
  type: BuildingType;
  era: EraLevel;
  x: number;
  z: number;
  rotation: number;
  scale: number;
  builtYear: number;
  ageAnim: number; // 0 -> 1 spring-in progress
  hp: number;
  maxHp: number;
  damageState: BuildingDamageState;
  repairProgress: number; // 0..1 when rebuilding
  damagedYear?: number;
}

export interface Settlement {
  id: string;
  name: string;
  factionId: FactionId;
  x: number;
  z: number;
  radius: number;
  era: EraLevel;
  food: number;
  materials: number;
  research: number;
  prosperity: number;
  publicTrust: number; // 0..100 citizen trust & morale
  foundedYear: number;
  leaderId?: string;
  population: number;
  awakenedCount: number;
  heroCount: number;
  villainCount: number;
  damagedBuildingCount: number;
  rebuildingCount: number;
  buildings: string[];
  color: string;
  atWarWith: FactionId[];
}

export interface FactionInfo {
  id: FactionId;
  name: string;
  shortName: string;
  color: string;
  bannerColor: string;
  ideology: string;
  alignmentBias: number;
}

export interface ChronicleEvent {
  id: string;
  year: number;
  category: 'era' | 'quirk' | 'hero' | 'war' | 'disaster' | 'settlement' | 'legend' | 'story';
  title: string;
  detail: string;
  x?: number;
  z?: number;
  color: string;
}

export interface StoryArcEvent {
  id: string;
  chapter: number;
  title: string;
  subtitle: string;
  summary: string;
  quote: string;
  speaker: string;
  yearTriggered: number;
  color: string;
  focusX: number;
  focusZ: number;
}

export interface StoryArcDef {
  id: string;
  chapter: number;
  title: string;
  subtitle: string;
  triggerYear: number;
  color: string;
  summary: string;
  quote: string;
  speaker: string;
  targetFaction: FactionId;
}

export type TacticalOrderType = 'evacuate' | 'blitz' | 'reinforce';

export interface TacticalFlashpoint {
  id: string;
  title: string;
  districtName: string;
  settlementId: string;
  x: number;
  z: number;
  attackerNames: string[];
  defenderNames: string[];
  activeVillainIds: string[];
  activeHeroIds: string[];
  reinforcementSourceName?: string;
  reinforcementSourceId?: string;
  startYear: number;
  chosenOrder?: TacticalOrderType;
  status: 'pending' | 'active' | 'resolved';
  initialIntactBuildings: number;
  initialVillainCount: number;
  civiliansEvacuated: number;
  buildingsDamaged: number;
  villainsDefeated: number;
  outcomeSummary?: string;
  ttlYears: number;
}

export interface VFXEvent {
  id: string;
  kind:
    | 'beam'
    | 'shockwave'
    | 'explosion'
    | 'heal'
    | 'awaken'
    | 'clash'
    | 'meteor'
    | 'build'
    | 'smash'
    | 'projectile'
    | 'comic_sfx'
    | 'smoke'
    | 'rebuild';
  x: number;
  y: number;
  z: number;
  color: string;
  scale: number;
  duration: number;
  targetX?: number;
  targetY?: number;
  targetZ?: number;
  text?: string;
}

export interface CustomHeroTemplate {
  id: string;
  name: string;
  title: string;
  gender?: 'M' | 'F';
  factionId: FactionId;
  role: 'hero' | 'villain';
  personality: string;
  quirkName: string;
  signatureMove?: string;
  quirkElement: QuirkElement;
  quirkRank: QuirkRank;
  suitColor: string;
  suitSecondaryColor?: string;
  bootsColor?: string;
  capeColor: string;
  auraColor: string;
  alignment: number;
  heroStyle?: HeroStyleType;
  bodyBuild?: CustomBodyBuild;
  skinTone?: string;
  hairStyle?: CustomHairStyle;
  hairColor?: string;
  hairSecondaryColor?: string;
  eyeStyle?: CustomEyeStyle;
  eyeColor?: string;
  rightEyeColor?: string;
  mouthStyle?: CustomMouthStyle;
  faceAccessory?: CustomFaceAccessory;
  costumeStyle?: CustomCostumeStyle;
  backGear?: CustomBackGear;
  headGear?: CustomHeadGear;
  handGear?: CustomHandGear;
}

export interface WorldStats {
  year: number;
  population: number;
  awakenedCount: number;
  heroCount: number;
  villainCount: number;
  settlementCount: number;
  buildingCount: number;
  damagedBuildings: number;
  rebuildingBuildings: number;
  publicTrustAvg: number;
  activeWarsCount: number;
  highestEra: EraLevel;
  totalDeceased: number;
  totalBattles: number;
  totalRescues: number;
  completedArcs: number;
  reclaimedZonesCount: number;
}

export interface WorldSnapshot {
  stats: WorldStats;
  settlements: Settlement[];
  recentChronicle: ChronicleEvent[];
  selectedPerson: Person | null;
  selectedSettlement: Settlement | null;
  customHeroes: Person[];
  heroRanking: Person[];
  iconicCast: Person[];
  sampleCivilians: Person[];
  triggeredArcIds: string[];
  activeStoryEvent: StoryArcEvent | null;
  activeFlashpoint: TacticalFlashpoint | null;
  controlledHeroId: string | null;
  activeSymbolOfPeace: string;
  factionPopulations: Record<FactionId, number>;
  factionEras: Record<FactionId, EraLevel>;
  factionHeroes: Record<FactionId, number>;
  factionVillains: Record<FactionId, number>;
}
