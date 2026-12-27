/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useCallback, useEffect, useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  Compass,
  Eye,
  EyeOff,
  FastForward,
  Flame,
  Gamepad2,
  Hammer,
  Heart,
  Home,
  Menu,
  Moon,
  MousePointer2,
  Pause,
  Play,
  RotateCcw,
  Skull,
  Sparkles,
  Sun,
  Sunset,
  UserPlus,
  Volume2,
  VolumeX,
  Waves,
  X,
  Zap,
} from 'lucide-react';
import { HeroForgeModal } from './components/HeroForgeModal';
import { InspectorPanel } from './components/InspectorPanel';
import { StoryBroadcastBanner } from './components/StoryOverlay';
import { TacticalFlashpointCard } from './components/TacticalFlashpointCard';
import { WorldRenderer } from './render/WorldRenderer';
import { soundEngine } from './sim/audio';
import { DEFAULT_HERO_PRESETS, ERA_INFO, FACTION_LIST, STORY_ARCS } from './sim/constants';
import { WorldSimulation } from './sim/engine';
import type {
  CustomHeroTemplate,
  GodTool,
  LightingPreset,
  SelectionTarget,
  TacticalOrderType,
  WorldSnapshot,
} from './sim/types';

const STORAGE_KEY_HEROES = 'dustworld_custom_heroes_v2';
const SPEED_CYCLE = [1, 10, 100, 1000] as const;

const TOOL_LABELS: Record<GodTool, string> = {
  inspect: '點選',
  awaken: '覺醒',
  bless: '賜福',
  raid: '敵襲',
  meteor: '隕石',
  settle: '建鎮',
  reclaim: '填海',
  deployHero: '降臨',
};

type MenuTab = 'ranking' | 'chronicle' | 'story' | 'help';

