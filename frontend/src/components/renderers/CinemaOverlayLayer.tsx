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
import { measureTextWidth } from '../../engine/labelPlacer';

interface CinemaOverlayLayerProps {
  layouts: Record<string, EntityLayout>;
  condition: FlowConditionResult | null | undefined;
  transfers: FlowTransfer[];
  phase: ExecutionPhase;
  animProgress: number;
  stepKey: number;
}

function resolveAnchorInfo(
  ref: VisualRefAnchor | null | undefined,
  layouts: Record<string, EntityLayout>
): { pt: Point; layout: EntityLayout; ref: VisualRefAnchor } | null {
  if (!ref || !ref.entity_id || ref.node_id === undefined) return null;
  const lay = layouts[ref.entity_id];
  if (!lay) return null;
  const pt = lay.nodePositions[ref.node_id];
  if (!pt) return null;
  return { pt, layout: lay, ref };
}

function markerForColor(color?: string | null): string {
  switch (color) {
    case 'blue':
      return 'url(#arrow-blue)';
    case 'emerald':
      return 'url(#arrow-emerald)';
    case 'rose':
      return 'url(#arrow-rose)';
    case 'violet':
      return 'url(#arrow-violet)';
    case 'cyan':
      return 'url(#arrow-cyan)';
    default:
      return 'url(#arrow-gold)';
  }
}

