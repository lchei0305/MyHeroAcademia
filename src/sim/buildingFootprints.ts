import type { Building, BuildingType } from './types';

export interface BuildingFootprint {
  shape: 'box' | 'circle';
  /** Half-width along building local X axis (before b.scale) */
  hw: number;
  /** Half-depth along building local Z axis (before b.scale) */
  hd: number;
  /** Circle radius (used when shape === 'circle', before b.scale) */
  r: number;
  /** Optional local Z center offset (for front awnings, steps, or balconies) */
  offsetZ?: number;
  /** Walkable open-air plazas/parks/fields that pedestrians may enter (roads & new buildings still avoid them) */
  walkable?: boolean;
}

/**
 * Single Source of Truth for 3D building collision footprints (matches models.ts 1:1).
 * Shared by pedestrian OBB collision, building spacing, and terrain-aware highway routing.
 */
export const BUILDING_FOOTPRINTS: Record<BuildingType, BuildingFootprint> = {
  ua_campus: { shape: 'box', hw: 7.4, hd: 6.45, r: 9.8, offsetZ: 0.45 },
  usj_dome: { shape: 'circle', hw: 7.3, hd: 7.3, r: 7.35 },
  kamino_vault: { shape: 'box', hw: 6.2, hd: 4.85, r: 7.85 },
  tartarus: { shape: 'circle', hw: 8.8, hd: 8.8, r: 8.8 },
  hosu_tower: { shape: 'box', hw: 3.45, hd: 3.45, r: 4.85 },
  shop: { shape: 'box', hw: 2.1, hd: 2.25, r: 3.1, offsetZ: 0.35 },
  apartment: { shape: 'box', hw: 2.25, hd: 2.15, r: 3.15, offsetZ: 0.25 },
  hut: { shape: 'box', hw: 1.85, hd: 1.65, r: 2.5 },
  tent: { shape: 'box', hw: 1.9, hd: 1.6, r: 2.5 },
  hall: { shape: 'box', hw: 2.8, hd: 2.35, r: 3.65 },
  factory: { shape: 'box', hw: 2.6, hd: 2.15, r: 3.35 },
  academy: { shape: 'box', hw: 2.95, hd: 2.2, r: 3.7 },
  tower: { shape: 'box', hw: 2.15, hd: 2.15, r: 3.05 },
  spire: { shape: 'box', hw: 2.35, hd: 2.35, r: 3.35 },
  shrine: { shape: 'box', hw: 2.75, hd: 2.55, r: 3.75 },
  monument: { shape: 'circle', hw: 2.35, hd: 2.35, r: 2.35 },
  park: { shape: 'box', hw: 3.2, hd: 2.8, r: 4.25, walkable: true },
  farm: { shape: 'box', hw: 2.8, hd: 2.3, r: 3.65, walkable: true },
};

export function getBuildingBoundingRadius(type: BuildingType, scale = 1): number {
  return BUILDING_FOOTPRINTS[type].r * scale;
}

/**
 * Canonical half-extent of a city's paved rounded-square Ring Boulevard.
 * Shared by engine.ts (street-aligned city block placement) and roadPathfinder.ts (closed-loop boulevard mesh & cars).
 */
export function getCityRingHalfExtent(factionId: string, isCapital = false): number {
  if (factionId === 'alliance' && isCapital) return 12.6;
  return 10.6;
}

/**
 * Checks whether world point (x, z) falls inside a city's paved rounded-square Ring Boulevard strip
 * (so newly placed buildings NEVER overlap the road or block vehicles!).
 */
export function isPointOnCityRingRoad(
  x: number,
  z: number,
  cx: number,
  cz: number,
  ringHalfExtent: number,
  extraMargin = 2.6
): boolean {
  const dx = Math.abs(x - cx);
  const dz = Math.abs(z - cz);
  const cornerR = 3.2;
  const inner = ringHalfExtent - cornerR;
  const qx = Math.max(0, dx - inner);
  const qz = Math.max(0, dz - inner);
  // Signed distance to the rounded-square centerline (0 right on the asphalt centerline)
  const sd = Math.hypot(qx, qz) + Math.min(Math.max(dx - inner, dz - inner), 0) - cornerR;
  return Math.abs(sd) < extraMargin;
}

export interface BuildingPushResult {
  x: number;
  z: number;
  hit: boolean;
  normalX: number;
  normalZ: number;
}

/**
 * Tests whether world point (x, z) overlaps a single building's exact rotated OBB or circle
 * expanded by `margin`.
 */
