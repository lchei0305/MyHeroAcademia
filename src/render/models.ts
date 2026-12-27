import * as THREE from 'three';
import { FACTIONS } from '../sim/constants';
import type { Building, FactionId, Person } from '../sim/types';
import { getCustomFaceTexture, getIconicFaceTexture } from './humanoidFaces';

export interface ModelResources {
  shadowTex: THREE.CanvasTexture;
  officeMat: THREE.MeshStandardMaterial;
  residentialMat: THREE.MeshStandardMaterial;
  industrialMat: THREE.MeshStandardMaterial;
  uaGlassMat: THREE.MeshStandardMaterial;
  uaSignTex: THREE.CanvasTexture;
  hosuSignTex: THREE.CanvasTexture;
  kaminoSignTex: THREE.CanvasTexture;
}

const matCache = new Map<string, THREE.MeshStandardMaterial>();
const awningTexCache = new Map<string, THREE.CanvasTexture>();

function pbrMat(
  color: string | number,
  roughness = 0.8,
  metalness = 0.06,
  emissive?: string | number,
  emissiveIntensity = 0,
  flatShading = false
): THREE.MeshStandardMaterial {
  const key = `${color}_${roughness}_${metalness}_${emissive ?? ''}_${emissiveIntensity}_${flatShading ? 1 : 0}`;
  let m = matCache.get(key);
  if (!m) {
    m = new THREE.MeshStandardMaterial({
      color,
      roughness,
      metalness,
      flatShading,
      emissive: emissive !== undefined ? new THREE.Color(emissive) : new THREE.Color(0x000000),
      emissiveIntensity,
    });
    matCache.set(key, m);
  }
  return m;
}

// Striped shopfront awning canvas texture (orange/white, teal/white, red/white like the "塵世" street!)
function getStripedAwningTex(stripeColor: string): THREE.CanvasTexture {
  let tex = awningTexCache.get(stripeColor);
  if (!tex) {
    const c = document.createElement('canvas');
    c.width = 128;
    c.height = 64;
    const ctx = c.getContext('2d')!;
    for (let i = 0; i < 8; i++) {
      ctx.fillStyle = i % 2 === 0 ? stripeColor : '#f8fafc';
      ctx.fillRect(i * 16, 0, 16, 64);
    }
    ctx.fillStyle = 'rgba(0,0,0,0.12)';
    ctx.fillRect(0, 52, 128, 12);
    tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.needsUpdate = true;
    awningTexCache.set(stripeColor, tex);
  }
  return tex;
}

