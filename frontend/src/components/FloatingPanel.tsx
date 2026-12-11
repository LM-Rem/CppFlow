import React, { useEffect, useRef, useState } from 'react';
import { ChevronDown, ChevronUp, GripVertical } from 'lucide-react';

interface FloatingPanelProps {
  title: string;
  icon: React.ReactNode;
  badgeCount?: number;
  badgeBg?: string;
  badgeColor?: string;
  defaultLeft: number;
  defaultTop?: number;
  defaultBottom?: number;
  width?: number;
  defaultBodyHeight: number;
  minBodyHeight?: number;
  maxBodyHeight?: number;
  children: React.ReactNode;
}

/**
 * Draggable & vertically resizable glassmorphic floating panel inside the canvas section.
 * - Drag header bar to move freely anywhere inside the canvas bounds.
 * - Drag bottom grip handle to smoothly adjust panel height.
 */
export const FloatingPanel: React.FC<FloatingPanelProps> = ({
  title,
  icon,
  badgeCount,
  badgeBg,
  badgeColor,
  defaultLeft,
  defaultTop,
  defaultBottom,
  width = 232,
  defaultBodyHeight,
  minBodyHeight = 76,
  maxBodyHeight = 520,
  children,
}) => {
  const panelRef = useRef<HTMLDivElement>(null);
  const [collapsed, setCollapsed] = useState(false);
  const [pos, setPos] = useState<{ x: number; y: number } | null>(null);
  const [bodyHeight, setBodyHeight] = useState<number>(defaultBodyHeight);
  const [activeOp, setActiveOp] = useState<'drag' | 'resize' | null>(null);
  const userResizedRef = useRef(false);

  useEffect(() => {
    if (!userResizedRef.current) {
      setBodyHeight(defaultBodyHeight);
    }
  }, [defaultBodyHeight]);

  const dragMetaRef = useRef<{
    type: 'drag' | 'resize';
    startX: number;
    startY: number;
    origX: number;
    origY: number;
    origHeight: number;
    parentW: number;
    parentH: number;
    panelW: number;
  } | null>(null);

  useEffect(() => {
    const onMove = (e: PointerEvent) => {
      const m = dragMetaRef.current;
      if (!m) return;
      if (m.type === 'drag') {
        const nextX = Math.max(8, Math.min(m.parentW - m.panelW - 8, m.origX + (e.clientX - m.startX)));
        const nextY = Math.max(8, Math.min(m.parentH - 48, m.origY + (e.clientY - m.startY)));
        setPos({ x: nextX, y: nextY });
      } else if (m.type === 'resize') {
        userResizedRef.current = true;
        const nextH = Math.max(
          minBodyHeight,
          Math.min(maxBodyHeight, Math.min(m.parentH - 120, m.origHeight + (e.clientY - m.startY)))
        );
        setBodyHeight(nextH);
      }
    };

    const onUp = () => {
      if (dragMetaRef.current) {
        dragMetaRef.current = null;
        setActiveOp(null);
      }
    };

    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    window.addEventListener('pointercancel', onUp);
    return () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('pointercancel', onUp);
    };
  }, [maxBodyHeight, minBodyHeight]);

  const handleHeaderPointerDown = (e: React.PointerEvent) => {
    if (e.button !== 0) return;
    // Ignore clicks on the collapse toggle button
    if ((e.target as HTMLElement).closest('button[data-collapse-btn="true"]')) return;
    e.preventDefault();
    e.stopPropagation();

    const el = panelRef.current;
    const parent = el?.offsetParent as HTMLElement | null;
    if (!el || !parent) return;

    const pRect = parent.getBoundingClientRect();
    const eRect = el.getBoundingClientRect();
    const curX = pos ? pos.x : eRect.left - pRect.left;
    const curY = pos ? pos.y : eRect.top - pRect.top;

    // Lock into explicit top/left coordinates on first drag
    if (!pos) setPos({ x: curX, y: curY });

    dragMetaRef.current = {
      type: 'drag',
      startX: e.clientX,
      startY: e.clientY,
      origX: curX,
      origY: curY,
      origHeight: bodyHeight,
      parentW: pRect.width,
      parentH: pRect.height,
      panelW: eRect.width,
    };
    setActiveOp('drag');
  };

  const handleResizePointerDown = (e: React.PointerEvent) => {
    if (e.button !== 0) return;
    e.preventDefault();
    e.stopPropagation();

    const el = panelRef.current;
    const parent = el?.offsetParent as HTMLElement | null;
    if (!el || !parent) return;

    const pRect = parent.getBoundingClientRect();
    const eRect = el.getBoundingClientRect();
    const curX = pos ? pos.x : eRect.left - pRect.left;
    const curY = pos ? pos.y : eRect.top - pRect.top;

    // Anchor top position when resizing so downward drag expands downward cleanly
    if (!pos && defaultBottom !== undefined) {
      setPos({ x: curX, y: curY });
    }

    dragMetaRef.current = {
      type: 'resize',
      startX: e.clientX,
      startY: e.clientY,
      origX: curX,
      origY: curY,
      origHeight: bodyHeight,
      parentW: pRect.width,
      parentH: pRect.height,
      panelW: eRect.width,
    };
    setActiveOp('resize');
  };

  const posStyle: React.CSSProperties = pos
    ? { left: pos.x, top: pos.y, width }
    : {
        left: defaultLeft,
        ...(defaultTop !== undefined ? { top: defaultTop } : {}),
        ...(defaultBottom !== undefined ? { bottom: defaultBottom } : {}),
        width,
      };

  return (
    <div
      ref={panelRef}
      style={posStyle}
      className={`absolute z-20 glass-panel rounded-2xl shadow-xl overflow-hidden flex flex-col select-none ${
        activeOp ? 'ring-1 ring-sky-400/60 shadow-2xl' : ''
      }`}
    >
      {/* Draggable Title Bar */}
      <div
        onPointerDown={handleHeaderPointerDown}
        title="按住标题栏可自由拖动位置"
        className={`w-full px-2.5 py-2 flex items-center justify-between text-xs font-semibold transition-colors btn-ghost-surface ${
          activeOp === 'drag' ? 'cursor-grabbing' : 'cursor-grab'
        }`}
        style={{ color: 'var(--text-primary)' }}
      >
        <span className="flex items-center gap-1.5 min-w-0">
          <GripVertical className="w-3.5 h-3.5 opacity-45 shrink-0" />
          {icon}
          <span className="truncate">{title}</span>
          {badgeCount !== undefined && (
            <span
              className="px-1.5 py-0.5 rounded-md text-[10px] font-mono-code shrink-0"
              style={{ background: badgeBg, color: badgeColor }}
            >
              {badgeCount}
            </span>
          )}
        </span>
        <button
          type="button"
          data-collapse-btn="true"
          onClick={() => setCollapsed((c) => !c)}
          title={collapsed ? '展开面板' : '折叠面板'}
          className="p-0.5 rounded-md btn-ghost-surface transition-colors cursor-pointer shrink-0"
          style={{ color: 'var(--text-secondary)' }}
        >
          {collapsed ? <ChevronDown className="w-3.5 h-3.5" /> : <ChevronUp className="w-3.5 h-3.5" />}
        </button>
      </div>

      {/* Scrollable Resizable Body */}
      {!collapsed && (
        <>
          <div
            className="overflow-y-auto border-t select-text"
            style={{
              height: bodyHeight,
              borderColor: 'var(--border-subtle)',
            }}
          >
            {children}
          </div>

          {/* Bottom Height Resize Handle */}
          <div
            onPointerDown={handleResizePointerDown}
            title="上下拖动调节面板高度"
            className="h-2.5 w-full flex items-center justify-center cursor-ns-resize hover:bg-sky-400/15 transition-colors border-t shrink-0"
            style={{ borderColor: 'var(--border-subtle)' }}
          >
            <span
              className="w-9 h-1 rounded-full transition-colors"
              style={{
                background: activeOp === 'resize' ? 'var(--manim-blue)' : 'var(--border-strong)',
              }}
            />
          </div>
        </>
      )}
    </div>
  );
};
