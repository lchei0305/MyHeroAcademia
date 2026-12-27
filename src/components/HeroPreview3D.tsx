import { useEffect, useRef } from 'react';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { createMhaCharacterFigure, type ModelResources } from '../render/models';
import { createContactShadowTexture } from '../render/textures';
import type { CustomHeroTemplate, Person } from '../sim/types';

interface HeroPreview3DProps {
  template: CustomHeroTemplate;
}

function buildPreviewPerson(t: CustomHeroTemplate): Person {
  return {
    id: 'preview-hero',
    name: t.name || '英雄預覽',
    title: t.title,
    isCustomHero: true,
    gender: t.gender ?? 'M',
    age: 18,
    lifespan: 95,
    alive: true,
    generation: 1,
    factionId: t.factionId,
    settlementId: 'preview',
    role: t.role,
    personality: t.personality,
    quirk: {
      id: 'preview-q',
      name: t.quirkName || '個性',
      element: t.quirkElement,
      rank: t.quirkRank,
      color: t.auraColor,
      powerScore: 95,
      description: '',
      signatureMove: t.signatureMove,
    },
    alignment: t.alignment,
    emotion: 'determined',
    morale: 100,
    hp: 100,
    maxHp: 100,
    energy: 100,
    fame: 100,
    rescues: 0,
    defeats: 0,
    buildingsContributed: 0,
    researchContributed: 0,
    x: 0,
    z: 0,
    targetX: 0,
    targetZ: 0,
    facing: 0,
    walkPhase: 0,
    walkSpeed: 1,
    dwellTimer: 0,
    scheduleState: 'patrol',
    action: 'patrol',
    actionTimer: 0,
    combatCooldown: 0,
    memories: [],
    customAppearance: {
      suitColor: t.suitColor,
      suitSecondaryColor: t.suitSecondaryColor,
      bootsColor: t.bootsColor,
      capeColor: t.capeColor,
      auraColor: t.auraColor,
      scale: 1.05,
      heroStyle: t.heroStyle,
      bodyBuild: t.bodyBuild,
      skinTone: t.skinTone,
      hairStyle: t.hairStyle,
      hairColor: t.hairColor,
      hairSecondaryColor: t.hairSecondaryColor,
      eyeStyle: t.eyeStyle,
      eyeColor: t.eyeColor,
      rightEyeColor: t.rightEyeColor,
      mouthStyle: t.mouthStyle,
      faceAccessory: t.faceAccessory,
      costumeStyle: t.costumeStyle,
      backGear: t.backGear,
      headGear: t.headGear,
      handGear: t.handGear,
    },
  };
}

