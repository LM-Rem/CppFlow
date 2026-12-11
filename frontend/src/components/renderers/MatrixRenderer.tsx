import React from 'react';
import { MATRIX_CELL_H, MATRIX_CELL_W } from '../../engine/layoutEngine';
import { formatShortVal, type RendererCommonProps } from './types';

export const MatrixRenderer: React.FC<RendererCommonProps> = ({
  entity,
  layout,
  diffs,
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
          width={Math.max(152, entity.name.length * 10 + 100)}
          height={28}
          rx={14}
          fill="var(--bg-surface-solid)"
          stroke="var(--border-strong)"
          strokeWidth={1}
        />
        <circle cx={14} cy={14} r={4} fill="var(--manim-violet)" />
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
          {rows.length}×{cols}
        </text>
      </g>

      {/* Quick Toggle Button: View as Graph */}
      <g
        transform={`translate(${layout.origin.x + Math.max(160, entity.name.length * 10 + 108)}, ${layout.origin.y + 3})`}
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

      {/* Column Headers */}
      {Array.from({ length: cols }).map((_, c) => {
        const firstCell = layout.nodePositions[`0_${c}`];
        if (!firstCell) return null;
        return (
          <text
            key={`col_${c}`}
            x={firstCell.x}
            y={firstCell.y - MATRIX_CELL_H / 2 - 8}
            textAnchor="middle"
            fill="var(--text-muted)"
            fontSize={10.5}
            className="font-mono-code select-none"
          >
            c={c}
          </text>
        );
      })}

      {/* Row Headers + Cells */}
      {rows.map((row, r) => {
        if (!Array.isArray(row)) return null;
        const firstInRow = layout.nodePositions[`${r}_0`];
        return (
          <g key={`row_${r}`}>
            {firstInRow && (
              <text
                x={firstInRow.x - MATRIX_CELL_W / 2 - 12}
                y={firstInRow.y + 4}
                textAnchor="end"
                fill="var(--text-muted)"
                fontSize={10.5}
                className="font-mono-code select-none"
              >
                r={r}
              </text>
            )}
            {row.map((val, c) => {
              const key = `${r}_${c}`;
              const pos = layout.nodePositions[key];
              if (!pos) return null;
              const dragId = `${entity.id}::${key}`;
              const isDragging = draggingKey === dragId;
              const diff = updatedCells.get(key);
              const active = isAnimating && Boolean(diff);

              const ratio = typeof val === 'number' && val > 0 ? Math.min(1, val / maxNum) : 0;
              const fill = active
                ? 'var(--manim-emerald-soft)'
                : ratio > 0
                  ? `rgba(56, 189, 248, ${(0.05 + ratio * 0.14).toFixed(2)})`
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
                      subtitle: '二维矩阵单元格',
                      cppType: entity.cpp_type,
                      fields: [
                        { label: '坐标 (r, c)', value: `(${r}, ${c})`, accent: true },
                        { label: '当前值', value: String(val) },
                      ],
                      changeInfo: diff
                        ? { oldVal: String(diff.old_value ?? ''), newVal: String(diff.new_value ?? '') }
                        : null,
                    })
                  }
                  onMouseLeave={() => onHover(null)}
                >
                  {active && (
                    <rect
                      key={`mpulse_${stepKey}_${key}`}
                      x={-MATRIX_CELL_W / 2 + 2}
                      y={-MATRIX_CELL_H / 2 + 2}
                      width={MATRIX_CELL_W - 4}
                      height={MATRIX_CELL_H - 4}
                      rx={8}
                      fill="none"
                      stroke="var(--manim-emerald)"
                      strokeWidth={2.5}
                      className="animate-pulse-ring"
                    />
                  )}
                  <rect
                    x={-MATRIX_CELL_W / 2 + 2}
                    y={-MATRIX_CELL_H / 2 + 2}
                    width={MATRIX_CELL_W - 4}
                    height={MATRIX_CELL_H - 4}
                    rx={8}
                    fill={fill}
                    stroke={active ? 'var(--manim-emerald)' : 'var(--cell-stroke)'}
                    strokeWidth={active ? 2.2 : 1.15}
                    filter={active ? 'url(#manim-glow)' : undefined}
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
