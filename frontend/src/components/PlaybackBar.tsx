import React from 'react';
import { Play, Pause, SkipBack, SkipForward, RotateCcw, Gauge } from 'lucide-react';
import type { TraceStep } from '../types/trace';

interface PlaybackBarProps {
  steps: TraceStep[];
  currentStep: number;
  isPlaying: boolean;
  speed: number;
  onTogglePlay: () => void;
  onStepForward: () => void;
  onStepBackward: () => void;
  onSeek: (stepIdx: number) => void;
  onSpeedChange: (speed: number) => void;
}

const SPEEDS = [0.5, 0.75, 1, 1.5, 2, 3];

export const PlaybackBar: React.FC<PlaybackBarProps> = ({
  steps,
  currentStep,
  isPlaying,
  speed,
  onTogglePlay,
  onStepForward,
  onStepBackward,
  onSeek,
  onSpeedChange,
}) => {
  const total = steps.length;
  if (total === 0) return null;

  const maxIdx = Math.max(0, total - 1);

  return (
    <div className="absolute bottom-4 left-1/2 -translate-x-1/2 z-30 w-[min(680px,92%)]">
      <div className="glass-panel rounded-2xl px-4 py-2.5 shadow-2xl flex items-center gap-3">
        {/* Transport buttons */}
        <div className="flex items-center gap-1 shrink-0">
          <button
            onClick={() => onSeek(0)}
            disabled={currentStep === 0}
            title="回到起点"
            className="p-1.5 rounded-lg hover:bg-white/10 transition-colors cursor-pointer disabled:opacity-35"
            style={{ color: 'var(--text-secondary)' }}
          >
            <RotateCcw className="w-4 h-4" />
          </button>

          <button
            onClick={onStepBackward}
            disabled={currentStep <= 0}
            title="上一步 (←)"
            className="p-1.5 rounded-lg hover:bg-white/10 transition-colors cursor-pointer disabled:opacity-35"
            style={{ color: 'var(--text-primary)' }}
          >
            <SkipBack className="w-4 h-4" />
          </button>

          <button
            onClick={onTogglePlay}
            title={isPlaying ? '暂停 (Space)' : '自动播放 (Space)'}
            className="w-9 h-9 rounded-xl flex items-center justify-center text-white shadow-md transition-transform active:scale-95 cursor-pointer mx-0.5"
            style={{
              background: isPlaying
                ? 'linear-gradient(135deg, #d97706, #fbbf24)'
                : 'linear-gradient(135deg, #0284c7, #38bdf8)',
            }}
          >
            {isPlaying ? <Pause className="w-4 h-4 fill-current" /> : <Play className="w-4 h-4 fill-current ml-0.5" />}
          </button>

          <button
            onClick={onStepForward}
            disabled={currentStep >= maxIdx}
            title="下一步 (→)"
            className="p-1.5 rounded-lg hover:bg-white/10 transition-colors cursor-pointer disabled:opacity-35"
            style={{ color: 'var(--text-primary)' }}
          >
            <SkipForward className="w-4 h-4" />
          </button>
        </div>

        {/* Timeline Scrubber with Event Markers */}
        <div className="flex-1 flex flex-col gap-1 min-w-0">
          <div className="relative flex items-center h-5">
            {/* Subtle key-event ticks */}
            <div className="absolute inset-x-1.5 top-1/2 -translate-y-1/2 h-1.5 rounded-full overflow-hidden pointer-events-none" style={{ background: 'var(--border-subtle)' }}>
              <div
                className="h-full rounded-full transition-all duration-150"
                style={{
                  width: `${maxIdx > 0 ? (currentStep / maxIdx) * 100 : 100}%`,
                  background: 'linear-gradient(90deg, var(--manim-blue), var(--manim-gold))',
                }}
              />
            </div>

            <input
              type="range"
              min={0}
              max={maxIdx}
              value={currentStep}
              onChange={(e) => onSeek(Number(e.target.value))}
              className="relative w-full appearance-none bg-transparent cursor-pointer z-10 accent-sky-400"
              aria-label="执行步骤时间轴"
            />
          </div>
          <div className="flex items-center justify-between gap-4 text-[10px] font-mono-code" style={{ color: 'var(--text-muted)' }}>
            <span className="shrink-0">Step {currentStep + 1} / {total}</span>
            <span className="hidden sm:inline truncate">←/→ 单步 · Space 播放 · 拖动画布节点实时重算路径</span>
          </div>
        </div>

        {/* Speed Selector */}
        <div className="flex items-center gap-1 shrink-0 pl-2 border-l" style={{ borderColor: 'var(--border-subtle)' }}>
          <Gauge className="w-3.5 h-3.5" style={{ color: 'var(--text-muted)' }} />
          <select
            value={speed}
            onChange={(e) => onSpeedChange(Number(e.target.value))}
            className="text-xs font-mono-code font-semibold bg-transparent outline-none cursor-pointer"
            style={{ color: 'var(--text-primary)' }}
            title="播放倍速"
          >
            {SPEEDS.map((s) => (
              <option key={s} value={s} style={{ background: 'var(--bg-surface-solid)', color: 'var(--text-primary)' }}>
                {s}x
              </option>
            ))}
          </select>
        </div>
      </div>
    </div>
  );
};
