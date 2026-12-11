import type { DataStructureKind, Point, VisualEntity } from '../types/trace';

export interface EntityLayout {
  entityId: string;
  kind: DataStructureKind;
  origin: Point; // Base anchor of this entity container (including user container drag offset)
  width: number;
  height: number;
  nodePositions: Record<string, Point>; // Absolute canvas coordinates for each node / cell
}

export interface LayoutOverrides {
  /** Whole-entity drag delta: entityId -> {x, y} */
  containerOffsets: Record<string, Point>;
  /** Individual node absolute or relative override: `${entityId}::${nodeId}` -> {x, y} delta from auto position */
  nodeOffsets: Record<string, Point>;
  /** Sticky auto-positions across steps so nodes (e.g. linked list during reversal) never jump unexpectedly */
  stickyNodes: Record<string, Point>;
}

export const CELL_W = 64;
export const CELL_H = 54;
export const MATRIX_CELL_W = 54;
export const MATRIX_CELL_H = 44;
export const NODE_RADIUS = 26;

/**
 * Computes clean, non-overlapping default stage positions for all entities in the current step,
 * seamlessly incorporating user drag offsets and sticky node positions.
 */
export function computeStageLayout(
  entities: VisualEntity[],
  viewOverrides: Record<string, DataStructureKind>,
  overrides: LayoutOverrides
): Record<string, EntityLayout> {
  const layouts: Record<string, EntityLayout> = {};
  if (!entities.length) return layouts;

  // Separate primary spatial structures (trees, graphs, lists, matrices) from auxiliary linear structures
  const primary: VisualEntity[] = [];
  const auxiliary: VisualEntity[] = [];

  for (const ent of entities) {
    const kind = viewOverrides[ent.id] ?? ent.kind;
    if (
      kind === 'binary_tree' ||
      kind === 'graph' ||
      kind === 'linked_list' ||
      kind === 'doubly_linked_list' ||
      kind === 'matrix'
    ) {
      primary.push(ent);
    } else {
      auxiliary.push(ent);
    }
  }

  // Layout flow cursor: side-by-side 16:9 studio composition when primary + auxiliary coexist!
  let curY = 104;
  const startX = 100;
  let primaryRightEdge = startX;
  let primaryTopY = curY;

  // 1. Place primary structures prominently on the main stage
  for (const ent of primary) {
    const kind = viewOverrides[ent.id] ?? ent.kind;
    const containerDelta = overrides.containerOffsets[ent.id] ?? { x: 0, y: 0 };
    const measured = measureAndLayoutEntity(ent, kind, startX, curY, overrides, containerDelta);
    layouts[ent.id] = measured;
    primaryRightEdge = Math.max(primaryRightEdge, startX + measured.width);
    curY += measured.height + 72;
  }

  // 2. Place auxiliary structures cleanly to the right of a tall primary (e.g. Graph + Queue/Visited/Dist)
  // or neatly below when no primary exists
  const placeToRight = primary.length === 1 && auxiliary.length >= 2 && curY - primaryTopY > 280;
  let auxX = placeToRight ? primaryRightEdge + 64 : startX;
  let auxY = placeToRight ? primaryTopY : curY;
  let auxRowMaxH = 0;
  const maxRowWidth = placeToRight ? 480 : 860;

  for (const ent of auxiliary) {
    const kind = viewOverrides[ent.id] ?? ent.kind;
    const est = estimateEntityBox(ent, kind);
    if (!placeToRight && auxX > startX && auxX + est.width > startX + maxRowWidth) {
      auxX = startX;
      auxY += auxRowMaxH + 64;
      auxRowMaxH = 0;
    }
    const containerDelta = overrides.containerOffsets[ent.id] ?? { x: 0, y: 0 };
    const measured = measureAndLayoutEntity(ent, kind, auxX, auxY, overrides, containerDelta);
    layouts[ent.id] = measured;
    if (placeToRight) {
      auxY += measured.height + 64;
    } else {
      auxX += measured.width + 64;
      auxRowMaxH = Math.max(auxRowMaxH, measured.height);
    }
  }

  return layouts;
}

