import React from 'react';
import { getGraphEdgesFromEntity, getGraphNodesFromEntity, NODE_RADIUS } from '../../engine/layoutEngine';
import { computeNodeEdgePath } from '../../engine/bezierMath';
import { compactRoleLabel, findOpenSectorAngle, measureTextWidth } from '../../engine/labelPlacer';
import { flowColorVar, type Point } from '../../types/trace';
import { formatShortVal, pickCursorColor, type RendererCommonProps } from './types';

export const GraphRenderer: React.FC<RendererCommonProps> = ({
  entity,
  layout,
  cursors,
  phase,
  stepKey,
  draggingKey,
  onStartContainerDrag,
  onStartNodeDrag,
  onHover,
  onSwitchView,
}) => {
  const nodes = getGraphNodesFromEntity(entity);
  const rawEdges = getGraphEdgesFromEntity(entity);
  const myCursors = cursors.filter((c) => c.entity_id === entity.id && c.target_kind === 'graph');
  const isAnimating = phase === 'canvas_animate';

  // Deduplicate symmetric undirected edges so clean graphs don't double-draw identical lines
  const directedSet = new Set(rawEdges.map((e) => `${e.from}->${e.to}`));
  const seenUndirected = new Set<string>();
  const displayEdges: Array<{
    id: string;
    from: string;
    to: string;
    weight?: unknown;
    bidirectional: boolean;
  }> = [];

  for (const e of rawEdges) {
    const revExists = directedSet.has(`${e.to}->${e.from}`);
    const pairKey = e.from < e.to ? `${e.from}--${e.to}` : `${e.to}--${e.from}`;
    if (revExists && e.weight === undefined) {
      if (seenUndirected.has(pairKey)) continue;
      seenUndirected.add(pairKey);
      displayEdges.push({ ...e, bidirectional: true });
    } else {
      displayEdges.push({ ...e, bidirectional: false });
    }
  }

  const cursorByNode = new Map<string, typeof myCursors>();
  for (const c of myCursors) {
    const key = String(c.value);
    const list = cursorByNode.get(key) ?? [];
    list.push(c);
    cursorByNode.set(key, list);
  }

  const uCursor = myCursors.find((c) => c.name === 'u' || c.name === 'cur' || c.name === 'curr');
  const vCursor = myCursors.find((c) => c.name === 'v' || c.name === 'nbr' || c.name === 'next');
  const activeU = uCursor ? String(uCursor.value) : null;
  const activeV = vCursor ? String(vCursor.value) : null;

  const canSwitchToMatrix = Array.isArray(entity.data.rows) || Array.isArray(entity.data.raw_rows);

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
            title: `${entity.name} (图结构)`,
            subtitle: `${nodes.length} 个顶点 · ${displayEdges.length} 条边（顶点均可自由拖拽）`,
            cppType: entity.cpp_type,
            addr: entity.addr,
            entityId: entity.id,
            currentKind: layout.kind,
            switchableKinds: canSwitchToMatrix ? ['graph', 'matrix'] : ['graph'],
            fields: [
              { label: '顶点数 |V|', value: String(nodes.length), accent: true },
              { label: '边数 |E|', value: String(displayEdges.length) },
            ],
          })
        }
        onMouseLeave={() => onHover(null)}
      >
        <rect
          x={0}
          y={0}
          width={176}
          height={28}
          rx={14}
          fill="var(--bg-surface-solid)"
          stroke="var(--border-strong)"
          strokeWidth={1}
        />
        <circle cx={14} cy={14} r={4} fill="var(--manim-gold)" />
        <text x={26} y={18} fill="var(--text-primary)" fontSize={12.5} fontWeight={700} className="font-mono-code">
          {entity.name}
        </text>
        <text x={26 + entity.name.length * 8 + 10} y={18} fill="var(--text-muted)" fontSize={10.5} className="font-mono-code">
          Graph ({nodes.length}V)
        </text>
      </g>

      {/* Quick Toggle Button: Back to Matrix View */}
      {canSwitchToMatrix && (
        <g
          transform={`translate(${layout.origin.x + 184}, ${layout.origin.y + 3})`}
          className="cursor-pointer"
          onClick={(e) => {
            e.stopPropagation();
            onSwitchView(entity.id, 'matrix');
          }}
        >
          <rect
            width={72}
            height={22}
            rx={11}
            fill="var(--manim-blue-soft)"
            stroke="var(--manim-blue)"
            strokeWidth={1}
          />
          <text x={36} y={14.5} textAnchor="middle" fill="var(--manim-blue)" fontSize={10} fontWeight={600}>
            矩阵视图
          </text>
        </g>
      )}

      {/* Real-time Graph Edges */}
      {displayEdges.map((edge) => {
        const pFrom = layout.nodePositions[edge.from];
        const pTo = layout.nodePositions[edge.to];
        if (!pFrom || !pTo) return null;

        const curve = edge.bidirectional ? 0 : directedSet.has(`${edge.to}->${edge.from}`) ? 24 : 0;
        const pathInfo = computeNodeEdgePath(pFrom, pTo, NODE_RADIUS, NODE_RADIUS, curve);

        const isActiveEdge =
          (activeU === edge.from && activeV === edge.to) ||
          (edge.bidirectional && activeU === edge.to && activeV === edge.from);

        const fromVisited = nodes.find((n) => n.id === edge.from)?.visited;
        const toVisited = nodes.find((n) => n.id === edge.to)?.visited;
        const bothVisited = Boolean(fromVisited && toVisited);

        const strokeColor = isActiveEdge
          ? 'var(--manim-gold)'
          : bothVisited
            ? 'var(--manim-emerald)'
            : 'var(--edge-stroke)';

        return (
          <g key={`gedge_${edge.id}`}>
            <path
              d={pathInfo.d}
              fill="none"
              stroke={strokeColor}
              strokeWidth={isActiveEdge ? 3.2 : bothVisited ? 2.2 : 1.7}
              opacity={isActiveEdge ? 1 : bothVisited ? 0.85 : 0.65}
              markerEnd={
                edge.bidirectional
                  ? undefined
                  : isActiveEdge
                    ? 'url(#arrow-gold)'
                    : 'url(#arrow-muted)'
              }
              filter={isActiveEdge ? 'url(#manim-glow)' : undefined}
            />
            {edge.weight !== undefined && edge.weight !== null && (
              <g transform={`translate(${pathInfo.mid.x}, ${pathInfo.mid.y})`}>
                <circle r={11} fill="var(--bg-surface-solid)" stroke={strokeColor} strokeWidth={1.2} />
                <text y={3.5} textAnchor="middle" fill="var(--text-primary)" fontSize={10} fontWeight={700} className="font-mono-code">
                  {String(edge.weight)}
                </text>
              </g>
            )}
          </g>
        );
      })}

      {/* Draggable Circular Graph Vertices */}
      {nodes.map((node) => {
        const pos = layout.nodePositions[node.id];
        if (!pos) return null;
        const dragId = `${entity.id}::${node.id}`;
        const isDragging = draggingKey === dragId;
        const isCurrentU = activeU === node.id;
        const isCurrentV = activeV === node.id;
        const isVisited = Boolean(node.visited);

        const strokeColor = isCurrentU
          ? 'var(--manim-gold)'
          : isCurrentV
            ? 'var(--manim-cyan)'
            : isVisited
              ? 'var(--manim-emerald)'
              : 'var(--node-stroke)';

        const fillColor = isCurrentU
          ? 'var(--manim-gold-soft)'
          : isCurrentV
            ? 'var(--manim-blue-soft)'
            : isVisited
              ? 'var(--manim-emerald-soft)'
              : 'var(--node-fill)';

        const nodeCursors = cursorByNode.get(node.id) ?? [];

        // Find the widest empty angular sector around this vertex so d=N and u/v badges NEVER overlap edges!
        const neighborPts: Point[] = [];
        for (const e of displayEdges) {
          if (e.from === node.id && layout.nodePositions[e.to]) neighborPts.push(layout.nodePositions[e.to]);
          else if (e.to === node.id && layout.nodePositions[e.from]) neighborPts.push(layout.nodePositions[e.from]);
        }
        const openAngle = findOpenSectorAngle(pos, neighborPts, -Math.PI / 4);
        const distDist = NODE_RADIUS + 20;
        const distX = Math.cos(openAngle) * distDist;
        const distY = Math.sin(openAngle) * distDist;

        return (
          <g
            key={`gnode_${node.id}`}
            transform={`translate(${pos.x}, ${pos.y})`}
            className={`${isDragging ? 'svg-dragging' : 'svg-smooth-pos'} cursor-grab active:cursor-grabbing`}
            onPointerDown={(e) => onStartNodeDrag(e, entity.id, node.id)}
            onMouseEnter={(e) =>
              onHover({
                screenX: e.clientX,
                screenY: e.clientY,
                title: `顶点 ${node.label}`,
                subtitle: isVisited ? '已访问 (visited = 1)' : '未访问顶点',
                cppType: 'Graph Vertex',
                addr: node.addr,
                fields: [
                  { label: '编号 ID', value: node.label, accent: true },
                  { label: '访问状态', value: isVisited ? '已访问 ✓' : '未访问' },
                  ...(node.dist !== undefined ? [{ label: '最短距离 dist', value: String(node.dist), accent: true }] : []),
                ],
              })
            }
            onMouseLeave={() => onHover(null)}
          >
            {(isCurrentU || isCurrentV) && isAnimating && (
              <circle
                key={`gpulse_${stepKey}_${node.id}`}
                r={NODE_RADIUS + 5}
                fill="none"
                stroke={strokeColor}
                strokeWidth={2.6}
                className="animate-pulse-ring"
              />
            )}

            <circle
              r={NODE_RADIUS}
              fill={fillColor}
              stroke={strokeColor}
              strokeWidth={isCurrentU || isCurrentV ? 3 : isVisited ? 2.4 : 1.9}
              filter={isCurrentU || isCurrentV || isVisited ? 'url(#manim-glow)' : undefined}
            />
            <text
              y={5.5}
              textAnchor="middle"
              fill="var(--node-text)"
              fontSize={16}
              fontWeight={700}
              className="font-mono-code select-none"
            >
              {formatShortVal(node.label)}
            </text>

            {/* Open-Sector Shortest Distance Badge (avoids incident edges automatically!) */}
            {node.dist !== undefined && node.dist !== -1 && (
              <g transform={`translate(${distX}, ${distY})`} pointerEvents="none">
                <rect x={-16} y={-9} width={32} height={18} rx={9} fill="var(--bg-surface-solid)" stroke="var(--manim-emerald)" strokeWidth={1.3} />
                <text y={3.5} textAnchor="middle" fill="var(--manim-emerald)" fontSize={9.5} fontWeight={700} className="font-mono-code">
                  d={String(node.dist)}
                </text>
              </g>
            )}

            {/* Open-Sector Attached Cursor Badges (u, v) fanned cleanly away from d=N & edges */}
            {nodeCursors.map((cur, idx) => {
              const color = cur.color ? flowColorVar(cur.color).solid : pickCursorColor(cur.name, idx);
              const shortRole = compactRoleLabel(cur.role_label, 2);
              const text = shortRole ? `${cur.name}·${shortRole}` : cur.name;
              const bw = Math.max(34, measureTextWidth(text, 10) + 14);
              const curAngle = openAngle + (idx + 1) * 0.72 * (idx % 2 === 0 ? -1 : 1);
              const radial = NODE_RADIUS + 24 + bw * 0.28;
              const cx = Math.cos(curAngle) * radial;
              const cy = Math.sin(curAngle) * radial;
              return (
                <g key={`gcur_${cur.name}`} transform={`translate(${cx}, ${cy})`} pointerEvents="none">
                  <rect x={-bw / 2} y={-9.5} width={bw} height={19} rx={9.5} fill="var(--bg-surface-solid)" stroke={color} strokeWidth={1.5} />
                  <text y={3.5} textAnchor="middle" fill={color} fontSize={10} fontWeight={700} className="font-mono-code">
                    {text}
                  </text>
                </g>
              );
            })}
          </g>
        );
      })}
    </g>
  );
};
