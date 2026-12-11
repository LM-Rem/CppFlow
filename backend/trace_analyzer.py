from __future__ import annotations
import re
from typing import Any, Dict, List, Optional, Set, Tuple

from flow_spec import (
    build_persistent_role_roster,
    build_runtime_env,
    evaluate_condition_step,
    evaluate_focus,
    evaluate_transfers,
    evaluate_zones,
    interpolate_template,
    parse_flow_directives,
    snapshot_role_cards,
)

VIZ_HINT_RE = re.compile(
    r"//\s*@viz\s+(graph|tree|binary_tree|linked_list|doubly_linked_list|array|matrix|stack|queue|hash_map|set)(?:\s+([A-Za-z_][A-Za-z0-9_]*))?",
    re.IGNORECASE,
)

VALID_HINT_MAP = {
    "graph": "graph",
    "tree": "binary_tree",
    "binary_tree": "binary_tree",
    "linked_list": "linked_list",
    "doubly_linked_list": "doubly_linked_list",
    "array": "array",
    "matrix": "matrix",
    "stack": "stack",
    "queue": "queue",
    "hash_map": "hash_map",
    "set": "set",
}

CURSOR_NAME_HINTS = {
    "i", "j", "k", "l", "r", "c", "row", "col", "left", "right", "mid", "low", "high",
    "lo", "hi", "pivot", "pivotIdx", "p", "q", "idx", "pos", "slow",
    "fast", "start", "end", "front", "rear", "top", "u", "v", "cur", "curr",
}

GRAPH_VAR_NAMES = {"adj", "graph", "g", "edges", "neighbors", "nbrs", "adjlist", "adjmatrix"}
MATRIX_VAR_NAMES = {"dp", "grid", "mat", "matrix", "board", "table", "memo", "dist"}


def parse_viz_hints(code: str) -> Dict[str, str]:
    """
    Parse `//@viz <kind> [varName]` comments from C++ source.
    Supports both:
      vector<vector<int>> adj; //@viz graph
    and:
      //@viz graph adj
      vector<vector<int>> adj;
    """
    hints: Dict[str, str] = {}
    lines = code.splitlines()
    pending_kind: Optional[str] = None

    for line in lines:
        m = VIZ_HINT_RE.search(line)
        if m:
            raw_kind = m.group(1).lower()
            norm_kind = VALID_HINT_MAP.get(raw_kind)
            explicit_var = m.group(2)
            if explicit_var and norm_kind:
                hints[explicit_var] = norm_kind
                pending_kind = None
                continue
            # Check if there is a declaration on the same line before `//`
            code_part = line[: m.start()].strip()
            if code_part and norm_kind:
                var_name = _extract_decl_var_name(code_part)
                if var_name:
                    hints[var_name] = norm_kind
                    pending_kind = None
                    continue
            pending_kind = norm_kind
        elif pending_kind:
            stripped = line.strip()
            if stripped and not stripped.startswith("//"):
                var_name = _extract_decl_var_name(stripped)
                if var_name:
                    hints[var_name] = pending_kind
                pending_kind = None

    return hints


def _extract_decl_var_name(code_line: str) -> Optional[str]:
    # Strip initializer `= ...` or `(...)` or `{...}`
    clean = re.sub(r"[=({].*$", "", code_line).strip().rstrip(";")
    clean = re.sub(r"\[[^\]]*\]", "", clean).strip()
    tokens = re.findall(r"[A-Za-z_][A-Za-z0-9_]*", clean)
    if tokens:
        return tokens[-1]
    return None


def classify_heap_component(
    root_addrs: List[str],
    heap: Dict[str, Dict[str, Any]],
) -> Tuple[str, List[str], List[Dict[str, Any]]]:
    """
    BFS from root_addrs across heap nodes to discover a connected pointer structure
    and classify it as linked_list, doubly_linked_list, binary_tree, or graph.
    """
    visited: List[str] = []
    visited_set: Set[str] = set()
    edges: List[Dict[str, Any]] = []
    pointer_field_names: Set[str] = set()

    queue = [a for a in root_addrs if a and a in heap]
    while queue:
        addr = queue.pop(0)
        if addr in visited_set or addr not in heap:
            continue
        visited_set.add(addr)
        visited.append(addr)
        node = heap[addr]
        ptrs: Dict[str, Optional[str]] = node.get("pointers", {})
        for fname, target in ptrs.items():
            pointer_field_names.add(fname.lower())
            if target and target in heap:
                edges.append({"from": addr, "to": target, "label": fname})
                if target not in visited_set:
                    queue.append(target)

    # Heuristic classification based on pointer field names & out-degree
    if {"left", "right"} & pointer_field_names or {"lchild", "rchild"} & pointer_field_names or {"l", "r"} <= pointer_field_names:
        return "binary_tree", visited, edges
    if ("prev" in pointer_field_names or "pre" in pointer_field_names) and "next" in pointer_field_names:
        return "doubly_linked_list", visited, edges
    if "next" in pointer_field_names or len(pointer_field_names) == 1:
        return "linked_list", visited, edges
    if len(pointer_field_names) == 2:
        # Check if tree-like (in-degree <= 1 for all nodes)
        in_deg: Dict[str, int] = {}
        for e in edges:
            in_deg[e["to"]] = in_deg.get(e["to"], 0) + 1
        if all(d <= 1 for d in in_deg.values()):
            return "binary_tree", visited, edges
        return "graph", visited, edges
    return "graph", visited, edges


def is_adjacency_graph(name: str, elements: List[Any], viz_hint: Optional[str]) -> bool:
    if viz_hint == "graph":
        return True
    if viz_hint == "matrix":
        return False
    lname = name.lower()
    if lname in GRAPH_VAR_NAMES or "adj" in lname or "graph" in lname:
        return True
    if lname in MATRIX_VAR_NAMES:
        return False
    # Jagged vector<vector<int>> (different row lengths, all elements are valid vertex indices) -> adjacency list
    if isinstance(elements, list) and len(elements) >= 2:
        lengths = [len(r) for r in elements if isinstance(r, list)]
        if len(lengths) == len(elements) and len(set(lengths)) > 1:
            n = len(elements)
            all_valid_idx = True
            for r in elements:
                for item in r:
                    if isinstance(item, int) and 0 <= item < n:
                        continue
                    if isinstance(item, list) and len(item) == 2 and isinstance(item[0], int) and 0 <= item[0] < n:
                        continue
                    all_valid_idx = False
                    break
            if all_valid_idx:
                return True
    return False


