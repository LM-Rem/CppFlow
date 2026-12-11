export type DataStructureKind =
  | 'scalar'
  | 'pointer'
  | 'array'
  | 'matrix'
  | 'stack'
  | 'queue'
  | 'linked_list'
  | 'doubly_linked_list'
  | 'binary_tree'
  | 'graph'
  | 'hash_map'
  | 'set'
  | 'struct';

export type FlowColor = 'blue' | 'gold' | 'emerald' | 'rose' | 'violet' | 'cyan';

export function flowColorVar(color?: string | null): { solid: string; soft: string } {
  switch (color) {
    case 'gold':
      return { solid: 'var(--manim-gold)', soft: 'var(--manim-gold-soft)' };
    case 'emerald':
      return { solid: 'var(--manim-emerald)', soft: 'var(--manim-emerald-soft)' };
    case 'rose':
      return { solid: 'var(--manim-rose)', soft: 'var(--manim-rose-soft)' };
    case 'violet':
      return { solid: 'var(--manim-violet)', soft: 'var(--manim-violet-soft)' };
    case 'cyan':
      return { solid: 'var(--manim-cyan)', soft: 'var(--manim-cyan-soft)' };
    default:
      return { solid: 'var(--manim-blue)', soft: 'var(--manim-blue-soft)' };
  }
}

export interface FieldValue {
  name: string;
  type: string;
  value: unknown;
  is_pointer: boolean;
  target_addr?: string | null;
}

export interface HeapNode {
  addr: string;
  type: string;
  display_value: string;
  fields: FieldValue[];
  pointers: Record<string, string | null>;
}

export interface VariableSnapshot {
  name: string;
  type: string;
  kind: DataStructureKind;
  addr?: string | null;
  value?: unknown;
  display_value: string;
  target_addr?: string | null;
  elements?: unknown[] | null;
  entries?: Array<{
    key: unknown;
    key_display?: string;
    value: unknown;
    value_display?: string;
  }> | null;
  fields?: FieldValue[] | null;
  viz_hint?: string | null;
}

export interface StackFrameSnapshot {
  id: string;
  func: string;
  line: number;
  depth: number;
  locals: VariableSnapshot[];
}

export interface VisualEntity {
  id: string;
  name: string;
  kind: DataStructureKind;
  detected_kind: DataStructureKind;
  cpp_type: string;
  addr?: string | null;
  scope: string;
  data: Record<string, unknown>;
  viz_hint?: string | null;
}

export interface IndexCursor {
  name: string;
  value: number;
  entity_id: string;
  target_kind: 'array' | 'graph' | 'matrix_row' | 'matrix_col';
  scope: string;
  role_label?: string;
  color?: FlowColor | '';
  desc?: string;
}

export interface FlowVarRole {
  name: string;
  label: string;
  color: FlowColor;
  desc: string;
  value?: string | null;
  prev_value?: string | null;
  status: 'active' | 'changed' | 'dimmed' | 'uninitialized';
}

export interface FlowZone {
  id: string;
  entity_name: string;
  entity_id?: string | null;
  start: number;
  end: number;
  label: string;
  color: FlowColor;
  style: 'band' | 'bracket';
}

export interface VisualRefAnchor {
  kind: 'array_cell' | 'matrix_cell' | 'heap_node' | 'graph_node' | 'map_entry' | 'scalar';
  entity_id?: string;
  node_id?: string;
  index?: number;
  row?: number;
  col?: number;
  label?: string;
  value?: unknown;
}

export interface FlowConditionResult {
  expr: string;
  evaluated_expr: string;
  question: string;
  result: boolean;
  verdict_text: string;
  lhs_ref?: VisualRefAnchor | null;
  rhs_ref?: VisualRefAnchor | null;
}

export interface FlowTransfer {
  sources: VisualRefAnchor[];
  target: VisualRefAnchor;
  label: string;
  color: FlowColor;
}

export interface BrokenEdge {
  entity_id?: string | null;
  from: string;
  to: string;
  label: string;
}

export interface FocusRange {
  entity_id: string;
  start: number;
  end: number;
}

export interface FlowMeta {
  title: string;
  summary: string;
  phases: string[];
  var_roles: Record<string, Record<string, string>>;
}

export type DiffEventKind =
  | 'CREATE_VAR'
  | 'SET_VALUE'
  | 'ARRAY_SET'
  | 'ARRAY_SWAP'
  | 'ARRAY_PUSH'
  | 'ARRAY_POP'
  | 'MATRIX_SET'
  | 'STACK_PUSH'
  | 'STACK_POP'
  | 'QUEUE_ENQUEUE'
  | 'QUEUE_DEQUEUE'
  | 'MAP_SET'
  | 'MAP_ERASE'
  | 'NODE_CREATE'
  | 'NODE_UPDATE'
  | 'POINTER_REWIRE'
  | 'CURSOR_MOVE'
  | 'COMPARE'
  | 'CALL_FUNC'
  | 'RETURN_FUNC'
  | 'STDOUT';

export interface DiffEvent {
  kind: DiffEventKind;
  entity_id?: string | null;
  target_id?: string | null;
  from_ref?: string | null;
  to_ref?: string | null;
  index?: number | null;
  index2?: number | null;
  row?: number | null;
  col?: number | null;
  key?: string | null;
  field?: string | null;
  old_value?: unknown;
  new_value?: unknown;
  label: string;
}

export interface TraceStep {
  step: number;
  line: number;
  prev_line?: number | null;
  next_line?: number | null;
  func: string;
  event: 'line' | 'call' | 'return' | 'exit';
  narration: string;
  phase?: string | null;
  stdout: string;
  stdout_delta: string;
  frames: StackFrameSnapshot[];
  heap: Record<string, HeapNode>;
  entities: VisualEntity[];
  cursors: IndexCursor[];
  diffs: DiffEvent[];
  role_cards: FlowVarRole[];
  zones: FlowZone[];
  condition?: FlowConditionResult | null;
  transfers: FlowTransfer[];
  focus_range?: FocusRange | null;
  broken_edges: BrokenEdge[];
}

export interface TraceResponse {
  ok: boolean;
  error_type?: 'compile' | 'runtime' | 'timeout' | 'security' | 'internal' | null;
  error?: string | null;
  compile_warnings: string;
  truncated: boolean;
  total_steps: number;
  stdout: string;
  viz_hints: Record<string, string>;
  flow_meta: FlowMeta;
  steps: TraceStep[];
}

export interface PresetItem {
  id: string;
  title: string;
  category: string;
  description: string;
  tags: string[];
  code: string;
  stdin: string;
}

export type ExecutionPhase = 'idle' | 'code_glide' | 'canvas_animate';
export type ArrayDisplayMode = 'cards' | 'bars';

export interface Point {
  x: number;
  y: number;
}

export interface HoverInspectTarget {
  screenX: number;
  screenY: number;
  title: string;
  subtitle: string;
  cppType: string;
  addr?: string | null;
  entityId?: string;
  currentKind?: DataStructureKind;
  switchableKinds?: DataStructureKind[];
  fields: Array<{ label: string; value: string; accent?: boolean }>;
  changeInfo?: { oldVal: string; newVal: string } | null;
}