// Cozy Faceted Low-Poly Neighborhoods + MHA Iconic Landmarks (Varied scale & warm charm — NOT just skyscrapers!)
export function createBuildingMesh(b: Building, res: ModelResources): THREE.Group {
  const g = new THREE.Group();
  const hash = Math.abs(Math.floor(b.x * 13 + b.z * 29));

  const concrete = pbrMat('#dde3ea', 0.84, 0.04);
  const concreteDark = pbrMat('#555f6d', 0.84, 0.06);
  const travertine = pbrMat('#ede5d6', 0.84, 0.03, undefined, 0, true);
  const steelDark = pbrMat('#1a212b', 0.36, 0.78);
  const steelLight = pbrMat('#9aa6b5', 0.3, 0.75);
  const asphalt = pbrMat('#1d2229', 0.92, 0.04);
  const roofTerracotta = pbrMat('#b85d43', 0.82, 0.04, undefined, 0, true);
  const roofSlate = pbrMat('#334155', 0.78, 0.08, undefined, 0, true);
  const woodTrim = pbrMat('#7c5236', 0.86, 0.03, undefined, 0, true);

  const shadowSize =
    b.type === 'ua_campus'
      ? 21
      : b.type === 'usj_dome'
      ? 16
      : b.type === 'tartarus'
      ? 18
      : b.type === 'hosu_tower'
      ? 13
      : b.type === 'kamino_vault'
      ? 14
      : b.type === 'park'
      ? 8.5
      : 6.4;
  const shadow = new THREE.Mesh(
    new THREE.PlaneGeometry(shadowSize, shadowSize).rotateX(-Math.PI / 2),
    new THREE.MeshBasicMaterial({
      map: res.shadowTex,
      transparent: true,
      opacity: 0.48,
      depthWrite: false,
    })
  );
  shadow.position.y = 0.03;
  g.add(shadow);

  // Structural container so damaged/ruined/rebuilding states can tilt, collapse & rise smoothly!
  const root = g;
  const intactRoot = new THREE.Group();
  intactRoot.name = 'intactRoot';
  root.add(intactRoot);
  const struct = intactRoot;
  // Shadow footprint radius for damage/scaffold overlays
  root.userData.footprint = Math.max(3.6, shadowSize * 0.56);
  root.userData.lastDamageState = 'intact';

  // Alias local g to intactRoot for all structural building geometry below
  {
    const g = struct;
  if (b.type === 'ua_campus') {
    // Sleek, human-scale U.A. High Campus (iconic H-shape + skybridge, proportioned harmoniously with town!)
    const terrace = new THREE.Mesh(new THREE.BoxGeometry(14.2, 0.36, 9.6), travertine);
    terrace.position.y = 0.18;
    terrace.receiveShadow = true;
    terrace.castShadow = true;
    g.add(terrace);

    const steps = new THREE.Mesh(new THREE.BoxGeometry(5.6, 0.24, 1.3), concrete);
    steps.position.set(0, 0.12, 5.3);
    steps.receiveShadow = true;
    g.add(steps);

    const towerCoords: Array<[number, number, number]> = [
      [-4.4, -2.05, 8.8],
      [-4.4, 2.05, 7.4],
      [4.4, -2.05, 8.8],
      [4.4, 2.05, 7.4],
    ];
    for (const [tx, tz, th] of towerCoords) {
      const tower = new THREE.Mesh(new THREE.BoxGeometry(3.2, th, 2.9), res.uaGlassMat);
      tower.position.set(tx, 0.36 + th / 2, tz);
      tower.castShadow = true;
      tower.receiveShadow = true;
      g.add(tower);

      const trim = new THREE.Mesh(new THREE.BoxGeometry(3.45, 0.32, 3.15), travertine);
      trim.position.set(tx, 0.36 + th + 0.16, tz);
      g.add(trim);

      const capRoof = new THREE.Mesh(new THREE.ConeGeometry(2.45, 1.05, 4), roofSlate);
      capRoof.rotation.y = Math.PI / 4;
      capRoof.position.set(tx, 0.36 + th + 0.84, tz);
      capRoof.castShadow = true;
      g.add(capRoof);
    }

    const leftLink = new THREE.Mesh(new THREE.BoxGeometry(2.3, 5.8, 2.2), res.uaGlassMat);
    leftLink.position.set(-4.4, 3.26, 0);
    leftLink.castShadow = true;
    g.add(leftLink);

    const rightLink = new THREE.Mesh(new THREE.BoxGeometry(2.3, 5.8, 2.2), res.uaGlassMat);
    rightLink.position.set(4.4, 3.26, 0);
    rightLink.castShadow = true;
    g.add(rightLink);

    const centerBridge = new THREE.Mesh(new THREE.BoxGeometry(6.8, 3.4, 2.45), res.uaGlassMat);
    centerBridge.position.set(0, 5.2, 0);
    centerBridge.castShadow = true;
    g.add(centerBridge);

    const bridgeRoof = new THREE.Mesh(new THREE.BoxGeometry(7.1, 0.32, 2.75), roofSlate);
    bridgeRoof.position.set(0, 7.05, 0);
    g.add(bridgeRoof);

    const signPlate = new THREE.Mesh(
      new THREE.BoxGeometry(4.6, 1.55, 0.22),
      new THREE.MeshStandardMaterial({ map: res.uaSignTex, roughness: 0.28, metalness: 0.45 })
    );
    signPlate.position.set(0, 5.25, 1.32);
    g.add(signPlate);

    for (const gx of [-3.1, 3.1]) {
      const pillar = new THREE.Mesh(new THREE.BoxGeometry(0.75, 2.4, 0.75), concreteDark);
      pillar.position.set(gx, 1.2, 5.85);
      pillar.castShadow = true;
      g.add(pillar);
      // Sakura planter beside front gate
      const planter = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.42, 0.9), woodTrim);
      planter.position.set(gx * 1.48, 0.21, 5.7);
      g.add(planter);
      const bush = new THREE.Mesh(
        new THREE.IcosahedronGeometry(0.55, 0),
        pbrMat('#f6b4c8', 0.82, 0.02, undefined, 0, true)
      );
      bush.position.set(gx * 1.48, 0.78, 5.7);
      g.add(bush);
    }
    const gateBeam = new THREE.Mesh(new THREE.BoxGeometry(7.0, 0.32, 0.42), steelDark);
    gateBeam.position.set(0, 2.35, 5.85);
    g.add(gateBeam);
  } else if (b.type === 'usj_dome') {
    const apron = new THREE.Mesh(new THREE.CylinderGeometry(6.8, 7.2, 0.55, 24), concrete);
    apron.position.y = 0.275;
    apron.receiveShadow = true;
    g.add(apron);

    const baseWall = new THREE.Mesh(new THREE.CylinderGeometry(6.1, 6.3, 2.8, 24), concreteDark);
    baseWall.position.y = 1.95;
    baseWall.castShadow = true;
    baseWall.receiveShadow = true;
    g.add(baseWall);

    const domeGlassMat = new THREE.MeshPhysicalMaterial({
      color: '#2c6896',
      roughness: 0.14,
      metalness: 0.24,
      clearcoat: 0.9,
      transparent: true,
      opacity: 0.84,
      flatShading: true,
    });
    const dome = new THREE.Mesh(
      new THREE.SphereGeometry(6.05, 16, 10, 0, Math.PI * 2, 0, Math.PI * 0.52),
      domeGlassMat
    );
    dome.position.y = 3.25;
    dome.castShadow = true;
    g.add(dome);

    for (let i = 0; i < 6; i++) {
      const rib = new THREE.Mesh(new THREE.TorusGeometry(6.1, 0.14, 6, 22, Math.PI), steelDark);
      rib.position.y = 3.25;
      rib.rotation.y = (i * Math.PI) / 6;
      g.add(rib);
    }
    const oculusRing = new THREE.Mesh(new THREE.TorusGeometry(1.85, 0.2, 8, 20), steelLight);
    oculusRing.rotation.x = Math.PI / 2;
    oculusRing.position.y = 9.05;
    g.add(oculusRing);

    const entry = new THREE.Mesh(new THREE.BoxGeometry(3.4, 2.5, 2.0), concrete);
    entry.position.set(0, 1.8, 6.1);
    entry.castShadow = true;
    g.add(entry);
  } else if (b.type === 'hosu_tower') {
    // Stylish Mid-Rise Hero Agency Headquarters (~10.5u tall instead of 34u skyscraper!)
    const podium = new THREE.Mesh(
      new THREE.BoxGeometry(6.4, 2.8, 6.4),
      pbrMat('#d6c7b2', 0.84, 0.04, undefined, 0, true)
    );
    podium.position.y = 1.4;
    podium.castShadow = true;
    podium.receiveShadow = true;
    g.add(podium);

    // Podium rooftop garden trim
    const ledge = new THREE.Mesh(new THREE.BoxGeometry(6.65, 0.28, 6.65), roofTerracotta);
    ledge.position.y = 2.94;
    g.add(ledge);

    const midTier = new THREE.Mesh(
      new THREE.BoxGeometry(4.6, 4.2, 4.6),
      pbrMat('#e6dfd3', 0.82, 0.04, undefined, 0, true)
    );
    midTier.position.y = 5.1;
    midTier.castShadow = true;
    midTier.receiveShadow = true;
    g.add(midTier);

    // Warm lit windows on all 4 facades
    for (const fy of [4.1, 5.9]) {
      for (const wx of [-1.2, 0, 1.2]) {
        const winF = new THREE.Mesh(
          new THREE.BoxGeometry(0.72, 0.95, 0.12),
          pbrMat('#1e293b', 0.18, 0.25, '#ffd796', 0.65)
        );
        winF.position.set(wx, fy, 2.32);
        g.add(winF);
        const winB = winF.clone();
        winB.position.z = -2.32;
        g.add(winB);
      }
    }

    // Stepped pitched slate roof + compact Hero Beacon Spire
    const hipRoof = new THREE.Mesh(new THREE.ConeGeometry(3.75, 2.1, 4), roofSlate);
    hipRoof.rotation.y = Math.PI / 4;
    hipRoof.position.y = 8.25;
    hipRoof.castShadow = true;
    g.add(hipRoof);

    const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.16, 1.8, 8), steelLight);
    mast.position.set(0, 9.9, 0);
    g.add(mast);

    const beacon = new THREE.Mesh(
      new THREE.SphereGeometry(0.24, 8, 8),
      pbrMat('#f97316', 0.22, 0.1, '#f97316', 2.4)
    );
    beacon.position.set(0, 10.85, 0);
    g.add(beacon);

    const sign = new THREE.Mesh(
      new THREE.BoxGeometry(4.0, 1.3, 0.22),
      new THREE.MeshStandardMaterial({ map: res.hosuSignTex, roughness: 0.3, metalness: 0.42 })
    );
    sign.position.set(0, 2.15, 3.26);
    g.add(sign);
  } else if (b.type === 'kamino_vault') {
    const pad = new THREE.Mesh(new THREE.BoxGeometry(12.2, 0.4, 9.2), asphalt);
    pad.position.y = 0.2;
    pad.receiveShadow = true;
    g.add(pad);

    const hall = new THREE.Mesh(new THREE.BoxGeometry(8.2, 6.8, 6.2), res.industrialMat);
    hall.position.set(-1.1, 3.8, 0);
    hall.castShadow = true;
    hall.receiveShadow = true;
    g.add(hall);

    const roof = new THREE.Mesh(new THREE.BoxGeometry(8.6, 0.4, 6.6), steelDark);
    roof.position.set(-1.1, 7.4, 0);
    g.add(roof);

    for (const sz of [-1.55, 1.45]) {
      const silo = new THREE.Mesh(new THREE.CylinderGeometry(1.15, 1.15, 8.2, 12), steelLight);
      silo.position.set(4.3, 4.5, sz);
      silo.castShadow = true;
      g.add(silo);
      const cap = new THREE.Mesh(
        new THREE.SphereGeometry(1.15, 10, 6, 0, Math.PI * 2, 0, Math.PI / 2),
        steelDark
      );
      cap.position.set(4.3, 8.6, sz);
      g.add(cap);
    }

    const container = new THREE.Mesh(new THREE.BoxGeometry(3.2, 1.5, 1.45), pbrMat('#8f2d22', 0.8, 0.35, undefined, 0, true));
    container.position.set(-2.2, 1.15, 3.7);
    container.rotation.y = 0.1;
    container.castShadow = true;
    g.add(container);

    const sign = new THREE.Mesh(
      new THREE.BoxGeometry(3.8, 1.35, 0.2),
      new THREE.MeshStandardMaterial({ map: res.kaminoSignTex, roughness: 0.42, metalness: 0.4 })
    );
    sign.position.set(-1.1, 5.4, 3.2);
    g.add(sign);
  } else if (b.type === 'tartarus') {
    const caisson = new THREE.Mesh(new THREE.CylinderGeometry(6.8, 8.6, 3.2, 12), concreteDark);
    caisson.position.y = 0.8;
    caisson.receiveShadow = true;
    caisson.castShadow = true;
    g.add(caisson);

    const seawall = new THREE.Mesh(new THREE.CylinderGeometry(6.3, 6.8, 1.6, 12), concrete);
    seawall.position.y = 3.1;
    g.add(seawall);

    const keep = new THREE.Mesh(new THREE.CylinderGeometry(4.4, 5.0, 7.6, 8), res.industrialMat);
    keep.position.y = 7.4;
    keep.castShadow = true;
    keep.receiveShadow = true;
    g.add(keep);

    const upperKeep = new THREE.Mesh(new THREE.CylinderGeometry(2.7, 3.3, 3.4, 8), concreteDark);
    upperKeep.position.y = 12.8;
    upperKeep.castShadow = true;
    g.add(upperKeep);

    const radar = new THREE.Mesh(new THREE.SphereGeometry(1.4, 12, 8), pbrMat('#e2e8f0', 0.5, 0.18, undefined, 0, true));
    radar.position.set(0, 15.2, 0);
    g.add(radar);

    const warningLight = new THREE.Mesh(
      new THREE.SphereGeometry(0.28, 8, 8),
      pbrMat('#ef4444', 0.2, 0.1, '#ef4444', 2.8)
    );
    warningLight.position.set(0, 16.85, 0);
    g.add(warningLight);

    const dirToMainland = Math.atan2(-b.x, -b.z);
    const bridgeGroup = new THREE.Group();
    bridgeGroup.rotation.y = dirToMainland;

    const bridgeLength = 28;
    const deck = new THREE.Mesh(new THREE.BoxGeometry(2.3, 0.38, bridgeLength), asphalt);
    deck.position.set(0, 2.75, bridgeLength / 2 + 4.8);
    deck.castShadow = true;
    deck.receiveShadow = true;
    bridgeGroup.add(deck);

    for (const rx of [-1.08, 1.08]) {
      const rail = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.45, bridgeLength), steelLight);
      rail.position.set(rx, 3.1, bridgeLength / 2 + 4.8);
      bridgeGroup.add(rail);
    }

    const pierZs = [10.5, 18.0, 25.5, 31.0];
    for (let i = 0; i < pierZs.length; i++) {
      const pz = pierZs[i];
      const pier = new THREE.Mesh(new THREE.BoxGeometry(1.85, 4.8, 1.1), concreteDark);
      pier.position.set(0, 0.5, pz);
      bridgeGroup.add(pier);
      if (i === 1 || i === 2) {
        for (const px of [-1.25, 1.25]) {
          const tower = new THREE.Mesh(new THREE.BoxGeometry(0.36, 9.2, 0.44), steelLight);
          tower.position.set(px, 6.8, pz);
          tower.castShadow = true;
          bridgeGroup.add(tower);
        }
        const crossbar = new THREE.Mesh(new THREE.BoxGeometry(2.8, 0.34, 0.44), steelLight);
        crossbar.position.set(0, 10.4, pz);
        bridgeGroup.add(crossbar);
      }
    }
    g.add(bridgeGroup);
  } else if (b.type === 'shop') {
    // Cozy 2-Story Japanese Street Shop / Café with Striped Awning & Warm Glowing Window (just like Screenshot 9!)
    const wallColors = ['#8ec3c3', '#e8c4a6', '#d8d2c3', '#a6c4b0', '#e3b5a4'];
    const stripeColors = ['#d97706', '#0d9488', '#dc2626', '#2563eb'];
    const wallMat = pbrMat(wallColors[hash % wallColors.length], 0.85, 0.02, undefined, 0, true);
    const body = new THREE.Mesh(new THREE.BoxGeometry(3.8, 3.9, 3.1), wallMat);
    body.position.y = 1.95;
    body.castShadow = true;
    body.receiveShadow = true;
    g.add(body);

    // Pitched cozy roof
    const roof = new THREE.Mesh(new THREE.ConeGeometry(2.9, 1.35, 4), hash % 2 === 0 ? roofTerracotta : roofSlate);
    roof.rotation.y = Math.PI / 4;
    roof.position.y = 4.55;
    roof.castShadow = true;
    g.add(roof);

    // Warm lit shopfront display window
    const shopWindow = new THREE.Mesh(
      new THREE.BoxGeometry(2.4, 1.45, 0.14),
      pbrMat('#fef3c7', 0.25, 0.05, '#fde68a', 0.85)
    );
    shopWindow.position.set(-0.3, 1.0, 1.56);
    g.add(shopWindow);

    // Striped angled awning!
    const awningMat = new THREE.MeshStandardMaterial({
      map: getStripedAwningTex(stripeColors[hash % stripeColors.length]),
      roughness: 0.82,
      flatShading: true,
    });
    const awning = new THREE.Mesh(new THREE.BoxGeometry(3.2, 0.12, 1.15), awningMat);
    awning.position.set(-0.15, 2.02, 1.98);
    awning.rotation.x = 0.34;
    awning.castShadow = true;
    g.add(awning);

    // Upper floor cozy windows + flower boxes
    for (const wx of [-0.9, 0.9]) {
      const win = new THREE.Mesh(
        new THREE.BoxGeometry(0.75, 0.85, 0.12),
        pbrMat('#334155', 0.2, 0.2, '#fde68a', 0.4)
      );
      win.position.set(wx, 3.05, 1.56);
      g.add(win);
      const box = new THREE.Mesh(new THREE.BoxGeometry(0.85, 0.2, 0.24), woodTrim);
      box.position.set(wx, 2.58, 1.66);
      g.add(box);
      const greens = new THREE.Mesh(new THREE.IcosahedronGeometry(0.18, 0), pbrMat('#22c55e', 0.8, 0.02, undefined, 0, true));
      greens.position.set(wx, 2.74, 1.68);
      g.add(greens);
    }

    // Wooden street crates / potted shrub outside door
    const crate = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.45, 0.55), woodTrim);
    crate.position.set(1.25, 0.225, 1.85);
    g.add(crate);
    const pot = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.16, 0.32, 6), roofTerracotta);
    pot.position.set(-1.6, 0.16, 1.85);
    g.add(pot);
    const shrub = new THREE.Mesh(new THREE.IcosahedronGeometry(0.32, 0), pbrMat(hash % 2 === 0 ? '#f472b6' : '#4ade80', 0.82, 0.02, undefined, 0, true));
    shrub.position.set(-1.6, 0.52, 1.85);
    g.add(shrub);
  } else if (b.type === 'apartment') {
    // Warm 2-3 Story Cozy Terracotta / Pastel Neighborhood Townhouse Apartment
    const aptColors = ['#c9826b', '#d9b99b', '#8ea8b5', '#b99c8b', '#c6a58d'];
    const aptH = 4.5 + (hash % 2) * 1.25;
    const body = new THREE.Mesh(
      new THREE.BoxGeometry(4.1, aptH, 3.3),
      pbrMat(aptColors[hash % aptColors.length], 0.84, 0.04, undefined, 0, true)
    );
    body.position.y = aptH / 2;
    body.castShadow = true;
    body.receiveShadow = true;
    g.add(body);

    const roof = new THREE.Mesh(
      new THREE.ConeGeometry(3.25, 1.25, 4),
      hash % 2 === 0 ? roofTerracotta : roofSlate
    );
    roof.rotation.y = Math.PI / 4;
    roof.position.y = aptH + 0.62;
    roof.castShadow = true;
    g.add(roof);

    // Warm glowing recessed windows + balconies with flower boxes
    const floors = aptH > 5.2 ? 3 : 2;
    for (let fl = 0; fl < floors; fl++) {
      const fy = 1.05 + fl * 1.65;
      for (const wx of [-1.1, 0, 1.1]) {
        const win = new THREE.Mesh(
          new THREE.BoxGeometry(0.68, 0.9, 0.12),
          pbrMat('#293548', 0.18, 0.15, '#ffd796', 0.65)
        );
        win.position.set(wx, fy, 1.66);
        g.add(win);
      }
      if (fl > 0) {
        const balcony = new THREE.Mesh(new THREE.BoxGeometry(3.5, 0.12, 0.48), concrete);
        balcony.position.set(0, fy - 0.52, 1.84);
        g.add(balcony);
        const rail = new THREE.Mesh(new THREE.BoxGeometry(3.5, 0.3, 0.06), woodTrim);
        rail.position.set(0, fy - 0.32, 2.04);
        g.add(rail);
      }
    }
  } else if (b.type === 'park') {
    // Cozy Community Sakura Park / Plaza with faceted cherry blossom tree, benches & warm streetlamp!
    const lawn = new THREE.Mesh(new THREE.BoxGeometry(6.2, 0.16, 5.4), pbrMat('#5d8c4d', 0.92, 0.02, undefined, 0, true));
    lawn.position.y = 0.08;
    lawn.receiveShadow = true;
    g.add(lawn);

    const path = new THREE.Mesh(new THREE.BoxGeometry(1.8, 0.19, 5.45), pbrMat('#cbd5e1', 0.88, 0.02));
    path.position.y = 0.095;
    path.receiveShadow = true;
    g.add(path);

    // Faceted Sakura Tree (matching Screenshot 9!)
    const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.26, 2.2, 6), woodTrim);
    trunk.position.set(-1.6, 1.1, -0.8);
    trunk.castShadow = true;
    g.add(trunk);
    const blossomMat = pbrMat('#f6b4c8', 0.82, 0.02, undefined, 0, true);
    for (const [bx, by, bz, br] of [
      [-1.6, 2.9, -0.8, 1.25],
      [-2.3, 2.5, -0.5, 0.82],
      [-0.9, 2.6, -1.2, 0.88],
    ]) {
      const puff = new THREE.Mesh(new THREE.IcosahedronGeometry(br, 0), blossomMat);
      puff.position.set(bx, by, bz);
      puff.castShadow = true;
      g.add(puff);
    }

    // Faceted green park tree
    const trunk2 = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.22, 1.8, 6), woodTrim);
    trunk2.position.set(1.8, 0.9, 1.0);
    g.add(trunk2);
    const leaf = new THREE.Mesh(new THREE.IcosahedronGeometry(1.05, 0), pbrMat('#3d8c40', 0.84, 0.02, undefined, 0, true));
    leaf.position.set(1.8, 2.35, 1.0);
    leaf.castShadow = true;
    g.add(leaf);

    // Wooden park bench
    const bench = new THREE.Mesh(new THREE.BoxGeometry(1.3, 0.35, 0.45), woodTrim);
    bench.position.set(1.5, 0.32, -1.2);
    g.add(bench);

    // Warm streetlamp
    const lampPole = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.09, 2.8, 6), steelDark);
    lampPole.position.set(-1.2, 1.4, 1.6);
    g.add(lampPole);
    const bulb = new THREE.Mesh(
      new THREE.IcosahedronGeometry(0.24, 0),
      pbrMat('#fef08a', 0.2, 0.05, '#fde047', 1.9, true)
    );
    bulb.position.set(-1.2, 2.9, 1.6);
    g.add(bulb);
  } else if (b.type === 'shrine') {
    // Traditional Japanese Neighborhood Shrine with Vermilion Torii Gate & Stone Lantern
    const base = new THREE.Mesh(new THREE.BoxGeometry(5.2, 0.32, 4.8), pbrMat('#cbd5e1', 0.88, 0.03, undefined, 0, true));
    base.position.y = 0.16;
    base.receiveShadow = true;
    g.add(base);

    const vermilion = pbrMat('#dc2626', 0.72, 0.05, undefined, 0, true);
    // Torii gate
    for (const tx of [-1.05, 1.05]) {
      const col = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.16, 2.8, 7), vermilion);
      col.position.set(tx, 1.56, 1.7);
      col.castShadow = true;
      g.add(col);
    }
    const topBeam = new THREE.Mesh(new THREE.BoxGeometry(3.1, 0.24, 0.32), vermilion);
    topBeam.position.set(0, 2.95, 1.7);
    g.add(topBeam);
    const subBeam = new THREE.Mesh(new THREE.BoxGeometry(2.5, 0.16, 0.22), vermilion);
    subBeam.position.set(0, 2.45, 1.7);
    g.add(subBeam);

    // Timber shrine sanctuary hall
    const hall = new THREE.Mesh(new THREE.BoxGeometry(2.8, 1.9, 2.2), woodTrim);
    hall.position.set(0, 1.25, -0.75);
    hall.castShadow = true;
    g.add(hall);
    const shrineRoof = new THREE.Mesh(new THREE.ConeGeometry(2.4, 1.15, 4), roofSlate);
    shrineRoof.rotation.y = Math.PI / 4;
    shrineRoof.position.set(0, 2.75, -0.75);
    shrineRoof.castShadow = true;
    g.add(shrineRoof);
  } else if (b.type === 'tent') {
    // Cozy Japanese Street Market Stall / Taiyaki & Ramen Kiosk with Striped Canopy & Paper Lanterns
    const deck = new THREE.Mesh(new THREE.BoxGeometry(3.4, 0.22, 2.8), woodTrim);
    deck.position.y = 0.11;
    deck.receiveShadow = true;
    g.add(deck);

    const counter = new THREE.Mesh(new THREE.BoxGeometry(3.0, 0.95, 1.9), pbrMat('#ede2d0', 0.86, 0.02, undefined, 0, true));
    counter.position.set(0, 0.68, -0.2);
    counter.castShadow = true;
    g.add(counter);

    for (const [px, pz] of [[-1.4, -1.0], [1.4, -1.0], [-1.4, 1.05], [1.4, 1.05]]) {
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.09, 2.35, 6), woodTrim);
      post.position.set(px, 1.28, pz);
      g.add(post);
    }

    const canopyColors = ['#e11d48', '#d97706', '#0284c7', '#16a34a'];
    const canopy = new THREE.Mesh(
      new THREE.BoxGeometry(3.65, 0.16, 2.9),
      new THREE.MeshStandardMaterial({
        map: getStripedAwningTex(canopyColors[hash % canopyColors.length]),
        roughness: 0.8,
        flatShading: true,
      })
    );
    canopy.position.set(0, 2.52, 0);
    canopy.rotation.x = 0.14;
    canopy.castShadow = true;
    g.add(canopy);

    // Glowing warm festival lanterns hanging under front eaves
    for (const lx of [-0.95, 0, 0.95]) {
      const lantern = new THREE.Mesh(
        new THREE.SphereGeometry(0.18, 7, 6),
        pbrMat('#fef08a', 0.25, 0.05, '#fb923c', 1.6, true)
      );
      lantern.position.set(lx, 2.1, 1.18);
      g.add(lantern);
    }
  } else if (b.type === 'hut') {
    // Cozy 2-Story Timber-Framed Japanese Family House (~3.8u tall)
    const wallPalette = ['#efe6d5', '#e4d8c8', '#d4e2d9', '#f0dfd2'];
    const base = new THREE.Mesh(
      new THREE.BoxGeometry(3.2, 2.6, 2.75),
      pbrMat(wallPalette[hash % wallPalette.length], 0.85, 0.02, undefined, 0, true)
    );
    base.position.y = 1.3;
    base.castShadow = true;
    base.receiveShadow = true;
    g.add(base);

    const roof = new THREE.Mesh(new THREE.ConeGeometry(2.55, 1.3, 4), hash % 2 === 0 ? roofTerracotta : roofSlate);
    roof.rotation.y = Math.PI / 4;
    roof.position.y = 3.22;
    roof.castShadow = true;
    g.add(roof);

    const door = new THREE.Mesh(new THREE.BoxGeometry(0.65, 1.15, 0.12), woodTrim);
    door.position.set(-0.6, 0.58, 1.38);
    g.add(door);

    const win = new THREE.Mesh(
      new THREE.BoxGeometry(0.85, 0.72, 0.12),
      pbrMat('#334155', 0.2, 0.15, '#fde68a', 0.6)
    );
    win.position.set(0.65, 1.45, 1.38);
    g.add(win);
  } else if (b.type === 'farm') {
    const turf = new THREE.Mesh(new THREE.BoxGeometry(5.4, 0.16, 4.4), pbrMat('#467a44', 0.92, 0.02, undefined, 0, true));
    turf.position.y = 0.08;
    turf.receiveShadow = true;
    g.add(turf);

    const track = new THREE.Mesh(
      new THREE.RingGeometry(1.55, 2.05, 20).rotateX(-Math.PI / 2),
      pbrMat('#b85d43', 0.88, 0.02)
    );
    track.position.y = 0.17;
    g.add(track);
  } else if (b.type === 'hall') {
    // Traditional Japanese Timber Community Hall (市民會館) with Hipped Tiled Roof & Veranda
    const plinth = new THREE.Mesh(new THREE.BoxGeometry(5.2, 0.42, 4.2), concreteDark);
    plinth.position.y = 0.21;
    plinth.receiveShadow = true;
    g.add(plinth);

    const body = new THREE.Mesh(
      new THREE.BoxGeometry(4.5, 2.85, 3.5),
      pbrMat('#f1e7d5', 0.86, 0.02, undefined, 0, true)
    );
    body.position.y = 1.84;
    body.castShadow = true;
    body.receiveShadow = true;
    g.add(body);

    // Timber wall columns & glowing shoji window panels
    for (const wx of [-1.45, 0, 1.45]) {
      const shoji = new THREE.Mesh(
        new THREE.BoxGeometry(1.05, 1.45, 0.12),
        pbrMat('#fef3c7', 0.3, 0.04, '#fde68a', 0.72)
      );
      shoji.position.set(wx, 1.65, 1.77);
      g.add(shoji);
    }

    const lowerRoof = new THREE.Mesh(new THREE.BoxGeometry(5.35, 0.24, 4.35), roofSlate);
    lowerRoof.position.y = 3.32;
    lowerRoof.castShadow = true;
    g.add(lowerRoof);

    const upperRoof = new THREE.Mesh(new THREE.ConeGeometry(3.45, 1.65, 4), roofSlate);
    upperRoof.rotation.y = Math.PI / 4;
    upperRoof.position.y = 4.24;
    upperRoof.castShadow = true;
    g.add(upperRoof);

    const ridge = new THREE.Mesh(new THREE.BoxGeometry(2.1, 0.22, 0.32), woodTrim);
    ridge.position.y = 5.02;
    g.add(ridge);
  } else if (b.type === 'factory') {
    // Red-Brick Sawtooth Artisan Support Workshop (支援科工坊)
    const brickMat = pbrMat('#a65341', 0.86, 0.05, undefined, 0, true);
    const body = new THREE.Mesh(new THREE.BoxGeometry(4.8, 3.1, 3.8), brickMat);
    body.position.y = 1.55;
    body.castShadow = true;
    body.receiveShadow = true;
    g.add(body);

    // Triple sawtooth pitched roofs
    for (const sx of [-1.45, 0, 1.45]) {
      const pitch = new THREE.Mesh(new THREE.ConeGeometry(1.05, 1.15, 4), roofSlate);
      pitch.rotation.y = Math.PI / 4;
      pitch.scale.set(1.0, 1.0, 2.4);
      pitch.position.set(sx, 3.62, 0);
      pitch.castShadow = true;
      g.add(pitch);
    }

    // Warm workshop windows & arched wooden bay door
    const bayDoor = new THREE.Mesh(new THREE.BoxGeometry(1.45, 1.7, 0.14), woodTrim);
    bayDoor.position.set(-0.9, 0.88, 1.92);
    g.add(bayDoor);
    const shopGlow = new THREE.Mesh(
      new THREE.BoxGeometry(1.5, 1.0, 0.14),
      pbrMat('#fef3c7', 0.2, 0.05, '#fb923c', 0.85)
    );
    shopGlow.position.set(1.1, 1.55, 1.92);
    g.add(shopGlow);

    const stack = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.36, 2.8, 8), pbrMat('#7c3f34', 0.82, 0.12));
    stack.position.set(1.75, 4.4, -1.1);
    stack.castShadow = true;
    g.add(stack);
  } else if (b.type === 'academy') {
    // Cozy 2-Story Hero Dojo & Neighborhood Schoolhouse with Pitched Roof & Clock Cupola
    const base = new THREE.Mesh(new THREE.BoxGeometry(5.4, 0.3, 3.8), concrete);
    base.position.y = 0.15;
    base.receiveShadow = true;
    g.add(base);

    const walls = new THREE.Mesh(
      new THREE.BoxGeometry(5.1, 3.8, 3.4),
      pbrMat('#efe8db', 0.84, 0.03, undefined, 0, true)
    );
    walls.position.y = 2.2;
    walls.castShadow = true;
    walls.receiveShadow = true;
    g.add(walls);

    for (const fy of [1.25, 2.95]) {
      for (const wx of [-1.6, -0.55, 0.55, 1.6]) {
        const w = new THREE.Mesh(
          new THREE.BoxGeometry(0.72, 0.82, 0.12),
          pbrMat('#1e293b', 0.2, 0.2, '#fde68a', 0.65)
        );
        w.position.set(wx, fy, 1.72);
        g.add(w);
      }
    }

    const roof = new THREE.Mesh(new THREE.ConeGeometry(3.9, 1.7, 4), roofTerracotta);
    roof.rotation.y = Math.PI / 4;
    roof.scale.set(1.12, 1.0, 0.84);
    roof.position.y = 4.92;
    roof.castShadow = true;
    g.add(roof);

    // Small rooftop clock turret
    const cupola = new THREE.Mesh(new THREE.BoxGeometry(1.1, 1.15, 1.1), travertine);
    cupola.position.y = 5.6;
    g.add(cupola);
    const cupolaCap = new THREE.Mesh(new THREE.ConeGeometry(0.95, 0.8, 4), roofSlate);
    cupolaCap.rotation.y = Math.PI / 4;
    cupolaCap.position.y = 6.55;
    g.add(cupolaCap);
  } else if (b.type === 'tower') {
    // Sleek 5-6 Story Warm-Lit Modern Urban Mid-Rise (~10.5u) — brings authentic city skyline rhythm without skyscraper spam!
    const facadePalette = ['#e8dec8', '#d9d3c7', '#cfd8e0', '#e3cbb8'];
    const lower = new THREE.Mesh(
      new THREE.BoxGeometry(3.9, 6.4, 3.9),
      pbrMat(facadePalette[hash % facadePalette.length], 0.8, 0.06, undefined, 0, true)
    );
    lower.position.y = 3.2;
    lower.castShadow = true;
    lower.receiveShadow = true;
    g.add(lower);

    // Stepped upper penthouse tier
    const upper = new THREE.Mesh(
      new THREE.BoxGeometry(2.9, 3.2, 2.9),
      pbrMat('#f4efe4', 0.78, 0.08, undefined, 0, true)
    );
    upper.position.y = 8.0;
    upper.castShadow = true;
    g.add(upper);

    // Warm glowing modern window bands on all 4 facades (like reference night/dusk city!)
    const litMat = pbrMat('#253142', 0.16, 0.2, '#ffe0a3', 0.95);
    for (const fy of [1.5, 3.2, 4.9]) {
      const bandZ = new THREE.Mesh(new THREE.BoxGeometry(3.2, 0.82, 3.96), litMat);
      bandZ.position.y = fy;
      g.add(bandZ);
      const bandX = new THREE.Mesh(new THREE.BoxGeometry(3.96, 0.82, 3.2), litMat);
      bandX.position.y = fy;
      g.add(bandX);
    }
    for (const fy of [7.3, 8.7]) {
      const uBandZ = new THREE.Mesh(new THREE.BoxGeometry(2.3, 0.74, 2.96), litMat);
      uBandZ.position.y = fy;
      g.add(uBandZ);
      const uBandX = new THREE.Mesh(new THREE.BoxGeometry(2.96, 0.74, 2.3), litMat);
      uBandX.position.y = fy;
      g.add(uBandX);
    }

    // Crisp slate parapet & warm rooftop cornice
    const cap = new THREE.Mesh(new THREE.BoxGeometry(3.2, 0.34, 3.2), roofSlate);
    cap.position.y = 9.76;
    g.add(cap);
    const roofBeacon = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.75, 1.1), concreteDark);
    roofBeacon.position.y = 10.3;
    g.add(roofBeacon);
  } else if (b.type === 'spire') {
    // Neo-Japanese 3-Tiered Pagoda Lookout Tower (~9.6u, echoes cozy stylized town silhouette!)
    const stoneBase = new THREE.Mesh(new THREE.BoxGeometry(4.2, 1.3, 4.2), concreteDark);
    stoneBase.position.y = 0.65;
    stoneBase.castShadow = true;
    stoneBase.receiveShadow = true;
    g.add(stoneBase);

    const tiers: Array<[number, number, number]> = [
      [3.3, 2.2, 2.4],
      [2.65, 2.1, 4.9],
      [2.0, 1.95, 7.25],
    ];
    for (const [w, th, cy] of tiers) {
      const core = new THREE.Mesh(
        new THREE.BoxGeometry(w, th, w),
        pbrMat('#f3ead8', 0.82, 0.04, '#ffdca8', 0.22, true)
      );
      core.position.y = cy;
      core.castShadow = true;
      g.add(core);

      const eave = new THREE.Mesh(
        new THREE.ConeGeometry(w * 0.92, 0.72, 4),
        hash % 2 === 0 ? roofSlate : pbrMat('#2b6cb0', 0.72, 0.1, undefined, 0, true)
      );
      eave.rotation.y = Math.PI / 4;
      eave.position.y = cy + th / 2 + 0.22;
      eave.castShadow = true;
      g.add(eave);
    }

    const finial = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.14, 1.4, 6), pbrMat('#eab308', 0.3, 0.7));
    finial.position.y = 9.2;
    g.add(finial);
  } else if (b.type === 'monument') {
    const plinth = new THREE.Mesh(new THREE.CylinderGeometry(1.8, 2.2, 1.4, 8), concreteDark);
    plinth.position.y = 0.7;
    plinth.castShadow = true;
    g.add(plinth);

    const bronze = pbrMat('#b89248', 0.34, 0.82, undefined, 0, true);
    const torso = new THREE.Mesh(new THREE.CylinderGeometry(0.62, 0.38, 1.75, 8), bronze);
    torso.position.y = 2.28;
    torso.castShadow = true;
    g.add(torso);

    const head = new THREE.Mesh(new THREE.IcosahedronGeometry(0.35, 0), bronze);
    head.position.y = 3.45;
    g.add(head);

    const fistArm = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.18, 1.55, 6), bronze);
    fistArm.position.set(0.55, 3.85, 0);
    fistArm.rotation.z = -0.18;
    g.add(fistArm);
  }
  } // end struct block

  root.rotation.y = b.rotation;
  root.scale.setScalar(b.scale);
  return root;
}

