import { X } from 'lucide-react';
import { ERA_INFO, FACTION_LIST } from '../sim/constants';
import type { WorldSnapshot } from '../sim/types';

interface ChronicleDrawerProps {
  snapshot: WorldSnapshot;
  onClose: () => void;
  onJump: (x?: number, z?: number) => void;
}

export function ChronicleDrawer({ snapshot, onClose, onJump }: ChronicleDrawerProps) {
  return (
    <aside
      className="fixed right-4 top-20 z-30 w-[340px] max-w-[calc(100vw-2rem)] max-h-[calc(100vh-180px)] flex flex-col rounded-xl border border-slate-600/90 text-slate-100 shadow-2xl overflow-hidden"
      style={{ backgroundColor: 'rgba(9, 14, 26, 0.96)' }}
    >
      <div className="flex items-center justify-between px-4 py-3.5 border-b border-slate-700">
        <div>
          <h3 className="text-sm font-bold text-white">世界編年史</h3>
          <div className="text-xs text-slate-300 mt-0.5 tabular-nums">
            共經歷 {snapshot.stats.year} 年 · 戰鬥 {snapshot.stats.totalBattles} 場
          </div>
        </div>
        <button
          type="button"
          onClick={onClose}
          className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 cursor-pointer"
          aria-label="關閉編年史"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      <div className="flex-1 overflow-y-auto thin-scroll p-4 space-y-3">
        {snapshot.recentChronicle.length === 0 ? (
          <div className="text-xs text-slate-400">歷史正待書寫…</div>
        ) : (
          snapshot.recentChronicle.map((ev) => (
            <button
              key={ev.id}
              type="button"
              onClick={() => onJump(ev.x, ev.z)}
              className="w-full text-left pb-3 border-b border-slate-800/80 last:border-b-0 hover:opacity-100 opacity-92 transition-opacity cursor-pointer"
            >
              <div className="flex items-center gap-2 text-[11px]">
                <span className="font-mono tabular-nums text-slate-400">第 {ev.year} 年</span>
                <span className="font-semibold" style={{ color: ev.color }}>
                  {ev.title}
                </span>
              </div>
              <p className="text-xs text-slate-300 leading-relaxed mt-1">{ev.detail}</p>
            </button>
          ))
        )}
      </div>
    </aside>
  );
}

interface FactionsDrawerProps {
  snapshot: WorldSnapshot;
  onClose: () => void;
  onSelectHero: (id: string) => void;
  onSelectSettlement: (id: string) => void;
}

