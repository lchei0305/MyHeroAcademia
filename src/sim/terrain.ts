import { WATER_LEVEL, WORLD_RADIUS } from './constants';

export type BiomeType =
  | 'deep_water'
  | 'water'
  | 'sand'
  | 'plains'
  | 'forest'
  | 'highland'
  | 'mountain'
  | 'snow'
  | 'reclaimed';

export interface ReclaimedPatch {
  id: string;
  x: number;
  z: number;
  radius: number;
  targetHeight: number;
}

export interface CityPlateau {
  x: number;
  z: number;
  radius: number;
  height: number;
}

// Deterministic hash-based 2D value noise for repeatable terrain shared by sim & 3D mesh
function hash2(ix: number, iz: number, seed: number): number {
  let n = ix * 374761393 + iz * 668265263 + seed * 1442695041;
  n = (n ^ (n >> 13)) * 1274126177;
  return ((n ^ (n >> 16)) >>> 0) / 4294967295;
}

function smoothstep(t: number): number {
  return t * t * (3 - 2 * t);
}

function valueNoise2D(x: number, z: number, seed: number): number {
  const ix = Math.floor(x);
  const iz = Math.floor(z);
  const fx = smoothstep(x - ix);
  const fz = smoothstep(z - iz);

  const v00 = hash2(ix, iz, seed);
  const v10 = hash2(ix + 1, iz, seed);
  const v01 = hash2(ix, iz + 1, seed);
  const v11 = hash2(ix + 1, iz + 1, seed);

  const nx0 = v00 + (v10 - v00) * fx;
  const nx1 = v01 + (v11 - v01) * fx;
  return nx0 + (nx1 - nx0) * fz;
}

function fbm(x: number, z: number, seed: number, octaves = 4): number {
  let sum = 0;
  let amp = 0.5;
  let freq = 1;
  let norm = 0;
  for (let i = 0; i < octaves; i++) {
    sum += valueNoise2D(x * freq, z * freq, seed + i * 101) * amp;
    norm += amp;
    amp *= 0.5;
    freq *= 2.02;
  }
  return sum / norm;
}

export class TerrainField {
  readonly seed: number;
  reclaimedPatches: ReclaimedPatch[] = [];
  cityPlateaus: CityPlateau[] = [];
  terrainVersion = 0;

  constructor(seed = 2026) {
    this.seed = seed;
  }

  addReclaimedLand(x: number, z: number, radius = 18, targetHeight = 1.68): ReclaimedPatch {
    const patch: ReclaimedPatch = {
      id: `rec-${this.reclaimedPatches.length + 1}`,
      x,
      z,
      radius,
      targetHeight,
    };
    this.reclaimedPatches.push(patch);
    this.terrainVersion++;
    return patch;
  }

  addCityPlateau(x: number, z: number, radius = 21): void {
    const baseH = Math.max(1.55, Math.min(4.2, this.sampleRaw(x, z)));
    this.cityPlateaus.push({ x, z, radius, height: baseH });
    this.terrainVersion++;
  }

  isReclaimed(x: number, z: number): boolean {
    for (let i = 0; i < this.reclaimedPatches.length; i++) {
      const p = this.reclaimedPatches[i];
      if (Math.hypot(x - p.x, z - p.z) <= p.radius * 0.96) return true;
    }
    return false;
  }