/**
 * Updates 3D visual damage, rubble, and post-war yellow scaffolding + crane reconstruction
 * on a building mesh group without allocating every frame.
 */
export function updateBuildingDamageVisuals(
  meshGroup: THREE.Group,
  b: Building,
  elapsedSec: number
): void {
  const intactRoot = meshGroup.getObjectByName('intactRoot');
  if (!intactRoot) return;

  const stateChanged = meshGroup.userData.lastDamageState !== b.damageState;
  const fp = (meshGroup.userData.footprint as number) || 4.2;

  if (stateChanged) {
    meshGroup.userData.lastDamageState = b.damageState;

    // Lazily construct damage / ruin / scaffold overlays on first need
    let damageOverlay = meshGroup.getObjectByName('damageOverlay') as THREE.Group | undefined;
    let ruinOverlay = meshGroup.getObjectByName('ruinOverlay') as THREE.Group | undefined;
    let scaffoldOverlay = meshGroup.getObjectByName('scaffoldOverlay') as THREE.Group | undefined;

    if (b.damageState === 'damaged' && !damageOverlay) {
      damageOverlay = new THREE.Group();
      damageOverlay.name = 'damageOverlay';
      const scorchMat = pbrMat('#1c1917', 0.95, 0.05, '#7c2d12', 0.32, true);
      for (let i = 0; i < 4; i++) {
        const a = (i / 4) * Math.PI * 2 + 0.4;
        const patch = new THREE.Mesh(new THREE.DodecahedronGeometry(0.42 + (i % 2) * 0.18, 0), scorchMat);
        patch.position.set(Math.cos(a) * fp * 0.36, 0.55 + i * 0.45, Math.sin(a) * fp * 0.36);
        patch.scale.set(1.3, 0.7, 1.1);
        damageOverlay.add(patch);
      }
      meshGroup.add(damageOverlay);
    }

    if (b.damageState === 'ruined' && !ruinOverlay) {
      ruinOverlay = new THREE.Group();
      ruinOverlay.name = 'ruinOverlay';
      const rubbleMat = pbrMat('#334155', 0.94, 0.05, undefined, 0, true);
      const emberMat = pbrMat('#451a03', 0.85, 0.05, '#ea580c', 0.95, true);
      const pad = new THREE.Mesh(
        new THREE.CylinderGeometry(fp * 0.52, fp * 0.6, 0.35, 7),
        pbrMat('#1e293b', 0.96, 0.04, undefined, 0, true)
      );
      pad.position.y = 0.18;
      ruinOverlay.add(pad);
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * Math.PI * 2;
        const dist = fp * (0.14 + (i % 3) * 0.12);
        const chunk = new THREE.Mesh(
          new THREE.DodecahedronGeometry(0.45 + (i % 3) * 0.22, 0),
          i % 3 === 0 ? emberMat : rubbleMat
        );
        chunk.position.set(Math.cos(a) * dist, 0.38 + (i % 2) * 0.3, Math.sin(a) * dist);
        chunk.rotation.set(i * 0.6, i * 1.1, i * 0.4);
        ruinOverlay.add(chunk);
      }
      meshGroup.add(ruinOverlay);
    }

    if (b.damageState === 'rebuilding' && !scaffoldOverlay) {
      scaffoldOverlay = new THREE.Group();
      scaffoldOverlay.name = 'scaffoldOverlay';
      const yellowMat = pbrMat('#facc15', 0.52, 0.24, '#ca8a04', 0.18, true);
      const steelMat = pbrMat('#94a3b8', 0.45, 0.65, undefined, 0, true);
      const half = Math.min(3.6, fp * 0.48);
      const h = Math.max(4.4, fp * 1.05);

      // 4 corner safety-yellow vertical scaffold poles
      for (const [px, pz] of [
        [-half, -half],
        [half, -half],
        [-half, half],
        [half, half],
      ]) {
        const pole = new THREE.Mesh(new THREE.BoxGeometry(0.16, h, 0.16), yellowMat);
        pole.position.set(px, h / 2, pz);
        scaffoldOverlay.add(pole);
      }

      // Horizontal planks & crossbars at 2 tiers
      for (const ty of [h * 0.38, h * 0.76]) {
        for (const sz of [-half, half]) {
          const bar = new THREE.Mesh(new THREE.BoxGeometry(half * 2 + 0.16, 0.12, 0.14), steelMat);
          bar.position.set(0, ty, sz);
          scaffoldOverlay.add(bar);
        }
        for (const sx of [-half, half]) {
          const bar = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.12, half * 2 + 0.16), steelMat);
          bar.position.set(sx, ty, 0);
          scaffoldOverlay.add(bar);
        }
      }

      // Rotating yellow construction crane mast + jib arm on corner!
      const craneMast = new THREE.Mesh(new THREE.BoxGeometry(0.28, h + 2.2, 0.28), yellowMat);
      craneMast.position.set(half + 0.45, (h + 2.2) / 2, -half - 0.25);
      scaffoldOverlay.add(craneMast);

      const cranePivot = new THREE.Group();
      cranePivot.name = 'craneArm';
      cranePivot.position.set(half + 0.45, h + 2.05, -half - 0.25);
      const jib = new THREE.Mesh(new THREE.BoxGeometry(half * 2.2, 0.22, 0.22), yellowMat);
      jib.position.set(-half * 0.65, 0, 0);
      cranePivot.add(jib);
      const counter = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.38, 0.36), pbrMat('#ef4444', 0.6, 0.2, undefined, 0, true));
      counter.position.set(half * 0.42, 0.05, 0);
      cranePivot.add(counter);
      scaffoldOverlay.add(cranePivot);

      meshGroup.add(scaffoldOverlay);
    }

    if (damageOverlay) damageOverlay.visible = b.damageState === 'damaged';
    if (ruinOverlay) ruinOverlay.visible = b.damageState === 'ruined';
    if (scaffoldOverlay) scaffoldOverlay.visible = b.damageState === 'rebuilding';
  }

  if (b.damageState === 'intact') {
    intactRoot.scale.set(1, 1, 1);
    intactRoot.rotation.set(0, 0, 0);
    intactRoot.position.y = 0;
  } else if (b.damageState === 'damaged') {
    intactRoot.scale.set(1, 0.94, 1);
    intactRoot.rotation.set(0.02, 0, 0.045);
    intactRoot.position.y = 0;
  } else if (b.damageState === 'ruined') {
    intactRoot.scale.set(0.96, 0.26, 0.96);
    intactRoot.rotation.set(0.06, 0, 0.12);
    intactRoot.position.y = -0.15;
  } else if (b.damageState === 'rebuilding') {
    const p = Math.max(0.05, Math.min(1, b.repairProgress));
    intactRoot.scale.set(1, 0.26 + p * 0.74, 1);
    intactRoot.rotation.set(0, 0, 0);
    intactRoot.position.y = 0;
    const crane = meshGroup.getObjectByName('craneArm');
    if (crane) {
      crane.rotation.y = Math.sin(elapsedSec * 0.75 + b.x) * 0.85;
    }
  }
}