def build_graph_from_matrix_or_adj(elements: List[Any]) -> Dict[str, Any]:
    """Convert either adjacency list vector<vector<int/pair>> or NxN adjacency matrix into graph nodes/edges."""
    n = len(elements)
    nodes = [{"id": str(i), "label": str(i), "value": i} for i in range(n)]
    edges: List[Dict[str, Any]] = []

    # Detect if square 0/1 or weight matrix vs adjacency list
    is_square = n > 0 and all(isinstance(r, list) and len(r) == n for r in elements)
    looks_like_adj_matrix = False
    if is_square and n >= 2:
        # Adjacency matrix usually has 0s on diagonal or values > n-1 or lots of 0s/INF
        zero_count = sum(1 for r in elements for x in r if x == 0)
        if zero_count >= n:
            looks_like_adj_matrix = True

    if looks_like_adj_matrix:
        for i, row in enumerate(elements):
            for j, val in enumerate(row):
                if isinstance(val, (int, float)) and val != 0 and val < 100000000:
                    edges.append({
                        "id": f"e_{i}_{j}",
                        "from": str(i),
                        "to": str(j),
                        "weight": None if val == 1 else val,
                    })
    else:
        for i, row in enumerate(elements):
            if not isinstance(row, list):
                continue
            for item in row:
                if isinstance(item, int) and 0 <= item < n:
                    edges.append({"id": f"e_{i}_{item}", "from": str(i), "to": str(item), "weight": None})
                elif isinstance(item, list) and len(item) == 2 and isinstance(item[0], int) and 0 <= item[0] < n:
                    edges.append({"id": f"e_{i}_{item[0]}", "from": str(i), "to": str(item[0]), "weight": item[1]})

    return {"nodes": nodes, "edges": edges, "directed": False, "raw_rows": elements}


