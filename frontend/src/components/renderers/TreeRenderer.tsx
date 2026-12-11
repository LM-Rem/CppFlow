import React from 'react';
import { NODE_RADIUS } from '../../engine/layoutEngine';
import { computeTreeBranchPath } from '../../engine/bezierMath';
import { measureTextWidth, placeBadgesInLanes } from '../../engine/labelPlacer';
import { formatShortVal, pickCursorColor, type RendererCommonProps } from './types';
import type { FieldValue } from '../../types/trace';

interface TreeNodeData {
  id: string;
  addr: string;
  type: string;
  value: string;
  fields: FieldValue[];
  pointers: Record<string, string | null>;
}

interface TreeEdgeData {
  from: string;
  to: string;
  label: string;
}

interface TreePointerTag {
  name: string;
  scope: string;
  target: string | null;
  is_active?: boolean;
}

function extractNodeSubBadge(fields: FieldValue[]): string | null {
  for (const f of fields) {
    if (f.is_pointer) continue;
    const low = f.name.toLowerCase();
    if (low === 'ch' || low === 'char' || low === 'symbol' || low === 'code' || low === 'color') {
      const raw = String(f.value ?? '').replace(/^'|'$/g, '').trim();
      if (raw && raw !== '#' && raw !== '0' && raw.length <= 4) {
        return raw;
      }
    }
  }
  return null;
}

