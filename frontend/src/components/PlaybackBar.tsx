import React, { useMemo, useRef, useState } from 'react';
import {
  Play,
  Pause,
  SkipBack,
  SkipForward,
  ChevronsLeft,
  ChevronsRight,
  RotateCcw,
  Gauge,
  Repeat,
  AlertCircle,
} from 'lucide-react';
import type { TraceStep } from '../types/trace';

interface PlaybackBarProps {
  steps: TraceStep[];
  currentStep: number;
  isPlaying: boolean;
  loopPlay: boolean;
  speed: number;
  truncated?: boolean;
  onTogglePlay: () => void;
  onToggleLoop: () => void;
  onStepForward: () => void;
  onStepBackward: () => void;
  onJumpKeyEvent: (dir: -1 | 1) => void;
  onSeek: (stepIdx: number) => void;
  onSpeedChange: (speed: number) => void;
}

const SPEEDS = [0.5, 0.75, 1, 1.5, 2, 3];

export function classifyStepMarker(step: TraceStep, prevStep?: TraceStep): { color: string; priority: number } | null {
  if (step.diffs.some((d) => d.kind === 'ARRAY_SWAP') || step.transfers.length > 0) {
    return { color: 'var(--manim-gold)', priority: 4 };
  }
  if (step.broken_edges.length > 0 || step.diffs.some((d) => d.kind === 'POINTER_REWIRE')) {
    return { color: 'var(--manim-rose)', priority: 3 };
  }
  if (step.diffs.some((d) => d.kind === 'STDOUT')) {
    return { color: 'var(--manim-cyan)', priority: 3 };
  }
  if (step.condition) {
    return { color: step.condition.result ? 'var(--manim-emerald)' : 'var(--manim-rose)', priority: 2 };
  }
  if (prevStep && step.phase && step.phase !== prevStep.phase) {
    return { color: 'var(--manim-violet)', priority: 2 };
  }
  if (step.diffs.some((d) => d.kind === 'NODE_CREATE' || d.kind === 'MATRIX_SET')) {
    return { color: 'var(--manim-emerald)', priority: 1 };
  }
  return null;
}