def build_visual_entities_and_cursors(
    frames: List[Dict[str, Any]],
    heap: Dict[str, Dict[str, Any]],
    viz_hints: Dict[str, str],
) -> Tuple[List[Dict[str, Any]], List[Dict[str, Any]]]:
    """
    Build clean, deduplicated high-level VisualEntity objects for the SVG canvas,
    plus index cursors (i, j, l, r, mid, pivot...) attached to arrays/graphs.
    """
    entities: List[Dict[str, Any]] = []
    cursors: List[Dict[str, Any]] = []

    if not frames:
        return entities, cursors

    # Collect variables across frames (preferring main/outer containers + active frame pointers/cursors)
    seen_entity_ids: Set[str] = set()
    seen_container_addrs: Set[str] = set()
    pointer_vars: List[Tuple[str, str, Optional[str], str]] = []  # (scope, name, target_addr, cpp_type)
    scalar_ints_active: List[Tuple[str, int, str]] = []  # (name, value, scope)
    array_entity_ids: List[Tuple[str, int]] = []  # (entity_id, length)
    matrix_entity_ids: List[Tuple[str, int, int]] = []  # (entity_id, rows, cols)
    graph_entity_ids: List[Tuple[str, int]] = []  # (entity_id, node_count)

    # First pass: containers & structs across frames (outer -> inner)
    for fi, frame in enumerate(frames):
        scope = f"{frame['func']}#{frame['depth']}" if frame["depth"] > 0 else frame["func"]
        is_active = (fi == len(frames) - 1)
        for var in frame.get("locals", []):
            vname = var["name"]
            vkind = var["kind"]
            vtype = var["type"]
            vaddr = var.get("addr")
            hint = viz_hints.get(vname)

            if vkind == "pointer":
                pointer_vars.append((scope, vname, var.get("target_addr"), vtype))
                continue

            if vkind == "scalar":
                if is_active and isinstance(var.get("value"), int) and not isinstance(var.get("value"), bool):
                    scalar_ints_active.append((vname, var["value"], scope))
                continue

            # Deduplicate pass-by-reference containers (same memory address as outer frame)
            if vaddr and vaddr != "0x0":
                if vaddr in seen_container_addrs:
                    continue
                seen_container_addrs.add(vaddr)

            # Container or struct entity
            eid = f"{scope}:{vname}"
            if eid in seen_entity_ids:
                continue
            seen_entity_ids.add(eid)

            if vkind == "matrix":
                rows = var.get("elements") or []
                if is_adjacency_graph(vname, rows, hint):
                    gdata = build_graph_from_matrix_or_adj(rows)
                    entities.append({
                        "id": eid,
                        "name": vname,
                        "kind": "graph",
                        "detected_kind": "graph",
                        "cpp_type": vtype,
                        "addr": var.get("addr"),
                        "scope": scope,
                        "data": gdata,
                        "viz_hint": hint,
                    })
                    graph_entity_ids.append((eid, len(gdata["nodes"])))
                else:
                    entities.append({
                        "id": eid,
                        "name": vname,
                        "kind": "matrix",
                        "detected_kind": "matrix",
                        "cpp_type": vtype,
                        "addr": var.get("addr"),
                        "scope": scope,
                        "data": {"rows": rows},
                        "viz_hint": hint,
                    })
                    n_cols = max((len(r) for r in rows if isinstance(r, list)), default=0)
                    matrix_entity_ids.append((eid, len(rows), n_cols))
            elif vkind == "array":
                raw_elems = var.get("elements") or []
                # Enrich pointer elements pointing to heap nodes with human-readable node values!
                elems = []
                for el in raw_elems:
                    if isinstance(el, dict) and el.get("__ptr__"):
                        paddr = el.get("addr")
                        hnode = heap.get(paddr) if paddr else None
                        if hnode:
                            sub_label = None
                            for fd in hnode.get("fields", []):
                                if fd.get("name", "").lower() in ("ch", "char", "label", "symbol") and not fd.get("is_pointer"):
                                    fv = str(fd.get("value", "")).strip("'")
                                    if fv and fv != "#":
                                        sub_label = fv
                                        break
                            elems.append({
                                **el,
                                "heap_value": hnode.get("display_value"),
                                "heap_type": hnode.get("type"),
                                "heap_sub": sub_label,
                            })
                        else:
                            elems.append(el)
                    else:
                        elems.append(el)
                final_kind = hint if hint in ("array", "stack", "queue", "set") else "array"
                entities.append({
                    "id": eid,
                    "name": vname,
                    "kind": final_kind,
                    "detected_kind": "array",
                    "cpp_type": vtype,
                    "addr": var.get("addr"),
                    "scope": scope,
                    "data": {"elements": elems},
                    "viz_hint": hint,
                })
                if final_kind == "array":
                    array_entity_ids.append((eid, len(elems)))
            elif vkind in ("stack", "queue", "set"):
                raw_elems = var.get("elements") or []
                elems = []
                for el in raw_elems:
                    if isinstance(el, dict) and el.get("__ptr__"):
                        paddr = el.get("addr")
                        hnode = heap.get(paddr) if paddr else None
                        if hnode:
                            sub_label = None
                            for fd in hnode.get("fields", []):
                                if fd.get("name", "").lower() in ("ch", "char", "label", "symbol") and not fd.get("is_pointer"):
                                    fv = str(fd.get("value", "")).strip("'")
                                    if fv and fv != "#":
                                        sub_label = fv
                                        break
                            elems.append({
                                **el,
                                "heap_value": hnode.get("display_value"),
                                "heap_type": hnode.get("type"),
                                "heap_sub": sub_label,
                            })
                        else:
                            elems.append(el)
                    else:
                        elems.append(el)
                entities.append({
                    "id": eid,
                    "name": vname,
                    "kind": hint or vkind,
                    "detected_kind": vkind,
                    "cpp_type": vtype,
                    "addr": var.get("addr"),
                    "scope": scope,
                    "data": {"elements": elems},
                    "viz_hint": hint,
                })
            elif vkind == "hash_map":
                entries = var.get("entries") or []
                entities.append({
                    "id": eid,
                    "name": vname,
                    "kind": hint or "hash_map",
                    "detected_kind": "hash_map",
                    "cpp_type": vtype,
                    "addr": var.get("addr"),
                    "scope": scope,
                    "data": {"entries": entries},
                    "viz_hint": hint,
                })
            elif vkind == "struct":
                entities.append({
                    "id": eid,
                    "name": vname,
                    "kind": "struct",
                    "detected_kind": "struct",
                    "cpp_type": vtype,
                    "addr": var.get("addr"),
                    "scope": scope,
                    "data": {"fields": var.get("fields") or [], "display_value": var.get("display_value", "")},
                    "viz_hint": hint,
                })

    # Second pass: group ALL heap nodes of the same struct type into ONE cohesive entity!
    # This keeps nodes stable in place even when pointers temporarily disconnect (e.g. linked list reversal).
    nodes_by_type: Dict[str, List[str]] = {}
    for addr, hnode in heap.items():
        stype = hnode["type"]
        nodes_by_type.setdefault(stype, []).append(addr)

    for stype, type_addrs in nodes_by_type.items():
        # Order nodes by BFS traversal starting from head/root pointers so order is clean and deterministic
        matching_ptrs = []
        for p_scope, p_name, p_tgt, p_t in pointer_vars:
            if (p_tgt and p_tgt in type_addrs) or (p_tgt is None and stype in p_t):
                matching_ptrs.append((p_scope, p_name, p_tgt, p_t))

        def ptr_priority(item):
            scope, pname, target, _ = item
            low = pname.lower()
            score = 0 if scope == "main" else 10
            if low in ("head", "root", "first", "front", "start"):
                score -= 5
            if target is None:
                score += 50
            return score

        matching_ptrs.sort(key=ptr_priority)

        seed_roots = [p[2] for p in matching_ptrs if p[2] in type_addrs]
        for a in type_addrs:
            if a not in seed_roots:
                seed_roots.append(a)

        detected_kind, ordered_addrs, edges = classify_heap_component(seed_roots, heap)
        # Ensure every node of this type is included
        ordered_set = set(ordered_addrs)
        for a in type_addrs:
            if a not in ordered_set:
                ordered_addrs.append(a)
                ordered_set.add(a)

        # Deduplicate edges
        seen_edges = set()
        unique_edges = []
        for e in edges:
            ek = (e["from"], e["to"], e["label"])
            if ek not in seen_edges:
                seen_edges.add(ek)
                unique_edges.append(e)

        # Choose hint & display name from highest priority pointer
        primary_ptr = matching_ptrs[0] if matching_ptrs else ("heap", stype, ordered_addrs[0], f"{stype}*")
        hint = None
        for _, pname, _, _ in matching_ptrs:
            if pname in viz_hints:
                hint = viz_hints[pname]
                break
        final_kind = hint if hint in ("linked_list", "doubly_linked_list", "binary_tree", "graph") else detected_kind

        # Pick best root for layout (in-degree 0 or head/root pointer)
        in_deg = {a: 0 for a in ordered_addrs}
        for e in unique_edges:
            if e["to"] in in_deg and e["from"] != e["to"]:
                in_deg[e["to"]] += 1
        preferred_root = ordered_addrs[0]
        for _, pname, ptgt, _ in matching_ptrs:
            if pname.lower() in ("head", "root") and ptgt in ordered_set:
                preferred_root = ptgt
                break
        else:
            zero_in = [a for a in ordered_addrs if in_deg[a] == 0]
            if zero_in:
                preferred_root = zero_in[0]

        # Keep pointers cleanly (prefer active frame's scope when same name exists in multiple frames, or keep distinct)
        active_scope = f"{frames[-1]['func']}#{frames[-1]['depth']}" if frames[-1]["depth"] > 0 else frames[-1]["func"]
        comp_pointers = []
        seen_ptr_keys = set()
        # Show active frame pointers first, then main's head/root if different (never show implicit `this`)
        for p_scope, p_name, p_tgt, _ in matching_ptrs:
            if p_name == "this":
                continue
            if p_scope != active_scope and p_name.lower() not in ("head", "root", "tail"):
                continue
            pk = f"{p_scope}:{p_name}"
            if pk in seen_ptr_keys:
                continue
            seen_ptr_keys.add(pk)
            comp_pointers.append({
                "name": p_name,
                "scope": p_scope,
                "target": p_tgt,
                "is_active": p_scope == active_scope,
            })

        eid = f"heap:{final_kind}:{stype}"
        nodes_payload = [
            {
                "id": a,
                "addr": a,
                "type": heap[a]["type"],
                "value": heap[a]["display_value"],
                "fields": heap[a]["fields"],
                "pointers": heap[a]["pointers"],
            }
            for a in ordered_addrs
        ]

        entities.append({
            "id": eid,
            "name": primary_ptr[1],
            "kind": final_kind,
            "detected_kind": detected_kind,
            "cpp_type": f"{stype}*",
            "addr": preferred_root,
            "scope": primary_ptr[0],
            "data": {
                "root": preferred_root,
                "nodes": nodes_payload,
                "edges": unique_edges,
                "pointers": comp_pointers,
            },
            "viz_hint": hint,
        })

    # Third pass: attach index cursors (i, j, l, r, mid, pivot, u, v) to primary array or graph
    primary_array = None
    if array_entity_ids:
        # Pick the largest or first non-auxiliary array (prefer non-visited/non-dist arrays first)
        primary_array = array_entity_ids[0]
        for eid, length in array_entity_ids:
            if length > 0 and not any(k in eid.lower() for k in ("vis", "visited", "dist")):
                primary_array = (eid, length)
                break

    primary_graph = graph_entity_ids[0] if graph_entity_ids else None
    primary_matrix = matrix_entity_ids[0] if matrix_entity_ids else None

    for cname, cval, cscope in scalar_ints_active:
        low = cname.lower()
        if low not in CURSOR_NAME_HINTS and cname not in CURSOR_NAME_HINTS:
            continue
        if primary_graph and low in ("u", "v", "cur", "curr", "node", "start", "src", "dst", "next", "nbr"):
            if 0 <= cval < primary_graph[1]:
                cursors.append({
                    "name": cname,
                    "value": cval,
                    "entity_id": primary_graph[0],
                    "target_kind": "graph",
                    "scope": cscope,
                })
                continue
        if primary_matrix:
            m_eid, m_rows, m_cols = primary_matrix
            if low in ("i", "r", "row") and 0 <= cval < m_rows:
                cursors.append({
                    "name": cname,
                    "value": cval,
                    "entity_id": m_eid,
                    "target_kind": "matrix_row",
                    "scope": cscope,
                })
                continue
            if low in ("j", "c", "col") and 0 <= cval < m_cols:
                cursors.append({
                    "name": cname,
                    "value": cval,
                    "entity_id": m_eid,
                    "target_kind": "matrix_col",
                    "scope": cscope,
                })
                continue
        if primary_array and low not in ("c", "row", "col") and -1 <= cval <= primary_array[1]:
            cursors.append({
                "name": cname,
                "value": cval,
                "entity_id": primary_array[0],
                "target_kind": "array",
                "scope": cscope,
            })

    # If a graph exists, enrich graph nodes with any `visited`/`dist` companion arrays!
    if primary_graph:
        g_ent = next((e for e in entities if e["id"] == primary_graph[0]), None)
        if g_ent:
            g_n = len(g_ent["data"]["nodes"])
            for ent in entities:
                if ent["kind"] == "array":
                    elems = ent["data"].get("elements", [])
                    ename = ent["name"].lower()
                    if len(elems) == g_n:
                        if "vis" in ename:
                            for idx, val in enumerate(elems):
                                g_ent["data"]["nodes"][idx]["visited"] = bool(val)
                        elif "dist" in ename or "dis" in ename:
                            for idx, val in enumerate(elems):
                                g_ent["data"]["nodes"][idx]["dist"] = val

    return entities, cursors


