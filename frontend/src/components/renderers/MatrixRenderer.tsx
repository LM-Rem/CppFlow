import React from 'react';
import { MATRIX_CELL_H, MATRIX_CELL_W } from '../../engine/layoutEngine';
import { measureTextWidth } from '../../engine/labelPlacer';
import { formatShortVal, type RendererCommonProps } from './types';

export const MatrixRenderer: React.FC<RendererCommonProps> = ({
  entity,
  layout,
  diffs,
  cursors,
  phase,
  stepKey,
  draggingKey,
  onStartContainerDrag,
  onStartNodeDrag,
  onHover,
  onSwitchView,
}) => {
  const rows = ((entity.data.rows ?? entity.data.raw_rows) as unknown[][]) || [];
  const cols = Math.max(0, ...rows.map((r) => (Array.isArray(r) ? r.length : 0)));
  const isAnimating = phase === 'canvas_animate';

  const updatedCells = new Map<string, (typeof diffs)[number]>();
  for (const d of diffs) {
    if (d.entity_id === entity.id && d.kind === 'MATRIX_SET' && typeof d.row === 'number' && typeof d.col === 'number') {
      updatedCells.set(`${d.row}_${d.col}`, d);
    }
  }

  // Live active row & column cursors for crosshair guidance
  const rowCursor = cursors.find((c) => c.entity_id === entity.id && c.target_kind === 'matrix_row');
  const colCursor = cursors.find((c) => c.entity_id === entity.id && c.target_kind === 'matrix_col');
  const activeRow = rowCursor ? rowCursor.value : null;
  const activeCol = colCursor ? colCursor.value : null;

  // Numeric range for subtle Manim heatmap tint
  let maxNum = 1;
  for (const r of rows) {
    if (!Array.isArray(r)) continue;
    for (const v of r) {
      if (typeof v === 'number' && Number.isFinite(v) && Math.abs(v) < 1e7) {
        maxNum = Math.max(maxNum, Math.abs(v));
      }
    }
  }

  const nameW = measureTextWidth(entity.name, 12.5);
  const dimText = `${rows.length}×${cols}`;
  const dimW = measureTextWidth(dimText, 10.5);
  const headerW = Math.max(118, 26 + nameW + 10 + dimW + 16);

  // Active row/col band geometry
  const rowStartCell = activeRow !== null ? layout.nodePositions[`${activeRow}_0`] : null;
  const rowEndCell = activeRow !== null ? layout.nodePositions[`${activeRow}_${cols - 1}`] : null;
  const colStartCell = activeCol !== null ? layout.nodePositions[`0_${activeCol}`] : null;
  const colEndCell = activeCol !== null ? layout.nodePositions[`${rows.length - 1}_${activeCol}`] : null;

  return (
    <g>
      {/* Container Header + Quick Switch to Graph */}
      <g
        transform={`translate(${layout.origin.x}, ${layout.origin.y})`}
        className="cursor-grab active:cursor-grabbing"
        onPointerDown={(e) => onStartContainerDrag(e, entity.id)}
        onMouseEnter={(e) =>
          onHover({
            screenX: e.clientX,
            screenY: e.clientY,
            title: entity.name,
            subtitle: `二维矩阵 / DP 表 (${rows.length} × ${cols})`,
            cppType: entity.cpp_type,
            addr: entity.addr,
            entityId: entity.id,
            currentKind: layout.kind,
            switchableKinds: ['matrix', 'graph'],
            fields: [
              { label: '维度', value: `${rows.length} 行 × ${cols} 列`, accent: true },
              { label: '作用域', value: entity.scope },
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
        <circle cx={14} cy={14} r={4} fill="var(--manim-violet)" />
        <text x={25} y={18} fill="var(--text-primary)" fontSize={12.5} fontWeight={700} className="font-mono-code">
          {entity.name}
        </text>
        <text
          x={25 + nameW + 8}
          y={18}
          fill="var(--text-muted)"
          fontSize={10.5}
          className="font-mono-code"
        >
          {dimText}
        </text>
      </g>

      {/* Quick Toggle Button: View as Graph */}
      <g
        transform={`translate(${layout.origin.x + headerW + 8}, ${layout.origin.y + 3})`}
        className="cursor-pointer"
        onClick={(e) => {
          e.stopPropagation();
          onSwitchView(entity.id, 'graph');
        }}
      >
        <rect
          width={68}
          height={22}
          rx={11}
          fill="var(--manim-violet-soft)"
          stroke="var(--manim-violet)"
          strokeWidth={1}
        />
        <text x={34} y={14.5} textAnchor="middle" fill="var(--manim-violet)" fontSize={10} fontWeight={600}>
          转为图视图
        </text>
      </g>

      {/* Subtle Active Row & Column Crosshair Guide Bands */}
      {rowStartCell && rowEndCell && (
        <rect
          x={rowStartCell.x - MATRIX_CELL_W / 2 - 2}
          y={rowStartCell.y - MATRIX_CELL_H / 2 - 1}
          width={rowEndCell.x - rowStartCell.x + MATRIX_CELL_W + 4}
          height={MATRIX_CELL_H + 2}
          rx={10}
          fill="var(--manim-blue-soft)"
          fillOpacity={0.35}
          stroke="var(--manim-blue)"
          strokeOpacity={0.28}
          strokeWidth={1}
          pointerEvents="none"
        />
      )}
      {colStartCell && colEndCell && (
        <rect
          x={colStartCell.x - MATRIX_CELL_W / 2 - 1}
          y={colStartCell.y - MATRIX_CELL_H / 2 - 2}
          width={MATRIX_CELL_W + 2}
          height={colEndCell.y - colStartCell.y + MATRIX_CELL_H + 4}
          rx={10}
          fill="var(--manim-cyan-soft)"
          fillOpacity={0.3}
          stroke="var(--manim-cyan)"
          strokeOpacity={0.28}
          strokeWidth={1}
          pointerEvents="none"
        />
      )}

      {/* Column Headers */}
      {Array.from({ length: cols }).map((_, c) => {
        const firstCell = layout.nodePositions[`0_${c}`];
        if (!firstCell) return null;
        const isActiveCol = activeCol === c;
        return (
          <g key={`col_${c}`} transform={`translate(${firstCell.x}, ${firstCell.y - MATRIX_CELL_H / 2 - 12})`}>
            {isActiveCol && (
              <rect
                x={-18}
                y={-9}
                width={36}
                height={17}
                rx={8.5}
                fill="var(--manim-cyan-soft)"
                stroke="var(--manim-cyan)"
                strokeWidth={1.2}
              />
            )}
            <text
              y={3.5}
              textAnchor="middle"
              fill={isActiveCol ? 'var(--manim-cyan)' : 'var(--text-muted)'}
              fontSize={10.5}
              fontWeight={isActiveCol ? 700 : 500}
              className="font-mono-code select-none"
            >
              {colCursor ? `${colCursor.name}=${c}` : `c=${c}`}
            </text>
          </g>
        );
      })}

      {/* Row Headers + Cells */}
      {rows.map((row, r) => {
        if (!Array.isArray(row)) return null;
        const firstInRow = layout.nodePositions[`${r}_0`];
        const isActiveRow = activeRow === r;
        return (
          <g key={`row_${r}`}>
            {firstInRow && (
              <g transform={`translate(${firstInRow.x - MATRIX_CELL_W / 2 - 24}, ${firstInRow.y})`}>
                {isActiveRow && (
                  <rect
                    x={-18}
                    y={-9}
                    width={36}
                    height={18}
                    rx={9}
                    fill="var(--manim-blue-soft)"
                    stroke="var(--manim-blue)"
                    strokeWidth={1.2}
                  />
                )}
                <text
                  y={3.8}
                  textAnchor="middle"
                  fill={isActiveRow ? 'var(--manim-blue)' : 'var(--text-muted)'}
                  fontSize={10.5}
                  fontWeight={isActiveRow ? 700 : 500}
                  className="font-mono-code select-none"
                >
                  {rowCursor ? `${rowCursor.name}=${r}` : `r=${r}`}
                </text>
              </g>
            )}
            {row.map((val, c) => {
              const key = `${r}_${c}`;
              const pos = layout.nodePositions[key];
              if (!pos) return null;
              const dragId = `${entity.id}::${key}`;
              const isDragging = draggingKey === dragId;
              const diff = updatedCells.get(key);
              const active = isAnimating && Boolean(diff);
              const isCrosshairFocus = activeRow === r && activeCol === c;

              const ratio = typeof val === 'number' && val > 0 ? Math.min(1, val / maxNum) : 0;
              const fill = active
                ? 'var(--manim-emerald-soft)'
                : isCrosshairFocus
                  ? 'var(--manim-gold-soft)'
                  : ratio > 0
                    ? `rgba(56, 189, 248, ${(0.06 + ratio * 0.16).toFixed(2)})`
                    : 'var(--cell-fill)';

              return (
                <g
                  key={`cell_${key}`}
                  transform={`translate(${pos.x}, ${pos.y})`}
                  className={`${isDragging ? 'svg-dragging' : 'svg-smooth-pos'} cursor-grab active:cursor-grabbing`}
                  onPointerDown={(e) => onStartNodeDrag(e, entity.id, key)}
                  onMouseEnter={(e) =>
                    onHover({
                      screenX: e.clientX,
                      screenY: e.clientY,
                      title: `${entity.name}[${r}][${c}]`,
                      subtitle: isCrosshairFocus ? '当前聚焦 DP 状态格' : '二维矩阵单元格',
                      cppType: entity.cpp_type,
                      fields: [
                        { label: '坐标 (r, c)', value: `(${r}, ${c})`, accent: true },
                        { label: '当前值', value: formatShortVal(val) },
                      ],
                      changeInfo: diff
                        ? { oldVal: formatShortVal(diff.old_value), newVal: formatShortVal(diff.new_value) }
                        : null,
                    })
                  }
                  onMouseLeave={() => onHover(null)}
                >
                  {active && (
                    <>
                      <rect
                        key={`mpulse1_${stepKey}_${key}`}
                        x={-MATRIX_CELL_W / 2 + 2}
                        y={-MATRIX_CELL_H / 2 + 2}
                        width={MATRIX_CELL_W - 4}
                        height={MATRIX_CELL_H - 4}
                        rx={8}
                        fill="none"
                        stroke="var(--manim-emerald)"
                        strokeWidth={2.6}
                        className="animate-pulse-ring"
                      />
                      <rect
                        key={`mpulse2_${stepKey}_${key}`}
                        x={-MATRIX_CELL_W / 2 + 2}
                        y={-MATRIX_CELL_H / 2 + 2}
                        width={MATRIX_CELL_W - 4}
                        height={MATRIX_CELL_H - 4}
                        rx={8}
                        fill="none"
                        stroke="var(--manim-emerald)"
                        strokeWidth={1.8}
                        className="animate-pulse-ring-delayed"
                      />
                    </>
                  )}
                  <rect
                    x={-MATRIX_CELL_W / 2 + 2}
                    y={-MATRIX_CELL_H / 2 + 2}
                    width={MATRIX_CELL_W - 4}
                    height={MATRIX_CELL_H - 4}
                    rx={8}
                    fill={fill}
                    stroke={active ? 'var(--manim-emerald)' : isCrosshairFocus ? 'var(--manim-gold)' : 'var(--cell-stroke)'}
                    strokeWidth={active ? 2.4 : isCrosshairFocus ? 2 : 1.15}
                    filter={active || isCrosshairFocus ? 'url(#manim-glow)' : undefined}
                  />
                  <text
                    x={0}
                    y={5}
                    textAnchor="middle"
                    fill={active ? 'var(--manim-emerald)' : 'var(--node-text)'}
                    fontSize={14}
                    fontWeight={700}
                    className="font-mono-code select-none"
                  >
                    {formatShortVal(val)}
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
