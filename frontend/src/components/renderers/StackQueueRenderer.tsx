import React from 'react';
import { measureTextWidth } from '../../engine/labelPlacer';
import { formatShortVal, type RendererCommonProps } from './types';

export const StackQueueRenderer: React.FC<RendererCommonProps> = ({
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
  const elements = (entity.data.elements as unknown[]) || [];
  const isStack = layout.kind === 'stack';
  const isAnimating = phase === 'canvas_animate';

  const entityDiffs = diffs.filter((d) => d.entity_id === entity.id);
  const pushedDiff = entityDiffs.find((d) => d.kind === 'STACK_PUSH' || d.kind === 'QUEUE_ENQUEUE');
  const poppedDiff = entityDiffs.find((d) => d.kind === 'STACK_POP' || d.kind === 'QUEUE_DEQUEUE');

  const nameW = measureTextWidth(entity.name, 12.5);

  if (isStack) {
    const chamberW = 124;
    const chamberX = layout.origin.x + (layout.width - chamberW) / 2;
    const chamberTopY = layout.origin.y + 42;
    const chamberBottomY = layout.origin.y + layout.height - 14;
    const metaStr = `Stack (${elements.length})`;
    const headerW = Math.max(126, 26 + nameW + 10 + measureTextWidth(metaStr, 10.5) + 14);

    return (
      <g>
        {/* Header */}
        <g
          transform={`translate(${layout.origin.x}, ${layout.origin.y})`}
          className="cursor-grab active:cursor-grabbing"
          onPointerDown={(e) => onStartContainerDrag(e, entity.id)}
          onMouseEnter={(e) =>
            onHover({
              screenX: e.clientX,
              screenY: e.clientY,
              title: `${entity.name} (栈 Stack)`,
              subtitle: `LIFO 后进先出 · 共 ${elements.length} 项`,
              cppType: entity.cpp_type,
              addr: entity.addr,
              fields: [
                { label: '大小 size()', value: String(elements.length), accent: true },
                { label: '栈顶 top()', value: elements.length ? formatShortVal(elements[elements.length - 1]) : '空栈' },
              ],
            })
          }
          onMouseLeave={() => onHover(null)}
        >
          <rect width={headerW} height={28} rx={14} fill="var(--bg-surface-solid)" stroke="var(--border-strong)" />
          <circle cx={14} cy={14} r={4} fill="var(--manim-rose)" />
          <text x={25} y={18} fill="var(--text-primary)" fontSize={12.5} fontWeight={700} className="font-mono-code">
            {entity.name}
          </text>
          <text x={25 + nameW + 8} y={18} fill="var(--text-muted)" fontSize={10.5} className="font-mono-code">
            {metaStr}
          </text>
        </g>

        {/* Open-Top U-Shaped Glass Chamber */}
        <path
          d={`M ${chamberX} ${chamberTopY} L ${chamberX} ${chamberBottomY} Q ${chamberX} ${chamberBottomY + 8} ${chamberX + 8} ${chamberBottomY + 8} L ${chamberX + chamberW - 8} ${chamberBottomY + 8} Q ${chamberX + chamberW} ${chamberBottomY + 8} ${chamberX + chamberW} ${chamberBottomY} L ${chamberX + chamberW} ${chamberTopY}`}
          fill="var(--bg-surface-solid)"
          fillOpacity={0.38}
          stroke="var(--border-strong)"
          strokeWidth={2}
        />

        {elements.length === 0 && (
          <text
            x={layout.origin.x + layout.width / 2}
            y={(chamberTopY + chamberBottomY) / 2 + 4}
            textAnchor="middle"
            fill="var(--text-muted)"
            fontSize={11.5}
            className="font-mono-code"
          >
            empty
          </text>
        )}

        {/* Stack Items with Kinetic Drop-In Push */}
        {elements.map((val, i) => {
          const pos = layout.nodePositions[String(i)];
          if (!pos) return null;
          const isTop = i === elements.length - 1;
          const isNew = isAnimating && Boolean(pushedDiff) && isTop;
          const dragId = `${entity.id}::${i}`;
          const isDragging = draggingKey === dragId;

          return (
            <g
              key={`st_${entity.id}_${i}`}
              transform={`translate(${pos.x}, ${pos.y})`}
              className={`${isDragging ? 'svg-dragging' : 'svg-smooth-pos'} cursor-grab active:cursor-grabbing`}
              onPointerDown={(e) => onStartNodeDrag(e, entity.id, String(i))}
              onMouseEnter={(e) =>
                onHover({
                  screenX: e.clientX,
                  screenY: e.clientY,
                  title: `${entity.name}[${i}]${isTop ? ' (TOP)' : ''}`,
                  subtitle: '栈元素',
                  cppType: entity.cpp_type,
                  fields: [
                    { label: '值', value: formatShortVal(val), accent: true },
                    { label: '层级', value: isTop ? '栈顶 TOP' : `距栈底 ${i}` },
                  ],
                })
              }
              onMouseLeave={() => onHover(null)}
            >
              <g key={isNew ? `stpush_${stepKey}_${i}` : undefined} className={isNew ? 'animate-stack-push' : ''}>
                <rect
                  x={-52}
                  y={-18}
                  width={104}
                  height={36}
                  rx={9}
                  fill={isNew ? 'var(--manim-emerald-soft)' : isTop ? 'var(--manim-rose-soft)' : 'var(--cell-fill)'}
                  stroke={isNew ? 'var(--manim-emerald)' : isTop ? 'var(--manim-rose)' : 'var(--cell-stroke)'}
                  strokeWidth={isTop || isNew ? 2.2 : 1.2}
                  filter={isNew ? 'url(#manim-glow)' : undefined}
                />
                <text y={5} textAnchor="middle" fill="var(--node-text)" fontSize={14.5} fontWeight={700} className="font-mono-code select-none">
                  {formatShortVal(val)}
                </text>
                {isTop && (
                  <text x={62} y={4} fill="var(--manim-rose)" fontSize={10} fontWeight={700} className="font-mono-code">
                    ← TOP
                  </text>
                )}
              </g>
            </g>
          );
        })}

        {/* Kinetic Rising Pop Ghost Indicator */}
        {isAnimating && poppedDiff && (
          <g
            key={`popghost_${stepKey}`}
            transform={`translate(${layout.origin.x + layout.width / 2}, ${chamberTopY - 8})`}
            pointerEvents="none"
          >
            <g className="animate-stack-pop">
              <rect
                x={-42}
                y={-14}
                width={84}
                height={26}
                rx={13}
                fill="var(--manim-rose-soft)"
                stroke="var(--manim-rose)"
                strokeWidth={1.6}
                strokeDasharray="3 2"
                filter="url(#manim-glow)"
              />
              <text y={3} textAnchor="middle" fill="var(--manim-rose)" fontSize={11.5} fontWeight={700} className="font-mono-code">
                ↑ {formatShortVal(poppedDiff.old_value)}
              </text>
            </g>
          </g>
        )}
      </g>
    );
  }

  // Horizontal Queue Lane
  const laneX = layout.origin.x + 12;
  const laneY = layout.origin.y + 38;
  const laneW = layout.width - 24;
  const laneH = 48;
  const qMeta = `Queue (${elements.length})`;
  const qHeaderW = Math.max(132, 26 + nameW + 10 + measureTextWidth(qMeta, 10.5) + 14);

  return (
    <g>
      <g
        transform={`translate(${layout.origin.x}, ${layout.origin.y})`}
        className="cursor-grab active:cursor-grabbing"
        onPointerDown={(e) => onStartContainerDrag(e, entity.id)}
        onMouseEnter={(e) =>
          onHover({
            screenX: e.clientX,
            screenY: e.clientY,
            title: `${entity.name} (队列 Queue)`,
            subtitle: `FIFO 先进先出 · 共 ${elements.length} 项`,
            cppType: entity.cpp_type,
            addr: entity.addr,
            fields: [
              { label: '长度 size()', value: String(elements.length), accent: true },
              { label: '队首 front()', value: elements.length ? formatShortVal(elements[0]) : '空队列' },
            ],
          })
        }
        onMouseLeave={() => onHover(null)}
      >
        <rect width={qHeaderW} height={28} rx={14} fill="var(--bg-surface-solid)" stroke="var(--border-strong)" />
        <circle cx={14} cy={14} r={4} fill="var(--manim-emerald)" />
        <text x={25} y={18} fill="var(--text-primary)" fontSize={12.5} fontWeight={700} className="font-mono-code">
          {entity.name}
        </text>
        <text x={25 + nameW + 8} y={18} fill="var(--text-muted)" fontSize={10.5} className="font-mono-code">
          {qMeta}
        </text>
      </g>

      {/* Open Horizontal Queue Channel */}
      <rect
        x={laneX}
        y={laneY}
        width={laneW}
        height={laneH}
        rx={8}
        fill="var(--bg-surface-solid)"
        fillOpacity={0.26}
      />
      <line x1={laneX} y1={laneY} x2={laneX + laneW} y2={laneY} stroke="var(--border-strong)" strokeWidth={2} />
      <line x1={laneX} y1={laneY + laneH} x2={laneX + laneW} y2={laneY + laneH} stroke="var(--border-strong)" strokeWidth={2} />
      <text x={laneX + 4} y={laneY + laneH + 15} fill="var(--manim-cyan)" fontSize={9.5} fontWeight={700} className="font-mono-code">
        ← FRONT (出队)
      </text>
      <text x={laneX + laneW - 4} y={laneY + laneH + 15} textAnchor="end" fill="var(--manim-emerald)" fontSize={9.5} fontWeight={700} className="font-mono-code">
        REAR (入队) ←
      </text>

      {elements.length === 0 && (
        <text x={laneX + laneW / 2} y={laneY + 28} textAnchor="middle" fill="var(--text-muted)" fontSize={11.5} className="font-mono-code">
          empty queue
        </text>
      )}

      {elements.map((val, i) => {
        const pos = layout.nodePositions[String(i)];
        if (!pos) return null;
        const isFront = i === 0;
        const isRear = i === elements.length - 1;
        const isEnqueued = isAnimating && Boolean(pushedDiff) && isRear;
        const dragId = `${entity.id}::${i}`;
        const isDragging = draggingKey === dragId;

        return (
          <g
            key={`q_${entity.id}_${i}`}
            transform={`translate(${pos.x}, ${pos.y})`}
            className={`${isDragging ? 'svg-dragging' : 'svg-smooth-pos'} cursor-grab active:cursor-grabbing`}
            onPointerDown={(e) => onStartNodeDrag(e, entity.id, String(i))}
            onMouseEnter={(e) =>
              onHover({
                screenX: e.clientX,
                screenY: e.clientY,
                title: `${entity.name}[${i}]`,
                subtitle: isFront ? '队首元素 FRONT' : isRear ? '队尾元素 REAR' : '队列元素',
                cppType: entity.cpp_type,
                fields: [{ label: '值', value: formatShortVal(val), accent: true }],
              })
            }
            onMouseLeave={() => onHover(null)}
          >
            <g key={isEnqueued ? `qenq_${stepKey}_${i}` : undefined} className={isEnqueued ? 'animate-queue-in' : ''}>
              <rect
                x={-26}
                y={-18}
                width={52}
                height={36}
                rx={9}
                fill={isEnqueued ? 'var(--manim-emerald-soft)' : isFront ? 'var(--manim-blue-soft)' : 'var(--cell-fill)'}
                stroke={isEnqueued ? 'var(--manim-emerald)' : isFront ? 'var(--manim-cyan)' : 'var(--cell-stroke)'}
                strokeWidth={isFront || isEnqueued ? 2.2 : 1.2}
                filter={isEnqueued ? 'url(#manim-glow)' : undefined}
              />
              <text y={5} textAnchor="middle" fill="var(--node-text)" fontSize={14} fontWeight={700} className="font-mono-code select-none">
                {formatShortVal(val)}
              </text>
            </g>
          </g>
        );
      })}

      {/* Kinetic Sliding Dequeue Ghost Indicator */}
      {isAnimating && poppedDiff && (
        <g key={`deqghost_${stepKey}`} transform={`translate(${laneX - 24}, ${laneY + laneH / 2})`} pointerEvents="none">
          <g className="animate-queue-out">
            <rect
              x={-28}
              y={-14}
              width={56}
              height={28}
              rx={14}
              fill="var(--manim-gold-soft)"
              stroke="var(--manim-gold)"
              strokeWidth={1.6}
              strokeDasharray="3 2"
              filter="url(#manim-glow)"
            />
            <text y={4} textAnchor="middle" fill="var(--manim-gold)" fontSize={11.5} fontWeight={700} className="font-mono-code">
              ← {formatShortVal(poppedDiff.old_value)}
            </text>
          </g>
        </g>
      )}
    </g>
  );
};
