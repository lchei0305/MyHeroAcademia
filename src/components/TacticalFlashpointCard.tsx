import { Crosshair, Flame, Shield, Users, X } from 'lucide-react';
import type { TacticalFlashpoint, TacticalOrderType } from '../sim/types';

interface TacticalFlashpointCardProps {
  flashpoint: TacticalFlashpoint;
  onOrder: (order: TacticalOrderType) => void;
  onFocusBattle: (x: number, z: number) => void;
  onDismiss: () => void;
}

export function TacticalFlashpointCard({
  flashpoint,
  onOrder,
  onFocusBattle,
  onDismiss,
}: TacticalFlashpointCardProps) {
  const isResolved = flashpoint.status === 'resolved';
  const isActive = flashpoint.status === 'active';

  return (
    <aside
      className="fixed top-13 right-2.5 left-2.5 sm:left-auto sm:right-4 sm:w-[356px] z-25 comic-panel overflow-hidden text-slate-100"
      style={{ backgroundColor: 'rgba(10, 16, 30, 0.96)' }}
    >
      {/* Manga Action Header Strip */}
      <div
        className={`flex items-center justify-between gap-2 px-3 py-2 border-b-2 border-slate-950 ${
          isResolved
            ? 'bg-emerald-500 text-slate-950'
            : isActive
            ? 'bg-amber-400 text-slate-950'
            : 'bg-rose-600 text-white'
        }`}
      >
        <div className="flex items-center gap-2 min-w-0">
          <span className="px-1.5 py-0.5 text-[10px] font-black tracking-wider uppercase bg-slate-950 text-amber-300 -skew-x-6 shrink-0">
            {isResolved ? '戰報結算' : isActive ? '激戰進行中' : '突發戰況'}
          </span>
          <h3 className="text-xs sm:text-sm font-black truncate">{flashpoint.title}</h3>
        </div>
        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            onClick={() => onFocusBattle(flashpoint.x, flashpoint.z)}
            className="p-1 rounded bg-slate-950/25 hover:bg-slate-950/45 cursor-pointer"
            title="鎖定現場戰況"
            aria-label="鎖定現場戰況"
          >
            <Crosshair className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={onDismiss}
            className="p-1 rounded bg-slate-950/25 hover:bg-slate-950/45 cursor-pointer"
            title="收起（維持自由觀戰）"
            aria-label="收起戰況卡"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* Live Combatants Roster (100% synced to real on-map entities!) */}
      <div className="p-3 space-y-2.5 text-xs">
        <div className="grid grid-cols-2 gap-2 text-[11px]">
          <div className="p-2 rounded bg-rose-950/70 border border-rose-500/60">
            <div className="font-bold text-rose-300 mb-0.5">來襲敵人（現場實況）</div>
            <div className="text-white font-semibold truncate">
              {flashpoint.attackerNames.join('、') || '敵聯合突襲隊'}
            </div>
          </div>
          <div className="p-2 rounded bg-sky-950/70 border border-sky-500/60">
            <div className="font-bold text-sky-300 mb-0.5">現場迎擊英雄</div>
            <div className="text-white font-semibold truncate">
              {flashpoint.defenderNames.join('、') || '街區守衛隊'}
            </div>
          </div>
        </div>

        {/* PENDING: Interactive Tactical Decisions */}
        {flashpoint.status === 'pending' && (
          <div className="space-y-1.5">
            <div className="text-[11px] font-bold text-amber-300">
              下達即時戰術指令（將直接指揮現場 3D 角色並產生連鎖後果）：
            </div>

            <button
              type="button"
              onClick={() => onOrder('evacuate')}
              className="w-full text-left p-2 rounded border-2 border-slate-950 bg-sky-900/90 hover:bg-sky-800 shadow-[2px_2px_0_#05080f] transition-transform active:translate-y-0.5 cursor-pointer"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="flex items-center gap-1.5 font-black text-sky-200">
                  <Shield className="w-3.5 h-3.5 text-sky-300 shrink-0" />
                  優先疏散與防禦護盾
                </span>
                <span className="text-[10px] font-bold text-emerald-300 shrink-0">民心↑ 建築保護</span>
              </div>
              <div className="text-[11px] text-slate-300 mt-0.5">
                市民即刻撤離戰區、守軍獲得護盾，大幅降低建築波及。
              </div>
            </button>

            <button
              type="button"
              onClick={() => onOrder('blitz')}
              className="w-full text-left p-2 rounded border-2 border-slate-950 bg-amber-900/90 hover:bg-amber-800 shadow-[2px_2px_0_#05080f] transition-transform active:translate-y-0.5 cursor-pointer"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="flex items-center gap-1.5 font-black text-amber-200">
                  <Flame className="w-3.5 h-3.5 text-amber-300 shrink-0" />
                  Plus Ultra 全力強攻
                </span>
                <span className="text-[10px] font-bold text-rose-300 shrink-0">速戰速決・波及↑</span>
              </div>
              <div className="text-[11px] text-slate-300 mt-0.5">
                英雄爆發超載必殺技迅速壓制敵人，但高威力衝擊易毀損周邊街區。
              </div>
            </button>

            <button
              type="button"
              onClick={() => onOrder('reinforce')}
              className="w-full text-left p-2 rounded border-2 border-slate-950 bg-indigo-900/90 hover:bg-indigo-800 shadow-[2px_2px_0_#05080f] transition-transform active:translate-y-0.5 cursor-pointer"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="flex items-center gap-1.5 font-black text-indigo-200">
                  <Users className="w-3.5 h-3.5 text-indigo-300 shrink-0" />
                  跨區急調英雄增援
                </span>
                <span className="text-[10px] font-bold text-amber-300 shrink-0">
                  {flashpoint.reinforcementSourceName
                    ? `調動${flashpoint.reinforcementSourceName}`
                    : '急調鄰區戰力'}
                </span>
              </div>
              <div className="text-[11px] text-slate-300 mt-0.5">
                從鄰城急派強援包夾，但被抽調防區的警備將暫時空虛。
              </div>
            </button>
          </div>
        )}

        {/* ACTIVE: Real-Time Battle Progress */}
        {isActive && (
          <div className="space-y-2">
            <div className="text-[11px] text-amber-200 font-bold">
              已執行指令：
              {flashpoint.chosenOrder === 'evacuate'
                ? '優先疏散與防禦護盾'
                : flashpoint.chosenOrder === 'blitz'
                ? 'Plus Ultra 全力強攻'
                : '跨區急調英雄增援'}
            </div>
            <div className="grid grid-cols-3 gap-1.5 text-center text-[11px]">
              <div className="py-1.5 rounded bg-slate-900 border border-slate-700">
                <div className="text-slate-400 text-[10px]">擊退敵人</div>
                <div className="font-mono font-black text-emerald-300 text-sm">
                  {flashpoint.villainsDefeated}
                </div>
              </div>
              <div className="py-1.5 rounded bg-slate-900 border border-slate-700">
                <div className="text-slate-400 text-[10px]">建築受損</div>
                <div className="font-mono font-black text-rose-300 text-sm">
                  {flashpoint.buildingsDamaged}
                </div>
              </div>
              <div className="py-1.5 rounded bg-slate-900 border border-slate-700">
                <div className="text-slate-400 text-[10px]">撤離市民</div>
                <div className="font-mono font-black text-sky-300 text-sm">
                  {flashpoint.civiliansEvacuated}
                </div>
              </div>
            </div>
          </div>
        )}

        {/* RESOLVED: 100% Measured Post-Combat Outcome (Zero Contradiction) */}
        {isResolved && (
          <div className="space-y-2">
            <p className="text-xs leading-relaxed text-emerald-100 bg-emerald-950/60 border border-emerald-500/60 p-2.5 rounded font-medium">
              {flashpoint.outcomeSummary}
            </p>
            <button
              type="button"
              onClick={onDismiss}
              className="w-full py-1.5 text-xs font-black bg-emerald-400 hover:bg-emerald-300 text-slate-950 border-2 border-slate-950 shadow-[2px_2px_0_#05080f] rounded cursor-pointer"
            >
              確認戰報並觀察戰後重建
            </button>
          </div>
        )}
      </div>
    </aside>
  );
}
