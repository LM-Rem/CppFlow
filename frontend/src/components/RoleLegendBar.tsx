import React from 'react';
import { BookOpen } from 'lucide-react';
import { flowColorVar, type ExecutionPhase, type FlowVarRole } from '../types/trace';
import { FloatingPanel } from './FloatingPanel';

interface RoleLegendBarProps {
  roleCards: FlowVarRole[];
  phase: ExecutionPhase;
}

/**
 * Persistent, anti-flicker Variable Role Legend — draggable via title bar & height-resizable via bottom handle.
 */
export const RoleLegendBar: React.FC<RoleLegendBarProps> = ({ roleCards, phase }) => {
  if (!roleCards || roleCards.length === 0) return null;

  const isAnimating = phase === 'canvas_animate';

  return (
    <FloatingPanel
      title="变量角色看板"
      icon={<BookOpen className="w-3.5 h-3.5 shrink-0" style={{ color: 'var(--manim-gold)' }} />}
      badgeCount={roleCards.length}
      badgeBg="var(--manim-gold-soft)"
      badgeColor="var(--manim-gold)"
      defaultLeft={12}
      defaultTop={106}
      width={228}
      defaultBodyHeight={236}
      minBodyHeight={84}
      maxBodyHeight={520}
    >
      <div className="px-2.5 py-2 space-y-1.5">
        {roleCards.map((card) => {
          const { solid, soft } = flowColorVar(card.color);
          const isChanged = isAnimating && card.status === 'changed';
          const isDimmed = card.status === 'dimmed' || card.status === 'uninitialized';

          return (
            <div
              key={card.name}
              className="rounded-xl px-2.5 py-1.5 border transition-all duration-200"
              style={{
                opacity: isDimmed ? 0.52 : 1,
                background: isChanged ? soft : 'var(--bg-canvas)',
                borderColor: isChanged ? solid : 'var(--border-subtle)',
                boxShadow: isChanged ? `0 0 12px ${soft}` : undefined,
              }}
              title={card.desc || `${card.name}: ${card.label}`}
            >
              {/* Row 1: Variable identifier + live value badge */}
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5 min-w-0">
                  <span className="w-2 h-2 rounded-full shrink-0" style={{ background: solid }} />
                  <span className="text-xs font-bold font-mono-code shrink-0" style={{ color: solid }}>
                    {card.name}
                  </span>
                </div>

                <div className="flex items-center gap-1 shrink-0 font-mono-code text-[11px]">
                  {isChanged && card.prev_value ? (
                    <span className="px-1.5 py-0.5 rounded-md font-bold" style={{ background: soft, color: solid }}>
                      {card.prev_value}→{card.value}
                    </span>
                  ) : (
                    <span
                      className="px-1.5 py-0.5 rounded-md font-semibold max-w-[116px] truncate"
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

              {/* Row 2: Full Chinese role title + concise description */}
              <div className="mt-1 flex flex-wrap items-baseline gap-x-1.5 gap-y-0.5">
                <span
                  className="text-[10.5px] font-semibold px-1.5 py-0.2 rounded shrink-0"
                  style={{ background: soft, color: solid }}
                >
                  {card.label}
                </span>
                {card.desc && (
                  <span className="text-[10px] leading-snug" style={{ color: 'var(--text-secondary)' }}>
                    {card.desc}
                  </span>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </FloatingPanel>
  );
};
