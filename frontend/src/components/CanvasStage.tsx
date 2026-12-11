import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Maximize2, RotateCcw, ZoomIn, ZoomOut, Move, Play, Eye, EyeOff, Sparkles } from 'lucide-react';
import type {
  ArrayDisplayMode,
  DataStructureKind,
  ExecutionPhase,
  FlowMeta,
  HoverInspectTarget,
  Point,
  TraceStep,
} from '../types/trace';
import { computeStageLayout, type LayoutOverrides } from '../engine/layoutEngine';
import { ArrayRenderer } from './renderers/ArrayRenderer';
import { MatrixRenderer } from './renderers/MatrixRenderer';
import { LinkedListRenderer } from './renderers/LinkedListRenderer';
import { TreeRenderer } from './renderers/TreeRenderer';
import { GraphRenderer } from './renderers/GraphRenderer';
import { StackQueueRenderer } from './renderers/StackQueueRenderer';
import { HashMapRenderer } from './renderers/HashMapRenderer';
import { CinemaOverlayLayer } from './renderers/CinemaOverlayLayer';

interface CanvasStageProps {
  svgRef: React.RefObject<SVGSVGElement | null>;
  step: TraceStep | null;
  flowMeta: FlowMeta | null;
  traceSessionId: number;
  phase: ExecutionPhase;
  animProgress: number;
  viewOverrides: Record<string, DataStructureKind>;
  layoutOverrides: LayoutOverrides;
  arrayDisplayMode: ArrayDisplayMode;
  onToggleArrayMode: () => void;
  highlightedVar: string | null;
  panelsVisible: boolean;
  onTogglePanelsVisible: () => void;
  onQuickStartPlay: () => void;
  onUpdateContainerOffset: (entityId: string, delta: Point) => void;
  onUpdateNodeOffset: (entityId: string, nodeId: string, delta: Point) => void;
  onResetLayout: () => void;
  onHover: (target: HoverInspectTarget | null) => void;
  onSwitchView: (entityId: string, newKind: DataStructureKind) => void;
}

type DragSession =
  | { type: 'pan'; startX: number; startY: number; origPan: Point }
  | { type: 'container'; entityId: string; startX: number; startY: number; origOffset: Point }
  | { type: 'node'; entityId: string; nodeId: string; startX: number; startY: number; origOffset: Point };