export function createSettlementBanner(factionId: FactionId): THREE.Group {
  const g = new THREE.Group();
  const f = FACTIONS[factionId];

  const plinth = new THREE.Mesh(
    new THREE.CylinderGeometry(0.55, 0.68, 0.4, 8),
    pbrMat('#555f6d', 0.85, 0.08, undefined, 0, true)
  );
  plinth.position.y = 0.2;
  plinth.castShadow = true;
  g.add(plinth);

  const pole = new THREE.Mesh(
    new THREE.CylinderGeometry(0.07, 0.1, 6.2, 6),
    pbrMat('#d4dce6', 0.25, 0.86)
  );
  pole.position.y = 3.3;
  pole.castShadow = true;
  g.add(pole);

  const flag = new THREE.Mesh(
    new THREE.BoxGeometry(1.75, 0.92, 0.06),
    pbrMat(f.color, 0.7, 0.05)
  );
  flag.position.set(0.92, 5.6, 0);
  flag.name = 'flag';
  flag.castShadow = true;
  g.add(flag);

  return g;
}

// =========================================================================================
// FACETED LOW-POLY 3D STYLIZED HUMANOID BUILDER ("塵世" Art Style + Complete 53 MHA Cast!)
// =========================================================================================
const SHARED_LEG_GEO = new THREE.BoxGeometry(0.15, 0.56, 0.16);
SHARED_LEG_GEO.translate(0, -0.28, 0);
const SHARED_BOOT_GEO = new THREE.BoxGeometry(0.17, 0.15, 0.22);
SHARED_BOOT_GEO.translate(0, -0.53, 0.03);
const SHARED_ARM_GEO = new THREE.BoxGeometry(0.13, 0.50, 0.14);
SHARED_ARM_GEO.translate(0, -0.24, 0);
const SHARED_HAND_GEO = new THREE.BoxGeometry(0.12, 0.12, 0.12);
SHARED_HAND_GEO.translate(0, -0.50, 0);
const SHARED_HEAD_GEO = new THREE.BoxGeometry(0.32, 0.34, 0.30);
const SHARED_NECK_GEO = new THREE.CylinderGeometry(0.065, 0.075, 0.1, 6);
const SHARED_NOSE_GEO = new THREE.ConeGeometry(0.03, 0.08, 4);
SHARED_NOSE_GEO.rotateX(Math.PI / 2);

