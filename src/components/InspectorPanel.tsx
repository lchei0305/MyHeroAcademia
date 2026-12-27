import { Crosshair, Eye, Gamepad2, X } from 'lucide-react';
import {
  EMOTION_LABELS,
  ERA_INFO,
  FACTIONS,
  QUIRK_ELEMENT_LABELS,
  ROLE_LABELS,
} from '../sim/constants';
import type { Person, Settlement } from '../sim/types';

interface InspectorPanelProps {
  person: Person | null;
  settlement: Settlement | null;
  isFollowing: boolean;
  isControlled: boolean;
  onClose: () => void;
  onToggleFollow: (personId: string) => void;
  onToggleControl: (personId: string) => void;
  onFocusCoords: (x: number, z: number) => void;
}

const SCHEDULE_LABELS: Record<string, string> = {
  commute: '街頭通勤',
  shop: '逛商店街',
  park: '公園散步',
  shrine: '神社參拜',
  chat: '街坊閒聊',
  home: '居家休息',
  patrol: '城區巡邏',
  repair: '戰後搶修建築',
  evacuate: '緊急疏散中',
  combat: '激戰交鋒中',
};

export function InspectorPanel({
  person,
  settlement,
  isFollowing,
  isControlled,
  onClose,
  onToggleFollow,
  onToggleControl,
  onFocusCoords,
}: InspectorPanelProps) {
  if (!person && !settlement) return null;

  return (
    <aside
      className="fixed left-2.5 right-2.5 sm:right-auto sm:left-4 top-13 z-20 sm:w-[310px] max-h-[48vh] sm:max-h-[calc(100vh-145px)] flex flex-col comic-panel text-slate-100 overflow-hidden"
      style={{ backgroundColor: 'rgba(10, 16, 30, 0.96)' }}
    >
      {person && (
        <>
          <div className="flex items-start justify-between gap-2 px-3.5 py-2.5 border-b-2 border-slate-950 bg-[#141f38]">
            <div className="min-w-0">
              <div className="flex items-center gap-1.5 text-[11px] font-bold text-slate-300">
                <span
                  className="px-1.5 py-0.5 text-[10px] font-black rounded text-slate-950 -skew-x-6"
                  style={{ backgroundColor: FACTIONS[person.factionId].bannerColor }}
                >
                  {FACTIONS[person.factionId].shortName}
                </span>
                <span>{ROLE_LABELS[person.role]}</span>
                {person.isCustomHero && (
                  <span className="text-amber-300 font-black">★降臨者</span>
                )}
              </div>
              <h3 className="text-base font-black text-white truncate mt-1">
                {person.heroName || person.name}
                {!person.alive && <span className="text-xs font-normal text-slate-400 ml-1.5">已故</span>}
              </h3>
              {person.heroName && person.heroName !== person.name && (
                <div className="text-[11px] text-slate-400">本名：{person.name}</div>
              )}
              {person.title && (
                <div className="text-xs font-bold text-amber-300">{person.title}</div>
              )}
            </div>
            <button
              type="button"
              onClick={onClose}
              className="p-1.5 rounded bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-950 cursor-pointer shrink-0"
              aria-label="關閉檢視"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="flex-1 overflow-y-auto thin-scroll p-3.5 space-y-3.5">
            {/* Inline status badge + stats */}
            <div className="flex items-center justify-between text-[11px] px-2.5 py-1.5 rounded bg-slate-900 border border-slate-700">
              <span className="text-slate-400 font-bold">目前動態</span>
              <span className="font-black text-sky-300">
                {SCHEDULE_LABELS[person.scheduleState] ?? '自由活動'}
              </span>
            </div>

            <div className="grid grid-cols-3 gap-1.5 text-center">
              <div className="py-1.5 rounded bg-slate-900/90 border border-slate-800">
                <div className="text-[10px] text-slate-400 font-bold">年齡</div>
                <div className="text-xs font-mono tabular-nums font-black text-white">
                  {Math.floor(person.age)} / {person.lifespan}
                </div>
              </div>
              <div className="py-1.5 rounded bg-slate-900/90 border border-slate-800">
                <div className="text-[10px] text-slate-400 font-bold">情緒</div>
                <div className="text-xs font-black text-white">
                  {EMOTION_LABELS[person.emotion]}
                </div>
              </div>
              <div className="py-1.5 rounded bg-slate-900/90 border border-slate-800">
                <div className="text-[10px] text-slate-400 font-bold">名望</div>
                <div className="text-xs font-mono tabular-nums font-black text-amber-300">
                  {Math.floor(person.fame)}
                </div>
              </div>
            </div>

            {/* Quirk section */}
            <div className="p-2.5 rounded bg-slate-900/80 border border-slate-700/90 space-y-1">
              <div className="text-[10px] font-black uppercase tracking-wider text-slate-400">
                QUIRK・個性與必殺技
              </div>
              {person.quirk ? (
                <div>
                  <div className="flex items-baseline justify-between gap-2">
                    <span className="text-sm font-black" style={{ color: person.quirk.color }}>
                      {person.quirk.name}
                    </span>
                    <span className="text-[11px] font-mono font-bold text-slate-200">
                      {person.quirk.rank} 級 · {QUIRK_ELEMENT_LABELS[person.quirk.element]}
                    </span>
                  </div>
                  {person.quirk.signatureMove && (
                    <div className="text-xs font-bold text-amber-300 mt-0.5">
                      必殺技：{person.quirk.signatureMove}
                    </div>
                  )}
                  <p className="text-[11px] text-slate-300 leading-relaxed mt-1">
                    {person.quirk.description}
                  </p>
                </div>
              ) : (
                <div className="text-xs text-slate-300">無個性（仍有機會於青年期覺醒）</div>
              )}
              <div className="text-[11px] text-slate-400 pt-1">
                性格：{person.personality} · 善惡值{' '}
                <span className="font-mono tabular-nums text-slate-100 font-bold">{person.alignment}</span>
              </div>
            </div>

            {/* Records */}
            <div className="flex items-center justify-between text-xs text-slate-300">
              <span>救援 <strong className="text-white font-mono tabular-nums">{person.rescues}</strong></span>
              <span>勝場 <strong className="text-white font-mono tabular-nums">{person.defeats}</strong></span>
              <span>修繕建造 <strong className="text-white font-mono tabular-nums">{Math.floor(person.buildingsContributed)}</strong></span>
            </div>

            {/* Bars */}
            <div className="space-y-2">
              <Meter label="生命值 HP" value={Math.round((person.hp / person.maxHp) * 100)} color="#22c55e" />
              <Meter label="士氣 Morale" value={Math.round(person.morale)} color="#f59e0b" />
            </div>

            {/* Memory Chronicle */}
            <div>
              <div className="text-[11px] font-black text-amber-300 mb-1.5">一生記憶紀錄</div>
              <div className="space-y-1.5">
                {person.memories.map((m) => (
                  <div key={m.id} className="text-[11px] leading-relaxed">
                    <span className="font-mono tabular-nums text-slate-500 mr-1.5 font-bold">
                      Y{m.year}
                    </span>
                    <span className="text-slate-200">{m.text}</span>
                  </div>
                ))}
              </div>
            </div>
          </div>

          {person.alive && (
            <div className="flex items-center gap-1.5 px-3 py-2.5 border-t-2 border-slate-950 bg-[#080d18]">
              <button
                type="button"
                onClick={() => onToggleControl(person.id)}
                className={`flex-1 flex items-center justify-center gap-1 py-2 text-xs font-black rounded comic-btn cursor-pointer whitespace-nowrap ${
                  isControlled
                    ? 'bg-rose-500 text-white'
                    : 'bg-amber-400 text-slate-950 hover:bg-amber-300'
                }`}
              >
                <Gamepad2 className="w-3.5 h-3.5" />
                <span>{isControlled ? '回上帝觀戰' : '親自操控'}</span>
              </button>
              <button
                type="button"
                onClick={() => onToggleFollow(person.id)}
                className={`flex items-center justify-center gap-1 px-2.5 py-2 text-xs font-black rounded comic-btn cursor-pointer whitespace-nowrap ${
                  isFollowing && !isControlled
                    ? 'bg-sky-400 text-slate-950'
                    : 'bg-slate-800 text-slate-100 hover:bg-slate-700'
                }`}
              >
                <Eye className="w-3.5 h-3.5" />
                <span>{isFollowing && !isControlled ? '取消跟隨' : '跟隨'}</span>
              </button>
              <button
                type="button"
                onClick={() => onFocusCoords(person.x, person.z)}
                className="p-2 text-slate-200 bg-slate-800 hover:bg-slate-700 rounded comic-btn cursor-pointer"
                aria-label="定位鏡頭"
              >
                <Crosshair className="w-3.5 h-3.5" />
              </button>
            </div>
          )}
        </>
      )}

      {!person && settlement && (
        <>
          <div className="flex items-start justify-between gap-2 px-3.5 py-2.5 border-b-2 border-slate-950 bg-[#141f38]">
            <div>
              <div className="text-[11px] font-bold text-amber-300">
                {FACTIONS[settlement.factionId].name} · {ERA_INFO[settlement.era].name}
              </div>
              <h3 className="text-base font-black text-white mt-0.5">{settlement.name}</h3>
            </div>
            <button
              type="button"
              onClick={onClose}
              className="p-1.5 rounded bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-950 cursor-pointer"
              aria-label="關閉檢視"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
          <div className="p-3.5 space-y-3 text-xs">
            <div className="grid grid-cols-2 gap-y-2 gap-x-4 text-slate-200">
              <div>人口 <span className="font-mono font-black tabular-nums text-white float-right">{settlement.population}</span></div>
              <div>建築 <span className="font-mono font-black tabular-nums text-white float-right">{settlement.buildings.length}</span></div>
              <div>覺醒者 <span className="font-mono font-black tabular-nums text-sky-300 float-right">{settlement.awakenedCount}</span></div>
              <div>繁榮度 <span className="font-mono font-black tabular-nums text-amber-300 float-right">{settlement.prosperity}</span></div>
              <div>英雄 <span className="font-mono font-black tabular-nums text-emerald-300 float-right">{settlement.heroCount}</span></div>
              <div>反派 <span className="font-mono font-black tabular-nums text-rose-300 float-right">{settlement.villainCount}</span></div>
            </div>

            <Meter label="市民信任度（民心）" value={Math.round(settlement.publicTrust)} color="#38bdf8" />

            {(settlement.damagedBuildingCount > 0 || settlement.rebuildingCount > 0) && (
              <div className="p-2 rounded bg-amber-950/70 border border-amber-500/70 text-[11px] flex items-center justify-between">
                <span className="font-bold text-amber-200">戰後都市復原進度</span>
                <span className="font-mono font-black text-amber-300 tabular-nums">
                  受損 {settlement.damagedBuildingCount} · 重建中 {settlement.rebuildingCount}
                </span>
              </div>
            )}

            <div className="h-px bg-slate-800" />
            <div className="space-y-1.5 text-slate-300">
              <div className="flex justify-between">
                <span>糧食儲備</span>
                <span className="font-mono font-bold tabular-nums text-white">{Math.floor(settlement.food)}</span>
              </div>
              <div className="flex justify-between">
                <span>建材資源</span>
                <span className="font-mono font-bold tabular-nums text-white">{Math.floor(settlement.materials)}</span>
              </div>
              <div className="flex justify-between">
                <span>科研進度</span>
                <span className="font-mono font-bold tabular-nums text-sky-300">
                  {Math.floor(settlement.research)}
                  {settlement.era < 5 ? ` / ${ERA_INFO[(settlement.era + 1) as 2 | 3 | 4 | 5].researchNeeded}` : ' (頂峰)'}
                </span>
              </div>
            </div>
            <button
              type="button"
              onClick={() => onFocusCoords(settlement.x, settlement.z)}
              className="w-full mt-1 py-2 text-xs font-black text-slate-950 bg-amber-400 hover:bg-amber-300 rounded comic-btn cursor-pointer"
            >
              鏡頭移至聚落
            </button>
          </div>
        </>
      )}
    </aside>
  );
}

function Meter({ label, value, color }: { label: string; value: number; color: string }) {
  const clamped = Math.max(0, Math.min(100, value));
  return (
    <div className="space-y-1">
      <div className="flex justify-between text-[11px] font-bold text-slate-300">
        <span>{label}</span>
        <span className="font-mono tabular-nums text-white">{clamped}%</span>
      </div>
      <div className="h-2 rounded bg-slate-900 border border-slate-950 overflow-hidden">
        <div
          className="h-full transition-all duration-300"
          style={{ width: `${clamped}%`, backgroundColor: color }}
        />
      </div>
    </div>
  );
}
