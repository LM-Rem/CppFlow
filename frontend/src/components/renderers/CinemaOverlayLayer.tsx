import React from 'react';
import {
  flowColorVar,
  type ExecutionPhase,
  type FlowConditionResult,
  type FlowTransfer,
  type Point,
  type VisualRefAnchor,
} from '../../types/trace';
import type { EntityLayout } from '../../engine/layoutEngine';
import { manimSmooth, quadraticPointAt } from '../../engine/bezierMath';

interface CinemaOverlayLayerProps {
  layouts: Record<string, EntityLayout>;
  condition: FlowConditionResult | null | undefined;
  transfers: FlowTransfer[];
  phase: ExecutionPhase;
  animProgress: number;
  stepKey: number;
}

function resolveAnchorPoint(
  ref: VisualRefAnchor | null | undefined,
  layouts: Record<string, EntityLayout>
): Point | null {
  if (!ref || !ref.entity_id || ref.node_id === undefined) return null;
  const lay = layouts[ref.entity_id];
  if (!lay) return null;
  return lay.nodePositions[ref.node_id] ?? null;
}

/**
 * High-impact Manim cinematography layer rendered above all data structures:
 * 1. Luminous Data-Flow Energy Transfer Arcs (e.g. DP dp[i-1][c], dp[i-1][c-w] -> dp[i][c])
 *    with animated glowing comet orb + trailing sparkles + impact shockwave + formula pill!
 * 2. Pulsing Comparison Laser Arch connecting compared nodes/cells with live `✓` / `✗` emblem!
 */
