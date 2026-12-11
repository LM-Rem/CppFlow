import React from 'react';
import { measureTextWidth } from '../../engine/labelPlacer';
import { formatShortVal, type RendererCommonProps } from './types';

interface MapEntry {
  key: unknown;
  key_display?: string;
  value: unknown;
  value_display?: string;
}

export const HashMapRenderer: React.FC<RendererCommonProps> = ({
  entity,
  layout,
  diffs,
  phase,
  stepKey,
  draggingKey,
  onStartContainerDrag,
  onStartNodeDrag,
  onHover,
}) => {
  const entries = (entity.data.entries as MapEntry[]) || [];
  const isAnimating = phase === 'canvas_animate';
  const updatedKeys = new Set(
    diffs
      .filter((d) => d.entity_id === entity.id && d.kind === 'MAP_SET' && d.key != null)
      .map((d) => String(d.key))
  );

  const nameW = measureTextWidth(entity.name, 12.5);
  const mapMeta = `Map (${entries.length})`;
  const mapHeaderW = Math.max(132, 26 + nameW + 10 + measureTextWidth(mapMeta, 10.5) + 14);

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
            title: `${entity.name} (哈希表 / Map)`,
            subtitle: `共 ${entries.length} 组键值对`,
            cppType: entity.cpp_type,
            addr: entity.addr,
            fields: [
              { label: '条目数 size()', value: String(entries.length), accent: true },
              { label: '作用域', value: entity.scope },
            ],
          })
        }
        onMouseLeave={() => onHover(null)}
      >
        <rect width={mapHeaderW} height={28} rx={14} fill="var(--bg-surface-solid)" stroke="var(--border-strong)" />
        <circle cx={14} cy={14} r={4} fill="var(--manim-violet)" />
        <text x={25} y={18} fill="var(--text-primary)" fontSize={12.5} fontWeight={700} className="font-mono-code">
          {entity.name}
        </text>
        <text x={25 + nameW + 8} y={18} fill="var(--text-muted)" fontSize={10.5} className="font-mono-code">
          {mapMeta}
        </text>
      </g>

      {/* Outer Frame */}
      <rect
        x={layout.origin.x}
        y={layout.origin.y + 34}
        width={layout.width}
        height={Math.max(76, layout.height - 34)}
        rx={14}
        fill="var(--bg-surface-solid)"
        fillOpacity={0.45}
        stroke="var(--border-subtle)"
      />

      {entries.length === 0 && (
        <text
          x={layout.origin.x + layout.width / 2}
          y={layout.origin.y + 76}
          textAnchor="middle"
          fill="var(--text-muted)"
          fontSize={11.5}
          className="font-mono-code"
        >
          {'{ empty map }'}
        </text>
      )}

      {entries.map((entry) => {
        const kStr = String(entry.key);
        const pos = layout.nodePositions[kStr];
        if (!pos) return null;
        const isUpdated = isAnimating && updatedKeys.has(kStr);
        const dragId = `${entity.id}::${kStr}`;
        const isDragging = draggingKey === dragId;

        return (
          <g
            key={`map_${entity.id}_${kStr}`}
            transform={`translate(${pos.x}, ${pos.y})`}
            className={`${isDragging ? 'svg-dragging' : 'svg-smooth-pos'} cursor-grab active:cursor-grabbing`}
            onPointerDown={(e) => onStartNodeDrag(e, entity.id, kStr)}
            onMouseEnter={(e) =>
              onHover({
                screenX: e.clientX,
                screenY: e.clientY,
                title: `${entity.name}[${entry.key_display ?? kStr}]`,
                subtitle: '哈希表键值对',
                cppType: entity.cpp_type,
                fields: [
                  { label: 'Key', value: String(entry.key_display ?? entry.key), accent: true },
                  { label: 'Value', value: String(entry.value_display ?? entry.value) },
                ],
              })
            }
            onMouseLeave={() => onHover(null)}
          >
            <g className={isUpdated ? 'animate-manim-bloom' : ''} key={isUpdated ? `mp_${stepKey}_${kStr}` : undefined}>
              {/* Key Pill */}
              <rect
                x={-124}
                y={-15}
                width={94}
                height={30}
                rx={8}
                fill={isUpdated ? 'var(--manim-violet-soft)' : 'var(--cell-fill)'}
                stroke={isUpdated ? 'var(--manim-violet)' : 'var(--cell-stroke)'}
                strokeWidth={isUpdated ? 2 : 1.2}
              />
              <text x={-77} y={4.5} textAnchor="middle" fill="var(--manim-violet)" fontSize={13} fontWeight={700} className="font-mono-code select-none">
                {formatShortVal(entry.key_display ?? entry.key)}
              </text>

              {/* Glowing Mapping Arrow */}
              <line
                x1={-24}
                y1={0}
                x2={20}
                y2={0}
                stroke={isUpdated ? 'var(--manim-gold)' : 'var(--edge-stroke)'}
                strokeWidth={isUpdated ? 2.4 : 1.5}
                markerEnd={isUpdated ? 'url(#arrow-gold)' : 'url(#arrow-muted)'}
                className={isUpdated ? 'animate-manim-draw' : ''}
              />

              {/* Value Pill + Pulse Ring on Insert/Update */}
              {isUpdated && (
                <rect
                  key={`mpulse_${stepKey}_${kStr}`}
                  x={28}
                  y={-15}
                  width={96}
                  height={30}
                  rx={8}
                  fill="none"
                  stroke="var(--manim-emerald)"
                  strokeWidth={2.5}
                  className="animate-pulse-ring"
                />
              )}
              <rect
                x={28}
                y={-15}
                width={96}
                height={30}
                rx={8}
                fill={isUpdated ? 'var(--manim-emerald-soft)' : 'var(--cell-fill)'}
                stroke={isUpdated ? 'var(--manim-emerald)' : 'var(--cell-stroke)'}
                strokeWidth={isUpdated ? 2 : 1.2}
                filter={isUpdated ? 'url(#manim-glow)' : undefined}
              />
              <text x={76} y={4.5} textAnchor="middle" fill="var(--node-text)" fontSize={13.5} fontWeight={700} className="font-mono-code select-none">
                {formatShortVal(entry.value_display ?? entry.value)}
              </text>
            </g>
          </g>
        );
      })}
    </g>
  );
};
