import * as THREE from 'three';
import { getCityRingHalfExtent, isPointInsideBuilding } from '../sim/buildingFootprints';
import { WATER_LEVEL, WORLD_RADIUS } from '../sim/constants';
import type { TerrainField } from '../sim/terrain';
import type { Building } from '../sim/types';

export interface RoadSamplePoint {
  x: number;
  y: number;
  z: number;
  groundY: number;
  isBridge: boolean;
  rightX: number; // normalized XZ right vector for deck-locked lane offsets
  rightZ: number;
  tangentX: number; // normalized XZ forward tangent
  tangentZ: number;
  cumDist: number;
}

export interface SmartRoadRoute {
  samples: RoadSamplePoint[];
  totalLength: number;
  hasBridge: boolean;
  isClosed: boolean;
  kind: 'ring' | 'loop' | 'branch';
}

const GRID_STEP = 2.8;
const GRID_EXTENT = Math.ceil(WORLD_RADIUS * 1.48); // ~131u
const GRID_SIZE = Math.floor((GRID_EXTENT * 2) / GRID_STEP) + 1;
const SAFE_LAND_HEIGHT = 0.62;
const BRIDGE_DECK_Y = WATER_LEVEL + 2.5; // comfortably high above wave crests (±0.22)
const RING_CORNER_R = 3.2;

function worldToGrid(v: number): number {
  return Math.max(0, Math.min(GRID_SIZE - 1, Math.round((v + GRID_EXTENT) / GRID_STEP)));
}

function gridToWorld(g: number): number {
  return g * GRID_STEP - GRID_EXTENT;
}

// Fast binary min-heap for A* road pathfinding
class MinHeap {
  private keys: number[] = [];
  private vals: number[] = [];

  get size(): number {
    return this.keys.length;
  }

  push(key: number, val: number): void {
    this.keys.push(key);
    this.vals.push(val);
    let i = this.keys.length - 1;
    while (i > 0) {
      const p = (i - 1) >> 1;
      if (this.keys[p] <= this.keys[i]) break;
      const tk = this.keys[p];
      const tv = this.vals[p];
      this.keys[p] = this.keys[i];
      this.vals[p] = this.vals[i];
      this.keys[i] = tk;
      this.vals[i] = tv;
      i = p;
    }
  }

  pop(): number {
    const top = this.vals[0];
    const lastK = this.keys.pop()!;
    const lastV = this.vals.pop()!;
    if (this.keys.length > 0) {
      this.keys[0] = lastK;
      this.vals[0] = lastV;
      let i = 0;
      const n = this.keys.length;
      while (true) {
        const l = i * 2 + 1;
        const r = l + 1;
        let smallest = i;
        if (l < n && this.keys[l] < this.keys[smallest]) smallest = l;
        if (r < n && this.keys[r] < this.keys[smallest]) smallest = r;
        if (smallest === i) break;
        const tk = this.keys[i];
        const tv = this.vals[i];
        this.keys[i] = this.keys[smallest];
        this.vals[i] = this.vals[smallest];
        this.keys[smallest] = tk;
        this.vals[smallest] = tv;
        i = smallest;
      }
    }
    return top;
  }
}

const NEIGHBORS: ReadonlyArray<[number, number, number]> = [
  [1, 0, 1],
  [-1, 0, 1],
  [0, 1, 1],
  [0, -1, 1],
  [1, 1, 1.414],
  [1, -1, 1.414],
  [-1, 1, 1.414],
  [-1, -1, 1.414],
];

function overlapsAnyBuilding(
  x: number,
  z: number,
  buildings: readonly Building[],
  margin: number
): boolean {
  for (let i = 0; i < buildings.length; i++) {
    if (isPointInsideBuilding(x, z, buildings[i], margin, true)) {
      return true;
    }
  }
  return false;
}

/**
 * Generates dense XZ points tracing a smooth clockwise rounded-square City Ring Boulevard
 * (first point is NOT duplicated at end — caller closes cleanly when building route).
 */
