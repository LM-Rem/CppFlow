import React from 'react';
import { Sparkles, ArrowRightCircle, CheckCircle2, XCircle } from 'lucide-react';
import type { ExecutionPhase, FlowMeta, TraceStep } from '../types/trace';

interface StepNarrationPillProps {
  step: TraceStep | null;
  flowMeta: FlowMeta | null;
  totalSteps: number;
  phase: ExecutionPhase;
}

export const StepNarrationPill: React.FC<StepNarrationPillProps> = ({
  step,
  flowMeta,
  totalSteps,
  phase,
}) => {
  if (!step) return null;

  const isCodeGlide = phase === 'code_glide';
  const isAnimating = phase === 'canvas_animate';
  const phases = flowMeta?.phases ?? [];
  const activePhase = step.phase;
  const cond = !isCodeGlide ? step.condition : null;

  return (
    <div className="absolute top-3 inset-x-4 z-20 flex flex-col items-center gap-1.5 pointer-events-none">
      {/* Row 1: Algorithm Phase Stepper (when @flow phases are defined) */}
      {phases.length > 0 && (
        <div className="glass-panel rounded-full px-3 py-1 shadow-md flex items-center gap-1.5 flex-wrap justify-center">
          {phases.map((pName, idx) => {
            const isActive = pName === activePhase;
            return (
              <React.Fragment key={pName}>
                <span
                  className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10.5px] font-semibold transition-all duration-200"
                  style={{
                    background: isActive ? 'var(--manim-blue-soft)' : 'transparent',
                    color: isActive ? 'var(--manim-blue)' : 'var(--text-muted)',
                    border: isActive ? '1px solid var(--manim-blue)' : '1px solid transparent',
                  }}
                >
                  <span className="font-mono-code opacity-80">{idx + 1}.</span>
                  <span>{pName}</span>
                </span>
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

      {/* Row 2: High-Impact Condition Verdict Card OR Story Narration Pill */}
      {cond ? (
        <div
          key={`verdict_${step.step}`}
          className={`glass-panel rounded-2xl px-4 py-2.5 shadow-2xl border flex items-center gap-3 ${
            cond.result ? 'animate-verdict-true' : 'animate-verdict-false'
          }`}
          style={{
            borderColor: cond.result ? 'var(--manim-emerald)' : 'var(--manim-rose)',
            boxShadow: cond.result
              ? '0 0 26px rgba(52, 211, 153, 0.24)'
              : '0 0 26px rgba(251, 113, 133, 0.24)',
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

          {/* Live Evaluated Formula + Plain-Language Decision Meaning */}
          <div className="min-w-0 flex flex-col">
            <div className="flex items-center gap-2 text-xs">
              <span
                className="font-mono-code font-bold px-1.5 py-0.5 rounded-md shrink-0"
                style={{ background: 'var(--bg-canvas)', color: 'var(--text-primary)' }}
              >
                {cond.evaluated_expr}
              </span>
              <span className="font-semibold truncate" style={{ color: 'var(--text-primary)' }}>
                {cond.verdict_text}
              </span>
            </div>
            {cond.question && (
              <div className="text-[10.5px] mt-0.5 truncate" style={{ color: 'var(--text-secondary)' }}>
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
        <div className="glass-panel rounded-full px-4 py-2 shadow-xl flex items-center gap-3 max-w-full">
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
                <span>定位第 {step.line} 行</span>
              </>
            ) : (
              <>
                <Sparkles className="w-3.5 h-3.5" />
                <span>
                  L{step.line} · {step.func}()
                </span>
              </>
            )}
          </span>

          <span
            className="text-xs sm:text-sm font-medium whitespace-nowrap overflow-hidden text-ellipsis"
            style={{ color: 'var(--text-primary)' }}
            title={step.narration}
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