export default function App() {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const simRef = useRef<WorldSimulation | null>(null);
  const rendererRef = useRef<WorldRenderer | null>(null);

  const [snapshot, setSnapshot] = useState<WorldSnapshot | null>(null);
  const [speed, setSpeed] = useState<number>(1);
  const [lastPlaySpeed, setLastPlaySpeed] = useState<number>(1);
  const [activeTool, setActiveTool] = useState<GodTool>('inspect');
  const [lighting, setLighting] = useState<LightingPreset>('noon');
  const [soundOn, setSoundOn] = useState(true);

  const [selection, setSelection] = useState<SelectionTarget>(null);
  const [followPersonId, setFollowPersonId] = useState<string | null>(null);
  const [menuOpen, setMenuOpen] = useState(false);
  const [menuTab, setMenuTab] = useState<MenuTab>('ranking');
  const [rosterFilter, setRosterFilter] = useState<'student_1a' | 'pro_hero' | 'villain' | 'civilian'>('student_1a');
  const [bottomSheet, setBottomSheet] = useState<'tools' | 'jump' | null>(null);
  const [uiHidden, setUiHidden] = useState(false);

  const [heroModalOpen, setHeroModalOpen] = useState(false);
  const [pendingHero, setPendingHero] = useState<CustomHeroTemplate | null>(null);
  const [hintText, setHintText] = useState<string | null>(null);

  const selectionRef = useRef<SelectionTarget>(null);
  const pendingHeroRef = useRef<CustomHeroTemplate | null>(null);

  const [heroPresets, setHeroPresets] = useState<CustomHeroTemplate[]>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY_HEROES);
      if (saved) {
        const parsed = JSON.parse(saved) as CustomHeroTemplate[];
        if (Array.isArray(parsed) && parsed.length > 0) return parsed;
      }
    } catch {
      // ignore storage errors
    }
    return DEFAULT_HERO_PRESETS;
  });

  useEffect(() => {
    selectionRef.current = selection;
    rendererRef.current?.setSelectedTarget(selection);
  }, [selection]);

  useEffect(() => {
    pendingHeroRef.current = pendingHero;
  }, [pendingHero]);

  useEffect(() => {
    rendererRef.current?.setSimSpeed(speed);
  }, [speed]);

  useEffect(() => {
    rendererRef.current?.setActiveTool(activeTool);
  }, [activeTool]);

  useEffect(() => {
    rendererRef.current?.setLightingPreset(lighting);
  }, [lighting]);

  useEffect(() => {
    rendererRef.current?.setFollowPerson(followPersonId);
  }, [followPersonId]);

  useEffect(() => {
    soundEngine.enabled = soundOn;
  }, [soundOn]);

  const showToast = useCallback((msg: string) => {
    setHintText(msg);
  }, []);

  useEffect(() => {
    if (!hintText) return;
    const t = window.setTimeout(() => setHintText(null), 2800);
    return () => window.clearTimeout(t);
  }, [hintText]);

  const refreshSnapshot = useCallback(() => {
    const sim = simRef.current;
    if (!sim) return;
    const sel = selectionRef.current;
    setSnapshot(
      sim.getSnapshot(
        sel?.kind === 'person' ? sel.id : null,
        sel?.kind === 'settlement' ? sel.id : null
      )
    );
  }, []);

  const activeStoryId = snapshot?.activeStoryEvent?.id ?? null;
  useEffect(() => {
    if (!activeStoryId) return;
    const t = window.setTimeout(() => {
      simRef.current?.dismissStoryEvent();
      refreshSnapshot();
    }, 4500);
    return () => window.clearTimeout(t);
  }, [activeStoryId, refreshSnapshot]);

  // Initialize simulation + Three.js renderer ONCE
  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const sim = new WorldSimulation(2026);
    sim.onSound = (kind) => {
      if (kind === 'awaken') soundEngine.playAwaken();
      else if (kind === 'hero') soundEngine.playHeroDrop();
      else if (kind === 'impact') soundEngine.playImpact();
      else if (kind === 'era') soundEngine.playEraUp();
      else if (kind === 'bless') soundEngine.playBless();
    };
    sim.onStoryTriggered = (ev) => {
      rendererRef.current?.focusPoint(ev.focusX, ev.focusZ, 28);
      refreshSnapshot();
    };
    simRef.current = sim;

    const renderer = new WorldRenderer(container, sim, {
      onSelect: (target) => {
        soundEngine.playClick();
        setBottomSheet(null);
        setSelection(target);
        if (!target) setFollowPersonId(null);
        setSnapshot(
          sim.getSnapshot(
            target?.kind === 'person' ? target.id : null,
            target?.kind === 'settlement' ? target.id : null
          )
        );
      },
      onToolApplied: (tool, x, z) => {
        if (tool === 'awaken') {
          const n = sim.triggerAwakenPulse(x, z);
          showToast(n > 0 ? `覺醒脈衝影響了 ${n} 位居民` : '附近沒有可覺醒的居民');
        } else if (tool === 'bless') {
          sim.triggerBlessing(x, z);
          showToast('天降賜福：周邊居民恢復並加速戰後重建');
        } else if (tool === 'raid') {
          sim.triggerVillainRaid(x, z);
          showToast('敵聯突襲小隊已降臨！注意戰況指令');
        } else if (tool === 'meteor') {
          sim.triggerMeteor(x, z);
          showToast('隕石墜落！周邊建築嚴重受創');
        } else if (tool === 'settle') {
          if (sim.terrain.isWalkable(x, z)) {
            const s = sim.createSettlement('freefolk', x, z);
            renderer.syncWorldMeshes();
            showToast(`新據點「${s.name}」已建立並規劃陸地公路`);
          } else {
            showToast('請點擊平坦陸地以建立城市');
          }
        } else if (tool === 'reclaim') {
          const res = sim.triggerReclaimLand(x, z);
          renderer.syncWorldMeshes();
          if (res.settlement) {
            showToast(`填海成功！人工島「${res.settlement.name}」與跨海大橋落成`);
          } else {
            showToast('已填海擴大海岸線！周邊城市將向外延伸');
          }
        } else if (tool === 'deployHero' && pendingHeroRef.current) {
          const hero = sim.deployCustomHero(pendingHeroRef.current, x, z);
          setSelection({ kind: 'person', id: hero.id });
          setFollowPersonId(hero.id);
          setActiveTool('inspect');
          setPendingHero(null);
          renderer.focusPoint(hero.x, hero.z, 12);
          showToast(`${hero.name} 已降臨塵世！可點「親自操控」上場作戰`);
        }
        setSnapshot(
          sim.getSnapshot(
            selectionRef.current?.kind === 'person' ? selectionRef.current.id : null,
            selectionRef.current?.kind === 'settlement' ? selectionRef.current.id : null
          )
        );
      },
    });
    renderer.onSnapshot = () => refreshSnapshot();
    sim.onNewBuilding = (b) => renderer.addBuildingMesh(b);
    rendererRef.current = renderer;

    setSnapshot(sim.getSnapshot(null, null));

    return () => {
      renderer.dispose();
      rendererRef.current = null;
      simRef.current = null;
    };
  }, [refreshSnapshot, showToast]);

  // Keyboard shortcuts for desktop users (Space only pauses when NOT directly controlling a hero!)
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLSelectElement) return;
      if (e.code === 'Space' && !simRef.current?.controlledHeroId) {
        e.preventDefault();
        setSpeed((s) => (s === 0 ? lastPlaySpeed : 0));
      } else if (e.key === 'Escape') {
        if (simRef.current?.controlledHeroId) {
          simRef.current.setControlledHero(null);
          rendererRef.current?.setVirtualMove(0, 0);
          refreshSnapshot();
          showToast('已切回上帝觀戰視角');
          return;
        }
        setHeroModalOpen(false);
        setMenuOpen(false);
        setBottomSheet(null);
        setActiveTool('inspect');
        setPendingHero(null);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [lastPlaySpeed, refreshSnapshot, showToast]);

  const handleTogglePause = () => {
    soundEngine.playClick();
    if (speed === 0) {
      setSpeed(lastPlaySpeed);
    } else {
      setLastPlaySpeed(speed);
      setSpeed(0);
    }
  };

  const handleCycleSpeed = () => {
    soundEngine.playClick();
    const cur = speed === 0 ? lastPlaySpeed : speed;
    const idx = SPEED_CYCLE.indexOf(cur as (typeof SPEED_CYCLE)[number]);
    const next = SPEED_CYCLE[(idx + 1) % SPEED_CYCLE.length];
    setLastPlaySpeed(next);
    setSpeed(next);
  };

  const handleJumpYears = () => {
    const sim = simRef.current;
    if (!sim) return;
    soundEngine.playClick();
    sim.step(10, false);
    rendererRef.current?.syncWorldMeshes();
    refreshSnapshot();
    showToast(`躍進 10 年（第 ${Math.floor(sim.year)} 年 · ${sim.settlements.length} 座城市）`);
  };

  const handleSelectHeroById = (id: string) => {
    const p = simRef.current?.getPersonById(id);
    if (!p) return;
    soundEngine.playClick();
    setMenuOpen(false);
    setBottomSheet(null);
    setSelection({ kind: 'person', id: p.id });
    setFollowPersonId(p.id);
    rendererRef.current?.focusPoint(p.x, p.z, 8.2);
  };

  const handleSelectSettlementById = (id: string) => {
    const s = simRef.current?.getSettlementById(id);
    if (!s) return;
    soundEngine.playClick();
    setMenuOpen(false);
    setBottomSheet(null);
    setFollowPersonId(null);
    setSelection({ kind: 'settlement', id: s.id });
    rendererRef.current?.focusPoint(s.x, s.z, 24);
  };

  const handleToggleDirectControl = (personId: string) => {
    const sim = simRef.current;
    if (!sim) return;
    soundEngine.playClick();
    if (sim.controlledHeroId === personId) {
      sim.setControlledHero(null);
      rendererRef.current?.setVirtualMove(0, 0);
      showToast('已切回上帝觀戰視角');
    } else {
      const ok = sim.setControlledHero(personId);
      if (ok) {
        const p = sim.getPersonById(personId);
        setMenuOpen(false);
        setBottomSheet(null);
        if (speed === 0) setSpeed(1);
        else if (speed > 10) setSpeed(1);
        if (p) rendererRef.current?.focusPoint(p.x, p.z, 11);
        showToast(`已進入操控模式！WASD／方向鍵移動，空白鍵或右下角施放必殺技`);
      }
    }
    refreshSnapshot();
  };

  const handleExitDirectControl = () => {
    soundEngine.playClick();
    simRef.current?.setControlledHero(null);
    rendererRef.current?.setVirtualMove(0, 0);
    refreshSnapshot();
    showToast('已切回上帝觀戰視角');
  };

  const handleHeroBurst = () => {
    const res = rendererRef.current?.triggerHeroBurst();
    if (res && res.moveName) {
      showToast(
        res.hits > 0
          ? `必殺技「${res.moveName}」命中 ${res.hits} 名敵人！`
          : `發動「${res.moveName}」！`
      );
      refreshSnapshot();
    }
  };

  const handleFlashpointOrder = (order: TacticalOrderType) => {
    soundEngine.playClick();
    simRef.current?.applyFlashpointOrder(order);
    const fp = simRef.current?.activeFlashpoint;
    if (fp) rendererRef.current?.focusPoint(fp.x, fp.z, 20);
    refreshSnapshot();
  };

  const handleResetWorld = () => {
    const sim = simRef.current;
    if (!sim) return;
    soundEngine.playClick();
    sim.reset(Math.floor(Math.random() * 99999) + 1);
    setSelection(null);
    setFollowPersonId(null);
    setActiveTool('inspect');
    setMenuOpen(false);
    rendererRef.current?.setVirtualMove(0, 0);
    rendererRef.current?.syncWorldMeshes();
    rendererRef.current?.resetCamera();
    refreshSnapshot();
    showToast('已重塑全新世界');
  };

  const handleSavePreset = (template: CustomHeroTemplate) => {
    const updated = [template, ...heroPresets.filter((p) => p.name !== template.name)].slice(0, 12);
    setHeroPresets(updated);
    try {
      localStorage.setItem(STORAGE_KEY_HEROES, JSON.stringify(updated));
    } catch {
      // ignore
    }
    soundEngine.playBless();
    showToast(`已儲存造型範本「${template.name}」`);
  };

  const handleDeletePreset = (id: string) => {
    const updated = heroPresets.filter((p) => p.id !== id);
    setHeroPresets(updated);
    try {
      localStorage.setItem(STORAGE_KEY_HEROES, JSON.stringify(updated));
    } catch {
      // ignore
    }
  };

  const handleStartDeployMode = (template: CustomHeroTemplate) => {
    setPendingHero(template);
    setHeroModalOpen(false);
    setActiveTool('deployHero');
    showToast(`點擊陸地讓「${template.name}」降臨`);
  };

  const handleInstantDeploy = (template: CustomHeroTemplate) => {
    const sim = simRef.current;
    if (!sim) return;
    const targetTown =
      sim.settlements.find((s) => s.factionId === template.factionId) || sim.settlements[0];
    const pt = targetTown
      ? sim.terrain.findWalkablePoint(targetTown.x, targetTown.z, 7, sim.rng)
      : { x: 0, z: 0 };
    const hero = sim.deployCustomHero(template, pt.x, pt.z);
    setHeroModalOpen(false);
    setSelection({ kind: 'person', id: hero.id });
    setFollowPersonId(hero.id);
    rendererRef.current?.focusPoint(hero.x, hero.z, 11);
    refreshSnapshot();
    showToast(`${hero.name} 已降臨於${targetTown?.name ?? '大陸中心'}！`);
  };

  const stats = snapshot?.stats;
  const controlledHero =
    snapshot?.controlledHeroId
      ? simRef.current?.getPersonById(snapshot.controlledHeroId) ?? null
      : null;

  return (
    <div className="relative w-full h-full overflow-hidden bg-[#060a14]">
      {/* Dedicated Full-Screen 3D WebGL Canvas */}
      <div ref={mountRef} className="absolute inset-0 w-full h-full" />

      {/* PURE VIEW RESTORE BUTTON */}
      {uiHidden && (
        <button
          type="button"
          onClick={() => setUiHidden(false)}
          className="fixed top-2.5 right-2.5 z-30 flex items-center gap-1 px-3 h-8 text-[11px] font-black rounded bg-amber-400 text-slate-950 comic-btn cursor-pointer"
        >
          <Eye className="w-3.5 h-3.5" />
          <span>顯示介面</span>
        </button>
      )}

      {/* ULTRA-SLIM MANGA/ANIME SINGLE-ROW TOP BAR (44px tall, crisp comic ink border!) */}
      {!uiHidden && (
        <header
          className="fixed top-0 left-0 right-0 z-20 h-11 px-2.5 sm:px-4 flex items-center justify-between gap-1.5 border-b-2 border-slate-950 shadow-[0_3px_0_#05080f]"
          style={{ backgroundColor: 'rgba(10, 16, 30, 0.94)' }}
        >
          {/* Left: Manga Emblem + Live World Readout */}
          <div className="flex items-center gap-2 min-w-0 text-[11px] sm:text-xs tabular-nums">
            <span className="hidden sm:inline-flex items-center px-2 py-0.5 bg-amber-400 text-slate-950 font-black tracking-wide -skew-x-6 border border-slate-950 shadow-[2px_2px_0_#05080f] whitespace-nowrap">
              我英塵世
            </span>
            {stats && (
              <div className="flex items-center gap-1.5 text-slate-100 font-bold truncate">
                <span className="font-mono font-black text-amber-300">Y{stats.year}</span>
                <span aria-hidden="true" className="text-slate-600">/</span>
                <span>{stats.population}人</span>
                <span aria-hidden="true" className="text-slate-600">/</span>
                <span className="text-sky-300">{stats.settlementCount}城</span>
                {(stats.damagedBuildings > 0 || stats.rebuildingBuildings > 0) && (
                  <>
                    <span aria-hidden="true" className="text-slate-600 hidden sm:inline">/</span>
                    <span className="hidden sm:inline-flex items-center gap-1 text-amber-300">
                      <Hammer className="w-3 h-3" />
                      重建{stats.rebuildingBuildings}
                      {stats.damagedBuildings > 0 ? `·損${stats.damagedBuildings}` : ''}
                    </span>
                  </>
                )}
              </div>
            )}
          </div>

          {/* Right: Pure View + Hero Studio CTA + Unified Menu */}
          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => {
                soundEngine.playClick();
                setMenuOpen(false);
                setBottomSheet(null);
                setUiHidden(true);
              }}
              className="flex items-center justify-center w-8 h-8 rounded bg-slate-800 text-slate-200 hover:bg-slate-700 comic-btn cursor-pointer"
              title="隱藏介面（純淨上帝觀戰視野）"
              aria-label="隱藏介面"
            >
              <EyeOff className="w-3.5 h-3.5" />
            </button>

            <button
              type="button"
              onClick={() => {
                soundEngine.playClick();
                setBottomSheet(null);
                setHeroModalOpen(true);
              }}
              className="flex items-center gap-1 px-2.5 h-8 text-[11px] font-black rounded bg-amber-400 hover:bg-amber-300 text-slate-950 comic-btn cursor-pointer whitespace-nowrap"
            >
              <UserPlus className="w-3.5 h-3.5" />
              <span>自創英雄</span>
            </button>

            <button
              type="button"
              onClick={() => {
                soundEngine.playClick();
                setBottomSheet(null);
                setMenuOpen((o) => !o);
              }}
              className={`flex items-center gap-1 px-2.5 h-8 text-[11px] font-black rounded comic-btn cursor-pointer whitespace-nowrap ${
                menuOpen
                  ? 'bg-sky-400 text-slate-950'
                  : 'bg-slate-800 text-white hover:bg-slate-700'
              }`}
            >
              {menuOpen ? <X className="w-3.5 h-3.5" /> : <Menu className="w-3.5 h-3.5" />}
              <span>總覽</span>
            </button>
          </div>
        </header>
      )}

      {/* Direct Hero Control Mode Top Strip (1-tap return to God's-Eye Spectator View!) */}
      {controlledHero && !uiHidden && (
        <div className="fixed top-12 left-1/2 -translate-x-1/2 z-25 flex items-center gap-2 px-3 py-1.5 rounded bg-rose-600 text-white comic-bar whitespace-nowrap">
          <Gamepad2 className="w-3.5 h-3.5 text-amber-300 shrink-0" />
          <span className="text-xs font-black">
            操控中：{controlledHero.heroName || controlledHero.name}
          </span>
          <span className="hidden md:inline text-[11px] text-rose-100">
            (WASD 移動 · Space 必殺技)
          </span>
          <button
            type="button"
            onClick={handleExitDirectControl}
            className="px-2 py-0.5 text-[11px] font-black rounded bg-amber-400 hover:bg-amber-300 text-slate-950 border border-slate-950 cursor-pointer"
          >
            回上帝觀戰
          </button>
        </div>
      )}

      {/* Armed God Tool Instruction Strip */}
      {activeTool !== 'inspect' && !controlledHero && (
        <div
          className="fixed top-13 left-1/2 -translate-x-1/2 z-20 flex items-center gap-3 px-4 py-1.5 rounded bg-amber-400 text-slate-950 comic-bar text-xs font-black whitespace-nowrap"
        >
          <span>
            {activeTool === 'deployHero' && pendingHero
              ? `點擊陸地降臨「${pendingHero.name}」`
              : activeTool === 'reclaim'
              ? '點擊海面或岸邊施放「填海造地」'
              : `點擊地圖施放「${TOOL_LABELS[activeTool]}」`}
          </span>
          <button
            type="button"
            onClick={() => {
              setActiveTool('inspect');
              setPendingHero(null);
            }}
            className="px-2.5 py-0.5 rounded bg-slate-950 text-amber-300 hover:bg-slate-800 cursor-pointer"
          >
            完成
          </button>
        </div>
      )}

      {/* Transient Comic Feedback Toast */}
      {hintText && activeTool === 'inspect' && !controlledHero && (
        <div
          className="fixed top-13 left-1/2 -translate-x-1/2 z-20 px-3.5 py-1.5 rounded comic-bar text-xs font-black text-amber-300 pointer-events-none whitespace-nowrap max-w-[92vw] truncate"
          style={{ backgroundColor: 'rgba(10, 16, 30, 0.96)' }}
        >
          {hintText}
        </div>
      )}

      {/* Autonomous Non-Blocking Story Broadcast Ticker */}
      {snapshot?.activeStoryEvent && !snapshot.activeFlashpoint && !controlledHero && (
        <StoryBroadcastBanner
          event={snapshot.activeStoryEvent}
          onJumpFocus={(x, z) => rendererRef.current?.focusPoint(x, z, 24)}
          onDismiss={() => {
            simRef.current?.dismissStoryEvent();
            refreshSnapshot();
          }}
        />
      )}

      {/* LIVE STATE-DRIVEN TACTICAL FLASHPOINT CARD (Zero Contradiction!) */}
      {snapshot?.activeFlashpoint && !uiHidden && !menuOpen && (
        <TacticalFlashpointCard
          flashpoint={snapshot.activeFlashpoint}
          onOrder={handleFlashpointOrder}
          onFocusBattle={(x, z) => rendererRef.current?.focusPoint(x, z, 20)}
          onDismiss={() => {
            simRef.current?.dismissFlashpoint();
            refreshSnapshot();
          }}
        />
      )}

      {/* Citizen / Hero / City Inspector Card */}
      {!uiHidden && (
        <InspectorPanel
          person={snapshot?.selectedPerson ?? null}
          settlement={snapshot?.selectedSettlement ?? null}
          isFollowing={!!followPersonId && selection?.kind === 'person' && selection.id === followPersonId}
          isControlled={
            !!snapshot?.controlledHeroId &&
            selection?.kind === 'person' &&
            selection.id === snapshot.controlledHeroId
          }
          onClose={() => {
            setSelection(null);
            setFollowPersonId(null);
          }}
          onToggleFollow={(id) => {
            setFollowPersonId((cur) => (cur === id ? null : id));
          }}
          onToggleControl={handleToggleDirectControl}
          onFocusCoords={(x, z) => rendererRef.current?.focusPoint(x, z, 11)}
        />
      )}

      {/* OPTIONAL DIRECT HERO CONTROL PAD (Only visible while directly controlling a hero!) */}
      {controlledHero && !uiHidden && (
        <>
          {/* Compact Virtual D-Pad (bottom-left above thumb bar) */}
          <div className="fixed bottom-16 left-3 z-25 grid grid-cols-3 gap-1 w-32 h-32 select-none">
            <div />
            <DpadButton
              label="上"
              onStart={() => rendererRef.current?.setVirtualMove(0, -1)}
              onEnd={() => rendererRef.current?.setVirtualMove(0, 0)}
            >
              <ArrowUp className="w-4 h-4" />
            </DpadButton>
            <div />
            <DpadButton
              label="左"
              onStart={() => rendererRef.current?.setVirtualMove(-1, 0)}
              onEnd={() => rendererRef.current?.setVirtualMove(0, 0)}
            >
              <ArrowLeft className="w-4 h-4" />
            </DpadButton>
            <div className="rounded bg-slate-950/70 border border-slate-700" />
            <DpadButton
              label="右"
              onStart={() => rendererRef.current?.setVirtualMove(1, 0)}
              onEnd={() => rendererRef.current?.setVirtualMove(0, 0)}
            >
              <ArrowRight className="w-4 h-4" />
            </DpadButton>
            <div />
            <DpadButton
              label="下"
              onStart={() => rendererRef.current?.setVirtualMove(0, 1)}
              onEnd={() => rendererRef.current?.setVirtualMove(0, 0)}
            >
              <ArrowDown className="w-4 h-4" />
            </DpadButton>
            <div />
          </div>

          {/* Big Comic Action Button (bottom-right above thumb bar) */}
          <button
            type="button"
            onClick={handleHeroBurst}
            className="fixed bottom-18 right-4 z-25 px-4 py-3.5 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 comic-btn flex flex-col items-center justify-center cursor-pointer"
          >
            <span className="text-sm font-black tracking-wide leading-none">PLUS ULTRA!!</span>
            <span className="text-[10px] font-bold mt-1">
              {controlledHero.quirk?.signatureMove || '個性必殺技'}
            </span>
          </button>
        </>
      )}

      {/* Unified Overview Drawer (Comic Styled) */}
      {menuOpen && snapshot && (
        <aside
          className="fixed top-13 right-2.5 left-2.5 sm:left-auto sm:w-[365px] bottom-17 z-30 flex flex-col comic-panel text-slate-100 overflow-hidden"
          style={{ backgroundColor: 'rgba(10, 16, 30, 0.97)' }}
        >
          {/* Tabs */}
          <div className="grid grid-cols-4 gap-1 p-2 border-b-2 border-slate-950 bg-[#141f38]">
            {(
              [
                ['ranking', '角色名冊'],
                ['chronicle', '編年史'],
                ['story', '大事件'],
                ['help', '設定說明'],
              ] as const
            ).map(([key, label]) => (
              <button
                key={key}
                type="button"
                onClick={() => {
                  soundEngine.playClick();
                  setMenuTab(key);
                }}
                className={`py-2 text-xs font-black rounded border-2 border-slate-950 transition-colors cursor-pointer ${
                  menuTab === key
                    ? 'bg-amber-400 text-slate-950 shadow-[2px_2px_0_#05080f]'
                    : 'bg-slate-800 text-slate-200 hover:bg-slate-700'
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          <div className="flex-1 overflow-y-auto thin-scroll p-3.5 space-y-3.5">
            {menuTab === 'ranking' && (
              <>
                <div className="flex items-center justify-between text-xs px-2.5 py-1.5 rounded bg-amber-950/50 border border-amber-500/50">
                  <span className="text-amber-300 font-black">和平的象徵</span>
                  <span className="text-white font-black">{snapshot.activeSymbolOfPeace}</span>
                </div>

                {/* 4-Category Roster Filter */}
                <div className="grid grid-cols-4 gap-1">
                  {(
                    [
                      ['student_1a', '1-A全班'],
                      ['pro_hero', '職業英雄'],
                      ['villain', '敵聯合'],
                      ['civilian', '一般市民'],
                    ] as const
                  ).map(([cat, label]) => (
                    <button
                      key={cat}
                      type="button"
                      onClick={() => {
                        soundEngine.playClick();
                        setRosterFilter(cat);
                      }}
                      className={`py-1.5 text-[11px] font-black rounded border-2 border-slate-950 cursor-pointer ${
                        rosterFilter === cat
                          ? 'bg-sky-400 text-slate-950'
                          : 'bg-slate-900 text-slate-200 hover:bg-slate-800'
                      }`}
                    >
                      {label}
                    </button>
                  ))}
                </div>

                <div className="space-y-1.5">
                  {(rosterFilter === 'civilian'
                    ? snapshot.sampleCivilians
                    : snapshot.iconicCast.filter((c) => c.iconicCategory === rosterFilter)
                  ).map((h) => (
                    <button
                      key={h.id}
                      type="button"
                      onClick={() => handleSelectHeroById(h.id)}
                      className="w-full flex items-center justify-between px-3 py-2 rounded border-2 border-slate-950 bg-slate-900 hover:bg-slate-800 hover:border-amber-400 text-left cursor-pointer"
                    >
                      <div className="min-w-0">
                        <div className="text-xs font-black text-white truncate">
                          {h.heroName || h.name}
                        </div>
                        <div className="text-[11px] text-slate-300 truncate">
                          {rosterFilter === 'civilian'
                            ? `${h.civilianJob ?? '市民'} · ${Math.floor(h.age)}歲${h.quirk ? ` · ${h.quirk.name}` : ''}`
                            : `${h.name} · ${h.quirk?.name ?? '無個性'}`}
                        </div>
                      </div>
                      <span className="text-[11px] font-black text-amber-300 shrink-0 ml-2">查看</span>
                    </button>
                  ))}
                </div>

                <div className="h-px bg-slate-700" />
                <div className="space-y-2">
                  <div className="text-xs font-black text-amber-300">
                    擴張中的城市版圖（共 {snapshot.settlements.length} 城）
                  </div>
                  {snapshot.settlements.map((s) => (
                    <button
                      key={s.id}
                      type="button"
                      onClick={() => handleSelectSettlementById(s.id)}
                      className="w-full flex items-center justify-between px-3 py-2 rounded bg-slate-900 border-2 border-slate-950 hover:border-sky-400 text-xs cursor-pointer"
                    >
                      <span className="font-black text-white">{s.name}</span>
                      <span className="text-slate-300 tabular-nums font-bold">
                        {ERA_INFO[s.era].name} · {s.population}人 · 民心{Math.round(s.publicTrust)}%
                      </span>
                    </button>
                  ))}
                </div>
              </>
            )}

            {menuTab === 'chronicle' && (
              <div className="space-y-3">
                {snapshot.recentChronicle.map((ev) => (
                  <button
                    key={ev.id}
                    type="button"
                    onClick={() => {
                      setMenuOpen(false);
                      if (typeof ev.x === 'number' && typeof ev.z === 'number') {
                        rendererRef.current?.focusPoint(ev.x, ev.z, 24);
                      }
                    }}
                    className="w-full text-left pb-3 border-b border-slate-800 last:border-b-0 cursor-pointer"
                  >
                    <div className="flex items-center gap-2 text-xs">
                      <span className="font-mono font-bold text-slate-400">第 {ev.year} 年</span>
                      <span className="font-black" style={{ color: ev.color }}>
                        {ev.title}
                      </span>
                    </div>
                    <p className="text-xs text-slate-200 leading-relaxed mt-1">{ev.detail}</p>
                  </button>
                ))}
              </div>
            )}

            {menuTab === 'story' && (
              <div className="space-y-3">
                <p className="text-xs text-slate-300">
                  所有大事件會隨年份自然爆發，亦可手動點擊觀演並即時下達戰術指令。
                </p>
                {STORY_ARCS.map((arc) => {
                  const done = snapshot.triggeredArcIds.includes(arc.id);
                  return (
                    <div
                      key={arc.id}
                      className="pb-3 border-b border-slate-800 last:border-b-0 space-y-1.5"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <div className="text-[11px] font-black" style={{ color: arc.color }}>
                            第 {arc.chapter} 章 · 第 {arc.triggerYear} 年
                          </div>
                          <div className="text-sm font-black text-white">{arc.title}</div>
                        </div>
                        <button
                          type="button"
                          onClick={() => {
                            const ev = simRef.current?.triggerStoryArc(arc.id);
                            if (ev) {
                              setMenuOpen(false);
                              rendererRef.current?.focusPoint(ev.focusX, ev.focusZ, 26);
                              refreshSnapshot();
                            }
                          }}
                          className="px-3 py-1.5 text-xs font-black rounded bg-amber-400 hover:bg-amber-300 text-slate-950 comic-btn cursor-pointer shrink-0"
                        >
                          {done ? '再現' : '觀演'}
                        </button>
                      </div>
                      <p className="text-xs text-slate-300 leading-relaxed">{arc.summary}</p>
                    </div>
                  );
                })}
              </div>
            )}

            {menuTab === 'help' && (
              <div className="space-y-4 text-xs">
                <div className="space-y-2">
                  <div className="text-sm font-black text-amber-300">玩法與操作指南</div>
                  <div className="space-y-1.5 text-slate-200 leading-relaxed">
                    <p>• <strong>上帝觀戰視角</strong>：預設自由旋轉縮放 3D 地圖，觀察 53 位我英角色與街頭市民各自逛街、巡邏、對話與激戰。</p>
                    <p>• <strong>可選親自操控</strong>：點選任何角色後按「親自操控」，即可用 WASD／虛擬方向鍵移動並施放個性必殺技，隨時一鍵切回上帝視角。</p>
                    <p>• <strong>即時戰術指令</strong>：當城區爆發敵襲時，右上角會出現實況戰況卡，您的「疏散／強攻／調援」指令將直接指揮現場 3D 角色並真實結算民心與戰損。</p>
                    <p>• <strong>戰後都市重建</strong>：戰火受損或化為廢墟的建築，在危機解除後會由工匠前往搭起黃色鷹架與吊車逐步修復。</p>
                    <p>• <strong>填海造地</strong>：城市會隨文明發展自動擴張與填海造島，亦可點「神力 → 填海造地」親手造陸。</p>
                  </div>
                </div>

                <div className="h-px bg-slate-700" />

                <div className="space-y-2">
                  <div className="text-sm font-black text-white">時段光照</div>
                  <div className="grid grid-cols-3 gap-2">
                    {(
                      [
                        ['noon', '白天', Sun],
                        ['sunset', '黃昏', Sunset],
                        ['night', '夜晚', Moon],
                      ] as const
                    ).map(([preset, label, Icon]) => (
                      <button
                        key={preset}
                        type="button"
                        onClick={() => {
                          soundEngine.playClick();
                          setLighting(preset);
                        }}
                        className={`flex items-center justify-center gap-1.5 py-2 rounded font-black comic-btn cursor-pointer ${
                          lighting === preset
                            ? 'bg-amber-400 text-slate-950'
                            : 'bg-slate-800 text-slate-200'
                        }`}
                      >
                        <Icon className="w-4 h-4" />
                        <span>{label}</span>
                      </button>
                    ))}
                  </div>
                </div>

                <div className="space-y-2">
                  <div className="text-sm font-black text-white">四大勢力</div>
                  {FACTION_LIST.map((f) => (
                    <div key={f.id} className="flex items-center justify-between py-1">
                      <span className="font-black" style={{ color: f.bannerColor }}>
                        {f.name}
                      </span>
                      <span className="text-slate-300 tabular-nums font-bold">
                        {snapshot.factionPopulations[f.id]}人 · {ERA_INFO[snapshot.factionEras[f.id]].name}
                      </span>
                    </div>
                  ))}
                </div>

                <div className="grid grid-cols-2 gap-2 pt-2">
                  <button
                    type="button"
                    onClick={() => setSoundOn((s) => !s)}
                    className="flex items-center justify-center gap-1.5 py-2 rounded bg-slate-800 text-white font-black comic-btn cursor-pointer"
                  >
                    {soundOn ? <Volume2 className="w-4 h-4" /> : <VolumeX className="w-4 h-4" />}
                    <span>{soundOn ? '音效：開' : '音效：關'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={handleResetWorld}
                    className="flex items-center justify-center gap-1.5 py-2 rounded bg-rose-700 text-white font-black comic-btn cursor-pointer"
                  >
                    <RotateCcw className="w-4 h-4" />
                    <span>重塑世界</span>
                  </button>
                </div>
              </div>
            )}
          </div>
        </aside>
      )}

      {/* POPOVER SHEET ABOVE BOTTOM BAR: God Tools */}
      {bottomSheet === 'tools' && (
        <div
          className="fixed bottom-16 left-2.5 right-2.5 sm:left-1/2 sm:right-auto sm:-translate-x-1/2 sm:w-[460px] z-30 p-3 comic-panel"
          style={{ backgroundColor: 'rgba(10, 16, 30, 0.97)' }}
        >
          <div className="flex items-center justify-between mb-2">
            <span className="text-xs font-black text-amber-300">選擇上帝神力（選完點擊地圖施放）</span>
            <button
              type="button"
              onClick={() => setBottomSheet(null)}
              className="p-1 text-slate-300 hover:text-white cursor-pointer"
              aria-label="關閉神力選單"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
          <button
            type="button"
            onClick={() => {
              soundEngine.playClick();
              setActiveTool('reclaim');
              setPendingHero(null);
              setBottomSheet(null);
            }}
            className={`w-full mb-2 flex items-center justify-center gap-2 py-2 px-3 text-xs font-black rounded comic-btn cursor-pointer ${
              activeTool === 'reclaim'
                ? 'bg-teal-400 text-slate-950'
                : 'bg-teal-900 text-teal-100 hover:bg-teal-800'
            }`}
          >
            <Waves className="w-4 h-4" />
            <span>填海造地（點海面直接擴建人工島＋跨海大橋）</span>
          </button>
          <div className="grid grid-cols-3 gap-2">
            {(
              [
                ['inspect', '點選觀察', MousePointer2],
                ['awaken', '個性覺醒', Zap],
                ['bless', '天降賜福', Heart],
                ['raid', '敵聯突襲', Skull],
                ['meteor', '隕石天災', Flame],
                ['settle', '建立新城', Home],
              ] as const
            ).map(([tool, label, Icon]) => (
              <button
                key={tool}
                type="button"
                onClick={() => {
                  soundEngine.playClick();
                  setActiveTool(tool);
                  setPendingHero(null);
                  setBottomSheet(null);
                }}
                className={`flex items-center justify-center gap-1.5 py-2 px-2 text-xs font-black rounded comic-btn cursor-pointer ${
                  activeTool === tool
                    ? 'bg-sky-400 text-slate-950'
                    : 'bg-slate-800 text-white hover:bg-slate-700'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                <span>{label}</span>
              </button>
            ))}
          </div>
        </div>
      )}

      {/* POPOVER SHEET ABOVE BOTTOM BAR: Quick Jump */}
      {bottomSheet === 'jump' && snapshot && (
        <div
          className="fixed bottom-16 left-2.5 right-2.5 sm:left-1/2 sm:right-auto sm:-translate-x-1/2 sm:w-[460px] z-30 p-3 comic-panel space-y-2.5 max-h-[52vh] overflow-y-auto thin-scroll"
          style={{ backgroundColor: 'rgba(10, 16, 30, 0.97)' }}
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-black text-amber-300">一鍵切換上帝鏡頭</span>
            <button
              type="button"
              onClick={() => setBottomSheet(null)}
              className="p-1 text-slate-300 hover:text-white cursor-pointer"
              aria-label="關閉傳送選單"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="flex flex-wrap gap-1.5">
            <button
              type="button"
              onClick={() => {
                soundEngine.playClick();
                setFollowPersonId(null);
                simRef.current?.setControlledHero(null);
                setBottomSheet(null);
                rendererRef.current?.resetCamera();
                refreshSnapshot();
              }}
              className="px-3 py-1.5 text-xs font-black rounded bg-amber-400 text-slate-950 comic-btn cursor-pointer"
            >
              全島全景
            </button>
            {snapshot.settlements.map((s) => (
              <button
                key={s.id}
                type="button"
                onClick={() => handleSelectSettlementById(s.id)}
                className="px-3 py-1.5 text-xs font-black rounded bg-slate-800 hover:bg-slate-700 text-white comic-btn cursor-pointer"
              >
                {s.name}
              </button>
            ))}
          </div>

          <div className="h-px bg-slate-700" />
          <div className="flex items-center justify-between gap-1">
            {(
              [
                ['student_1a', '1-A (20人)'],
                ['pro_hero', '職業英雄'],
                ['villain', '敵聯合'],
                ['civilian', '街頭平民'],
              ] as const
            ).map(([cat, label]) => (
              <button
                key={cat}
                type="button"
                onClick={() => {
                  soundEngine.playClick();
                  setRosterFilter(cat);
                }}
                className={`flex-1 py-1.5 text-[11px] font-black rounded border-2 border-slate-950 cursor-pointer ${
                  rosterFilter === cat
                    ? 'bg-sky-400 text-slate-950'
                    : 'bg-slate-900 text-slate-200'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
          <div className="flex flex-wrap gap-1.5">
            {(rosterFilter === 'civilian'
              ? snapshot.sampleCivilians.slice(0, 14)
              : snapshot.iconicCast.filter((c) => c.iconicCategory === rosterFilter)
            ).map((p) => (
              <button
                key={p.id}
                type="button"
                onClick={() => handleSelectHeroById(p.id)}
                className="px-2.5 py-1 text-xs font-bold rounded bg-slate-900 hover:bg-slate-800 text-sky-300 border border-slate-700 cursor-pointer"
              >
                {p.isIconic ? p.name : `${p.name}（${p.civilianJob ?? '市民'}）`}
              </button>
            ))}
          </div>
        </div>
      )}

      {/* ULTRA-SLIM MANGA SINGLE-ROW BOTTOM THUMB BAR */}
      {!uiHidden && (
        <nav
          className="fixed bottom-2.5 left-2.5 right-2.5 sm:left-1/2 sm:right-auto sm:-translate-x-1/2 z-20 flex items-center justify-between gap-1.5 p-1.5 rounded-xl comic-bar"
          style={{ backgroundColor: 'rgba(10, 16, 30, 0.94)' }}
        >
          {/* 1. Play / Pause */}
          <button
            type="button"
            onClick={handleTogglePause}
            className={`flex items-center justify-center gap-1 px-2.5 h-9 text-xs font-black rounded-lg comic-btn cursor-pointer shrink-0 ${
              speed === 0
                ? 'bg-emerald-400 text-slate-950'
                : 'bg-slate-800 text-white hover:bg-slate-700'
            }`}
            aria-label={speed === 0 ? '繼續模擬' : '暫停模擬'}
          >
            {speed === 0 ? <Play className="w-3.5 h-3.5" /> : <Pause className="w-3.5 h-3.5" />}
            <span className="hidden sm:inline">{speed === 0 ? '繼續' : '暫停'}</span>
          </button>

          {/* 2. Speed Cycle + Quick +10 Years */}
          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={handleCycleSpeed}
              className="px-2.5 h-9 text-xs font-mono tabular-nums font-black rounded-lg bg-amber-400 hover:bg-amber-300 text-slate-950 comic-btn cursor-pointer whitespace-nowrap"
              title="點擊切換模擬倍速 (1× / 10× / 100× / 1000×)"
            >
              {speed === 0 ? `${lastPlaySpeed}×` : `${speed}×`}
            </button>

            <button
              type="button"
              onClick={handleJumpYears}
              className="flex items-center gap-1 px-2 h-9 text-[11px] font-black rounded-lg bg-slate-800 hover:bg-slate-700 text-sky-300 comic-btn cursor-pointer whitespace-nowrap"
              title="快轉 10 年觀看版圖擴張與重建"
            >
              <FastForward className="w-3.5 h-3.5" />
              <span>+10年</span>
            </button>
          </div>

          {/* 3. God Tools Sheet Toggle */}
          <button
            type="button"
            onClick={() => {
              soundEngine.playClick();
              setMenuOpen(false);
              setBottomSheet((s) => (s === 'tools' ? null : 'tools'));
            }}
            className={`flex items-center justify-center gap-1 px-2.5 h-9 text-[11px] font-black rounded-lg comic-btn cursor-pointer whitespace-nowrap flex-1 sm:flex-none ${
              bottomSheet === 'tools' || activeTool !== 'inspect'
                ? 'bg-sky-400 text-slate-950'
                : 'bg-slate-800 text-white hover:bg-slate-700'
            }`}
          >
            <Sparkles className="w-3.5 h-3.5 shrink-0" />
            <span>{activeTool === 'inspect' ? '神力' : TOOL_LABELS[activeTool]}</span>
          </button>

          {/* 4. Camera Quick-Jump Sheet Toggle */}
          <button
            type="button"
            onClick={() => {
              soundEngine.playClick();
              setMenuOpen(false);
              setBottomSheet((s) => (s === 'jump' ? null : 'jump'));
            }}
            className={`flex items-center justify-center gap-1 px-2.5 h-9 text-[11px] font-black rounded-lg comic-btn cursor-pointer whitespace-nowrap flex-1 sm:flex-none ${
              bottomSheet === 'jump'
                ? 'bg-sky-400 text-slate-950'
                : 'bg-slate-800 text-white hover:bg-slate-700'
            }`}
          >
            <Compass className="w-3.5 h-3.5 shrink-0" />
            <span>傳送</span>
          </button>
        </nav>
      )}

      {/* Custom Hero 3D Studio Modal */}
      {heroModalOpen && (
        <HeroForgeModal
          presets={heroPresets}
          onClose={() => setHeroModalOpen(false)}
          onDeployClickMode={handleStartDeployMode}
          onInstantDeploy={handleInstantDeploy}
          onSavePreset={handleSavePreset}
          onDeletePreset={handleDeletePreset}
        />
      )}
    </div>
  );
}

function DpadButton({
  label,
  onStart,
  onEnd,
  children,
}: {
  label: string;
  onStart: () => void;
  onEnd: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      aria-label={label}
      onPointerDown={(e) => {
        e.preventDefault();
        onStart();
      }}
      onPointerUp={onEnd}
      onPointerLeave={onEnd}
      onPointerCancel={onEnd}
      className="flex items-center justify-center rounded-lg bg-slate-900/95 active:bg-amber-400 text-white active:text-slate-950 comic-btn cursor-pointer touch-none"
    >
      {children}
    </button>
  );
}