export function generateCityRingPointsXZ(
  cx: number,
  cz: number,
  halfExtent: number,
  spacing = 1.25
): Array<{ x: number; z: number }> {
  const r = Math.min(RING_CORNER_R, halfExtent * 0.4);
  const inner = halfExtent - r;
  const pts: Array<{ x: number; z: number }> = [];

  const pushStraight = (x0: number, z0: number, x1: number, z1: number) => {
    const len = Math.hypot(x1 - x0, z1 - z0);
    const steps = Math.max(1, Math.ceil(len / spacing));
    for (let i = 0; i < steps; i++) {
      const t = i / steps;
      pts.push({ x: x0 + (x1 - x0) * t, z: z0 + (z1 - z0) * t });
    }
  };

  const pushArc = (ax: number, az: number, aStart: number, aEnd: number) => {
    const arcLen = Math.abs(aEnd - aStart) * r;
    const steps = Math.max(5, Math.ceil(arcLen / (spacing * 0.8)));
    for (let i = 0; i < steps; i++) {
      const t = i / steps;
      const a = aStart + (aEnd - aStart) * t;
      pts.push({ x: ax + Math.cos(a) * r, z: az + Math.sin(a) * r });
    }
  };

  // North edge: (-inner, -H) -> (+inner, -H)
  pushStraight(cx - inner, cz - halfExtent, cx + inner, cz - halfExtent);
  // NE corner arc around (+inner, -inner): -PI/2 -> 0
  pushArc(cx + inner, cz - inner, -Math.PI / 2, 0);
  // East edge: (+H, -inner) -> (+H, +inner)
  pushStraight(cx + halfExtent, cz - inner, cx + halfExtent, cz + inner);
  // SE corner arc around (+inner, +inner): 0 -> PI/2
  pushArc(cx + inner, cz + inner, 0, Math.PI / 2);
  // South edge: (+inner, +H) -> (-inner, +H)
  pushStraight(cx + inner, cz + halfExtent, cx - inner, cz + halfExtent);
  // SW corner arc around (-inner, +inner): PI/2 -> PI
  pushArc(cx - inner, cz + inner, Math.PI / 2, Math.PI);
  // West edge: (-H, +inner) -> (-H, -inner)
  pushStraight(cx - halfExtent, cz + inner, cx - halfExtent, cz - inner);
  // NW corner arc around (-inner, -inner): PI -> 1.5*PI
  pushArc(cx - inner, cz - inner, Math.PI, Math.PI * 1.5);

  return pts;
}

/**
 * Projects a direction from city center cleanly onto the exact centerline of its City Ring Boulevard
 * so inter-city highways and bridges meet the city ring seamlessly like real boulevard junctions!
 */
export function findRingConnectionPoint(
  cx: number,
  cz: number,
  halfExtent: number,
  towardX: number,
  towardZ: number
): { x: number; z: number } {
  const ringPts = generateCityRingPointsXZ(cx, cz, halfExtent, 1.0);
  let best = ringPts[0];
  let bestDist = Infinity;
  for (let i = 0; i < ringPts.length; i++) {
    const p = ringPts[i];
    const d = Math.hypot(p.x - towardX, p.z - towardZ);
    if (d < bestDist) {
      bestDist = d;
      best = p;
    }
  }
  return { x: best.x, z: best.z };
}

/**
 * Converts a dense XZ polyline into a deck-locked SmartRoadRoute with cross-slope ground clearance,
 * smooth bridge transitions, and zero-seam closure when `isClosed === true`.
 */