export const CanvasStage: React.FC<CanvasStageProps> = ({
  svgRef,
  step,
  flowMeta,
  traceSessionId,
  phase,
  animProgress,
  viewOverrides,
  layoutOverrides,
  arrayDisplayMode,
  onToggleArrayMode,
  highlightedVar,
  panelsVisible,
  onTogglePanelsVisible,
  onQuickStartPlay,
  onUpdateContainerOffset,
  onUpdateNodeOffset,
  onResetLayout,
  onHover,
  onSwitchView,
}) => {
  const [viewport, setViewport] = useState<{ x: number; y: number; zoom: number }>({
    x: 0,
    y: 0,
    zoom: 1,
  });
  const pan: Point = { x: viewport.x, y: viewport.y };
  const zoom = viewport.zoom;
  const [draggingKey, setDraggingKey] = useState<string | null>(null);
  const dragRef = useRef<DragSession | null>(null);
  const zoomRef = useRef(zoom);
  zoomRef.current = zoom;
  const userManuallyPannedRef = useRef(false);
  const lastAutoFittedEntitiesSigRef = useRef<string>('');

  const entities = step?.entities ?? [];
  const diffs = step?.diffs ?? [];
  const cursors = step?.cursors ?? [];

  const layouts = useMemo(
    () => computeStageLayout(entities, viewOverrides, layoutOverrides),
    [entities, viewOverrides, layoutOverrides]
  );

  const activeFrame = step?.frames?.[step.frames.length - 1] ?? null;
  const standaloneScalars = useMemo(() => {
    if (!activeFrame || entities.length > 0) return [];
    return activeFrame.locals.filter((v) => v.kind === 'scalar' || v.kind === 'pointer');
  }, [activeFrame, entities.length]);

  const handleFitView = useCallback(() => {
    const svg = svgRef.current;
    const allLayouts = Object.values(layouts);
    if (!svg || allLayouts.length === 0) {
      setViewport({ x: 0, y: 0, zoom: 1 });
      return;
    }
    let minX = Infinity;
    let minY = Infinity;
    let maxX = -Infinity;
    let maxY = -Infinity;
    for (const l of allLayouts) {
      minX = Math.min(minX, l.origin.x - 42);
      minY = Math.min(minY, l.origin.y - 44);
      maxX = Math.max(maxX, l.origin.x + l.width + 54);
      maxY = Math.max(maxY, l.origin.y + l.height + 54);
      for (const p of Object.values(l.nodePositions)) {
        minX = Math.min(minX, p.x - 68);
        minY = Math.min(minY, p.y - 82);
        maxX = Math.max(maxX, p.x + 92);
        maxY = Math.max(maxY, p.y + 82);
      }
    }
    const rect = svg.getBoundingClientRect();
    if (rect.width < 100 || rect.height < 100) return;

    const hasLeftRail = panelsVisible && ((step?.role_cards?.length ?? 0) > 0 || (step?.frames?.length ?? 0) > 0);
    const padTop = 116;
    const padBottom = 128;
    const padLeft = hasLeftRail ? Math.min(242, Math.round(rect.width * 0.27)) : 44;
    const padRight = 32;
    const availW = Math.max(240, rect.width - padLeft - padRight);
    const availH = Math.max(200, rect.height - padTop - padBottom);

    const contentW = Math.max(200, maxX - minX);
    const contentH = Math.max(180, maxY - minY);
    const fitZ = Math.min(1.08, Math.max(0.56, Math.min(availW / contentW, availH / contentH)));
    const centerX = (minX + maxX) / 2;
    const centerY = (minY + maxY) / 2;

    setViewport({
      zoom: fitZ,
      x: padLeft + availW / 2 - centerX * fitZ,
      y: padTop + availH / 2 - centerY * fitZ,
    });
  }, [layouts, panelsVisible, step?.frames?.length, step?.role_cards?.length, svgRef]);

  useEffect(() => {
    userManuallyPannedRef.current = false;
    lastAutoFittedEntitiesSigRef.current = '';
  }, [traceSessionId]);

  // Refit smoothly when toggling panels visibility unless user manually panned
  useEffect(() => {
    if (userManuallyPannedRef.current || entities.length === 0) return;
    const id = requestAnimationFrame(() => handleFitView());
    return () => cancelAnimationFrame(id);
  }, [panelsVisible, arrayDisplayMode, entities.length, handleFitView]);

  const entitiesSig = entities
    .map((e) => {
      const nCount = Array.isArray(e.data.nodes)
        ? e.data.nodes.length
        : Array.isArray(e.data.elements)
          ? e.data.elements.length
          : Array.isArray(e.data.rows)
            ? e.data.rows.length
            : Array.isArray(e.data.entries)
              ? e.data.entries.length
              : 0;
      return `${e.id}:${viewOverrides[e.id] ?? e.kind}:${nCount}`;
    })
    .join('|');

  useEffect(() => {
    if (!entitiesSig || userManuallyPannedRef.current) return;
    if (entitiesSig !== lastAutoFittedEntitiesSigRef.current) {
      lastAutoFittedEntitiesSigRef.current = entitiesSig;
      const id = requestAnimationFrame(() => handleFitView());
      return () => cancelAnimationFrame(id);
    }
  }, [entitiesSig, handleFitView]);

  useEffect(() => {
    const onWinMove = (e: PointerEvent) => {
      const session = dragRef.current;
      if (!session) return;
      const dx = e.clientX - session.startX;
      const dy = e.clientY - session.startY;
      const z = zoomRef.current;
      if (session.type === 'pan') {
        userManuallyPannedRef.current = true;
        setViewport((prev) => ({
          ...prev,
          x: session.origPan.x + dx,
          y: session.origPan.y + dy,
        }));
      } else if (session.type === 'container') {
        onUpdateContainerOffset(session.entityId, {
          x: session.origOffset.x + dx / z,
          y: session.origOffset.y + dy / z,
        });
      } else if (session.type === 'node') {
        onUpdateNodeOffset(session.entityId, session.nodeId, {
          x: session.origOffset.x + dx / z,
          y: session.origOffset.y + dy / z,
        });
      }
    };

    const onWinUp = () => {
      if (dragRef.current) {
        dragRef.current = null;
        setDraggingKey(null);
      }
    };

    window.addEventListener('pointermove', onWinMove);
    window.addEventListener('pointerup', onWinUp);
    window.addEventListener('pointercancel', onWinUp);
    return () => {
      window.removeEventListener('pointermove', onWinMove);
      window.removeEventListener('pointerup', onWinUp);
      window.removeEventListener('pointercancel', onWinUp);
    };
  }, [onUpdateContainerOffset, onUpdateNodeOffset]);

  useEffect(() => {
    const svg = svgRef.current;
    if (!svg) return;

    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      userManuallyPannedRef.current = true;
      const rect = svg.getBoundingClientRect();
      const mx = e.clientX - rect.left;
      const my = e.clientY - rect.top;
      const factor = e.deltaY < 0 ? 1.09 : 0.92;

      setViewport((prev) => {
        const nextZoom = Math.max(0.35, Math.min(2.6, prev.zoom * factor));
        return {
          zoom: nextZoom,
          x: mx - ((mx - prev.x) / prev.zoom) * nextZoom,
          y: my - ((my - prev.y) / prev.zoom) * nextZoom,
        };
      });
    };

    svg.addEventListener('wheel', onWheel, { passive: false });
    return () => svg.removeEventListener('wheel', onWheel);
  }, [svgRef]);

  const handleStagePointerDown = useCallback(
    (e: React.PointerEvent<SVGSVGElement>) => {
      if (e.button !== 0) return;
      dragRef.current = { type: 'pan', startX: e.clientX, startY: e.clientY, origPan: { x: viewport.x, y: viewport.y } };
      setDraggingKey('__pan__');
    },
    [viewport.x, viewport.y]
  );

  const handleStartContainerDrag = useCallback(
    (e: React.PointerEvent, entityId: string) => {
      e.stopPropagation();
      if (e.button !== 0) return;
      const orig = layoutOverrides.containerOffsets[entityId] ?? { x: 0, y: 0 };
      dragRef.current = {
        type: 'container',
        entityId,
        startX: e.clientX,
        startY: e.clientY,
        origOffset: { ...orig },
      };
      setDraggingKey(entityId);
      onHover(null);
    },
    [layoutOverrides.containerOffsets, onHover]
  );

  const handleStartNodeDrag = useCallback(
    (e: React.PointerEvent, entityId: string, nodeId: string) => {
      e.stopPropagation();
      if (e.button !== 0) return;
      const key = `${entityId}::${nodeId}`;
      const orig = layoutOverrides.nodeOffsets[key] ?? { x: 0, y: 0 };
      dragRef.current = {
        type: 'node',
        entityId,
        nodeId,
        startX: e.clientX,
        startY: e.clientY,
        origOffset: { ...orig },
      };
      setDraggingKey(key);
      onHover(null);
    },
    [layoutOverrides.nodeOffsets, onHover]
  );

  const showBriefingCard = Boolean(step && entities.length === 0 && standaloneScalars.length === 0);

  return (
    <div className="relative w-full h-full cppflow-canvas-bg overflow-hidden select-none">
      <svg
        ref={svgRef}
        className={`w-full h-full block touch-none ${draggingKey === '__pan__' ? 'cursor-grabbing' : 'cursor-grab'}`}
        onPointerDown={handleStagePointerDown}
        onMouseLeave={() => onHover(null)}
      >
        <defs>
          {/* Manim luminous soft aura filter */}
          <filter id="manim-glow" x="-40%" y="-40%" width="180%" height="180%">
            <feGaussianBlur stdDeviation="4" result="blur" />
            <feMerge>
              <feMergeNode in="blur" />
              <feMergeNode in="SourceGraphic" />
            </feMerge>
          </filter>

          {/* Complete 6-color + muted crisp SVG arrowheads */}
          {[
            { id: 'arrow-blue', color: 'var(--manim-blue)' },
            { id: 'arrow-gold', color: 'var(--manim-gold)' },
            { id: 'arrow-emerald', color: 'var(--manim-emerald)' },
            { id: 'arrow-rose', color: 'var(--manim-rose)' },
            { id: 'arrow-violet', color: 'var(--manim-violet)' },
            { id: 'arrow-cyan', color: 'var(--manim-cyan)' },
            { id: 'arrow-muted', color: 'var(--edge-stroke)' },
          ].map((m) => (
            <marker
              key={m.id}
              id={m.id}
              viewBox="0 0 10 10"
              refX="8.5"
              refY="5"
              markerWidth="6.5"
              markerHeight="6.5"
              orient="auto-start-reverse"
            >
              <path d="M 0 1.2 L 9 5 L 0 8.8 z" fill={m.color} />
            </marker>
          ))}
        </defs>

        <g transform={`translate(${pan.x}, ${pan.y}) scale(${zoom})`}>
          {entities.map((ent) => {
            const layout = layouts[ent.id];
            if (!layout) return null;
            const kind = viewOverrides[ent.id] ?? ent.kind;
            const common = {
              entity: ent,
              layout,
              diffs,
              cursors,
              zones: step?.zones ?? [],
              focusRange: step?.focus_range ?? null,
              brokenEdges: step?.broken_edges ?? [],
              phase,
              animProgress,
              stepKey: step?.step ?? 0,
              draggingKey,
              arrayDisplayMode,
              onToggleArrayMode,
              highlightedVar,
              onStartContainerDrag: handleStartContainerDrag,
              onStartNodeDrag: handleStartNodeDrag,
              onHover,
              onSwitchView,
            };

            if (kind === 'array' || kind === 'set') return <ArrayRenderer key={ent.id} {...common} />;
            if (kind === 'matrix') return <MatrixRenderer key={ent.id} {...common} />;
            if (kind === 'linked_list' || kind === 'doubly_linked_list') return <LinkedListRenderer key={ent.id} {...common} />;
            if (kind === 'binary_tree') return <TreeRenderer key={ent.id} {...common} />;
            if (kind === 'graph') return <GraphRenderer key={ent.id} {...common} />;
            if (kind === 'stack' || kind === 'queue') return <StackQueueRenderer key={ent.id} {...common} />;
            if (kind === 'hash_map') return <HashMapRenderer key={ent.id} {...common} />;
            return null;
          })}

          {/* High-impact Manim Cinematography Layer */}
          <CinemaOverlayLayer
            layouts={layouts}
            condition={step?.condition}
            transfers={step?.transfers ?? []}
            phase={phase}
            animProgress={animProgress}
            stepKey={step?.step ?? 0}
          />

          {/* Fallback scalar cards when code has only scalar variables */}
          {standaloneScalars.length > 0 && (
            <g transform="translate(260, 210)">
              {standaloneScalars.map((v, i) => {
                const updated =
                  phase === 'canvas_animate' &&
                  diffs.some((d) => (d.kind === 'SET_VALUE' || d.kind === 'CREATE_VAR') && d.target_id === v.name);
                return (
                  <g
                    key={`scalar_${v.name}`}
                    transform={`translate(${i * 150}, 0)`}
                    onMouseEnter={(e) =>
                      onHover({
                        screenX: e.clientX,
                        screenY: e.clientY,
                        title: v.name,
                        subtitle: '标量变量',
                        cppType: v.type,
                        addr: v.addr,
                        fields: [{ label: '当前值', value: v.display_value, accent: true }],
                      })
                    }
                    onMouseLeave={() => onHover(null)}
                  >
                    <rect
                      x={0}
                      y={0}
                      width={126}
                      height={76}
                      rx={14}
                      fill={updated ? 'var(--manim-gold-soft)' : 'var(--cell-fill)'}
                      stroke={updated ? 'var(--manim-gold)' : 'var(--node-stroke)'}
                      strokeWidth={updated ? 2.4 : 1.5}
                      filter={updated ? 'url(#manim-glow)' : undefined}
                    />
                    <text x={63} y={24} textAnchor="middle" fill="var(--text-secondary)" fontSize={12} fontWeight={600} className="font-mono-code">
                      {v.name}
                    </text>
                    <text x={63} y={54} textAnchor="middle" fill="var(--node-text)" fontSize={20} fontWeight={700} className="font-mono-code">
                      {v.display_value}
                    </text>
                  </g>
                );
              })}
            </g>
          )}
        </g>
      </svg>

      {/* Cinematic Algorithm Briefing Stage (replaces blank void at Step 0 entry!) */}
      {showBriefingCard && (
        <div className="absolute inset-0 flex items-center justify-center pointer-events-none px-6">
          <div
            className="glass-panel rounded-3xl p-6 max-w-md w-full text-center pointer-events-auto border"
            style={{ borderColor: 'var(--border-strong)' }}
          >
            <div
              className="w-12 h-12 rounded-2xl mx-auto mb-3.5 flex items-center justify-center shadow-lg"
              style={{ background: 'linear-gradient(135deg, var(--manim-blue-soft), var(--manim-violet-soft))', border: '1px solid var(--border-strong)' }}
            >
              <Sparkles className="w-5 h-5" style={{ color: 'var(--manim-blue)' }} />
            </div>
            <h2 className="text-base font-extrabold tracking-tight" style={{ color: 'var(--text-primary)' }}>
              {flowMeta?.title || '程序准备就绪'}
            </h2>
            {flowMeta?.summary && (
              <p className="text-xs mt-2 leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
                {flowMeta.summary}
              </p>
            )}
            {flowMeta && flowMeta.phases.length > 0 && (
              <div className="flex flex-wrap items-center justify-center gap-1.5 mt-4">
                {flowMeta.phases.map((p, i) => (
                  <span
                    key={p}
                    className="text-[10.5px] px-2 py-0.5 rounded-full font-medium"
                    style={{ background: 'var(--bg-canvas)', color: 'var(--text-secondary)', border: '1px solid var(--border-subtle)' }}
                  >
                    {i + 1}. {p}
                  </span>
                ))}
              </div>
            )}
            <button
              onClick={onQuickStartPlay}
              className="mt-5 inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-bold text-white shadow-lg transition-transform active:scale-95 cursor-pointer"
              style={{
                background: 'linear-gradient(135deg, #0284c7, #38bdf8)',
                boxShadow: '0 6px 20px -4px rgba(56, 189, 248, 0.45)',
              }}
            >
              <Play className="w-3.5 h-3.5 fill-current" />
              <span>开始动画演绎 (Space)</span>
            </button>
          </div>
        </div>
      )}

      {/* Empty Stage Hint before first run */}
      {!step && (
        <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none px-8 text-center">
          <div className="w-16 h-16 rounded-2xl glass-panel flex items-center justify-center mb-4 shadow-lg">
            <Move className="w-7 h-7" style={{ color: 'var(--manim-blue)' }} />
          </div>
          <h2 className="text-lg font-bold tracking-tight" style={{ color: 'var(--text-primary)' }}>
            点击右上角「运行并生成动画」开始体验
          </h2>
          <p className="text-sm mt-1.5 max-w-md" style={{ color: 'var(--text-secondary)' }}>
            所有节点与结构均可自由拖动且实时重绘连线，悬停任意元素可透视完整结构体与内存地址。
          </p>
        </div>
      )}

      {/* Bottom-Right Canvas Viewport Controls */}
      <div className="absolute right-4 bottom-22 flex items-center gap-1 glass-panel rounded-xl p-1.5 shadow-lg">
        <button
          onClick={onTogglePanelsVisible}
          title={panelsVisible ? '隐藏左侧看板与调用栈 (H)' : '显示左侧看板与调用栈 (H)'}
          className="p-1.5 rounded-lg btn-ghost-surface transition-colors cursor-pointer"
          style={{ color: panelsVisible ? 'var(--text-secondary)' : 'var(--manim-gold)' }}
        >
          {panelsVisible ? <Eye className="w-4 h-4" /> : <EyeOff className="w-4 h-4" />}
        </button>
        <div className="w-px h-4 mx-0.5" style={{ background: 'var(--border-subtle)' }} />
        <button
          onClick={() => setViewport((v) => ({ ...v, zoom: Math.min(2.6, v.zoom * 1.18) }))}
          title="放大画布"
          className="p-1.5 rounded-lg btn-ghost-surface transition-colors cursor-pointer"
          style={{ color: 'var(--text-secondary)' }}
        >
          <ZoomIn className="w-4 h-4" />
        </button>
        <span className="text-xs font-mono-code px-1 min-w-[42px] text-center" style={{ color: 'var(--text-secondary)' }}>
          {Math.round(zoom * 100)}%
        </span>
        <button
          onClick={() => setViewport((v) => ({ ...v, zoom: Math.max(0.35, v.zoom * 0.85) }))}
          title="缩小画布"
          className="p-1.5 rounded-lg btn-ghost-surface transition-colors cursor-pointer"
          style={{ color: 'var(--text-secondary)' }}
        >
          <ZoomOut className="w-4 h-4" />
        </button>
        <div className="w-px h-4 mx-0.5" style={{ background: 'var(--border-subtle)' }} />
        <button
          onClick={() => {
            userManuallyPannedRef.current = false;
            handleFitView();
          }}
          title="自适应居中视图"
          className="p-1.5 rounded-lg btn-ghost-surface transition-colors cursor-pointer"
          style={{ color: 'var(--text-secondary)' }}
        >
          <Maximize2 className="w-4 h-4" />
        </button>
        <button
          onClick={() => {
            onResetLayout();
            userManuallyPannedRef.current = false;
            lastAutoFittedEntitiesSigRef.current = '';
            requestAnimationFrame(() => handleFitView());
          }}
          title="重新整理布局（清除手动拖拽偏移）"
          className="flex items-center gap-1 px-2 py-1 rounded-lg text-xs font-medium btn-ghost-surface transition-colors cursor-pointer"
          style={{ color: 'var(--manim-blue)' }}
        >
          <RotateCcw className="w-3.5 h-3.5" />
          <span>整理布局</span>
        </button>
      </div>
    </div>
  );
};