UNINIT_SENTINELS = {
    -1163005939,  # 0xbaadf00d (Windows LocalAlloc / Debug Heap)
    -842150451,   # 0xcdcdcdcd (MSVC/MinGW uninit heap)
    -858993460,   # 0xcccccccc (uninit stack)
    -572662307,   # 0xdddddddd (freed heap)
    -17891602,    # 0xfeeefeee (HeapFree)
    3131961357,   # unsigned 0xbaadf00d
    3452816845,   # unsigned 0xcdcdcdcd
}


def _is_uninit_sentinel(val: Any) -> bool:
    if isinstance(val, int) and val in UNINIT_SENTINELS:
        return True
    if isinstance(val, str):
        s = val.strip()
        if s.lstrip("-").isdigit():
            try:
                return int(s) in UNINIT_SENTINELS
            except ValueError:
                return False
    return False


def _is_ctor_func(func_name: str) -> bool:
    if "::" not in func_name:
        return False
    parts = [p.split("<")[0].strip() for p in func_name.split("::")]
    return len(parts) >= 2 and parts[-1] == parts[-2]


def _fmt_val(val: Any, heap: Optional[Dict[str, Any]] = None) -> str:
    """Format any C++ value / enriched pointer dict / INF into crisp human-readable Chinese narration text."""
    if val is None:
        return "nullptr"
    if isinstance(val, bool):
        return "true" if val else "false"
    if isinstance(val, dict):
        if val.get("__ptr__"):
            hv = val.get("heap_value")
            sub = val.get("heap_sub")
            if hv is not None:
                return f"节点({hv},'{sub}')" if sub else f"节点({hv})"
            addr = val.get("addr")
            if addr and heap and addr in heap:
                return f"节点({heap[addr].get('display_value', addr[-5:])})"
            if not addr or addr == "0x0":
                return "nullptr"
            return f"*{addr[-5:]}"
        return str(val.get("display", "..."))
    if isinstance(val, int):
        if val >= 999999:
            return "∞"
        if val <= -999999:
            return "-∞"
        return str(val)
    if isinstance(val, list):
        if len(val) == 2 and not isinstance(val[0], (list, dict)):
            return f"({val[0]}, {val[1]})"
        return f"[{len(val)}]"
    if isinstance(val, str):
        if val.startswith("0x") and heap and val in heap:
            return f"节点({heap[val].get('display_value', val[-5:])})"
        if val == "0x0":
            return "nullptr"
        if len(val) > 20:
            return val[:18] + "…"
        return val
    return str(val)