function estimateEntityBox(ent: VisualEntity, kind: DataStructureKind): { width: number; height: number } {
  if (kind === 'array' || kind === 'set') {
    const elems = (ent.data.elements as unknown[]) || [];
    return { width: Math.max(220, elems.length * CELL_W + 40), height: 138 };
  }
  if (kind === 'stack') {
    const elems = (ent.data.elements as unknown[]) || [];
    return { width: 170, height: Math.max(210, elems.length * 46 + 90) };
  }
  if (kind === 'queue') {
    const elems = (ent.data.elements as unknown[]) || [];
    return { width: Math.max(280, elems.length * 66 + 90), height: 120 };
  }
  if (kind === 'hash_map') {
    const entries = (ent.data.entries as unknown[]) || [];
    return { width: 290, height: Math.max(150, entries.length * 44 + 78) };
  }
  if (kind === 'matrix') {
    const rows = ((ent.data.rows ?? ent.data.raw_rows) as unknown[][]) || [];
    const cols = Math.max(1, ...rows.map((r) => (Array.isArray(r) ? r.length : 0)));
    return { width: Math.max(240, cols * MATRIX_CELL_W + 70), height: Math.max(160, rows.length * MATRIX_CELL_H + 74) };
  }
  return { width: 320, height: 180 };
}