interface HairStyleConfig {
  color: string;
  secondary?: string;
  style:
    | 'deku_curls'
    | 'bakugo_spikes'
    | 'todoroki_split'
    | 'allmight_v'
    | 'bob'
    | 'long_back'
    | 'ponytail'
    | 'spiky'
    | 'tall_mohawk'
    | 'buns'
    | 'grape'
    | 'tophat'
    | 'hood'
    | 'rabbit_ears'
    | 'mouse_ears'
    | 'crow'
    | 'mist'
    | 'skull_helmet'
    | 'horns'
    | 'short'
    | 'afro_shaggy';
}

const ICONIC_HAIR: Record<string, HairStyleConfig> = {
  deku: { color: '#14532d', secondary: '#052e16', style: 'deku_curls' },
  bakugo: { color: '#eab308', secondary: '#fef08a', style: 'bakugo_spikes' },
  todoroki: { color: '#f8fafc', secondary: '#b91c1c', style: 'todoroki_split' },
  uraraka: { color: '#854d0e', style: 'bob' },
  iida: { color: '#1e3a8a', style: 'short' },
  tsuyu: { color: '#14532d', style: 'long_back' },
  kirishima: { color: '#dc2626', style: 'spiky' },
  momo: { color: '#0f172a', style: 'ponytail' },
  tokoyami: { color: '#111827', style: 'crow' },
  kaminari: { color: '#facc15', secondary: '#18181b', style: 'spiky' },
  jiro: { color: '#312e81', style: 'bob' },
  mina: { color: '#f472b6', secondary: '#facc15', style: 'horns' },
  mineta: { color: '#581c87', style: 'grape' },
  sero: { color: '#111827', style: 'short' },
  shoji: { color: '#e2e8f0', style: 'afro_shaggy' },
  ojiro: { color: '#eab308', style: 'short' },
  aoyama: { color: '#fde047', style: 'bob' },
  sato: { color: '#451a03', style: 'spiky' },
  koda: { color: '#d97706', style: 'spiky' },
  hagakure: { color: '#e0f2fe', style: 'short' },

  all_might: { color: '#facc15', style: 'allmight_v' },
  aizawa: { color: '#0f172a', style: 'long_back' },
  present_mic: { color: '#facc15', style: 'tall_mohawk' },
  midnight: { color: '#1e1b4b', style: 'long_back' },
  nezu: { color: '#f8fafc', style: 'mouse_ears' },
  mirio: { color: '#facc15', style: 'short' },
  tamaki: { color: '#1e1b4b', style: 'afro_shaggy' },
  nejire: { color: '#60a5fa', style: 'long_back' },
  shinso: { color: '#6d28d9', style: 'spiky' },
  eri: { color: '#e2e8f0', style: 'long_back' },
  endeavor: { color: '#dc2626', secondary: '#f97316', style: 'spiky' },
  hawks: { color: '#d4a259', style: 'spiky' },
  best_jeanist: { color: '#eab308', style: 'bob' },
  edgeshot: { color: '#cbd5e1', style: 'spiky' },
  mirko: { color: '#f8fafc', style: 'rabbit_ears' },
  fat_gum: { color: '#facc15', style: 'hood' },
  mt_lady: { color: '#fde047', secondary: '#7e22ce', style: 'horns' },
  kamui_woods: { color: '#78350f', style: 'short' },
  gran_torino: { color: '#cbd5e1', style: 'short' },

  shigaraki: { color: '#cbd5e1', style: 'afro_shaggy' },
  afo: { color: '#09090b', style: 'skull_helmet' },
  dabi: { color: '#111827', style: 'spiky' },
  toga: { color: '#e5c16c', style: 'buns' },
  twice: { color: '#1f2937', style: 'hood' },
  compress: { color: '#1e1b4b', secondary: '#f59e0b', style: 'tophat' },
  spinner: { color: '#7c3aed', style: 'spiky' },
  kurogiri: { color: '#3b0764', style: 'mist' },
  gigantomachia: { color: '#78350f', style: 'spiky' },
  stain: { color: '#0f172a', style: 'afro_shaggy' },
  overhaul: { color: '#451a03', style: 'short' },
  redestro: { color: '#78350f', style: 'short' },
  muscular: { color: '#eab308', style: 'spiky' },
  nagant: { color: '#312e81', secondary: '#ec4899', style: 'bob' },
};

