import React, { useState } from 'react';
import { Sparkles, ArrowRightCircle, CheckCircle2, XCircle, Check } from 'lucide-react';
import type { ExecutionPhase, FlowMeta, TraceStep } from '../types/trace';

interface StepNarrationPillProps {
  step: TraceStep | null;
  flowMeta: FlowMeta | null;
  totalSteps: number;
  phase: ExecutionPhase;
  phaseFirstSteps?: Record<string, number>;
  onJumpToPhase?: (phaseName: string) => void;
}

export const StepNarrationPill: React.FC<StepNarrationPillProps> = ({
  step,
  flowMeta,
  totalSteps,
  phase,
  phaseFirstSteps,
  onJumpToPhase,
}) => {
  const [expanded, setExpanded] = useState(false);

  if (!step) return null;

  const isCodeGlide = phase === 'code_glide';
  const isAnimating = phase === 'canvas_animate';
  const phases = flowMeta?.phases ?? [];
  const activePhase = step.phase;
  const activePhaseIdx = activePhase ? phases.indexOf(activePhase) : -1;
  const cond = !isCodeGlide ? step.condition : null;

  return (
    <div className="absolute top-3 inset-x-4 z-20 flex flex-col items-center gap-1.5 pointer-events-none">
      {/* Row 1: Interactive Clickable Algorithm Phase Stepper */}
      {phases.length > 0 && (
        <div className="glass-panel rounded-full px-2.5 py-1 flex items-center gap-1 flex-wrap justify-center pointer-events-auto">
          {phases.map((pName, idx) => {
            const isActive = pName === activePhase;
            const isCompleted = activePhaseIdx > idx;
            const targetStep = phaseFirstSteps?.[pName];
            const clickable = targetStep !== undefined && Boolean(onJumpToPhase);

            return (
              <React.Fragment key={pName}>
                <button
                  type="button"
                  disabled={!clickable}
                  onClick={() => clickable && onJumpToPhase?.(pName)}
                  title={clickable ? `点击跳转至「${pName}」(Step ${targetStep + 1})` : pName}
                  className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10.5px] font-semibold transition-all duration-200 ${
                    clickable ? 'cursor-pointer hover:scale-[1.03]' : 'cursor-default'
                  }`}
                  style={{
                    background: isActive
                      ? 'var(--manim-blue-soft)'
                      : isCompleted
                        ? 'var(--manim-emerald-soft)'
                        : 'transparent',
                    color: isActive
                      ? 'var(--manim-blue)'
                      : isCompleted
                        ? 'var(--manim-emerald)'
                        : 'var(--text-muted)',
                    border: isActive
                      ? '1px solid var(--manim-blue)'
                      : '1px solid transparent',
                  }}
                >
                  {isCompleted ? (
                    <Check className="w-2.5 h-2.5" />
                  ) : (
                    <span className="font-mono-code opacity-80">{idx + 1}.</span>
                  )}
                  <span>{pName}</span>
                </button>
                {idx < phases.length - 1 && (
                  <span className="text-[10px]" style={{ color: 'var(--border-strong)' }}>
                    →
                  </span>
                )}
              </React.Fragment>
            );
          })}
        </div>
      )}

      {/* Row 2: High-Impact Condition Verdict Card OR Story Narration Pill (auto-wrapping, click to expand full!) */}
      {cond ? (
        <div
          key={`verdict_${step.step}`}
          onClick={() => setExpanded((e) => !e)}
          title="点击切换展开/紧凑视图"
          className={`glass-panel rounded-2xl px-4 py-2 border flex items-center gap-3 max-w-[min(820px,94%)] pointer-events-auto cursor-pointer ${
            cond.result ? 'animate-verdict-true' : 'animate-verdict-false'
          }`}
          style={{
            borderColor: cond.result ? 'var(--manim-emerald)' : 'var(--manim-rose)',
            boxShadow: cond.result
              ? '0 0 24px rgba(52, 211, 153, 0.22)'
              : '0 0 24px rgba(251, 113, 133, 0.22)',
          }}
        >
          {/* Bold True / False Verdict Stamp */}
          <div
            className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-xl text-xs font-extrabold shrink-0"
            style={{
              background: cond.result ? 'var(--manim-emerald-soft)' : 'var(--manim-rose-soft)',
              color: cond.result ? 'var(--manim-emerald)' : 'var(--manim-rose)',
            }}
          >
            {cond.result ? <CheckCircle2 className="w-4 h-4" /> : <XCircle className="w-4 h-4" />}
            <span>{cond.result ? '✓ 成立 (True)' : '✗ 不成立 (False)'}</span>
          </div>

          {/* Live Evaluated Formula + Plain-Language Decision Meaning (wraps cleanly without chopping text) */}
          <div className="min-w-0 flex flex-col">
            <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs">
              <span
                className="font-mono-code font-bold px-1.5 py-0.5 rounded-md shrink-0"
                style={{ background: 'var(--bg-canvas)', color: 'var(--text-primary)' }}
              >
                {cond.evaluated_expr}
              </span>
              <span
                className={`font-semibold leading-snug ${expanded ? '' : 'line-clamp-2'}`}
                style={{ color: 'var(--text-primary)' }}
              >
                {cond.verdict_text}
              </span>
            </div>
            {cond.question && (
              <div
                className={`text-[10.5px] mt-0.5 leading-snug ${expanded ? '' : 'line-clamp-1'}`}
                style={{ color: 'var(--text-secondary)' }}
              >
                {cond.question}
              </div>
            )}
          </div>

          <span
            className="text-[11px] font-mono-code shrink-0 pl-2 border-l"
            style={{ color: 'var(--text-muted)', borderColor: 'var(--border-subtle)' }}
          >
            {step.step + 1}/{totalSteps}
          </span>
        </div>
      ) : (
        <div
          onClick={() => setExpanded((e) => !e)}
          title={step.narration}
          className="glass-panel rounded-2xl px-4 py-1.5 flex items-center gap-3 max-w-[min(820px,94%)] pointer-events-auto cursor-pointer"
        >
          <span
            className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-semibold tracking-wide shrink-0 transition-all duration-200"
            style={{
              background: isCodeGlide
                ? 'var(--manim-blue-soft)'
                : isAnimating
                  ? 'var(--manim-gold-soft)'
                  : 'var(--manim-emerald-soft)',
              color: isCodeGlide
                ? 'var(--manim-blue)'
                : isAnimating
                  ? 'var(--manim-gold)'
                  : 'var(--manim-emerald)',
            }}
          >
            {isCodeGlide ? (
              <>
                <ArrowRightCircle className="w-3.5 h-3.5" />
                <span>定位 L{step.line}</span>
              </>
            ) : (
              <>
                <Sparkles className="w-3.5 h-3.5" />
                <span>
                  L{step.line} · {step.func.split('::').pop()}()
                </span>
              </>
            )}
          </span>

          <span
            className={`text-xs sm:text-[13px] font-medium leading-snug break-words ${
              expanded ? '' : 'line-clamp-2'
            }`}
            style={{ color: 'var(--text-primary)' }}
          >
            {step.narration}
          </span>

          <span
            className="text-[11px] font-mono-code shrink-0 pl-2 border-l"
            style={{ color: 'var(--text-muted)', borderColor: 'var(--border-subtle)' }}
          >
            {step.step + 1}/{totalSteps}
          </span>
        </div>
      )}
    </div>
  );
};