def compute_step_diffs(
    prev_step: Optional[Dict[str, Any]],
    curr_step: Dict[str, Any],
    executed_code_line: str,
) -> Tuple[List[Dict[str, Any]], str]:
    """Compare two consecutive analyzed states and emit semantic DiffEvents + crisp Chinese narration."""
    diffs: List[Dict[str, Any]] = []
    # Separate high-signal data mutations from low-signal call/return boilerplate so narrations stay concise!
    data_narrations: List[str] = []
    flow_narrations: List[str] = []
    scalar_narrations: List[str] = []

    if prev_step is None:
        return diffs, f"程序启动，进入 {curr_step['func']}()"

    prev_heap = prev_step.get("heap", {})
    curr_heap = curr_step.get("heap", {})
    merged_heap = {**prev_heap, **curr_heap}

    # 1. Function call / return
    prev_frames = prev_step.get("frames", [])
    curr_frames = curr_step.get("frames", [])
    returned_from_ctor = False
    if len(curr_frames) > len(prev_frames):
        nf = curr_frames[-1]
        is_ctor = _is_ctor_func(nf["func"])
        arg_items = []
        for v in nf.get("locals", []):
            if v["name"] == "this":
                continue
            if v["kind"] == "pointer":
                val_s = _fmt_val(v.get("target_addr"), merged_heap)
            else:
                val_s = _fmt_val(v.get("value") if v["kind"] == "scalar" else v["display_value"], merged_heap)
            arg_items.append(f"{v['name']}={val_s}")
            if len(arg_items) >= 3:
                break
        args_str = ", ".join(arg_items)
        short_fn = nf["func"].split("::")[-1] if is_ctor else nf["func"]
        diffs.append({
            "kind": "CALL_FUNC",
            "label": f"{short_fn}({args_str})",
            "new_value": nf["func"],
        })
        if is_ctor:
            flow_narrations.append(f"构造新节点 {short_fn}({args_str})")
        else:
            flow_narrations.append(f"调用 {short_fn}({args_str})")
    elif len(curr_frames) < len(prev_frames):
        of = prev_frames[-1]
        returned_from_ctor = _is_ctor_func(of["func"])
        diffs.append({
            "kind": "RETURN_FUNC",
            "label": f"返回 {of['func']}()",
            "old_value": of["func"],
        })
        if not returned_from_ctor:
            flow_narrations.append(f"从 {of['func']}() 返回")

    # 2. Entity-level diffs
    prev_ents = {e["id"]: e for e in prev_step.get("entities", [])}
    curr_ents = {e["id"]: e for e in curr_step.get("entities", [])}

    for eid, cent in curr_ents.items():
        pent = prev_ents.get(eid)
        kind = cent["kind"]
        name = cent["name"]

        if pent is None:
            diffs.append({
                "kind": "CREATE_VAR",
                "entity_id": eid,
                "label": f"创建 {name}",
            })
            data_narrations.append(f"初始化 {name}")
            continue

        if kind == "array":
            p_arr = pent["data"].get("elements", [])
            c_arr = cent["data"].get("elements", [])
            if len(c_arr) > len(p_arr):
                for idx in range(len(p_arr), len(c_arr)):
                    fval = _fmt_val(c_arr[idx], merged_heap)
                    diffs.append({
                        "kind": "ARRAY_PUSH",
                        "entity_id": eid,
                        "index": idx,
                        "new_value": c_arr[idx],
                        "label": f"{name}.push_back({fval})",
                    })
                data_narrations.append(f"{name} 尾部追加 {_fmt_val(c_arr[-1], merged_heap)}")
            elif len(c_arr) < len(p_arr):
                # Detect exact removed element (handles both pop_back and middle erase like forest.erase!)
                removed_idx = len(p_arr) - 1
                for idx in range(len(c_arr)):
                    if p_arr[idx] != c_arr[idx]:
                        removed_idx = idx
                        break
                fval = _fmt_val(p_arr[removed_idx], merged_heap)
                diffs.append({
                    "kind": "ARRAY_POP",
                    "entity_id": eid,
                    "index": removed_idx,
                    "old_value": p_arr[removed_idx],
                    "label": f"{name}.erase({fval})",
                })
                data_narrations.append(f"从 {name} 移除 {fval}")
            else:
                changed = [i for i in range(len(c_arr)) if c_arr[i] != p_arr[i]]
                if len(changed) == 2 and c_arr[changed[0]] == p_arr[changed[1]] and c_arr[changed[1]] == p_arr[changed[0]]:
                    i1, i2 = changed
                    v1, v2 = _fmt_val(p_arr[i1], merged_heap), _fmt_val(p_arr[i2], merged_heap)
                    diffs.append({
                        "kind": "ARRAY_SWAP",
                        "entity_id": eid,
                        "index": i1,
                        "index2": i2,
                        "old_value": p_arr[i1],
                        "new_value": p_arr[i2],
                        "label": f"交换 {name}[{i1}] 与 {name}[{i2}]",
                    })
                    data_narrations.append(f"交换 {name}[{i1}]({v1}) 与 {name}[{i2}]({v2})")
                else:
                    for i in changed:
                        ov, nv = _fmt_val(p_arr[i], merged_heap), _fmt_val(c_arr[i], merged_heap)
                        diffs.append({
                            "kind": "ARRAY_SET",
                            "entity_id": eid,
                            "index": i,
                            "old_value": p_arr[i],
                            "new_value": c_arr[i],
                            "label": f"{name}[{i}] = {nv}",
                        })
                        data_narrations.append(f"更新 {name}[{i}]：{ov} → {nv}")

        elif kind == "matrix":
            p_rows = pent["data"].get("rows", [])
            c_rows = cent["data"].get("rows", [])
            for r in range(min(len(p_rows), len(c_rows))):
                for c in range(min(len(p_rows[r]), len(c_rows[r]))):
                    if c_rows[r][c] != p_rows[r][c]:
                        ov, nv = _fmt_val(p_rows[r][c], merged_heap), _fmt_val(c_rows[r][c], merged_heap)
                        diffs.append({
                            "kind": "MATRIX_SET",
                            "entity_id": eid,
                            "row": r,
                            "col": c,
                            "old_value": p_rows[r][c],
                            "new_value": c_rows[r][c],
                            "label": f"{name}[{r}][{c}] = {nv}",
                        })
                        data_narrations.append(f"状态转移 {name}[{r}][{c}]：{ov} → {nv}")

        elif kind == "stack":
            p_arr = pent["data"].get("elements", [])
            c_arr = cent["data"].get("elements", [])
            if len(c_arr) > len(p_arr):
                fv = _fmt_val(c_arr[-1], merged_heap)
                diffs.append({
                    "kind": "STACK_PUSH",
                    "entity_id": eid,
                    "index": len(c_arr) - 1,
                    "new_value": c_arr[-1],
                    "label": f"{name}.push({fv})",
                })
                data_narrations.append(f"{fv} 压入栈 {name}")
            elif len(c_arr) < len(p_arr):
                fv = _fmt_val(p_arr[-1], merged_heap)
                diffs.append({
                    "kind": "STACK_POP",
                    "entity_id": eid,
                    "index": len(p_arr) - 1,
                    "old_value": p_arr[-1],
                    "label": f"{name}.pop()",
                })
                data_narrations.append(f"栈顶 {fv} 从 {name} 弹出")

        elif kind == "queue":
            p_arr = pent["data"].get("elements", [])
            c_arr = cent["data"].get("elements", [])
            if len(c_arr) > len(p_arr):
                fv = _fmt_val(c_arr[-1], merged_heap)
                diffs.append({
                    "kind": "QUEUE_ENQUEUE",
                    "entity_id": eid,
                    "index": len(c_arr) - 1,
                    "new_value": c_arr[-1],
                    "label": f"{name}.push({fv})",
                })
                data_narrations.append(f"{fv} 进入队列 {name}")
            elif len(c_arr) < len(p_arr):
                fv = _fmt_val(p_arr[0], merged_heap)
                diffs.append({
                    "kind": "QUEUE_DEQUEUE",
                    "entity_id": eid,
                    "index": 0,
                    "old_value": p_arr[0],
                    "label": f"{name}.pop()",
                })
                data_narrations.append(f"队首 {fv} 从 {name} 出队")

        elif kind == "hash_map":
            p_map = {str(e["key"]): e["value"] for e in pent["data"].get("entries", [])}
            c_map = {str(e["key"]): e["value"] for e in cent["data"].get("entries", [])}
            for k, v in c_map.items():
                fv = _fmt_val(v, merged_heap)
                if k not in p_map:
                    diffs.append({
                        "kind": "MAP_SET",
                        "entity_id": eid,
                        "key": k,
                        "new_value": v,
                        "label": f"{name}[{k}] = {fv}",
                    })
                    data_narrations.append(f"哈希表 {name} 插入 {k} → {fv}")
                elif p_map[k] != v:
                    ov = _fmt_val(p_map[k], merged_heap)
                    diffs.append({
                        "kind": "MAP_SET",
                        "entity_id": eid,
                        "key": k,
                        "old_value": p_map[k],
                        "new_value": v,
                        "label": f"{name}[{k}] = {fv}",
                    })
                    data_narrations.append(f"哈希表 {name}[{k}] 更新：{ov} → {fv}")
            for k in p_map:
                if k not in c_map:
                    diffs.append({
                        "kind": "MAP_ERASE",
                        "entity_id": eid,
                        "key": k,
                        "old_value": p_map[k],
                        "label": f"{name}.erase({k})",
                    })
                    data_narrations.append(f"哈希表 {name} 移除键 {k}")

        elif kind in ("linked_list", "doubly_linked_list", "binary_tree", "graph") and eid.startswith("heap:"):
            p_nodes = {n["id"]: n for n in pent["data"].get("nodes", [])}
            c_nodes = {n["id"]: n for n in cent["data"].get("nodes", [])}
            for nid, cn in c_nodes.items():
                if nid not in p_nodes:
                    if _is_uninit_sentinel(cn["value"]):
                        continue
                    diffs.append({
                        "kind": "NODE_CREATE",
                        "entity_id": eid,
                        "target_id": nid,
                        "new_value": cn["value"],
                        "label": f"新建节点({cn['value']})",
                    })
                    data_narrations.append(f"创建新节点 ({cn['value']})")
                else:
                    pn = p_nodes[nid]
                    if pn["value"] != cn["value"] and not _is_uninit_sentinel(cn["value"]):
                        if _is_uninit_sentinel(pn["value"]):
                            # Newly allocated heap memory just initialized by constructor!
                            diffs.append({
                                "kind": "NODE_CREATE",
                                "entity_id": eid,
                                "target_id": nid,
                                "new_value": cn["value"],
                                "label": f"初始化节点({cn['value']})",
                            })
                            if not data_narrations:
                                data_narrations.append(f"初始化节点 ({cn['value']})")
                        else:
                            diffs.append({
                                "kind": "NODE_UPDATE",
                                "entity_id": eid,
                                "target_id": nid,
                                "old_value": pn["value"],
                                "new_value": cn["value"],
                                "label": f"节点值 {pn['value']} → {cn['value']}",
                            })
                            data_narrations.append(f"修改节点值：{pn['value']} → {cn['value']}")
                    # Check pointer field changes
                    for fname, new_tgt in cn.get("pointers", {}).items():
                        old_tgt = pn.get("pointers", {}).get(fname)
                        if old_tgt != new_tgt and not _is_uninit_sentinel(cn["value"]):
                            tgt_label = f"节点({c_nodes[new_tgt]['value']})" if new_tgt in c_nodes else "nullptr"
                            diffs.append({
                                "kind": "POINTER_REWIRE",
                                "entity_id": eid,
                                "from_ref": nid,
                                "to_ref": new_tgt,
                                "field": fname,
                                "old_value": old_tgt,
                                "new_value": new_tgt,
                                "label": f"({cn['value']})->{fname} → {tgt_label}",
                            })
                            if not returned_from_ctor:
                                data_narrations.append(f"节点({cn['value']})->{fname} 指向 {tgt_label}")

            # Check stack pointer re-assignments pointing into this structure
            p_ptrs = {f"{p['scope']}:{p['name']}": p["target"] for p in pent["data"].get("pointers", [])}
            c_ptrs = {f"{p['scope']}:{p['name']}": p["target"] for p in cent["data"].get("pointers", [])}
            for pk, new_tgt in c_ptrs.items():
                old_tgt = p_ptrs.get(pk)
                if old_tgt != new_tgt:
                    pname = pk.split(":")[-1]
                    tgt_label = f"节点({c_nodes[new_tgt]['value']})" if new_tgt in c_nodes else "nullptr"
                    diffs.append({
                        "kind": "POINTER_REWIRE",
                        "entity_id": eid,
                        "from_ref": pname,
                        "to_ref": new_tgt,
                        "field": pname,
                        "old_value": old_tgt,
                        "new_value": new_tgt,
                        "label": f"{pname} → {tgt_label}",
                    })
                    data_narrations.append(f"指针 {pname} 指向 {tgt_label}")

    # 3. Active frame scalar variable changes
    if prev_frames and curr_frames and prev_frames[-1]["id"] == curr_frames[-1]["id"]:
        p_locals = {v["name"]: v for v in prev_frames[-1].get("locals", []) if v["kind"] == "scalar"}
        c_locals = {v["name"]: v for v in curr_frames[-1].get("locals", []) if v["kind"] == "scalar"}
        for vname, cv in c_locals.items():
            pv = p_locals.get(vname)
            cv_fmt = _fmt_val(cv["value"], merged_heap)
            if pv is None:
                diffs.append({
                    "kind": "CREATE_VAR",
                    "target_id": vname,
                    "new_value": cv["value"],
                    "label": f"{vname} = {cv_fmt}",
                })
                scalar_narrations.append(f"声明 {vname} = {cv_fmt}")
            elif pv["value"] != cv["value"]:
                pv_fmt = _fmt_val(pv["value"], merged_heap)
                diffs.append({
                    "kind": "SET_VALUE",
                    "target_id": vname,
                    "old_value": pv["value"],
                    "new_value": cv["value"],
                    "label": f"{vname}: {pv_fmt} → {cv_fmt}",
                })
                scalar_narrations.append(f"{vname}：{pv_fmt} → {cv_fmt}")

    # 4. Stdout delta
    if curr_step.get("stdout_delta"):
        txt = curr_step["stdout_delta"].strip()
        if txt:
            diffs.append({
                "kind": "STDOUT",
                "new_value": txt,
                "label": f"输出: {txt}",
            })
            data_narrations.append(f"输出：{txt}")

    # Combine with priority: high-signal data mutations first, then function flow, then scalars (max 2 concise clauses!)
    ordered_parts: List[str] = []
    if data_narrations:
        ordered_parts.extend(data_narrations)
        if flow_narrations and not returned_from_ctor and len(ordered_parts) < 2:
            ordered_parts.extend(flow_narrations[:1])
    elif flow_narrations:
        ordered_parts.extend(flow_narrations)
        if scalar_narrations and len(ordered_parts) < 2:
            ordered_parts.extend(scalar_narrations[:1])
    elif scalar_narrations:
        ordered_parts.extend(scalar_narrations)

    # Deduplicate while preserving order
    unique_parts: List[str] = []
    for p in ordered_parts:
        if p not in unique_parts:
            unique_parts.append(p)

    # 5. Fallback heuristic narration from the executed C++ statement
    if not unique_parts:
        clean_stmt = executed_code_line.strip()
        if clean_stmt.startswith("if") or clean_stmt.startswith("else if"):
            cond = re.sub(r"^else\s+", "", clean_stmt)
            diffs.append({"kind": "COMPARE", "label": cond})
            unique_parts.append(f"条件判断：{cond}")
        elif clean_stmt.startswith("while") or clean_stmt.startswith("for"):
            diffs.append({"kind": "COMPARE", "label": clean_stmt})
            unique_parts.append(f"循环推进：{clean_stmt}")
        elif clean_stmt.startswith("return"):
            unique_parts.append(f"准备返回：{clean_stmt}")
        elif clean_stmt:
            unique_parts.append(f"执行：{clean_stmt}")
        else:
            unique_parts.append(f"执行第 {curr_step['line']} 行")

    narration = "；".join(unique_parts[:2])
    return diffs, narration


