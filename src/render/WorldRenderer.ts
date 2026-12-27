import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { getCityRingHalfExtent, isPointInsideBuilding } from '../sim/buildingFootprints';
import { FACTIONS, MAX_POPULATION, WATER_LEVEL, WORLD_RADIUS } from '../sim/constants';
import { WorldSimulation } from '../sim/engine';
import type { TerrainField } from '../sim/terrain';
import type { Building, GodTool, LightingPreset, SelectionTarget, Settlement, VFXEvent } from '../sim/types';
import {
  createBuildingMesh,
  createMhaCharacterFigure,
  createSettlementBanner,
  updateBuildingDamageVisuals,
  type ModelResources,
} from './models';
import { getCivilianFaceTexture } from './humanoidFaces';
import {
  buildBridgeGuardrailGeometry,
  buildCityRingRoute,
  buildGrandIslandLoopRoute,
  buildSmartRoadRibbonGeometry,
  computeSmartRoadRoute,
  sampleSmartRoadAt,
  type SmartRoadRoute,
} from './roadPathfinder';
import {
  createArchitecturalFacade,
  createArchitecturalSignTexture,
  createAsphaltRoadTexture,
  createCityPlazaTexture,
  createContactShadowTexture,
  createGlowRingTexture,
  createGroundTextures,
  createSkyGradientTexture,
} from './textures';

interface ActiveVfx {
  group: THREE.Object3D;
  kind: VFXEvent['kind'];
  age: number;
  duration: number;
  scale: number;
  baseY: number;
  startX?: number;
  startY?: number;
  startZ?: number;
  targetX?: number;
  targetY?: number;
  targetZ?: number;
  meteorMesh?: THREE.Mesh;
}

interface TrafficCar {
  routeKey: string;
  routeIdx: number;
  t: number;
  speed: number;
  dir: 1 | -1;
  laneOffset: number;
  currentLane: number;
  yawCurrent: number;
  yawInitialized: boolean;
  color: string;
}

function createRoundedSquareGeo(halfSize: number, cornerR: number): THREE.ShapeGeometry {
  const s = new THREE.Shape();
  const h = halfSize;
  const r = Math.min(cornerR, h * 0.45);
  s.moveTo(-h + r, -h);
  s.lineTo(h - r, -h);
  s.quadraticCurveTo(h, -h, h, -h + r);
  s.lineTo(h, h - r);
  s.quadraticCurveTo(h, h, h - r, h);
  s.lineTo(-h + r, h);
  s.quadraticCurveTo(-h, h, -h, h - r);
  s.lineTo(-h, -h + r);
  s.quadraticCurveTo(-h, -h, -h + r, -h);
  const geo = new THREE.ShapeGeometry(s, 6);
  geo.rotateX(-Math.PI / 2);
  const pos = geo.attributes.position as THREE.BufferAttribute;
  const uv = geo.attributes.uv as THREE.BufferAttribute;
  for (let i = 0; i < pos.count; i++) {
    uv.setXY(i, pos.getX(i) / 48 + 0.5, pos.getZ(i) / 48 + 0.5);
  }
  uv.needsUpdate = true;
  return geo;
}

