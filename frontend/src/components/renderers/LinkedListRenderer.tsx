import React from 'react';
import { NODE_RADIUS } from '../../engine/layoutEngine';
import { computeNodeEdgePath, manimSmooth, quadraticPointAt } from '../../engine/bezierMath';
import { measureTextWidth, placeBadgesInLanes } from '../../engine/labelPlacer';
import { formatShortVal, pickCursorColor, type RendererCommonProps } from './types';
import type { FieldValue } from '../../types/trace';

interface ListNodeData {
  id: string;
  addr: string;
  type: string;
  value: string;
  fields: FieldValue[];
  pointers: Record<string, string | null>;
}

interface ListEdgeData {
  from: string;
  to: string;
  label: string;
}

interface StackPointerTag {
  name: string;
  scope: string;
  target: string | null;
  is_active?: boolean;
}

export const LinkedListRenderer: React.FC<RendererCommonProps> = ({
  entity,
  layout,
  diffs,
  brokenEdges = [],
  phase,
  animProgress,
  stepKey,
  draggingKey,
  highlightedVar,
  onStartContainerDrag,
  onStartNodeDrag,
  onHover,
}) => {
  const nodes = (entity.data.nodes as ListNodeData[]) || [];
  const edges = (entity.data.edges as ListEdgeData[]) || [];
  const pointers = (entity.data.pointers as StackPointerTag[]) || [];
  const isDoubly = layout.kind === 'doubly_linked_list';
  const isAnimating = phase === 'canvas_animate';
  const easedT = manimSmooth(animProgress);

  const entityDiffs = diffs.filter((d) => d.entity_id === entity.id);
  const createdIds = new Set(entityDiffs.filter((d) => d.kind === 'NODE_CREATE').map((d) => d.target_id));
  const updatedIds = new Set(entityDiffs.filter((d) => d.kind === 'NODE_UPDATE').map((d) => d.target_id));
  const rewiredEdgeKeys = new Set(
    entityDiffs
      .filter((d) => d.kind === 'POINTER_REWIRE' && d.from_ref && d.field)
      .map((d) => `${d.from_ref}:${d.field}`)
  );
  const rewiredPtrNames = new Set(
    entityDiffs.filter((d) => d.kind === 'POINTER_REWIRE' && d.from_ref === d.field).map((d) => d.field)
  );
  const myBrokenEdges = brokenEdges.filter((b) => b.entity_id === entity.id);

  // Group & deduplicate stack pointers, then run global collision-free multi-lane placement!
  const ptrsByTarget = new Map<string, StackPointerTag[]>();
  const activePtrVisuals: Array<{
    id: string;
    ptr: StackPointerTag;
    anchorX: number;
    anchorY: number;
    width: number;
    color: string;
    isRewired: boolean;
    priority: number;
  }> = [];
  const nullPtrs: StackPointerTag[] = [];
  const seenNameTarget = new Set<string>();
  let pIdx = 0;

  for (const p of pointers) {
    const key = `${p.name}::${p.target ?? 'null'}`;
    if (seenNameTarget.has(key)) continue;
    seenNameTarget.add(key);
    if (p.target && layout.nodePositions[p.target]) {
      const list = ptrsByTarget.get(p.target) ?? [];
      list.push(p);
      ptrsByTarget.set(p.target, list);
      const pos = layout.nodePositions[p.target];
      const isRewired = isAnimating && rewiredPtrNames.has(p.name);
      const color = isRewired ? 'var(--manim-gold)' : pickCursorColor(p.name, pIdx);
      const width = Math.max(46, measureTextWidth(p.name, 11) + 18);
      activePtrVisuals.push({
        id: `ptr_${p.scope}_${p.name}`,
        ptr: p,
        anchorX: pos.x,
        anchorY: pos.y - NODE_RADIUS - 6,
        width,
        color,
        isRewired,
        priority: p.is_active ? 0 : 1,
      });
      pIdx++;
    } else {
      nullPtrs.push(p);
    }
  }

  const placedPtrs = placeBadgesInLanes(
    activePtrVisuals.map((pv) => ({
      id: pv.id,
      anchorX: pv.anchorX,
      anchorY: pv.anchorY,
      width: pv.width,
      height: 21,
      priority: pv.priority,
    })),
    { direction: -1, baseOffsetY: 22, laneStepY: 26, gapX: 10, maxNudgeX: 20 }
  );
  const placedPtrMap = new Map(placedPtrs.map((p) => [p.id, p]));
  const highestPtrY =
    placedPtrs.length > 0 ? Math.min(...placedPtrs.map((p) => p.y - p.height / 2)) : layout.origin.y + 40;
  const listHeaderY = Math.min(layout.origin.y - 12, highestPtrY - 36);
  const listTitle = isDoubly ? 'DoublyList' : 'LinkedList';
  const listCount = `(${nodes.length} nodes)`;
  const listHeaderW = Math.max(176, 26 + measureTextWidth(listTitle, 12.5) + 10 + measureTextWidth(listCount, 10.5) + 14);

  return (
    <g>
      {/* Container Title Pill (automatically floats cleanly above highest pointer lane!) */}
      <g
        transform={`translate(${layout.origin.x}, ${listHeaderY})`}
        className="cursor-grab active:cursor-grabbing"
        onPointerDown={(e) => onStartContainerDrag(e, entity.id)}
        onMouseEnter={(e) =>
          onHover({
            screenX: e.clientX,
            screenY: e.clientY,
            title: `${entity.name} (${isDoubly ? '双向链表' : '单链表'})`,
            subtitle: `共 ${nodes.length} 个堆区节点`,
            cppType: entity.cpp_type,
            addr: entity.addr,
            entityId: entity.id,
            currentKind: layout.kind,
            switchableKinds: ['linked_list', 'doubly_linked_list', 'graph'],
            fields: [
              { label: '节点数', value: String(nodes.length), accent: true },
              { label: '边数', value: String(edges.length) },
            ],
          })
        }
        onMouseLeave={() => onHover(null)}
      >
        <rect
          x={0}
          y={0}
          width={listHeaderW}
          height={28}
          rx={14}
          fill="var(--bg-surface-solid)"
          stroke="var(--border-strong)"
          strokeWidth={1}
        />
        <circle cx={14} cy={14} r={4} fill="var(--manim-cyan)" />
        <text x={25} y={18} fill="var(--text-primary)" fontSize={12.5} fontWeight={700} className="font-mono-code">
          {listTitle}
        </text>
        <text x={25 + measureTextWidth(listTitle, 12.5) + 8} y={18} fill="var(--text-muted)" fontSize={10.5} className="font-mono-code">
          {listCount}
        </text>
      </g>

      {/* Dramatic Snapping & Dissolving Old Broken Pointer Arrows! */}
      {isAnimating &&
        myBrokenEdges.map((be, idx) => {
          const fp = layout.nodePositions[be.from];
          const tp = layout.nodePositions[be.to];
          if (!fp || !tp) return null;
          const isGoingLeft = tp.x < fp.x - 10;
          const pInfo = computeNodeEdgePath(fp, tp, NODE_RADIUS, NODE_RADIUS, isGoingLeft ? -36 : 0);
          return (
            <g key={`broken_${stepKey}_${be.from}_${be.to}_${idx}`} pointerEvents="none">
              <path
                d={pInfo.d}
                fill="none"
                stroke="var(--manim-rose)"
                strokeWidth={3}
                filter="url(#manim-glow)"
                className="animate-snap-break"
              />
              <g transform={`translate(${pInfo.mid.x}, ${pInfo.mid.y})`} opacity={Math.max(0, 1 - easedT * 1.15)}>
                <circle r={11} fill="var(--bg-surface-solid)" stroke="var(--manim-rose)" strokeWidth={1.8} />
                <text y={4} textAnchor="middle" fill="var(--manim-rose)" fontSize={11} fontWeight={800}>
                  ✕
                </text>
              </g>
            </g>
          );
        })}

      {/* Real-time Bezier Pointer Edges + Golden Spark Forging Animation */}
      {edges.map((edge, idx) => {
        const fromPos = layout.nodePositions[edge.from];
        const toPos = layout.nodePositions[edge.to];
        if (!fromPos || !toPos) return null;

        const isPrev = /^(prev|pre)$/i.test(edge.label);
        const hasReverse = edges.some((e) => e.from === edge.to && e.to === edge.from);
        const isGoingLeft = toPos.x < fromPos.x - 10;
        const curveOffset = hasReverse ? (isPrev ? 36 : -36) : isGoingLeft ? -48 : 0;

        const pathInfo = computeNodeEdgePath(fromPos, toPos, NODE_RADIUS, NODE_RADIUS, curveOffset);
        const isRewired = isAnimating && rewiredEdgeKeys.has(`${edge.from}:${edge.label}`);
        const strokeColor = isRewired
          ? 'var(--manim-gold)'
          : isPrev
            ? 'var(--manim-violet)'
            : 'var(--manim-blue)';

        const sparkPt = isRewired && easedT < 0.96 ? quadraticPointAt(pathInfo.start, pathInfo.ctrl, pathInfo.end, easedT) : null;

        return (
          <g key={`edge_${edge.from}_${edge.to}_${edge.label}_${idx}`}>
            <path
              key={isRewired ? `rewire_${stepKey}_${edge.from}_${edge.label}` : undefined}
              d={pathInfo.d}
              fill="none"
              stroke={strokeColor}
              strokeWidth={isRewired ? 3.4 : 2.1}
              markerEnd={
                isRewired ? 'url(#arrow-gold)' : isPrev ? 'url(#arrow-violet)' : 'url(#arrow-blue)'
              }
              filter={isRewired ? 'url(#manim-glow)' : undefined}
              className={isRewired ? 'animate-manim-draw' : ''}
            />
            {sparkPt && (
              <g transform={`translate(${sparkPt.x}, ${sparkPt.y})`} pointerEvents="none">
                <circle r={11} fill="var(--manim-gold)" opacity={0.35} filter="url(#manim-glow)" />
                <circle r={5.5} fill="#ffffff" stroke="var(--manim-gold)" strokeWidth={2} />
              </g>
            )}
            {(isDoubly || isRewired) && (
              <g transform={`translate(${pathInfo.mid.x}, ${pathInfo.mid.y - 10})`}>
                <rect x={-22} y={-9} width={44} height={18} rx={9} fill="var(--bg-surface-solid)" stroke={strokeColor} strokeWidth={isRewired ? 1.4 : 0.8} opacity={0.94} />
                <text
                  textAnchor="middle"
                  y={3.5}
                  fill={strokeColor}
                  fontSize={10}
                  fontWeight={700}
                  className="font-mono-code"
                >
                  {edge.label}
                </text>
              </g>
            )}
          </g>
        );
      })}

      {/* Null-pointer tail indicators */}
      {nodes.map((n) => {
        const pos = layout.nodePositions[n.id];
        if (!pos) return null;
        const nextPtr = n.pointers?.next;
        if (nextPtr !== null) return null;
        const isRewiredToNull = isAnimating && rewiredEdgeKeys.has(`${n.id}:next`);
        return (
          <g key={`null_${n.id}`} transform={`translate(${pos.x + NODE_RADIUS + 6}, ${pos.y})`}>
            <line
              x1={0}
              y1={0}
              x2={22}
              y2={0}
              stroke={isRewiredToNull ? 'var(--manim-gold)' : 'var(--text-muted)'}
              strokeWidth={isRewiredToNull ? 2.4 : 1.6}
              strokeDasharray="3 3"
            />
            <text
              x={28}
              y={4}
              fill={isRewiredToNull ? 'var(--manim-gold)' : 'var(--text-muted)'}
              fontSize={12.5}
              fontWeight={700}
              className="font-mono-code"
            >
              ∅
            </text>
          </g>
        );
      })}

      {/* Circular Draggable Heap Nodes */}
      {nodes.map((node) => {
        const pos = layout.nodePositions[node.id];
        if (!pos) return null;
        const dragId = `${entity.id}::${node.id}`;
        const isDragging = draggingKey === dragId;
        const isCreated = isAnimating && createdIds.has(node.id);
        const isUpdated = isAnimating && updatedIds.has(node.id);
        const isPointed = (ptrsByTarget.get(node.id)?.length ?? 0) > 0;

        const strokeColor = isCreated
          ? 'var(--manim-emerald)'
          : isUpdated
            ? 'var(--manim-gold)'
            : isPointed
              ? 'var(--manim-cyan)'
              : 'var(--node-stroke)';

        return (
          <g
            key={`lnode_${node.id}`}
            transform={`translate(${pos.x}, ${pos.y})`}
            className={`${isDragging ? 'svg-dragging' : 'svg-smooth-pos'} cursor-grab active:cursor-grabbing`}
            onPointerDown={(e) => onStartNodeDrag(e, entity.id, node.id)}
            onMouseEnter={(e) =>
              onHover({
                screenX: e.clientX,
                screenY: e.clientY,
                title: `${node.type} (${node.value})`,
                subtitle: '堆区链表节点（可自由拖拽）',
                cppType: node.type,
                addr: node.addr,
                fields: node.fields.map((f) => ({
                  label: `${f.name} (${f.type})`,
                  value: f.is_pointer ? (f.target_addr ?? 'nullptr') : String(f.value),
                  accent: f.is_pointer,
                })),
              })
            }
            onMouseLeave={() => onHover(null)}
          >
            {(isCreated || isUpdated) && (
              <>
                <circle
                  key={`npulse1_${stepKey}_${node.id}`}
                  r={NODE_RADIUS + 4}
                  fill="none"
                  stroke={strokeColor}
                  strokeWidth={3}
                  filter="url(#manim-glow)"
                  className="animate-pulse-ring"
                />
                <circle
                  key={`npulse2_${stepKey}_${node.id}`}
                  r={NODE_RADIUS + 4}
                  fill="none"
                  stroke={strokeColor}
                  strokeWidth={2}
                  className="animate-pulse-ring-delayed"
                />
              </>
            )}
            <g className={isCreated ? 'animate-manim-bloom' : ''}>
              <circle
                r={NODE_RADIUS}
                fill="var(--node-fill)"
                stroke={strokeColor}
                strokeWidth={isPointed || isCreated || isUpdated ? 2.8 : 2}
                filter={isPointed || isCreated || isUpdated ? 'url(#manim-glow)' : undefined}
              />
              <text
                y={5.5}
                textAnchor="middle"
                fill="var(--node-text)"
                fontSize={16}
                fontWeight={700}
                className="font-mono-code select-none"
              >
                {formatShortVal(node.value)}
              </text>
              <text
                y={NODE_RADIUS + 15}
                textAnchor="middle"
                fill="var(--text-muted)"
                fontSize={9.5}
                className="font-mono-code select-none"
              >
                {node.addr.slice(-5)}
              </text>
            </g>
          </g>
        );
      })}

      {/* Collision-Free Floating Stack Pointer Labels (head, prev, curr, nextNode) */}
      {activePtrVisuals.map((pv) => {
        const placed = placedPtrMap.get(pv.id);
        if (!placed) return null;
        const badgeBottomY = placed.y + placed.height / 2;
        const isOffset = placed.lane > 0 || Math.abs(placed.x - pv.anchorX) > 2;
        const midY = badgeBottomY + (pv.anchorY - badgeBottomY) * 0.52;
        const stemD = isOffset
          ? `M ${placed.x} ${badgeBottomY} L ${placed.x} ${midY} L ${pv.anchorX} ${pv.anchorY}`
          : `M ${placed.x} ${badgeBottomY} L ${pv.anchorX} ${pv.anchorY}`;

        const isSpotlit = highlightedVar === pv.ptr.name;
        return (
          <g key={pv.id} pointerEvents="none">
            <path
              d={stemD}
              fill="none"
              stroke={pv.color}
              strokeWidth={isSpotlit ? 2.4 : 1.7}
              strokeOpacity={isSpotlit ? 1 : isOffset ? 0.78 : 0.95}
              strokeDasharray={isOffset ? '3 2' : undefined}
              markerEnd="url(#arrow-gold)"
            />
            <g transform={`translate(${placed.x}, ${placed.y})`} className="svg-smooth-pos">
              <rect
                x={-placed.width / 2}
                y={-placed.height / 2}
                width={placed.width}
                height={placed.height}
                rx={10.5}
                fill="var(--bg-surface-solid)"
                stroke={pv.color}
                strokeWidth={pv.isRewired || isSpotlit ? 2.5 : 1.5}
                filter={pv.isRewired || isSpotlit ? 'url(#manim-glow)' : undefined}
              />
              <text
                y={3.6}
                textAnchor="middle"
                fill={pv.color}
                fontSize={11}
                fontWeight={700}
                className="font-mono-code"
              >
                {pv.ptr.name}
              </text>
            </g>
          </g>
        );
      })}

      {/* Null Stack Pointers Tray */}
      {nullPtrs.length > 0 && (
        <g transform={`translate(${layout.origin.x + listHeaderW + 10}, ${listHeaderY + 3})`}>
          {nullPtrs.map((ptr, i) => (
            <g key={`nullptr_${ptr.scope}_${ptr.name}`} transform={`translate(${i * 114}, 0)`}>
              <rect
                width={106}
                height={22}
                rx={11}
                fill="var(--bg-surface-solid)"
                stroke="var(--border-strong)"
                strokeDasharray="3 2"
              />
              <text x={53} y={14.5} textAnchor="middle" fill="var(--text-secondary)" fontSize={10.5} className="font-mono-code">
                {ptr.name} → ∅
              </text>
            </g>
          ))}
        </g>
      )}
    </g>
  );
};