function finalizeRoadRoute(
  terrain: TerrainField,
  rawDenseXZ: Array<{ x: number; z: number }>,
  isClosed: boolean,
  kind: 'ring' | 'loop' | 'branch',
  landClearance = 0.24
): SmartRoadRoute {
  if (rawDenseXZ.length < 2) {
    return { samples: [], totalLength: 0, hasBridge: false, isClosed, kind };
  }

  // Deduplicate consecutive near-identical points
  const denseXZ: Array<{ x: number; z: number }> = [rawDenseXZ[0]];
  for (let i = 1; i < rawDenseXZ.length; i++) {
    const prev = denseXZ[denseXZ.length - 1];
    const cur = rawDenseXZ[i];
    if (Math.hypot(cur.x - prev.x, cur.z - prev.z) > 0.15) {
      denseXZ.push(cur);
    }
  }
  if (isClosed && denseXZ.length > 2) {
    const first = denseXZ[0];
    const last = denseXZ[denseXZ.length - 1];
    if (Math.hypot(last.x - first.x, last.z - first.z) < 0.25) {
      denseXZ.pop();
    }
  }

  const n = denseXZ.length;
  if (n < 2) {
    return { samples: [], totalLength: 0, hasBridge: false, isClosed, kind };
  }

  // Compute smooth tangents & right vectors (wrap-around when closed so seam has identical tangent!)
  const tangents: Array<{ tx: number; tz: number; rx: number; rz: number }> = [];
  for (let i = 0; i < n; i++) {
    const prevIdx = isClosed ? (i - 1 + n) % n : Math.max(0, i - 1);
    const nextIdx = isClosed ? (i + 1) % n : Math.min(n - 1, i + 1);
    let tx = denseXZ[nextIdx].x - denseXZ[prevIdx].x;
    let tz = denseXZ[nextIdx].z - denseXZ[prevIdx].z;
    const tLen = Math.hypot(tx, tz) || 1;
    tx /= tLen;
    tz /= tLen;
    tangents.push({ tx, tz, rx: -tz, rz: tx });
  }

  // Sample ground height across centerline AND both road edges (±1.38u) so asphalt & cars NEVER sink into slopes!
  const edgeProbe = 1.38;
  const centerHeights = denseXZ.map((p) => terrain.groundHeightAt(p.x, p.z));
  const maxCrossHeights = denseXZ.map((p, i) => {
    const { rx, rz } = tangents[i];
    const hc = centerHeights[i];
    const hl = terrain.groundHeightAt(p.x - rx * edgeProbe, p.z - rz * edgeProbe);
    const hr = terrain.groundHeightAt(p.x + rx * edgeProbe, p.z + rz * edgeProbe);
    return Math.max(hc, hl, hr);
  });

  const isWaterArr = centerHeights.map((h) => h < SAFE_LAND_HEIGHT);

  // Dilate bridge flag slightly onto each shoreline for smooth ramps
  const isBridgeArr = isWaterArr.slice();
  for (let i = 0; i < n; i++) {
    if (isWaterArr[i]) {
      for (let d = -2; d <= 2; d++) {
        const j = isClosed ? (i + d + n) % n : i + d;
        if (j >= 0 && j < n) isBridgeArr[j] = true;
      }
    }
  }

  const deckY = maxCrossHeights.map((mh, i) =>
    isBridgeArr[i] ? Math.max(BRIDGE_DECK_Y, mh + 0.3) : mh + landClearance
  );

  // Smooth vertical profile while strictly preserving clearance above maxCrossHeights & waves
  for (let pass = 0; pass < 4; pass++) {
    const nextY = deckY.slice();
    const startIdx = isClosed ? 0 : 1;
    const endIdx = isClosed ? n : n - 1;
    for (let i = startIdx; i < endIdx; i++) {
      const prevIdx = (i - 1 + n) % n;
      const nextIdx = (i + 1) % n;
      const avg = (deckY[prevIdx] + deckY[i] * 2 + deckY[nextIdx]) * 0.25;
      const minAllowed = isWaterArr[i]
        ? BRIDGE_DECK_Y
        : Math.max(maxCrossHeights[i] + landClearance - 0.02, isBridgeArr[i] ? WATER_LEVEL + 1.4 : -10);
      nextY[i] = Math.max(minAllowed, avg);
    }
    for (let i = 0; i < n; i++) deckY[i] = nextY[i];
  }

  const samples: RoadSamplePoint[] = [];
  let cumDist = 0;
  let hasBridge = false;

  for (let i = 0; i < n; i++) {
    const p = denseXZ[i];
    if (i > 0) {
      const prev = denseXZ[i - 1];
      cumDist += Math.hypot(p.x - prev.x, p.z - prev.z);
    }
    const { tx, tz, rx, rz } = tangents[i];
    if (isBridgeArr[i]) hasBridge = true;
    samples.push({
      x: p.x,
      y: deckY[i],
      z: p.z,
      groundY: centerHeights[i],
      isBridge: isBridgeArr[i],
      rightX: rx,
      rightZ: rz,
      tangentX: tx,
      tangentZ: tz,
      cumDist,
    });
  }

  // Close the loop explicitly by appending a copy of sample 0 with exact closing distance
  if (isClosed && samples.length >= 3) {
    const first = samples[0];
    const last = samples[samples.length - 1];
    cumDist += Math.hypot(first.x - last.x, first.z - last.z);
    samples.push({
      ...first,
      cumDist,
    });
  }

  return { samples, totalLength: cumDist, hasBridge, isClosed, kind };
}

