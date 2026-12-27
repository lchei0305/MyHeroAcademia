import {
  BUILDING_LABELS,
  CIVILIAN_JOBS,
  ERA_INFO,
  FACTIONS,
  GIVEN_F,
  GIVEN_M,
  ICONIC_CAST,
  MAX_POPULATION,
  PERSONALITIES,
  QUIRK_CATALOG,
  QUIRK_ELEMENT_COLORS,
  RANK_POWER,
  SETTLEMENT_NAMES,
  STORY_ARCS,
  SURNAMES,
  WORLD_RADIUS,
} from './constants';
import {
  BUILDING_FOOTPRINTS,
  getBuildingBoundingRadius,
  getCityRingHalfExtent,
  isPointInsideBuilding,
  isPointOnCityRingRoad,
  resolveBuildingsCollision,
} from './buildingFootprints';
import { TerrainField } from './terrain';
import type {
  Building,
  BuildingType,
  ChronicleEvent,
  CustomHeroTemplate,
  EraLevel,
  FactionId,
  MemoryEntry,
  Person,
  QuirkElement,
  QuirkInfo,
  QuirkRank,
  RoleType,
  Settlement,
  StoryArcDef,
  StoryArcEvent,
  TacticalFlashpoint,
  TacticalOrderType,
  VFXEvent,
  WorldSnapshot,
} from './types';