  sampleRaw(x: number, z: number): number {
    const dist = Math.hypot(x, z);
    const normR = dist / WORLD_RADIUS;

    // Gentle continent with two scenic mountain ridges and coastal bays
    const base = fbm(x * 0.022 + 12.3, z * 0.022 - 7.1, this.seed, 4);
    const detail = fbm(x * 0.065 - 3.4, z * 0.065 + 5.2, this.seed + 77, 3);
    const ridgeNoise = 1 - Math.abs(fbm(x * 0.032 + 1.1, z * 0.032 + 9.4, this.seed + 313, 3) * 2 - 1);

    // Coastal falloff keeping a lush walkable island center
    const radialMask = Math.max(0, 1 - Math.pow(normR / 0.96, 2.4));

    // Gentle outer archipelago islets far from center for horizon depth
    let islet = 0;
    if (normR > 1.02 && normR < 1.5) {
      const iso = fbm(x * 0.035, z * 0.035, this.seed + 911, 3);
      islet = Math.max(0, (iso - 0.58) * 18);
    }

    // Subtle valley near center so initial civilizations thrive smoothly
    const centerFlatten = Math.exp(-(dist * dist) / (34 * 34));
    const mountainMask = Math.pow(Math.max(0, ridgeNoise - 0.52) / 0.48, 1.9) * (1 - centerFlatten * 0.72);

    let h =
      -3.8 +
      radialMask * (6.2 + base * 5.4 + detail * 1.4) +
      radialMask * mountainMask * 11.5 +
      islet;

    // Apply dynamically engineered coastal Land Reclamation (填海造地 / 人工島)!
    for (let i = 0; i < this.reclaimedPatches.length; i++) {
      const p = this.reclaimedPatches[i];
      const d = Math.hypot(x - p.x, z - p.z);
      if (d < p.radius * 1.18) {
        if (d <= p.radius * 0.86) {
          h = Math.max(h, p.targetHeight);
        } else {
          // Crisp seawall embankment slope from reclaimed plateau down to seabed
          const t = Math.max(0, Math.min(1, (d - p.radius * 0.86) / (p.radius * 0.32)));
          const slopeH = p.targetHeight * (1 - smoothstep(t)) + -2.8 * smoothstep(t);
          h = Math.max(h, slopeH);
        }
      }
    }

    // Gently level urban city districts so plazas, streets, buildings & cars sit cleanly flush
    for (let i = 0; i < this.cityPlateaus.length; i++) {
      const cp = this.cityPlateaus[i];
      const d = Math.hypot(x - cp.x, z - cp.z);
      if (d < cp.radius * 1.32) {
        if (d <= cp.radius * 0.88) {
          h = cp.height;
        } else {
          const t = smoothstep(Math.max(0, Math.min(1, (d - cp.radius * 0.88) / (cp.radius * 0.44))));
          h = cp.height * (1 - t) + h * t;
        }
      }
    }

    return h;
  }

  groundHeightAt(x: number, z: number): number {
    return this.sampleRaw(x, z);
  }

  surfaceHeightAt(x: number, z: number): number {
    return Math.max(WATER_LEVEL, this.sampleRaw(x, z));
  }

  getBiome(x: number, z: number): BiomeType {
    if (this.isReclaimed(x, z)) return 'reclaimed';
    const h = this.sampleRaw(x, z);
    if (h < -1.8) return 'deep_water';
    if (h < 0.15) return 'water';
    if (h < 1.15) return 'sand';
    if (h > 10.6) return 'snow';
    if (h > 7.6) return 'mountain';
    if (h > 5.0) return 'highland';
    const moisture = fbm(x * 0.04 + 21.7, z * 0.04 - 14.3, this.seed + 521, 3);
    return moisture > 0.53 ? 'forest' : 'plains';
  }

  isWalkable(x: number, z: number): boolean {
    // Allow walking & building far out onto newly reclaimed offshore islands!
    if (Math.hypot(x, z) > WORLD_RADIUS * 1.44) return false;
    const h = this.sampleRaw(x, z);
    return h > 0.45 && h < 8.4;
  }

  findWalkablePoint(centerX: number, centerZ: number, radius: number, rng: () => number): { x: number; z: number } {
    for (let i = 0; i < 24; i++) {
      const a = rng() * Math.PI * 2;
      const r = Math.sqrt(rng()) * radius;
      const x = centerX + Math.cos(a) * r;
      const z = centerZ + Math.sin(a) * r;
      if (this.isWalkable(x, z)) return { x, z };
    }
    return { x: centerX, z: centerZ };
  }
}