const comicSfxTexCache = new Map<string, THREE.CanvasTexture>();
function getComicSfxTexture(text: string, color: string): THREE.CanvasTexture {
  const key = `${text}_${color}`;
  let tex = comicSfxTexCache.get(key);
  if (!tex) {
    if (comicSfxTexCache.size > 48) {
      const first = comicSfxTexCache.keys().next().value;
      if (first) {
        comicSfxTexCache.get(first)?.dispose();
        comicSfxTexCache.delete(first);
      }
    }
    const c = document.createElement('canvas');
    c.width = 512;
    c.height = 192;
    const ctx = c.getContext('2d')!;

    // Jagged manga impact starburst behind SFX text
    ctx.save();
    ctx.translate(256, 96);
    ctx.beginPath();
    const spikes = 14;
    for (let i = 0; i < spikes * 2; i++) {
      const ang = (i / (spikes * 2)) * Math.PI * 2;
      const rx = i % 2 === 0 ? 228 : 158;
      const ry = i % 2 === 0 ? 82 : 52;
      const px = Math.cos(ang) * rx;
      const py = Math.sin(ang) * ry;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.fillStyle = color;
    ctx.fill();
    ctx.lineWidth = 10;
    ctx.strokeStyle = '#09090b';
    ctx.stroke();

    // Skewed bold anime comic text
    ctx.rotate(-0.07);
    ctx.font = '900 italic 66px "Bangers", "Chakra Petch", "Noto Sans TC", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.lineWidth = 16;
    ctx.strokeStyle = '#09090b';
    ctx.lineJoin = 'round';
    ctx.strokeText(text, 0, 4);
    ctx.fillStyle = '#fef08a';
    ctx.fillText(text, 0, 4);
    ctx.restore();

    tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.needsUpdate = true;
    comicSfxTexCache.set(key, tex);
  }
  return tex;
}

export interface RendererCallbacks {
  onSelect: (target: SelectionTarget) => void;
  onToolApplied: (tool: GodTool, x: number, z: number) => void;
}

// Diverse everyday "塵世" civilian palettes (skin, hair, casual tops/dresses, trousers)
const CIV_SKIN_PALETTE = ['#f6d3ba', '#ecc09e', '#dca67e', '#b8825a', '#8c5b3e', '#f3ccb3'];
const CIV_HAIR_PALETTE = ['#18181b', '#3b2820', '#6e442c', '#a67442', '#d4a95a', '#8c3b28', '#27272a'];
const CIV_SHIRT_PALETTE = [
  '#3b6ed5', // cobalt tee
  '#2d8a8a', // teal dress/shirt
  '#d97757', // warm coral cardigan
  '#c9963b', // ochre sweater
  '#5e8c61', // sage jacket
  '#e2d5c3', // cream knit
  '#334155', // navy blazer
  '#c76b85', // dusty rose blouse
  '#7c69a3', // muted lavender
  '#4e6e58', // olive overshirt
  '#b45348', // brick sweater
  '#5a88b5', // sky button-up
];
const CIV_PANTS_PALETTE = ['#2f4868', '#272e3b', '#7c6d58', '#475569', '#1e293b', '#57534e'];

function hashId(str: string): number {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

// Pre-allocated math helpers outside render loop (zero GC)
const _mat4 = new THREE.Matrix4();
const _quat = new THREE.Quaternion();
const _quat2 = new THREE.Quaternion();
const _euler = new THREE.Euler();
const _pos = new THREE.Vector3();
const _offset = new THREE.Vector3();
const _tan = new THREE.Vector3();
const _scale = new THREE.Vector3();
const _color = new THREE.Color();
const _raycaster = new THREE.Raycaster();
const _ndc = new THREE.Vector2();

// High-Contrast Photorealistic Japanese Coastal Metropolis Lighting Presets
const LIGHTING_PRESETS: Record<
  LightingPreset,
  {
    bg: number;
    fogColor: number;
    fogDensity: number;
    sunColor: number;
    sunIntensity: number;
    sunPos: [number, number, number];
    hemiSky: number;
    hemiGround: number;
    hemiIntensity: number;
    rimIntensity: number;
    exposure: number;
    windowEmissive: number;
    skyTop: string;
    skyMid: string;
    skyHorizon: string;
    waterColor: number;
  }
> = {
  noon: {
    bg: 0x6ba6db,
    fogColor: 0xb9d8f2,
    fogDensity: 0.0017,
    sunColor: 0xfff6e0,
    sunIntensity: 3.15,
    sunPos: [68, 76, 44],
    hemiSky: 0x8cc2f0,
    hemiGround: 0x26313d,
    hemiIntensity: 0.56,
    rimIntensity: 0.62,
    exposure: 1.12,
    windowEmissive: 0.12,
    skyTop: '#164d8f',
    skyMid: '#4c90cc',
    skyHorizon: '#c9e2f5',
    waterColor: 0x0c3f6e,
  },
  sunset: {
    bg: 0x33223b,
    fogColor: 0xc26e4b,
    fogDensity: 0.0023,
    sunColor: 0xff8c3b,
    sunIntensity: 3.25,
    sunPos: [-78, 22, 32],
    hemiSky: 0xd97352,
    hemiGround: 0x1e1a2b,
    hemiIntensity: 0.48,
    rimIntensity: 0.85,
    exposure: 1.08,
    windowEmissive: 0.85,
    skyTop: '#121b40',
    skyMid: '#8a3548',
    skyHorizon: '#f29552',
    waterColor: 0x112b4a,
  },
  night: {
    bg: 0x040812,
    fogColor: 0x0a1326,
    fogDensity: 0.0028,
    sunColor: 0x8eb8f0,
    sunIntensity: 1.35,
    sunPos: [-42, 66, -48],
    hemiSky: 0x223d6e,
    hemiGround: 0x090d16,
    hemiIntensity: 0.42,
    rimIntensity: 0.9,
    exposure: 1.08,
    windowEmissive: 1.65,
    skyTop: '#03060d',
    skyMid: '#09152b',
    skyHorizon: '#162b4d',
    waterColor: 0x07182e,
  },
};

export class WorldRenderer {
  private container: HTMLElement;
  private sim: WorldSimulation;
  private callbacks: RendererCallbacks;
  private isSoftwareGl: boolean;

  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private controls: OrbitControls;

  private sunLight: THREE.DirectionalLight;
  private hemiLight: THREE.HemisphereLight;
  private rimLight: THREE.DirectionalLight;
  private skyMesh: THREE.Mesh;
  private skyMat: THREE.MeshBasicMaterial;
  private skyTextures: Record<LightingPreset, THREE.CanvasTexture>;
  private waterMat: THREE.MeshStandardMaterial;
  private waterUniforms = { uTime: { value: 0 } };
  private terrainMesh: THREE.Mesh;
  private oceanMesh: THREE.Mesh;
  private lastTerrainRef: TerrainField | null = null;
  private lastTerrainVersion = -1;

  private modelRes: ModelResources;
  private glowRingTex: THREE.CanvasTexture;
  private asphaltTex: THREE.CanvasTexture;
  private plazaTex: THREE.CanvasTexture;
  private lampBulbMat: THREE.MeshStandardMaterial;

  private buildingMeshes = new Map<string, THREE.Group>();
  private bannerMeshes = new Map<string, THREE.Group>();
  private territoryRings = new Map<string, { line: THREE.LineLoop; radius: number }>();
  private heroFigures = new Map<string, THREE.Group>();
  private clouds: THREE.Group[] = [];
  private cityInfraGroup = new THREE.Group();
  private roadGroup = new THREE.Group();
  private territoryGroup = new THREE.Group();
  private lastRoadSettlementCount = 0;

  // Closed-loop city boulevards, Grand Island Ring Highway & zero-vanish deck-locked traffic
  private roadRoutes: Array<{ key: string; route: SmartRoadRoute }> = [];
  private trafficCars: TrafficCar[] = [];
  private carInst: THREE.InstancedMesh | null = null;
  private carCabinInst: THREE.InstancedMesh | null = null;

  // Faceted Low-Poly 3D Articulated Instanced Civilians ("塵世" style, zero GC!)
  private readonly maxCivInstances = MAX_POPULATION + 40;
  private civHeadInst: THREE.InstancedMesh;
  private civHairInst: THREE.InstancedMesh;
  private civTorsoInst: THREE.InstancedMesh;
  private civLeftLegInst: THREE.InstancedMesh;
  private civRightLegInst: THREE.InstancedMesh;
  private civLeftArmInst: THREE.InstancedMesh;
  private civRightArmInst: THREE.InstancedMesh;
  private citizenShadowInst: THREE.InstancedMesh;
  private auraInst: THREE.InstancedMesh;

  // Selection ring & hover placement cursor
  private selectRing: THREE.Mesh;
  private cursorRing: THREE.Mesh;
  private cursorVisible = false;

  // VFX
  private activeVfx: ActiveVfx[] = [];
  private vfxGroup = new THREE.Group();
  private buildingGroup = new THREE.Group();
  private bannerGroup = new THREE.Group();
  private heroGroup = new THREE.Group();

  // State refs
  private activeTool: GodTool = 'inspect';
  private simSpeed = 1;
  private selectedTarget: SelectionTarget = null;
  private followPersonId: string | null = null;
  private shakeIntensity = 0;

  // Direct Hero Control input state (optional — God's-Eye spectator by default!)
  private keysHeld = new Set<string>();
  private virtualMove = { x: 0, z: 0 };

  // Loop
  private frameId = 0;
  private disposed = false;
  private clock = new THREE.Clock();
  private simElapsed = 0;
  private pointerDownPos = { x: 0, y: 0 };
  private lastHoverRaycast = 0;

  onSnapshot?: () => void;
  private snapshotTimer = 0;

  constructor(
    container: HTMLElement,
    sim: WorldSimulation,
    callbacks: RendererCallbacks
  ) {
    this.container = container;
    this.sim = sim;
    this.callbacks = callbacks;

    this.isSoftwareGl = (() => {
      const gl = document.createElement('canvas').getContext('webgl2');
      if (!gl) return true;
      const ext = gl.getExtension('WEBGL_debug_renderer_info');
      const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
      const gpu = String(gl.getParameter(param));
      gl.getExtension('WEBGL_lose_context')?.loseContext();
      return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
    })();

    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGl,
      powerPreference: 'high-performance',
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.12;
    this.renderer.setPixelRatio(
      this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2)
    );
    this.renderer.shadowMap.enabled = !this.isSoftwareGl;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.setSize(
      container.clientWidth || window.innerWidth,
      container.clientHeight || window.innerHeight
    );
    container.appendChild(this.renderer.domElement);

    this.renderer.domElement.addEventListener('webglcontextlost', (e) => e.preventDefault());
    this.renderer.domElement.addEventListener('webglcontextrestored', () => this.syncWorldMeshes());

    this.scene = new THREE.Scene();
    const initial = LIGHTING_PRESETS.noon;
    this.scene.background = new THREE.Color(initial.bg);
    this.scene.fog = new THREE.FogExp2(initial.fogColor, initial.fogDensity);

    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    pmrem.dispose();

    const width = container.clientWidth || window.innerWidth;
    const height = container.clientHeight || window.innerHeight;
    this.camera = new THREE.PerspectiveCamera(42, width / height, 0.4, 620);

    // Frame U.A. Hill & Musutafu coastal metropolis in an architectural establishing view
    const uaTown = this.sim.settlements.find((s) => s.factionId === 'alliance');
    const initX = uaTown ? uaTown.x * 0.55 : 0;
    const initZ = uaTown ? uaTown.z * 0.55 : 0;
    this.camera.position.set(initX + 34, 34, initZ + 50);

    this.controls = new OrbitControls(this.camera, this.renderer.domElement);
    this.controls.enableDamping = !this.isSoftwareGl;
    this.controls.dampingFactor = 0.06;
    this.controls.maxPolarAngle = Math.PI * 0.47;
    this.controls.minPolarAngle = 0.14;
    this.controls.minDistance = 4.2; // Allow cozy street-level close-ups of 3D low-poly characters!
    this.controls.maxDistance = 235;
    this.controls.target.set(initX, 2.8, initZ);

    const maxAniso = this.renderer.capabilities.getMaxAnisotropy();
    const shadowTex = createContactShadowTexture();
    this.glowRingTex = createGlowRingTexture();
    this.asphaltTex = createAsphaltRoadTexture(maxAniso);
    this.plazaTex = createCityPlazaTexture(maxAniso);
    this.lampBulbMat = new THREE.MeshStandardMaterial({
      color: '#fff6d6',
      emissive: '#ffba52',
      emissiveIntensity: initial.windowEmissive * 1.5 + 0.45,
      roughness: 0.25,
    });
    const groundTex = createGroundTextures(maxAniso);

    const makeFacadeMat = (style: 'office' | 'residential' | 'industrial' | 'ua_glass', metalness: number) => {
      const f = createArchitecturalFacade(style, maxAniso);
      return new THREE.MeshStandardMaterial({
        map: f.map,
        roughnessMap: f.roughnessMap,
        roughness: 1.0,
        metalness,
        emissive: new THREE.Color('#ffe8be'),
        emissiveMap: f.emissiveMap,
        emissiveIntensity: initial.windowEmissive,
      });
    };

    this.modelRes = {
      shadowTex,
      officeMat: makeFacadeMat('office', 0.36),
      residentialMat: makeFacadeMat('residential', 0.14),
      industrialMat: makeFacadeMat('industrial', 0.44),
      uaGlassMat: makeFacadeMat('ua_glass', 0.4),
      uaSignTex: createArchitecturalSignTexture('U.A. HIGH', '雄英高等學校', '#10203a', '#ffffff', '#facc15', maxAniso),
      hosuSignTex: createArchitecturalSignTexture('HERO AGENCY', '保須英雄事務所', '#141e2b', '#ffffff', '#38bdf8', maxAniso),
      kaminoSignTex: createArchitecturalSignTexture('KAMINO WARD', '神野區工業倉庫', '#1a1d24', '#f8fafc', '#ef4444', maxAniso),
    };

    this.skyTextures = {
      noon: createSkyGradientTexture(LIGHTING_PRESETS.noon.skyTop, LIGHTING_PRESETS.noon.skyMid, LIGHTING_PRESETS.noon.skyHorizon),
      sunset: createSkyGradientTexture(LIGHTING_PRESETS.sunset.skyTop, LIGHTING_PRESETS.sunset.skyMid, LIGHTING_PRESETS.sunset.skyHorizon),
      night: createSkyGradientTexture(LIGHTING_PRESETS.night.skyTop, LIGHTING_PRESETS.night.skyMid, LIGHTING_PRESETS.night.skyHorizon),
    };

    this.skyMat = new THREE.MeshBasicMaterial({
      map: this.skyTextures.noon,
      side: THREE.BackSide,
      depthWrite: false,
      fog: false,
    });
    this.skyMesh = new THREE.Mesh(new THREE.SphereGeometry(340, 24, 16), this.skyMat);
    this.scene.add(this.skyMesh);

    this.hemiLight = new THREE.HemisphereLight(initial.hemiSky, initial.hemiGround, initial.hemiIntensity);
    this.hemiLight.position.set(0, 120, 0);
    this.scene.add(this.hemiLight);

    this.sunLight = new THREE.DirectionalLight(initial.sunColor, initial.sunIntensity);
    this.sunLight.position.set(...initial.sunPos);
    this.sunLight.castShadow = !this.isSoftwareGl;
    this.sunLight.shadow.mapSize.set(2048, 2048);
    this.sunLight.shadow.camera.near = 10;
    this.sunLight.shadow.camera.far = 230;
    const d = 82;
    this.sunLight.shadow.camera.left = -d;
    this.sunLight.shadow.camera.right = d;
    this.sunLight.shadow.camera.top = d;
    this.sunLight.shadow.camera.bottom = -d;
    this.sunLight.shadow.bias = -0.0005;
    this.sunLight.shadow.normalBias = 0.04;
    this.scene.add(this.sunLight);

    this.rimLight = new THREE.DirectionalLight(0xa3c2e6, initial.rimIntensity);
    this.rimLight.position.set(-55, 36, -64);
    this.scene.add(this.rimLight);

    this.terrainMesh = this.buildTerrainMesh(groundTex.map, groundTex.bumpMap);
    this.scene.add(this.terrainMesh);

    this.scene.add(this.cityInfraGroup);
    this.scene.add(this.roadGroup);
    this.buildUrbanHighwaysAndTraffic();

    this.waterMat = this.buildWaterMaterial(initial.waterColor);
    const oceanGeo = new THREE.PlaneGeometry(560, 560, 56, 56);
    oceanGeo.rotateX(-Math.PI / 2);
    this.oceanMesh = new THREE.Mesh(oceanGeo, this.waterMat);
    this.oceanMesh.position.y = WATER_LEVEL;
    this.oceanMesh.receiveShadow = true;
    this.scene.add(this.oceanMesh);

    this.populateJapaneseLandscape();
    this.populateClouds();

    this.scene.add(this.territoryGroup);
    this.scene.add(this.buildingGroup);
    this.scene.add(this.bannerGroup);
    this.scene.add(this.heroGroup);
    this.scene.add(this.vfxGroup);

    // Faceted Low-Poly 3D Stylized Articulated Instanced Civilians (skin, hair, casual clothes, swinging limbs!)
    const flatMat = new THREE.MeshStandardMaterial({ roughness: 0.84, metalness: 0.02, flatShading: true });
    const civFaceMat = new THREE.MeshStandardMaterial({
      map: getCivilianFaceTexture(),
      roughness: 0.8,
      metalness: 0.02,
      flatShading: true,
    });

    const headGeo = new THREE.BoxGeometry(0.28, 0.30, 0.26);
    this.civHeadInst = new THREE.InstancedMesh(
      headGeo,
      [flatMat, flatMat, flatMat, flatMat, civFaceMat, flatMat],
      this.maxCivInstances
    );
    this.civHeadInst.frustumCulled = false;
    this.civHeadInst.castShadow = !this.isSoftwareGl;

    const hairGeo = new THREE.BoxGeometry(0.31, 0.16, 0.30);
    this.civHairInst = new THREE.InstancedMesh(hairGeo, flatMat, this.maxCivInstances);
    this.civHairInst.frustumCulled = false;

    const torsoGeo = new THREE.CylinderGeometry(0.19, 0.16, 0.48, 6);
    torsoGeo.scale(1.06, 1.0, 0.72);
    this.civTorsoInst = new THREE.InstancedMesh(torsoGeo, flatMat, this.maxCivInstances);
    this.civTorsoInst.frustumCulled = false;
    this.civTorsoInst.castShadow = !this.isSoftwareGl;

    const legGeo = new THREE.BoxGeometry(0.12, 0.50, 0.13);
    legGeo.translate(0, -0.25, 0);
    this.civLeftLegInst = new THREE.InstancedMesh(legGeo, flatMat, this.maxCivInstances);
    this.civLeftLegInst.frustumCulled = false;
    this.civRightLegInst = new THREE.InstancedMesh(legGeo, flatMat, this.maxCivInstances);
    this.civRightLegInst.frustumCulled = false;

    const armGeo = new THREE.BoxGeometry(0.10, 0.42, 0.11);
    armGeo.translate(0, -0.21, 0);
    this.civLeftArmInst = new THREE.InstancedMesh(armGeo, flatMat, this.maxCivInstances);
    this.civLeftArmInst.frustumCulled = false;
    this.civRightArmInst = new THREE.InstancedMesh(armGeo, flatMat, this.maxCivInstances);
    this.civRightArmInst.frustumCulled = false;

    this.scene.add(
      this.civHeadInst,
      this.civHairInst,
      this.civTorsoInst,
      this.civLeftLegInst,
      this.civRightLegInst,
      this.civLeftArmInst,
      this.civRightArmInst
    );

    const cShadowGeo = new THREE.PlaneGeometry(0.92, 0.92).rotateX(-Math.PI / 2);
    const cShadowMat = new THREE.MeshBasicMaterial({
      map: shadowTex,
      transparent: true,
      opacity: 0.44,
      depthWrite: false,
    });
    this.citizenShadowInst = new THREE.InstancedMesh(cShadowGeo, cShadowMat, this.maxCivInstances);
    this.citizenShadowInst.frustumCulled = false;
    this.scene.add(this.citizenShadowInst);

    const auraGeo = new THREE.RingGeometry(0.32, 0.42, 16);
    auraGeo.rotateX(-Math.PI / 2);
    const auraMat = new THREE.MeshBasicMaterial({
      transparent: true,
      opacity: 0.42,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    this.auraInst = new THREE.InstancedMesh(auraGeo, auraMat, MAX_POPULATION + 40);
    this.auraInst.frustumCulled = false;
    this.scene.add(this.auraInst);

    this.selectRing = new THREE.Mesh(
      new THREE.PlaneGeometry(2.4, 2.4).rotateX(-Math.PI / 2),
      new THREE.MeshBasicMaterial({
        map: this.glowRingTex,
        color: 0xfacc15,
        transparent: true,
        opacity: 0.95,
        depthWrite: false,
      })
    );
    this.selectRing.visible = false;
    this.scene.add(this.selectRing);

    this.cursorRing = new THREE.Mesh(
      new THREE.PlaneGeometry(14, 14).rotateX(-Math.PI / 2),
      new THREE.MeshBasicMaterial({
        map: this.glowRingTex,
        color: 0x38bdf8,
        transparent: true,
        opacity: 0.62,
        depthWrite: false,
      })
    );
    this.cursorRing.visible = false;
    this.scene.add(this.cursorRing);

    this.syncWorldMeshes();

    window.addEventListener('resize', this.handleResize);
    window.addEventListener('keydown', this.handleKeyDown);
    window.addEventListener('keyup', this.handleKeyUp);
    this.renderer.domElement.addEventListener('pointerdown', this.handlePointerDown);
    this.renderer.domElement.addEventListener('pointermove', this.handlePointerMove);
    this.renderer.domElement.addEventListener('pointerup', this.handlePointerUp);

    if (!this.isSoftwareGl) {
      this.renderer.compile(this.scene, this.camera);
    }

    this.tick();
  }

  private buildTerrainMesh(
    detailTex: THREE.CanvasTexture,
    bumpTex: THREE.CanvasTexture
  ): THREE.Mesh {
    const size = WORLD_RADIUS * 3.1;
    const segs = 136;
    const geo = new THREE.PlaneGeometry(size, size, segs, segs);
    geo.rotateX(-Math.PI / 2);

    const pos = geo.attributes.position;
    const colors = new Float32Array(pos.count * 3);
    geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));

    const mat = new THREE.MeshStandardMaterial({
      vertexColors: true,
      map: detailTex,
      bumpMap: bumpTex,
      bumpScale: 0.35,
      roughness: 0.9,
      metalness: 0.02,
    });

    const mesh = new THREE.Mesh(geo, mat);
    mesh.receiveShadow = true;
    mesh.castShadow = false;
    this.terrainMesh = mesh;
    this.refreshTerrainGeometry();
    return mesh;
  }

  private refreshTerrainGeometry(): void {
    const geo = this.terrainMesh.geometry as THREE.BufferGeometry;
    const pos = geo.attributes.position as THREE.BufferAttribute;
    const colorAttr = geo.attributes.color as THREE.BufferAttribute;
    const col = new THREE.Color();

    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i);
      const z = pos.getZ(i);
      const h = this.sim.terrain.groundHeightAt(x, z);
      pos.setY(i, h);

      const reclaimed = this.sim.terrain.isReclaimed(x, z);
      if (reclaimed && h >= 0.05) {
        // Engineered Tokyo-Bay / Odaiba concrete seawall & waterfront polder!
        if (h < 1.38) col.set('#5a6778');
        else col.set('#cbd5e1');
      } else if (h < -1.4) col.set('#0c2b47');
      else if (h < 0.25) col.set('#b8a07a');
      else if (h < 1.15) col.set('#dec99f');
      else if (h < 4.2) col.set('#356134');
      else if (h < 6.8) col.set('#264a2a');
      else if (h < 9.5) col.set('#4c5663');
      else col.set('#dde5ed');

      for (const s of this.sim.settlements) {
        const d = Math.hypot(x - s.x, z - s.z);
        const urbanR = s.factionId === 'alliance' ? 24.5 : 22.0;
        if (d < urbanR && h > 0.55) {
          const blend = Math.max(0, 1 - d / urbanR);
          const urbanCol =
            s.factionId === 'syndicate'
              ? _color.set('#313842')
              : s.factionId === 'alliance'
              ? _color.set('#cfd6de')
              : s.factionId === 'citadel'
              ? _color.set('#a8b1bc')
              : _color.set('#bab8ac');
          col.lerp(urbanCol, Math.min(0.95, blend * 1.45));
        }
      }

      colorAttr.setXYZ(i, col.r, col.g, col.b);
    }

    pos.needsUpdate = true;
    colorAttr.needsUpdate = true;
    geo.computeVertexNormals();
    geo.computeBoundingSphere();
    this.lastTerrainRef = this.sim.terrain;
    this.lastTerrainVersion = this.sim.terrain.terrainVersion;
  }

  private buildUrbanHighwaysAndTraffic(): void {
    // Snapshot existing cars by routeKey so adding a new city NEVER wipes or teleports active traffic!
    const prevCarsByRoute = new Map<string, TrafficCar[]>();
    for (const c of this.trafficCars) {
      let arr = prevCarsByRoute.get(c.routeKey);
      if (!arr) {
        arr = [];
        prevCarsByRoute.set(c.routeKey, arr);
      }
      arr.push(c);
    }

    this.cityInfraGroup.clear();
    this.roadGroup.clear();
    this.roadRoutes = [];
    this.trafficCars = [];
    if (this.carInst) {
      this.scene.remove(this.carInst);
      this.carInst = null;
    }
    if (this.carCabinInst) {
      this.scene.remove(this.carCabinInst);
      this.carCabinInst = null;
    }

    const towns = this.sim.settlements;
    this.lastRoadSettlementCount = towns.length;
    if (towns.length === 0) return;

    const roadMat = new THREE.MeshStandardMaterial({
      map: this.asphaltTex,
      roughness: 0.86,
      metalness: 0.06,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
    });
    const pierMat = new THREE.MeshStandardMaterial({
      color: '#636d7a',
      roughness: 0.84,
      metalness: 0.06,
    });
    const railMat = new THREE.MeshStandardMaterial({
      color: '#e2e8f0',
      roughness: 0.42,
      metalness: 0.55,
      side: THREE.DoubleSide,
    });

    const lampSpots: Array<{ x: number; y: number; z: number }> = [];
    const halfWidth = 1.32;

    const addRoadVisuals = (key: string, route: SmartRoadRoute) => {
      if (route.samples.length < 2 || route.totalLength < 2) return;
      this.roadRoutes.push({ key, route });

      const ribbonGeo = buildSmartRoadRibbonGeometry(route, halfWidth);
      const roadMesh = new THREE.Mesh(ribbonGeo, roadMat);
      roadMesh.receiveShadow = true;
      this.roadGroup.add(roadMesh);

      if (route.hasBridge) {
        const railGeo = buildBridgeGuardrailGeometry(route, halfWidth + 0.06, 0.58);
        if (railGeo) {
          const railMesh = new THREE.Mesh(railGeo, railMat);
          railMesh.castShadow = !this.isSoftwareGl;
          this.roadGroup.add(railMesh);
        }
        for (let i = 2; i < route.samples.length - 2; i += 4) {
          const s = route.samples[i];
          if (!s.isBridge || s.y - s.groundY < 0.75) continue;
          const pierH = Math.max(1.5, s.y - Math.min(s.groundY, WATER_LEVEL - 1.5));
          const pier = new THREE.Mesh(new THREE.BoxGeometry(1.15, pierH, 0.82), pierMat);
          pier.position.set(s.x, s.y - pierH / 2 - 0.06, s.z);
          pier.rotation.y = Math.atan2(s.tangentX, s.tangentZ);
          pier.castShadow = !this.isSoftwareGl;
          this.roadGroup.add(pier);
        }
      }
    };

    // 1. Every city gets a crisp Paved Civic Plaza & Sidewalk Pad + Closed Ring Boulevard + Glowing Streetlamps!
    for (let idx = 0; idx < towns.length; idx++) {
      const s = towns[idx];
      const isCapital = idx === 0 && s.factionId === 'alliance';
      const ringR = getCityRingHalfExtent(s.factionId, isCapital);

      // Paved stone plaza slab sitting flush on the leveled city plateau strictly under the asphalt road
      const baseH = this.sim.terrain.groundHeightAt(s.x, s.z);
      const outerCandidate = ringR + 7.4;
      const cornersDry =
        this.sim.terrain.groundHeightAt(s.x - outerCandidate, s.z - outerCandidate) > 0.95 &&
        this.sim.terrain.groundHeightAt(s.x + outerCandidate, s.z - outerCandidate) > 0.95 &&
        this.sim.terrain.groundHeightAt(s.x - outerCandidate, s.z + outerCandidate) > 0.95 &&
        this.sim.terrain.groundHeightAt(s.x + outerCandidate, s.z + outerCandidate) > 0.95;
      const padHalf = cornersDry ? outerCandidate : ringR + 2.2;
      const plazaTint =
        s.factionId === 'syndicate'
          ? '#697280'
          : s.factionId === 'alliance'
          ? '#e5e9ef'
          : s.factionId === 'citadel'
          ? '#d2d8e0'
          : '#dfd8cc';
      const plazaMat = new THREE.MeshStandardMaterial({
        map: this.plazaTex,
        color: plazaTint,
        roughness: 0.88,
        metalness: 0.04,
        polygonOffset: true,
        polygonOffsetFactor: -1,
        polygonOffsetUnits: -1,
      });
      const plazaMesh = new THREE.Mesh(createRoundedSquareGeo(padHalf, 3.8), plazaMat);
      plazaMesh.position.set(s.x, Math.max(WATER_LEVEL + 0.16, baseH + 0.09), s.z);
      plazaMesh.receiveShadow = true;
      this.cityInfraGroup.add(plazaMesh);

      // Closed rounded-square City Ring Boulevard around this district
      const ringRoute = buildCityRingRoute(this.sim.terrain, s.x, s.z, ringR);
      addRoadVisuals(`ring-${s.id}`, ringRoute);

      // Place sleek warm streetlamps neatly every ~7.5u along the outer curb of the City Ring Boulevard!
      let nextLampDist = 2.0;
      for (let k = 0; k < ringRoute.samples.length - 1; k++) {
        const pt = ringRoute.samples[k];
        if (pt.cumDist < nextLampDist || pt.isBridge) continue;
        nextLampDist += 7.5;
        // Outward vector from city center through road point
        const ox = pt.x - s.x;
        const oz = pt.z - s.z;
        const oLen = Math.hypot(ox, oz) || 1;
        const lx = pt.x + (ox / oLen) * 1.85;
        const lz = pt.z + (oz / oLen) * 1.85;
        const lh = this.sim.terrain.groundHeightAt(lx, lz);
        if (lh < 0.75) continue;
        let blocked = false;
        for (let bIdx = 0; bIdx < this.sim.buildings.length; bIdx++) {
          if (isPointInsideBuilding(lx, lz, this.sim.buildings[bIdx], 0.55, true)) {
            blocked = true;
            break;
          }
        }
        if (!blocked) {
          lampSpots.push({ x: lx, y: Math.max(lh, pt.y - 0.12), z: lz });
        }
      }
    }

    // Build Instanced Streetlamps (dark iron poles + warm amber glowing globes)
    if (lampSpots.length > 0) {
      const poleGeo = new THREE.CylinderGeometry(0.05, 0.085, 2.5, 6);
      poleGeo.translate(0, 1.25, 0);
      const poleMat = new THREE.MeshStandardMaterial({ color: '#1e293b', roughness: 0.45, metalness: 0.7 });
      const poleInst = new THREE.InstancedMesh(poleGeo, poleMat, lampSpots.length);
      poleInst.castShadow = !this.isSoftwareGl;

      const bulbGeo = new THREE.SphereGeometry(0.20, 8, 6);
      bulbGeo.translate(0, 2.62, 0);
      const bulbInst = new THREE.InstancedMesh(bulbGeo, this.lampBulbMat, lampSpots.length);

      _quat.identity();
      _scale.set(1, 1, 1);
      for (let i = 0; i < lampSpots.length; i++) {
        const ls = lampSpots[i];
        _pos.set(ls.x, ls.y, ls.z);
        _mat4.compose(_pos, _quat, _scale);
        poleInst.setMatrixAt(i, _mat4);
        bulbInst.setMatrixAt(i, _mat4);
      }
      poleInst.instanceMatrix.needsUpdate = true;
      bulbInst.instanceMatrix.needsUpdate = true;
      this.cityInfraGroup.add(poleInst, bulbInst);
    }

    // 2. ONE seamless closed Grand Island Ring Highway looping smoothly around the 4 core mainland cities!
    const coreCount = Math.min(4, towns.length);
    if (coreCount >= 3) {
      const coreInput = towns.slice(0, coreCount).map((t, i) => ({
        x: t.x,
        z: t.z,
        factionId: t.factionId,
        isCapital: i === 0 && t.factionId === 'alliance',
      }));
      const grandLoop = buildGrandIslandLoopRoute(this.sim.terrain, coreInput, this.sim.buildings);
      if (grandLoop) {
        addRoadVisuals('grand-loop', grandLoop);
      }
    }

    // 3. Branch highways & cross-sea bridges connecting any newly founded frontier/reclaimed city (5th+) flush to its nearest city ring!
    for (let i = coreCount; i < towns.length; i++) {
      let nearestIdx = 0;
      let nearestDist = Infinity;
      for (let j = 0; j < i; j++) {
        const d = Math.hypot(towns[i].x - towns[j].x, towns[i].z - towns[j].z);
        if (d < nearestDist) {
          nearestDist = d;
          nearestIdx = j;
        }
      }
      const a = towns[nearestIdx];
      const b = towns[i];
      const aRing = getCityRingHalfExtent(a.factionId, nearestIdx === 0 && a.factionId === 'alliance');
      const bRing = getCityRingHalfExtent(b.factionId, false);
      const branch = computeSmartRoadRoute(
        this.sim.terrain,
        a.x,
        a.z,
        aRing,
        b.x,
        b.z,
        bRing,
        this.sim.buildings
      );
      addRoadVisuals(`branch-${b.id}`, branch);
    }

    if (this.roadRoutes.length === 0) return;

    // 4. Populate vehicles: preserve existing cars cleanly and add new cars on newly added routes!
    const carPalette = ['#f1f5f9', '#1e293b', '#64748b', '#b91c1c', '#1d4ed8', '#facc15', '#d4d0c8', '#0ea5e9'];
    let colorCursor = 0;

    for (let rIdx = 0; rIdx < this.roadRoutes.length; rIdx++) {
      const { key, route } = this.roadRoutes[rIdx];
      const targetCars =
        route.kind === 'loop' ? 12 : route.kind === 'ring' ? 3 : 2;
      const existing = prevCarsByRoute.get(key);

      if (existing && existing.length > 0) {
        for (const oldCar of existing) {
          this.trafficCars.push({
            ...oldCar,
            routeIdx: rIdx,
          });
        }
        continue;
      }

      for (let c = 0; c < targetCars; c++) {
        const dir: 1 | -1 = c % 2 === 0 ? 1 : -1;
        // Space cars evenly around the loop (keep branch cars cleanly inside [0.15, 0.85] on spawn)
        const t = route.isClosed
          ? (c / targetCars + (rIdx * 0.13)) % 1
          : 0.2 + (c / Math.max(1, targetCars)) * 0.6;
        const lane = dir * 0.48;
        this.trafficCars.push({
          routeKey: key,
          routeIdx: rIdx,
          t,
          speed: route.kind === 'loop' ? 0.025 + (c % 3) * 0.004 : 0.019 + (c % 3) * 0.003,
          dir,
          laneOffset: lane,
          currentLane: lane,
          yawCurrent: 0,
          yawInitialized: false,
          color: carPalette[colorCursor++ % carPalette.length],
        });
      }
    }

    const totalCars = this.trafficCars.length;
    if (totalCars === 0) return;

    const bodyGeo = new THREE.BoxGeometry(0.64, 0.34, 1.32);
    bodyGeo.translate(0, 0.28, 0);
    const bodyMat = new THREE.MeshStandardMaterial({ roughness: 0.3, metalness: 0.52 });
    this.carInst = new THREE.InstancedMesh(bodyGeo, bodyMat, totalCars);
    this.carInst.castShadow = !this.isSoftwareGl;
    this.carInst.frustumCulled = false;

    const cabinGeo = new THREE.BoxGeometry(0.54, 0.25, 0.68);
    cabinGeo.translate(0, 0.56, -0.06);
    const cabinMat = new THREE.MeshStandardMaterial({
      color: '#111d2b',
      roughness: 0.14,
      metalness: 0.5,
    });
    this.carCabinInst = new THREE.InstancedMesh(cabinGeo, cabinMat, totalCars);
    this.carCabinInst.frustumCulled = false;

    this.trafficCars.forEach((c, idx) => {
      _color.set(c.color);
      this.carInst!.setColorAt(idx, _color);
    });
    if (this.carInst.instanceColor) this.carInst.instanceColor.needsUpdate = true;

    this.scene.add(this.carInst, this.carCabinInst);
  }

  private updateTraffic(dt: number): void {
    if (!this.carInst || !this.carCabinInst || this.roadRoutes.length === 0) return;
    const speedFactor = this.simSpeed === 0 ? 0 : Math.min(3.2, 0.65 + Math.log10(this.simSpeed + 1));

    for (let i = 0; i < this.trafficCars.length; i++) {
      const car = this.trafficCars[i];
      const entry = this.roadRoutes[car.routeIdx];
      if (!entry) continue;
      const route = entry.route;

      // Consistent real-world driving speed (~1.1-1.4 world units/sec at 1x) regardless of route length
      const distFactor = 45 / Math.max(20, route.totalLength);
      const stepT = dt * car.speed * distFactor * car.dir * speedFactor;

      if (route.isClosed) {
        // Seamless closed-loop traversal: ZERO vanishing, ZERO popping, ZERO seam!
        car.t = (car.t + stepT + 1) % 1;
        car.currentLane = car.laneOffset;
      } else {
        // Open branch bridge: execute a smooth visible U-turn & lane shift at both ends — NEVER vanish!
        car.t += stepT;
        if (car.t >= 0.985 && car.dir === 1) {
          car.t = 0.985;
          car.dir = -1;
          car.laneOffset = -0.48;
        } else if (car.t <= 0.015 && car.dir === -1) {
          car.t = 0.015;
          car.dir = 1;
          car.laneOffset = 0.48;
        }
        car.currentLane += (car.laneOffset - car.currentLane) * Math.min(1, dt * 4.5);
      }

      sampleSmartRoadAt(route, car.t, car.currentLane, _pos, _tan);

      // Guarantee the car chassis NEVER sinks into any local terrain undulation
      const localGround = this.sim.terrain.groundHeightAt(_pos.x, _pos.z);
      _pos.y = Math.max(_pos.y, localGround + 0.25);

      const targetYaw = Math.atan2(_tan.x * car.dir, _tan.z * car.dir);
      if (!car.yawInitialized) {
        car.yawCurrent = targetYaw;
        car.yawInitialized = true;
      } else {
        // Shortest-angle smooth steering (makes corners & U-turns look silky smooth!)
        let diff = targetYaw - car.yawCurrent;
        while (diff > Math.PI) diff -= Math.PI * 2;
        while (diff < -Math.PI) diff += Math.PI * 2;
        car.yawCurrent += diff * Math.min(1, dt * 10);
      }

      const slopePitch = Math.max(-0.3, Math.min(0.3, -Math.atan(_tan.y * car.dir)));
      _euler.set(slopePitch, car.yawCurrent, 0, 'YXZ');
      _quat.setFromEuler(_euler);
      _scale.set(1, 1, 1);
      _mat4.compose(_pos, _quat, _scale);

      this.carInst.setMatrixAt(i, _mat4);
      this.carCabinInst.setMatrixAt(i, _mat4);
    }

    this.carInst.instanceMatrix.needsUpdate = true;
    this.carCabinInst.instanceMatrix.needsUpdate = true;
  }

  private buildWaterMaterial(colorHex: number): THREE.MeshStandardMaterial {
    const mat = new THREE.MeshStandardMaterial({
      color: colorHex,
      roughness: 0.1,
      metalness: 0.44,
      transparent: true,
      opacity: 0.92,
    });
    const uniforms = this.waterUniforms;
    mat.onBeforeCompile = (shader) => {
      shader.uniforms.uTime = uniforms.uTime;
      shader.vertexShader = shader.vertexShader
        .replace(
          '#include <common>',
          `#include <common>
          uniform float uTime;`
        )
        .replace(
          '#include <begin_vertex>',
          `#include <begin_vertex>
          float wave = sin(transformed.x * 0.15 + uTime * 0.95) * 0.12
                     + cos(transformed.z * 0.19 + uTime * 0.78) * 0.10;
          transformed.y += wave;`
        );
    };
    return mat;
  }

  private populateJapaneseLandscape(): void {
    const rng = this.sim.rng;
    const uaTown = this.sim.settlements.find((s) => s.factionId === 'alliance');
    const cedarSpots: Array<{ x: number; y: number; z: number; s: number }> = [];
    const sakuraSpots: Array<{ x: number; y: number; z: number; s: number }> = [];
    const rockSpots: Array<{ x: number; y: number; z: number; s: number }> = [];

    for (let i = 0; i < 720; i++) {
      const ang = rng() * Math.PI * 2;
      const r = 10 + Math.sqrt(rng()) * (WORLD_RADIUS * 0.88);
      const x = Math.cos(ang) * r;
      const z = Math.sin(ang) * r;
      const h = this.sim.terrain.groundHeightAt(x, z);

      if (h > -0.35 && h < 1.05 && rockSpots.length < 75) {
        rockSpots.push({ x, y: h, z, s: 0.75 + rng() * 1.2 });
        continue;
      }

      if (h < 1.25 || h > 8.2) continue;
      // Keep wild trees cleanly outside urban plazas, boulevards & street-facing city blocks!
      if (this.sim.settlements.some((s) => Math.hypot(s.x - x, s.z - z) < 23.0)) continue;

      const nearUA = uaTown ? Math.hypot(x - uaTown.x, z - uaTown.z) < 34 : false;
      if (nearUA && rng() < 0.48 && sakuraSpots.length < 70) {
        sakuraSpots.push({ x, y: h, z, s: 1.05 + rng() * 0.55 });
      } else if (cedarSpots.length < 210) {
        cedarSpots.push({ x, y: h, z, s: 1.15 + rng() * 0.72 });
      }
    }

    if (cedarSpots.length > 0) {
      const trunkGeo = new THREE.CylinderGeometry(0.14, 0.25, 2.2, 6);
      trunkGeo.translate(0, 1.1, 0);
      const trunkInst = new THREE.InstancedMesh(
        trunkGeo,
        new THREE.MeshStandardMaterial({ color: '#423228', roughness: 0.92 }),
        cedarSpots.length
      );

      const tier1Geo = new THREE.IcosahedronGeometry(1.32, 0);
      tier1Geo.scale(1.05, 1.15, 1.05);
      tier1Geo.translate(0, 2.75, 0);
      const tier2Geo = new THREE.IcosahedronGeometry(0.92, 0);
      tier2Geo.translate(0, 4.0, 0);
      const foliageMat = new THREE.MeshStandardMaterial({ roughness: 0.86, metalness: 0.02, flatShading: true });
      const tier1Inst = new THREE.InstancedMesh(tier1Geo, foliageMat, cedarSpots.length);
      const tier2Inst = new THREE.InstancedMesh(tier2Geo, foliageMat, cedarSpots.length);
      tier1Inst.castShadow = !this.isSoftwareGl;
      tier2Inst.castShadow = !this.isSoftwareGl;

      const cedarPalette = ['#2f6b36', '#3d7d3e', '#26582c', '#5a8a3e', '#b56c37'];
      cedarSpots.forEach((t, i) => {
        _pos.set(t.x, t.y - 0.12, t.z);
        _euler.set(0, rng() * Math.PI * 2, 0);
        _quat.setFromEuler(_euler);
        _scale.set(t.s, t.s * (0.95 + rng() * 0.2), t.s);
        _mat4.compose(_pos, _quat, _scale);
        trunkInst.setMatrixAt(i, _mat4);
        tier1Inst.setMatrixAt(i, _mat4);
        tier2Inst.setMatrixAt(i, _mat4);

        _color.set(cedarPalette[i % cedarPalette.length]).offsetHSL(0, 0, (rng() - 0.5) * 0.04);
        tier1Inst.setColorAt(i, _color);
        _color.offsetHSL(0, 0, 0.04);
        tier2Inst.setColorAt(i, _color);
      });

      trunkInst.instanceMatrix.needsUpdate = true;
      tier1Inst.instanceMatrix.needsUpdate = true;
      tier2Inst.instanceMatrix.needsUpdate = true;
      if (tier1Inst.instanceColor) tier1Inst.instanceColor.needsUpdate = true;
      if (tier2Inst.instanceColor) tier2Inst.instanceColor.needsUpdate = true;
      this.scene.add(trunkInst, tier1Inst, tier2Inst);
    }

    if (sakuraSpots.length > 0) {
      const trunkGeo = new THREE.CylinderGeometry(0.14, 0.24, 2.0, 6);
      trunkGeo.translate(0, 1.0, 0);
      const trunkInst = new THREE.InstancedMesh(
        trunkGeo,
        new THREE.MeshStandardMaterial({ color: '#4d362d', roughness: 0.9, flatShading: true }),
        sakuraSpots.length
      );
      const crownGeo = new THREE.IcosahedronGeometry(1.42, 0);
      crownGeo.scale(1.16, 0.82, 1.12);
      crownGeo.translate(0, 2.85, 0);
      const crownInst = new THREE.InstancedMesh(
        crownGeo,
        new THREE.MeshStandardMaterial({ roughness: 0.82, metalness: 0.02, flatShading: true }),
        sakuraSpots.length
      );
      crownInst.castShadow = !this.isSoftwareGl;

      const sakuraPalette = ['#f8bfd0', '#fbcfe0', '#f0a6bc'];
      sakuraSpots.forEach((t, i) => {
        _pos.set(t.x, t.y - 0.1, t.z);
        _euler.set(0, rng() * Math.PI * 2, 0);
        _quat.setFromEuler(_euler);
        _scale.set(t.s, t.s, t.s);
        _mat4.compose(_pos, _quat, _scale);
        trunkInst.setMatrixAt(i, _mat4);
        crownInst.setMatrixAt(i, _mat4);
        _color.set(sakuraPalette[i % sakuraPalette.length]);
        crownInst.setColorAt(i, _color);
      });

      trunkInst.instanceMatrix.needsUpdate = true;
      crownInst.instanceMatrix.needsUpdate = true;
      if (crownInst.instanceColor) crownInst.instanceColor.needsUpdate = true;
      this.scene.add(trunkInst, crownInst);
    }

    if (rockSpots.length > 0) {
      const rockGeo = new THREE.DodecahedronGeometry(0.95, 1);
      rockGeo.scale(1.25, 0.62, 1.0);
      const rockInst = new THREE.InstancedMesh(
        rockGeo,
        new THREE.MeshStandardMaterial({ color: '#4c545e', roughness: 0.94, metalness: 0.04 }),
        rockSpots.length
      );
      rockInst.receiveShadow = true;
      rockSpots.forEach((r, i) => {
        _pos.set(r.x, r.y - 0.15, r.z);
        _euler.set(rng() * 0.4, rng() * Math.PI * 2, rng() * 0.4);
        _quat.setFromEuler(_euler);
        _scale.set(r.s, r.s * 0.8, r.s);
        _mat4.compose(_pos, _quat, _scale);
        rockInst.setMatrixAt(i, _mat4);
      });
      rockInst.instanceMatrix.needsUpdate = true;
      this.scene.add(rockInst);
    }
  }

  private populateClouds(): void {
    const cloudMat = new THREE.MeshStandardMaterial({
      color: 0xf8fafc,
      roughness: 0.95,
      metalness: 0.0,
      transparent: true,
      opacity: 0.62,
    });
    for (let i = 0; i < 10; i++) {
      const g = new THREE.Group();
      const puffs = 4 + (i % 3);
      for (let p = 0; p < puffs; p++) {
        const m = new THREE.Mesh(
          new THREE.SphereGeometry(3.8 + (p % 2) * 2.1, 10, 8),
          cloudMat
        );
        m.position.set((p - puffs / 2) * 3.8, (p % 2) * 0.9, ((p % 3) - 1) * 1.4);
        m.scale.set(1.55, 0.5, 1.05);
        g.add(m);
      }
      g.position.set(
        (Math.random() - 0.5) * 220,
        48 + Math.random() * 14,
        (Math.random() - 0.5) * 220
      );
      g.userData.speed = 0.42 + Math.random() * 0.65;
      this.clouds.push(g);
      this.scene.add(g);
    }
  }

  private createTerritoryRing(s: Settlement): THREE.LineLoop {
    const segs = 48;
    const pts: THREE.Vector3[] = [];
    for (let i = 0; i < segs; i++) {
      const a = (i / segs) * Math.PI * 2;
      const rx = s.x + Math.cos(a) * s.radius;
      const rz = s.z + Math.sin(a) * s.radius;
      const ry = Math.max(WATER_LEVEL + 0.18, this.sim.terrain.groundHeightAt(rx, rz) + 0.24);
      pts.push(new THREE.Vector3(rx, ry, rz));
    }
    const geo = new THREE.BufferGeometry().setFromPoints(pts);
    const mat = new THREE.LineBasicMaterial({
      color: FACTIONS[s.factionId].bannerColor,
      transparent: true,
      opacity: 0.72,
    });
    return new THREE.LineLoop(geo, mat);
  }

  syncWorldMeshes(): void {
    const terrainChanged =
      this.lastTerrainRef !== this.sim.terrain ||
      this.lastTerrainVersion !== this.sim.terrain.terrainVersion;
    if (terrainChanged) {
      this.refreshTerrainGeometry();
    }

    const existingIds = new Set(this.sim.buildings.map((b) => b.id));
    for (const [id, mesh] of this.buildingMeshes) {
      if (!existingIds.has(id)) {
        this.buildingGroup.remove(mesh);
        this.buildingMeshes.delete(id);
      }
    }
    for (const b of this.sim.buildings) {
      if (!this.buildingMeshes.has(b.id)) {
        this.addBuildingMesh(b);
      }
    }

    const sIds = new Set(this.sim.settlements.map((s) => s.id));
    for (const [id, mesh] of this.bannerMeshes) {
      if (!sIds.has(id)) {
        this.bannerGroup.remove(mesh);
        this.bannerMeshes.delete(id);
      }
    }
    for (const [id, tr] of this.territoryRings) {
      if (!sIds.has(id)) {
        this.territoryGroup.remove(tr.line);
        tr.line.geometry.dispose();
        this.territoryRings.delete(id);
      }
    }
    for (const s of this.sim.settlements) {
      if (!this.bannerMeshes.has(s.id)) {
        const banner = createSettlementBanner(s.factionId);
        banner.position.set(s.x, this.sim.terrain.surfaceHeightAt(s.x, s.z), s.z);
        banner.userData.settlementId = s.id;
        this.bannerGroup.add(banner);
        this.bannerMeshes.set(s.id, banner);
      }
      const existingRing = this.territoryRings.get(s.id);
      if (!existingRing || terrainChanged || Math.abs(existingRing.radius - s.radius) > 0.8) {
        if (existingRing) {
          this.territoryGroup.remove(existingRing.line);
          existingRing.line.geometry.dispose();
        }
        const line = this.createTerritoryRing(s);
        this.territoryGroup.add(line);
        this.territoryRings.set(s.id, { line, radius: s.radius });
      }
    }

    // Extend boulevards, plazas & bridges smoothly when new cities appear or terrain changes (preserving active cars!)
    if (this.sim.settlements.length !== this.lastRoadSettlementCount || terrainChanged) {
      this.buildUrbanHighwaysAndTraffic();
    }

    const heroIds = new Set(
      this.sim.people.filter((p) => (p.isCustomHero || p.isIconic) && p.alive).map((p) => p.id)
    );
    for (const [id, mesh] of this.heroFigures) {
      if (!heroIds.has(id)) {
        this.heroGroup.remove(mesh);
        this.heroFigures.delete(id);
      }
    }
  }

  addBuildingMesh(b: Building): void {
    if (this.buildingMeshes.has(b.id)) return;
    const mesh = createBuildingMesh(b, this.modelRes);
    const y = b.type === 'tartarus' ? WATER_LEVEL : this.sim.terrain.surfaceHeightAt(b.x, b.z);
    mesh.position.set(b.x, y, b.z);
    mesh.userData.buildingId = b.id;
    mesh.userData.settlementId = b.settlementId;
    this.buildingGroup.add(mesh);
    this.buildingMeshes.set(b.id, mesh);
  }

  setSimSpeed(speed: number): void {
    this.simSpeed = speed;
  }

  setActiveTool(tool: GodTool): void {
    this.activeTool = tool;
    this.cursorRing.visible = tool !== 'inspect' && this.cursorVisible;
    const col =
      tool === 'awaken'
        ? 0x38bdf8
        : tool === 'bless'
        ? 0xfacc15
        : tool === 'raid'
        ? 0xef4444
        : tool === 'meteor'
        ? 0xf97316
        : tool === 'reclaim'
        ? 0x14b8a6
        : tool === 'deployHero'
        ? 0xa78bfa
        : 0x10b981;
    (this.cursorRing.material as THREE.MeshBasicMaterial).color.setHex(col);
    this.cursorRing.scale.setScalar(tool === 'reclaim' ? 1.55 : 1.0);
  }

  setSelectedTarget(target: SelectionTarget): void {
    this.selectedTarget = target;
  }

  setFollowPerson(personId: string | null): void {
    this.followPersonId = personId;
  }

  setLightingPreset(preset: LightingPreset): void {
    this.skyMat.map = this.skyTextures[preset];
    this.skyMat.needsUpdate = true;
    const p = LIGHTING_PRESETS[preset];
    this.scene.background = new THREE.Color(p.bg);
    (this.scene.fog as THREE.FogExp2).color.setHex(p.fogColor);
    (this.scene.fog as THREE.FogExp2).density = p.fogDensity;
    this.sunLight.color.setHex(p.sunColor);
    this.sunLight.intensity = p.sunIntensity;
    this.sunLight.position.set(...p.sunPos);
    this.hemiLight.color.setHex(p.hemiSky);
    this.hemiLight.groundColor.setHex(p.hemiGround);
    this.hemiLight.intensity = p.hemiIntensity;
    this.rimLight.intensity = p.rimIntensity;
    this.renderer.toneMappingExposure = p.exposure;
    this.waterMat.color.setHex(p.waterColor);

    this.modelRes.officeMat.emissiveIntensity = p.windowEmissive;
    this.modelRes.residentialMat.emissiveIntensity = p.windowEmissive * 0.92;
    this.modelRes.uaGlassMat.emissiveIntensity = p.windowEmissive * 0.85;
    this.modelRes.industrialMat.emissiveIntensity = p.windowEmissive * 0.72;
    this.lampBulbMat.emissiveIntensity = p.windowEmissive * 1.65 + 0.45;
  }

  focusPoint(x: number, z: number, distance = 22): void {
    const y = this.sim.terrain.surfaceHeightAt(x, z);
    this.controls.target.set(x, y + 1.4, z);
    this.camera.position.set(x + distance * 0.48, y + distance * 0.58, z + distance * 0.74);
    this.controls.update();
  }

  resetCamera(): void {
    this.followPersonId = null;
    this.controls.target.set(0, 3.0, 0);
    this.camera.position.set(42, 54, 72);
    this.controls.update();
  }

  setVirtualMove(dx: number, dz: number): void {
    this.virtualMove.x = dx;
    this.virtualMove.z = dz;
  }

  triggerHeroBurst(): { hits: number; moveName: string } {
    return this.sim.triggerControlledHeroAttack();
  }

  private spawnVfx(ev: VFXEvent): void {
    if (ev.kind === 'beam') {
      const mat = new THREE.MeshBasicMaterial({
        color: ev.color,
        transparent: true,
        opacity: 0.76,
        side: THREE.DoubleSide,
        depthWrite: false,
      });
      const beam = new THREE.Mesh(
        new THREE.CylinderGeometry(ev.scale * 0.5, ev.scale * 1.1, 64, 16, 1, true),
        mat
      );
      beam.position.set(ev.x, ev.y + 32, ev.z);
      this.vfxGroup.add(beam);
      this.activeVfx.push({ group: beam, kind: 'beam', age: 0, duration: ev.duration, scale: ev.scale, baseY: ev.y });
    } else if (ev.kind === 'projectile') {
      const orb = new THREE.Mesh(
        new THREE.IcosahedronGeometry(0.45 * ev.scale, 1),
        new THREE.MeshBasicMaterial({
          color: ev.color,
          transparent: true,
          opacity: 0.96,
        })
      );
      orb.position.set(ev.x, ev.y, ev.z);
      this.vfxGroup.add(orb);
      this.activeVfx.push({
        group: orb,
        kind: 'projectile',
        age: 0,
        duration: Math.max(0.22, ev.duration),
        scale: ev.scale,
        baseY: ev.y,
        startX: ev.x,
        startY: ev.y,
        startZ: ev.z,
        targetX: ev.targetX ?? ev.x,
        targetY: ev.targetY ?? ev.y,
        targetZ: ev.targetZ ?? ev.z,
      });
    } else if (ev.kind === 'comic_sfx') {
      const tex = getComicSfxTexture(ev.text || 'SMASH!!', ev.color || '#f97316');
      const mat = new THREE.SpriteMaterial({
        map: tex,
        transparent: true,
        opacity: 1,
        depthTest: false,
      });
      const sprite = new THREE.Sprite(mat);
      sprite.position.set(ev.x, ev.y + 2.4, ev.z);
      sprite.scale.set(4.8 * ev.scale, 1.8 * ev.scale, 1);
      sprite.renderOrder = 20;
      this.vfxGroup.add(sprite);
      this.activeVfx.push({
        group: sprite,
        kind: 'comic_sfx',
        age: 0,
        duration: Math.max(0.65, ev.duration),
        scale: ev.scale,
        baseY: ev.y + 2.4,
      });
    } else if (ev.kind === 'smoke') {
      const puff = new THREE.Mesh(
        new THREE.IcosahedronGeometry(0.65 * ev.scale, 0),
        new THREE.MeshStandardMaterial({
          color: ev.color || '#334155',
          roughness: 0.95,
          transparent: true,
          opacity: 0.72,
          flatShading: true,
        })
      );
      puff.position.set(ev.x, ev.y + 0.6, ev.z);
      this.vfxGroup.add(puff);
      this.activeVfx.push({
        group: puff,
        kind: 'smoke',
        age: 0,
        duration: Math.max(1.2, ev.duration),
        scale: ev.scale,
        baseY: ev.y + 0.6,
      });
    } else if (ev.kind === 'rebuild') {
      const g = new THREE.Group();
      const ring = new THREE.Mesh(
        new THREE.PlaneGeometry(2.2, 2.2).rotateX(-Math.PI / 2),
        new THREE.MeshBasicMaterial({
          map: this.glowRingTex,
          color: ev.color || '#10b981',
          transparent: true,
          opacity: 0.9,
          depthWrite: false,
        })
      );
      g.add(ring);
      const star = new THREE.Mesh(
        new THREE.OctahedronGeometry(0.45, 0),
        new THREE.MeshBasicMaterial({ color: '#fde047', transparent: true, opacity: 0.95 })
      );
      star.position.y = 1.6;
      g.add(star);
      g.position.set(ev.x, ev.y + 0.2, ev.z);
      this.vfxGroup.add(g);
      this.activeVfx.push({
        group: g,
        kind: 'rebuild',
        age: 0,
        duration: Math.max(0.85, ev.duration),
        scale: ev.scale,
        baseY: ev.y + 0.2,
      });
    } else if (ev.kind === 'meteor') {
      const g = new THREE.Group();
      const ring = new THREE.Mesh(
        new THREE.PlaneGeometry(2, 2).rotateX(-Math.PI / 2),
        new THREE.MeshBasicMaterial({ map: this.glowRingTex, color: ev.color, transparent: true, opacity: 0.92, depthWrite: false })
      );
      ring.position.set(ev.x, ev.y + 0.1, ev.z);
      g.add(ring);

      const rock = new THREE.Mesh(
        new THREE.DodecahedronGeometry(1.6, 1),
        new THREE.MeshStandardMaterial({ color: 0x3b2c24, emissive: 0xf97316, emissiveIntensity: 2.0, roughness: 0.65 })
      );
      rock.position.set(ev.x - 16, ev.y + 44, ev.z - 12);
      g.add(rock);

      this.vfxGroup.add(g);
      this.shakeIntensity = 1.3;
      this.activeVfx.push({
        group: g,
        kind: 'meteor',
        age: 0,
        duration: ev.duration,
        scale: ev.scale,
        baseY: ev.y,
        meteorMesh: rock,
      });
    } else {
      const ring = new THREE.Mesh(
        new THREE.PlaneGeometry(2, 2).rotateX(-Math.PI / 2),
        new THREE.MeshBasicMaterial({
          map: this.glowRingTex,
          color: ev.color,
          transparent: true,
          opacity: 0.92,
          depthWrite: false,
        })
      );
      ring.position.set(ev.x, ev.y + 0.18, ev.z);
      this.vfxGroup.add(ring);
      if (ev.kind === 'smash' || ev.kind === 'explosion') {
        this.shakeIntensity = Math.max(this.shakeIntensity, ev.kind === 'explosion' ? 0.65 : 0.42);
      }
      this.activeVfx.push({
        group: ring,
        kind: ev.kind,
        age: 0,
        duration: ev.duration,
        scale: ev.scale,
        baseY: ev.y,
      });
    }
  }

  private updateVfx(dt: number): void {
    for (let i = this.activeVfx.length - 1; i >= 0; i--) {
      const v = this.activeVfx[i];
      v.age += dt;
      const t = Math.min(1, v.age / v.duration);

      if (v.kind === 'beam') {
        const mesh = v.group as THREE.Mesh;
        (mesh.material as THREE.MeshBasicMaterial).opacity = (1 - t) * 0.76;
        mesh.scale.set(1 - t * 0.55, 1, 1 - t * 0.55);
      } else if (v.kind === 'projectile') {
        const mesh = v.group as THREE.Mesh;
        const sx = v.startX ?? 0;
        const sy = v.startY ?? 1;
        const sz = v.startZ ?? 0;
        const tx = v.targetX ?? sx;
        const ty = v.targetY ?? sy;
        const tz = v.targetZ ?? sz;
        const arc = Math.sin(t * Math.PI) * 1.6;
        mesh.position.set(sx + (tx - sx) * t, sy + (ty - sy) * t + arc, sz + (tz - sz) * t);
        mesh.rotation.x += dt * 12;
        mesh.rotation.y += dt * 10;
        const pulse = 1 + Math.sin(t * Math.PI) * 0.45;
        mesh.scale.setScalar(pulse);
      } else if (v.kind === 'comic_sfx') {
        const sprite = v.group as THREE.Sprite;
        const pop = t < 0.2 ? 0.4 + (t / 0.2) * 0.85 : 1.25 - (t - 0.2) * 0.22;
        sprite.scale.set(4.8 * v.scale * pop, 1.8 * v.scale * pop, 1);
        sprite.position.y = v.baseY + t * 2.8;
        (sprite.material as THREE.SpriteMaterial).opacity = t > 0.65 ? (1 - t) / 0.35 : 1;
      } else if (v.kind === 'smoke') {
        const mesh = v.group as THREE.Mesh;
        mesh.position.y = v.baseY + t * 3.6;
        mesh.rotation.y += dt * 1.4;
        mesh.scale.setScalar(1 + t * 1.8);
        (mesh.material as THREE.MeshStandardMaterial).opacity = (1 - t) * 0.65;
      } else if (v.kind === 'rebuild') {
        const ring = v.group.children[0] as THREE.Mesh;
        const star = v.group.children[1] as THREE.Mesh;
        ring.scale.setScalar(0.6 + t * v.scale);
        (ring.material as THREE.MeshBasicMaterial).opacity = (1 - t) * 0.9;
        star.position.y = 1.2 + t * 3.4;
        star.rotation.y += dt * 6;
        (star.material as THREE.MeshBasicMaterial).opacity = 1 - t;
      } else if (v.kind === 'meteor' && v.meteorMesh) {
        const ring = v.group.children[0] as THREE.Mesh;
        if (t < 0.35) {
          const ft = t / 0.35;
          v.meteorMesh.position.y = v.baseY + (1 - ft) * 44;
          v.meteorMesh.rotation.x += dt * 6;
          ring.scale.setScalar(1 + ft * 2.5);
        } else {
          v.meteorMesh.visible = false;
          const et = (t - 0.35) / 0.65;
          ring.scale.setScalar(0.8 + et * v.scale);
          (ring.material as THREE.MeshBasicMaterial).opacity = (1 - et) * 0.92;
        }
      } else {
        const mesh = v.group as THREE.Mesh;
        const ease = 1 - Math.pow(1 - t, 3);
        mesh.scale.setScalar(0.5 + ease * v.scale);
        (mesh.material as THREE.MeshBasicMaterial).opacity = (1 - t) * 0.88;
      }

      if (t >= 1) {
        this.vfxGroup.remove(v.group);
        this.activeVfx.splice(i, 1);
      }
    }
  }

  private updateCitizensAndHeroes(dt: number): void {
    let civIdx = 0;
    let shadowIdx = 0;
    let auraIdx = 0;

    for (const p of this.sim.people) {
      if (!p.alive) continue;
      const gy = this.sim.terrain.surfaceHeightAt(p.x, p.z);
      const isMoving =
        p.id === this.sim.controlledHeroId
          ? Math.hypot(this.virtualMove.x, this.virtualMove.z) > 0.05 ||
            this.keysHeld.size > 0
          : p.action !== 'rest' &&
            p.action !== 'social' &&
            Math.hypot(p.targetX - p.x, p.targetZ - p.z) > 0.4;
      const swing = isMoving ? Math.sin(p.walkPhase) * 0.56 : 0;
      const bob = isMoving ? Math.abs(Math.sin(p.walkPhase)) * 0.055 : 0;

      if ((p.isCustomHero || p.isIconic) && p.customAppearance) {
        let hg = this.heroFigures.get(p.id);
        if (!hg) {
          hg = createMhaCharacterFigure(p, this.modelRes);
          this.heroGroup.add(hg);
          this.heroFigures.set(p.id, hg);
        }
        hg.position.set(p.x, gy, p.z);
        hg.rotation.y = p.facing;

        const lunge = Math.max(0, p.lungeTimer ?? 0);
        const bodyRoot = hg.getObjectByName('bodyRoot');
        if (bodyRoot) {
          bodyRoot.position.y = bob + lunge * 1.15;
          bodyRoot.rotation.x = lunge * 1.35;
        }

        const leftLeg = hg.getObjectByName('leftLeg');
        const rightLeg = hg.getObjectByName('rightLeg');
        const leftArm = hg.getObjectByName('leftArm');
        const rightArm = hg.getObjectByName('rightArm');
        if (leftLeg) leftLeg.rotation.x = swing;
        if (rightLeg) rightLeg.rotation.x = -swing;
        if (leftArm) leftArm.rotation.x = lunge > 0.05 ? -1.4 : -swing * 0.85;
        if (rightArm) rightArm.rotation.x = lunge > 0.05 ? -2.2 : swing * 0.85;

        const halo = hg.getObjectByName('quirkHalo');
        if (halo) {
          halo.rotation.z += dt * (lunge > 0 ? 5.2 : 1.1);
          const shieldScale = (p.shieldTimer ?? 0) > 0 ? 1.55 : p.id === this.sim.controlledHeroId ? 1.32 : 1.0;
          halo.scale.setScalar(shieldScale);
        }
        continue;
      }

      if (civIdx >= this.maxCivInstances) continue;
      const h = hashId(p.id);
      const s = p.age < 13 ? 0.72 : p.role === 'leader' ? 1.06 : 0.96 + ((h % 9) * 0.014);
      const yaw = p.facing;
      const sinY = Math.sin(yaw);
      const cosY = Math.cos(yaw);

      // Base facing quaternion
      _euler.set(0, yaw, 0);
      _quat.setFromEuler(_euler);
      _scale.set(s, s, s);

      // 1. Torso
      _pos.set(p.x, gy + (0.76 + bob) * s, p.z);
      _mat4.compose(_pos, _quat, _scale);
      this.civTorsoInst.setMatrixAt(civIdx, _mat4);

      // 2. Head (with painted eyes/mouth facing forward!)
      _pos.set(p.x, gy + (1.18 + bob) * s, p.z);
      _mat4.compose(_pos, _quat, _scale);
      this.civHeadInst.setMatrixAt(civIdx, _mat4);

      // 3. Sculpted Hair Cap
      _pos.set(p.x, gy + (1.33 + bob) * s, p.z);
      _mat4.compose(_pos, _quat, _scale);
      this.civHairInst.setMatrixAt(civIdx, _mat4);

      // Helper to compose articulated limbs with local side offset & X-axis walk swing
      const placeLimb = (
        inst: THREE.InstancedMesh,
        localX: number,
        localY: number,
        swingX: number
      ) => {
        const wx = p.x + localX * cosY * s;
        const wz = p.z - localX * sinY * s;
        _offset.set(wx, gy + (localY + bob) * s, wz);
        _euler.set(swingX, 0, 0);
        _quat2.setFromEuler(_euler);
        _quat2.premultiply(_quat);
        _mat4.compose(_offset, _quat2, _scale);
        inst.setMatrixAt(civIdx, _mat4);
      };

      placeLimb(this.civLeftLegInst, -0.09, 0.52, swing);
      placeLimb(this.civRightLegInst, 0.09, 0.52, -swing);
      placeLimb(this.civLeftArmInst, -0.24, 0.96, -swing * 0.85);
      placeLimb(this.civRightArmInst, 0.24, 0.96, swing * 0.85);

      // Diverse everyday civilian skin, hair, casual clothing & pants colors!
      _color.set(CIV_SKIN_PALETTE[h % CIV_SKIN_PALETTE.length]);
      this.civHeadInst.setColorAt(civIdx, _color);

      const hairHex =
        p.age >= 60 ? '#d1d5db' : CIV_HAIR_PALETTE[(h >>> 4) % CIV_HAIR_PALETTE.length];
      _color.set(hairHex);
      this.civHairInst.setColorAt(civIdx, _color);

      const shirtHex =
        p.role === 'villain'
          ? '#3b1d2e'
          : CIV_SHIRT_PALETTE[(h >>> 8) % CIV_SHIRT_PALETTE.length];
      _color.set(shirtHex);
      this.civTorsoInst.setColorAt(civIdx, _color);
      this.civLeftArmInst.setColorAt(civIdx, _color);
      this.civRightArmInst.setColorAt(civIdx, _color);

      const pantsHex =
        p.gender === 'F' && (h & 3) === 0
          ? shirtHex // matching casual dress!
          : CIV_PANTS_PALETTE[(h >>> 12) % CIV_PANTS_PALETTE.length];
      _color.set(pantsHex);
      this.civLeftLegInst.setColorAt(civIdx, _color);
      this.civRightLegInst.setColorAt(civIdx, _color);

      civIdx++;

      if (shadowIdx < this.maxCivInstances) {
        _pos.set(p.x, gy + 0.03, p.z);
        _euler.set(0, 0, 0);
        _quat.setFromEuler(_euler);
        _mat4.compose(_pos, _quat, _scale);
        this.citizenShadowInst.setMatrixAt(shadowIdx++, _mat4);
      }

      if (p.quirk && (p.role === 'hero' || p.role === 'villain') && auraIdx < this.maxCivInstances) {
        _pos.set(p.x, gy + 0.05, p.z);
        _euler.set(0, 0, 0);
        _quat.setFromEuler(_euler);
        _mat4.compose(_pos, _quat, _scale);
        this.auraInst.setMatrixAt(auraIdx, _mat4);
        _color.set(p.quirk.color);
        this.auraInst.setColorAt(auraIdx, _color);
        auraIdx++;
      }
    }

    const civMeshes = [
      this.civHeadInst,
      this.civHairInst,
      this.civTorsoInst,
      this.civLeftLegInst,
      this.civRightLegInst,
      this.civLeftArmInst,
      this.civRightArmInst,
    ];
    for (const m of civMeshes) {
      m.count = civIdx;
      m.instanceMatrix.needsUpdate = true;
      if (m.instanceColor) m.instanceColor.needsUpdate = true;
    }

    this.citizenShadowInst.count = shadowIdx;
    this.citizenShadowInst.instanceMatrix.needsUpdate = true;
    this.auraInst.count = auraIdx;
    this.auraInst.instanceMatrix.needsUpdate = true;
    if (this.auraInst.instanceColor) this.auraInst.instanceColor.needsUpdate = true;
  }

  private updateBuildingsAndBanners(dt: number): void {
    for (const b of this.sim.buildings) {
      const m = this.buildingMeshes.get(b.id);
      if (!m) continue;
      if (b.ageAnim < 1) {
        b.ageAnim = Math.min(1, b.ageAnim + dt * 2.2);
        const t = b.ageAnim;
        const ease = 1 - Math.pow(1 - t, 3);
        m.scale.set(b.scale * Math.min(1, t * 1.15), Math.max(0.05, b.scale * ease), b.scale * Math.min(1, t * 1.15));
      }
      updateBuildingDamageVisuals(m, b, this.simElapsed);
    }

    for (const [id, bg] of this.bannerMeshes) {
      const flag = bg.getObjectByName('flag');
      if (flag) {
        flag.rotation.y = Math.sin(this.simElapsed * 2.8 + id.length) * 0.16;
      }
    }
  }

  private updateDirectControl(dt: number): void {
    if (!this.sim.controlledHeroId) return;
    let inX = this.virtualMove.x;
    let inZ = this.virtualMove.z;
    if (this.keysHeld.has('KeyW') || this.keysHeld.has('ArrowUp')) inZ -= 1;
    if (this.keysHeld.has('KeyS') || this.keysHeld.has('ArrowDown')) inZ += 1;
    if (this.keysHeld.has('KeyA') || this.keysHeld.has('ArrowLeft')) inX -= 1;
    if (this.keysHeld.has('KeyD') || this.keysHeld.has('ArrowRight')) inX += 1;

    if (Math.hypot(inX, inZ) > 0.04) {
      // Transform input relative to camera's horizontal XZ viewing direction!
      const fwdX = this.controls.target.x - this.camera.position.x;
      const fwdZ = this.controls.target.z - this.camera.position.z;
      const fLen = Math.hypot(fwdX, fwdZ) || 1;
      const fx = fwdX / fLen;
      const fz = fwdZ / fLen;
      const rx = -fz;
      const rz = fx;
      // inZ < 0 is forward ("W" / Up), inX > 0 is right ("D" / Right)
      const wx = rx * inX + fx * -inZ;
      const wz = rz * inX + fz * -inZ;
      this.sim.moveControlledHero(wx, wz, dt);
    }
  }

  private updateSelectionAndCamera(dt: number): void {
    const trackedId = this.sim.controlledHeroId || this.followPersonId;
    if (trackedId) {
      const fp = this.sim.getPersonById(trackedId);
      if (fp && fp.alive) {
        const gy = this.sim.terrain.surfaceHeightAt(fp.x, fp.z);
        const dampRate = this.sim.controlledHeroId ? 7.5 : 4.5;
        const prevX = this.controls.target.x;
        const prevZ = this.controls.target.z;
        this.controls.target.x = THREE.MathUtils.damp(this.controls.target.x, fp.x, dampRate, dt);
        this.controls.target.y = THREE.MathUtils.damp(this.controls.target.y, gy + 1.15, dampRate, dt);
        this.controls.target.z = THREE.MathUtils.damp(this.controls.target.z, fp.z, dampRate, dt);
        if (this.sim.controlledHeroId) {
          // Shift camera along with controlled hero so chase-cam stays at player's chosen orbit angle!
          this.camera.position.x += this.controls.target.x - prevX;
          this.camera.position.z += this.controls.target.z - prevZ;
        }
      } else {
        if (this.followPersonId === trackedId) this.followPersonId = null;
      }
    }

    if (this.selectedTarget?.kind === 'person') {
      const sp = this.sim.getPersonById(this.selectedTarget.id);
      if (sp && sp.alive) {
        const gy = this.sim.terrain.surfaceHeightAt(sp.x, sp.z);
        this.selectRing.visible = true;
        this.selectRing.position.set(sp.x, gy + 0.12, sp.z);
        const s = sp.isCustomHero || sp.isIconic ? 1.35 : 0.85;
        this.selectRing.scale.setScalar(s + Math.sin(this.simElapsed * 4.2) * 0.06);
      } else {
        this.selectRing.visible = false;
      }
    } else if (this.selectedTarget?.kind === 'settlement') {
      const ss = this.sim.getSettlementById(this.selectedTarget.id);
      if (ss) {
        const gy = this.sim.terrain.surfaceHeightAt(ss.x, ss.z);
        this.selectRing.visible = true;
        this.selectRing.position.set(ss.x, gy + 0.18, ss.z);
        this.selectRing.scale.setScalar(5.8);
      } else {
        this.selectRing.visible = false;
      }
    } else {
      this.selectRing.visible = false;
    }

    if (this.shakeIntensity > 0.02) {
      this.camera.position.x += (Math.random() - 0.5) * this.shakeIntensity;
      this.camera.position.y += (Math.random() - 0.5) * this.shakeIntensity * 0.6;
      this.shakeIntensity = Math.max(0, this.shakeIntensity - dt * 3.8);
    }

    this.controls.update();
  }

  private tick = (): void => {
    if (this.disposed) return;
    const rawDt = this.clock.getDelta();
    const dt = Math.min(rawDt, 0.08);
    this.simElapsed += dt;
    this.waterUniforms.uTime.value = this.simElapsed;

    this.updateDirectControl(dt);

    if (this.simSpeed > 0) {
      const baseYearsPerSec = 0.15;
      this.sim.step(dt * baseYearsPerSec * this.simSpeed, true);
    }

    const vfxList = this.sim.consumeVfx();
    for (const ev of vfxList) this.spawnVfx(ev);

    if (
      this.bannerMeshes.size !== this.sim.settlements.length ||
      this.buildingMeshes.size !== this.sim.buildings.length ||
      this.lastTerrainRef !== this.sim.terrain ||
      this.lastTerrainVersion !== this.sim.terrain.terrainVersion
    ) {
      this.syncWorldMeshes();
    }

    for (const c of this.clouds) {
      c.position.x += dt * (c.userData.speed as number);
      if (c.position.x > 140) c.position.x = -140;
    }

    this.updateTraffic(dt);
    this.updateCitizensAndHeroes(dt);
    this.updateBuildingsAndBanners(dt);
    this.updateVfx(dt);
    this.updateSelectionAndCamera(dt);

    this.snapshotTimer += dt;
    if (this.snapshotTimer >= 0.28) {
      this.snapshotTimer = 0;
      this.onSnapshot?.();
    }

    this.renderer.render(this.scene, this.camera);

    if (this.isSoftwareGl) {
      this.afterDraw(this.tick);
    } else {
      this.frameId = requestAnimationFrame(this.tick);
    }
  };

  private afterDraw(cb: () => void): void {
    const gl = this.renderer.getContext() as WebGL2RenderingContext;
    const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    gl.flush();
    const poll = () => {
      if (this.disposed) {
        if (sync) gl.deleteSync(sync);
        return;
      }
      const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
      if (state === gl.UNSIGNALED) {
        this.frameId = window.setTimeout(poll, 5);
      } else {
        if (sync) gl.deleteSync(sync);
        this.frameId = window.setTimeout(cb, 80);
      }
    };
    this.frameId = window.setTimeout(poll, 5);
  }

  private getTerrainIntersection(clientX: number, clientY: number): THREE.Vector3 | null {
    const rect = this.renderer.domElement.getBoundingClientRect();
    _ndc.x = ((clientX - rect.left) / rect.width) * 2 - 1;
    _ndc.y = -((clientY - rect.top) / rect.height) * 2 + 1;
    _raycaster.setFromCamera(_ndc, this.camera);
    if (this.activeTool === 'reclaim') {
      const seaHits = _raycaster.intersectObject(this.oceanMesh, false);
      if (seaHits.length > 0) return seaHits[0].point;
    }
    const hits = _raycaster.intersectObject(this.terrainMesh, false);
    if (hits.length > 0) return hits[0].point;
    return null;
  }

  private handlePointerDown = (e: PointerEvent): void => {
    this.pointerDownPos = { x: e.clientX, y: e.clientY };
  };

  private handlePointerMove = (e: PointerEvent): void => {
    if (this.activeTool === 'inspect') {
      this.cursorRing.visible = false;
      return;
    }
    const now = performance.now();
    if (now - this.lastHoverRaycast < 45) return;
    this.lastHoverRaycast = now;

    const pt = this.getTerrainIntersection(e.clientX, e.clientY);
    if (pt && (this.activeTool === 'reclaim' || pt.y > WATER_LEVEL)) {
      this.cursorVisible = true;
      this.cursorRing.visible = true;
      this.cursorRing.position.set(pt.x, Math.max(WATER_LEVEL + 0.16, pt.y + 0.16), pt.z);
    } else {
      this.cursorVisible = false;
      this.cursorRing.visible = false;
    }
  };

  private handlePointerUp = (e: PointerEvent): void => {
    const moved = Math.hypot(e.clientX - this.pointerDownPos.x, e.clientY - this.pointerDownPos.y);
    if (moved > 6) return;

    const pt = this.getTerrainIntersection(e.clientX, e.clientY);
    if (!pt) return;

    if (this.activeTool !== 'inspect') {
      this.callbacks.onToolApplied(this.activeTool, pt.x, pt.z);
      return;
    }

    let bestPersonId: string | null = null;
    let bestDist = 4.8;
    for (const p of this.sim.people) {
      if (!p.alive) continue;
      const d = Math.hypot(p.x - pt.x, p.z - pt.z);
      const reach = p.isCustomHero || p.isIconic ? 4.4 : 2.2;
      if (d < reach && d < bestDist) {
        bestDist = d;
        bestPersonId = p.id;
      }
    }
    if (bestPersonId) {
      this.callbacks.onSelect({ kind: 'person', id: bestPersonId });
      return;
    }

    let bestSettlementId: string | null = null;
    let bestSDist = 13.0;
    for (const s of this.sim.settlements) {
      const d = Math.hypot(s.x - pt.x, s.z - pt.z);
      if (d < bestSDist) {
        bestSDist = d;
        bestSettlementId = s.id;
      }
    }
    if (bestSettlementId) {
      this.callbacks.onSelect({ kind: 'settlement', id: bestSettlementId });
    } else {
      this.callbacks.onSelect(null);
    }
  };

  private handleKeyDown = (e: KeyboardEvent): void => {
    if (!this.sim.controlledHeroId) return;
    if (e.target instanceof HTMLInputElement || e.target instanceof HTMLSelectElement) return;
    if (
      e.code === 'KeyW' ||
      e.code === 'KeyA' ||
      e.code === 'KeyS' ||
      e.code === 'KeyD' ||
      e.code === 'ArrowUp' ||
      e.code === 'ArrowDown' ||
      e.code === 'ArrowLeft' ||
      e.code === 'ArrowRight'
    ) {
      this.keysHeld.add(e.code);
    } else if (e.code === 'Space') {
      e.preventDefault();
      this.sim.triggerControlledHeroAttack();
    }
  };

  private handleKeyUp = (e: KeyboardEvent): void => {
    this.keysHeld.delete(e.code);
  };

  private handleResize = (): void => {
    if (this.disposed) return;
    const width = this.container.clientWidth || window.innerWidth;
    const height = this.container.clientHeight || window.innerHeight;
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(width, height);
    this.renderer.setPixelRatio(
      this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2)
    );
  };

  dispose(): void {
    this.disposed = true;
    cancelAnimationFrame(this.frameId);
    window.clearTimeout(this.frameId);
    window.removeEventListener('resize', this.handleResize);
    window.removeEventListener('keydown', this.handleKeyDown);
    window.removeEventListener('keyup', this.handleKeyUp);
    this.renderer.domElement.removeEventListener('pointerdown', this.handlePointerDown);
    this.renderer.domElement.removeEventListener('pointermove', this.handlePointerMove);
    this.renderer.domElement.removeEventListener('pointerup', this.handlePointerUp);
    this.controls.dispose();
    this.renderer.dispose();
    if (this.renderer.domElement.parentNode === this.container) {
      this.container.removeChild(this.renderer.domElement);
    }
  }
}
