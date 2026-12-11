import type React from 'react';
import type {
  BrokenEdge,
  DataStructureKind,
  DiffEvent,
  ExecutionPhase,
  FlowZone,
  FocusRange,
  HoverInspectTarget,
  IndexCursor,
  VisualEntity,
} from '../../types/trace';
import type { EntityLayout } from '../../engine/layoutEngine';

export interface RendererCommonProps {
  entity: VisualEntity;
  layout: EntityLayout;
  diffs: DiffEvent[];
  cursors: IndexCursor[];
  zones?: FlowZone[];
  focusRange?: FocusRange | null;
  brokenEdges?: BrokenEdge[];
  phase: ExecutionPhase;
  animProgress: number; // 0..1 smooth Manim progress during canvas_animate
  stepKey: number;
  draggingKey: string | null;
  onStartContainerDrag: (e: React.PointerEvent, entityId: string) => void;
  onStartNodeDrag: (e: React.PointerEvent, entityId: string, nodeId: string) => void;
  onHover: (target: HoverInspectTarget | null) => void;
  onSwitchView: (entityId: string, newKind: DataStructureKind) => void;
}

export function formatShortVal(val: unknown): string {
  if (val === null || val === undefined) return '∅';
  if (typeof val === 'object') {
    const obj = val as Record<string, unknown>;
    if (obj.__ptr__) return String(obj.display ?? 'ptr');
    if (Array.isArray(val)) return `[${val.join(',')}]`;
    return JSON.stringify(val);
  }
  const s = String(val);
  return s.length > 9 ? s.slice(0, 8) + '…' : s;
}

export const CURSOR_PALETTE = [
  'var(--manim-gold)',
  'var(--manim-emerald)',
  'var(--manim-rose)',
  'var(--manim-violet)',
  'var(--manim-cyan)',
  'var(--manim-blue)',
];

export function pickCursorColor(name: string, idx: number): string {
  const low = name.toLowerCase();
  if (low === 'i' || low === 'low' || low === 'l' || low === 'slow') return 'var(--manim-blue)';
  if (low === 'j' || low === 'high' || low === 'r' || low === 'fast') return 'var(--manim-rose)';
  if (low === 'pivot' || low === 'mid' || low === 'u') return 'var(--manim-gold)';
  if (low === 'v' || low === 'k') return 'var(--manim-emerald)';
  return CURSOR_PALETTE[idx % CURSOR_PALETTE.length];
}