/**
 * Builds a smooth 100% closed rounded-square City Ring Boulevard around a city's civic core.
 * Local city traffic loops around this boulevard continuously forever with ZERO vanishing or jumping!
 */
export function buildCityRingRoute(
  terrain: TerrainField,
  cx: number,
  cz: number,
  halfExtent: number
): SmartRoadRoute {
  const ringXZ = generateCityRingPointsXZ(cx, cz, halfExtent, 1.25);
  return finalizeRoadRoute(terrain, ringXZ, true, 'ring', 0.21);
}

/**
 * Internal A* pathfinder returning smoothed dense XZ waypoints between two dry-land ring junction points,
 * routing strictly around all building footprints and avoiding coastal coves unless bridging to an island.
 */
function findAStarSegmentXZ(
  terrain: TerrainField,
  startPt: { x: number; z: number },
  endPt: { x: number; z: number },
  buildings: readonly Building[]
): Array<{ x: number; z: number }> {
  const totalCells = GRID_SIZE * GRID_SIZE;
  const gx0 = worldToGrid(startPt.x);
  const gz0 = worldToGrid(startPt.z);
  const gx1 = worldToGrid(endPt.x);
  const gz1 = worldToGrid(endPt.z);
  const startIdx = gz0 * GRID_SIZE + gx0;
  const goalIdx = gz1 * GRID_SIZE + gx1;

  const heightCache = new Float32Array(totalCells);
  heightCache.fill(Number.NaN);
  const blockedCache = new Int8Array(totalCells);

  const getCellH = (gx: number, gz: number): number => {
    const idx = gz * GRID_SIZE + gx;
    let h = heightCache[idx];
    if (Number.isNaN(h)) {
      h = terrain.groundHeightAt(gridToWorld(gx), gridToWorld(gz));
      heightCache[idx] = h;
    }
    return h;
  };

  const isCellBlockedByBuilding = (gx: number, gz: number): boolean => {
    const idx = gz * GRID_SIZE + gx;
    const cached = blockedCache[idx];
    if (cached !== 0) return cached === 2;
    const hit = overlapsAnyBuilding(gridToWorld(gx), gridToWorld(gz), buildings, 2.0);
    blockedCache[idx] = hit ? 2 : 1;
    return hit;
  };

  const gScore = new Float32Array(totalCells);
  gScore.fill(Infinity);
  const cameFrom = new Int32Array(totalCells);
  cameFrom.fill(-1);
  const closed = new Uint8Array(totalCells);

  const heap = new MinHeap();
  gScore[startIdx] = 0;
  heap.push(Math.hypot(gx1 - gx0, gz1 - gz0), startIdx);

  let found = false;
  let iterations = 0;
  const maxIter = 9500;

  while (heap.size > 0 && iterations++ < maxIter) {
    const cur = heap.pop();
    if (cur === goalIdx) {
      found = true;
      break;
    }
    if (closed[cur]) continue;
    closed[cur] = 1;

    const cx = cur % GRID_SIZE;
    const cz = (cur - cx) / GRID_SIZE;
    const curH = getCellH(cx, cz);

    for (let k = 0; k < NEIGHBORS.length; k++) {
      const [dx, dz, stepLen] = NEIGHBORS[k];
      const nx = cx + dx;
      const nz = cz + dz;
      if (nx < 0 || nx >= GRID_SIZE || nz < 0 || nz >= GRID_SIZE) continue;
      const nIdx = nz * GRID_SIZE + nx;
      if (closed[nIdx]) continue;

      const nh = getCellH(nx, nz);
      let cellCost = 1.0;

      if (nh < SAFE_LAND_HEIGHT) {
        cellCost = 28.0 + Math.max(0, -nh) * 1.5;
      } else if (nh > 8.0) {
        cellCost = 18.0;
      } else if (nh > 5.8) {
        cellCost = 4.2;
      } else {
        const slope = Math.abs(nh - curH);
        cellCost = 1.0 + slope * 1.45;
      }

      if (nIdx !== goalIdx && isCellBlockedByBuilding(nx, nz)) {
        cellCost += 140.0;
      }

      const tentative = gScore[cur] + stepLen * cellCost;
      if (tentative < gScore[nIdx]) {
        cameFrom[nIdx] = cur;
        gScore[nIdx] = tentative;
        const hEst = Math.hypot(gx1 - nx, gz1 - nz);
        heap.push(tentative + hEst, nIdx);
      }
    }
  }

  const rawPts: Array<{ x: number; z: number }> = [];
  if (found) {
    let cur = goalIdx;
    while (cur !== -1) {
      const cx = cur % GRID_SIZE;
      const cz = (cur - cx) / GRID_SIZE;
      rawPts.push({ x: gridToWorld(cx), z: gridToWorld(cz) });
      cur = cameFrom[cur];
    }
    rawPts.reverse();
    rawPts[0] = { x: startPt.x, z: startPt.z };
    rawPts[rawPts.length - 1] = { x: endPt.x, z: endPt.z };
  } else {
    const n = 22;
    for (let i = 0; i <= n; i++) {
      const t = i / n;
      rawPts.push({
        x: startPt.x + (endPt.x - startPt.x) * t,
        z: startPt.z + (endPt.z - startPt.z) * t,
      });
    }
  }

  // Smooth interior points while staying out of water and buildings
  let smoothed = rawPts;
  for (let pass = 0; pass < 3; pass++) {
    const next = smoothed.map((p) => ({ ...p }));
    for (let i = 1; i < smoothed.length - 1; i++) {
      const prev = smoothed[i - 1];
      const cur = smoothed[i];
      const after = smoothed[i + 1];
      const mx = cur.x * 0.5 + (prev.x + after.x) * 0.25;
      const mz = cur.z * 0.5 + (prev.z + after.z) * 0.25;
      const curH = terrain.groundHeightAt(cur.x, cur.z);
      const midH = terrain.groundHeightAt(mx, mz);
      if (curH >= SAFE_LAND_HEIGHT && midH < SAFE_LAND_HEIGHT) continue;
      if (overlapsAnyBuilding(mx, mz, buildings, 1.9)) continue;
      next[i].x = mx;
      next[i].z = mz;
    }
    smoothed = next;
  }

  // Uniformly resample every ~1.35 units
  const denseXZ: Array<{ x: number; z: number }> = [smoothed[0]];
  const sampleSpacing = 1.35;
  for (let i = 1; i < smoothed.length; i++) {
    const p0 = smoothed[i - 1];
    const p1 = smoothed[i];
    const segLen = Math.hypot(p1.x - p0.x, p1.z - p0.z);
    const sub = Math.max(1, Math.ceil(segLen / sampleSpacing));
    for (let s = 1; s <= sub; s++) {
      const t = s / sub;
      denseXZ.push({
        x: p0.x + (p1.x - p0.x) * t,
        z: p0.z + (p1.z - p0.z) * t,
      });
    }
  }
  return denseXZ;
}

