import React from 'react';
import { CELL_H, CELL_W } from '../../engine/layoutEngine';
import { computeSwapArc, manimSmooth, quadraticPointAt } from '../../engine/bezierMath';
import { compactRoleLabel, measureTextWidth, placeBadgesInLanes } from '../../engine/labelPlacer';
import { flowColorVar } from '../../types/trace';
import { formatShortVal, isPointerElem, pickCursorColor, type RendererCommonProps } from './types';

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
  arrayDisplayMode = 'cards',
  onToggleArrayMode,
  highlightedVar,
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

  // Detect whether this array is a meaningful numeric series suitable for bar-height visualization
  const numericVals = elements.map((v) => (typeof v === 'number' && Number.isFinite(v) && Math.abs(v) < 999999 ? v : null));
  const isNumericArray = elements.length >= 3 && numericVals.every((v) => v !== null);
  const maxVal = isNumericArray ? Math.max(...(numericVals as number[])) : 1;
  const minVal = isNumericArray ? Math.min(0, ...(numericVals as number[])) : 0;
  const valSpan = Math.max(1, maxVal - minVal);
  const isAuxName = /^(vis|visited|dist|dis|weight|value|ans)$/i.test(entity.name);
  const hasVariance = isNumericArray && !isAuxName && new Set(numericVals).size > 1 && maxVal >= 4;
  const useBars = arrayDisplayMode === 'bars' && hasVariance;
  const barMaxH = 112;

  // 1. Collision-free placement for Dynamic Semantic Zone labels above the array
  const zoneVisuals = myZones
    .map((zone, zIdx) => {
      const sp = layout.nodePositions[String(zone.start)];
      const ep = layout.nodePositions[String(zone.end)];
      if (!sp || !ep) return null;
      const x1 = Math.min(sp.x, ep.x) - CELL_W / 2 + 4;
      const x2 = Math.max(sp.x, ep.x) + CELL_W / 2 - 4;
      const midX = (x1 + x2) / 2;
      const topLift = useBars ? barMaxH - CELL_H / 2 + 12 : CELL_H / 2 + 14;
      const barY = Math.min(sp.y, ep.y) - topLift;
      const pillW = Math.max(54, measureTextWidth(zone.label, 10.5) + 18);
      return {
        id: `${zone.id}_${zIdx}`,
        zone,
        x1,
        x2,
        midX,
        barY,
        topCellY: Math.min(sp.y, ep.y) - (useBars ? barMaxH - CELL_H / 2 + 4 : CELL_H / 2 + 4),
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
    placedZones.length > 0
      ? Math.min(...placedZones.map((p) => p.y - p.height / 2))
      : layout.origin.y + (useBars ? -48 : 8);

  // 2. Collision-free multi-lane placement for ALL index cursors across the entire array
  const cursorVisuals = myCursors
    .map((cur, idx) => {
      const clampedIdx = Math.max(0, Math.min(elements.length - 1, cur.value));
      const basePos = layout.nodePositions[String(clampedIdx)];
      if (!basePos) return null;
      const extraX = cur.value < 0 ? -CELL_W * 0.82 : cur.value >= elements.length ? CELL_W * 0.82 : 0;
      const anchorX = basePos.x + extraX;
      const anchorY = basePos.y + CELL_H / 2 + 24;
      const shortRole = compactRoleLabel(cur.role_label, 3);
      const displayLabel = shortRole ? `${cur.name}=${cur.value}·${shortRole}` : `${cur.name}=${cur.value}`;
      const pillW = Math.max(46, measureTextWidth(displayLabel, 10.5) + 18);
      const color = cur.color ? flowColorVar(cur.color).solid : pickCursorColor(cur.name, idx);
      const prioMap: Record<string, number> = { j: 0, mid: 0, right: 0, i: 1, left: 1, pivot: 1, low: 2, high: 2, l: 2, r: 2 };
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

  const headerY = Math.min(layout.origin.y - (useBars ? 68 : 34), highestZoneY - 38);
  const nameTextW = measureTextWidth(entity.name, 12.5);
  const countText = `[${elements.length}]`;
  const countTextW = measureTextWidth(countText, 10.5);
  const headerPillW = Math.max(96, 26 + nameTextW + 10 + countTextW + 16);

  const swapIdx1 = swapDiff?.index ?? -1;
  const swapIdx2 = swapDiff?.index2 ?? -1;
  const swapActive = isAnimating && swapDiff && swapIdx1 >= 0 && swapIdx2 >= 0 && animProgress < 0.99;

  const p1 = swapActive ? layout.nodePositions[String(swapIdx1)] : null;
  const p2 = swapActive ? layout.nodePositions[String(swapIdx2)] : null;

  const liftH = p1 && p2 ? Math.min(96, Math.max(58, Math.abs(p2.x - p1.x) * 0.42)) : 60;
  const arcTop = p1 && p2 ? computeSwapArc(p1, p2, -liftH) : null;
  const arcBot = p1 && p2 ? computeSwapArc(p2, p1, liftH) : null;

  const orb1 = p1 && p2 && arcTop ? quadraticPointAt(p1, arcTop.ctrl, p2, easedT) : null;
  const orb1T1 = p1 && p2 && arcTop ? quadraticPointAt(p1, arcTop.ctrl, p2, Math.max(0, easedT - 0.08)) : null;
  const orb1T2 = p1 && p2 && arcTop ? quadraticPointAt(p1, arcTop.ctrl, p2, Math.max(0, easedT - 0.16)) : null;

  const orb2 = p1 && p2 && arcBot ? quadraticPointAt(p2, arcBot.ctrl, p1, easedT) : null;
  const orb2T1 = p1 && p2 && arcBot ? quadraticPointAt(p2, arcBot.ctrl, p1, Math.max(0, easedT - 0.08)) : null;
  const orb2T2 = p1 && p2 && arcBot ? quadraticPointAt(p2, arcBot.ctrl, p1, Math.max(0, easedT - 0.16)) : null;

  // Focus range bracket geometry (Manim Spotlight!)
  const focusStartPos = myFocus ? layout.nodePositions[String(Math.max(0, myFocus.start))] : null;
  const focusEndPos = myFocus ? layout.nodePositions[String(Math.min(elements.length - 1, myFocus.end))] : null;

  return (
    <g>
      {/* Draggable Container Title Badge */}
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
          width={headerPillW}
          height={28}
          rx={14}
          fill="var(--bg-surface-solid)"
          stroke="var(--border-strong)"
          strokeWidth={1}
        />
        <circle cx={14} cy={14} r={4} fill="var(--manim-blue)" />
        <text x={25} y={18} fill="var(--text-primary)" fontSize={12.5} fontWeight={700} className="font-mono-code">
          {entity.name}
        </text>
        <text
          x={25 + nameTextW + 8}
          y={18}
          fill="var(--text-muted)"
          fontSize={10.5}
          className="font-mono-code"
        >
          {countText}
        </text>
      </g>

      {/* Quick Bar / Card Mode Toggle Pill for numeric arrays */}
      {hasVariance && onToggleArrayMode && (
        <g
          transform={`translate(${layout.origin.x + headerPillW + 8}, ${headerY + 3})`}
          className="cursor-pointer"
          onClick={(e) => {
            e.stopPropagation();
            onToggleArrayMode();
          }}
        >
          <rect
            width={62}
            height={22}
            rx={11}
            fill={useBars ? 'var(--manim-gold-soft)' : 'var(--manim-blue-soft)'}
            stroke={useBars ? 'var(--manim-gold)' : 'var(--manim-blue)'}
            strokeWidth={1}
          />
          <text
            x={31}
            y={14.5}
            textAnchor="middle"
            fill={useBars ? 'var(--manim-gold)' : 'var(--manim-blue)'}
            fontSize={10}
            fontWeight={600}
          >
            {useBars ? '卡片视图' : '柱状视图'}
          </text>
        </g>
      )}

      {/* Spotlight Active Focus Backdrop Halo */}
      {focusStartPos && focusEndPos && (
        <g pointerEvents="none">
          <rect
            x={Math.min(focusStartPos.x, focusEndPos.x) - CELL_W / 2 - 5}
            y={Math.min(focusStartPos.y, focusEndPos.y) - (useBars ? barMaxH - CELL_H / 2 + 5 : CELL_H / 2 + 5)}
            width={Math.abs(focusEndPos.x - focusStartPos.x) + CELL_W + 10}
            height={(useBars ? barMaxH : CELL_H) + 10}
            rx={15}
            fill="var(--manim-blue-soft)"
            fillOpacity={0.28}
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
            <rect
              x={zv.x1 - 2}
              y={zv.topCellY}
              width={Math.max(12, zv.x2 - zv.x1 + 4)}
              height={(useBars ? barMaxH : CELL_H) + 8}
              rx={13}
              fill={soft}
              fillOpacity={0.48}
            />
            <path
              d={`M ${zv.x1} ${zv.barY + 5} L ${zv.x1} ${zv.barY} L ${zv.x2} ${zv.barY} L ${zv.x2} ${zv.barY + 5}`}
              fill="none"
              stroke={solid}
              strokeWidth={1.9}
              strokeLinecap="round"
            />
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

      {/* Array Cells (Card or Bar-Height Mode + Pointer Element Badges + Floating Mutation Delta!) */}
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
        const ptrObj = isPointerElem(val) ? val : null;

        const strokeColor = isSwapped
          ? 'var(--manim-gold)'
          : isPushed
            ? 'var(--manim-emerald)'
            : setD
              ? 'var(--manim-blue)'
              : ptrObj
                ? 'var(--manim-cyan)'
                : 'var(--cell-stroke)';

        const fillColor = isSwapped
          ? 'var(--manim-gold-soft)'
          : isPushed
            ? 'var(--manim-emerald-soft)'
            : setD
              ? 'var(--manim-blue-soft)'
              : 'var(--cell-fill)';

        const hideTextDuringSwapFlight = swapActive && isSwapped && easedT > 0.06 && easedT < 0.92;
        const numVal = numericVals[idx];
        const ratio = numVal !== null ? Math.max(0.14, (numVal - minVal) / valSpan) : 0;
        const barH = useBars ? Math.round(32 + ratio * (barMaxH - 32)) : CELL_H;
        const cellTopY = useBars ? CELL_H / 2 - barH : -CELL_H / 2;
        const displayStr = formatShortVal(val);
        const fontSize = displayStr.length > 5 ? 12.5 : displayStr.length > 3 ? 14.5 : 16.5;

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
                subtitle: ptrObj
                  ? `堆节点指针 (${ptrObj.heap_type ?? 'Node*'})`
                  : isDimmedBySpotlight
                    ? '非当前处理区间'
                    : '数组元素',
                cppType: entity.cpp_type,
                addr: ptrObj?.addr ?? (entity.addr ? `${entity.addr} + ${idx}` : null),
                fields: ptrObj
                  ? [
                      { label: '索引 index', value: String(idx), accent: true },
                      { label: '指向节点值', value: ptrObj.heap_value ?? 'nullptr', accent: true },
                      ...(ptrObj.heap_sub ? [{ label: '节点标记', value: `'${ptrObj.heap_sub}'` }] : []),
                      { label: '堆地址', value: ptrObj.addr ?? 'nullptr' },
                    ]
                  : [
                      { label: '索引 index', value: String(idx), accent: true },
                      { label: '当前值', value: formatShortVal(val) },
                    ],
                changeInfo: setD
                  ? { oldVal: formatShortVal(setD.old_value), newVal: formatShortVal(setD.new_value) }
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
                  y={cellTopY}
                  width={CELL_W - 4}
                  height={barH}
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
                  y={cellTopY}
                  width={CELL_W - 4}
                  height={barH}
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
                y={cellTopY}
                width={CELL_W - 4}
                height={barH}
                rx={11}
                fill={fillColor}
                stroke={strokeColor}
                strokeWidth={isHighlighted ? 2.6 : 1.35}
                filter={isHighlighted ? 'url(#manim-glow)' : undefined}
              />

              {/* Subtle proportional magnitude micro-bar inside card mode for numeric series */}
              {!useBars && hasVariance && numVal !== null && numVal > 0 && (
                <rect
                  x={-CELL_W / 2 + 8}
                  y={CELL_H / 2 - 5.5}
                  width={Math.max(6, (CELL_W - 16) * ratio)}
                  height={2.8}
                  rx={1.4}
                  fill={isHighlighted ? strokeColor : 'var(--manim-blue)'}
                  opacity={isHighlighted ? 0.85 : 0.34}
                  pointerEvents="none"
                />
              )}

              {/* Subtle glossy gradient tint inside Bar Mode */}
              {useBars && (
                <rect
                  x={-CELL_W / 2 + 4}
                  y={cellTopY + 2}
                  width={CELL_W - 8}
                  height={Math.max(8, barH - 4)}
                  rx={9}
                  fill={isHighlighted ? strokeColor : 'var(--manim-blue)'}
                  opacity={isHighlighted ? 0.24 : 0.13}
                  pointerEvents="none"
                />
              )}

              {!hideTextDuringSwapFlight && (
                <>
                  <text
                    x={0}
                    y={useBars ? cellTopY + 22 : ptrObj?.heap_sub ? 1 : 5.5}
                    textAnchor="middle"
                    fill={ptrObj ? 'var(--manim-cyan)' : 'var(--node-text)'}
                    fontSize={fontSize}
                    fontWeight={700}
                    className="font-mono-code select-none"
                  >
                    {displayStr}
                  </text>
                  {ptrObj?.heap_sub && (
                    <text
                      x={0}
                      y={16.5}
                      textAnchor="middle"
                      fill="var(--manim-violet)"
                      fontSize={10}
                      fontWeight={700}
                      className="font-mono-code select-none"
                    >
                      '{ptrObj.heap_sub}'
                    </text>
                  )}
                </>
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

            {/* Floating Mutation Delta Pill on direct cell update */}
            {isAnimating && setD && !isSwapped && (
              <g
                key={`delta_${stepKey}_${idx}`}
                transform={`translate(0, ${cellTopY - 12})`}
                className="animate-float-delta"
                pointerEvents="none"
              >
                <rect
                  x={-26}
                  y={-10}
                  width={52}
                  height={19}
                  rx={9.5}
                  fill="var(--bg-surface-solid)"
                  stroke="var(--manim-blue)"
                  strokeWidth={1.3}
                />
                <text y={3.5} textAnchor="middle" fill="var(--manim-blue)" fontSize={10} fontWeight={700} className="font-mono-code">
                  →{formatShortVal(setD.new_value)}
                </text>
              </g>
            )}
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
            opacity={0.92}
            filter="url(#manim-glow)"
          />
          <path
            d={arcBot.d}
            fill="none"
            stroke="var(--manim-cyan)"
            strokeWidth={3}
            strokeDasharray="8 5"
            opacity={0.92}
            filter="url(#manim-glow)"
          />

          {/* Orb 1 Comet Trail + Orb */}
          {orb1T2 && <circle cx={orb1T2.x} cy={orb1T2.y} r={8} fill="var(--manim-gold)" opacity={0.22} />}
          {orb1T1 && <circle cx={orb1T1.x} cy={orb1T1.y} r={13} fill="var(--manim-gold)" opacity={0.44} filter="url(#manim-glow)" />}
          <g transform={`translate(${orb1.x}, ${orb1.y})`}>
            <circle r={27} fill="var(--manim-gold)" opacity={0.28} filter="url(#manim-glow)" />
            <circle r={20} fill="var(--bg-surface-solid)" stroke="var(--manim-gold)" strokeWidth={2.8} />
            <text y={5.5} textAnchor="middle" fill="var(--manim-gold)" fontSize={14.5} fontWeight={800} className="font-mono-code">
              {formatShortVal(swapDiff?.old_value)}
            </text>
          </g>

          {/* Orb 2 Comet Trail + Orb */}
          {orb2T2 && <circle cx={orb2T2.x} cy={orb2T2.y} r={8} fill="var(--manim-cyan)" opacity={0.22} />}
          {orb2T1 && <circle cx={orb2T1.x} cy={orb2T1.y} r={13} fill="var(--manim-cyan)" opacity={0.44} filter="url(#manim-glow)" />}
          <g transform={`translate(${orb2.x}, ${orb2.y})`}>
            <circle r={27} fill="var(--manim-cyan)" opacity={0.28} filter="url(#manim-glow)" />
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
        const isVarSpotlit = highlightedVar === cv.cur.name;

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
            <path
              d={stemPath}
              fill="none"
              stroke={cv.color}
              strokeWidth={isVarSpotlit ? 2.4 : 1.5}
              strokeOpacity={isVarSpotlit ? 1 : isStaggered ? 0.72 : 0.9}
              strokeDasharray={isStaggered ? '3 2' : undefined}
              pointerEvents="none"
            />
            <path
              d={`M ${cv.anchorX} ${cv.anchorY - 4} L ${cv.anchorX - 4} ${cv.anchorY + 2} L ${cv.anchorX + 4} ${cv.anchorY + 2} Z`}
              fill={cv.color}
              pointerEvents="none"
            />

            <g transform={`translate(${placed.x}, ${placed.y})`} className="svg-smooth-pos cursor-default">
              <rect
                x={-placed.width / 2}
                y={-placed.height / 2}
                width={placed.width}
                height={placed.height}
                rx={11}
                fill="var(--bg-surface-solid)"
                stroke={cv.color}
                strokeWidth={isVarSpotlit ? 2.6 : 1.6}
                filter={isVarSpotlit ? 'url(#manim-glow)' : undefined}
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