/**
 * High-impact Manim cinematography layer rendered above all data structures:
 * 1. Luminous Data-Flow Energy Transfer Arcs with color-matched arrowheads, comet orbs,
 *    impact shockwaves, and non-occluding docked formula callouts.
 * 2. Pulsing Comparison Laser Arch / Spotlight connecting compared nodes/cells with live `✓` / `✗` emblem.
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

  const cmpLInfo = resolveAnchorInfo(condition?.lhs_ref, layouts);
  const cmpRInfo = resolveAnchorInfo(condition?.rhs_ref, layouts);
  const cmpL = cmpLInfo?.pt ?? null;
  const cmpR = cmpRInfo?.pt ?? null;
  const cmpColor = condition?.result ? 'var(--manim-emerald)' : 'var(--manim-rose)';
  const cmpSoft = condition?.result ? 'var(--manim-emerald-soft)' : 'var(--manim-rose-soft)';

  return (
    <g pointerEvents="none">
      {/* A1. Two-Anchor Manim Comparison Laser Arch */}
      {condition && cmpL && cmpR && (
        <g key={`cmp_${stepKey}`}>
          {(() => {
            const dist = Math.hypot(cmpR.x - cmpL.x, cmpR.y - cmpL.y);
            const isGraphCompare = cmpLInfo?.layout.kind === 'graph' && cmpRInfo?.layout.kind === 'graph';
            const archLift = -Math.min(134, Math.max(isGraphCompare ? 84 : 58, dist * (isGraphCompare ? 0.56 : 0.36)));
            const ctrl: Point = {
              x: (cmpL.x + cmpR.x) / 2,
              y: Math.min(cmpL.y, cmpR.y) + archLift,
            };
            const d = `M ${cmpL.x.toFixed(1)} ${cmpL.y.toFixed(1)} Q ${ctrl.x.toFixed(1)} ${ctrl.y.toFixed(1)} ${cmpR.x.toFixed(1)} ${cmpR.y.toFixed(1)}`;
            const peak = quadraticPointAt(cmpL, ctrl, cmpR, 0.5);
            const spark = quadraticPointAt(cmpL, ctrl, cmpR, t);
            const badgeText = `${condition.evaluated_expr}  ${condition.result ? '✓' : '✗'}`;
            const badgeW = Math.max(108, measureTextWidth(badgeText, 12) + 26);

            // Lift badge cleanly above graph vertex badges
            const badgeY = peak.y - (isGraphCompare ? 28 : 14);

            return (
              <>
                <circle
                  cx={cmpL.x}
                  cy={cmpL.y}
                  r={33}
                  fill="none"
                  stroke={cmpColor}
                  strokeWidth={2.8}
                  opacity={0.85}
                  filter="url(#manim-glow)"
                  className="animate-pulse-ring"
                />
                <circle
                  cx={cmpR.x}
                  cy={cmpR.y}
                  r={33}
                  fill="none"
                  stroke={cmpColor}
                  strokeWidth={2.8}
                  opacity={0.85}
                  filter="url(#manim-glow)"
                  className="animate-pulse-ring"
                />
                <path
                  d={d}
                  fill="none"
                  stroke={cmpColor}
                  strokeWidth={3}
                  strokeDasharray="8 5"
                  opacity={0.92}
                  filter="url(#manim-glow)"
                  className="animate-manim-draw"
                />
                {t < 0.96 && (
                  <circle cx={spark.x} cy={spark.y} r={5.5} fill={cmpColor} filter="url(#manim-glow)" />
                )}
                <g transform={`translate(${peak.x}, ${badgeY})`}>
                  <rect
                    x={-badgeW / 2}
                    y={-14}
                    width={badgeW}
                    height={28}
                    rx={14}
                    fill="var(--bg-surface-solid)"
                    stroke={cmpColor}
                    strokeWidth={1.8}
                    filter="url(#manim-glow)"
                  />
                  <rect x={-badgeW / 2} y={-14} width={badgeW} height={28} rx={14} fill={cmpSoft} />
                  <text y={4.2} textAnchor="middle" fill={cmpColor} fontSize={12} fontWeight={800} className="font-mono-code">
                    {badgeText}
                  </text>
                </g>
              </>
            );
          })()}
        </g>
      )}

      {/* A2. Single-Anchor Condition Spotlight (anti-collision placement per structure kind!) */}
      {condition && ((cmpLInfo && !cmpRInfo) || (!cmpLInfo && cmpRInfo)) && (
        <g key={`cmpsingle_${stepKey}`}>
          {(() => {
            const info = (cmpLInfo ?? cmpRInfo)!;
            const p = info.pt;
            const kind = info.layout.kind;
            const isMapHit = info.ref.kind === 'map_entry';
            const badgeText = `${condition.evaluated_expr}  ${condition.result ? '✓' : '✗'}`;
            const badgeW = Math.max(108, measureTextWidth(badgeText, 11.5) + 24);

            // LinkedList has pointer stacks & header ABOVE nodes -> place callout cleanly BELOW the node!
            // BinaryTree has header at origin.y -> dock callout above origin.y or cleanly below leaf if top node!
            const placeBelow = kind === 'linked_list' || kind === 'doubly_linked_list';
            const badgeX = p.x;
            const badgeY = placeBelow
              ? p.y + 68
              : kind === 'binary_tree'
                ? Math.min(p.y - 62, info.layout.origin.y - 22)
                : kind === 'array' || kind === 'set'
                  ? Math.min(p.y - 114, info.layout.origin.y - 42)
                  : isMapHit
                    ? p.y - 36
                    : p.y - 82;
            const stemStartY = placeBelow ? p.y + 30 : p.y - 30;
            const stemEndY = placeBelow ? badgeY - 14 : badgeY + 14;

            return (
              <>
                {isMapHit ? (
                  <rect
                    x={p.x - 130}
                    y={p.y - 19}
                    width={260}
                    height={38}
                    rx={11}
                    fill="none"
                    stroke={cmpColor}
                    strokeWidth={2.8}
                    filter="url(#manim-glow)"
                    className="animate-pulse-ring"
                  />
                ) : (
                  <circle
                    cx={p.x}
                    cy={p.y}
                    r={33}
                    fill="none"
                    stroke={cmpColor}
                    strokeWidth={3}
                    filter="url(#manim-glow)"
                    className="animate-pulse-ring"
                  />
                )}
                <line
                  x1={p.x}
                  y1={stemStartY}
                  x2={badgeX}
                  y2={stemEndY}
                  stroke={cmpColor}
                  strokeWidth={1.5}
                  strokeDasharray="3 2"
                  opacity={0.82}
                />
                <g transform={`translate(${badgeX}, ${badgeY})`}>
                  <rect
                    x={-badgeW / 2}
                    y={-13.5}
                    width={badgeW}
                    height={27}
                    rx={13.5}
                    fill="var(--bg-surface-solid)"
                    stroke={cmpColor}
                    strokeWidth={1.8}
                    filter="url(#manim-glow)"
                  />
                  <rect x={-badgeW / 2} y={-13.5} width={badgeW} height={27} rx={13.5} fill={cmpSoft} />
                  <text y={4} textAnchor="middle" fill={cmpColor} fontSize={11.5} fontWeight={800} className="font-mono-code">
                    {badgeText}
                  </text>
                </g>
              </>
            );
          })()}
        </g>
      )}

      {/* B. Luminous Data-Flow Energy Transfer Arcs (DP / Dijkstra / BFS / Monotonic Stack) */}
      {transfers.map((tr, trIdx) => {
        const dstInfo = resolveAnchorInfo(tr.target, layouts);
        if (!dstInfo) return null;
        const dst = dstInfo.pt;
        const { solid, soft } = flowColorVar(tr.color);
        const arrowMarker = markerForColor(tr.color);
        const resolvedSources = tr.sources
          .map((s) => resolveAnchorInfo(s, layouts))
          .filter((x): x is NonNullable<typeof x> => x !== null);

        if (resolvedSources.length === 0) return null;

        // Dock matrix transfer formula callout cleanly ABOVE the matrix top edge so it NEVER occludes DP cells!
        const isMatrixTarget = dstInfo.ref.kind === 'matrix_cell';
        const pillW = tr.label ? Math.max(122, measureTextWidth(tr.label, 11.5) + 26) : 0;
        const pillX = isMatrixTarget
          ? Math.max(dstInfo.layout.origin.x + pillW / 2, dst.x)
          : dst.x;
        const pillY = isMatrixTarget ? dstInfo.layout.origin.y - 20 : dst.y - 50;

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
                  <circle cx={pt.x} cy={pt.y} r={22} fill={soft} stroke={solid} strokeWidth={2.2} opacity={0.85} />
                  <path
                    d={d}
                    fill="none"
                    stroke={solid}
                    strokeWidth={3}
                    opacity={0.92}
                    markerEnd={arrowMarker}
                    filter="url(#manim-glow)"
                    className="animate-manim-draw"
                  />
                  {t < 0.98 && (
                    <>
                      <circle cx={trail2.x} cy={trail2.y} r={5} fill={solid} opacity={0.28} />
                      <circle cx={trail1.x} cy={trail1.y} r={8} fill={solid} opacity={0.55} filter="url(#manim-glow)" />
                      <g transform={`translate(${orb.x}, ${orb.y})`}>
                        <circle r={16} fill={solid} opacity={0.26} filter="url(#manim-glow)" />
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
            {t > 0.62 && (
              <>
                <circle
                  cx={dst.x}
                  cy={dst.y}
                  r={27}
                  fill="none"
                  stroke={solid}
                  strokeWidth={3}
                  filter="url(#manim-glow)"
                  className="animate-pulse-ring"
                />
                <circle
                  cx={dst.x}
                  cy={dst.y}
                  r={27}
                  fill="none"
                  stroke={solid}
                  strokeWidth={2}
                  className="animate-pulse-ring-delayed"
                />
              </>
            )}

            {/* Non-Occluding Floating Formula Callout Pill */}
            {tr.label && (
              <g>
                {isMatrixTarget && (
                  <path
                    d={`M ${pillX} ${pillY + 14} L ${dst.x} ${dst.y - 24}`}
                    fill="none"
                    stroke={solid}
                    strokeWidth={1.3}
                    strokeOpacity={0.55}
                    strokeDasharray="3 3"
                  />
                )}
                <g transform={`translate(${pillX}, ${pillY})`}>
                  <rect
                    x={-pillW / 2}
                    y={-14}
                    width={pillW}
                    height={28}
                    rx={14}
                    fill="var(--bg-surface-solid)"
                    stroke={solid}
                    strokeWidth={1.8}
                    filter="url(#manim-glow)"
                  />
                  <rect x={-pillW / 2} y={-14} width={pillW} height={28} rx={14} fill={soft} />
                  <text y={4} textAnchor="middle" fill={solid} fontSize={11.5} fontWeight={700} className="font-mono-code">
                    {tr.label}
                  </text>
                </g>
              </g>
            )}
          </g>
        );
      })}
    </g>
  );
};