/**
 * Extracts the shortest arc along a city's Ring Boulevard connecting an arrival junction to a departure junction.
 */
function traceRingArcXZ(
  ringPts: Array<{ x: number; z: number }>,
  fromPt: { x: number; z: number },
  toPt: { x: number; z: number }
): Array<{ x: number; z: number }> {
  const n = ringPts.length;
  const findClosest = (pt: { x: number; z: number }) => {
    let bestIdx = 0;
    let bestD = Infinity;
    for (let i = 0; i < n; i++) {
      const d = Math.hypot(ringPts[i].x - pt.x, ringPts[i].z - pt.z);
      if (d < bestD) {
        bestD = d;
        bestIdx = i;
      }
    }
    return bestIdx;
  };

  const iStart = findClosest(fromPt);
  const iEnd = findClosest(toPt);
  const cwSteps = (iEnd - iStart + n) % n;
  const ccwSteps = (iStart - iEnd + n) % n;
  const stepDir = cwSteps <= ccwSteps ? 1 : -1;
  const steps = Math.min(cwSteps, ccwSteps);

  const arc: Array<{ x: number; z: number }> = [];
  for (let s = 0; s <= steps; s++) {
    arc.push(ringPts[(iStart + s * stepDir + n) % n]);
  }
  return arc;
}

