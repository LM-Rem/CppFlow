import React from 'react';
import type { HoverInspectTarget } from '../types/trace';

interface HoverInspectorProps {
  target: HoverInspectTarget | null;
}

export const HoverInspector: React.FC<HoverInspectorProps> = ({ target }) => {
  if (!target) return null;

  // Keep popover comfortably inside the left 2/3 canvas region (avoiding Monaco gutter overlap)
  const cardW = 276;
  const estH = 180 + target.fields.length * 22;
  const canvasRightLimit = Math.round(window.innerWidth * 0.65);
  const preferRight = target.screenX + 18 + cardW <= canvasRightLimit;
  const left = preferRight
    ? Math.max(14, target.screenX + 18)
    : Math.max(14, Math.min(canvasRightLimit - cardW - 12, target.screenX - cardW - 18));
  const top = Math.min(window.innerHeight - estH - 18, Math.max(14, target.screenY + 14));

  return (
    <div
      className="fixed z-50 pointer-events-none glass-panel rounded-2xl p-3.5 shadow-2xl border"
      style={{
        left,
        top,
        width: cardW,
        borderColor: 'var(--border-strong)',
      }}
    >
      <div className="flex items-start justify-between gap-2 mb-1">
        <div>
          <div className="text-sm font-bold font-mono-code" style={{ color: 'var(--text-primary)' }}>
            {target.title}
          </div>
          <div className="text-[11px]" style={{ color: 'var(--text-secondary)' }}>
            {target.subtitle}
          </div>
        </div>
        {target.addr && (
          <span
            className="text-[10px] font-mono-code px-1.5 py-0.5 rounded-md shrink-0"
            style={{ background: 'var(--manim-blue-soft)', color: 'var(--manim-blue)' }}
          >
            {target.addr}
          </span>
        )}
      </div>

      <div
        className="text-[10.5px] font-mono-code px-2 py-1 rounded-lg mb-2.5 truncate"
        style={{ background: 'var(--bg-canvas)', color: 'var(--text-muted)' }}
      >
        {target.cppType}
      </div>

      {target.changeInfo && (
        <div
          className="mb-2.5 px-2.5 py-1.5 rounded-lg text-xs font-mono-code flex items-center justify-between"
          style={{ background: 'var(--manim-gold-soft)', color: 'var(--manim-gold)' }}
        >
          <span>本步变化</span>
          <span className="font-bold">
            {target.changeInfo.oldVal} → {target.changeInfo.newVal}
          </span>
        </div>
      )}

      <div className="space-y-1.5">
        {target.fields.map((f, idx) => (
          <div key={idx} className="flex items-center justify-between gap-3 text-xs">
            <span className="font-mono-code truncate" style={{ color: 'var(--text-secondary)' }}>
              {f.label}
            </span>
            <span
              className="font-mono-code font-semibold truncate max-w-[140px]"
              style={{ color: f.accent ? 'var(--manim-cyan)' : 'var(--text-primary)' }}
            >
              {f.value}
            </span>
          </div>
        ))}
      </div>
    </div>
  );
};