export const TreeRenderer: React.FC<RendererCommonProps> = ({
  entity,
  layout,
  diffs,
  phase,
  stepKey,
  draggingKey,
  highlightedVar,
  onStartContainerDrag,
  onStartNodeDrag,
  onHover,
}) => {
  const nodes = (entity.data.nodes as TreeNodeData[]) || [];
  const edges = (entity.data.edges as TreeEdgeData[]) || [];
  const pointers = (entity.data.pointers as TreePointerTag[]) || [];
  const isAnimating = phase === 'canvas_animate';

  const entityDiffs = diffs.filter((d) => d.entity_id === entity.id);
  const createdIds = new Set(entityDiffs.filter((d) => d.kind === 'NODE_CREATE').map((d) => d.target_id));
  const updatedIds = new Set(entityDiffs.filter((d) => d.kind === 'NODE_UPDATE').map((d) => d.target_id));
  const rewiredEdges = new Set(
    entityDiffs
      .filter((d) => d.kind === 'POINTER_REWIRE' && d.from_ref && d.field)
      .map((d) => `${d.from_ref}:${d.field}`)
  );

  // Build parent map to highlight recursion ancestry path down to active node
  const parentOf = new Map<string, string>();
  for (const e of edges) {
    parentOf.set(e.to, e.from);
  }

  const activePtrTargets = new Set(pointers.filter((p) => p.is_active && p.target).map((p) => p.target as string));
  const ancestryEdges = new Set<string>();
  for (const target of activePtrTargets) {
    let cur = target;
    let guard = 0;
    while (parentOf.has(cur) && guard++ < 24) {
      const p = parentOf.get(cur)!;
      ancestryEdges.add(`${p}->${cur}`);
      cur = p;
    }
  }

  const treePtrVisuals: Array<{
    id: string;
    ptr: TreePointerTag;
    anchorX: number;
    anchorY: number;
    width: number;
    color: string;
    priority: number;
  }> = [];
  const seenTreePtr = new Set<string>();
  let tpIdx = 0;

  for (const p of pointers) {
    if (!p.target || !layout.nodePositions[p.target]) continue;
    const key = `${p.name}::${p.target}`;
    if (seenTreePtr.has(key)) continue;
    seenTreePtr.add(key);
    const pos = layout.nodePositions[p.target];
    const color = p.is_active ? 'var(--manim-gold)' : pickCursorColor(p.name, tpIdx);
    const width = Math.max(42, measureTextWidth(p.name, 10.5) + 16);
    treePtrVisuals.push({
      id: `tptr_${p.scope}_${p.name}_${p.target}`,
      ptr: p,
      anchorX: pos.x + NODE_RADIUS + 4,
      anchorY: pos.y - 10,
      width,
      color,
      priority: p.is_active ? 0 : 1,
    });
    tpIdx++;
  }

  const placedTreePtrs = placeBadgesInLanes(
    treePtrVisuals.map((v) => ({
      id: v.id,
      anchorX: v.anchorX + v.width / 2 + 8,
      anchorY: v.anchorY,
      width: v.width,
      height: 19,
      priority: v.priority,
    })),
    { direction: -1, baseOffsetY: 0, laneStepY: 22, gapX: 8, maxNudgeX: 14 }
  );
  const placedTreePtrMap = new Map(placedTreePtrs.map((p) => [p.id, p]));

  const titleLabel = 'BinaryTree';
  const countLabel = `(${nodes.length} nodes)`;
  const headerW = Math.max(168, 26 + measureTextWidth(titleLabel, 12.5) + 10 + measureTextWidth(countLabel, 10.5) + 14);

  return (
    <g>
      {/* Container Header */}
      <g
        transform={`translate(${layout.origin.x}, ${layout.origin.y})`}
        className="cursor-grab active:cursor-grabbing"
        onPointerDown={(e) => onStartContainerDrag(e, entity.id)}
        onMouseEnter={(e) =>
          onHover({
            screenX: e.clientX,
            screenY: e.clientY,
            title: `${entity.name} (二叉树)`,
            subtitle: `共 ${nodes.length} 个节点（支持单节点与整体拖拽）`,
            cppType: entity.cpp_type,
            addr: entity.addr,
            entityId: entity.id,
            currentKind: layout.kind,
            switchableKinds: ['binary_tree', 'graph'],
            fields: [
              { label: '节点数', value: String(nodes.length), accent: true },
              { label: '连接边数', value: String(edges.length) },
            ],
          })
        }
        onMouseLeave={() => onHover(null)}
      >
        <rect
          x={0}
          y={0}
          width={headerW}
          height={28}
          rx={14}
          fill="var(--bg-surface-solid)"
          stroke="var(--border-strong)"
          strokeWidth={1}
        />
        <circle cx={14} cy={14} r={4} fill="var(--manim-emerald)" />
        <text x={25} y={18} fill="var(--text-primary)" fontSize={12.5} fontWeight={700} className="font-mono-code">
          {titleLabel}
        </text>
        <text x={25 + measureTextWidth(titleLabel, 12.5) + 8} y={18} fill="var(--text-muted)" fontSize={10.5} className="font-mono-code">
          {countLabel}
        </text>
      </g>

      {/* Smooth Cubic Bezier Tree Branches */}
      {edges.map((edge, idx) => {
        const fromPos = layout.nodePositions[edge.from];
        const toPos = layout.nodePositions[edge.to];
        if (!fromPos || !toPos) return null;

        const pathInfo = computeTreeBranchPath(fromPos, toPos, NODE_RADIUS);
        const isRewired = isAnimating && rewiredEdges.has(`${edge.from}:${edge.label}`);
        const isNewlyConnected = isAnimating && (createdIds.has(edge.from) || createdIds.has(edge.to));
        const isActiveBranch = activePtrTargets.has(edge.to);
        const isAncestry = ancestryEdges.has(`${edge.from}->${edge.to}`);
        const isLeft = /^(left|lchild|l)$/i.test(edge.label);

        const strokeColor =
          isRewired || isNewlyConnected
            ? 'var(--manim-gold)'
            : isActiveBranch
              ? 'var(--manim-emerald)'
              : isAncestry
                ? 'var(--manim-cyan)'
                : 'var(--edge-stroke)';

        return (
          <g key={`tedge_${edge.from}_${edge.to}_${idx}`}>
            <path
              key={isRewired || isNewlyConnected ? `trewire_${stepKey}_${edge.from}_${edge.label}` : undefined}
              d={pathInfo.d}
              fill="none"
              stroke={strokeColor}
              strokeWidth={isRewired || isNewlyConnected || isActiveBranch ? 2.8 : isAncestry ? 2.2 : 1.8}
              markerEnd={
                isRewired || isNewlyConnected
                  ? 'url(#arrow-gold)'
                  : isActiveBranch
                    ? 'url(#arrow-emerald)'
                    : isAncestry
                      ? 'url(#arrow-cyan)'
                      : 'url(#arrow-muted)'
              }
              filter={isRewired || isNewlyConnected || isActiveBranch ? 'url(#manim-glow)' : undefined}
              className={isRewired || isNewlyConnected ? 'animate-manim-draw' : ''}
            />
            <text
              x={pathInfo.mid.x + (isLeft ? -11 : 11)}
              y={pathInfo.mid.y}
              textAnchor="middle"
              fill={isActiveBranch || isAncestry ? strokeColor : 'var(--text-muted)'}
              fontSize={9.5}
              fontWeight={600}
              className="font-mono-code select-none"
            >
              {isLeft ? 'L' : 'R'}
            </text>
          </g>
        );
      })}

      {/* Circular Tree Nodes + Optional Character/Meta Sub-Badge (e.g. Huffman leaves) */}
      {nodes.map((node) => {
        const pos = layout.nodePositions[node.id];
        if (!pos) return null;
        const dragId = `${entity.id}::${node.id}`;
        const isDragging = draggingKey === dragId;
        const isCreated = isAnimating && createdIds.has(node.id);
        const isUpdated = isAnimating && updatedIds.has(node.id);
        const isActive = activePtrTargets.has(node.id);
        const subBadge = extractNodeSubBadge(node.fields);

        const strokeColor = isCreated
          ? 'var(--manim-emerald)'
          : isActive
            ? 'var(--manim-gold)'
            : isUpdated
              ? 'var(--manim-cyan)'
              : subBadge
                ? 'var(--manim-violet)'
                : 'var(--node-stroke)';

        const fillColor = isActive ? 'var(--manim-gold-soft)' : 'var(--node-fill)';

        return (
          <g
            key={`tnode_${node.id}`}
            transform={`translate(${pos.x}, ${pos.y})`}
            className={`${isDragging ? 'svg-dragging' : 'svg-smooth-pos'} cursor-grab active:cursor-grabbing`}
            onPointerDown={(e) => onStartNodeDrag(e, entity.id, node.id)}
            onMouseEnter={(e) =>
              onHover({
                screenX: e.clientX,
                screenY: e.clientY,
                title: `${node.type} (${node.value}${subBadge ? ` · '${subBadge}'` : ''})`,
                subtitle: '二叉树节点（悬停预览完整结构）',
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
            {(isCreated || isActive) && (
              <>
                <circle
                  key={`tpulse1_${stepKey}_${node.id}`}
                  r={NODE_RADIUS + 5}
                  fill="none"
                  stroke={strokeColor}
                  strokeWidth={2.6}
                  className="animate-pulse-ring"
                />
                {isCreated && (
                  <circle
                    key={`tpulse2_${stepKey}_${node.id}`}
                    r={NODE_RADIUS + 5}
                    fill="none"
                    stroke={strokeColor}
                    strokeWidth={1.8}
                    className="animate-pulse-ring-delayed"
                  />
                )}
              </>
            )}
            <g className={isCreated ? 'animate-manim-bloom' : ''}>
              <circle
                r={NODE_RADIUS}
                fill={fillColor}
                stroke={strokeColor}
                strokeWidth={isActive || isCreated ? 2.8 : 2}
                filter={isActive || isCreated ? 'url(#manim-glow)' : undefined}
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

              {/* Character / Leaf Metadata Sub-Badge (e.g. Huffman 'A'..'E') */}
              {subBadge && (
                <g transform={`translate(0, ${NODE_RADIUS + 2})`} pointerEvents="none">
                  <rect
                    x={-14}
                    y={-8}
                    width={28}
                    height={16}
                    rx={8}
                    fill="var(--bg-surface-solid)"
                    stroke="var(--manim-violet)"
                    strokeWidth={1.3}
                  />
                  <rect x={-14} y={-8} width={28} height={16} rx={8} fill="var(--manim-violet-soft)" />
                  <text
                    y={3.2}
                    textAnchor="middle"
                    fill="var(--manim-violet)"
                    fontSize={9.5}
                    fontWeight={800}
                    className="font-mono-code"
                  >
                    {subBadge}
                  </text>
                </g>
              )}
            </g>
          </g>
        );
      })}

      {/* Collision-Free Active Recursion Pointer Badges */}
      {treePtrVisuals.map((v) => {
        const placed = placedTreePtrMap.get(v.id);
        if (!placed) return null;
        const isSpotlit = highlightedVar === v.ptr.name;
        return (
          <g key={v.id} pointerEvents="none">
            <line
              x1={placed.x - placed.width / 2}
              y1={placed.y}
              x2={v.anchorX}
              y2={v.anchorY}
              stroke={v.color}
              strokeWidth={isSpotlit ? 2.2 : 1.3}
              strokeOpacity={isSpotlit ? 1 : 0.78}
            />
            <g transform={`translate(${placed.x}, ${placed.y})`} className="svg-smooth-pos">
              <rect
                x={-placed.width / 2}
                y={-placed.height / 2}
                width={placed.width}
                height={placed.height}
                rx={9.5}
                fill="var(--bg-surface-solid)"
                stroke={v.color}
                strokeWidth={isSpotlit ? 2.4 : 1.5}
                filter={isSpotlit ? 'url(#manim-glow)' : undefined}
              />
              <text y={3.5} textAnchor="middle" fill={v.color} fontSize={10.5} fontWeight={700} className="font-mono-code">
                {v.ptr.name}
              </text>
            </g>
          </g>
        );
      })}
    </g>
  );
};