/**
 * Builds ONE seamless, 100% closed Grand Island Ring Highway connecting the 4 core mainland cities
 * (`town[0] -> town[1] -> town[2] -> town[3] -> town[0]`), gliding smoothly onto each city's
 * Ring Boulevard at every interchange so inter-city traffic loops continuously forever with ZERO teleports!
 */
export function buildGrandIslandLoopRoute(
  terrain: TerrainField,
  coreTowns: ReadonlyArray<{ x: number; z: number; factionId: string; isCapital: boolean }>,
  buildings: readonly Building[]
): SmartRoadRoute | null {
  if (coreTowns.length < 3) return null;

  // Order clockwise around island center (0, 0) so the Grand Loop never crosses itself
  const ordered = [...coreTowns].sort((a, b) => Math.atan2(a.z, a.x) - Math.atan2(b.z, b.x));
  const count = ordered.length;

  const rings = ordered.map((t) => {
    const r = getCityRingHalfExtent(t.factionId, t.isCapital);
    return {
      town: t,
      halfExtent: r,
      pts: generateCityRingPointsXZ(t.x, t.z, r, 1.25),
    };
  });

  // Precompute departure & arrival ring junction points for each inter-city highway leg
  const legDepart: Array<{ x: number; z: number }> = [];
  const legArrive: Array<{ x: number; z: number }> = [];
  for (let i = 0; i < count; i++) {
    const a = rings[i];
    const b = rings[(i + 1) % count];
    legDepart.push(findRingConnectionPoint(a.town.x, a.town.z, a.halfExtent, b.town.x, b.town.z));
    legArrive.push(findRingConnectionPoint(b.town.x, b.town.z, b.halfExtent, a.town.x, a.town.z));
  }

  const stitchedXZ: Array<{ x: number; z: number }> = [];
  for (let i = 0; i < count; i++) {
    // 1. Highway leg from town i's departure junction -> town (i+1)'s arrival junction
    const legPts = findAStarSegmentXZ(terrain, legDepart[i], legArrive[i], buildings);
    for (let k = 0; k < legPts.length; k++) {
      stitchedXZ.push(legPts[k]);
    }
    // 2. Smooth boulevard curve along town (i+1)'s ring from arrival junction -> its departure junction
    const nextIdx = (i + 1) % count;
    const arcPts = traceRingArcXZ(rings[nextIdx].pts, legArrive[i], legDepart[nextIdx]);
    for (let k = 1; k < arcPts.length; k++) {
      stitchedXZ.push(arcPts[k]);
    }
  }

  return finalizeRoadRoute(terrain, stitchedXZ, true, 'loop', 0.25);
}

/**
 * Builds a terrain- & building-aware branch highway / cross-sea bridge connecting two cities'
 * Ring Boulevards cleanly (used for newly founded frontier & reclaimed offshore island cities).
 */
export function computeSmartRoadRoute(
  terrain: TerrainField,
  ax: number,
  az: number,
  aHalfExtent: number,
  bx: number,
  bz: number,
  bHalfExtent: number,
  buildings: readonly Building[] = []
): SmartRoadRoute {
  const startPt = findRingConnectionPoint(ax, az, aHalfExtent, bx, bz);
  const endPt = findRingConnectionPoint(bx, bz, bHalfExtent, ax, az);
  const denseXZ = findAStarSegmentXZ(terrain, startPt, endPt, buildings);
  return finalizeRoadRoute(terrain, denseXZ, false, 'branch', 0.25);
}

/**
 * Samples a deck-locked position & 3D tangent along a SmartRoadRoute at normalized t in [0, 1].
 * - Closed routes wrap seamlessly across 0 <-> 1 with ZERO jump.
 * - Open branch routes clamp cleanly to [0, 1] (vehicles perform smooth U-turns instead of teleporting!).
 */
