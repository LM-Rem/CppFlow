import React from 'react';
import { getGraphEdgesFromEntity, getGraphNodesFromEntity, NODE_RADIUS } from '../../engine/layoutEngine';
import { computeNodeEdgePath, manimSmooth, quadraticPointAt } from '../../engine/bezierMath';
import { compactRoleLabel, findOpenSectorAngle, measureTextWidth } from '../../engine/labelPlacer';
import { flowColorVar, type Point } from '../../types/trace';
import { formatShortVal, pickCursorColor, type RendererCommonProps } from './types';

export const GraphRenderer: React.FC<RendererCommonProps> = ({
  entity,
  layout,
  cursors,
  phase,
  animProgress,
  stepKey,
  draggingKey,
  highlightedVar,
  onStartContainerDrag,
  onStartNodeDrag,
  onHover,
  onSwitchView,
}) => {
  const nodes = getGraphNodesFromEntity(entity);
  const rawEdges = getGraphEdgesFromEntity(entity);
  const myCursors = cursors.filter((c) => c.entity_id === entity.id && c.target_kind === 'graph');
  const isAnimating = phase === 'canvas_animate';
  const easedT = manimSmooth(animProgress);

  // Deduplicate symmetric undirected edges cleanly (checks weight == null so JSON null is treated as unweighted!)
  const edgeMap = new Map<string, unknown>();
  for (const e of rawEdges) {
    edgeMap.set(`${e.from}->${e.to}`, e.weight ?? null);
  }

  const seenUndirected = new Set<string>();
  const displayEdges: Array<{
    id: string;
    from: string;
    to: string;
    weight?: unknown;
    bidirectional: boolean;
  }> = [];

  for (const e of rawEdges) {
    const revKey = `${e.to}->${e.from}`;
    const hasRev = edgeMap.has(revKey);
    const sameWeight = hasRev && edgeMap.get(revKey) === (e.weight ?? null);
    const pairKey = e.from < e.to ? `${e.from}--${e.to}` : `${e.to}--${e.from}`;
    if (sameWeight) {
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
  const nameW = measureTextWidth(entity.name, 12.5);
  const metaText = `Graph (${nodes.length}V)`;
  const metaW = measureTextWidth(metaText, 10.5);
  const headerW = Math.max(138, 26 + nameW + 10 + metaW + 16);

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
          width={headerW}
          height={28}
          rx={14}
          fill="var(--bg-surface-solid)"
          stroke="var(--border-strong)"
          strokeWidth={1}
        />
        <circle cx={14} cy={14} r={4} fill="var(--manim-gold)" />
        <text x={25} y={18} fill="var(--text-primary)" fontSize={12.5} fontWeight={700} className="font-mono-code">
          {entity.name}
        </text>
        <text x={25 + nameW + 8} y={18} fill="var(--text-muted)" fontSize={10.5} className="font-mono-code">
          {metaText}
        </text>
      </g>

      {/* Quick Toggle Button: Back to Matrix View */}
      {canSwitchToMatrix && (
        <g
          transform={`translate(${layout.origin.x + headerW + 8}, ${layout.origin.y + 3})`}
          className="cursor-pointer"
          onClick={(e) => {
            e.stopPropagation();
            onSwitchView(entity.id, 'matrix');
          }}
        >
          <rect
            width={70}
            height={22}
            rx={11}
            fill="var(--manim-blue-soft)"
            stroke="var(--manim-blue)"
            strokeWidth={1}
          />
          <text x={35} y={14.5} textAnchor="middle" fill="var(--manim-blue)" fontSize={10} fontWeight={600}>
            矩阵视图
          </text>
        </g>
      )}

      {/* Real-time Graph Edges + Kinetic Probe Spark */}
      {displayEdges.map((edge) => {
        const pFrom = layout.nodePositions[edge.from];
        const pTo = layout.nodePositions[edge.to];
        if (!pFrom || !pTo) return null;

        const hasDistinctRev = !edge.bidirectional && edgeMap.has(`${edge.to}->${edge.from}`);
        const curve = hasDistinctRev ? 26 : 0;
        const pathInfo = computeNodeEdgePath(pFrom, pTo, NODE_RADIUS, NODE_RADIUS, curve);

        const isForwardActive = activeU === edge.from && activeV === edge.to;
        const isReverseActive = edge.bidirectional && activeU === edge.to && activeV === edge.from;
        const isActiveEdge = isForwardActive || isReverseActive;

        const fromVisited = nodes.find((n) => n.id === edge.from)?.visited;
        const toVisited = nodes.find((n) => n.id === edge.to)?.visited;
        const bothVisited = Boolean(fromVisited && toVisited);

        const strokeColor = isActiveEdge
          ? 'var(--manim-gold)'
          : bothVisited
            ? 'var(--manim-emerald)'
            : 'var(--edge-stroke)';

        const sparkT = isReverseActive ? 1 - easedT : easedT;
        const sparkPt =
          isActiveEdge && isAnimating && easedT < 0.96
            ? quadraticPointAt(pathInfo.start, pathInfo.ctrl, pathInfo.end, sparkT)
            : null;

        return (
          <g key={`gedge_${edge.id}`}>
            <path
              d={pathInfo.d}
              fill="none"
              stroke={strokeColor}
              strokeWidth={isActiveEdge ? 3.4 : bothVisited ? 2.3 : 1.75}
              opacity={isActiveEdge ? 1 : bothVisited ? 0.88 : 0.65}
              markerEnd={
                edge.bidirectional
                  ? undefined
                  : isActiveEdge
                    ? 'url(#arrow-gold)'
                    : bothVisited
                      ? 'url(#arrow-emerald)'
                      : 'url(#arrow-muted)'
              }
              filter={isActiveEdge ? 'url(#manim-glow)' : undefined}
            />

            {/* Traveling golden probe spark along active edge (u -> v) */}
            {sparkPt && (
              <g transform={`translate(${sparkPt.x}, ${sparkPt.y})`} pointerEvents="none">
                <circle r={11} fill="var(--manim-gold)" opacity={0.34} filter="url(#manim-glow)" />
                <circle r={5} fill="#ffffff" stroke="var(--manim-gold)" strokeWidth={2} />
              </g>
            )}

            {/* Edge weight pill for weighted graphs (e.g. Dijkstra) */}
            {edge.weight !== undefined && edge.weight !== null && (
              <g transform={`translate(${pathInfo.mid.x}, ${pathInfo.mid.y})`}>
                <rect
                  x={-13}
                  y={-10}
                  width={26}
                  height={20}
                  rx={10}
                  fill="var(--bg-surface-solid)"
                  stroke={isActiveEdge ? 'var(--manim-gold)' : strokeColor}
                  strokeWidth={isActiveEdge ? 1.8 : 1.2}
                  filter={isActiveEdge ? 'url(#manim-glow)' : undefined}
                />
                <text
                  y={3.5}
                  textAnchor="middle"
                  fill={isActiveEdge ? 'var(--manim-gold)' : 'var(--text-primary)'}
                  fontSize={10.5}
                  fontWeight={700}
                  className="font-mono-code"
                >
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
            ? 'var(--manim-cyan-soft)'
            : isVisited
              ? 'var(--manim-emerald-soft)'
              : 'var(--node-fill)';

        const nodeCursors = cursorByNode.get(node.id) ?? [];

        // Find the widest empty angular sector around this vertex so d=N and u/v badges avoid edges!
        const neighborPts: Point[] = [];
        for (const e of displayEdges) {
          if (e.from === node.id && layout.nodePositions[e.to]) neighborPts.push(layout.nodePositions[e.to]);
          else if (e.to === node.id && layout.nodePositions[e.from]) neighborPts.push(layout.nodePositions[e.from]);
        }
        const openAngle = findOpenSectorAngle(pos, neighborPts, -Math.PI / 4);
        const hasFiniteDist =
          node.dist !== undefined && node.dist !== null && node.dist !== -1 && Number(node.dist) < 999999;
        const isInfDist = typeof node.dist === 'number' && node.dist >= 999999;
        const distStr = hasFiniteDist ? `d=${String(node.dist)}` : isInfDist ? 'd=∞' : '';
        const distW = Math.max(34, measureTextWidth(distStr, 9.5) + 12);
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
                subtitle: isVisited ? '已访问 / 已锁定 (visited = 1)' : '未访问顶点',
                cppType: 'Graph Vertex',
                addr: node.addr,
                fields: [
                  { label: '编号 ID', value: node.label, accent: true },
                  { label: '访问状态', value: isVisited ? '已访问 ✓' : '未访问' },
                  ...(node.dist !== undefined
                    ? [{ label: '最短距离 dist', value: formatShortVal(node.dist), accent: true }]
                    : []),
                ],
              })
            }
            onMouseLeave={() => onHover(null)}
          >
            {(isCurrentU || isCurrentV) && isAnimating && (
              <>
                <circle
                  key={`gpulse1_${stepKey}_${node.id}`}
                  r={NODE_RADIUS + 5}
                  fill="none"
                  stroke={strokeColor}
                  strokeWidth={2.8}
                  className="animate-pulse-ring"
                />
                <circle
                  key={`gpulse2_${stepKey}_${node.id}`}
                  r={NODE_RADIUS + 5}
                  fill="none"
                  stroke={strokeColor}
                  strokeWidth={1.8}
                  className="animate-pulse-ring-delayed"
                />
              </>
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

            {/* Open-Sector Shortest Distance Badge */}
            {distStr && (
              <g transform={`translate(${distX}, ${distY})`} pointerEvents="none">
                <rect
                  x={-distW / 2}
                  y={-9}
                  width={distW}
                  height={18}
                  rx={9}
                  fill="var(--bg-surface-solid)"
                  stroke={hasFiniteDist ? 'var(--manim-emerald)' : 'var(--border-strong)'}
                  strokeWidth={1.3}
                />
                <text
                  y={3.5}
                  textAnchor="middle"
                  fill={hasFiniteDist ? 'var(--manim-emerald)' : 'var(--text-muted)'}
                  fontSize={9.5}
                  fontWeight={700}
                  className="font-mono-code"
                >
                  {distStr}
                </text>
              </g>
            )}

            {/* Open-Sector Attached Cursor Badges (u, v) fanned cleanly away from d=N & edges */}
            {nodeCursors.map((cur, idx) => {
              const color = cur.color ? flowColorVar(cur.color).solid : pickCursorColor(cur.name, idx);
              const shortRole = compactRoleLabel(cur.role_label, 2);
              const text = shortRole ? `${cur.name}·${shortRole}` : cur.name;
              const bw = Math.max(36, measureTextWidth(text, 10) + 14);
              const curAngle = openAngle + (idx + 1) * 0.92 * (idx % 2 === 0 ? -1 : 1);
              const radial = NODE_RADIUS + 26 + bw * 0.28;
              const cx = Math.cos(curAngle) * radial;
              const cy = Math.sin(curAngle) * radial;
              const isSpotlit = highlightedVar === cur.name;
              return (
                <g key={`gcur_${cur.name}`} transform={`translate(${cx}, ${cy})`} pointerEvents="none">
                  <rect
                    x={-bw / 2}
                    y={-10}
                    width={bw}
                    height={20}
                    rx={10}
                    fill="var(--bg-surface-solid)"
                    stroke={color}
                    strokeWidth={isSpotlit ? 2.4 : 1.5}
                    filter={isSpotlit ? 'url(#manim-glow)' : undefined}
                  />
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