export function FactionsDrawer({
  snapshot,
  onClose,
  onSelectHero,
  onSelectSettlement,
}: FactionsDrawerProps) {
  return (
    <aside
      className="fixed right-4 top-20 z-30 w-[350px] max-w-[calc(100vw-2rem)] max-h-[calc(100vh-180px)] flex flex-col rounded-xl border border-slate-600/90 text-slate-100 shadow-2xl overflow-hidden"
      style={{ backgroundColor: 'rgba(9, 14, 26, 0.96)' }}
    >
      <div className="flex items-center justify-between px-4 py-3.5 border-b border-slate-700">
        <div>
          <h3 className="text-sm font-bold text-white">英雄排行榜與勢力</h3>
          <div className="text-xs text-amber-300 mt-0.5 font-medium">
            和平的象徵：{snapshot.activeSymbolOfPeace}
          </div>
        </div>
        <button
          type="button"
          onClick={onClose}
          className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 cursor-pointer"
          aria-label="關閉勢力總覽"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      <div className="flex-1 overflow-y-auto thin-scroll p-4 space-y-5">
        {/* Hero Billboard Chart */}
        <div className="space-y-2">
          <div className="text-xs text-slate-400">英雄排行榜（Hero Billboard Chart）</div>
          <div className="space-y-1.5">
            {snapshot.heroRanking.map((h, idx) => (
              <button
                key={h.id}
                type="button"
                onClick={() => onSelectHero(h.id)}
                className={`w-full flex items-center justify-between px-2.5 py-2 rounded-lg border transition-colors cursor-pointer text-left ${
                  h.isCustomHero
                    ? 'bg-amber-500/15 border-amber-400/60 hover:bg-amber-500/25'
                    : 'bg-slate-900/90 border-slate-800 hover:bg-slate-800'
                }`}
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <span
                    className={`font-mono tabular-nums text-xs font-bold w-6 shrink-0 ${
                      idx === 0 ? 'text-amber-300' : idx < 3 ? 'text-sky-300' : 'text-slate-400'
                    }`}
                  >
                    #{idx + 1}
                  </span>
                  <div className="min-w-0">
                    <div className="text-xs font-semibold text-slate-100 truncate">
                      {h.heroName || h.name}
                      {h.isCustomHero && <span className="text-amber-300 ml-1">★</span>}
                    </div>
                    <div className="text-[11px] text-slate-400 truncate">
                      {h.quirk?.name ?? '無個性'} · {h.quirk?.rank ?? '-'}級
                    </div>
                  </div>
                </div>
                <div className="text-[11px] font-mono tabular-nums text-slate-300 shrink-0 ml-2">
                  {Math.floor(h.fame)}
                </div>
              </button>
            ))}
          </div>
        </div>

        <div className="h-px bg-slate-800" />

        {/* Key Villain Cast */}
        <div className="space-y-2">
          <div className="text-xs text-slate-400">主要敵聯合／異能解放軍人物</div>
          <div className="flex flex-wrap gap-1.5">
            {snapshot.iconicCast
              .filter((c) => c.factionId === 'syndicate' || c.factionId === 'freefolk')
              .map((v) => (
                <button
                  key={v.id}
                  type="button"
                  onClick={() => onSelectHero(v.id)}
                  className="px-2.5 py-1 text-[11px] rounded-md bg-slate-900 border border-slate-700 hover:border-rose-400 text-slate-200 cursor-pointer"
                >
                  {v.heroName || v.name}
                </button>
              ))}
          </div>
        </div>

        <div className="h-px bg-slate-800" />

        {/* Factions */}
        <div className="space-y-3">
          <div className="text-xs text-slate-400">四大勢力現況</div>
          {FACTION_LIST.map((f) => {
            const pop = snapshot.factionPopulations[f.id];
            const era = snapshot.factionEras[f.id];
            return (
              <div key={f.id} className="pb-3 border-b border-slate-800/70 last:border-b-0 space-y-1">
                <div className="flex items-center justify-between">
                  <span className="text-sm font-semibold" style={{ color: f.bannerColor }}>
                    {f.name}
                  </span>
                  <span className="text-[11px] text-slate-300">{ERA_INFO[era].name}</span>
                </div>
                <p className="text-[11px] text-slate-400 leading-relaxed">{f.ideology}</p>
                <div className="flex items-center gap-3 text-[11px] text-slate-400 tabular-nums pt-0.5">
                  <span>人口 {pop}</span>
                  <span>英雄 {snapshot.factionHeroes[f.id]}</span>
                  <span>反派 {snapshot.factionVillains[f.id]}</span>
                </div>
              </div>
            );
          })}
        </div>

        <div className="h-px bg-slate-800" />

        {/* Settlements jump list */}
        <div className="space-y-1.5">
          <div className="text-xs text-slate-400">主要地點（點擊鏡頭跳轉）</div>
          {snapshot.settlements.map((s) => (
            <button
              key={s.id}
              type="button"
              onClick={() => onSelectSettlement(s.id)}
              className="w-full flex items-center justify-between py-1.5 text-xs hover:text-amber-300 text-slate-200 transition-colors cursor-pointer"
            >
              <span>{s.name}</span>
              <span className="font-mono tabular-nums text-[11px] text-slate-400">
                {ERA_INFO[s.era].name} · {s.population}人
              </span>
            </button>
          ))}
        </div>
      </div>
    </aside>
  );
}