export function sampleSmartRoadAt(
  route: SmartRoadRoute,
  tNormalized: number,
  laneOffset: number,
  outPos: THREE.Vector3,
  outTan: THREE.Vector3
): void {
  const { samples, totalLength, isClosed } = route;
  if (samples.length < 2 || totalLength <= 0.001) {
    const s0 = samples[0];
    outPos.set(s0?.x ?? 0, (s0?.y ?? 1) + 0.05, s0?.z ?? 0);
    outTan.set(0, 0, 1);
    return;
  }

  const clampedT = isClosed
    ? ((tNormalized % 1) + 1) % 1
    : Math.max(0, Math.min(1, tNormalized));
  const targetDist = clampedT * totalLength;

  // Binary search segment containing targetDist
  let lo = 0;
  let hi = samples.length - 1;
  while (lo + 1 < hi) {
    const mid = (lo + hi) >> 1;
    if (samples[mid].cumDist <= targetDist) lo = mid;
    else hi = mid;
  }

  const a = samples[lo];
  const b = samples[hi];
  const span = Math.max(0.0001, b.cumDist - a.cumDist);
  const f = Math.max(0, Math.min(1, (targetDist - a.cumDist) / span));

  const cx = a.x + (b.x - a.x) * f;
  const cy = a.y + (b.y - a.y) * f;
  const cz = a.z + (b.z - a.z) * f;

  let rx = a.rightX + (b.rightX - a.rightX) * f;
  let rz = a.rightZ + (b.rightZ - a.rightZ) * f;
  const rLen = Math.hypot(rx, rz) || 1;
  rx /= rLen;
  rz /= rLen;

  let tx = a.tangentX + (b.tangentX - a.tangentX) * f;
  let tz = a.tangentZ + (b.tangentZ - a.tangentZ) * f;
  const tLen = Math.hypot(tx, tz) || 1;
  tx /= tLen;
  tz /= tLen;
  const ty = (b.y - a.y) / span;

  const safeLane = Math.max(-0.56, Math.min(0.56, laneOffset));
  outPos.set(cx + rx * safeLane, cy + 0.06, cz + rz * safeLane);
  outTan.set(tx, ty, tz);
}

/**
 * Builds the 3D asphalt road ribbon geometry directly from SmartRoadRoute samples (100% aligned with vehicles!).
 */
export function buildSmartRoadRibbonGeometry(
  route: SmartRoadRoute,
  halfWidth: number
): THREE.BufferGeometry {
  const { samples, totalLength } = route;
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  for (let i = 0; i < samples.length; i++) {
    const s = samples[i];
    const v = totalLength > 0 ? s.cumDist / 5.5 : 0; // Consistent real-world dashed lane-stripe spacing!
    positions.push(s.x - s.rightX * halfWidth, s.y, s.z - s.rightZ * halfWidth);
    positions.push(s.x + s.rightX * halfWidth, s.y, s.z + s.rightZ * halfWidth);
    uvs.push(0, v);
    uvs.push(1, v);

    if (i < samples.length - 1) {
      const a = i * 2;
      const b = a + 1;
      const c = a + 2;
      const d = a + 3;
      indices.push(a, c, b, b, c, d);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Builds continuous raised bridge guardrail ribbons on both edges of bridge segments!
 */
export function buildBridgeGuardrailGeometry(
  route: SmartRoadRoute,
  edgeOffset: number,
  railHeight = 0.58
): THREE.BufferGeometry | null {
  const { samples } = route;
  const positions: number[] = [];
  const indices: number[] = [];
  let vCursor = 0;

  for (const side of [-1, 1]) {
    for (let i = 0; i < samples.length - 1; i++) {
      const a = samples[i];
      const b = samples[i + 1];
      if (!a.isBridge && !b.isBridge) continue;

      const ax = a.x + a.rightX * edgeOffset * side;
      const az = a.z + a.rightZ * edgeOffset * side;
      const bx = b.x + b.rightX * edgeOffset * side;
      const bz = b.z + b.rightZ * edgeOffset * side;

      positions.push(
        ax, a.y - 0.08, az,
        ax, a.y + railHeight, az,
        bx, b.y - 0.08, bz,
        bx, b.y + railHeight, bz
      );
      indices.push(
        vCursor, vCursor + 2, vCursor + 1,
        vCursor + 1, vCursor + 2, vCursor + 3
      );
      vCursor += 4;
    }
  }

  if (positions.length === 0) return null;
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}