export const CinemaOverlayLayer: React.FC<CinemaOverlayLayerProps> = ({
  layouts,
  condition,
  transfers,
  phase,
  animProgress,
  stepKey,
}) => {
  const isAnimating = phase === 'canvas_animate';
  if (!isAnimating) return null;

  const t = manimSmooth(animProgress);

  // 1. Comparison beam anchors
  const cmpL = resolveAnchorPoint(condition?.lhs_ref, layouts);
  const cmpR = resolveAnchorPoint(condition?.rhs_ref, layouts);
  const cmpColor = condition?.result ? 'var(--manim-emerald)' : 'var(--manim-rose)';
  const cmpSoft = condition?.result ? 'var(--manim-emerald-soft)' : 'var(--manim-rose-soft)';

  return (
    <g pointerEvents="none">
      {/* A. Manim Comparison Beam & Live Verdict Badge on Canvas */}
      {condition && cmpL && cmpR && (
        <g key={`cmp_${stepKey}`}>
          {(() => {
            const dist = Math.hypot(cmpR.x - cmpL.x, cmpR.y - cmpL.y);
            const archLift = -Math.min(110, Math.max(54, dist * 0.36));
            const ctrl: Point = {
              x: (cmpL.x + cmpR.x) / 2,
              y: Math.min(cmpL.y, cmpR.y) + archLift,
            };
            const d = `M ${cmpL.x.toFixed(1)} ${cmpL.y.toFixed(1)} Q ${ctrl.x.toFixed(1)} ${ctrl.y.toFixed(1)} ${cmpR.x.toFixed(1)} ${cmpR.y.toFixed(1)}`;
            const peak = quadraticPointAt(cmpL, ctrl, cmpR, 0.5);
            const spark = quadraticPointAt(cmpL, ctrl, cmpR, t);
            const badgeText = `${condition.evaluated_expr}  ${condition.result ? '✓' : '✗'}`;
            const badgeW = Math.max(108, badgeText.length * 8.4 + 24);

            return (
              <>
                {/* Glowing comparison halos on both compared elements */}
                <circle
                  cx={cmpL.x}
                  cy={cmpL.y}
                  r={34}
                  fill="none"
                  stroke={cmpColor}
                  strokeWidth={3}
                  opacity={0.85}
                  filter="url(#manim-glow)"
                  className="animate-pulse-ring"
                />
                <circle
                  cx={cmpR.x}
                  cy={cmpR.y}
                  r={34}
                  fill="none"
                  stroke={cmpColor}
                  strokeWidth={3}
                  opacity={0.85}
                  filter="url(#manim-glow)"
                  className="animate-pulse-ring"
                />
                {/* Laser arch */}
                <path
                  d={d}
                  fill="none"
                  stroke={cmpColor}
                  strokeWidth={3.2}
                  strokeDasharray="8 5"
                  opacity={0.92}
                  filter="url(#manim-glow)"
                  className="animate-manim-draw"
                />
                {/* Traveling inspection spark */}
                {t < 0.96 && (
                  <circle cx={spark.x} cy={spark.y} r={6} fill={cmpColor} filter="url(#manim-glow)" />
                )}
                {/* Floating Verdict Pill at arch peak */}
                <g transform={`translate(${peak.x}, ${peak.y - 12})`}>
                  <rect
                    x={-badgeW / 2}
                    y={-15}
                    width={badgeW}
                    height={30}
                    rx={15}
                    fill="var(--bg-surface-solid)"
                    stroke={cmpColor}
                    strokeWidth={2}
                    filter="url(#manim-glow)"
                  />
                  <rect
                    x={-badgeW / 2}
                    y={-15}
                    width={badgeW}
                    height={30}
                    rx={15}
                    fill={cmpSoft}
                  />
                  <text
                    y={4.5}
                    textAnchor="middle"
                    fill={cmpColor}
                    fontSize={12.5}
                    fontWeight={800}
                    className="font-mono-code"
                  >
                    {badgeText}
                  </text>
                </g>
              </>
            );
          })()}
        </g>
      )}

      {/* Single-element condition spotlight (e.g. compare `val` scalar against `root->val` tree node) */}
      {condition && ((cmpL && !cmpR) || (!cmpL && cmpR)) && (
        <g key={`cmpsingle_${stepKey}`}>
          {(() => {
            const p = (cmpL ?? cmpR)!;
            const badgeText = `${condition.evaluated_expr}  ${condition.result ? '✓ 成立' : '✗ 不成立'}`;
            const badgeW = Math.max(122, badgeText.length * 8.4 + 26);
            return (
              <>
                <circle
                  cx={p.x}
                  cy={p.y}
                  r={34}
                  fill="none"
                  stroke={cmpColor}
                  strokeWidth={3}
                  filter="url(#manim-glow)"
                  className="animate-pulse-ring"
                />
                <line
                  x1={p.x}
                  y1={p.y - 34}
                  x2={p.x}
                  y2={p.y - 82}
                  stroke={cmpColor}
                  strokeWidth={1.6}
                  strokeDasharray="3 2"
                  opacity={0.85}
                />
                <g transform={`translate(${p.x}, ${p.y - 96})`}>
                  <rect
                    x={-badgeW / 2}
                    y={-14}
                    width={badgeW}
                    height={28}
                    rx={14}
                    fill="var(--bg-surface-solid)"
                    stroke={cmpColor}
                    strokeWidth={2}
                    filter="url(#manim-glow)"
                  />
                  <rect x={-badgeW / 2} y={-14} width={badgeW} height={28} rx={14} fill={cmpSoft} />
                  <text y={4.5} textAnchor="middle" fill={cmpColor} fontSize={12} fontWeight={800} className="font-mono-code">
                    {badgeText}
                  </text>
                </g>
              </>
            );
          })()}
        </g>
      )}

      {/* B. Luminous Data-Flow Energy Transfer Arcs (DP / BFS / Monotonic Stack) */}
      {transfers.map((tr, trIdx) => {
        const dst = resolveAnchorPoint(tr.target, layouts);
        if (!dst) return null;
        const { solid, soft } = flowColorVar(tr.color);
        const resolvedSources = tr.sources
          .map((s) => ({ ref: s, pt: resolveAnchorPoint(s, layouts) }))
          .filter((x): x is { ref: VisualRefAnchor; pt: Point } => x.pt !== null);

        if (resolvedSources.length === 0) return null;

        return (
          <g key={`tr_${stepKey}_${trIdx}`}>
            {resolvedSources.map(({ ref, pt }, sIdx) => {
              const dist = Math.hypot(dst.x - pt.x, dst.y - pt.y);
              const side = sIdx % 2 === 0 ? -1 : 1;
              const lift = Math.min(82, Math.max(36, dist * 0.34)) * side;
              const nx = -(dst.y - pt.y) / (dist || 1);
              const ny = (dst.x - pt.x) / (dist || 1);
              const ctrl: Point = {
                x: (pt.x + dst.x) / 2 + nx * lift,
                y: (pt.y + dst.y) / 2 + ny * lift - 18,
              };
              const d = `M ${pt.x.toFixed(1)} ${pt.y.toFixed(1)} Q ${ctrl.x.toFixed(1)} ${ctrl.y.toFixed(1)} ${dst.x.toFixed(1)} ${dst.y.toFixed(1)}`;
              const orb = quadraticPointAt(pt, ctrl, dst, t);
              const trail1 = quadraticPointAt(pt, ctrl, dst, Math.max(0, t - 0.08));
              const trail2 = quadraticPointAt(pt, ctrl, dst, Math.max(0, t - 0.16));

              return (
                <g key={`tr_src_${sIdx}`}>
                  {/* Source origin glow ring */}
                  <circle cx={pt.x} cy={pt.y} r={24} fill={soft} stroke={solid} strokeWidth={2.2} opacity={0.85} />
                  {/* Radiant energy conduit */}
                  <path
                    d={d}
                    fill="none"
                    stroke={solid}
                    strokeWidth={3}
                    opacity={0.9}
                    markerEnd="url(#arrow-gold)"
                    filter="url(#manim-glow)"
                    className="animate-manim-draw"
                  />
                  {/* Comet afterimage trail + flying value orb */}
                  {t < 0.98 && (
                    <>
                      <circle cx={trail2.x} cy={trail2.y} r={5} fill={solid} opacity={0.28} />
                      <circle cx={trail1.x} cy={trail1.y} r={8} fill={solid} opacity={0.55} filter="url(#manim-glow)" />
                      <g transform={`translate(${orb.x}, ${orb.y})`}>
                        <circle r={16} fill={solid} opacity={0.25} filter="url(#manim-glow)" />
                        <circle r={12.5} fill="var(--bg-surface-solid)" stroke={solid} strokeWidth={2.2} />
                        <text y={4} textAnchor="middle" fill={solid} fontSize={11} fontWeight={800} className="font-mono-code">
                          {ref.value !== undefined && ref.value !== null ? String(ref.value) : '•'}
                        </text>
                      </g>
                    </>
                  )}
                </g>
              );
            })}

            {/* Impact Double Shockwave on Target */}
            {t > 0.65 && (
              <>
                <circle
                  cx={dst.x}
                  cy={dst.y}
                  r={28}
                  fill="none"
                  stroke={solid}
                  strokeWidth={3}
                  filter="url(#manim-glow)"
                  className="animate-pulse-ring"
                />
                <circle
                  cx={dst.x}
                  cy={dst.y}
                  r={28}
                  fill="none"
                  stroke={solid}
                  strokeWidth={2}
                  className="animate-pulse-ring-delayed"
                />
              </>
            )}

            {/* Floating Formula Callout Pill above Target */}
            {tr.label && (
              <g transform={`translate(${dst.x}, ${dst.y - 44})`}>
                {(() => {
                  const pw = Math.max(128, tr.label.length * 8.6 + 24);
                  return (
                    <>
                      <rect
                        x={-pw / 2}
                        y={-14}
                        width={pw}
                        height={28}
                        rx={14}
                        fill="var(--bg-surface-solid)"
                        stroke={solid}
                        strokeWidth={1.8}
                        filter="url(#manim-glow)"
                      />
                      <rect x={-pw / 2} y={-14} width={pw} height={28} rx={14} fill={soft} />
                      <text y={4} textAnchor="middle" fill={solid} fontSize={11.5} fontWeight={700} className="font-mono-code">
                        {tr.label}
                      </text>
                    </>
                  );
                })()}
              </g>
            )}
          </g>
        );
      })}
    </g>
  );
};