function measureAndLayoutEntity(
  ent: VisualEntity,
  kind: DataStructureKind,
  baseX: number,
  baseY: number,
  overrides: LayoutOverrides,
  containerDelta: Point
): EntityLayout {
  const origin: Point = { x: baseX + containerDelta.x, y: baseY + containerDelta.y };
  const nodePositions: Record<string, Point> = {};

  if (kind === 'array' || kind === 'set') {
    const elems = (ent.data.elements as unknown[]) || [];
    const width = Math.max(220, elems.length * CELL_W + 32);
    const height = 140;
    elems.forEach((_, i) => {
      const key = `${ent.id}::${i}`;
      const nd = overrides.nodeOffsets[key] ?? { x: 0, y: 0 };
      nodePositions[String(i)] = {
        x: origin.x + 16 + i * CELL_W + CELL_W / 2 + nd.x,
        y: origin.y + 52 + CELL_H / 2 + nd.y,
      };
    });
    return { entityId: ent.id, kind, origin, width, height, nodePositions };
  }

  if (kind === 'matrix') {
    const rows = ((ent.data.rows ?? ent.data.raw_rows) as unknown[][]) || [];
    const cols = Math.max(1, ...rows.map((r) => (Array.isArray(r) ? r.length : 0)));
    const width = Math.max(256, cols * MATRIX_CELL_W + 76);
    const height = Math.max(166, rows.length * MATRIX_CELL_H + 88);
    rows.forEach((row, r) => {
      if (!Array.isArray(row)) return;
      row.forEach((_, c) => {
        const key = `${ent.id}::${r}_${c}`;
        const nd = overrides.nodeOffsets[key] ?? { x: 0, y: 0 };
        nodePositions[`${r}_${c}`] = {
          x: origin.x + 52 + c * MATRIX_CELL_W + MATRIX_CELL_W / 2 + nd.x,
          y: origin.y + 56 + r * MATRIX_CELL_H + MATRIX_CELL_H / 2 + nd.y,
        };
      });
    });
    return { entityId: ent.id, kind, origin, width, height, nodePositions };
  }

  if (kind === 'stack') {
    const elems = (ent.data.elements as unknown[]) || [];
    const slotH = 44;
    const minSlots = Math.max(4, elems.length);
    const width = 168;
    const height = minSlots * slotH + 78;
    const baseBottomY = origin.y + height - 18;
    elems.forEach((_, i) => {
      const key = `${ent.id}::${i}`;
      const nd = overrides.nodeOffsets[key] ?? { x: 0, y: 0 };
      nodePositions[String(i)] = {
        x: origin.x + width / 2 + nd.x,
        y: baseBottomY - i * slotH - slotH / 2 + nd.y,
      };
    });
    return { entityId: ent.id, kind, origin, width, height, nodePositions };
  }

  if (kind === 'queue') {
    const elems = (ent.data.elements as unknown[]) || [];
    const slotW = 64;
    const width = Math.max(280, Math.max(4, elems.length) * slotW + 76);
    const height = 114;
    elems.forEach((_, i) => {
      const key = `${ent.id}::${i}`;
      const nd = overrides.nodeOffsets[key] ?? { x: 0, y: 0 };
      nodePositions[String(i)] = {
        x: origin.x + 44 + i * slotW + slotW / 2 + nd.x,
        y: origin.y + 62 + nd.y,
      };
    });
    return { entityId: ent.id, kind, origin, width, height, nodePositions };
  }

  if (kind === 'hash_map') {
    const entries = (ent.data.entries as Array<{ key: unknown }>) || [];
    const rowH = 42;
    const width = 286;
    const height = Math.max(130, entries.length * rowH + 68);
    entries.forEach((entry, i) => {
      const k = String(entry.key);
      const key = `${ent.id}::${k}`;
      const nd = overrides.nodeOffsets[key] ?? { x: 0, y: 0 };
      nodePositions[k] = {
        x: origin.x + width / 2 + nd.x,
        y: origin.y + 58 + i * rowH + nd.y,
      };
    });
    return { entityId: ent.id, kind, origin, width, height, nodePositions };
  }

  if (kind === 'linked_list' || kind === 'doubly_linked_list') {
    const nodes = (ent.data.nodes as Array<{ id: string }>) || [];
    const spacingX = 128;
    const width = Math.max(280, nodes.length * spacingX + 60);
    const height = 200;

    nodes.forEach((n, i) => {
      const stickyKey = `${ent.id}::${n.id}`;
      // Use sticky auto-position so nodes stay calmly in place during pointer reversal!
      let autoPos = overrides.stickyNodes[stickyKey];
      if (!autoPos) {
        // Pick an unoccupied horizontal slot
        let slotIdx = i;
        const usedX = new Set(
          Object.entries(overrides.stickyNodes)
            .filter(([k]) => k.startsWith(`${ent.id}::`))
            .map(([, p]) => Math.round(p.x))
        );
        while (usedX.has(Math.round(baseX + 70 + slotIdx * spacingX))) {
          slotIdx++;
        }
        autoPos = { x: baseX + 70 + slotIdx * spacingX, y: baseY + 115 };
        overrides.stickyNodes[stickyKey] = autoPos;
      }
      const nd = overrides.nodeOffsets[stickyKey] ?? { x: 0, y: 0 };
      nodePositions[n.id] = {
        x: autoPos.x + containerDelta.x + nd.x,
        y: autoPos.y + containerDelta.y + nd.y,
      };
    });
    return { entityId: ent.id, kind, origin, width, height, nodePositions };
  }

  if (kind === 'binary_tree') {
    const nodes = (ent.data.nodes as Array<{ id: string; pointers?: Record<string, string | null> }>) || [];
    const rootId = (ent.data.root as string) || nodes[0]?.id;
    const nodeMap = new Map(nodes.map((n) => [n.id, n]));

    // Build clean binary tree coordinates via inorder x-rank & BFS depth
    const depthMap = new Map<string, number>();
    const inorderIdx = new Map<string, number>();
    let rankCounter = 0;
    const visited = new Set<string>();

    const getChild = (node: { pointers?: Record<string, string | null> } | undefined, side: 'left' | 'right') => {
      if (!node?.pointers) return null;
      const keys = Object.keys(node.pointers);
      if (side === 'left') {
        const k = keys.find((x) => /^(left|lchild|l)$/i.test(x)) ?? keys[0];
        return k ? node.pointers[k] : null;
      }
      const k = keys.find((x) => /^(right|rchild|r)$/i.test(x)) ?? keys[1];
      return k ? node.pointers[k] : null;
    };

    const dfs = (id: string | null | undefined, depth: number) => {
      if (!id || visited.has(id) || !nodeMap.has(id)) return;
      visited.add(id);
      depthMap.set(id, depth);
      const n = nodeMap.get(id);
      const left = getChild(n, 'left');
      const right = getChild(n, 'right');
      dfs(left, depth + 1);
      inorderIdx.set(id, rankCounter++);
      dfs(right, depth + 1);
    };

    if (rootId) dfs(rootId, 0);
    // Support forest of multiple subtrees (e.g. Huffman Tree mid-construction!)
    // Find all remaining nodes with in-degree 0 (roots of other subtrees) and lay out each subtree cleanly
    const childIds = new Set<string>();
    for (const n of nodes) {
      const l = getChild(n, 'left');
      const r = getChild(n, 'right');
      if (l) childIds.add(l);
      if (r) childIds.add(r);
    }
    for (const n of nodes) {
      if (!visited.has(n.id) && !childIds.has(n.id)) {
        if (rankCounter > 0) rankCounter += 0.45; // slight breathing gap between separate subtrees
        dfs(n.id, 0);
      }
    }
    // Any remaining cyclic/orphan node
    for (const n of nodes) {
      if (!visited.has(n.id)) {
        depthMap.set(n.id, 0);
        inorderIdx.set(n.id, rankCounter++);
      }
    }

    const spacingX = 82;
    const spacingY = 104;
    const maxDepth = Math.max(0, ...Array.from(depthMap.values()));
    const totalW = Math.max(380, Math.max(1, rankCounter) * spacingX + 120);
    const totalH = Math.max(220, (maxDepth + 1) * spacingY + 110);
    const centerOffsetX = baseX + Math.max(70, (totalW - rankCounter * spacingX) / 2);

    for (const n of nodes) {
      const rx = inorderIdx.get(n.id) ?? 0;
      const ry = depthMap.get(n.id) ?? 0;
      const key = `${ent.id}::${n.id}`;
      const nd = overrides.nodeOffsets[key] ?? { x: 0, y: 0 };
      nodePositions[n.id] = {
        x: centerOffsetX + rx * spacingX + containerDelta.x + nd.x,
        y: baseY + 76 + ry * spacingY + containerDelta.y + nd.y,
      };
    }

    return { entityId: ent.id, kind, origin, width: totalW, height: totalH, nodePositions };
  }

  if (kind === 'graph') {
    const graphNodes = getGraphNodesFromEntity(ent);
    const graphEdges = getGraphEdgesFromEntity(ent);
    const n = graphNodes.length;
    const radius = Math.max(138, Math.min(205, n * 29));
    const width = radius * 2 + 168;
    const height = radius * 2 + 136;
    const cx = baseX + width / 2;
    const cy = baseY + height / 2 + 14;

    // Deterministic circular + light spring refinement for crisp readable graph layout
    const pos: Record<string, Point> = {};
    graphNodes.forEach((gn, idx) => {
      const angle = -Math.PI / 2 + (2 * Math.PI * idx) / Math.max(1, n);
      pos[gn.id] = {
        x: cx + Math.cos(angle) * radius,
        y: cy + Math.sin(angle) * radius,
      };
    });

    // Subtle force balance if > 4 nodes so connected vertices stay closer without collapsing
    if (n >= 5 && n <= 16 && graphEdges.length > 0) {
      const idealLen = Math.max(115, radius * 0.95);
      for (let iter = 0; iter < 40; iter++) {
        const disp: Record<string, Point> = {};
        graphNodes.forEach((g) => (disp[g.id] = { x: 0, y: 0 }));

        for (let i = 0; i < n; i++) {
          for (let j = i + 1; j < n; j++) {
            const a = graphNodes[i].id;
            const b = graphNodes[j].id;
            const dx = pos[a].x - pos[b].x;
            const dy = pos[a].y - pos[b].y;
            const d = Math.hypot(dx, dy) || 1;
            const rep = (idealLen * idealLen) / (d * 3.8);
            disp[a].x += (dx / d) * rep;
            disp[a].y += (dy / d) * rep;
            disp[b].x -= (dx / d) * rep;
            disp[b].y -= (dy / d) * rep;
          }
        }
        for (const e of graphEdges) {
          if (!pos[e.from] || !pos[e.to]) continue;
          const dx = pos[e.from].x - pos[e.to].x;
          const dy = pos[e.from].y - pos[e.to].y;
          const d = Math.hypot(dx, dy) || 1;
          const attr = (d * d) / (idealLen * 5.2);
          disp[e.from].x -= (dx / d) * attr;
          disp[e.from].y -= (dy / d) * attr;
          disp[e.to].x += (dx / d) * attr;
          disp[e.to].y += (dy / d) * attr;
        }
        // Soft centering gravity
        for (const g of graphNodes) {
          const id = g.id;
          disp[id].x += (cx - pos[id].x) * 0.06;
          disp[id].y += (cy - pos[id].y) * 0.06;
          const step = Math.hypot(disp[id].x, disp[id].y) || 1;
          const cap = Math.min(step, 8);
          pos[id].x += (disp[id].x / step) * cap;
          pos[id].y += (disp[id].y / step) * cap;
        }
      }
    }

    for (const gn of graphNodes) {
      const key = `${ent.id}::${gn.id}`;
      const nd = overrides.nodeOffsets[key] ?? { x: 0, y: 0 };
      nodePositions[gn.id] = {
        x: pos[gn.id].x + containerDelta.x + nd.x,
        y: pos[gn.id].y + containerDelta.y + nd.y,
      };
    }

    return { entityId: ent.id, kind, origin, width, height, nodePositions };
  }

  // Fallback struct box
  return {
    entityId: ent.id,
    kind,
    origin,
    width: 240,
    height: 120,
    nodePositions,
  };
}