function createRng(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

function uid(prefix: string, n: number): string {
  return `${prefix}-${n}`;
}

function hashStr(str: string): number {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function getBuildingRadius(type: BuildingType): number {
  return BUILDING_FOOTPRINTS[type].r;
}

function getBuildingMaxHp(type: BuildingType): number {
  if (type === 'ua_campus' || type === 'usj_dome' || type === 'tartarus') return 420;
  if (type === 'hosu_tower' || type === 'kamino_vault' || type === 'spire') return 260;
  if (type === 'tower' || type === 'academy' || type === 'hall') return 180;
  if (type === 'apartment' || type === 'factory') return 140;
  return 100;
}

function comicSfxForElement(el?: QuirkElement, isBig?: boolean): string {
  if (isBig) return 'PLUS ULTRA!!';
  switch (el) {
    case 'fire':
      return 'BOOM!!';
    case 'ice':
      return 'FREEZE!!';
    case 'lightning':
      return 'ZAP!!';
    case 'wind':
      return 'WHOOSH!';
    case 'shadow':
      return 'CRASH!!';
    case 'light':
      return 'FLASH!!';
    case 'steel':
      return 'CLANG!!';
    case 'sound':
      return 'BLAM!!';
    case 'gravity':
      return 'CRUSH!';
    default:
      return 'SMASH!!';
  }
}

export class WorldSimulation {
  seed: number;
  rng: () => number;
  terrain: TerrainField;
  year = 1;
  people: Person[] = [];
  settlements: Settlement[] = [];
  buildings: Building[] = [];
  chronicle: ChronicleEvent[] = [];
  vfxQueue: VFXEvent[] = [];
  triggeredArcIds: string[] = [];
  activeStoryEvent: StoryArcEvent | null = null;
  activeFlashpoint: TacticalFlashpoint | null = null;
  controlledHeroId: string | null = null;
  activeSymbolOfPeace = '歐爾麥特 All Might';
  totalDeceased = 0;
  totalBattles = 0;
  totalRescues = 0;
  firstQuirkAwakened = false;
  private idCounter = 1;
  private birthAccumulator = 0;
  private diplomacyTimer = 0;
  private flashpointCooldown = 1.2;
  private eventId = 1;

  onNewBuilding?: (b: Building) => void;
  onSound?: (kind: 'awaken' | 'hero' | 'impact' | 'era' | 'bless') => void;
  onStoryTriggered?: (ev: StoryArcEvent) => void;

  constructor(seed = 2026) {
    this.seed = seed;
    this.rng = createRng(seed);
    this.terrain = new TerrainField(seed);
    this.reset(seed);
  }

  private nextId(prefix: string): string {
    return uid(prefix, this.idCounter++);
  }

  private pick<T>(arr: readonly T[]): T {
    return arr[Math.floor(this.rng() * arr.length)];
  }

  reset(seed = Math.floor(Math.random() * 99999) + 1): void {
    this.seed = seed;
    this.rng = createRng(seed);
    this.terrain = new TerrainField(seed);
    this.year = 1;
    this.people = [];
    this.settlements = [];
    this.buildings = [];
    this.chronicle = [];
    this.vfxQueue = [];
    this.triggeredArcIds = [];
    this.activeStoryEvent = null;
    this.activeFlashpoint = null;
    this.controlledHeroId = null;
    this.activeSymbolOfPeace = '歐爾麥特 All Might';
    this.totalDeceased = 0;
    this.totalBattles = 0;
    this.totalRescues = 0;
    this.firstQuirkAwakened = false;
    this.idCounter = 1;
    this.eventId = 1;
    this.birthAccumulator = 0;
    this.diplomacyTimer = 0;
    this.flashpointCooldown = 1.4;

    const factionOrder: FactionId[] = ['alliance', 'citadel', 'freefolk', 'syndicate'];
    const baseAngles = [0.65, 2.25, 3.85, 5.45];

    factionOrder.forEach((factionId, i) => {
      const ang = baseAngles[i] + (this.rng() - 0.5) * 0.12;
      let sx = Math.cos(ang) * 33;
      let sz = Math.sin(ang) * 33;
      for (let step = 0; step < 30; step++) {
        if (this.terrain.isWalkable(sx, sz) && this.terrain.groundHeightAt(sx, sz) > 1.2) break;
        sx *= 0.92;
        sz *= 0.92;
      }
      const s = this.createSettlement(factionId, sx, sz, true);
      s.era = factionId === 'alliance' || factionId === 'citadel' ? 2 : 1;
      s.radius = factionId === 'alliance' ? 22.5 : 19.5;

      // Structured, street-facing city blocks arranged around each district's canonical Ring Boulevard!
      if (factionId === 'alliance') {
        // Inner Civic Core (inside R = 12.6 ring boulevard)
        this.placeBuilding(s, 'ua_campus', s.x, s.z - 2.2, 4, 0);
        this.placeBuilding(s, 'park', s.x - 4.4, s.z + 7.6, 2, 0);
        this.placeBuilding(s, 'monument', s.x + 4.4, s.z + 7.6, 3, 0);
        // South Shopping Street (商店街) facing North onto boulevard
        this.placeBuilding(s, 'shop', s.x - 7.2, s.z + 17.6, 2, Math.PI);
        this.placeBuilding(s, 'shop', s.x - 1.8, s.z + 17.6, 2, Math.PI);
        this.placeBuilding(s, 'shop', s.x + 3.6, s.z + 17.6, 2, Math.PI);
        this.placeBuilding(s, 'apartment', s.x + 9.2, s.z + 17.6, 3, Math.PI);
        // East Residential & Café Avenue facing West onto boulevard
        this.placeBuilding(s, 'apartment', s.x + 17.6, s.z - 5.6, 3, -Math.PI / 2);
        this.placeBuilding(s, 'hut', s.x + 17.6, s.z + 0.2, 2, -Math.PI / 2);
        this.placeBuilding(s, 'shop', s.x + 17.6, s.z + 5.8, 2, -Math.PI / 2);
        this.placeBuilding(s, 'tent', s.x + 17.6, s.z + 11.2, 2, -Math.PI / 2);
        // North Academic & Shrine Avenue facing South onto boulevard
        this.placeBuilding(s, 'shrine', s.x - 6.8, s.z - 17.6, 2, 0);
        this.placeBuilding(s, 'academy', s.x + 0.4, s.z - 17.6, 3, 0);
        this.placeBuilding(s, 'hut', s.x + 7.2, s.z - 17.6, 2, 0);
        // West Training & Residential Wing facing East onto boulevard
        this.placeBuilding(s, 'hut', s.x - 17.6, s.z - 8.2, 2, Math.PI / 2);
        this.placeBuilding(s, 'usj_dome', s.x - 22.8, s.z + 3.2, 4, Math.PI / 2);
      } else if (factionId === 'citadel') {
        // Inner Civic Core (inside R = 10.6 ring boulevard)
        this.placeBuilding(s, 'hosu_tower', s.x, s.z - 2.6, 4, 0);
        this.placeBuilding(s, 'park', s.x, s.z + 4.8, 2, 0);
        // South Commercial Boulevard facing North
        this.placeBuilding(s, 'shop', s.x - 6.2, s.z + 15.8, 2, Math.PI);
        this.placeBuilding(s, 'tower', s.x - 0.6, s.z + 15.8, 4, Math.PI);
        this.placeBuilding(s, 'shop', s.x + 5.2, s.z + 15.8, 2, Math.PI);
        this.placeBuilding(s, 'tent', s.x + 10.4, s.z + 15.8, 2, Math.PI);
        // East Avenue facing West
        this.placeBuilding(s, 'apartment', s.x + 15.8, s.z - 5.4, 3, -Math.PI / 2);
        this.placeBuilding(s, 'shop', s.x + 15.8, s.z + 0.2, 2, -Math.PI / 2);
        this.placeBuilding(s, 'hut', s.x + 15.8, s.z + 5.6, 2, -Math.PI / 2);
        // West Avenue facing East
        this.placeBuilding(s, 'apartment', s.x - 15.8, s.z - 5.4, 3, Math.PI / 2);
        this.placeBuilding(s, 'hut', s.x - 15.8, s.z + 0.2, 2, Math.PI / 2);
        this.placeBuilding(s, 'shop', s.x - 15.8, s.z + 5.6, 2, Math.PI / 2);
        // North Civic Row facing South
        this.placeBuilding(s, 'hall', s.x - 4.2, s.z - 15.8, 3, 0);
        this.placeBuilding(s, 'tower', s.x + 3.4, s.z - 15.8, 4, 0);
      } else if (factionId === 'freefolk') {
        // Inner Civic Core (inside R = 10.6 ring boulevard)
        this.placeBuilding(s, 'hall', s.x, s.z - 2.8, 3, 0);
        this.placeBuilding(s, 'park', s.x, s.z + 4.4, 2, 0);
        // South Shopping Street facing North
        this.placeBuilding(s, 'shop', s.x - 5.8, s.z + 15.8, 2, Math.PI);
        this.placeBuilding(s, 'tent', s.x - 0.4, s.z + 15.8, 2, Math.PI);
        this.placeBuilding(s, 'shop', s.x + 5.2, s.z + 15.8, 2, Math.PI);
        // East Avenue facing West
        this.placeBuilding(s, 'apartment', s.x + 15.8, s.z - 5.4, 3, -Math.PI / 2);
        this.placeBuilding(s, 'hut', s.x + 15.8, s.z + 0.2, 2, -Math.PI / 2);
        this.placeBuilding(s, 'factory', s.x + 15.8, s.z + 6.0, 3, -Math.PI / 2);
        // West Avenue facing East
        this.placeBuilding(s, 'shrine', s.x - 15.8, s.z - 4.8, 2, Math.PI / 2);
        this.placeBuilding(s, 'hut', s.x - 15.8, s.z + 1.4, 2, Math.PI / 2);
        this.placeBuilding(s, 'apartment', s.x - 15.8, s.z + 7.0, 3, Math.PI / 2);
        // North Row facing South
        this.placeBuilding(s, 'hut', s.x - 5.2, s.z - 15.8, 2, 0);
        this.placeBuilding(s, 'farm', s.x + 1.6, s.z - 15.8, 2, 0);
      } else if (factionId === 'syndicate') {
        // Inner Industrial Core (inside R = 10.6 ring boulevard)
        this.placeBuilding(s, 'kamino_vault', s.x, s.z - 0.4, 3, 0);
        // South Industrial Street facing North
        this.placeBuilding(s, 'factory', s.x - 5.8, s.z + 15.8, 3, Math.PI);
        this.placeBuilding(s, 'apartment', s.x + 0.4, s.z + 15.8, 3, Math.PI);
        this.placeBuilding(s, 'shop', s.x + 6.0, s.z + 15.8, 2, Math.PI);
        // East Avenue facing West
        this.placeBuilding(s, 'tower', s.x + 15.8, s.z - 5.0, 4, -Math.PI / 2);
        this.placeBuilding(s, 'apartment', s.x + 15.8, s.z + 0.8, 3, -Math.PI / 2);
        this.placeBuilding(s, 'hut', s.x + 15.8, s.z + 6.4, 2, -Math.PI / 2);
        // West Avenue facing East
        this.placeBuilding(s, 'factory', s.x - 15.8, s.z - 4.6, 3, Math.PI / 2);
        this.placeBuilding(s, 'apartment', s.x - 15.8, s.z + 1.4, 3, Math.PI / 2);
        // North Avenue facing South
        this.placeBuilding(s, 'hut', s.x - 4.8, s.z - 15.8, 2, 0);
        this.placeBuilding(s, 'shop', s.x + 1.2, s.z - 15.8, 2, 0);
        this.placeBuilding(s, 'tower', s.x + 6.8, s.z - 15.8, 4, 0);
      }

      const count = factionId === 'syndicate' ? 28 : 40;
      for (let k = 0; k < count; k++) {
        const pt = this.findSafeStreetPoint(s.x, s.z, s.radius + 3.5);
        const age = 8 + Math.floor(this.rng() * 64);
        const p = this.spawnPerson(s, pt.x, pt.z, age, 1);
        if (this.rng() < 0.55) {
          this.awakenQuirk(p, true);
        }
      }
      this.recalcSettlement(s);
    });

    const allianceTown = this.settlements.find((s) => s.factionId === 'alliance') ?? this.settlements[0];
    this.placeBuilding(allianceTown, 'tartarus', -58, 52, 5);

    for (const def of ICONIC_CAST) {
      const home = this.settlements.find((s) => s.factionId === def.factionId) ?? this.settlements[0];
      const pt = this.findSafeStreetPoint(home.x, home.z, home.radius + 4.5);
      const p: Person = {
        id: this.nextId('ic'),
        iconicId: def.iconicId,
        iconicCategory: def.category,
        name: def.name,
        heroName: def.heroName,
        title: def.title,
        isCustomHero: false,
        isIconic: true,
        customAppearance: { ...def.appearance },
        gender: def.gender,
        age: def.age,
        lifespan: 240,
        alive: true,
        generation: 1,
        factionId: def.factionId,
        settlementId: home.id,
        role: def.role,
        personality: def.personality,
        quirk: def.quirk
          ? {
              id: this.nextId('q'),
              ...def.quirk,
            }
          : null,
        alignment: def.alignment,
        emotion: def.role === 'villain' ? 'determined' : 'calm',
        morale: 92,
        hp: 300 + (def.quirk?.powerScore ?? 40) * 3.2,
        maxHp: 300 + (def.quirk?.powerScore ?? 40) * 3.2,
        energy: 100,
        fame: def.fame,
        rescues: def.role === 'villain' ? 0 : Math.floor(def.fame / 14),
        defeats: Math.floor(def.fame / 18),
        buildingsContributed: 0,
        researchContributed: 0,
        x: pt.x,
        z: pt.z,
        targetX: pt.x,
        targetZ: pt.z,
        facing: this.rng() * Math.PI * 2,
        walkPhase: this.rng() * Math.PI * 2,
        walkSpeed: 0.92 + this.rng() * 0.28,
        dwellTimer: 0.1 + this.rng() * 0.5,
        scheduleState: 'patrol',
        action: 'patrol',
        actionTimer: 0.4 + this.rng() * 1.1,
        combatCooldown: 0,
        memories: [],
      };
      this.addMemory(p, `${def.startQuote}`, 'story');
      this.addMemory(p, `活躍於${home.name}（${FACTIONS[def.factionId].shortName}）。`, 'hero');
      this.people.push(p);
      if (def.role === 'leader') home.leaderId = p.id;
    }

    for (const s of this.settlements) this.recalcSettlement(s);

    this.addChronicle(
      'story',
      '超常社會・雄英開學',
      '歐爾麥特降臨雄英高中，綠谷出久、爆豪勝己、轟焦凍齊聚一堂；而在神野區的暗影深處，死柄木弔與 All For One 正蠢蠢欲動。',
      '#facc15',
      allianceTown.x,
      allianceTown.z
    );
  }

  private generateName(gender: 'M' | 'F'): string {
    const surname = this.pick(SURNAMES);
    const given = gender === 'M' ? this.pick(GIVEN_M) : this.pick(GIVEN_F);
    return `${surname} ${given}`;
  }

  private addMemory(person: Person, text: string, kind: MemoryEntry['kind']): void {
    person.memories.unshift({
      id: this.nextId('m'),
      year: Math.floor(this.year),
      text,
      kind,
    });
    if (person.memories.length > 30) person.memories.length = 30;
  }

  private addChronicle(
    category: ChronicleEvent['category'],
    title: string,
    detail: string,
    color: string,
    x?: number,
    z?: number
  ): void {
    this.chronicle.unshift({
      id: `c-${this.eventId++}`,
      year: Math.floor(this.year),
      category,
      title,
      detail,
      x,
      z,
      color,
    });
    if (this.chronicle.length > 100) this.chronicle.length = 100;
  }

  private pushVfx(ev: Omit<VFXEvent, 'id'>): void {
    if (this.vfxQueue.length > 72) return;
    this.vfxQueue.push({
      id: this.nextId('vfx'),
      ...ev,
    });
  }

  createSettlement(factionId: FactionId, x: number, z: number, silent = false): Settlement {
    const existingCount = this.settlements.filter((s) => s.factionId === factionId).length;
    const names = SETTLEMENT_NAMES[factionId];
    const name = existingCount < names.length ? names[existingCount] : `${FACTIONS[factionId].shortName}分區 ${existingCount + 1}`;
    const isCapitalAlliance = factionId === 'alliance' && existingCount === 0;
    // Level a crisp urban terrace under every mainland city so plazas, boulevards, buildings & cars sit flush!
    if (!this.terrain.isReclaimed(x, z)) {
      this.terrain.addCityPlateau(x, z, isCapitalAlliance ? 24.5 : 21.5);
    }

    const s: Settlement = {
      id: this.nextId('s'),
      name,
      factionId,
      x,
      z,
      radius: 17.5,
      era: 1,
      food: 55,
      materials: 45,
      research: 12,
      prosperity: 35,
      publicTrust: factionId === 'syndicate' ? 45 : 78,
      foundedYear: Math.floor(this.year),
      population: 0,
      awakenedCount: 0,
      heroCount: 0,
      villainCount: 0,
      damagedBuildingCount: 0,
      rebuildingCount: 0,
      buildings: [],
      color: FACTIONS[factionId].color,
      atWarWith: factionId === 'syndicate' ? ['alliance', 'citadel'] : factionId === 'alliance' || factionId === 'citadel' ? ['syndicate'] : [],
    };
    this.settlements.push(s);

    if (!silent) {
      // Street-aligned starter town block arranged cleanly around its R = 10.6 Ring Boulevard!
      this.placeBuilding(s, 'hall', x, z - 2.6, 2, 0);
      this.placeBuilding(s, 'park', x, z + 4.4, 2, 0);
      if (this.terrain.isWalkable(x - 3.6, z + 15.6)) this.placeBuilding(s, 'shop', x - 3.6, z + 15.6, 2, Math.PI);
      if (this.terrain.isWalkable(x + 3.6, z + 15.6)) this.placeBuilding(s, 'hut', x + 3.6, z + 15.6, 2, Math.PI);
      if (this.terrain.isWalkable(x + 15.6, z - 1.2)) this.placeBuilding(s, 'apartment', x + 15.6, z - 1.2, 2, -Math.PI / 2);
      for (let i = 0; i < 8; i++) {
        const pt = this.findSafeStreetPoint(x, z, 11.5);
        this.spawnPerson(s, pt.x, pt.z, 16 + Math.floor(this.rng() * 38), 1, i === 0 ? 'leader' : undefined);
      }
      this.addChronicle(
        'settlement',
        `新據點建立：${s.name}`,
        `${FACTIONS[factionId].name}在大陸擴張了新的生活街區與管區。`,
        s.color,
        x,
        z
      );
      this.pushVfx({
        kind: 'shockwave',
        x,
        y: this.terrain.surfaceHeightAt(x, z) + 0.15,
        z,
        color: s.color,
        scale: 12,
        duration: 1.4,
      });
      this.onSound?.('bless');
    }
    return s;
  }

  private rollRole(factionId: FactionId, quirk: QuirkInfo | null, alignment: number): RoleType {
    if (quirk && (quirk.rank === 'S' || quirk.rank === 'EX' || this.rng() < 0.18)) {
      if (factionId === 'syndicate' || alignment < -42) return 'villain';
      if (alignment > 25) return 'hero';
    }
    const r = this.rng();
    if (r < 0.22) return 'builder';
    if (r < 0.34) return 'scholar';
    return 'civilian';
  }

  spawnPerson(
    settlement: Settlement,
    x: number,
    z: number,
    age = 0,
    generation = 1,
    forcedRole?: RoleType
  ): Person {
    const safe = this.pushOutOfBuildings(x, z);
    const sx = safe.x;
    const sz = safe.z;
    const gender: 'M' | 'F' = this.rng() < 0.5 ? 'M' : 'F';
    const faction = FACTIONS[settlement.factionId];
    const alignment = Math.max(
      -100,
      Math.min(100, Math.round(faction.alignmentBias * 0.55 + (this.rng() - 0.5) * 65))
    );
    const lifespan = 68 + Math.floor(this.rng() * 32);
    const job = age < 14 ? '街區孩童' : age > 64 ? '退休長者' : this.pick(CIVILIAN_JOBS);

    // Assign a real residential building as their home when available
    const homeBuildings = this.buildings.filter(
      (b) => b.settlementId === settlement.id && (b.type === 'hut' || b.type === 'apartment' || b.type === 'tent')
    );
    const homeBuilding = homeBuildings.length > 0 ? this.pick(homeBuildings) : undefined;

    const p: Person = {
      id: this.nextId('p'),
      name: this.generateName(gender),
      civilianJob: job,
      title: job,
      isCustomHero: false,
      gender,
      age,
      lifespan,
      alive: true,
      generation,
      factionId: settlement.factionId,
      settlementId: settlement.id,
      role: forcedRole ?? this.rollRole(settlement.factionId, null, alignment),
      personality: this.pick(PERSONALITIES),
      quirk: null,
      alignment,
      emotion: 'calm',
      morale: 74 + Math.floor(this.rng() * 20),
      hp: 100,
      maxHp: 100,
      energy: 85 + Math.floor(this.rng() * 15),
      fame: 0,
      rescues: 0,
      defeats: 0,
      buildingsContributed: 0,
      researchContributed: 0,
      x: sx,
      z: sz,
      targetX: sx,
      targetZ: sz,
      facing: this.rng() * Math.PI * 2,
      walkPhase: this.rng() * Math.PI * 2,
      walkSpeed: 0.72 + this.rng() * 0.44, // individualized natural stride pace
      homeBuildingId: homeBuilding?.id,
      dwellTimer: 0.1 + this.rng() * 0.8,
      scheduleState: 'commute',
      action: 'wander',
      actionTimer: 0.35 + this.rng() * 0.9,
      combatCooldown: 0,
      memories: [],
    };
    this.addMemory(p, `在${settlement.name}以「${job}」的身分過著平凡而充實的生活。`, 'life');
    this.people.push(p);
    if (forcedRole === 'leader') settlement.leaderId = p.id;
    return p;
  }

  awakenQuirk(person: Person, silent = false): QuirkInfo | null {
    if (person.quirk) return person.quirk;
    const def = this.pick(QUIRK_CATALOG);
    const roll = this.rng();
    const rank: QuirkRank =
      roll > 0.94 ? 'S' : roll > 0.72 ? 'A' : roll > 0.36 ? 'B' : 'C';
    const powerScore = Math.round(RANK_POWER[rank] * (0.85 + this.rng() * 0.35));

    person.quirk = {
      id: this.nextId('q'),
      name: def.name,
      element: def.element,
      rank,
      color: def.color,
      powerScore,
      description: def.description,
      signatureMove: def.signatureMove,
    };
    person.maxHp = 100 + powerScore * 1.6;
    person.hp = person.maxHp;
    person.emotion = 'determined';
    person.fame += rank === 'S' ? 28 : rank === 'A' ? 12 : 3;

    if (person.role !== 'leader' && (rank === 'S' || (!silent && rank === 'A') || this.rng() < 0.16)) {
      person.role =
        person.factionId === 'syndicate' || person.alignment < -36
          ? 'villain'
          : 'hero';
    }

    this.addMemory(person, `覺醒個性「${def.name}」（${rank} 級）。`, 'quirk');

    if (!silent) {
      this.pushVfx({
        kind: 'awaken',
        x: person.x,
        y: this.terrain.surfaceHeightAt(person.x, person.z) + 0.5,
        z: person.z,
        color: def.color,
        scale: rank === 'S' ? 5.5 : 3.2,
        duration: 1.1,
      });
      if (!this.firstQuirkAwakened || rank === 'S') {
        this.firstQuirkAwakened = true;
        this.addChronicle(
          'quirk',
          `${person.name}覺醒「${def.name}」`,
          `${FACTIONS[person.factionId].shortName}出現新的${rank}級個性者！`,
          def.color,
          person.x,
          person.z
        );
        this.onSound?.('awaken');
      }
    }
    return person.quirk;
  }

  private spawnNomu(x: number, z: number, label = '腦無 Nomu'): Person {
    const synd = this.settlements.find((s) => s.factionId === 'syndicate') ?? this.settlements[0];
    const safe = this.pushOutOfBuildings(x, z);
    const sx = safe.x;
    const sz = safe.z;
    const p: Person = {
      id: this.nextId('nomu'),
      name: label,
      heroName: label,
      title: '多重個性改造人',
      isCustomHero: false,
      isIconic: true,
      customAppearance: {
        suitColor: '#1e1b4b',
        capeColor: '#7f1d1d',
        auraColor: '#ef4444',
        scale: 1.62,
        isNomu: true,
      },
      gender: 'M',
      age: 30,
      lifespan: 80,
      alive: true,
      generation: 1,
      factionId: 'syndicate',
      settlementId: synd.id,
      role: 'villain',
      personality: '狂傲征服',
      quirk: {
        id: this.nextId('q'),
        name: '衝擊吸收＋超再生',
        element: 'power',
        rank: 'S',
        color: '#ef4444',
        powerScore: 108,
        description: '經過暗影醫生改造的多重個性生物兵器。',
        signatureMove: '狂暴壓殺',
      },
      alignment: -98,
      emotion: 'anger',
      morale: 100,
      hp: 340,
      maxHp: 340,
      energy: 100,
      fame: 95,
      rescues: 0,
      defeats: 0,
      buildingsContributed: 0,
      researchContributed: 0,
      x: sx,
      z: sz,
      targetX: sx,
      targetZ: sz,
      facing: 0,
      walkPhase: 0,
      walkSpeed: 1.08,
      dwellTimer: 0,
      scheduleState: 'combat',
      action: 'raid',
      actionTimer: 0.4,
      combatCooldown: 0,
      memories: [],
    };
    this.addMemory(p, '被黑霧傳送至戰場執行破壞任務。', 'battle');
    this.people.push(p);
    return p;
  }

  deployCustomHero(template: CustomHeroTemplate, x: number, z: number): Person {
    let px = x;
    let pz = z;
    if (!this.terrain.isWalkable(px, pz)) {
      const nearest = this.findNearestWalkable(px, pz);
      px = nearest.x;
      pz = nearest.z;
    }
    const pushed = this.pushOutOfBuildings(px, pz);
    px = pushed.x;
    pz = pushed.z;

    const home =
      this.settlements
        .filter((s) => s.factionId === template.factionId)
        .sort((a, b) => Math.hypot(a.x - px, a.z - pz) - Math.hypot(b.x - px, b.z - pz))[0] ||
      this.settlements[0];

    const color = QUIRK_ELEMENT_COLORS[template.quirkElement] || template.auraColor;
    const powerScore = Math.round(RANK_POWER[template.quirkRank] * 1.3);
    const buildScale =
      template.bodyBuild === 'tall'
        ? 1.24
        : template.bodyBuild === 'muscular'
        ? 1.22
        : template.bodyBuild === 'slim'
        ? 0.96
        : template.bodyBuild === 'athletic'
        ? 1.1
        : 1.06;

    const hero: Person = {
      id: this.nextId('hero'),
      name: template.name.trim() || '無名傳說',
      heroName: template.name.trim() || '無名傳說',
      title: template.title.trim() || undefined,
      isCustomHero: true,
      customAppearance: {
        suitColor: template.suitColor,
        suitSecondaryColor: template.suitSecondaryColor ?? template.capeColor,
        bootsColor: template.bootsColor ?? '#111827',
        capeColor: template.capeColor,
        auraColor: template.auraColor,
        scale: buildScale * (template.quirkRank === 'EX' ? 1.16 : 1.06),
        heroStyle: template.heroStyle ?? 'spiky',
        bodyBuild: template.bodyBuild ?? 'athletic',
        skinTone: template.skinTone ?? '#f4ccb0',
        hairStyle: template.hairStyle ?? 'spiky',
        hairColor: template.hairColor ?? template.capeColor,
        hairSecondaryColor: template.hairSecondaryColor,
        eyeStyle: template.eyeStyle ?? (template.role === 'villain' ? 'sharp' : 'normal'),
        eyeColor: template.eyeColor ?? template.auraColor,
        rightEyeColor: template.rightEyeColor,
        mouthStyle: template.mouthStyle ?? (template.role === 'villain' ? 'smirk' : 'grin'),
        faceAccessory: template.faceAccessory ?? 'none',
        costumeStyle: template.costumeStyle ?? 'hero_suit',
        backGear: template.backGear ?? 'cape',
        headGear: template.headGear ?? 'none',
        handGear: template.handGear ?? 'none',
      },
      gender: template.gender ?? 'M',
      age: 16,
      lifespan: 195,
      alive: true,
      generation: 1,
      factionId: template.factionId,
      settlementId: home.id,
      role: template.role,
      personality: template.personality,
      quirk: {
        id: this.nextId('q'),
        name: template.quirkName.trim() || '傳說個性',
        element: template.quirkElement,
        rank: template.quirkRank,
        color,
        powerScore,
        description: `由玩家精心設計並降臨雄英世界的 ${template.quirkRank} 級原創個性。`,
        signatureMove: template.signatureMove?.trim() || `${template.quirkName.trim() || '傳說'}・Plus Ultra`,
      },
      alignment: template.alignment,
      emotion: 'determined',
      morale: 100,
      hp: 320 + powerScore * 3.5,
      maxHp: 320 + powerScore * 3.5,
      energy: 100,
      fame: 195,
      rescues: 2,
      defeats: 1,
      buildingsContributed: 0,
      researchContributed: 0,
      x: px,
      z: pz,
      targetX: px,
      targetZ: pz,
      facing: 0,
      walkPhase: 0,
      walkSpeed: 1.12,
      dwellTimer: 0,
      scheduleState: 'patrol',
      action: 'patrol',
      actionTimer: 1.2,
      combatCooldown: 0,
      memories: [],
    };

    this.addMemory(
      hero,
      `攜帶${hero.quirk!.rank}級個性「${hero.quirk!.name}」正式降臨《我的英雄學院》世界！`,
      'story'
    );
    this.people.push(hero);

    this.addChronicle(
      'hero',
      `${hero.title ? `${hero.title}・` : ''}${hero.name}參戰！`,
      `自創${template.role === 'villain' ? '反派魔王' : '英雄'}加入${FACTIONS[template.factionId].name}，英雄排行榜隨之震動！`,
      template.auraColor,
      px,
      pz
    );

    const gy = this.terrain.surfaceHeightAt(px, pz);
    this.pushVfx({
      kind: 'beam',
      x: px,
      y: gy,
      z: pz,
      color: template.auraColor,
      scale: 2.5,
      duration: 2.1,
    });
    this.pushVfx({
      kind: 'comic_sfx',
      x: px,
      y: gy + 3.2,
      z: pz,
      color: template.auraColor,
      scale: 1.35,
      duration: 1.5,
      text: 'ARRIVAL!!',
    });
    this.pushVfx({
      kind: 'shockwave',
      x: px,
      y: gy + 0.2,
      z: pz,
      color: template.auraColor,
      scale: 15,
      duration: 1.5,
    });
    this.onSound?.('hero');
    return hero;
  }

  // =========================================================================
  // OPTIONAL DIRECT HERO CONTROL (God's-Eye Spectator <-> Direct Hero Mode)
  // =========================================================================
  setControlledHero(personId: string | null): boolean {
    if (!personId) {
      this.controlledHeroId = null;
      return true;
    }
    const p = this.getPersonById(personId);
    if (!p || !p.alive) return false;
    this.controlledHeroId = p.id;
    p.action = 'patrol';
    p.scheduleState = 'patrol';
    return true;
  }

  moveControlledHero(moveX: number, moveZ: number, dt: number): void {
    if (!this.controlledHeroId) return;
    const hero = this.getPersonById(this.controlledHeroId);
    if (!hero || !hero.alive) {
      this.controlledHeroId = null;
      return;
    }
    const len = Math.hypot(moveX, moveZ);
    if (len < 0.01) return;

    const nxDir = moveX / len;
    const nzDir = moveZ / len;
    const speed = 11.5 * Math.min(1, len);
    const totalStep = speed * dt;
    const subSteps = Math.max(1, Math.min(4, Math.ceil(totalStep / 0.55)));
    const subDist = totalStep / subSteps;

    let cx = hero.x;
    let cz = hero.z;
    for (let s = 0; s < subSteps; s++) {
      const res = resolveBuildingsCollision(
        cx + nxDir * subDist,
        cz + nzDir * subDist,
        this.buildings,
        0.58,
        3
      );
      if (this.terrain.isWalkable(res.x, res.z)) {
        cx = res.x;
        cz = res.z;
      }
    }

    hero.x = cx;
    hero.z = cz;
    hero.targetX = cx;
    hero.targetZ = cz;
    hero.facing = Math.atan2(nxDir, nzDir);
    hero.walkPhase += totalStep * 3.8;
  }

  triggerControlledHeroAttack(): { hits: number; moveName: string } {
    if (!this.controlledHeroId) return { hits: 0, moveName: '' };
    const hero = this.getPersonById(this.controlledHeroId);
    if (!hero || !hero.alive) return { hits: 0, moveName: '' };

    const fx = Math.sin(hero.facing);
    const fz = Math.cos(hero.facing);
    const impactX = hero.x + fx * 6.5;
    const impactZ = hero.z + fz * 6.5;
    const gy = this.terrain.surfaceHeightAt(impactX, impactZ);
    const col = hero.customAppearance?.auraColor || hero.quirk?.color || '#facc15';
    const moveName = hero.quirk?.signatureMove || hero.quirk?.name || 'Plus Ultra 重擊';

    hero.lungeTimer = 0.28;
    hero.emotion = 'determined';

    // Elemental projectile + shockwave + comic SFX!
    this.pushVfx({
      kind: 'projectile',
      x: hero.x,
      y: this.terrain.surfaceHeightAt(hero.x, hero.z) + 1.2,
      z: hero.z,
      targetX: impactX,
      targetY: gy + 0.9,
      targetZ: impactZ,
      color: col,
      scale: 1.5,
      duration: 0.34,
    });
    this.pushVfx({
      kind: 'smash',
      x: impactX,
      y: gy + 0.3,
      z: impactZ,
      color: col,
      scale: 9.5,
      duration: 0.72,
    });
    this.pushVfx({
      kind: 'comic_sfx',
      x: impactX,
      y: gy + 3.0,
      z: impactZ,
      color: col,
      scale: 1.4,
      duration: 1.05,
      text: comicSfxForElement(hero.quirk?.element, true),
    });
    this.onSound?.('impact');

    let hits = 0;
    const baseDmg = Math.max(48, (hero.quirk?.powerScore ?? 65) * 1.15);
    for (const o of this.people) {
      if (!o.alive || o.id === hero.id) continue;
      const hostile =
        (hero.factionId === 'syndicate' && o.factionId !== 'syndicate') ||
        (hero.factionId !== 'syndicate' && o.factionId === 'syndicate');
      if (!hostile) continue;
      const d = Math.hypot(o.x - impactX, o.z - impactZ);
      if (d <= 8.5) {
        hits++;
        o.hp -= baseDmg;
        o.emotion = 'anger';
        const kbAngle = Math.atan2(o.x - hero.x, o.z - hero.z);
        o.knockbackX = Math.sin(kbAngle) * 4.5;
        o.knockbackZ = Math.cos(kbAngle) * 4.5;
        this.totalBattles++;
        if (o.hp <= 0) {
          hero.defeats++;
          hero.fame += o.isIconic ? 52 : 20;
          if (hero.factionId !== 'syndicate') {
            hero.rescues++;
            this.totalRescues++;
          }
          this.killPerson(o, `於正面交鋒中敗於${hero.heroName || hero.name}的「${moveName}」`);
          this.addMemory(hero, `親手以「${moveName}」擊倒了${o.heroName || o.name}！`, 'battle');
        }
      }
    }

    // Real systemic collateral damage to nearby buildings from full-power bursts
    this.applyBuildingCollateral(impactX, impactZ, 6.2, 22);
    return { hits, moveName };
  }

  // =========================================================================
  // BUILDING DAMAGE & POST-WAR RECONSTRUCTION SYSTEM
  // =========================================================================
  damageBuilding(b: Building, dmg: number): void {
    if (b.type === 'tartarus' || b.type === 'park' || b.type === 'farm') return;
    if (b.damageState === 'ruined') return;
    b.hp = Math.max(0, b.hp - dmg);
    b.damagedYear = Math.floor(this.year);

    const prevState = b.damageState;
    if (b.hp <= 0) {
      b.damageState = 'ruined';
      b.repairProgress = 0;
    } else if (b.hp < b.maxHp * 0.68) {
      b.damageState = 'damaged';
      b.repairProgress = Math.min(b.repairProgress, 0.25);
    }

    if (b.damageState !== prevState) {
      const gy = this.terrain.surfaceHeightAt(b.x, b.z);
      this.pushVfx({
        kind: 'smoke',
        x: b.x,
        y: gy + 1.8,
        z: b.z,
        color: b.damageState === 'ruined' ? '#ef4444' : '#64748b',
        scale: b.damageState === 'ruined' ? 5.5 : 3.4,
        duration: 1.5,
      });
      const home = this.settlements.find((s) => s.id === b.settlementId);
      if (home) {
        home.publicTrust = Math.max(15, home.publicTrust - (b.damageState === 'ruined' ? 5 : 2));
      }
    }
  }

  private applyBuildingCollateral(x: number, z: number, radius: number, maxDmg: number): number {
    let affected = 0;
    for (const b of this.buildings) {
      if (b.damageState === 'ruined') continue;
      const d = Math.hypot(b.x - x, b.z - z);
      if (d <= radius) {
        const falloff = 1 - d / (radius + 0.5);
        const before = b.damageState;
        this.damageBuilding(b, maxDmg * Math.max(0.35, falloff));
        if (b.damageState !== before) affected++;
      }
    }
    return affected;
  }

  private stepBuildingReconstruction(dy: number, allowVfx: boolean): void {
    const activeVillains = this.people.filter((p) => p.alive && p.factionId === 'syndicate');
    const builders = this.people.filter(
      (p) => p.alive && (p.role === 'builder' || p.scheduleState === 'repair')
    );

    for (const b of this.buildings) {
      if (b.damageState === 'intact') continue;

      // Only rebuild once immediate combat / villains have cleared the vicinity!
      const underThreat = activeVillains.some((v) => Math.hypot(v.x - b.x, v.z - b.z) < 15);
      if (underThreat) continue;

      let nearbyWorkers = 0;
      for (const w of builders) {
        if (w.settlementId === b.settlementId && Math.hypot(w.x - b.x, w.z - b.z) < 7.5) {
          nearbyWorkers++;
        }
      }

      // Transition damaged/ruined -> rebuilding once peace returns & crew arrives (or civic crew begins)
      const repairRate = dy * (0.14 + nearbyWorkers * 0.22);
      if (repairRate > 0) {
        if (b.damageState === 'damaged' || b.damageState === 'ruined') {
          if (nearbyWorkers > 0 || this.year - (b.damagedYear ?? this.year) > 0.35) {
            b.damageState = 'rebuilding';
          }
        }
        if (b.damageState === 'rebuilding') {
          b.repairProgress = Math.min(1, b.repairProgress + repairRate);
          b.hp = Math.min(b.maxHp, b.maxHp * (0.25 + b.repairProgress * 0.75));

          if (b.repairProgress >= 1) {
            b.damageState = 'intact';
            b.hp = b.maxHp;
            b.repairProgress = 0;
            const home = this.settlements.find((s) => s.id === b.settlementId);
            if (home) {
              home.publicTrust = Math.min(100, home.publicTrust + 3);
              home.prosperity += 12;
            }
            if (allowVfx) {
              this.pushVfx({
                kind: 'rebuild',
                x: b.x,
                y: this.terrain.surfaceHeightAt(b.x, b.z) + 0.5,
                z: b.z,
                color: '#22c55e',
                scale: 5.5,
                duration: 1.2,
              });
            }
            const worker = builders.find((w) => w.settlementId === b.settlementId && Math.hypot(w.x - b.x, w.z - b.z) < 8);
            if (worker) {
              worker.buildingsContributed += 1;
              this.addMemory(worker, `完成「${BUILDING_LABELS[b.type]}」的戰後重建工程！`, 'build');
            }
            // If that was the last damaged building in the district, celebrate recovery!
            if (home) {
              const stillDamaged = this.buildings.some(
                (ob) => ob.settlementId === home.id && ob.damageState !== 'intact'
              );
              if (!stillDamaged) {
                this.addChronicle(
                  'settlement',
                  `${home.name}完成戰後重建`,
                  `在工匠與市民齊心協力下，${home.name}所有受損街區已修復完畢、重拾往日生機！`,
                  '#22c55e',
                  home.x,
                  home.z
                );
              }
            }
          }
        }
      }
    }
  }

  // =========================================================================
  // LIVE STATE-DRIVEN TACTICAL FLASHPOINTS (ZERO CONTRADICTION!)
  // =========================================================================
  private maybeSpawnFlashpoint(x: number, z: number, preferredTitle?: string): void {
    if (this.activeFlashpoint || this.flashpointCooldown > 0) return;

    // Locate the actual settlement under threat
    let nearestTown: Settlement | null = null;
    let bestD = 26;
    for (const s of this.settlements) {
      if (s.factionId === 'syndicate') continue;
      const d = Math.hypot(s.x - x, s.z - z);
      if (d < bestD) {
        bestD = d;
        nearestTown = s;
      }
    }
    if (!nearestTown) return;

    // Strictly query LIVE villains and LIVE defenders near this exact battlefield!
    const villainsHere = this.people.filter(
      (p) => p.alive && p.factionId === 'syndicate' && Math.hypot(p.x - x, p.z - z) <= 24
    );
    const heroesHere = this.people.filter(
      (p) =>
        p.alive &&
        p.factionId !== 'syndicate' &&
        (p.role === 'hero' || p.isIconic || p.isCustomHero) &&
        Math.hypot(p.x - nearestTown!.x, p.z - nearestTown!.z) <= 28
    );

    if (villainsHere.length === 0 || heroesHere.length === 0) return;

    // Find an actual allied city that has live heroes available to reinforce
    const reinforceSource = this.settlements
      .filter((s) => s.id !== nearestTown!.id && s.factionId !== 'syndicate' && s.heroCount > 0)
      .sort((a, b) => Math.hypot(a.x - nearestTown!.x, a.z - nearestTown!.z) - Math.hypot(b.x - nearestTown!.x, b.z - nearestTown!.z))[0];

    const intactBuildings = this.buildings.filter(
      (b) => b.settlementId === nearestTown!.id && b.damageState === 'intact'
    ).length;

    const topVillains = villainsHere
      .sort((a, b) => (b.quirk?.powerScore ?? 0) - (a.quirk?.powerScore ?? 0))
      .slice(0, 3);
    const topHeroes = heroesHere
      .sort((a, b) => (b.quirk?.powerScore ?? 0) - (a.quirk?.powerScore ?? 0))
      .slice(0, 3);

    this.activeFlashpoint = {
      id: this.nextId('fp'),
      title: preferredTitle ?? `${nearestTown.name}防線危機`,
      districtName: nearestTown.name,
      settlementId: nearestTown.id,
      x,
      z,
      attackerNames: topVillains.map((v) => v.heroName || v.name),
      defenderNames: topHeroes.map((h) => h.heroName || h.name),
      activeVillainIds: villainsHere.map((v) => v.id),
      activeHeroIds: heroesHere.map((h) => h.id),
      reinforcementSourceName: reinforceSource?.name,
      reinforcementSourceId: reinforceSource?.id,
      startYear: this.year,
      status: 'pending',
      initialIntactBuildings: intactBuildings,
      initialVillainCount: villainsHere.length,
      civiliansEvacuated: 0,
      buildingsDamaged: 0,
      villainsDefeated: 0,
      ttlYears: 1.5,
    };
  }

  applyFlashpointOrder(order: TacticalOrderType): void {
    const fp = this.activeFlashpoint;
    if (!fp || fp.status !== 'pending') return;

    fp.chosenOrder = order;
    fp.status = 'active';
    fp.ttlYears = 1.25;

    const town = this.getSettlementById(fp.settlementId);
    const liveVillains = fp.activeVillainIds
      .map((id) => this.getPersonById(id))
      .filter((p): p is Person => !!p && p.alive);
    const liveHeroes = fp.activeHeroIds
      .map((id) => this.getPersonById(id))
      .filter((p): p is Person => !!p && p.alive);

    const gy = this.terrain.surfaceHeightAt(fp.x, fp.z);

    if (order === 'evacuate') {
      // Real simulation consequence: nearby civilians evacuate away from battle & gain barrier shields; heroes escort them!
      let evacuated = 0;
      for (const p of this.people) {
        if (!p.alive || p.factionId === 'syndicate') continue;
        const d = Math.hypot(p.x - fp.x, p.z - fp.z);
        if (d <= 22 && !p.isIconic && !p.isCustomHero && p.role !== 'hero') {
          const awayAngle = Math.atan2(p.z - fp.z, p.x - fp.x);
          const safeX = p.x + Math.cos(awayAngle) * 14;
          const safeZ = p.z + Math.sin(awayAngle) * 14;
          const pt = this.terrain.isWalkable(safeX, safeZ)
            ? { x: safeX, z: safeZ }
            : this.terrain.findWalkablePoint(town ? town.x : fp.x, town ? town.z : fp.z, 18, this.rng);
          p.targetX = pt.x;
          p.targetZ = pt.z;
          p.scheduleState = 'evacuate';
          p.shieldTimer = 2.0;
          p.emotion = 'calm';
          evacuated++;
        }
      }
      fp.civiliansEvacuated = evacuated;
      for (const h of liveHeroes) {
        h.shieldTimer = 1.8;
        h.rescues += Math.max(1, Math.floor(evacuated / Math.max(1, liveHeroes.length)));
        this.totalRescues++;
        this.addMemory(h, `在${fp.districtName}執行緊急市民疏散與防禦護盾！`, 'hero');
      }
      if (town) town.publicTrust = Math.min(100, town.publicTrust + 10);
      this.pushVfx({ kind: 'heal', x: fp.x, y: gy + 0.3, z: fp.z, color: '#38bdf8', scale: 18, duration: 1.5 });
      this.pushVfx({ kind: 'comic_sfx', x: fp.x, y: gy + 3.4, z: fp.z, color: '#38bdf8', scale: 1.35, duration: 1.3, text: 'RESCUE!!' });
      this.onSound?.('bless');
    } else if (order === 'blitz') {
      // Real simulation consequence: all heroes here rush straight at villains with 1.75x Plus Ultra power -> fast takedowns, but collateral AoE damages nearby buildings & drains hero stamina!
      for (const h of liveHeroes) {
        h.powerBuffTimer = 1.8;
        h.emotion = 'determined';
        h.energy = Math.max(15, h.energy - 38);
        if (liveVillains.length > 0) {
          const target = this.pick(liveVillains);
          h.action = 'fight';
          h.scheduleState = 'combat';
          h.targetX = target.x;
          h.targetZ = target.z;
        }
        this.addMemory(h, `在${fp.districtName}發動「Plus Ultra 全力強攻」正面壓制敵軍！`, 'battle');
      }
      // Immediate shockwave surge on the battlefield -> real collateral building damage!
      this.applyBuildingCollateral(fp.x, fp.z, 11.5, 42);
      this.pushVfx({ kind: 'smash', x: fp.x, y: gy + 0.4, z: fp.z, color: '#facc15', scale: 17, duration: 1.2 });
      this.pushVfx({ kind: 'comic_sfx', x: fp.x, y: gy + 3.6, z: fp.z, color: '#facc15', scale: 1.55, duration: 1.35, text: 'PLUS ULTRA!!' });
      this.onSound?.('impact');
    } else if (order === 'reinforce') {
      // Real simulation consequence: pull up to 3 top heroes from neighboring city physically into this battle, leaving their source city temporarily thinner!
      const sourceId = fp.reinforcementSourceId;
      const incoming = sourceId
        ? this.people
            .filter((p) => p.alive && p.settlementId === sourceId && (p.role === 'hero' || p.isIconic || p.isCustomHero))
            .sort((a, b) => (b.quirk?.powerScore ?? 0) - (a.quirk?.powerScore ?? 0))
            .slice(0, 3)
        : [];

      for (const rHero of incoming) {
        const drop = this.terrain.findWalkablePoint(fp.x, fp.z, 6.5, this.rng);
        rHero.x = drop.x;
        rHero.z = drop.z;
        rHero.targetX = fp.x;
        rHero.targetZ = fp.z;
        rHero.action = 'fight';
        rHero.scheduleState = 'combat';
        rHero.powerBuffTimer = 1.4;
        fp.activeHeroIds.push(rHero.id);
        this.addMemory(rHero, `緊急跨區馳援${fp.districtName}防線！`, 'hero');
        this.pushVfx({
          kind: 'beam',
          x: drop.x,
          y: this.terrain.surfaceHeightAt(drop.x, drop.z),
          z: drop.z,
          color: rHero.customAppearance?.auraColor || '#38bdf8',
          scale: 1.6,
          duration: 1.2,
        });
      }
      this.pushVfx({ kind: 'comic_sfx', x: fp.x, y: gy + 3.5, z: fp.z, color: '#22c55e', scale: 1.35, duration: 1.3, text: 'BACKUP!!' });
      this.onSound?.('hero');
    }
  }

  dismissFlashpoint(): void {
    this.activeFlashpoint = null;
    this.flashpointCooldown = 2.0;
  }

  private stepFlashpoint(dy: number): void {
    if (this.flashpointCooldown > 0) {
      this.flashpointCooldown = Math.max(0, this.flashpointCooldown - dy);
    }
    const fp = this.activeFlashpoint;
    if (!fp) return;

    fp.ttlYears -= dy;

    if (fp.status === 'resolved') {
      if (fp.ttlYears <= 0) {
        this.activeFlashpoint = null;
        this.flashpointCooldown = 2.6;
      }
      return;
    }

    const aliveVillains = fp.activeVillainIds.filter((id) => this.getPersonById(id)?.alive).length;
    const intactNow = this.buildings.filter(
      (b) => b.settlementId === fp.settlementId && b.damageState === 'intact'
    ).length;

    fp.villainsDefeated = Math.max(0, fp.initialVillainCount - aliveVillains);
    fp.buildingsDamaged = Math.max(0, fp.initialIntactBuildings - intactNow);

    // Resolve once all live villains are defeated OR ttl expires — strictly reporting ACTUAL measured deltas!
    if (aliveVillains === 0 || fp.ttlYears <= 0) {
      fp.status = 'resolved';
      fp.ttlYears = 0.85;

      const orderLabel =
        fp.chosenOrder === 'evacuate'
          ? '市民疏散護盾'
          : fp.chosenOrder === 'blitz'
          ? 'Plus Ultra 全力強攻'
          : fp.chosenOrder === 'reinforce'
          ? `跨區援軍夾擊（來自${fp.reinforcementSourceName ?? '友城'}）`
          : '英雄自主迎擊';

      const victoryText =
        aliveVillains === 0
          ? `擊退全數 ${fp.villainsDefeated} 名敵軍`
          : `擊倒 ${fp.villainsDefeated} 名敵軍，尚有 ${aliveVillains} 名殘敵退離`;
      const dmgText =
        fp.buildingsDamaged > 0
          ? `，波及 ${fp.buildingsDamaged} 棟建築（工匠已啟動戰後重建）`
          : '，街區建築毫髮無傷';
      const evacText = fp.civiliansEvacuated > 0 ? `，成功護送 ${fp.civiliansEvacuated} 名市民` : '';

      fp.outcomeSummary = `採「${orderLabel}」：${victoryText}${evacText}${dmgText}。`;

      this.addChronicle(
        'war',
        `${fp.districtName}戰報`,
        fp.outcomeSummary,
        aliveVillains === 0 ? '#22c55e' : '#f59e0b',
        fp.x,
        fp.z
      );

      // Cascading ripple effect: if reinforcements left another city thin, syndicate may probe that city later
      if (fp.chosenOrder === 'reinforce' && fp.reinforcementSourceId) {
        const srcTown = this.getSettlementById(fp.reinforcementSourceId);
        if (srcTown) {
          srcTown.publicTrust = Math.max(25, srcTown.publicTrust - 6);
        }
      }
    }
  }

  // Trigger one of the 6 iconic MHA story arcs!
  triggerStoryArc(arcId: string): StoryArcEvent | null {
    const def = STORY_ARCS.find((a) => a.id === arcId);
    if (!def) return null;
    if (!this.triggeredArcIds.includes(arcId)) {
      this.triggeredArcIds.push(arcId);
    }

    const targetTown =
      this.settlements.find((s) => s.factionId === def.targetFaction) ?? this.settlements[0];
    const fx = targetTown.x;
    const fz = targetTown.z;

    this.executeArcDrama(def, targetTown);

    const ev: StoryArcEvent = {
      id: def.id,
      chapter: def.chapter,
      title: def.title,
      subtitle: def.subtitle,
      summary: def.summary,
      quote: def.quote,
      speaker: def.speaker,
      yearTriggered: Math.floor(this.year),
      color: def.color,
      focusX: fx,
      focusZ: fz,
    };

    this.activeStoryEvent = ev;
    this.addChronicle('story', `第 ${def.chapter} 章：${def.title}`, def.summary, def.color, fx, fz);
    this.onSound?.('era');
    this.onStoryTriggered?.(ev);
    return ev;
  }

  private executeArcDrama(def: StoryArcDef, town: Settlement): void {
    const deku = this.people.find((p) => p.iconicId === 'deku' && p.alive);
    const allMight = this.people.find((p) => p.iconicId === 'all_might' && p.alive);
    const shigaraki = this.people.find((p) => p.iconicId === 'shigaraki' && p.alive);
    const afo = this.people.find((p) => p.iconicId === 'afo' && p.alive);
    const endeavor = this.people.find((p) => p.iconicId === 'endeavor' && p.alive);
    const gy = this.terrain.surfaceHeightAt(town.x, town.z);

    if (def.id === 'arc_inheritance') {
      if (deku && deku.quirk) {
        deku.quirk.name = 'One For All（全覆蓋・覺醒）';
        deku.quirk.rank = 'S';
        deku.quirk.powerScore = 108;
        deku.fame += 65;
        deku.emotion = 'determined';
        this.addMemory(deku, '在歐爾麥特的託付下正式掌握「One For All」！', 'story');
        this.pushVfx({ kind: 'beam', x: deku.x, y: gy, z: deku.z, color: '#22c55e', scale: 2.2, duration: 2.0 });
      }
      if (allMight) {
        this.addMemory(allMight, '告訴綠谷出久：「你也可以成為英雄。」', 'story');
      }
    } else if (def.id === 'arc_usj') {
      const pt = this.findSafeStreetPoint(town.x - 8, town.z + 6, 7);
      if (shigaraki) {
        shigaraki.x = pt.x;
        shigaraki.z = pt.z;
        shigaraki.action = 'raid';
        this.addMemory(shigaraki, '透過黑霧突襲雄英 USJ 災害模擬中心！', 'story');
      }
      this.spawnNomu(pt.x + 2.5, pt.z + 2.0, 'USJ 腦無');
      this.pushVfx({ kind: 'shockwave', x: pt.x, y: gy + 0.2, z: pt.z, color: '#ef4444', scale: 16, duration: 1.6 });
      this.maybeSpawnFlashpoint(pt.x, pt.z, 'USJ 襲擊戰術焦點');
    } else if (def.id === 'arc_hosu') {
      this.spawnNomu(town.x + 6, town.z + 4, '保須市飛行腦無');
      this.spawnNomu(town.x - 6, town.z - 4, '英雄殺手追隨者');
      this.applyBuildingCollateral(town.x, town.z, 10, 32);
      if (endeavor) {
        endeavor.fame += 50;
        this.addMemory(endeavor, '在保須市以地獄之炎激戰多體腦無。', 'story');
      }
      this.pushVfx({ kind: 'explosion', x: town.x, y: gy + 0.3, z: town.z, color: '#f97316', scale: 15, duration: 1.4 });
      this.maybeSpawnFlashpoint(town.x, town.z, '保須市夜戰焦點');
    } else if (def.id === 'arc_kamino') {
      if (allMight && afo) {
        const amPt = this.findSafeStreetPoint(town.x + 5, town.z + 5, 6);
        const afoPt = this.findSafeStreetPoint(town.x - 5, town.z - 5, 6);
        allMight.x = amPt.x;
        allMight.z = amPt.z;
        afo.x = afoPt.x;
        afo.z = afoPt.z;
        this.addMemory(allMight, '神野之戰燃盡餘輝使出「合眾國重擊」擊敗 All For One，隨後引退。', 'story');
        this.addMemory(afo, '於神野之戰遭歐爾麥特重創並囚入塔爾塔羅斯。', 'story');
        allMight.fame += 140;
        allMight.defeats += 2;
        if (allMight.quirk) allMight.quirk.powerScore = Math.max(48, allMight.quirk.powerScore - 40);
        if (endeavor) {
          this.activeSymbolOfPeace = '奮進人 Endeavor';
          endeavor.title = '新任 No.1 英雄';
          endeavor.fame += 160;
        }
      }
      this.applyBuildingCollateral(town.x, town.z, 13, 55);
      this.pushVfx({ kind: 'beam', x: town.x, y: gy, z: town.z, color: '#facc15', scale: 3.4, duration: 2.3 });
      this.pushVfx({ kind: 'comic_sfx', x: town.x, y: gy + 4.5, z: town.z, color: '#facc15', scale: 1.7, duration: 1.6, text: 'UNITED STATES SMASH!!' });
    } else if (def.id === 'arc_deika') {
      if (shigaraki && shigaraki.quirk) {
        shigaraki.quirk.rank = 'EX';
        shigaraki.quirk.name = '崩壞（覺醒）';
        shigaraki.quirk.powerScore = 136;
        this.addMemory(shigaraki, '於泥花市解放記憶並覺醒大範圍崩壞！', 'story');
      }
      this.applyBuildingCollateral(town.x, town.z, 14, 60);
      this.pushVfx({ kind: 'shockwave', x: town.x, y: gy + 0.25, z: town.z, color: '#10b981', scale: 18, duration: 1.6 });
    } else if (def.id === 'arc_final') {
      if (deku && deku.quirk) {
        deku.quirk.rank = 'EX';
        deku.quirk.name = 'One For All（七個性全開）';
        deku.quirk.powerScore = 152;
        deku.fame += 180;
        this.activeSymbolOfPeace = '人偶 Deku';
      }
      this.spawnNomu(town.x + 9, town.z + 7, '高階腦無・赫德');
      if (afo) {
        const pt = this.findSafeStreetPoint(town.x - 8, town.z + 8, 6);
        afo.x = pt.x;
        afo.z = pt.z;
        afo.action = 'raid';
      }
      this.pushVfx({ kind: 'beam', x: town.x, y: gy, z: town.z, color: '#38bdf8', scale: 3.6, duration: 2.4 });
      this.maybeSpawnFlashpoint(town.x, town.z, '終末決戰・雄英總攻');
    }
  }

  dismissStoryEvent(): void {
    this.activeStoryEvent = null;
  }

  private findNearestWalkable(x: number, z: number): { x: number; z: number } {
    for (let r = 2; r < WORLD_RADIUS; r += 3) {
      for (let i = 0; i < 16; i++) {
        const a = (i / 16) * Math.PI * 2;
        const tx = x + Math.cos(a) * r;
        const tz = z + Math.sin(a) * r;
        if (this.terrain.isWalkable(tx, tz)) return { x: tx, z: tz };
      }
    }
    return { x: 0, z: 0 };
  }

  private pushOutOfBuildings(x: number, z: number, margin = 0.6): { x: number; z: number } {
    const res = resolveBuildingsCollision(x, z, this.buildings, margin, 3);
    return { x: res.x, z: res.z };
  }

  /**
   * Finds a walkable open-street position strictly outside ALL solid building OBBs
   * and nicely spaced away from existing people so crowds never clump on spawn!
   */
  private findSafeStreetPoint(cx: number, cz: number, radius: number): { x: number; z: number } {
    for (let attempt = 0; attempt < 28; attempt++) {
      const ang = this.rng() * Math.PI * 2;
      const r = Math.sqrt(this.rng()) * radius;
      const tx = cx + Math.cos(ang) * r;
      const tz = cz + Math.sin(ang) * r;
      if (!this.terrain.isWalkable(tx, tz)) continue;
      let inside = false;
      for (let i = 0; i < this.buildings.length; i++) {
        if (isPointInsideBuilding(tx, tz, this.buildings[i], 0.72, false)) {
          inside = true;
          break;
        }
      }
      if (inside) continue;
      // Avoid spawning right on top of another person
      if (attempt < 18) {
        let crowded = false;
        for (let i = 0; i < this.people.length; i++) {
          const o = this.people[i];
          if (!o.alive) continue;
          const dx = o.x - tx;
          const dz = o.z - tz;
          if (dx * dx + dz * dz < 2.25) {
            crowded = true;
            break;
          }
        }
        if (crowded) continue;
      }
      return { x: tx, z: tz };
    }
    const raw = this.terrain.findWalkablePoint(cx, cz, radius, this.rng);
    return this.pushOutOfBuildings(raw.x, raw.z, 0.72);
  }

  placeBuilding(
    settlement: Settlement,
    type: BuildingType,
    x: number,
    z: number,
    era: EraLevel,
    forcedRotation?: number
  ): Building {
    const maxHp = getBuildingMaxHp(type);
    const cardinalRot = Math.floor(this.rng() * 4) * (Math.PI / 2);
    const b: Building = {
      id: this.nextId('b'),
      settlementId: settlement.id,
      factionId: settlement.factionId,
      type,
      era,
      x,
      z,
      rotation: forcedRotation !== undefined ? forcedRotation : type === 'tartarus' ? 0.35 : cardinalRot,
      scale: type === 'ua_campus' || type === 'usj_dome' || type === 'tartarus' ? 1.0 : 0.94 + this.rng() * 0.14,
      builtYear: Math.floor(this.year),
      ageAnim: type === 'ua_campus' || type === 'usj_dome' || type === 'kamino_vault' || type === 'hosu_tower' || type === 'tartarus' ? 1 : 0,
      hp: maxHp,
      maxHp,
      damageState: 'intact',
      repairProgress: 0,
    };
    this.buildings.push(b);
    settlement.buildings.push(b.id);

    // Immediately escort any citizen standing on the new construction footprint cleanly onto the street!
    if (!BUILDING_FOOTPRINTS[type].walkable) {
      for (const p of this.people) {
        if (!p.alive) continue;
        if (isPointInsideBuilding(p.x, p.z, b, 0.65, false)) {
          const out = this.pushOutOfBuildings(p.x, p.z, 0.75);
          if (this.terrain.isWalkable(out.x, out.z)) {
            p.x = out.x;
            p.z = out.z;
          }
        }
      }
    }

    this.onNewBuilding?.(b);
    return b;
  }

  private chooseBuildingLocation(
    s: Settlement,
    nextType: BuildingType
  ): { x: number; z: number; rotation: number } | null {
    const newR = getBuildingBoundingRadius(nextType, 1.08);
    const isCapital = s.factionId === 'alliance' && this.settlements[0]?.id === s.id;
    const myRingR = getCityRingHalfExtent(s.factionId, isCapital);
    const blockStep = 5.6;
    const maxRing = Math.min(34, Math.max(21, s.radius + s.era * 1.8));

    for (let attempt = 0; attempt < 56; attempt++) {
      // Snap candidates to a neat orthogonal urban city-block grid around the Ring Boulevard!
      const gx = Math.round(((this.rng() * 2 - 1) * maxRing) / blockStep);
      const gz = Math.round(((this.rng() * 2 - 1) * maxRing) / blockStep);
      if (gx === 0 && gz === 0) continue;

      const x = s.x + gx * blockStep;
      const z = s.z + gz * blockStep;
      const distFromCenter = Math.hypot(x - s.x, z - s.z);
      if (distFromCenter < myRingR + 3.2 || distFromCenter > maxRing) continue;
      if (!this.terrain.isWalkable(x, z)) continue;
      if (this.terrain.groundHeightAt(x, z) < 0.85) continue;

      // Strictly keep EVERY city's Ring Boulevard 100% unobstructed so cars never hit buildings or reroute!
      let hitsRingRoad = false;
      for (let i = 0; i < this.settlements.length; i++) {
        const st = this.settlements[i];
        const stRing = getCityRingHalfExtent(st.factionId, i === 0 && st.factionId === 'alliance');
        if (isPointOnCityRingRoad(x, z, st.x, st.z, stRing, newR + 2.0)) {
          hitsRingRoad = true;
          break;
        }
      }
      if (hitsRingRoad) continue;

      // Cohesive urban block spacing: walkable sidewalks/alleys without empty rural wasteland!
      const tooClose = this.buildings.some((b) => {
        const minGap = newR + getBuildingBoundingRadius(b.type, b.scale) + 1.45;
        return Math.hypot(b.x - x, b.z - z) < minGap;
      });
      if (tooClose) continue;

      // Face squarely toward the city boulevard / center along clean cardinal axes
      const rawAng = Math.atan2(s.x - x, s.z - z);
      const rotation = Math.round(rawAng / (Math.PI / 2)) * (Math.PI / 2);
      return { x, z, rotation };
    }
    return null;
  }

  private pickNextBuildingType(s: Settlement): BuildingType {
    const cityBuildings = this.buildings.filter((b) => b.settlementId === s.id);
    const tallCount = cityBuildings.filter((b) => b.type === 'tower' || b.type === 'spire').length;
    // Balanced modern city skyline: ~14% stylish 5-6 story mid-rise towers, ~86% cozy shops, houses, apartments, parks & halls
    const maxTall = Math.max(2, Math.floor(cityBuildings.length * 0.14));
    const allowTall = s.era >= 3 && tallCount < maxTall;

    const r = this.rng();
    if (s.era === 1) {
      if (r < 0.30) return 'shop';
      if (r < 0.56) return 'hut';
      if (r < 0.74) return 'apartment';
      if (r < 0.86) return 'tent';
      if (r < 0.94) return 'park';
      return 'shrine';
    }
    if (s.era === 2) {
      if (r < 0.28) return 'shop';
      if (r < 0.50) return 'apartment';
      if (r < 0.68) return 'hut';
      if (r < 0.78) return 'tent';
      if (r < 0.86) return 'park';
      if (r < 0.92) return 'shrine';
      if (r < 0.96) return 'farm';
      return 'hall';
    }
    if (s.era === 3) {
      if (r < 0.25) return 'shop';
      if (r < 0.48) return 'apartment';
      if (r < 0.62) return 'hut';
      if (r < 0.72) return 'park';
      if (r < 0.80) return 'tent';
      if (r < 0.87) return 'factory';
      if (r < 0.93) return 'hall';
      return allowTall ? 'tower' : 'shrine';
    }
    if (s.era === 4) {
      if (r < 0.24) return 'shop';
      if (r < 0.46) return 'apartment';
      if (r < 0.58) return 'hut';
      if (r < 0.68) return 'park';
      if (r < 0.76) return 'academy';
      if (r < 0.84) return 'hall';
      if (r < 0.90) return 'shrine';
      return allowTall ? 'tower' : 'monument';
    }
    if (r < 0.22) return 'shop';
    if (r < 0.44) return 'apartment';
    if (r < 0.56) return 'hut';
    if (r < 0.66) return 'park';
    if (r < 0.74) return 'academy';
    if (r < 0.82) return 'factory';
    if (r < 0.88) return 'shrine';
    return allowTall ? (r < 0.95 ? 'tower' : 'spire') : 'monument';
  }

  // God powers
  triggerAwakenPulse(x: number, z: number): number {
    let count = 0;
    for (const p of this.people) {
      if (!p.alive || p.quirk) continue;
      if (Math.hypot(p.x - x, p.z - z) <= 13) {
        this.awakenQuirk(p);
        count++;
        if (count >= 6) break;
      }
    }
    if (count === 0) {
      for (const p of this.people) {
        if (p.alive && p.quirk && Math.hypot(p.x - x, p.z - z) <= 13) {
          p.quirk.powerScore += 6;
          p.morale = 100;
          count++;
        }
      }
    }
    this.pushVfx({
      kind: 'shockwave',
      x,
      y: this.terrain.surfaceHeightAt(x, z) + 0.2,
      z,
      color: '#38bdf8',
      scale: 13,
      duration: 1.1,
    });
    this.onSound?.('awaken');
    return count;
  }

  triggerBlessing(x: number, z: number): void {
    for (const p of this.people) {
      if (!p.alive) continue;
      if (Math.hypot(p.x - x, p.z - z) <= 16) {
        p.hp = p.maxHp;
        p.energy = 100;
        p.morale = 100;
        p.emotion = 'joy';
        this.addMemory(p, '沐浴在奇蹟光輝中，重振「Plus Ultra」信念！', 'life');
      }
    }
    for (const b of this.buildings) {
      if (b.damageState !== 'intact' && Math.hypot(b.x - x, b.z - z) <= 16) {
        b.damageState = 'rebuilding';
        b.repairProgress = Math.min(1, b.repairProgress + 0.55);
      }
    }
    for (const s of this.settlements) {
      if (Math.hypot(s.x - x, s.z - z) <= 18) {
        s.food += 45;
        s.materials += 40;
        s.research += 28;
        s.publicTrust = Math.min(100, s.publicTrust + 8);
      }
    }
    this.pushVfx({
      kind: 'heal',
      x,
      y: this.terrain.surfaceHeightAt(x, z) + 0.2,
      z,
      color: '#facc15',
      scale: 14,
      duration: 1.3,
    });
    this.onSound?.('bless');
  }

  triggerVillainRaid(x: number, z: number): void {
    this.spawnNomu(x, z, '高階腦無');
    const synd = this.settlements.find((s) => s.factionId === 'syndicate') ?? this.settlements[0];
    for (let i = 0; i < 3; i++) {
      const pt = this.terrain.findWalkablePoint(x, z, 5, this.rng);
      const v = this.spawnPerson(synd, pt.x, pt.z, 24 + Math.floor(this.rng() * 14), 1, 'villain');
      v.alignment = -78;
      v.factionId = 'syndicate';
      v.action = 'raid';
      v.scheduleState = 'combat';
      this.awakenQuirk(v, true);
    }
    const gy = this.terrain.surfaceHeightAt(x, z);
    this.pushVfx({ kind: 'shockwave', x, y: gy + 0.2, z, color: '#ef4444', scale: 13, duration: 1.1 });
    this.pushVfx({ kind: 'comic_sfx', x, y: gy + 3.2, z, color: '#ef4444', scale: 1.4, duration: 1.3, text: 'VILLAIN RAID!!' });
    this.addChronicle('war', '敵聯合黑霧突襲', '黑霧傳送高階腦無與敵聯合突擊隊現身！', '#ef4444', x, z);
    this.onSound?.('impact');
    this.flashpointCooldown = 0;
    this.maybeSpawnFlashpoint(x, z, '黑霧突襲緊急防禦');
  }

  triggerMeteor(x: number, z: number): void {
    let casualties = 0;
    for (const p of this.people) {
      if (!p.alive) continue;
      const d = Math.hypot(p.x - x, p.z - z);
      if (d <= 12) {
        const dmg = p.isCustomHero || p.isIconic ? 45 : (1 - d / 13) * 145;
        p.hp -= dmg;
        p.emotion = 'fear';
        p.morale = Math.max(10, p.morale - 35);
        if (p.hp <= 0) {
          this.killPerson(p, '殞命於災難衝擊之中');
          casualties++;
        } else {
          this.addMemory(p, '在毀滅性的衝擊波中奮力護住周邊市民。', 'battle');
        }
      }
    }
    const damaged = this.applyBuildingCollateral(x, z, 15, 130);
    const gy = this.terrain.surfaceHeightAt(x, z);
    this.pushVfx({ kind: 'meteor', x, y: gy + 0.3, z, color: '#f97316', scale: 15, duration: 1.5 });
    this.pushVfx({ kind: 'comic_sfx', x, y: gy + 4.2, z, color: '#f97316', scale: 1.6, duration: 1.4, text: 'KABOOM!!' });
    this.addChronicle(
      'disaster',
      '超大型災害降臨',
      `衝擊造成 ${casualties} 名市民喪生、${damaged} 棟建築毀損，英雄與工匠隊緊急投入救援與重建。`,
      '#f97316',
      x,
      z
    );
    this.onSound?.('impact');
  }

  triggerReclaimLand(x: number, z: number): { reclaimed: boolean; settlement: Settlement | null } {
    const maxR = WORLD_RADIUS * 1.32;
    const dist = Math.hypot(x, z);
    const cx = dist > maxR ? (x / dist) * maxR : x;
    const cz = dist > maxR ? (z / dist) * maxR : z;

    this.terrain.addReclaimedLand(cx, cz, 19.5, 1.72);

    this.pushVfx({
      kind: 'shockwave',
      x: cx,
      y: 1.85,
      z: cz,
      color: '#14b8a6',
      scale: 20,
      duration: 1.5,
    });
    this.onSound?.('bless');

    let nearest: Settlement | null = null;
    let nearestDist = Infinity;
    for (const s of this.settlements) {
      const d = Math.hypot(s.x - cx, s.z - cz);
      if (d < nearestDist) {
        nearestDist = d;
        nearest = s;
      }
    }

    if (nearestDist >= 18 && this.settlements.length < 18) {
      const factionId: FactionId = nearest ? nearest.factionId : 'alliance';
      const newTown = this.createSettlement(factionId, cx, cz);
      newTown.era = Math.max(2, (nearest?.era ?? 2) - 1) as EraLevel;
      newTown.radius = 12.5 + newTown.era * 1.2;
      this.addChronicle(
        'settlement',
        `填海人工島落成：${newTown.name}`,
        `神蹟填海築起全新近海人工島，${FACTIONS[factionId].shortName}隨即架設跨海大橋並進駐開發！`,
        '#14b8a6',
        cx,
        cz
      );
      return { reclaimed: true, settlement: newTown };
    }

    if (nearest) {
      nearest.radius = Math.min(36, nearest.radius + 3.5);
      nearest.materials += 35;
    }
    this.addChronicle(
      'settlement',
      '海岸填海擴張工程',
      `${nearest ? nearest.name : '主島'}沿岸成功填海造陸，為市民騰出更多臨海街區與公園空間。`,
      '#14b8a6',
      cx,
      cz
    );
    return { reclaimed: true, settlement: null };
  }

  private killPerson(p: Person, reason: string): void {
    if (!p.alive) return;
    p.alive = false;
    p.hp = 0;
    this.totalDeceased++;
    if (this.controlledHeroId === p.id) this.controlledHeroId = null;
    this.addMemory(p, reason, 'loss');

    const home = this.settlements.find((s) => s.id === p.settlementId);
    if (home && p.factionId !== 'syndicate') {
      home.publicTrust = Math.max(15, home.publicTrust - (p.isIconic ? 8 : 1));
    }

    if (p.isCustomHero || p.isIconic || (p.quirk && (p.quirk.rank === 'S' || p.quirk.rank === 'EX'))) {
      this.addChronicle(
        'legend',
        `${p.heroName || p.name}落幕`,
        `${reason}（救援 ${p.rescues} 次 · 擊敗 ${p.defeats} 敵）。`,
        '#94a3b8',
        p.x,
        p.z
      );
    }
  }

  private recalcSettlement(s: Settlement): void {
    let pop = 0;
    let awakened = 0;
    let heroes = 0;
    let villains = 0;
    let leaderAlive = false;
    for (const p of this.people) {
      if (!p.alive || p.settlementId !== s.id) continue;
      pop++;
      if (p.quirk) awakened++;
      if (p.role === 'hero') heroes++;
      if (p.role === 'villain') villains++;
      if (p.id === s.leaderId) leaderAlive = true;
    }
    let damaged = 0;
    let rebuilding = 0;
    for (const b of this.buildings) {
      if (b.settlementId !== s.id) continue;
      if (b.damageState === 'damaged' || b.damageState === 'ruined') damaged++;
      else if (b.damageState === 'rebuilding') rebuilding++;
    }
    s.population = pop;
    s.awakenedCount = awakened;
    s.heroCount = heroes;
    s.villainCount = villains;
    s.damagedBuildingCount = damaged;
    s.rebuildingCount = rebuilding;
    const damagePenalty = damaged * 10 + rebuilding * 4;
    s.prosperity = Math.max(10, Math.round(pop * 1.8 + s.buildings.length * 12 + s.era * 30 - damagePenalty));

    if (!leaderAlive && pop > 0) {
      const candidate = this.people
        .filter((p) => p.alive && p.settlementId === s.id)
        .sort((a, b) => (b.fame + (b.quirk?.powerScore ?? 0)) - (a.fame + (a.quirk?.powerScore ?? 0)))[0];
      if (candidate) {
        s.leaderId = candidate.id;
        if (!candidate.isCustomHero && !candidate.isIconic) candidate.role = 'leader';
        this.addMemory(candidate, `成為${s.name}的領導者。`, 'hero');
      }
    }
  }

  step(dtYears: number, allowVfx = true): void {
    if (dtYears <= 0) return;

    const maxSlice = 0.25;
    let remaining = Math.min(dtYears, 12);
    let isFirst = true;
    while (remaining > 0.0001) {
      const slice = Math.min(remaining, maxSlice);
      this.stepSlice(slice, allowVfx && isFirst);
      isFirst = false;
      remaining -= slice;
    }

    if (!this.activeStoryEvent) {
      for (const arc of STORY_ARCS) {
        if (!this.triggeredArcIds.includes(arc.id) && this.year >= arc.triggerYear) {
          this.triggerStoryArc(arc.id);
          break;
        }
      }
    }
  }

  private stepSlice(dy: number, allowVfx: boolean): void {
    this.year += dy;
    const visualMoveScale = Math.min(dy * 5.2, 1.45);

    const living: Person[] = [];
    for (const p of this.people) {
      if (p.alive) living.push(p);
    }
    const livingCount = living.length;

    const settlementMap = new Map<string, Settlement>();
    for (const s of this.settlements) settlementMap.set(s.id, s);

    // Lightweight spatial hash grid for natural pedestrian personal-space separation (eliminates rigid clumping!)
    const cellSize = 2.6;
    const grid = new Map<number, Person[]>();
    for (let i = 0; i < living.length; i++) {
      const p = living[i];
      const gx = Math.floor(p.x / cellSize);
      const gz = Math.floor(p.z / cellSize);
      const key = ((gx + 200) << 10) | (gz + 200);
      let bucket = grid.get(key);
      if (!bucket) {
        bucket = [];
        grid.set(key, bucket);
      }
      bucket.push(p);
    }

    for (let idx = 0; idx < living.length; idx++) {
      const p = living[idx];

      p.age += dy;
      if (p.age >= p.lifespan) {
        this.killPerson(p, '功成身退，平靜走完一生');
        continue;
      }

      p.combatCooldown = Math.max(0, p.combatCooldown - dy);
      if (p.lungeTimer && p.lungeTimer > 0) p.lungeTimer = Math.max(0, p.lungeTimer - dy * 4);
      if (p.shieldTimer && p.shieldTimer > 0) p.shieldTimer = Math.max(0, p.shieldTimer - dy);
      if (p.powerBuffTimer && p.powerBuffTimer > 0) p.powerBuffTimer = Math.max(0, p.powerBuffTimer - dy);

      p.hp = Math.min(p.maxHp, p.hp + dy * 10);
      p.energy = Math.min(100, p.energy + dy * 6);

      // Apply combat knockback smoothly if struck (strictly resolved against building walls!)
      if (p.knockbackX || p.knockbackZ) {
        const kx = p.x + (p.knockbackX ?? 0) * Math.min(0.45, dy * 6);
        const kz = p.z + (p.knockbackZ ?? 0) * Math.min(0.45, dy * 6);
        const pushedKb = resolveBuildingsCollision(kx, kz, this.buildings, 0.58, 3);
        if (this.terrain.isWalkable(pushedKb.x, pushedKb.z)) {
          p.x = pushedKb.x;
          p.z = pushedKb.z;
        }
        p.knockbackX = (p.knockbackX ?? 0) * 0.62;
        p.knockbackZ = (p.knockbackZ ?? 0) * 0.62;
        if (Math.hypot(p.knockbackX, p.knockbackZ) < 0.08) {
          p.knockbackX = 0;
          p.knockbackZ = 0;
        }
      }

      if (!p.quirk && p.age >= 5 && p.age <= 34) {
        const awakenProb = dy * (0.012 + this.year * 0.00025);
        if (this.rng() < awakenProb) {
          this.awakenQuirk(p, !allowVfx);
        }
      }

      // Skip AI navigation for the player-controlled hero
      if (p.id === this.controlledHeroId) continue;

      const home = settlementMap.get(p.settlementId) || this.settlements[0];
      if (!home) continue;

      // Everyday "塵世" life milestones for civilians
      if (!p.isIconic && !p.isCustomHero && p.age >= 18 && p.age <= 55 && this.rng() < dy * 0.045) {
        if (!p.partnerId) {
          const mate = living.find(
            (o) =>
              o.id !== p.id &&
              !o.isIconic &&
              !o.isCustomHero &&
              !o.partnerId &&
              o.settlementId === p.settlementId &&
              o.age >= 18 &&
              Math.abs(o.age - p.age) < 12
          );
          if (mate) {
            p.partnerId = mate.id;
            mate.partnerId = p.id;
            p.emotion = 'joy';
            mate.emotion = 'joy';
            this.addMemory(p, `在${home.name}的商店街邂逅並愛上了${mate.name}，兩人共組溫暖家庭。`, 'life');
            this.addMemory(mate, `接受了${p.name}的心意，一起在${home.name}展開新生活。`, 'life');
          }
        } else if (this.rng() < 0.35) {
          const sliceLifeEvents = [
            `週末在${home.name}的櫻花公園與家人野餐散步。`,
            `在商店街買了熱騰騰的鯛魚燒，心情格外平靜。`,
            `遠遠看見職業英雄巡邏經過，忍不住揮手加油。`,
            `和鄰居聊起城裡剛落成的新店舖與生活點滴。`,
          ];
          this.addMemory(p, this.pick(sliceLifeEvents), 'life');
        }
      }

      // Compute neighbor personal-space separation ALWAYS (even while dwelling or fighting — eliminates crowd piles!)
      const gx = Math.floor(p.x / cellSize);
      const gz = Math.floor(p.z / cellSize);
      let sepX = 0;
      let sepZ = 0;
      let overlapCount = 0;
      for (let ox = -1; ox <= 1; ox++) {
        for (let oz = -1; oz <= 1; oz++) {
          const bucket = grid.get(((gx + ox + 200) << 10) | (gz + oz + 200));
          if (!bucket) continue;
          for (let bIdx = 0; bIdx < bucket.length; bIdx++) {
            const other = bucket[bIdx];
            if (other === p) continue;
            const sx = p.x - other.x;
            const sz = p.z - other.z;
            const dSq = sx * sx + sz * sz;
            const minSpace = 1.6;
            if (dSq < minSpace * minSpace) {
              if (dSq > 0.0004) {
                const d = Math.sqrt(dSq);
                const strength = (minSpace - d) / minSpace;
                sepX += (sx / d) * strength;
                sepZ += (sz / d) * strength;
              } else {
                // Exact overlap tie-breaker using unique hash angle
                const ang = ((hashStr(p.id) % 360) * Math.PI) / 180;
                sepX += Math.cos(ang);
                sepZ += Math.sin(ang);
              }
              if (++overlapCount >= 8) break;
            }
          }
        }
      }

      // Compute natural steering toward destination + sub-stepped tangential wall-sliding!
      const dx = p.targetX - p.x;
      const dz = p.targetZ - p.z;
      const dist = Math.hypot(dx, dz);
      const speedMult =
        p.action === 'fight' || p.action === 'raid' || p.scheduleState === 'evacuate'
          ? 1.55 * p.walkSpeed
          : p.isCustomHero || p.isIconic
          ? 1.12 * p.walkSpeed
          : 0.92 * p.walkSpeed;

      const isDwelling = dist <= 0.72 && (p.dwellTimer > 0 || p.action === 'rest' || p.action === 'social');
      let blockedAgainstWall = false;

      if (isDwelling) {
        p.dwellTimer = Math.max(0, p.dwellTimer - dy);
        // Gentle personal-space nudge even while standing still so people never stack in piles!
        if (overlapCount > 0) {
          const sLen = Math.hypot(sepX, sepZ) || 1;
          const pushStep = Math.min(0.32, visualMoveScale * 0.65);
          const nudged = resolveBuildingsCollision(
            p.x + (sepX / sLen) * pushStep,
            p.z + (sepZ / sLen) * pushStep,
            this.buildings,
            0.58,
            3
          );
          if (this.terrain.isWalkable(nudged.x, nudged.z)) {
            p.x = nudged.x;
            p.z = nudged.z;
          }
        }
      } else if (dist > 0.45) {
        let dirX = dx / dist;
        let dirZ = dz / dist;

        // Strong personal-space separation blend so pedestrians flow smoothly past each other
        dirX += sepX * 1.15;
        dirZ += sepZ * 1.15;
        const dLen = Math.hypot(dirX, dirZ) || 1;
        dirX /= dLen;
        dirZ /= dLen;

        const stepDist = Math.min(dist, visualMoveScale * speedMult * 1.12);
        const subSteps = Math.max(1, Math.min(5, Math.ceil(stepDist / 0.6)));
        const subDist = stepDist / subSteps;

        const startX = p.x;
        const startZ = p.z;
        let curX = p.x;
        let curZ = p.z;
        let moveDirX = dirX;
        let moveDirZ = dirZ;
        const turnSign = (hashStr(p.id) & 1) === 0 ? 1 : -1;

        for (let s = 0; s < subSteps; s++) {
          const candX = curX + moveDirX * subDist;
          const candZ = curZ + moveDirZ * subDist;
          const col = resolveBuildingsCollision(candX, candZ, this.buildings, 0.58, 3);

          if (col.hit) {
            // Tangential wall-sliding around building corners so people NEVER get stuck against U.A. walls!
            const t1x = -col.normalZ;
            const t1z = col.normalX;
            const dot = t1x * dirX + t1z * dirZ;
            const slideSign = Math.abs(dot) > 0.12 ? (dot >= 0 ? 1 : -1) : turnSign;
            const slideX = t1x * slideSign;
            const slideZ = t1z * slideSign;
            const slid = resolveBuildingsCollision(
              col.x + slideX * subDist * 0.72,
              col.z + slideZ * subDist * 0.72,
              this.buildings,
              0.58,
              3
            );
            if (this.terrain.isWalkable(slid.x, slid.z)) {
              curX = slid.x;
              curZ = slid.z;
              moveDirX = slideX;
              moveDirZ = slideZ;
            } else if (this.terrain.isWalkable(col.x, col.z)) {
              curX = col.x;
              curZ = col.z;
            }
          } else if (this.terrain.isWalkable(col.x, col.z)) {
            curX = col.x;
            curZ = col.z;
          } else {
            blockedAgainstWall = true;
            break;
          }
        }

        const actualMoved = Math.hypot(curX - startX, curZ - startZ);
        p.x = curX;
        p.z = curZ;

        if (actualMoved < stepDist * 0.22 && stepDist > 0.12) {
          blockedAgainstWall = true;
        }
        if (actualMoved > 0.02) {
          p.facing = Math.atan2(curX - startX, curZ - startZ);
          p.walkPhase += actualMoved * (3.9 + p.walkSpeed * 0.6);
        }
      }

      // If blocked by cliff/corner or finished dwelling, pick a fresh unobstructed destination immediately!
      p.actionTimer -= blockedAgainstWall ? dy * 3.8 : dy;
      const isFighter = p.role === 'hero' || p.role === 'villain' || p.isCustomHero || p.isIconic;
      const needsNewPlan =
        blockedAgainstWall ||
        (isFighter && p.actionTimer <= 0) ||
        (!isFighter && dist <= 0.75 && p.dwellTimer <= 0) ||
        p.actionTimer <= -2.0;

      if (needsNewPlan) {
        p.actionTimer = isFighter ? 0.35 + this.rng() * 0.45 : 0.7 + this.rng() * 1.1;
        this.decideAction(p, home, allowVfx);
      }

      if (p.action === 'gather') {
        home.food += dy * 2.1;
        home.materials += dy * 1.8;
      } else if (p.action === 'build') {
        home.materials += dy * 1.3;
        p.buildingsContributed += dy * 0.25;
      } else if (p.action === 'research') {
        home.research += dy * (2.6 + home.era * 0.7) * (p.quirk ? 1.35 : 1.0);
        p.researchContributed += dy * 0.5;
      } else if (p.action === 'patrol' && (p.role === 'hero' || p.isCustomHero)) {
        p.fame += dy * 0.4;
      }
    }

    // Advance post-war building reconstruction & active Tactical Flashpoint
    this.stepBuildingReconstruction(dy, allowVfx);
    this.stepFlashpoint(dy);

    for (const s of this.settlements) {
      this.recalcSettlement(s);
      s.food += dy * (1.2 + s.era * 0.9);
      s.research += dy * (0.45 * s.era);

      const buildCost = 20 + s.era * 14;
      // Pause new building sprawl while city still has ruined buildings needing urgent post-war repair
      if (s.damagedBuildingCount === 0 && s.materials >= buildCost && s.buildings.length < 20 + s.era * 9) {
        const bType = this.pickNextBuildingType(s);
        const spot = this.chooseBuildingLocation(s, bType);
        if (spot) {
          s.materials -= buildCost;
          this.placeBuilding(s, bType, spot.x, spot.z, s.era, spot.rotation);
          s.radius = Math.min(36, s.radius + 0.4);
          const builder = living.find((p) => p.settlementId === s.id && p.role === 'builder');
          if (builder) {
            this.addMemory(builder, `協助興建了${s.name}的「${BUILDING_LABELS[bType]}」。`, 'build');
          }
        }
      }

      if (s.era < 5 && s.damagedBuildingCount === 0) {
        const nextEra = (s.era + 1) as EraLevel;
        const req = ERA_INFO[nextEra];
        if (s.research >= req.researchNeeded && s.population >= Math.max(8, req.popNeeded - 8)) {
          s.era = nextEra;
          s.radius = Math.min(36, s.radius + 3.4);
          this.addChronicle(
            'era',
            `${s.name}邁入「${req.name}」`,
            `${FACTIONS[s.factionId].name}文明大幅躍升，城市版圖向外擴張！`,
            req.color,
            s.x,
            s.z
          );
          if (allowVfx) {
            this.pushVfx({
              kind: 'shockwave',
              x: s.x,
              y: this.terrain.surfaceHeightAt(s.x, s.z) + 0.3,
              z: s.z,
              color: req.color,
              scale: Math.max(16, s.radius * 0.9),
              duration: 1.6,
            });
            this.onSound?.('era');
          }
        }
      }
    }

    this.birthAccumulator += dy * (1.3 + this.settlements.length * 1.25);
    while (this.birthAccumulator >= 1 && livingCount < MAX_POPULATION) {
      this.birthAccumulator -= 1;
      const fertile = this.settlements.filter((s) => s.food > 18 && s.population < 120);
      if (fertile.length === 0) break;
      const s = this.pick(fertile);
      s.food -= 10;
      const pt = this.findSafeStreetPoint(s.x, s.z, s.radius * 0.85);
      const child = this.spawnPerson(s, pt.x, pt.z, 0, Math.min(12, Math.floor(1 + this.year / 28)));
      if (this.rng() < 0.35 + s.era * 0.08) this.awakenQuirk(child, true);
    }

    // Autonomous frontier & coastal land reclamation expansion (up to 18 cities!)
    this.diplomacyTimer += dy;
    if (this.diplomacyTimer >= 1.5) {
      this.diplomacyTimer = 0;
      if (this.rng() < 0.38 && this.settlements.length < 18) {
        const candidates = this.settlements.filter((s) => s.era >= 2 && s.population >= 15);
        if (candidates.length > 0) {
          const pioneer = this.pick(candidates);
          let founded = false;

          const tryInland = this.settlements.length < 7 || this.rng() < 0.35;
          if (tryInland) {
            for (let i = 0; i < 20; i++) {
              const ang = this.rng() * Math.PI * 2;
              const dist = 20 + this.rng() * 26;
              const nx = pioneer.x + Math.cos(ang) * dist;
              const nz = pioneer.z + Math.sin(ang) * dist;
              if (Math.hypot(nx, nz) > WORLD_RADIUS * 0.84) continue;
              if (!this.terrain.isWalkable(nx, nz)) continue;
              if (this.terrain.groundHeightAt(nx, nz) < 1.0) continue;
              if (this.settlements.some((s) => Math.hypot(s.x - nx, s.z - nz) < 17.5)) continue;
              const newTown = this.createSettlement(pioneer.factionId, nx, nz);
              newTown.era = Math.max(1, pioneer.era - 1) as EraLevel;
              newTown.radius = 10.5 + newTown.era * 1.4;
              founded = true;
              break;
            }
          }

          if (!founded) {
            for (let i = 0; i < 32; i++) {
              const ang = this.rng() * Math.PI * 2;
              const dist = 66 + this.rng() * 44;
              const nx = Math.cos(ang) * dist;
              const nz = Math.sin(ang) * dist;
              if (this.terrain.groundHeightAt(nx, nz) > 0.15) continue;
              if (Math.hypot(nx - -58, nz - 52) < 22) continue;
              if (this.settlements.some((s) => Math.hypot(s.x - nx, s.z - nz) < 22)) continue;

              const patchR = 18.5 + this.rng() * 4.5;
              this.terrain.addReclaimedLand(nx, nz, patchR, 1.72);
              const newTown = this.createSettlement(pioneer.factionId, nx, nz);
              newTown.era = Math.max(2, pioneer.era - 1) as EraLevel;
              newTown.radius = 12.5 + newTown.era * 1.3;
              this.addChronicle(
                'settlement',
                `文明填海造地：${newTown.name}`,
                `${FACTIONS[pioneer.factionId].name}見主島漸趨飽和，於近海填海築起全新人工島並架設跨海大橋！`,
                '#14b8a6',
                nx,
                nz
              );
              if (allowVfx) {
                this.pushVfx({
                  kind: 'shockwave',
                  x: nx,
                  y: 1.85,
                  z: nz,
                  color: '#14b8a6',
                  scale: patchR,
                  duration: 1.6,
                });
              }
              break;
            }
          }
        }
      }
    }

    if (this.people.length > MAX_POPULATION + 260) {
      this.people = this.people.filter(
        (p) => p.alive || p.isCustomHero || p.isIconic || p.fame > 45
      );
    }
  }

  private pickBuildingEntrance(b: Building): { x: number; z: number } {
    const fp = BUILDING_FOOTPRINTS[b.type];
    const r = (fp.shape === 'circle' ? fp.r : Math.max(fp.hw, fp.hd)) * b.scale + 1.65;
    for (let attempt = 0; attempt < 8; attempt++) {
      const ang = b.rotation + (this.rng() - 0.5) * (attempt < 4 ? 1.8 : Math.PI * 2);
      const tx = b.x + Math.sin(ang) * r;
      const tz = b.z + Math.cos(ang) * r;
      const safe = this.pushOutOfBuildings(tx, tz, 0.72);
      if (this.terrain.isWalkable(safe.x, safe.z)) return safe;
    }
    return this.findSafeStreetPoint(b.x, b.z, getBuildingRadius(b.type) + 4.5);
  }

  private decideAction(p: Person, home: Settlement, allowVfx: boolean): void {
    // 1. Combat engagement for heroes/villains with anti-dogpile encirclement ring!
    if (p.role === 'hero' || p.role === 'villain' || p.isCustomHero || p.isIconic) {
      const enemy = this.findNearestHostile(p, p.isCustomHero || p.isIconic ? 24 : 15);
      if (enemy) {
        // Prevent 20 heroes from piling onto a single enemy pixel: max 4 nearby fighters engage at once
        let engagedAllies = 0;
        const myDist = Math.hypot(enemy.x - p.x, enemy.z - p.z);
        for (let i = 0; i < this.people.length; i++) {
          const o = this.people[i];
          if (!o.alive || o.id === p.id || o.factionId !== p.factionId) continue;
          if (o.action !== 'fight') continue;
          const od = Math.hypot(enemy.x - o.x, enemy.z - o.z);
          if (od < myDist && od < 7.5) engagedAllies++;
        }

        if (engagedAllies < 4 || myDist < 6.0 || p.isCustomHero) {
          p.action = 'fight';
          p.scheduleState = 'combat';
          // Stagger approach angle around enemy so fighters form a clean dramatic ring!
          const ringAng = ((hashStr(p.id) % 360) * Math.PI) / 180;
          const ringR = 2.4 + ((hashStr(p.id) >>> 4) % 10) * 0.14;
          const slot = this.pushOutOfBuildings(
            enemy.x + Math.cos(ringAng) * ringR,
            enemy.z + Math.sin(ringAng) * ringR,
            0.62
          );
          p.targetX = slot.x;
          p.targetZ = slot.z;
          p.dwellTimer = 0;
          if (myDist <= 5.5 && p.combatCooldown <= 0) {
            this.resolveDuel(p, enemy, allowVfx);
          }
          return;
        }
      }
    }

    // 2. Low-HP retreat to actual home building
    if (p.hp < p.maxHp * 0.42) {
      p.action = 'rest';
      p.scheduleState = 'home';
      const homeB = p.homeBuildingId ? this.buildings.find((b) => b.id === p.homeBuildingId) : undefined;
      const pt = homeB
        ? this.pickBuildingEntrance(homeB)
        : this.findSafeStreetPoint(home.x, home.z, home.radius * 0.8);
      p.targetX = pt.x;
      p.targetZ = pt.z;
      p.dwellTimer = 0.7 + this.rng() * 0.7;
      p.emotion = 'fear';
      return;
    }

    // 3. Distributed villain raids across MULTIPLE vulnerable hero/freefolk districts
    if (p.role === 'villain' && (p.action === 'raid' || this.rng() < 0.28)) {
      const targets = this.settlements.filter((s) => s.factionId !== 'syndicate');
      if (targets.length > 0) {
        const targetTown = this.pick(targets);
        p.action = 'raid';
        p.scheduleState = 'combat';
        const pt = this.findSafeStreetPoint(targetTown.x, targetTown.z, targetTown.radius * 0.95);
        p.targetX = pt.x;
        p.targetZ = pt.z;
        p.dwellTimer = 0;
        return;
      }
    }

    // 4. Varied hero patrol routes spread across entire district & neighboring towns (no clumping at U.A. gate!)
    if (p.isCustomHero || p.isIconic || p.role === 'hero') {
      p.action = 'patrol';
      p.scheduleState = 'patrol';
      const heroTowns = this.settlements.filter((s) => s.factionId !== 'syndicate');
      const target =
        heroTowns.length > 1 && this.rng() < 0.35
          ? this.pick(heroTowns)
          : home;
      const townBuildings = this.buildings.filter((b) => b.settlementId === target.id && b.type !== 'tartarus');
      if (townBuildings.length > 0 && this.rng() < 0.52) {
        const b = this.pick(townBuildings);
        const pt = this.pickBuildingEntrance(b);
        p.targetX = pt.x;
        p.targetZ = pt.z;
      } else {
        const pt = this.findSafeStreetPoint(target.x, target.z, target.radius + 5.0);
        p.targetX = pt.x;
        p.targetZ = pt.z;
      }
      p.dwellTimer = 0.4 + this.rng() * 0.85;
      p.emotion = this.rng() < 0.6 ? 'determined' : 'calm';
      return;
    }

    // 5. Post-war Reconstruction Duty: builders prioritize walking to damaged/ruined/rebuilding sites!
    const cityBuildings = this.buildings.filter((b) => b.settlementId === home.id && b.type !== 'tartarus');
    const damagedSite = cityBuildings.find((b) => b.damageState !== 'intact');
    if (damagedSite && (p.role === 'builder' || this.rng() < 0.32)) {
      const pt = this.pickBuildingEntrance(damagedSite);
      p.action = 'build';
      p.scheduleState = 'repair';
      p.targetBuildingId = damagedSite.id;
      p.targetX = pt.x;
      p.targetZ = pt.z;
      p.dwellTimer = 0.8 + this.rng() * 0.9;
      p.emotion = 'determined';
      return;
    }

    // 6. Natural Everyday "塵世" Daily Schedules tied to REAL buildings (shops, parks, shrines, homes, face-to-face chats)!
    const r = this.rng();
    const shops = cityBuildings.filter((b) => b.type === 'shop' || b.type === 'hall' || b.type === 'tent');
    const parks = cityBuildings.filter((b) => b.type === 'park' || b.type === 'farm');
    const shrines = cityBuildings.filter((b) => b.type === 'shrine' || b.type === 'monument');
    const homes = cityBuildings.filter((b) => b.type === 'hut' || b.type === 'apartment');

    if (r < 0.24 && shops.length > 0) {
      const b = this.pick(shops);
      const pt = this.pickBuildingEntrance(b);
      p.action = 'gather';
      p.scheduleState = 'shop';
      p.targetBuildingId = b.id;
      p.targetX = pt.x;
      p.targetZ = pt.z;
      p.dwellTimer = 0.55 + this.rng() * 0.95;
      p.emotion = 'joy';
    } else if (r < 0.44 && parks.length > 0) {
      const b = this.pick(parks);
      const pt = this.findSafeStreetPoint(b.x, b.z, 3.8);
      p.action = 'social';
      p.scheduleState = 'park';
      p.targetBuildingId = b.id;
      p.targetX = pt.x;
      p.targetZ = pt.z;
      p.dwellTimer = 0.7 + this.rng() * 1.1;
      p.emotion = 'calm';
    } else if (r < 0.58 && shrines.length > 0) {
      const b = this.pick(shrines);
      const pt = this.pickBuildingEntrance(b);
      p.action = 'research';
      p.scheduleState = 'shrine';
      p.targetBuildingId = b.id;
      p.targetX = pt.x;
      p.targetZ = pt.z;
      p.dwellTimer = 0.5 + this.rng() * 0.85;
      p.emotion = 'calm';
    } else if (r < 0.74 && homes.length > 0) {
      const myHome = (p.homeBuildingId && homes.find((h) => h.id === p.homeBuildingId)) || this.pick(homes);
      const pt = this.pickBuildingEntrance(myHome);
      p.action = 'rest';
      p.scheduleState = 'home';
      p.targetBuildingId = myHome.id;
      p.targetX = pt.x;
      p.targetZ = pt.z;
      p.dwellTimer = 0.75 + this.rng() * 1.15;
      p.emotion = 'calm';
    } else if (r < 0.88) {
      // Meet up with a neighbor/partner & face them to chat!
      const friend =
        (p.partnerId && this.getPersonById(p.partnerId)) ||
        this.people.find(
          (o) =>
            o.alive &&
            o.id !== p.id &&
            o.settlementId === p.settlementId &&
            !o.isIconic &&
            Math.hypot(o.x - p.x, o.z - p.z) < 12
        );
      if (friend && friend.alive) {
        const ang = Math.atan2(p.z - friend.z, p.x - friend.x);
        const chatPt = this.pushOutOfBuildings(
          friend.x + Math.cos(ang) * 1.8,
          friend.z + Math.sin(ang) * 1.8,
          0.65
        );
        p.targetX = chatPt.x;
        p.targetZ = chatPt.z;
        p.facing = Math.atan2(friend.x - p.x, friend.z - p.z);
        p.action = 'social';
        p.scheduleState = 'chat';
        p.dwellTimer = 0.65 + this.rng() * 0.9;
        p.emotion = 'joy';
        return;
      }
      // Fallback stroll along open neighborhood streets
      const pt = this.findSafeStreetPoint(home.x, home.z, home.radius + 3.5);
      p.action = 'wander';
      p.scheduleState = 'commute';
      p.targetX = pt.x;
      p.targetZ = pt.z;
      p.dwellTimer = 0.3 + this.rng() * 0.6;
    } else {
      // Builder/scholar work errand near city infrastructure
      p.action = p.role === 'builder' ? 'build' : p.role === 'scholar' ? 'research' : 'gather';
      p.scheduleState = 'commute';
      const b = cityBuildings.length > 0 ? this.pick(cityBuildings) : undefined;
      const pt = b
        ? this.pickBuildingEntrance(b)
        : this.findSafeStreetPoint(home.x, home.z, home.radius);
      p.targetX = pt.x;
      p.targetZ = pt.z;
      p.dwellTimer = 0.45 + this.rng() * 0.8;
    }
  }

  private findNearestHostile(p: Person, range: number): Person | null {
    let best: Person | null = null;
    let bestDist = range;
    for (const o of this.people) {
      if (!o.alive || o.id === p.id) continue;
      const hostile =
        (p.factionId === 'syndicate' && o.factionId !== 'syndicate') ||
        (p.factionId !== 'syndicate' && o.factionId === 'syndicate');
      if (!hostile) continue;
      const d = Math.hypot(o.x - p.x, o.z - p.z);
      if (d < bestDist) {
        bestDist = d;
        best = o;
      }
    }
    return best;
  }

  private resolveDuel(attacker: Person, defender: Person, allowVfx: boolean): void {
    attacker.combatCooldown = 0.22;
    attacker.lungeTimer = 0.25;
    this.totalBattles++;

    const buffMult = attacker.powerBuffTimer && attacker.powerBuffTimer > 0 ? 1.65 : 1.0;
    const shieldMult = defender.shieldTimer && defender.shieldTimer > 0 ? 0.35 : 1.0;
    const atkPower = (attacker.quirk?.powerScore ?? 14) * (attacker.isCustomHero ? 1.45 : 1.0) * buffMult;
    const dmg = Math.max(8, atkPower * (0.4 + this.rng() * 0.42) * shieldMult);
    defender.hp -= dmg;
    attacker.emotion = 'determined';
    defender.emotion = 'anger';

    // Real physical knockback on strike!
    const kbAngle = Math.atan2(defender.x - attacker.x, defender.z - attacker.z);
    const kbPower = attacker.isIconic || attacker.isCustomHero ? 2.8 : 1.4;
    defender.knockbackX = Math.sin(kbAngle) * kbPower;
    defender.knockbackZ = Math.cos(kbAngle) * kbPower;

    const midX = (attacker.x + defender.x) * 0.5;
    const midZ = (attacker.z + defender.z) * 0.5;
    const midY = this.terrain.surfaceHeightAt(midX, midZ);

    // High-power Quirk clashes deal real collateral damage to surrounding buildings!
    if (atkPower >= 68 && this.rng() < 0.36) {
      this.applyBuildingCollateral(midX, midZ, 6.2, atkPower * 0.22);
    }

    // Trigger a live Tactical Flashpoint if major fighters clash near a hero/freefolk district
    if ((attacker.isIconic || attacker.isCustomHero || defender.isIconic) && this.rng() < 0.22) {
      this.maybeSpawnFlashpoint(midX, midZ);
    }

    if (allowVfx) {
      const col = attacker.customAppearance?.auraColor || attacker.quirk?.color || '#f97316';
      const isMajor = !!(attacker.isCustomHero || attacker.isIconic || (attacker.quirk && attacker.quirk.rank === 'S'));
      const startY = this.terrain.surfaceHeightAt(attacker.x, attacker.z) + 1.1;
      const endY = this.terrain.surfaceHeightAt(defender.x, defender.z) + 1.0;

      // 1. Dynamic elemental projectile / energy slash arc
      this.pushVfx({
        kind: 'projectile',
        x: attacker.x,
        y: startY,
        z: attacker.z,
        targetX: defender.x,
        targetY: endY,
        targetZ: defender.z,
        color: col,
        scale: isMajor ? 1.25 : 0.78,
        duration: 0.28,
      });

      // 2. Impact shockwave ring
      this.pushVfx({
        kind: attacker.iconicId === 'all_might' || attacker.iconicId === 'deku' || isMajor ? 'smash' : 'clash',
        x: midX,
        y: midY + 0.8,
        z: midZ,
        color: col,
        scale: isMajor ? 5.2 : 2.3,
        duration: 0.52,
      });

      // 3. Punchy comic/anime onomatopoeia burst!
      if (isMajor && this.rng() < 0.55) {
        this.pushVfx({
          kind: 'comic_sfx',
          x: midX,
          y: midY + 2.8,
          z: midZ,
          color: col,
          scale: attacker.powerBuffTimer ? 1.4 : 1.05,
          duration: 0.95,
          text: comicSfxForElement(attacker.quirk?.element, !!(attacker.powerBuffTimer && attacker.powerBuffTimer > 0)),
        });
      }
    }

    if (defender.hp <= 0) {
      attacker.defeats++;
      attacker.fame += defender.isIconic ? 48 : defender.quirk ? 22 : 6;
      if (attacker.factionId !== 'syndicate') {
        attacker.rescues++;
        this.totalRescues++;
        const home = this.settlements.find((s) => s.id === attacker.settlementId);
        if (home) home.publicTrust = Math.min(100, home.publicTrust + 2);
      }
      const move = attacker.quirk?.signatureMove ? `「${attacker.quirk.signatureMove}」` : '';
      this.killPerson(defender, `在激戰中敗於${attacker.heroName || attacker.name}的${move}`);
      this.addMemory(
        attacker,
        `以${move || '全力一擊'}擊敗了「${defender.heroName || defender.name}」。`,
        'battle'
      );

      if (attacker.isCustomHero || (attacker.isIconic && defender.isIconic)) {
        this.addChronicle(
          'war',
          `${attacker.heroName || attacker.name} 擊敗 ${defender.heroName || defender.name}`,
          `${move || attacker.quirk?.name || '絕技'}撼動戰場，英雄排行榜產生新變動！`,
          attacker.customAppearance?.auraColor || attacker.quirk?.color || '#38bdf8',
          attacker.x,
          attacker.z
        );
      }
    }
  }

  getPersonById(id: string): Person | null {
    return this.people.find((p) => p.id === id) ?? null;
  }

  getSettlementById(id: string): Settlement | null {
    return this.settlements.find((s) => s.id === id) ?? null;
  }

  consumeVfx(): VFXEvent[] {
    if (this.vfxQueue.length === 0) return [];
    const copy = this.vfxQueue;
    this.vfxQueue = [];
    return copy;
  }

  getSnapshot(
    selectedPersonId: string | null,
    selectedSettlementId: string | null
  ): WorldSnapshot {
    let population = 0;
    let awakenedCount = 0;
    let heroCount = 0;
    let villainCount = 0;
    const factionPopulations: Record<FactionId, number> = {
      alliance: 0,
      citadel: 0,
      freefolk: 0,
      syndicate: 0,
    };
    const factionEras: Record<FactionId, EraLevel> = {
      alliance: 1,
      citadel: 1,
      freefolk: 1,
      syndicate: 1,
    };
    const factionHeroes: Record<FactionId, number> = {
      alliance: 0,
      citadel: 0,
      freefolk: 0,
      syndicate: 0,
    };
    const factionVillains: Record<FactionId, number> = {
      alliance: 0,
      citadel: 0,
      freefolk: 0,
      syndicate: 0,
    };
    const customHeroes: Person[] = [];
    const iconicCast: Person[] = [];
    const sampleCivilians: Person[] = [];
    const heroCandidates: Person[] = [];

    let activeFighters = 0;
    for (const p of this.people) {
      if (p.isCustomHero && p.alive) customHeroes.push(p);
      if (p.isIconic && p.alive && p.iconicId) iconicCast.push(p);
      if (!p.alive) continue;
      if (p.action === 'fight') activeFighters++;
      if (!p.isIconic && !p.isCustomHero && sampleCivilians.length < 30) {
        sampleCivilians.push(p);
      }
      population++;
      factionPopulations[p.factionId]++;
      if (p.quirk) awakenedCount++;
      if (
        p.role === 'hero' ||
        (p.isCustomHero && p.alignment > 0) ||
        (p.isIconic && p.factionId !== 'syndicate' && p.factionId !== 'freefolk')
      ) {
        heroCount++;
        factionHeroes[p.factionId]++;
        heroCandidates.push(p);
      }
      if (p.role === 'villain') {
        villainCount++;
        factionVillains[p.factionId]++;
      }
    }

    const heroRanking = heroCandidates
      .sort((a, b) => (b.fame + b.rescues * 10 + b.defeats * 12) - (a.fame + a.rescues * 10 + a.defeats * 12))
      .slice(0, 12)
      .map((h) => ({ ...h }));

    let highestEra: EraLevel = 1;
    let trustSum = 0;
    for (const s of this.settlements) {
      if (s.era > highestEra) highestEra = s.era;
      if (s.era > factionEras[s.factionId]) factionEras[s.factionId] = s.era;
      trustSum += s.publicTrust;
    }

    let damagedBuildings = 0;
    let rebuildingBuildings = 0;
    for (const b of this.buildings) {
      if (b.damageState === 'damaged' || b.damageState === 'ruined') damagedBuildings++;
      else if (b.damageState === 'rebuilding') rebuildingBuildings++;
    }

    const sp = selectedPersonId ? this.getPersonById(selectedPersonId) : null;
    const ss = selectedSettlementId ? this.getSettlementById(selectedSettlementId) : null;

    return {
      stats: {
        year: Math.floor(this.year),
        population,
        awakenedCount,
        heroCount,
        villainCount,
        settlementCount: this.settlements.length,
        buildingCount: this.buildings.length,
        damagedBuildings,
        rebuildingBuildings,
        publicTrustAvg: this.settlements.length > 0 ? Math.round(trustSum / this.settlements.length) : 75,
        activeWarsCount: Math.ceil(activeFighters / 2),
        highestEra,
        totalDeceased: this.totalDeceased,
        totalBattles: this.totalBattles,
        totalRescues: this.totalRescues,
        completedArcs: this.triggeredArcIds.length,
        reclaimedZonesCount: this.terrain.reclaimedPatches.length,
      },
      settlements: this.settlements.map((s) => ({ ...s })),
      recentChronicle: this.chronicle.slice(0, 60),
      selectedPerson: sp ? { ...sp, memories: sp.memories.slice(0, 26) } : null,
      selectedSettlement: ss ? { ...ss } : null,
      customHeroes: customHeroes.map((h) => ({ ...h })),
      heroRanking,
      iconicCast: iconicCast.map((c) => ({ ...c })),
      sampleCivilians: sampleCivilians.map((c) => ({ ...c })),
      triggeredArcIds: [...this.triggeredArcIds],
      activeStoryEvent: this.activeStoryEvent,
      activeFlashpoint: this.activeFlashpoint ? { ...this.activeFlashpoint } : null,
      controlledHeroId: this.controlledHeroId,
      activeSymbolOfPeace: this.activeSymbolOfPeace,
      factionPopulations,
      factionEras,
      factionHeroes,
      factionVillains,
    };
  }
}
