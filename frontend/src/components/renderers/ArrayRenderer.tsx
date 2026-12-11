import React from 'react';
import { CELL_H, CELL_W } from '../../engine/layoutEngine';
import { computeSwapArc, manimSmooth, quadraticPointAt } from '../../engine/bezierMath';
import { compactRoleLabel, measureTextWidth, placeBadgesInLanes } from '../../engine/labelPlacer';
import { flowColorVar } from '../../types/trace';
import { formatShortVal, pickCursorColor, type RendererCommonProps } from './types';

export const ArrayRenderer: React.FC<RendererCommonProps> = ({
  entity,
  layout,
  diffs,
  cursors,
  zones = [],
  focusRange,
  phase,
  animProgress,
  stepKey,
  draggingKey,
  onStartContainerDrag,
  onStartNodeDrag,
  onHover,
}) => {
  const elements = (entity.data.elements as unknown[]) || [];
  const entityDiffs = diffs.filter((d) => d.entity_id === entity.id);
  const swapDiff = entityDiffs.find((d) => d.kind === 'ARRAY_SWAP');
  const setDiffs = new Map<number, (typeof entityDiffs)[number]>();
  const pushSet = new Set<number>();

  for (const d of entityDiffs) {
    if (d.kind === 'ARRAY_SET' && typeof d.index === 'number') setDiffs.set(d.index, d);
    if (d.kind === 'ARRAY_PUSH' && typeof d.index === 'number') pushSet.add(d.index);
  }

  const myCursors = cursors.filter((c) => c.entity_id === entity.id && c.target_kind === 'array');
  const myZones = zones.filter((z) => z.entity_id === entity.id || z.entity_name === entity.name);
  const myFocus = focusRange && focusRange.entity_id === entity.id ? focusRange : null;

  const isAnimating = phase === 'canvas_animate';
  const easedT = manimSmooth(animProgress);

  // 1. Collision-free placement for Dynamic Semantic Zone labels above the array
  const zoneVisuals = myZones
    .map((zone, zIdx) => {
      const sp = layout.nodePositions[String(zone.start)];
      const ep = layout.nodePositions[String(zone.end)];
      if (!sp || !ep) return null;
      const x1 = Math.min(sp.x, ep.x) - CELL_W / 2 + 4;
      const x2 = Math.max(sp.x, ep.x) + CELL_W / 2 - 4;
      const midX = (x1 + x2) / 2;
      const barY = Math.min(sp.y, ep.y) - CELL_H / 2 - 14;
      const pillW = Math.max(54, measureTextWidth(zone.label, 10.5) + 18);
      return {
        id: `${zone.id}_${zIdx}`,
        zone,
        x1,
        x2,
        midX,
        barY,
        topCellY: Math.min(sp.y, ep.y) - CELL_H / 2 - 4,
        pillW,
      };
    })
    .filter((z): z is NonNullable<typeof z> => z !== null);

  const placedZones = placeBadgesInLanes(
    zoneVisuals.map((zv, idx) => ({
      id: zv.id,
      anchorX: zv.midX,
      anchorY: zv.barY,
      width: zv.pillW,
      height: 20,
      priority: idx,
    })),
    { direction: -1, baseOffsetY: 14, laneStepY: 24, gapX: 10, maxNudgeX: 18 }
  );
  const placedZoneMap = new Map(placedZones.map((p) => [p.id, p]));
  const highestZoneY =
    placedZones.length > 0 ? Math.min(...placedZones.map((p) => p.y - p.height / 2)) : layout.origin.y + 8;

  // 2. Collision-free multi-lane placement for ALL index cursors across the entire array
  const cursorVisuals = myCursors
    .map((cur, idx) => {
      const clampedIdx = Math.max(0, Math.min(elements.length - 1, cur.value));
      const basePos = layout.nodePositions[String(clampedIdx)];
      if (!basePos) return null;
      const extraX = cur.value < 0 ? -CELL_W * 0.82 : cur.value >= elements.length ? CELL_W * 0.82 : 0;
      const anchorX = basePos.x + extraX;
      const anchorY = basePos.y + CELL_H / 2 + 24; // cleanly below index number
      const shortRole = compactRoleLabel(cur.role_label, 3);
      const displayLabel = shortRole ? `${cur.name}=${cur.value}·${shortRole}` : `${cur.name}=${cur.value}`;
      const pillW = Math.max(46, measureTextWidth(displayLabel, 10.5) + 18);
      const color = cur.color ? flowColorVar(cur.color).solid : pickCursorColor(cur.name, idx);
      // Prioritize primary active pointers (j, i, pivot) closer to the array cells
      const prioMap: Record<string, number> = { j: 0, i: 1, pivot: 1, mid: 1, low: 2, high: 2, l: 2, r: 2 };
      const priority = prioMap[cur.name.toLowerCase()] ?? 3;
      return {
        id: `cursor_${entity.id}_${cur.name}`,
        cur,
        anchorX,
        anchorY,
        displayLabel,
        pillW,
        color,
        priority,
      };
    })
    .filter((c): c is NonNullable<typeof c> => c !== null);

  const placedCursors = placeBadgesInLanes(
    cursorVisuals.map((cv) => ({
      id: cv.id,
      anchorX: cv.anchorX,
      anchorY: cv.anchorY,
      width: cv.pillW,
      height: 22,
      priority: cv.priority,
    })),
    { direction: 1, baseOffsetY: 16, laneStepY: 28, gapX: 10, maxNudgeX: 20 }
  );
  const placedCursorMap = new Map(placedCursors.map((p) => [p.id, p]));

  const headerY = Math.min(layout.origin.y - 34, highestZoneY - 38);

  const swapIdx1 = swapDiff?.index ?? -1;
  const swapIdx2 = swapDiff?.index2 ?? -1;
  const swapActive = isAnimating && swapDiff && swapIdx1 >= 0 && swapIdx2 >= 0 && animProgress < 0.99;

  const p1 = swapActive ? layout.nodePositions[String(swapIdx1)] : null;
  const p2 = swapActive ? layout.nodePositions[String(swapIdx2)] : null;

  const liftH = p1 && p2 ? Math.min(92, Math.max(54, Math.abs(p2.x - p1.x) * 0.42)) : 60;
  const arcTop = p1 && p2 ? computeSwapArc(p1, p2, -liftH) : null;
  const arcBot = p1 && p2 ? computeSwapArc(p2, p1, liftH) : null;

  const orb1 = p1 && p2 && arcTop ? quadraticPointAt(p1, arcTop.ctrl, p2, easedT) : null;
  const orb1T1 = p1 && p2 && arcTop ? quadraticPointAt(p1, arcTop.ctrl, p2, Math.max(0, easedT - 0.09)) : null;
  const orb1T2 = p1 && p2 && arcTop ? quadraticPointAt(p1, arcTop.ctrl, p2, Math.max(0, easedT - 0.18)) : null;

  const orb2 = p1 && p2 && arcBot ? quadraticPointAt(p2, arcBot.ctrl, p1, easedT) : null;
  const orb2T1 = p1 && p2 && arcBot ? quadraticPointAt(p2, arcBot.ctrl, p1, Math.max(0, easedT - 0.09)) : null;
  const orb2T2 = p1 && p2 && arcBot ? quadraticPointAt(p2, arcBot.ctrl, p1, Math.max(0, easedT - 0.18)) : null;

  // Focus range bracket geometry (Manim Spotlight!)
  const focusStartPos = myFocus ? layout.nodePositions[String(Math.max(0, myFocus.start))] : null;
  const focusEndPos = myFocus ? layout.nodePositions[String(Math.min(elements.length - 1, myFocus.end))] : null;

  return (
    <g>
      {/* Draggable Container Title Badge (auto-elevated above highest zone pill!) */}
      <g
        transform={`translate(${layout.origin.x}, ${headerY})`}
        className="cursor-grab active:cursor-grabbing"
        onPointerDown={(e) => onStartContainerDrag(e, entity.id)}
        onMouseEnter={(e) =>
          onHover({
            screenX: e.clientX,
            screenY: e.clientY,
            title: entity.name,
            subtitle: `数组 / 线性表 (${elements.length} 项)`,
            cppType: entity.cpp_type,
            addr: entity.addr,
            entityId: entity.id,
            currentKind: layout.kind,
            switchableKinds: ['array', 'stack', 'queue'],
            fields: [
              { label: '长度 size()', value: String(elements.length), accent: true },
              { label: '作用域', value: entity.scope },
              {
                label: '内容预览',
                value: `[${elements.slice(0, 12).map(formatShortVal).join(', ')}${elements.length > 12 ? ', …' : ''}]`,
              },
            ],
          })
        }
        onMouseLeave={() => onHover(null)}
      >
        <rect
          x={0}
          y={0}
          width={Math.max(126, entity.name.length * 10 + 78)}
          height={28}
          rx={14}
          fill="var(--bg-surface-solid)"
          stroke="var(--border-strong)"
          strokeWidth={1}
        />
        <circle cx={14} cy={14} r={4} fill="var(--manim-blue)" />
        <text x={26} y={18} fill="var(--text-primary)" fontSize={12.5} fontWeight={700} className="font-mono-code">
          {entity.name}
        </text>
        <text
          x={26 + entity.name.length * 8 + 10}
          y={18}
          fill="var(--text-muted)"
          fontSize={10.5}
          className="font-mono-code"
        >
          [{elements.length}]
        </text>
      </g>

      {/* Spotlight Active Focus Backdrop Halo (cleanly hugs cells above index numbers!) */}
      {focusStartPos && focusEndPos && (
        <g pointerEvents="none">
          <rect
            x={Math.min(focusStartPos.x, focusEndPos.x) - CELL_W / 2 - 5}
            y={Math.min(focusStartPos.y, focusEndPos.y) - CELL_H / 2 - 5}
            width={Math.abs(focusEndPos.x - focusStartPos.x) + CELL_W + 10}
            height={CELL_H + 10}
            rx={15}
            fill="var(--manim-blue-soft)"
            fillOpacity={0.32}
            stroke="var(--manim-blue)"
            strokeOpacity={0.48}
            strokeWidth={1.5}
            strokeDasharray="6 4"
          />
        </g>
      )}

      {/* Collision-Free Dynamic Semantic Zone Bands ABOVE Array */}
      {zoneVisuals.map((zv) => {
        const placed = placedZoneMap.get(zv.id);
        if (!placed) return null;
        const { solid, soft } = flowColorVar(zv.zone.color);
        const pillBottomY = placed.y + placed.height / 2;

        return (
          <g key={zv.id} pointerEvents="none">
            {/* Soft colored wash behind cells in this zone */}
            <rect
              x={zv.x1 - 2}
              y={zv.topCellY}
              width={Math.max(12, zv.x2 - zv.x1 + 4)}
              height={CELL_H + 8}
              rx={13}
              fill={soft}
              fillOpacity={0.52}
            />
            {/* Sleek Manim horizontal bracket line */}
            <path
              d={`M ${zv.x1} ${zv.barY + 5} L ${zv.x1} ${zv.barY} L ${zv.x2} ${zv.barY} L ${zv.x2} ${zv.barY + 5}`}
              fill="none"
              stroke={solid}
              strokeWidth={1.9}
              strokeLinecap="round"
            />
            {/* Leader stem when zone pill staggered upward to avoid collision */}
            {(placed.lane > 0 || Math.abs(placed.x - zv.midX) > 2) && (
              <path
                d={`M ${zv.midX} ${zv.barY} L ${zv.midX} ${(zv.barY + pillBottomY) / 2} L ${placed.x} ${pillBottomY}`}
                fill="none"
                stroke={solid}
                strokeWidth={1.25}
                strokeOpacity={0.7}
                strokeDasharray="3 2"
              />
            )}
            {/* Semantic Zone Label Pill */}
            <g transform={`translate(${placed.x}, ${placed.y})`} className="svg-smooth-pos">
              <rect
                x={-placed.width / 2}
                y={-placed.height / 2}
                width={placed.width}
                height={placed.height}
                rx={10}
                fill="var(--bg-surface-solid)"
                stroke={solid}
                strokeWidth={1.5}
              />
              <rect
                x={-placed.width / 2}
                y={-placed.height / 2}
                width={placed.width}
                height={placed.height}
                rx={10}
                fill={soft}
              />
              <text y={3.5} textAnchor="middle" fill={solid} fontSize={10.5} fontWeight={700}>
                {zv.zone.label}
              </text>
            </g>
          </g>
        );
      })}

      {/* Array Cells (each individually draggable + Spotlight Focus dimming!) */}
      {elements.map((val, idx) => {
        const pos = layout.nodePositions[String(idx)];
        if (!pos) return null;
        const dragId = `${entity.id}::${idx}`;
        const isDragging = draggingKey === dragId;
        const setD = setDiffs.get(idx);
        const isPushed = pushSet.has(idx);
        const isSwapped = idx === swapIdx1 || idx === swapIdx2;
        const isHighlighted = isAnimating && (Boolean(setD) || isPushed || isSwapped);
        const isDimmedBySpotlight = Boolean(myFocus && (idx < myFocus.start || idx > myFocus.end));

        const strokeColor = isSwapped
          ? 'var(--manim-gold)'
          : isPushed
            ? 'var(--manim-emerald)'
            : setD
              ? 'var(--manim-blue)'
              : 'var(--cell-stroke)';

        const fillColor = isSwapped
          ? 'var(--manim-gold-soft)'
          : isPushed
            ? 'var(--manim-emerald-soft)'
            : setD
              ? 'var(--manim-blue-soft)'
              : 'var(--cell-fill)';

        const hideTextDuringSwapFlight = swapActive && isSwapped && easedT > 0.06 && easedT < 0.92;

        return (
          <g
            key={`${entity.id}_cell_${idx}`}
            transform={`translate(${pos.x}, ${pos.y})`}
            opacity={isDimmedBySpotlight ? 0.34 : 1}
            className={`${isDragging ? 'svg-dragging' : 'svg-smooth-pos'} cursor-grab active:cursor-grabbing`}
            onPointerDown={(e) => onStartNodeDrag(e, entity.id, String(idx))}
            onMouseEnter={(e) =>
              onHover({
                screenX: e.clientX,
                screenY: e.clientY,
                title: `${entity.name}[${idx}]`,
                subtitle: isDimmedBySpotlight ? '非当前处理区间' : '数组元素',
                cppType: entity.cpp_type,
                addr: entity.addr ? `${entity.addr} + ${idx}` : null,
                fields: [
                  { label: '索引 index', value: String(idx), accent: true },
                  { label: '当前值', value: String(val) },
                ],
                changeInfo: setD
                  ? { oldVal: String(setD.old_value ?? ''), newVal: String(setD.new_value ?? '') }
                  : null,
              })
            }
            onMouseLeave={() => onHover(null)}
          >
            {/* Double concentric Manim shockwave on update or swap landing */}
            {isHighlighted && (
              <>
                <rect
                  key={`pulse1_${stepKey}_${idx}`}
                  x={-CELL_W / 2 + 2}
                  y={-CELL_H / 2}
                  width={CELL_W - 4}
                  height={CELL_H}
                  rx={12}
                  fill="none"
                  stroke={strokeColor}
                  strokeWidth={3}
                  filter="url(#manim-glow)"
                  className="animate-pulse-ring"
                />
                <rect
                  key={`pulse2_${stepKey}_${idx}`}
                  x={-CELL_W / 2 + 2}
                  y={-CELL_H / 2}
                  width={CELL_W - 4}
                  height={CELL_H}
                  rx={12}
                  fill="none"
                  stroke={strokeColor}
                  strokeWidth={2}
                  className="animate-pulse-ring-delayed"
                />
              </>
            )}

            <g className={isPushed && isAnimating ? 'animate-manim-bloom' : ''}>
              <rect
                x={-CELL_W / 2 + 2}
                y={-CELL_H / 2}
                width={CELL_W - 4}
                height={CELL_H}
                rx={11}
                fill={fillColor}
                stroke={strokeColor}
                strokeWidth={isHighlighted ? 2.6 : 1.35}
                filter={isHighlighted ? 'url(#manim-glow)' : undefined}
              />
              {!hideTextDuringSwapFlight && (
                <text
                  x={0}
                  y={5.5}
                  textAnchor="middle"
                  fill="var(--node-text)"
                  fontSize={16.5}
                  fontWeight={700}
                  className="font-mono-code select-none"
                >
                  {formatShortVal(val)}
                </text>
              )}
              <text
                x={0}
                y={CELL_H / 2 + 16}
                textAnchor="middle"
                fill="var(--text-muted)"
                fontSize={10.5}
                className="font-mono-code select-none"
              >
                {idx}
              </text>
            </g>
          </g>
        );
      })}

      {/* High-Impact 3-Stage Swap Arcs + Comet-Trail Glowing Value Orbs */}
      {swapActive && p1 && p2 && arcTop && arcBot && orb1 && orb2 && (
        <g pointerEvents="none">
          <path
            d={arcTop.d}
            fill="none"
            stroke="var(--manim-gold)"
            strokeWidth={3}
            strokeDasharray="8 5"
            opacity={0.9}
            filter="url(#manim-glow)"
          />
          <path
            d={arcBot.d}
            fill="none"
            stroke="var(--manim-cyan)"
            strokeWidth={3}
            strokeDasharray="8 5"
            opacity={0.9}
            filter="url(#manim-glow)"
          />

          {/* Orb 1 Comet Trail + Orb */}
          {orb1T2 && <circle cx={orb1T2.x} cy={orb1T2.y} r={8} fill="var(--manim-gold)" opacity={0.22} />}
          {orb1T1 && <circle cx={orb1T1.x} cy={orb1T1.y} r={13} fill="var(--manim-gold)" opacity={0.42} filter="url(#manim-glow)" />}
          <g transform={`translate(${orb1.x}, ${orb1.y})`}>
            <circle r={26} fill="var(--manim-gold)" opacity={0.28} filter="url(#manim-glow)" />
            <circle r={20} fill="var(--bg-surface-solid)" stroke="var(--manim-gold)" strokeWidth={2.8} />
            <text y={5.5} textAnchor="middle" fill="var(--manim-gold)" fontSize={14.5} fontWeight={800} className="font-mono-code">
              {formatShortVal(swapDiff?.old_value)}
            </text>
          </g>

          {/* Orb 2 Comet Trail + Orb */}
          {orb2T2 && <circle cx={orb2T2.x} cy={orb2T2.y} r={8} fill="var(--manim-cyan)" opacity={0.22} />}
          {orb2T1 && <circle cx={orb2T1.x} cy={orb2T1.y} r={13} fill="var(--manim-cyan)" opacity={0.42} filter="url(#manim-glow)" />}
          <g transform={`translate(${orb2.x}, ${orb2.y})`}>
            <circle r={26} fill="var(--manim-cyan)" opacity={0.28} filter="url(#manim-glow)" />
            <circle r={20} fill="var(--bg-surface-solid)" stroke="var(--manim-cyan)" strokeWidth={2.8} />
            <text y={5.5} textAnchor="middle" fill="var(--manim-cyan)" fontSize={14.5} fontWeight={800} className="font-mono-code">
              {formatShortVal(swapDiff?.new_value)}
            </text>
          </g>
        </g>
      )}

      {/* Collision-Free Multi-Lane Index Cursors with Crisp Leader Stems */}
      {cursorVisuals.map((cv) => {
        const placed = placedCursorMap.get(cv.id);
        if (!placed) return null;
        const pillTopY = placed.y - placed.height / 2;
        const isStaggered = placed.lane > 0 || Math.abs(placed.x - cv.anchorX) > 2;
        const midY = cv.anchorY + (pillTopY - cv.anchorY) * 0.45;
        const stemPath = isStaggered
          ? `M ${cv.anchorX} ${cv.anchorY} L ${cv.anchorX} ${midY} L ${placed.x} ${pillTopY}`
          : `M ${cv.anchorX} ${cv.anchorY} L ${placed.x} ${pillTopY}`;

        return (
          <g
            key={cv.id}
            onMouseEnter={(e) =>
              onHover({
                screenX: e.clientX,
                screenY: e.clientY,
                title: `${cv.cur.name} = ${cv.cur.value}`,
                subtitle: cv.cur.role_label ? `角色：${cv.cur.role_label}` : '数组索引游标',
                cppType: 'int (index cursor)',
                fields: [
                  { label: '指向位置', value: `${entity.name}[${cv.cur.value}]`, accent: true },
                  ...(cv.cur.desc ? [{ label: '职责说明', value: cv.cur.desc }] : []),
                ],
              })
            }
            onMouseLeave={() => onHover(null)}
          >
            {/* Leader stem & anchor tip pointing directly to exact array cell */}
            <path
              d={stemPath}
              fill="none"
              stroke={cv.color}
              strokeWidth={1.5}
              strokeOpacity={isStaggered ? 0.72 : 0.9}
              strokeDasharray={isStaggered ? '3 2' : undefined}
              pointerEvents="none"
            />
            <path
              d={`M ${cv.anchorX} ${cv.anchorY - 4} L ${cv.anchorX - 4} ${cv.anchorY + 2} L ${cv.anchorX + 4} ${cv.anchorY + 2} Z`}
              fill={cv.color}
              pointerEvents="none"
            />

            {/* Smoothly gliding cursor pill */}
            <g transform={`translate(${placed.x}, ${placed.y})`} className="svg-smooth-pos cursor-default">
              <rect
                x={-placed.width / 2}
                y={-placed.height / 2}
                width={placed.width}
                height={placed.height}
                rx={11}
                fill="var(--bg-surface-solid)"
                stroke={cv.color}
                strokeWidth={1.6}
              />
              <text
                x={0}
                y={3.8}
                textAnchor="middle"
                fill={cv.color}
                fontSize={10.5}
                fontWeight={700}
                className="font-mono-code select-none"
              >
                {cv.displayLabel}
              </text>
            </g>
          </g>
        );
      })}
    </g>
  );
};
