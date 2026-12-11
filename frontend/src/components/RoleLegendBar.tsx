import React from 'react';
import { BookOpen } from 'lucide-react';
import { flowColorVar, type ExecutionPhase, type FlowVarRole } from '../types/trace';
import { FloatingPanel } from './FloatingPanel';

interface RoleLegendBarProps {
  roleCards: FlowVarRole[];
  phase: ExecutionPhase;
  highlightedVar?: string | null;
  onHighlightVar?: (name: string | null) => void;
}

/**
 * Persistent, anti-flicker Variable Role Legend — compact high-density cards so 5+ variables stay visible at once,
 * with live canvas cross-highlighting on hover!
 */
export const RoleLegendBar: React.FC<RoleLegendBarProps> = ({
  roleCards,
  phase,
  highlightedVar,
  onHighlightVar,
}) => {
  if (!roleCards || roleCards.length === 0) return null;

  const isAnimating = phase === 'canvas_animate';
  const idealHeight = Math.min(324, Math.max(118, roleCards.length * 57 + 16));

  return (
    <FloatingPanel
      title="变量角色看板"
      icon={<BookOpen className="w-3.5 h-3.5 shrink-0" style={{ color: 'var(--manim-gold)' }} />}
      badgeCount={roleCards.length}
      badgeBg="var(--manim-gold-soft)"
      badgeColor="var(--manim-gold)"
      defaultLeft={12}
      defaultTop={104}
      width={234}
      defaultBodyHeight={idealHeight}
      minBodyHeight={84}
      maxBodyHeight={520}
    >
      <div className="px-2 py-1.5 space-y-1.5">
        {roleCards.map((card) => {
          const { solid, soft } = flowColorVar(card.color);
          const isChanged = isAnimating && card.status === 'changed';
          const isDimmed = card.status === 'dimmed' || card.status === 'uninitialized';
          const isHovered = highlightedVar === card.name;

          return (
            <div
              key={card.name}
              onMouseEnter={() => onHighlightVar?.(card.name)}
              onMouseLeave={() => onHighlightVar?.(null)}
              className="rounded-xl px-2.5 py-1.5 border transition-all duration-200 cursor-default"
              style={{
                opacity: isDimmed && !isHovered ? 0.52 : 1,
                background: isChanged || isHovered ? soft : 'var(--bg-canvas)',
                borderColor: isChanged || isHovered ? solid : 'var(--border-subtle)',
                boxShadow: isChanged || isHovered ? `0 0 12px ${soft}` : undefined,
              }}
              title={card.desc ? `${card.name} (${card.label})：${card.desc}` : `${card.name}: ${card.label}`}
            >
              {/* Row 1: Identifier + Role Tag + Live Value */}
              <div className="flex items-center justify-between gap-1.5">
                <div className="flex items-center gap-1.5 min-w-0">
                  <span className="w-2 h-2 rounded-full shrink-0" style={{ background: solid }} />
                  <span className="text-xs font-bold font-mono-code shrink-0" style={{ color: solid }}>
                    {card.name}
                  </span>
                  <span
                    className="text-[10px] font-semibold px-1.5 py-0.2 rounded truncate"
                    style={{ background: soft, color: solid }}
                  >
                    {card.label}
                  </span>
                </div>

                <div className="flex items-center gap-1 shrink-0 font-mono-code text-[11px]">
                  {isChanged && card.prev_value ? (
                    <span className="px-1.5 py-0.5 rounded-md font-bold" style={{ background: soft, color: solid }}>
                      {card.prev_value}→{card.value}
                    </span>
                  ) : (
                    <span
                      className="px-1.5 py-0.5 rounded-md font-semibold max-w-[92px] truncate"
                      style={{
                        background: 'var(--bg-surface-solid)',
                        color: isDimmed ? 'var(--text-muted)' : 'var(--text-primary)',
                      }}
                    >
                      {card.value ?? '待用'}
                    </span>
                  )}
                </div>
              </div>

              {/* Row 2: Single-line crisp description (full text in native tooltip) */}
              {card.desc && (
                <div
                  className="mt-1 text-[10px] leading-snug truncate"
                  style={{ color: 'var(--text-secondary)' }}
                >
                  {card.desc}
                </div>
              )}
            </div>
          );
        })}
      </div>
    </FloatingPanel>
  );
};