def analyze_raw_trace(raw_trace: Dict[str, Any], code: str) -> Dict[str, Any]:
    """
    Convert raw GDB snapshots into teaching-aligned TraceSteps enriched with StorySpec (@flow):
      - Step 0: Initial state at entry of main()
      - Step k (k >= 1): Highlights line raw[k-1].line and displays the POST-execution state raw[k]
        with diffs, real True/False condition verdicts, persistent role cards, semantic zones,
        focus spotlight ranges, data-flow transfer arcs, and broken pointer edges!
    """
    raw_steps = raw_trace.get("steps", [])
    viz_hints = parse_viz_hints(code)
    flow_spec = parse_flow_directives(code)
    code_lines = code.splitlines()

    flow_meta = {
        "title": flow_spec.get("title", ""),
        "summary": flow_spec.get("summary", ""),
        "phases": flow_spec.get("phases", []),
        "var_roles": flow_spec.get("var_roles", {}),
    }

    if not raw_steps:
        return {
            "ok": raw_trace.get("ok", True),
            "error": raw_trace.get("error"),
            "truncated": raw_trace.get("truncated", False),
            "stdout": raw_trace.get("stdout", ""),
            "viz_hints": viz_hints,
            "flow_meta": flow_meta,
            "steps": [],
            "total_steps": 0,
        }

    # First enrich every raw snapshot with entities & cursors (tagged with @flow var roles/colors!)
    var_roles_cfg = flow_spec.get("var_roles", {})
    enriched = []
    for rs in raw_steps:
        entities, cursors = build_visual_entities_and_cursors(rs.get("frames", []), rs.get("heap", {}), viz_hints)
        for cur in cursors:
            role_cfg = var_roles_cfg.get(cur["name"])
            if role_cfg:
                cur["role_label"] = role_cfg.get("label", "")
                cur["color"] = role_cfg.get("color", "")
                cur["desc"] = role_cfg.get("desc", "")
        enriched.append({**rs, "entities": entities, "cursors": cursors})

    # Build persistent non-flickering variable roster for the entire trace
    roster = build_persistent_role_roster(flow_spec, enriched)
    last_known_values: Dict[str, str] = {}
    prev_card_values: Dict[str, Optional[str]] = {}
    active_phase: Optional[str] = flow_meta["phases"][0] if flow_meta["phases"] else None

    teaching_steps: List[Dict[str, Any]] = []

    # Step 0: Program entry (ready state before first executable line)
    first = enriched[0]
    first_env = build_runtime_env(first)
    first_cards = snapshot_role_cards(roster, first, last_known_values, prev_card_values)
    prev_card_values = {c["name"]: c["value"] if c["status"] != "uninitialized" else None for c in first_cards}
    if first["line"] in flow_spec["line_phase"]:
        active_phase = flow_spec["line_phase"][first["line"]]

    teaching_steps.append({
        "step": 0,
        "line": first["line"],
        "prev_line": None,
        "next_line": enriched[1]["line"] if len(enriched) > 1 else None,
        "func": first["func"],
        "event": "call",
        "narration": flow_meta["summary"] or f"程序就绪，准备进入 {first['func']}() 第 {first['line']} 行",
        "phase": active_phase,
        "stdout": first.get("stdout", ""),
        "stdout_delta": "",
        "frames": first.get("frames", []),
        "heap": first.get("heap", {}),
        "entities": first.get("entities", []),
        "cursors": first.get("cursors", []),
        "diffs": [],
        "role_cards": first_cards,
        "zones": evaluate_zones(flow_spec, first_env),
        "condition": None,
        "transfers": [],
        "focus_range": evaluate_focus(flow_spec, first_env),
        "broken_edges": [],
    })

    # Steps 1..N-1: align executed line `prev.line` with post-execution state `curr`
    for idx in range(1, len(enriched)):
        prev_s = enriched[idx - 1]
        curr_s = enriched[idx]
        exec_line = prev_s["line"]
        next_line = curr_s["line"]
        code_text = code_lines[exec_line - 1] if 1 <= exec_line <= len(code_lines) else ""

        if exec_line in flow_spec["line_phase"]:
            active_phase = flow_spec["line_phase"][exec_line]

        prev_env = build_runtime_env(prev_s)
        curr_env = build_runtime_env(curr_s)

        diffs, auto_narration = compute_step_diffs(prev_s, curr_s, code_text)

        # Evaluate condition verdict (True/False + substituted runtime values!)
        check_dir = flow_spec["line_check"].get(exec_line)
        condition = evaluate_condition_step(exec_line, next_line, code_lines, prev_env, check_dir)

        # Evaluate explicit @flow step narration or condition verdict narration
        custom_step_tpl = flow_spec["line_step"].get(exec_line)
        if custom_step_tpl:
            narration = interpolate_template(custom_step_tpl, prev_env)
        elif condition:
            mark = "✓ 成立" if condition["result"] else "✗ 不成立"
            vt = condition["verdict_text"]
            if vt.startswith("成立") or vt.startswith("不成立"):
                narration = f"{condition['evaluated_expr']} → {vt}"
            else:
                narration = f"{condition['evaluated_expr']} → {mark}：{vt}"
        else:
            narration = auto_narration

        # Evaluate transfers (explicit @flow transfer OR auto-inferred swap/DP!)
        transfers = evaluate_transfers(exec_line, flow_spec, prev_env, curr_env)

        # Track broken heap edges so old arrows dramatically snap in red dashed lines
        broken_edges = []
        for d in diffs:
            if d.get("kind") == "POINTER_REWIRE" and d.get("from_ref") != d.get("field") and d.get("old_value"):
                broken_edges.append({
                    "entity_id": d.get("entity_id"),
                    "from": d.get("from_ref"),
                    "to": d.get("old_value"),
                    "label": d.get("field"),
                })

        # Persistent non-flickering role cards
        role_cards = snapshot_role_cards(roster, curr_s, last_known_values, prev_card_values)
        prev_card_values = {c["name"]: c["value"] if c["status"] != "uninitialized" else None for c in role_cards}

        # Align active top frame's line number with executed line so Call Stack matches Top Pill & Code Editor
        aligned_frames = [dict(f) for f in curr_s.get("frames", [])]
        if aligned_frames and aligned_frames[-1].get("func") == prev_s["func"]:
            aligned_frames[-1]["line"] = exec_line

        teaching_steps.append({
            "step": len(teaching_steps),
            "line": exec_line,
            "prev_line": teaching_steps[-1]["line"],
            "next_line": next_line,
            "func": prev_s["func"],
            "event": curr_s.get("event", "line"),
            "narration": narration,
            "phase": active_phase,
            "stdout": curr_s.get("stdout", ""),
            "stdout_delta": curr_s.get("stdout_delta", ""),
            "frames": aligned_frames,
            "heap": curr_s.get("heap", {}),
            "entities": curr_s.get("entities", []),
            "cursors": curr_s.get("cursors", []),
            "diffs": diffs,
            "role_cards": role_cards,
            "zones": evaluate_zones(flow_spec, curr_env),
            "condition": condition,
            "transfers": transfers,
            "focus_range": evaluate_focus(flow_spec, curr_env),
            "broken_edges": broken_edges,
        })

    return {
        "ok": raw_trace.get("ok", True),
        "error": raw_trace.get("error"),
        "truncated": raw_trace.get("truncated", False),
        "stdout": raw_trace.get("stdout", ""),
        "viz_hints": viz_hints,
        "flow_meta": flow_meta,
        "steps": teaching_steps,
        "total_steps": len(teaching_steps),
    }
