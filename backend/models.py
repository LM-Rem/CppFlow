from __future__ import annotations
from typing import Any, Dict, List, Literal, Optional
from pydantic import BaseModel, Field


DataStructureKind = Literal[
    "scalar",
    "pointer",
    "array",
    "matrix",
    "stack",
    "queue",
    "linked_list",
    "doubly_linked_list",
    "binary_tree",
    "graph",
    "hash_map",
    "set",
    "struct",
]

FlowColor = Literal["blue", "gold", "emerald", "rose", "violet", "cyan"]


class TraceRequest(BaseModel):
    code: str = Field(..., min_length=1, max_length=65536)
    stdin: str = Field(default="", max_length=16384)
    max_steps: int = Field(default=600, ge=10, le=2000)
    cpp_standard: Literal["c++17", "c++20"] = Field(default="c++17")


class FieldValue(BaseModel):
    name: str
    type: str
    value: Any
    is_pointer: bool = False
    target_addr: Optional[str] = None


class HeapNode(BaseModel):
    addr: str
    type: str
    display_value: str
    fields: List[FieldValue] = Field(default_factory=list)
    pointers: Dict[str, Optional[str]] = Field(default_factory=dict)


class VariableSnapshot(BaseModel):
    name: str
    type: str
    kind: DataStructureKind
    addr: Optional[str] = None
    value: Any = None
    display_value: str = ""
    target_addr: Optional[str] = None
    elements: Optional[List[Any]] = None
    entries: Optional[List[Dict[str, Any]]] = None
    fields: Optional[List[FieldValue]] = None
    viz_hint: Optional[str] = None


class StackFrameSnapshot(BaseModel):
    id: str
    func: str
    line: int
    depth: int
    locals: List[VariableSnapshot] = Field(default_factory=list)


class VisualEntity(BaseModel):
    id: str
    name: str
    kind: DataStructureKind
    detected_kind: DataStructureKind
    cpp_type: str
    addr: Optional[str] = None
    scope: str = "main"
    data: Dict[str, Any] = Field(default_factory=dict)
    viz_hint: Optional[str] = None


class FlowVarRole(BaseModel):
    name: str
    label: str
    color: FlowColor = "blue"
    desc: str = ""
    value: Optional[str] = None
    prev_value: Optional[str] = None
    status: Literal["active", "changed", "dimmed", "uninitialized"] = "active"


class FlowZone(BaseModel):
    id: str
    entity_name: str
    entity_id: Optional[str] = None
    start: int
    end: int
    label: str
    color: FlowColor = "blue"
    style: Literal["band", "bracket"] = "band"


class FlowConditionResult(BaseModel):
    expr: str
    evaluated_expr: str
    question: str = ""
    result: bool
    verdict_text: str
    lhs_ref: Optional[Dict[str, Any]] = None
    rhs_ref: Optional[Dict[str, Any]] = None


class FlowTransfer(BaseModel):
    sources: List[Dict[str, Any]] = Field(default_factory=list)
    target: Dict[str, Any] = Field(default_factory=dict)
    label: str = ""
    color: FlowColor = "gold"


class FlowMeta(BaseModel):
    title: str = ""
    summary: str = ""
    phases: List[str] = Field(default_factory=list)
    var_roles: Dict[str, Dict[str, str]] = Field(default_factory=dict)


class DiffEvent(BaseModel):
    kind: Literal[
        "CREATE_VAR",
        "SET_VALUE",
        "ARRAY_SET",
        "ARRAY_SWAP",
        "ARRAY_PUSH",
        "ARRAY_POP",
        "MATRIX_SET",
        "STACK_PUSH",
        "STACK_POP",
        "QUEUE_ENQUEUE",
        "QUEUE_DEQUEUE",
        "MAP_SET",
        "MAP_ERASE",
        "NODE_CREATE",
        "NODE_UPDATE",
        "POINTER_REWIRE",
        "CURSOR_MOVE",
        "COMPARE",
        "CALL_FUNC",
        "RETURN_FUNC",
        "STDOUT",
    ]
    entity_id: Optional[str] = None
    target_id: Optional[str] = None
    from_ref: Optional[str] = None
    to_ref: Optional[str] = None
    index: Optional[int] = None
    index2: Optional[int] = None
    row: Optional[int] = None
    col: Optional[int] = None
    key: Optional[str] = None
    field: Optional[str] = None
    old_value: Optional[Any] = None
    new_value: Optional[Any] = None
    label: str = ""


class TraceStep(BaseModel):
    step: int
    line: int
    prev_line: Optional[int] = None
    next_line: Optional[int] = None
    func: str
    event: Literal["line", "call", "return", "exit"] = "line"
    narration: str = ""
    phase: Optional[str] = None
    stdout: str = ""
    stdout_delta: str = ""
    frames: List[StackFrameSnapshot] = Field(default_factory=list)
    heap: Dict[str, HeapNode] = Field(default_factory=dict)
    entities: List[VisualEntity] = Field(default_factory=list)
    cursors: List[Dict[str, Any]] = Field(default_factory=list)
    diffs: List[DiffEvent] = Field(default_factory=list)
    # StorySpec (@flow) semantic teaching layers
    role_cards: List[FlowVarRole] = Field(default_factory=list)
    zones: List[FlowZone] = Field(default_factory=list)
    condition: Optional[FlowConditionResult] = None
    transfers: List[FlowTransfer] = Field(default_factory=list)
    focus_range: Optional[Dict[str, Any]] = None
    broken_edges: List[Dict[str, Any]] = Field(default_factory=list)


class TraceResponse(BaseModel):
    ok: bool
    error_type: Optional[Literal["compile", "runtime", "timeout", "security", "internal"]] = None
    error: Optional[str] = None
    compile_warnings: str = ""
    truncated: bool = False
    total_steps: int = 0
    stdout: str = ""
    viz_hints: Dict[str, str] = Field(default_factory=dict)
    flow_meta: FlowMeta = Field(default_factory=FlowMeta)
    steps: List[TraceStep] = Field(default_factory=list)


class PresetItem(BaseModel):
    id: str
    title: str
    category: str
    description: str
    tags: List[str]
    code: str
    stdin: str = ""