export const PlaybackBar: React.FC<PlaybackBarProps> = ({
  steps,
  currentStep,
  isPlaying,
  loopPlay,
  speed,
  truncated,
  onTogglePlay,
  onToggleLoop,
  onStepForward,
  onStepBackward,
  onJumpKeyEvent,
  onSeek,
  onSpeedChange,
}) => {
  const total = steps.length;
  const trackRef = useRef<HTMLDivElement>(null);
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);
  const [hoverPct, setHoverPct] = useState<number>(0);

  const eventMarkers = useMemo(() => {
    if (total <= 1) return [];
    const maxIdx = total - 1;
    const markers: Array<{ idx: number; pct: number; color: string; priority: number }> = [];
    for (let i = 0; i < total; i++) {
      const m = classifyStepMarker(steps[i], i > 0 ? steps[i - 1] : undefined);
      if (m) {
        markers.push({ idx: i, pct: (i / maxIdx) * 100, color: m.color, priority: m.priority });
      }
    }
    return markers;
  }, [steps, total]);

  if (total === 0) return null;

  const maxIdx = Math.max(0, total - 1);
  const hoverStep = hoverIdx !== null ? steps[hoverIdx] : null;

  const handleTrackMouseMove = (e: React.MouseEvent<HTMLDivElement>) => {
    const rect = trackRef.current?.getBoundingClientRect();
    if (!rect || rect.width <= 0 || maxIdx <= 0) return;
    const ratio = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
    setHoverPct(ratio * 100);
    setHoverIdx(Math.round(ratio * maxIdx));
  };

  return (
    <div className="absolute bottom-4 left-1/2 -translate-x-1/2 z-30 w-[min(740px,94%)]">
      <div className="glass-panel rounded-2xl px-3.5 py-2.5 flex items-center gap-2.5 relative">
        {/* Transport buttons */}
        <div className="flex items-center gap-0.5 shrink-0">
          <button
            onClick={() => onSeek(0)}
            disabled={currentStep === 0}
            title="回到起点 (Home)"
            className="p-1.5 rounded-lg btn-ghost-surface transition-colors cursor-pointer disabled:opacity-35"
            style={{ color: 'var(--text-secondary)' }}
          >
            <RotateCcw className="w-3.5 h-3.5" />
          </button>

          <button
            onClick={() => onJumpKeyEvent(-1)}
            disabled={currentStep <= 0}
            title="上一关键事件 (Shift+←)"
            className="p-1.5 rounded-lg btn-ghost-surface transition-colors cursor-pointer disabled:opacity-35 hidden sm:inline-flex"
            style={{ color: 'var(--text-secondary)' }}
          >
            <ChevronsLeft className="w-4 h-4" />
          </button>

          <button
            onClick={onStepBackward}
            disabled={currentStep <= 0}
            title="上一步 (←)"
            className="p-1.5 rounded-lg btn-ghost-surface transition-colors cursor-pointer disabled:opacity-35"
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
              boxShadow: isPlaying
                ? '0 4px 16px -2px rgba(251, 191, 36, 0.45)'
                : '0 4px 16px -2px rgba(56, 189, 248, 0.45)',
            }}
          >
            {isPlaying ? <Pause className="w-4 h-4 fill-current" /> : <Play className="w-4 h-4 fill-current ml-0.5" />}
          </button>

          <button
            onClick={onStepForward}
            disabled={currentStep >= maxIdx}
            title="下一步 (→)"
            className="p-1.5 rounded-lg btn-ghost-surface transition-colors cursor-pointer disabled:opacity-35"
            style={{ color: 'var(--text-primary)' }}
          >
            <SkipForward className="w-4 h-4" />
          </button>

          <button
            onClick={() => onJumpKeyEvent(1)}
            disabled={currentStep >= maxIdx}
            title="下一关键事件 (Shift+→)"
            className="p-1.5 rounded-lg btn-ghost-surface transition-colors cursor-pointer disabled:opacity-35 hidden sm:inline-flex"
            style={{ color: 'var(--text-secondary)' }}
          >
            <ChevronsRight className="w-4 h-4" />
          </button>
        </div>

        {/* Timeline Scrubber with Event Minimap Ticks & Live Hover Preview */}
        <div className="flex-1 flex flex-col gap-1 min-w-0">
          <div
            ref={trackRef}
            className="relative flex items-center h-6"
            onMouseMove={handleTrackMouseMove}
            onMouseLeave={() => setHoverIdx(null)}
          >
            {/* Hover Step Preview Pill */}
            {hoverStep && (
              <div
                className="absolute bottom-7 -translate-x-1/2 pointer-events-none z-40 glass-panel rounded-xl px-2.5 py-1.5 border max-w-[260px] whitespace-nowrap"
                style={{
                  left: `${Math.max(14, Math.min(86, hoverPct))}%`,
                  borderColor: 'var(--border-strong)',
                  background: 'var(--bg-elevated)',
                }}
              >
                <div className="flex items-center gap-1.5 text-[10.5px] font-mono-code">
                  <span className="font-bold" style={{ color: 'var(--manim-blue)' }}>
                    Step {hoverStep.step + 1}
                  </span>
                  <span style={{ color: 'var(--text-muted)' }}>·</span>
                  <span style={{ color: 'var(--manim-gold)' }}>L{hoverStep.line}</span>
                  {hoverStep.phase && (
                    <span className="truncate max-w-[110px]" style={{ color: 'var(--manim-violet)' }}>
                      {hoverStep.phase}
                    </span>
                  )}
                </div>
                <div className="text-[11px] truncate mt-0.5" style={{ color: 'var(--text-primary)' }}>
                  {hoverStep.narration}
                </div>
              </div>
            )}

            {/* Colored Event Minimap Ticks along top edge of track */}
            <div className="absolute inset-x-1.5 top-0.5 h-1.5 pointer-events-none">
              {eventMarkers.map((m) => (
                <span
                  key={m.idx}
                  className="absolute bottom-0 rounded-full"
                  style={{
                    left: `${m.pct}%`,
                    width: m.priority >= 3 ? 3 : 2,
                    height: m.priority >= 3 ? 6 : 4,
                    background: m.color,
                    opacity: m.idx <= currentStep ? 0.95 : 0.45,
                    transform: 'translateX(-50%)',
                  }}
                />
              ))}
            </div>

            {/* Track bar */}
            <div
              className="absolute inset-x-1.5 top-1/2 translate-y-0.5 h-1.5 rounded-full overflow-hidden pointer-events-none"
              style={{ background: 'var(--border-subtle)' }}
            >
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
              className="cppflow-scrubber relative w-full top-1 cursor-pointer z-10"
              aria-label="执行步骤时间轴"
            />
          </div>

          <div className="flex items-center justify-between gap-3 text-[10px] font-mono-code" style={{ color: 'var(--text-muted)' }}>
            <div className="flex items-center gap-2 shrink-0">
              <span>
                Step <strong style={{ color: 'var(--text-primary)' }}>{currentStep + 1}</strong> / {total}
              </span>
              {truncated && (
                <span
                  className="inline-flex items-center gap-0.5 px-1.5 py-0.2 rounded text-[9.5px]"
                  style={{ background: 'var(--manim-gold-soft)', color: 'var(--manim-gold)' }}
                  title="程序步数超过 800 步上限，已截断后续轨迹"
                >
                  <AlertCircle className="w-2.5 h-2.5" />
                  <span>已达上限</span>
                </span>
              )}
            </div>
            <span className="hidden md:inline truncate">
              ←/→ 单步 · Shift+←/→ 关键帧 · Space 播放 · 悬停时间轴预览
            </span>
          </div>
        </div>

        {/* Loop + Speed Selector */}
        <div className="flex items-center gap-1.5 shrink-0 pl-2 border-l" style={{ borderColor: 'var(--border-subtle)' }}>
          <button
            onClick={onToggleLoop}
            title={loopPlay ? '循环播放：已开启' : '循环播放：已关闭'}
            className="p-1.5 rounded-lg btn-ghost-surface transition-colors cursor-pointer"
            style={{
              background: loopPlay ? 'var(--manim-blue-soft)' : 'transparent',
              color: loopPlay ? 'var(--manim-blue)' : 'var(--text-muted)',
            }}
          >
            <Repeat className="w-3.5 h-3.5" />
          </button>

          <Gauge className="w-3.5 h-3.5 hidden sm:block" style={{ color: 'var(--text-muted)' }} />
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