export function HeroPreview3D({ template }: HeroPreview3DProps) {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const heroGroupRef = useRef<THREE.Group | null>(null);
  const sceneRef = useRef<THREE.Scene | null>(null);
  const modelResRef = useRef<ModelResources | null>(null);
  const ringMatRef = useRef<THREE.MeshBasicMaterial | null>(null);
  const yawRef = useRef(0.35);
  const draggingRef = useRef(false);
  const lastXRef = useRef(0);
  const dirtyRef = useRef(true);

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const isSoftwareGl = (() => {
      const gl = document.createElement('canvas').getContext('webgl2');
      if (!gl) return true;
      const ext = gl.getExtension('WEBGL_debug_renderer_info');
      const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
      const gpu = String(gl.getParameter(param));
      gl.getExtension('WEBGL_lose_context')?.loseContext();
      return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
    })();

    const w = Math.max(200, container.clientWidth || 260);
    const h = Math.max(200, container.clientHeight || 280);

    const renderer = new THREE.WebGLRenderer({
      antialias: !isSoftwareGl,
      alpha: true,
      powerPreference: 'high-performance',
    });
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.15;
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    renderer.setSize(w, h);
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    sceneRef.current = scene;

    const pmrem = new THREE.PMREMGenerator(renderer);
    scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    pmrem.dispose();

    const camera = new THREE.PerspectiveCamera(34, w / h, 0.1, 40);
    camera.position.set(0, 1.48, 3.85);
    camera.lookAt(0, 1.02, 0);

    const hemi = new THREE.HemisphereLight(0xcbe5ff, 0x1e293b, 0.85);
    scene.add(hemi);

    const key = new THREE.DirectionalLight(0xfff7e6, 2.2);
    key.position.set(3, 5, 4);
    scene.add(key);

    const rim = new THREE.DirectionalLight(0x38bdf8, 1.25);
    rim.position.set(-3, 3, -3);
    scene.add(rim);

    // Stylish manga hexagonal hero pedestal
    const pedestal = new THREE.Mesh(
      new THREE.CylinderGeometry(0.95, 1.08, 0.22, 6),
      new THREE.MeshStandardMaterial({
        color: '#0f172a',
        roughness: 0.45,
        metalness: 0.55,
        flatShading: true,
      })
    );
    pedestal.position.y = -0.11;
    scene.add(pedestal);

    const ringMat = new THREE.MeshBasicMaterial({
      color: template.auraColor,
      side: THREE.DoubleSide,
    });
    ringMatRef.current = ringMat;
    const pedestalRing = new THREE.Mesh(
      new THREE.RingGeometry(0.86, 0.96, 6).rotateX(-Math.PI / 2),
      ringMat
    );
    pedestalRing.position.y = 0.012;
    scene.add(pedestalRing);

    const dummyMat = new THREE.MeshStandardMaterial({ color: '#64748b' });
    const dummyTex = createContactShadowTexture();
    modelResRef.current = {
      shadowTex: dummyTex,
      officeMat: dummyMat,
      residentialMat: dummyMat,
      industrialMat: dummyMat,
      uaGlassMat: dummyMat,
      uaSignTex: dummyTex,
      hosuSignTex: dummyTex,
      kaminoSignTex: dummyTex,
    };

    const holder = new THREE.Group();
    scene.add(holder);
    heroGroupRef.current = holder;

    const onDown = (e: PointerEvent) => {
      draggingRef.current = true;
      lastXRef.current = e.clientX;
    };
    const onMove = (e: PointerEvent) => {
      if (!draggingRef.current) return;
      const dx = e.clientX - lastXRef.current;
      lastXRef.current = e.clientX;
      yawRef.current += dx * 0.014;
      dirtyRef.current = true;
    };
    const onUp = () => {
      draggingRef.current = false;
    };

    const dom = renderer.domElement;
    dom.style.cursor = 'grab';
    dom.addEventListener('pointerdown', onDown);
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);

    const ro = new ResizeObserver(() => {
      const nw = Math.max(180, container.clientWidth);
      const nh = Math.max(180, container.clientHeight);
      camera.aspect = nw / nh;
      camera.updateProjectionMatrix();
      renderer.setSize(nw, nh);
      dirtyRef.current = true;
    });
    ro.observe(container);

    let disposed = false;
    let rafId = 0;
    let t0 = performance.now();

    const animate = () => {
      if (disposed) return;
      const now = performance.now();
      const dt = Math.min(0.08, (now - t0) / 1000);
      t0 = now;

      if (!draggingRef.current && !isSoftwareGl) {
        yawRef.current += dt * 0.55;
      }
      if (heroGroupRef.current) {
        heroGroupRef.current.rotation.y = yawRef.current;
      }

      if (!isSoftwareGl || dirtyRef.current) {
        renderer.render(scene, camera);
        dirtyRef.current = false;
      }

      if (isSoftwareGl) {
        rafId = window.setTimeout(animate, 120);
      } else {
        rafId = requestAnimationFrame(animate);
      }
    };
    animate();

    return () => {
      disposed = true;
      cancelAnimationFrame(rafId);
      window.clearTimeout(rafId);
      ro.disconnect();
      dom.removeEventListener('pointerdown', onDown);
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      dummyMat.dispose();
      dummyTex.dispose();
      ringMat.dispose();
      renderer.dispose();
      if (dom.parentNode === container) container.removeChild(dom);
      heroGroupRef.current = null;
      sceneRef.current = null;
      modelResRef.current = null;
    };
  }, []);

  // Rebuild live 3D preview figure whenever customization changes
  useEffect(() => {
    const holder = heroGroupRef.current;
    const res = modelResRef.current;
    if (!holder || !res) return;

    while (holder.children.length > 0) {
      holder.remove(holder.children[0]);
    }
    const fig = createMhaCharacterFigure(buildPreviewPerson(template), res);
    holder.add(fig);
    if (ringMatRef.current) {
      ringMatRef.current.color.set(template.auraColor || '#38bdf8');
    }
    dirtyRef.current = true;
  }, [template]);

  return (
    <div className="relative w-full h-full min-h-[220px] sm:min-h-[300px] comic-halftone bg-[#0e172a] overflow-hidden select-none">
      <div ref={mountRef} className="w-full h-full" />
      <div className="pointer-events-none absolute top-2.5 left-2.5 px-2 py-0.5 text-[10px] font-black tracking-wider uppercase bg-amber-400 text-slate-950 border-2 border-slate-950 shadow-[2px_2px_0_#05080f] -skew-x-6">
        3D LIVE PREVIEW
      </div>
      <div className="pointer-events-none absolute bottom-2 left-1/2 -translate-x-1/2 px-2.5 py-0.5 text-[10px] font-bold text-slate-200 bg-slate-950/85 border border-slate-700 rounded whitespace-nowrap">
        左右拖曳旋轉預覽角色
      </div>
    </div>
  );
}