export function isPointInsideBuilding(
  x: number,
  z: number,
  b: Building,
  margin: number,
  includeWalkable = false
): boolean {
  const fp = BUILDING_FOOTPRINTS[b.type];
  if (!includeWalkable && fp.walkable) return false;
  if (!includeWalkable && b.damageState === 'ruined') return false;

  const dx = x - b.x;
  const dz = z - b.z;
  const maxR = fp.r * b.scale + margin + 0.5;
  if (dx * dx + dz * dz > maxR * maxR) return false;

  if (fp.shape === 'circle') {
    const rad = fp.r * b.scale + margin;
    return dx * dx + dz * dz < rad * rad;
  }

  // Transform into building local space (inverse rotation by -b.rotation)
  const cos = Math.cos(b.rotation);
  const sin = Math.sin(b.rotation);
  // Three.js rotation.y rotates local (lx, lz) -> world (lx*cos + lz*sin, -lx*sin + lz*cos)
  // Inverse: lx = dx*cos - dz*sin, lz = dx*sin + dz*cos
  const lx = dx * cos - dz * sin;
  const lz = dx * sin + dz * cos - (fp.offsetZ ?? 0) * b.scale;
  const hw = fp.hw * b.scale + margin;
  const hd = fp.hd * b.scale + margin;
  return Math.abs(lx) < hw && Math.abs(lz) < hd;
}

/**
 * Resolves exact OBB / circle collision against ALL solid buildings across multiple passes
 * so characters NEVER clip into walls or get squeezed between adjacent buildings.
 * Also returns the combined outward wall normal for smooth tangential corner-sliding!
 */
export function resolveBuildingsCollision(
  x: number,
  z: number,
  buildings: readonly Building[],
  margin = 0.55,
  passes = 3
): BuildingPushResult {
  let rx = x;
  let rz = z;
  let hitAny = false;
  let sumNx = 0;
  let sumNz = 0;

  for (let pass = 0; pass < passes; pass++) {
    let hitThisPass = false;

    for (let i = 0; i < buildings.length; i++) {
      const b = buildings[i];
      const fp = BUILDING_FOOTPRINTS[b.type];
      if (fp.walkable || b.damageState === 'ruined') continue;

      const dx = rx - b.x;
      const dz = rz - b.z;
      const broadR = fp.r * b.scale + margin + 0.6;
      if (dx * dx + dz * dz > broadR * broadR) continue;

      if (fp.shape === 'circle') {
        const rad = fp.r * b.scale + margin;
        const dSq = dx * dx + dz * dz;
        if (dSq < rad * rad) {
          const d = Math.sqrt(dSq);
          const nx = d > 0.0001 ? dx / d : 1;
          const nz = d > 0.0001 ? dz / d : 0;
          const push = rad - d + 0.03;
          rx += nx * push;
          rz += nz * push;
          sumNx += nx;
          sumNz += nz;
          hitAny = true;
          hitThisPass = true;
        }
      } else {
        const cos = Math.cos(b.rotation);
        const sin = Math.sin(b.rotation);
        const offZ = (fp.offsetZ ?? 0) * b.scale;
        const lx = dx * cos - dz * sin;
        const lz = dx * sin + dz * cos - offZ;
        const hw = fp.hw * b.scale + margin;
        const hd = fp.hd * b.scale + margin;

        if (Math.abs(lx) < hw && Math.abs(lz) < hd) {
          const penX = hw - Math.abs(lx);
          const penZ = hd - Math.abs(lz);

          let pushLx = 0;
          let pushLz = 0;
          let localNx = 0;
          let localNz = 0;

          if (penX < penZ) {
            const sgn = lx >= 0 ? 1 : -1;
            pushLx = sgn * (penX + 0.03);
            localNx = sgn;
          } else {
            const sgn = lz >= 0 ? 1 : -1;
            pushLz = sgn * (penZ + 0.03);
            localNz = sgn;
          }

          // Rotate push & normal back to world space
          const wx = pushLx * cos + pushLz * sin;
          const wz = -pushLx * sin + pushLz * cos;
          const wnx = localNx * cos + localNz * sin;
          const wnz = -localNx * sin + localNz * cos;

          rx += wx;
          rz += wz;
          sumNx += wnx;
          sumNz += wnz;
          hitAny = true;
          hitThisPass = true;
        }
      }
    }

    if (!hitThisPass) break;
  }

  const nLen = Math.hypot(sumNx, sumNz);
  return {
    x: rx,
    z: rz,
    hit: hitAny,
    normalX: nLen > 0.0001 ? sumNx / nLen : 0,
    normalZ: nLen > 0.0001 ? sumNz / nLen : 0,
  };
}