export interface NormalizedGraphNode {
  id: string;
  label: string;
  value: unknown;
  visited?: boolean;
  dist?: unknown;
  addr?: string;
  fields?: Array<{ name: string; type: string; value: unknown }>;
}

export interface NormalizedGraphEdge {
  id: string;
  from: string;
  to: string;
  weight?: unknown;
  label?: string;
}

export function getGraphNodesFromEntity(ent: VisualEntity): NormalizedGraphNode[] {
  if (Array.isArray(ent.data.nodes)) {
    return (ent.data.nodes as Array<Record<string, unknown>>).map((n) => ({
      id: String(n.id),
      label: String(n.label ?? n.value ?? n.id),
      value: n.value ?? n.id,
      visited: Boolean(n.visited),
      dist: n.dist,
      addr: typeof n.addr === 'string' ? n.addr : undefined,
      fields: Array.isArray(n.fields) ? (n.fields as Array<{ name: string; type: string; value: unknown }>) : undefined,
    }));
  }
  // If user manually switched a 2D matrix into Graph view on the frontend!
  const rows = (ent.data.rows as unknown[][]) || [];
  return rows.map((_, i) => ({
    id: String(i),
    label: String(i),
    value: i,
  }));
}

export function getGraphEdgesFromEntity(ent: VisualEntity): NormalizedGraphEdge[] {
  if (Array.isArray(ent.data.edges)) {
    return (ent.data.edges as Array<Record<string, unknown>>).map((e, i) => ({
      id: String(e.id ?? `e_${e.from}_${e.to}_${i}`),
      from: String(e.from),
      to: String(e.to),
      weight: e.weight,
      label: typeof e.label === 'string' ? e.label : undefined,
    }));
  }
  const rows = (ent.data.rows as unknown[][]) || [];
  const n = rows.length;
  const edges: NormalizedGraphEdge[] = [];
  const isSquare = n > 0 && rows.every((r) => Array.isArray(r) && r.length === n);
  if (isSquare) {
    rows.forEach((r, i) => {
      r.forEach((val, j) => {
        if (typeof val === 'number' && val !== 0 && val < 100000000) {
          edges.push({ id: `m_${i}_${j}`, from: String(i), to: String(j), weight: val === 1 ? undefined : val });
        }
      });
    });
  } else {
    rows.forEach((r, i) => {
      if (!Array.isArray(r)) return;
      r.forEach((item) => {
        if (typeof item === 'number' && item >= 0 && item < n) {
          edges.push({ id: `a_${i}_${item}`, from: String(i), to: String(item) });
        }
      });
    });
  }
  return edges;
}