function addSculptedHair(headGroup: THREE.Group, cfg: HairStyleConfig, iconicId: string): void {
  const hairMat = pbrMat(cfg.color, 0.82, 0.03, undefined, 0, true);
  const secMat = cfg.secondary ? pbrMat(cfg.secondary, 0.8, 0.04, undefined, 0, true) : hairMat;

  if (cfg.style === 'skull_helmet' || cfg.style === 'hood') {
    const cap = new THREE.Mesh(new THREE.BoxGeometry(0.35, 0.14, 0.34), hairMat);
    cap.position.set(0, 0.16, 0);
    headGroup.add(cap);
    return;
  }

  if (cfg.style === 'mist') {
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      const puff = new THREE.Mesh(
        new THREE.IcosahedronGeometry(0.14, 0),
        pbrMat('#4c1d95', 0.5, 0.1, '#7c3aed', 0.85, true)
      );
      puff.position.set(Math.cos(a) * 0.15, 0.14 + (i % 2) * 0.08, Math.sin(a) * 0.14);
      headGroup.add(puff);
    }
    return;
  }

  if (cfg.style === 'crow') {
    // Tokoyami's iconic black bird crest + golden beak!
    const beak = new THREE.Mesh(new THREE.ConeGeometry(0.07, 0.22, 4), pbrMat('#eab308', 0.65, 0.1, undefined, 0, true));
    beak.rotation.x = Math.PI / 2;
    beak.position.set(0, -0.02, 0.24);
    headGroup.add(beak);
    const crest = new THREE.Mesh(new THREE.ConeGeometry(0.14, 0.28, 5), hairMat);
    crest.rotation.x = -0.6;
    crest.position.set(0, 0.18, -0.1);
    headGroup.add(crest);
    return;
  }

  if (cfg.style === 'todoroki_split') {
    // Iconic White Right / Red Left Split Hair!
    const rightCap = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.14, 0.34), hairMat);
    rightCap.position.set(-0.09, 0.16, 0);
    headGroup.add(rightCap);
    const leftCap = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.14, 0.34), secMat);
    leftCap.position.set(0.09, 0.16, 0);
    headGroup.add(leftCap);
    const rightSide = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.24, 0.30), hairMat);
    rightSide.position.set(-0.17, 0.04, -0.02);
    headGroup.add(rightSide);
    const leftSide = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.24, 0.30), secMat);
    leftSide.position.set(0.17, 0.04, -0.02);
    headGroup.add(leftSide);
    return;
  }

  // Base hair crown + back cap
  const topCap = new THREE.Mesh(new THREE.BoxGeometry(0.35, 0.13, 0.34), hairMat);
  topCap.position.set(0, 0.16, -0.01);
  headGroup.add(topCap);

  const backCap = new THREE.Mesh(new THREE.BoxGeometry(0.35, 0.30, 0.12), hairMat);
  backCap.position.set(0, 0.02, -0.15);
  headGroup.add(backCap);

  if (cfg.style === 'allmight_v') {
    // Iconic twin golden V-shaped bangs!
    for (const sx of [-1, 1]) {
      const bang = new THREE.Mesh(new THREE.ConeGeometry(0.065, 0.34, 4), hairMat);
      bang.position.set(sx * 0.12, 0.32, 0.1);
      bang.rotation.z = sx * -0.45;
      bang.rotation.x = 0.2;
      headGroup.add(bang);
    }
  } else if (cfg.style === 'deku_curls') {
    // Deku's fluffy dark-green curled hair clusters
    for (const [cx, cy, cz, r] of [
      [-0.14, 0.22, 0.08, 0.12],
      [0.0, 0.25, 0.06, 0.13],
      [0.14, 0.22, 0.08, 0.12],
      [-0.18, 0.12, 0.0, 0.11],
      [0.18, 0.12, 0.0, 0.11],
      [0.0, 0.22, -0.1, 0.13],
    ]) {
      const tuft = new THREE.Mesh(new THREE.IcosahedronGeometry(r, 0), cx < 0 ? hairMat : secMat);
      tuft.position.set(cx, cy, cz);
      headGroup.add(tuft);
    }
  } else if (cfg.style === 'bakugo_spikes' || cfg.style === 'spiky') {
    const spikeCount = cfg.style === 'bakugo_spikes' ? 8 : 6;
    for (let i = 0; i < spikeCount; i++) {
      const a = (i / spikeCount) * Math.PI * 2;
      const spike = new THREE.Mesh(new THREE.ConeGeometry(0.08, 0.25, 4), hairMat);
      spike.position.set(Math.cos(a) * 0.16, 0.22, Math.sin(a) * 0.15);
      spike.rotation.z = -Math.cos(a) * 0.65;
      spike.rotation.x = Math.sin(a) * 0.55;
      headGroup.add(spike);
    }
    // Bakugo's iconic black mask wing-fins!
    if (iconicId === 'bakugo') {
      const finMat = pbrMat('#ea580c', 0.6, 0.2, undefined, 0, true);
      for (const sx of [-1, 1]) {
        const fin = new THREE.Mesh(new THREE.ConeGeometry(0.06, 0.3, 3), finMat);
        fin.position.set(sx * 0.24, 0.1, -0.06);
        fin.rotation.z = sx * -1.1;
        headGroup.add(fin);
      }
    }
    // Kaminari black lightning streak
    if (iconicId === 'kaminari') {
      const bolt = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.14, 0.05), secMat);
      bolt.position.set(0.11, 0.14, 0.16);
      bolt.rotation.z = 0.4;
      headGroup.add(bolt);
    }
  } else if (cfg.style === 'tall_mohawk') {
    // Present Mic's legendary skyscraper golden pompadour!
    const tall = new THREE.Mesh(new THREE.ConeGeometry(0.16, 0.62, 5), hairMat);
    tall.position.set(0, 0.48, 0.02);
    tall.rotation.x = -0.18;
    headGroup.add(tall);
  } else if (cfg.style === 'bob') {
    for (const sx of [-1, 1]) {
      const side = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.30, 0.28), sx > 0 ? secMat : hairMat);
      side.position.set(sx * 0.18, 0.0, -0.02);
      headGroup.add(side);
    }
  } else if (cfg.style === 'long_back') {
    const longHair = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.56, 0.14), hairMat);
    longHair.position.set(0, -0.14, -0.18);
    headGroup.add(longHair);
    for (const sx of [-1, 1]) {
      const strand = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.34, 0.14), hairMat);
      strand.position.set(sx * 0.17, -0.02, 0.04);
      headGroup.add(strand);
    }
    if (iconicId === 'eri') {
      // Eri's iconic tiny Rewind horn on forehead!
      const horn = new THREE.Mesh(new THREE.ConeGeometry(0.035, 0.14, 5), pbrMat('#fde68a', 0.4, 0.1, '#fef08a', 0.4, true));
      horn.position.set(0.09, 0.18, 0.16);
      horn.rotation.x = 0.45;
      headGroup.add(horn);
    }
  } else if (cfg.style === 'ponytail') {
    const pony = new THREE.Mesh(new THREE.ConeGeometry(0.14, 0.52, 6), hairMat);
    pony.position.set(0, 0.14, -0.26);
    pony.rotation.x = -0.65;
    headGroup.add(pony);
  } else if (cfg.style === 'buns') {
    // Toga's iconic messy twin blonde buns!
    for (const sx of [-1, 1]) {
      const bun = new THREE.Mesh(new THREE.IcosahedronGeometry(0.13, 0), hairMat);
      bun.position.set(sx * 0.22, 0.14, -0.04);
      headGroup.add(bun);
    }
  } else if (cfg.style === 'grape') {
    // Mineta's iconic purple sticky grape spheres!
    const grapeMat = pbrMat('#6b21a8', 0.35, 0.15, undefined, 0, true);
    for (const [gx, gy, gz] of [
      [0, 0.24, 0.08],
      [-0.12, 0.22, -0.02],
      [0.12, 0.22, -0.02],
      [0, 0.24, -0.14],
    ]) {
      const orb = new THREE.Mesh(new THREE.IcosahedronGeometry(0.12, 1), grapeMat);
      orb.position.set(gx, gy, gz);
      headGroup.add(orb);
    }
  } else if (cfg.style === 'tophat') {
    // Mr. Compress's iconic magician top hat!
    const brim = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.28, 0.04, 10), hairMat);
    brim.position.y = 0.20;
    headGroup.add(brim);
    const cyl = new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.16, 0.32, 10), hairMat);
    cyl.position.y = 0.38;
    headGroup.add(cyl);
    const band = new THREE.Mesh(new THREE.CylinderGeometry(0.175, 0.175, 0.06, 10), secMat);
    band.position.y = 0.26;
    headGroup.add(band);
  } else if (cfg.style === 'rabbit_ears') {
    // Mirko's iconic tall white bunny ears!
    for (const sx of [-1, 1]) {
      const ear = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.44, 0.06), hairMat);
      ear.position.set(sx * 0.1, 0.40, 0);
      ear.rotation.z = sx * -0.15;
      headGroup.add(ear);
    }
  } else if (cfg.style === 'mouse_ears') {
    // Nezu's iconic round white bear/mouse ears!
    for (const sx of [-1, 1]) {
      const ear = new THREE.Mesh(new THREE.IcosahedronGeometry(0.1, 0), hairMat);
      ear.position.set(sx * 0.16, 0.24, 0);
      headGroup.add(ear);
    }
  } else if (cfg.style === 'horns') {
    // Mina's yellow antennae horns or Mt. Lady's purple horns!
    for (const sx of [-1, 1]) {
      const horn = new THREE.Mesh(new THREE.ConeGeometry(0.045, 0.24, 5), secMat);
      horn.position.set(sx * 0.12, 0.28, 0.04);
      horn.rotation.z = sx * -0.35;
      headGroup.add(horn);
    }
  } else if (cfg.style === 'afro_shaggy') {
    for (const sx of [-1, 1]) {
      const side = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.32, 0.3), hairMat);
      side.position.set(sx * 0.18, 0.02, -0.02);
      headGroup.add(side);
    }
    const bangs = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.12, 0.1), hairMat);
    bangs.position.set(0, 0.12, 0.14);
    headGroup.add(bangs);
  }
}

