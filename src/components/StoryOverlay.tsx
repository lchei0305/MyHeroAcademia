import { Play, X } from 'lucide-react';
import { STORY_ARCS } from '../sim/constants';
import type { StoryArcEvent } from '../sim/types';

interface StoryBroadcastBannerProps {
  event: StoryArcEvent;
  onJumpFocus: (x: number, z: number) => void;
  onDismiss: () => void;
}

// Ultra-slim manga breaking-news strip — zero scene obstruction on mobile!
export function StoryBroadcastBanner({
  event,
  onJumpFocus,
  onDismiss,
}: StoryBroadcastBannerProps) {
  return (
    <div className="fixed top-12 left-1/2 -translate-x-1/2 z-20 max-w-[calc(100vw-1rem)] pointer-events-auto">
      <div
        className="flex items-center gap-2 px-3 h-8 rounded comic-bar text-white"
        style={{ backgroundColor: 'rgba(10, 16, 30, 0.94)' }}
      >
        <button
          type="button"
          onClick={() => onJumpFocus(event.focusX, event.focusZ)}
          className="flex items-center gap-1.5 min-w-0 text-[11px] cursor-pointer"
          title="點擊前往事件現場"
        >
          <span
            className="px-1.5 py-0.5 text-[10px] font-black text-slate-950 -skew-x-6 shrink-0"
            style={{ backgroundColor: event.color }}
          >
            CH.{event.chapter}
          </span>
          <span className="font-black text-white truncate max-w-[170px] sm:max-w-[280px]">
            {event.title}
          </span>
          <span className="text-amber-300 font-bold shrink-0 hidden sm:inline">前往現場</span>
        </button>
        <button
          type="button"
          onClick={onDismiss}
          className="p-0.5 text-slate-400 hover:text-white cursor-pointer shrink-0"
          aria-label="關閉快訊"
        >
          <X className="w-3.5 h-3.5" />
        </button>
      </div>
    </div>
  );
}

interface StoryDrawerProps {
  triggeredArcIds: string[];
  onClose: () => void;
  onTriggerArc: (arcId: string) => void;
}

export function StoryDrawer({ triggeredArcIds, onClose, onTriggerArc }: StoryDrawerProps) {
  return (
    <aside
      className="fixed right-4 top-20 z-30 w-[350px] max-w-[calc(100vw-2rem)] max-h-[calc(100vh-180px)] flex flex-col comic-panel text-slate-100 overflow-hidden"
      style={{ backgroundColor: 'rgba(10, 16, 30, 0.96)' }}
    >
      <div className="flex items-center justify-between px-4 py-3 border-b-2 border-slate-950 bg-[#141f38]">
        <div>
          <h3 className="text-sm font-black text-white">世界事件時間軸</h3>
          <div className="text-xs text-slate-300 mt-0.5 tabular-nums">
            已自然發生 {triggeredArcIds.length} / {STORY_ARCS.length} 件（角色自主演化）
          </div>
        </div>
        <button
          type="button"
          onClick={onClose}
          className="p-1.5 rounded bg-slate-800 hover:bg-slate-700 text-slate-200 cursor-pointer"
          aria-label="關閉事件列表"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      <div className="flex-1 overflow-y-auto thin-scroll p-4 space-y-3">
        {STORY_ARCS.map((arc) => {
          const done = triggeredArcIds.includes(arc.id);
          return (
            <div
              key={arc.id}
              className="pb-3 border-b border-slate-800/80 last:border-b-0 space-y-1.5"
            >
              <div className="flex items-start justify-between gap-2">
                <div>
                  <div className="flex items-center gap-1.5 text-[11px] font-bold" style={{ color: arc.color }}>
                    <span className="font-mono">第 {arc.chapter} 章</span>
                    <span aria-hidden="true">·</span>
                    <span className="text-slate-400">第 {arc.triggerYear} 年觸發</span>
                  </div>
                  <div className="text-sm font-black text-slate-50 mt-0.5">{arc.title}</div>
                  <div className="text-[11px] text-slate-400">{arc.subtitle}</div>
                </div>
                <button
                  type="button"
                  onClick={() => onTriggerArc(arc.id)}
                  className="flex items-center gap-1 px-2.5 py-1.5 rounded text-[11px] font-black bg-amber-400 hover:bg-amber-300 text-slate-950 comic-btn cursor-pointer shrink-0 whitespace-nowrap"
                >
                  <Play className="w-3 h-3" />
                  <span>{done ? '再現' : '觀演'}</span>
                </button>
              </div>
              <p className="text-xs text-slate-300 leading-relaxed">{arc.summary}</p>
            </div>
          );
        })}
      </div>
    </aside>
  );
}