// Articulated Faceted Low-Poly 3D Stylized Humanoid matching the "塵世" screenshots!
export function createMhaCharacterFigure(
  person: Person,
  res: ModelResources
): THREE.Group {
  const app = person.customAppearance ?? {
    suitColor: FACTIONS[person.factionId].color,
    capeColor: '#334155',
    auraColor: person.quirk?.color ?? '#f59e0b',
    scale: 1.0,
  };
  const g = new THREE.Group();
  const id = person.iconicId ?? '';
  const isNomu = !!app.isNomu;
  const isInvisible = id === 'hagakure';

  // Ground contact shadow
  const shadow = new THREE.Mesh(
    new THREE.PlaneGeometry(1.15, 1.15).rotateX(-Math.PI / 2),
    new THREE.MeshBasicMaterial({
      map: res.shadowTex,
      transparent: true,
      opacity: 0.56,
      depthWrite: false,
    })
  );
  shadow.position.y = 0.03;
  g.add(shadow);

  // Subtle Quirk aura ring at feet so players can locate heroes cleanly from aerial views
  const auraRing = new THREE.Mesh(
    new THREE.RingGeometry(0.46, 0.58, 20).rotateX(-Math.PI / 2),
    new THREE.MeshBasicMaterial({
      color: app.auraColor,
      transparent: true,
      opacity: 0.52,
      side: THREE.DoubleSide,
      depthWrite: false,
    })
  );
  auraRing.position.y = 0.04;
  auraRing.name = 'quirkHalo';
  g.add(auraRing);

  const bodyRoot = new THREE.Group();
  bodyRoot.name = 'bodyRoot';
  g.add(bodyRoot);

  // Special Nomu monster figure
  if (isNomu) {
    const darkSkin = pbrMat('#1e1b4b', 0.85, 0.05, undefined, 0, true);
    const brainMat = pbrMat('#ec4899', 0.6, 0.1, '#be185d', 0.4, true);
    const pantsMat = pbrMat('#78350f', 0.88, 0.04, undefined, 0, true);

    const torso = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.26, 0.72, 7), darkSkin);
    torso.position.y = 1.05;
    torso.castShadow = true;
    bodyRoot.add(torso);

    const brain = new THREE.Mesh(new THREE.IcosahedronGeometry(0.26, 1), brainMat);
    brain.position.set(0, 1.56, 0);
    bodyRoot.add(brain);

    const beak = new THREE.Mesh(new THREE.ConeGeometry(0.14, 0.28, 5), pbrMat('#d6d3d1', 0.7, 0.1, undefined, 0, true));
    beak.rotation.x = Math.PI / 2;
    beak.position.set(0, 1.44, 0.24);
    bodyRoot.add(beak);

    for (const [name, sx] of [['leftLeg', -0.16], ['rightLeg', 0.16]] as const) {
      const leg = new THREE.Group();
      leg.name = name;
      leg.position.set(sx, 0.68, 0);
      const m = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.66, 0.24), pantsMat);
      m.position.y = -0.33;
      leg.add(m);
      bodyRoot.add(leg);
    }
    for (const [name, sx] of [['leftArm', -0.44], ['rightArm', 0.44]] as const) {
      const arm = new THREE.Group();
      arm.name = name;
      arm.position.set(sx, 1.32, 0);
      const m = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.68, 0.22), darkSkin);
      m.position.y = -0.34;
      arm.add(m);
      bodyRoot.add(arm);
    }
    bodyRoot.scale.setScalar(1.38);
    return g;
  }

  // Face texture + skin tone
  const faceInfo = id
    ? getIconicFaceTexture(id)
    : getCustomFaceTexture(app, person.role === 'villain');

  const isCustom = !id;
  const costume = app.costumeStyle ?? 'hero_suit';
  const build = app.bodyBuild ?? 'standard';

  const primarySuitHex =
    isCustom && costume === 'ua_uniform' ? '#64748b' : app.suitColor;
  const secondaryHex =
    app.suitSecondaryColor ??
    (isCustom && costume === 'ua_uniform' ? '#14532d' : app.capeColor);

  const suitMat = pbrMat(primarySuitHex, 0.78, 0.08, undefined, 0, true);
  const accentMat = pbrMat(app.capeColor, 0.75, 0.1, undefined, 0, true);
  const secondaryMat = pbrMat(secondaryHex, 0.78, 0.1, undefined, 0, true);
  const skinMat = pbrMat(faceInfo.skin, 0.84, 0.02, undefined, 0, true);
  const pantsColor =
    id === 'deku'
      ? '#14532d'
      : id === 'all_might' || id === 'todoroki' || id === 'best_jeanist'
      ? '#1e3a8a'
      : id === 'mirko' || id === 'momo' || id === 'toga'
      ? faceInfo.skin
      : isCustom && costume === 'ua_uniform'
      ? '#1e3a5f'
      : isCustom && app.suitSecondaryColor
      ? app.suitSecondaryColor
      : '#1e293b';
  const pantsMat = pbrMat(pantsColor, 0.84, 0.05, undefined, 0, true);
  const bootColor =
    id === 'deku' || id === 'all_might' || id === 'mirio'
      ? '#dc2626'
      : id === 'bakugo'
      ? '#ea580c'
      : id === 'iida'
      ? '#cbd5e1'
      : isCustom && app.bootsColor
      ? app.bootsColor
      : '#111827';
  const bootMat = pbrMat(bootColor, 0.72, 0.14, undefined, 0, true);

  // Articulated Left & Right Legs (grounded cleanly at y = 0!)
  for (const [name, sx] of [['leftLeg', -0.11], ['rightLeg', 0.11]] as const) {
    const legPivot = new THREE.Group();
    legPivot.name = name;
    legPivot.position.set(sx, 0.60, 0);

    if (!isInvisible) {
      const legMesh = new THREE.Mesh(SHARED_LEG_GEO, pantsMat);
      legMesh.castShadow = true;
      legPivot.add(legMesh);
    }
    const bootMesh = new THREE.Mesh(
      SHARED_BOOT_GEO,
      isInvisible ? pbrMat('#f8fafc', 0.7, 0.1, undefined, 0, true) : bootMat
    );
    bootMesh.castShadow = true;
    legPivot.add(bootMesh);

    if (id === 'iida') {
      const pipe = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 0.24, 6), pbrMat('#94a3b8', 0.3, 0.8));
      pipe.position.set(0, -0.32, -0.12);
      pipe.rotation.x = 0.35;
      legPivot.add(pipe);
    }
    bodyRoot.add(legPivot);
  }

  // Sculpted Faceted Torso (supports custom body builds + iconic physiques!)
  const isMuscular =
    id === 'all_might' ||
    id === 'endeavor' ||
    id === 'gigantomachia' ||
    id === 'muscular' ||
    id === 'sato' ||
    id === 'fat_gum' ||
    (isCustom && build === 'muscular');
  const isSlim = isCustom && build === 'slim';
  const isAthletic = isCustom && build === 'athletic';

  const topR =
    id === 'fat_gum'
      ? 0.36
      : isMuscular
      ? 0.31
      : isAthletic
      ? 0.27
      : isSlim || person.gender === 'F'
      ? 0.19
      : 0.23;
  const botR = id === 'fat_gum' ? 0.38 : isSlim ? 0.15 : 0.17;

  if (!isInvisible) {
    const torso = new THREE.Mesh(new THREE.CylinderGeometry(topR, botR, 0.56, 6), suitMat);
    torso.position.y = 0.88;
    torso.scale.set(1.08, 1.0, 0.72);
    torso.castShadow = true;
    bodyRoot.add(torso);

    // Belt / Waist detail
    const belt = new THREE.Mesh(new THREE.BoxGeometry(botR * 2.15, 0.08, 0.27), accentMat);
    belt.position.y = 0.64;
    bodyRoot.add(belt);

    // Custom Costume Archetype Details!
    if (isCustom) {
      if (costume === 'hero_suit') {
        // Glowing chest emblem
        const emblem = new THREE.Mesh(
          new THREE.OctahedronGeometry(0.09, 0),
          pbrMat(app.auraColor, 0.3, 0.2, app.auraColor, 0.9, true)
        );
        emblem.position.set(0, 0.96, 0.18);
        emblem.scale.set(1.2, 1.2, 0.45);
        bodyRoot.add(emblem);
      } else if (costume === 'ua_uniform') {
        // White collared shirt V + crimson U.A. tie!
        const shirt = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.26, 0.06), pbrMat('#f8fafc', 0.8, 0.02, undefined, 0, true));
        shirt.position.set(0, 1.0, 0.15);
        bodyRoot.add(shirt);
        const tie = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.24, 0.08), pbrMat('#dc2626', 0.7, 0.05, undefined, 0, true));
        tie.position.set(0, 0.96, 0.16);
        bodyRoot.add(tie);
        if (person.gender === 'F') {
          const skirt = new THREE.Mesh(new THREE.CylinderGeometry(botR * 1.04, botR * 1.55, 0.32, 7), secondaryMat);
          skirt.position.y = 0.49;
          bodyRoot.add(skirt);
        }
      } else if (costume === 'tactical_armor') {
        // Heavy chestplate + angled shoulder pauldrons!
        const plate = new THREE.Mesh(new THREE.BoxGeometry(topR * 1.9, 0.30, 0.32), secondaryMat);
        plate.position.set(0, 0.96, 0.02);
        bodyRoot.add(plate);
        for (const sx of [-1, 1]) {
          const pauldron = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.14, 0.24), accentMat);
          pauldron.position.set(sx * (topR + 0.07), 1.15, 0);
          pauldron.rotation.z = sx * -0.22;
          bodyRoot.add(pauldron);
        }
      } else if (costume === 'trench_coat') {
        const coatHem = new THREE.Mesh(new THREE.CylinderGeometry(botR * 1.05, botR * 1.62, 0.42, 7), suitMat);
        coatHem.position.y = 0.44;
        bodyRoot.add(coatHem);
        const collar = new THREE.Mesh(new THREE.CylinderGeometry(0.19, 0.21, 0.14, 7, 1, true), secondaryMat);
        collar.position.y = 1.18;
        bodyRoot.add(collar);
      } else if (costume === 'stealth_ops') {
        const harness1 = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.52, 0.31), accentMat);
        harness1.position.set(0, 0.9, 0);
        harness1.rotation.z = 0.48;
        bodyRoot.add(harness1);
        const harness2 = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.52, 0.31), accentMat);
        harness2.position.set(0, 0.9, 0);
        harness2.rotation.z = -0.48;
        bodyRoot.add(harness2);
      } else if (costume === 'streetwear') {
        const hoodieCollar = new THREE.Mesh(new THREE.TorusGeometry(0.17, 0.07, 5, 10), secondaryMat);
        hoodieCollar.rotation.x = Math.PI / 2;
        hoodieCollar.position.set(0, 1.16, -0.04);
        bodyRoot.add(hoodieCollar);
      }
    }

    // Skirt / Coat hem for iconic female & trench-coat heroes
    if (id === 'toga' || id === 'eri' || id === 'uraraka' || id === 'nejire' || id === 'dabi' || id === 'shigaraki' || id === 'overhaul') {
      const hemMat = id === 'toga' ? pbrMat('#1e3a8a', 0.82, 0.03, undefined, 0, true) : suitMat;
      const skirt = new THREE.Mesh(new THREE.CylinderGeometry(botR * 1.02, botR * 1.48, 0.32, 7), hemMat);
      skirt.position.y = 0.49;
      bodyRoot.add(skirt);
    }

    // Neck
    const neck = new THREE.Mesh(SHARED_NECK_GEO, skinMat);
    neck.position.y = 1.20;
    bodyRoot.add(neck);
  }

  // Articulated Left & Right Arms!
  const shoulderX = topR + 0.07;
  const handGear = isCustom ? (app.handGear ?? 'none') : 'none';
  for (const [name, sx] of [['leftArm', -shoulderX], ['rightArm', shoulderX]] as const) {
    const armPivot = new THREE.Group();
    armPivot.name = name;
    armPivot.position.set(sx, 1.12, 0);

    if (!isInvisible) {
      const sleeveMat =
        id === 'kirishima' || id === 'mirko' || id === 'momo' || id === 'muscular'
          ? skinMat
          : suitMat;
      const armMesh = new THREE.Mesh(SHARED_ARM_GEO, sleeveMat);
      armMesh.castShadow = true;
      armPivot.add(armMesh);
    }
    const handMesh = new THREE.Mesh(
      SHARED_HAND_GEO,
      isInvisible
        ? pbrMat('#f8fafc', 0.7, 0.1, undefined, 0, true)
        : id === 'deku' || handGear === 'gauntlets'
        ? secondaryMat
        : skinMat
    );
    armPivot.add(handMesh);

    // Custom Hand Gear
    if (handGear === 'gauntlets') {
      const gMesh = new THREE.Mesh(
        new THREE.CylinderGeometry(0.11, 0.13, 0.28, 6),
        accentMat
      );
      gMesh.position.y = -0.37;
      armPivot.add(gMesh);
    } else if (handGear === 'flame_aura') {
      const fl = new THREE.Mesh(
        new THREE.IcosahedronGeometry(0.13, 0),
        pbrMat('#fb923c', 0.3, 0.05, '#f97316', 1.4, true)
      );
      fl.position.set(0, -0.46, 0.04);
      armPivot.add(fl);
    } else if (handGear === 'ice_aura') {
      const ic = new THREE.Mesh(
        new THREE.OctahedronGeometry(0.14, 0),
        pbrMat('#bae6fd', 0.2, 0.15, '#38bdf8', 1.2, true)
      );
      ic.position.set(0, -0.46, 0.04);
      armPivot.add(ic);
    } else if (handGear === 'blade' && name === 'rightArm') {
      const blade = new THREE.Mesh(
        new THREE.BoxGeometry(0.04, 0.07, 0.74),
        pbrMat(app.auraColor, 0.2, 0.85, app.auraColor, 0.85, true)
      );
      blade.position.set(0, -0.46, 0.34);
      armPivot.add(blade);
    }

    // Iconic Hand Props
    if (id === 'bakugo') {
      const gauntlet = new THREE.Mesh(
        new THREE.CylinderGeometry(0.11, 0.14, 0.32, 7),
        pbrMat('#166534', 0.65, 0.25, undefined, 0, true)
      );
      gauntlet.position.y = -0.36;
      armPivot.add(gauntlet);
    }
    if (id === 'todoroki') {
      const fx = new THREE.Mesh(
        new THREE.IcosahedronGeometry(0.11, 0),
        sx < 0
          ? pbrMat('#bae6fd', 0.2, 0.1, '#38bdf8', 0.9, true)
          : pbrMat('#fb923c', 0.3, 0.05, '#f97316', 1.2, true)
      );
      fx.position.set(sx < 0 ? -0.08 : 0.08, -0.22, 0.06);
      armPivot.add(fx);
    }
    if (id === 'shoji') {
      const extraArm = new THREE.Mesh(SHARED_ARM_GEO, pbrMat('#1e3a8a', 0.8, 0.06, undefined, 0, true));
      extraArm.position.set(sx < 0 ? -0.1 : 0.1, -0.05, -0.08);
      extraArm.rotation.z = sx < 0 ? 0.35 : -0.35;
      armPivot.add(extraArm);
    }
    if (id === 'nagant' && name === 'rightArm') {
      const rifle = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.05, 0.56, 6), pbrMat('#ec4899', 0.4, 0.6));
      rifle.rotation.x = Math.PI / 2;
      rifle.position.set(0, -0.42, 0.26);
      armPivot.add(rifle);
    }
    if (id === 'stain' && name === 'rightArm') {
      const blade = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.05, 0.72), pbrMat('#e2e8f0', 0.2, 0.9));
      blade.position.set(0, -0.48, 0.32);
      armPivot.add(blade);
    }
    bodyRoot.add(armPivot);
  }

  // Back / Shoulder Accessories (Custom BackGear + Iconic Back Gear!)
  const customBackGear = isCustom
    ? app.backGear ?? (app.heroStyle === 'wings' ? 'wings' : 'cape')
    : 'none';

  if (id === 'hawks' || customBackGear === 'wings') {
    const wingMat = pbrMat(id === 'hawks' ? '#dc2626' : app.capeColor, 0.72, 0.06, undefined, 0, true);
    for (const sx of [-1, 1]) {
      const wing = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.52, 0.08), wingMat);
      wing.position.set(sx * 0.46, 1.04, -0.22);
      wing.rotation.y = sx * -0.4;
      wing.rotation.z = sx * 0.22;
      wing.castShadow = true;
      bodyRoot.add(wing);
    }
  } else if (
    id === 'tokoyami' ||
    id === 'mirio' ||
    id === 'gran_torino' ||
    id === 'shigaraki' ||
    id === 'all_might' ||
    id === 'afo' ||
    customBackGear === 'cape'
  ) {
    const cape = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.74, 0.06), accentMat);
    cape.position.set(0, 0.84, -0.20);
    cape.rotation.x = 0.14;
    cape.castShadow = true;
    bodyRoot.add(cape);
  } else if (customBackGear === 'jetpack') {
    const packMat = pbrMat('#94a3b8', 0.32, 0.78, undefined, 0, true);
    const glowMat = pbrMat(app.auraColor, 0.2, 0.1, app.auraColor, 1.6, true);
    for (const sx of [-0.11, 0.11]) {
      const tank = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.09, 0.44, 7), packMat);
      tank.position.set(sx, 0.94, -0.22);
      bodyRoot.add(tank);
      const jet = new THREE.Mesh(new THREE.ConeGeometry(0.07, 0.18, 6), glowMat);
      jet.rotation.x = Math.PI;
      jet.position.set(sx, 0.65, -0.22);
      bodyRoot.add(jet);
    }
  } else if (customBackGear === 'katana') {
    const scabbardMat = pbrMat('#0f172a', 0.4, 0.6, undefined, 0, true);
    const hiltMat = accentMat;
    for (const dir of [-1, 1]) {
      const scabbard = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.78, 0.05), scabbardMat);
      scabbard.position.set(0, 0.92, -0.21);
      scabbard.rotation.z = dir * 0.58;
      bodyRoot.add(scabbard);
      const hilt = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.2, 0.06), hiltMat);
      hilt.position.set(dir * -0.26, 1.24, -0.21);
      hilt.rotation.z = dir * 0.58;
      bodyRoot.add(hilt);
    }
  }

  if (
    id === 'aizawa' ||
    id === 'shinso' ||
    id === 'stain' ||
    id === 'deku' ||
    id === 'overhaul' ||
    customBackGear === 'scarf'
  ) {
    const scarfCol =
      id === 'stain'
        ? '#dc2626'
        : id === 'deku'
        ? '#facc15'
        : id === 'overhaul'
        ? '#9333ea'
        : isCustom
        ? app.capeColor
        : '#cbd5e1';
    const scarfMat = pbrMat(scarfCol, 0.86, 0.02, undefined, 0, true);
    const scarf = new THREE.Mesh(new THREE.TorusGeometry(0.18, 0.065, 5, 10), scarfMat);
    scarf.rotation.x = Math.PI / 2;
    scarf.position.y = 1.18;
    bodyRoot.add(scarf);
    if (customBackGear === 'scarf') {
      const tail = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.52, 0.04), scarfMat);
      tail.position.set(0.08, 0.96, -0.22);
      tail.rotation.x = 0.24;
      bodyRoot.add(tail);
    }
  }

  if (id === 'ojiro' || customBackGear === 'tail') {
    const tail = new THREE.Mesh(
      new THREE.CylinderGeometry(0.11, 0.07, 0.78, 7),
      isCustom ? accentMat : skinMat
    );
    tail.position.set(0, 0.58, -0.40);
    tail.rotation.x = 1.1;
    bodyRoot.add(tail);
  }

  if (id === 'endeavor' || id === 'dabi') {
    const flMat = pbrMat(id === 'dabi' ? '#0ea5e9' : '#f97316', 0.3, 0.05, id === 'dabi' ? '#38bdf8' : '#ea580c', 1.4, true);
    for (const sx of [-0.22, 0.22]) {
      const flame = new THREE.Mesh(new THREE.ConeGeometry(0.11, 0.28, 5), flMat);
      flame.position.set(sx, 1.24, 0);
      bodyRoot.add(flame);
    }
  }

  // Faceted Head with Crisp Painted Face Texture + Sculpted Nose + Bespoke 3D Hair + HeadGear!
  if (!isInvisible) {
    const headGroup = new THREE.Group();
    headGroup.position.set(0, 1.38, 0);

    const faceMat = new THREE.MeshStandardMaterial({
      map: faceInfo.tex,
      roughness: 0.78,
      metalness: 0.02,
      flatShading: true,
    });
    const headMesh = new THREE.Mesh(SHARED_HEAD_GEO, [
      skinMat,
      skinMat,
      skinMat,
      skinMat,
      faceMat,
      skinMat,
    ]);
    headMesh.castShadow = true;
    headGroup.add(headMesh);

    if (
      id !== 'tokoyami' &&
      id !== 'afo' &&
      id !== 'twice' &&
      id !== 'kurogiri' &&
      id !== 'overhaul' &&
      app.faceAccessory !== 'half_mask'
    ) {
      const nose = new THREE.Mesh(SHARED_NOSE_GEO, skinMat);
      nose.position.set(0, -0.02, 0.17);
      headGroup.add(nose);
    }

    if (id === 'overhaul') {
      const beak = new THREE.Mesh(new THREE.ConeGeometry(0.08, 0.24, 5), pbrMat('#1f2937', 0.6, 0.3, undefined, 0, true));
      beak.rotation.x = Math.PI / 2 + 0.25;
      beak.position.set(0, -0.06, 0.24);
      headGroup.add(beak);
    }

    if (id === 'shigaraki') {
      const hand = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.14, 0.05), pbrMat('#cbd5e1', 0.85, 0.02, undefined, 0, true));
      hand.position.set(0, -0.02, 0.17);
      headGroup.add(hand);
    }

    const fallbackHairStyle: HairStyleConfig['style'] =
      app.hairStyle ??
      (app.heroStyle === 'allmight'
        ? 'allmight_v'
        : app.heroStyle === 'dual'
        ? 'todoroki_split'
        : app.heroStyle === 'mask'
        ? 'skull_helmet'
        : 'spiky');

    const hairCfg: HairStyleConfig =
      ICONIC_HAIR[id] ?? {
        color: app.hairColor ?? (app.heroStyle === 'allmight' ? '#facc15' : app.capeColor),
        secondary: app.hairSecondaryColor ?? (fallbackHairStyle === 'todoroki_split' ? '#dc2626' : undefined),
        style: fallbackHairStyle,
      };
    addSculptedHair(headGroup, hairCfg, id);

    // Custom Head Gear (Horns, Rabbit Ears, Crown, Halo, Tophat)
    if (isCustom && app.headGear && app.headGear !== 'none') {
      if (app.headGear === 'horns') {
        const hornMat = pbrMat(app.auraColor, 0.4, 0.2, app.auraColor, 0.4, true);
        for (const sx of [-1, 1]) {
          const horn = new THREE.Mesh(new THREE.ConeGeometry(0.05, 0.28, 5), hornMat);
          horn.position.set(sx * 0.14, 0.30, 0.04);
          horn.rotation.z = sx * -0.42;
          headGroup.add(horn);
        }
      } else if (app.headGear === 'rabbit_ears') {
        const earMat = pbrMat(app.hairColor ?? '#f8fafc', 0.8, 0.02, undefined, 0, true);
        for (const sx of [-1, 1]) {
          const ear = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.44, 0.06), earMat);
          ear.position.set(sx * 0.1, 0.42, 0);
          ear.rotation.z = sx * -0.15;
          headGroup.add(ear);
        }
      } else if (app.headGear === 'crown') {
        const crownMat = pbrMat('#facc15', 0.25, 0.85, '#eab308', 0.3, true);
        const band = new THREE.Mesh(new THREE.CylinderGeometry(0.19, 0.17, 0.12, 6), crownMat);
        band.position.y = 0.27;
        headGroup.add(band);
      } else if (app.headGear === 'halo') {
        const haloMesh = new THREE.Mesh(
          new THREE.TorusGeometry(0.22, 0.032, 6, 16),
          pbrMat(app.auraColor, 0.2, 0.1, app.auraColor, 1.8, true)
        );
        haloMesh.rotation.x = Math.PI / 2;
        haloMesh.position.y = 0.40;
        headGroup.add(haloMesh);
      } else if (app.headGear === 'tophat') {
        const hatMat = pbrMat('#0f172a', 0.7, 0.1, undefined, 0, true);
        const brim = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.28, 0.04, 10), hatMat);
        brim.position.y = 0.22;
        headGroup.add(brim);
        const cyl = new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.16, 0.32, 10), hatMat);
        cyl.position.y = 0.40;
        headGroup.add(cyl);
        const band = new THREE.Mesh(new THREE.CylinderGeometry(0.176, 0.176, 0.06, 10), accentMat);
        band.position.y = 0.28;
        headGroup.add(band);
      }
    }

    bodyRoot.add(headGroup);
  }

  // Final realistic human scale & body build proportions
  const finalScale = Math.max(0.68, Math.min(2.15, (app.scale || 1.0) * 1.05));
  if (isCustom && build === 'tall') {
    bodyRoot.scale.set(finalScale * 0.96, finalScale * 1.14, finalScale * 0.96);
  } else if (isCustom && build === 'slim') {
    bodyRoot.scale.set(finalScale * 0.9, finalScale * 0.98, finalScale * 0.9);
  } else if (isCustom && build === 'muscular') {
    bodyRoot.scale.set(finalScale * 1.12, finalScale * 1.08, finalScale * 1.08);
  } else {
    bodyRoot.scale.setScalar(finalScale);
  }

  return g;
}
