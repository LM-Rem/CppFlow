from __future__ import annotations
import ast
import re
from typing import Any, Dict, List, Optional, Tuple

VALID_COLORS = {"blue", "gold", "emerald", "rose", "violet", "cyan"}

# Default smart role descriptions for common algorithm variables when user writes raw C++ without //@flow
DEFAULT_VAR_HINTS: Dict[str, Tuple[str, str, str]] = {
    "pivot": ("基准值", "gold", "用于将区间划分为左右两半的参考标尺"),
    "low": ("区间左界", "blue", "当前处理子区间的起始下标"),
    "high": ("区间右界", "violet", "当前处理子区间的结束下标"),
    "l": ("左边界", "blue", "当前区间的左端指针"),
    "r": ("右边界", "violet", "当前区间的右端指针"),
    "mid": ("中点", "gold", "当前区间的中间位置"),
    "i": ("边界/外层游标", "emerald", "维护已处理区域边界或外层循环索引"),
    "j": ("扫描游标", "cyan", "逐个扫描元素的内层游标"),
    "p": ("分界/遍历指针", "gold", "记录基准归位下标或当前遍历指针"),
    "prev": ("前驱指针", "emerald", "指向前一个节点 / 已反转链表的头节点"),
    "curr": ("当前节点", "gold", "当前正在处理的节点指针"),
    "nextNode": ("暂存后继", "rose", "提前保存下一节点，防止改链后丢失"),
    "after": ("原后继节点", "violet", "插入位置原本的下一个节点"),
    "fresh": ("新建节点", "emerald", "新分配准备插入的节点"),
    "head": ("链表头", "blue", "指向链表的首节点"),
    "tail": ("链表尾", "violet", "指向链表的尾节点"),
    "root": ("当前子树根", "gold", "递归当前访问的二叉树节点"),
    "u": ("当前出队顶点", "gold", "正在向外扩展的图顶点"),
    "v": ("相邻顶点", "cyan", "当前正在检查的邻接顶点"),
    "val": ("目标值", "gold", "当前待插入或比较的数值"),
    "k": ("待插入键", "blue", "当前遍历到的输入键值"),
    "w": ("当前物品重量", "blue", "第 i 件物品占用的背包容量"),
    "c": ("当前容量", "cyan", "背包当前考虑的容量上限"),
    "need": ("目标补数", "gold", "target - nums[i]，在哈希表中查找的键"),
    "target": ("目标值", "violet", "题目要求查找或凑出的目标数值"),
    "idx": ("弹出下标", "rose", "刚从单调栈弹出的待结算下标"),
    "winSum": ("窗口当前和", "gold", "滑动窗口 [left..right] 内所有元素之和"),
    "bestLen": ("最短长度", "emerald", "目前已找到满足条件的最小子数组长度"),
    "cand": ("候选新距离", "gold", "经由顶点 u 松弛到达 v 的新路径长度"),
}


def _parse_kv_attrs(text: str) -> Dict[str, str]:
    attrs: Dict[str, str] = {}
    for m in re.finditer(r'(\w+)=(?:"([^"]*)"|([^\s]+))', text):
        attrs[m.group(1)] = m.group(2) if m.group(2) is not None else m.group(3)
    return attrs


def _find_next_code_line(lines: List[str], start_idx_0: int) -> int:
    """Return 1-indexed line number of the next non-empty, non-comment C++ line."""
    for j in range(start_idx_0, len(lines)):
        s = lines[j].strip()
        if not s or s.startswith("//"):
            continue
        return j + 1
    return start_idx_0 + 1


def parse_flow_directives(code: str) -> Dict[str, Any]:
    """Parse all //@flow teaching annotations from C++ source."""
    lines = code.splitlines()
    spec: Dict[str, Any] = {
        "title": "",
        "summary": "",
        "phases": [],
        "var_roles": {},      # varName -> {label, color, desc}
        "zones": [],          # list of {entity, start_expr, end_expr, label, color, style}
        "focus_rules": [],    # list of {entity, start_expr, end_expr}
        "line_phase": {},     # line -> phase_name
        "line_step": {},      # line -> step template string
        "line_check": {},     # line -> {question, compare, true_text, false_text}
        "line_transfer": {},  # line -> {sources: [str], target: str, label: str, color: str}
    }

    for idx0, raw_line in enumerate(lines):
        m = re.search(r"//\s*@flow\s+(.+)$", raw_line)
        if not m:
            continue
        body = m.group(1).strip()
        code_before = raw_line[: m.start()].strip()
        target_line = (idx0 + 1) if code_before else _find_next_code_line(lines, idx0 + 1)

        # 1. title <title> | <summary>
        if body.startswith("title "):
            rest = body[6:].strip()
            if "|" in rest:
                t, s = rest.split("|", 1)
                spec["title"] = t.strip()
                spec["summary"] = s.strip()
            else:
                spec["title"] = rest
            continue

        # 2. phases p1 | p2 | p3
        if body.startswith("phases "):
            rest = body[7:].strip()
            spec["phases"] = [p.strip() for p in rest.split("|") if p.strip()]
            continue

        # 3. phase <name>
        if body.startswith("phase "):
            pname = body[6:].strip().strip('"')
            if pname:
                spec["line_phase"][target_line] = pname
                if pname not in spec["phases"]:
                    spec["phases"].append(pname)
            continue

        # 4. var <name> "<label>" [color=...] [desc="..."]
        vm = re.match(r'^var\s+([A-Za-z_][A-Za-z0-9_]*)\s+"([^"]+)"(.*)$', body)
        if vm:
            vname, vlabel, rest = vm.group(1), vm.group(2), vm.group(3)
            attrs = _parse_kv_attrs(rest)
            color = attrs.get("color", "blue")
            if color not in VALID_COLORS:
                color = "blue"
            spec["var_roles"][vname] = {
                "label": vlabel,
                "color": color,
                "desc": attrs.get("desc", ""),
            }
            continue

        # 5. zone <entity> [<start>..<end>] "<label>" [color=...] [style=...]
        zm = re.match(r'^zone\s+([A-Za-z_][A-Za-z0-9_]*)\s+\[([^.\]]+)\.\.([^\]]+)\]\s+"([^"]+)"(.*)$', body)
        if zm:
            ent, s_expr, e_expr, label, rest = zm.groups()
            attrs = _parse_kv_attrs(rest)
            color = attrs.get("color", "blue")
            if color not in VALID_COLORS:
                color = "blue"
            style = attrs.get("style", "band")
            if style not in ("band", "bracket"):
                style = "band"
            spec["zones"].append({
                "entity": ent,
                "start_expr": s_expr.strip(),
                "end_expr": e_expr.strip(),
                "label": label,
                "color": color,
                "style": style,
            })
            continue

        # 6. focus <entity>[<start>..<end>]
        fm = re.match(r'^focus\s+([A-Za-z_][A-Za-z0-9_]*)\[([^.\]]+)\.\.([^\]]+)\]', body)
        if fm:
            spec["focus_rules"].append({
                "entity": fm.group(1),
                "start_expr": fm.group(2).strip(),
                "end_expr": fm.group(3).strip(),
            })
            continue

        # 7. step "<template>"
        sm = re.match(r'^step\s+"([^"]+)"', body)
        if sm:
            spec["line_step"][target_line] = sm.group(1)
            continue

        # 8. check "<question>" [compare=a,b] [true="..."] [false="..."]
        cm = re.match(r'^check\s+"([^"]+)"(.*)$', body)
        if cm:
            question, rest = cm.group(1), cm.group(2)
            attrs = _parse_kv_attrs(rest)
            compare_pair = [x.strip() for x in attrs.get("compare", "").split(",") if x.strip()]
            spec["line_check"][target_line] = {
                "question": question,
                "compare": compare_pair,
                "true_text": attrs.get("true", "条件成立，执行分支"),
                "false_text": attrs.get("false", "条件不成立，跳过分支"),
            }
            continue

        # 9. transfer <src1>, <src2> -> <dst> [label="..."] [color=...]
        tm = re.match(r'^transfer\s+(.+?)\s*->\s*([^\s"]+)(.*)$', body)
        if tm:
            src_raw, dst_raw, rest = tm.group(1), tm.group(2), tm.group(3)
            attrs = _parse_kv_attrs(rest)
            color = attrs.get("color", "gold")
            if color not in VALID_COLORS:
                color = "gold"
            spec["line_transfer"][target_line] = {
                "sources": [s.strip() for s in src_raw.split(",") if s.strip()],
                "target": dst_raw.strip(),
                "label": attrs.get("label", ""),
                "color": color,
            }
            continue

    return spec


def build_runtime_env(snapshot: Dict[str, Any]) -> Dict[str, Any]:
    """Build a lookup table of scalars, pointers, arrays, matrices, maps, stacks, queues, and heap nodes."""
    env: Dict[str, Any] = {
        "scalars": {},
        "pointers": {},
        "arrays": {},
        "matrices": {},
        "stacks": {},
        "queues": {},
        "maps": {},
        "entity_by_name": {},
        "heap": snapshot.get("heap", {}),
    }

    # Outer -> inner so active frame shadows outer frames
    for frame in snapshot.get("frames", []):
        for v in frame.get("locals", []):
            name = v["name"]
            kind = v["kind"]
            if kind == "scalar":
                env["scalars"][name] = v.get("value")
            elif kind == "pointer":
                env["pointers"][name] = v.get("target_addr")
                env["scalars"][name] = v.get("target_addr")

    for ent in snapshot.get("entities", []):
        ename = ent["name"]
        ekind = ent["kind"]
        env["entity_by_name"][ename] = ent
        if ekind in ("array", "set"):
            env["arrays"][ename] = ent["data"].get("elements", [])
        elif ekind == "matrix":
            env["matrices"][ename] = ent["data"].get("rows", [])
        elif ekind == "stack":
            env["stacks"][ename] = ent["data"].get("elements", [])
        elif ekind == "queue":
            env["queues"][ename] = ent["data"].get("elements", [])
        elif ekind == "hash_map":
            m = {}
            for e in ent["data"].get("entries", []):
                m[str(e["key"])] = e["value"]
            env["maps"][ename] = m

    return env


def _safe_arith(expr: str, scalars: Dict[str, Any]) -> Optional[Any]:
    """Safely evaluate simple arithmetic like `i + 1`, `c - w`, `high - 1`."""
    try:
        tree = ast.parse(expr, mode="eval")
    except SyntaxError:
        return None

    def _eval(node):
        if isinstance(node, ast.Expression):
            return _eval(node.body)
        if isinstance(node, ast.Constant):
            return node.value
        if isinstance(node, ast.Name):
            if node.id == "nullptr" or node.id == "NULL":
                return None
            if node.id in scalars:
                return scalars[node.id]
            raise KeyError(node.id)
        if isinstance(node, ast.UnaryOp):
            val = _eval(node.operand)
            if isinstance(node.op, ast.USub):
                return -val
            if isinstance(node.op, ast.UAdd):
                return +val
            if isinstance(node.op, ast.Not):
                return not val
        if isinstance(node, ast.BinOp):
            l = _eval(node.left)
            r = _eval(node.right)
            if isinstance(node.op, ast.Add):
                return l + r
            if isinstance(node.op, ast.Sub):
                return l - r
            if isinstance(node.op, ast.Mult):
                return l * r
            if isinstance(node.op, ast.FloorDiv) or isinstance(node.op, ast.Div):
                return l // r if isinstance(l, int) and isinstance(r, int) else l / r
            if isinstance(node.op, ast.Mod):
                return l % r
        raise ValueError("unsupported")

    try:
        return _eval(tree)
    except Exception:
        return None


def eval_cpp_expr(expr: str, env: Dict[str, Any]) -> Tuple[bool, Any]:
    """Evaluate common C++ subexpressions against runtime snapshot env."""
    e = expr.strip()
    # Strip simple C-style numeric casts like `(int)arr.size()`
    e = re.sub(r"^\(\s*(?:int|long|long\s+long|size_t|unsigned|double|float)\s*\)\s*", "", e).strip()
    if not e:
        return False, None
    if e in ("nullptr", "NULL"):
        return True, None
    if e == "true":
        return True, True
    if e == "false":
        return True, False

    # 1. Method calls: st.empty(), q.empty(), st.top(), q.front(), seen.count(need), arr.size()
    mm = re.match(r"^([A-Za-z_]\w*)\.(empty|size|top|front|back|count)\(([^)]*)\)$", e)
    if mm:
        obj, meth, arg = mm.groups()
        container = (
            env["stacks"].get(obj)
            if obj in env["stacks"]
            else env["queues"].get(obj)
            if obj in env["queues"]
            else env["arrays"].get(obj)
            if obj in env["arrays"]
            else env["maps"].get(obj)
        )
        if container is None:
            return False, None
        if meth == "empty":
            return True, len(container) == 0
        if meth == "size":
            return True, len(container)
        if meth == "top" or meth == "back":
            return (True, container[-1]) if container else (False, None)
        if meth == "front":
            return (True, container[0]) if container else (False, None)
        if meth == "count" and isinstance(container, dict):
            ok, kval = eval_cpp_expr(arg, env)
            if ok:
                return True, 1 if str(kval) in container else 0
            return False, None

    # 2. Pointer member access: root->val, curr->next
    pm = re.match(r"^([A-Za-z_]\w*)->([A-Za-z_]\w*)$", e)
    if pm:
        pname, fname = pm.groups()
        addr = env["pointers"].get(pname)
        if not addr or addr not in env["heap"]:
            return False, None
        hnode = env["heap"][addr]
        if fname in hnode.get("pointers", {}):
            return True, hnode["pointers"][fname]
        for fd in hnode.get("fields", []):
            if fd["name"] == fname:
                return True, fd["value"]
        return False, None

    # 3. 2D Matrix indexing: dp[i-1][c-w]
    m2 = re.match(r"^([A-Za-z_]\w*)\[([^\]]+)\]\[([^\]]+)\]$", e)
    if m2:
        name, r_expr, c_expr = m2.groups()
        rows = env["matrices"].get(name)
        if rows is None:
            return False, None
        ok_r, rv = eval_cpp_expr(r_expr, env)
        ok_c, cv = eval_cpp_expr(c_expr, env)
        if ok_r and ok_c and isinstance(rv, int) and isinstance(cv, int):
            if 0 <= rv < len(rows) and 0 <= cv < len(rows[rv]):
                return True, rows[rv][cv]
        return False, None

    # 4. 1D Array / Map indexing: arr[j], arr[st.top()], seen[need]
    m1 = re.match(r"^([A-Za-z_]\w*)\[(.+)\]$", e)
    if m1:
        name, idx_expr = m1.groups()
        ok_i, iv = eval_cpp_expr(idx_expr, env)
        if not ok_i:
            return False, None
        if name in env["arrays"] and isinstance(iv, int):
            arr = env["arrays"][name]
            if 0 <= iv < len(arr):
                return True, arr[iv]
            return False, None
        if name in env["maps"]:
            mp = env["maps"][name]
            if str(iv) in mp:
                return True, mp[str(iv)]
            return False, None
        return False, None

    # 5. Direct scalar or pointer
    if e in env["scalars"]:
        return True, env["scalars"][e]

    # 6. Simple arithmetic expression
    val = _safe_arith(e, env["scalars"])
    if val is not None:
        return True, val

    return False, None


def resolve_visual_ref(expr: str, env: Dict[str, Any]) -> Optional[Dict[str, Any]]:
    """Map a C++ expression like `arr[j]`, `dp[i-1][c]`, `root`, `pivot` to a concrete canvas visual anchor."""
    e = expr.strip()

    # 2D matrix cell
    m2 = re.match(r"^([A-Za-z_]\w*)\[([^\]]+)\]\[([^\]]+)\]$", e)
    if m2:
        name, r_expr, c_expr = m2.groups()
        ent = env["entity_by_name"].get(name)
        ok_r, rv = eval_cpp_expr(r_expr, env)
        ok_c, cv = eval_cpp_expr(c_expr, env)
        if ent and ok_r and ok_c and isinstance(rv, int) and isinstance(cv, int):
            ok_v, val = eval_cpp_expr(e, env)
            return {
                "kind": "matrix_cell",
                "entity_id": ent["id"],
                "node_id": f"{rv}_{cv}",
                "row": rv,
                "col": cv,
                "label": e,
                "value": val if ok_v else None,
            }

    # Map lookup method: seen.count(need)
    mc = re.match(r"^([A-Za-z_]\w*)\.count\(([^)]+)\)$", e)
    if mc:
        name, k_expr = mc.groups()
        ent = env["entity_by_name"].get(name)
        ok_k, kv = eval_cpp_expr(k_expr, env)
        if ent and ent["kind"] == "hash_map" and ok_k:
            kstr = str(kv)
            if kstr in env["maps"].get(name, {}):
                return {
                    "kind": "map_entry",
                    "entity_id": ent["id"],
                    "node_id": kstr,
                    "label": f"{name}[{kstr}]",
                    "value": env["maps"][name][kstr],
                }

    # 1D array cell or hash_map entry
    m1 = re.match(r"^([A-Za-z_]\w*)\[(.+)\]$", e)
    if m1:
        name, idx_expr = m1.groups()
        ent = env["entity_by_name"].get(name)
        ok_i, iv = eval_cpp_expr(idx_expr, env)
        if ent and ent["kind"] in ("array", "set") and ok_i and isinstance(iv, int):
            arr = ent["data"].get("elements", [])
            if 0 <= iv < len(arr):
                return {
                    "kind": "array_cell",
                    "entity_id": ent["id"],
                    "node_id": str(iv),
                    "index": iv,
                    "label": f"{name}[{iv}]",
                    "value": arr[iv],
                }
        if ent and ent["kind"] == "hash_map" and ok_i:
            kstr = str(iv)
            if kstr in env["maps"].get(name, {}):
                return {
                    "kind": "map_entry",
                    "entity_id": ent["id"],
                    "node_id": kstr,
                    "label": f"{name}[{kstr}]",
                    "value": env["maps"][name][kstr],
                }

    # Pointer or pointer->val pointing to a heap node
    base_ptr = e.split("->")[0].strip()
    if base_ptr in env["pointers"] and env["pointers"][base_ptr]:
        addr = env["pointers"][base_ptr]
        for ent in env["entity_by_name"].values():
            if ent["id"].startswith("heap:"):
                for n in ent["data"].get("nodes", []):
                    if n["id"] == addr:
                        return {
                            "kind": "heap_node",
                            "entity_id": ent["id"],
                            "node_id": addr,
                            "label": e,
                            "value": n["value"],
                        }

    # Graph vertex variable (u, v)
    if e in env["scalars"] and isinstance(env["scalars"][e], int):
        v_idx = env["scalars"][e]
        for ent in env["entity_by_name"].values():
            if ent["kind"] == "graph":
                nodes = ent["data"].get("nodes", [])
                if 0 <= v_idx < len(nodes):
                    return {
                        "kind": "graph_node",
                        "entity_id": ent["id"],
                        "node_id": str(v_idx),
                        "label": f"{e}={v_idx}",
                        "value": v_idx,
                    }

    # Scalar variable
    ok, val = eval_cpp_expr(e, env)
    if ok:
        return {"kind": "scalar", "label": e, "value": val}
    return None


def _pretty_val(val: Any, env: Optional[Dict[str, Any]] = None) -> str:
    if val is None:
        return "nullptr"
    if isinstance(val, bool):
        return "true" if val else "false"
    if isinstance(val, str) and val.startswith("0x") and env:
        heap = env.get("heap", {})
        if val in heap:
            hnode = heap[val]
            return f"节点({hnode.get('display_value', val[-5:])})"
        if val == "0x0":
            return "nullptr"
    if isinstance(val, int) and val >= 999999:
        return "∞"
    return str(val)


def interpolate_template(template: str, env: Dict[str, Any]) -> str:
    """Replace `{expr}` placeholders with live runtime values."""
    def repl(m):
        expr = m.group(1).strip()
        ok, val = eval_cpp_expr(expr, env)
        if not ok:
            return m.group(0)
        return _pretty_val(val, env)

    return re.sub(r"\{([^{}]+)\}", repl, template)


def _extract_condition_expr(code_line: str) -> Optional[Tuple[str, str]]:
    """Return (stmt_kind, condition_expr) if line is an if / else if / while / for statement."""
    s = re.sub(r"//.*$", "", code_line).strip()
    m = re.match(r"^(?:else\s+)?(if|while)\s*\((.+)\)\s*(?:\{.*|return.*|break.*|continue.*|;)?$", s)
    if m:
        return m.group(1), m.group(2).strip()
    fm = re.match(r"^for\s*\([^;]*;([^;]+);[^)]*\)", s)
    if fm:
        return "for", fm.group(1).strip()
    return None


def _find_block_end_line(code_lines: List[str], start_line_1: int) -> int:
    """Find matching closing brace line (1-indexed) for a control statement starting at start_line_1."""
    depth = 0
    seen_open = False
    for idx in range(start_line_1 - 1, len(code_lines)):
        line = re.sub(r"//.*$", "", code_lines[idx])
        for ch in line:
            if ch == "{":
                depth += 1
                seen_open = True
            elif ch == "}":
                depth -= 1
                if seen_open and depth == 0:
                    return idx + 1
        if not seen_open and line.strip().endswith(";"):
            return idx + 1
    return start_line_1 + 1


def evaluate_condition_step(
    exec_line: int,
    next_line: Optional[int],
    code_lines: List[str],
    prev_env: Dict[str, Any],
    check_directive: Optional[Dict[str, Any]],
) -> Optional[Dict[str, Any]]:
    """
    Evaluate an `if` / `while` / `for` condition using BOTH live runtime values and actual control-flow next_line!
    Produces a rich visual FlowConditionResult with True/False verdict & canvas comparison anchors.
    """
    if not (1 <= exec_line <= len(code_lines)):
        return None
    raw_line = code_lines[exec_line - 1]
    extracted = _extract_condition_expr(raw_line)
    if not extracted:
        return None

    stmt_kind, cond_expr = extracted

    # 1. Ground-truth boolean result via control-flow jump (exec_line -> next_line)
    block_end = _find_block_end_line(code_lines, exec_line)
    result: Optional[bool] = None

    # Check single-line `if (cond) return ...;` or `if (cond) break;`
    clean_single = re.sub(r"//.*$", "", raw_line).strip()
    is_single_line_if = stmt_kind == "if" and "{" not in clean_single

    if next_line is not None and not is_single_line_if:
        if exec_line < next_line < block_end:
            # Check if next_line is actually inside an `else` branch starting before block_end
            else_line = None
            for ln in range(exec_line + 1, block_end + 1):
                if re.search(r"\belse\b", code_lines[ln - 1]):
                    else_line = ln
                    break
            if else_line is not None and next_line >= else_line:
                result = False
            else:
                result = True
        elif next_line == exec_line:
            result = True
        else:
            result = False

    # 2. Evaluate comparison operands & human-friendly substituted expression
    evaluated_expr = cond_expr
    lhs_ref = None
    rhs_ref = None

    def _eval_single_clause(clause: str):
        c = clause.strip()
        cm = re.match(r"^(.+?)\s*(<=|>=|==|!=|<|>)\s*(.+)$", c)
        if cm:
            lhs_s, op, rhs_s = cm.group(1).strip(), cm.group(2), cm.group(3).strip()
            ok_l, lv = eval_cpp_expr(lhs_s, prev_env)
            ok_r, rv = eval_cpp_expr(rhs_s, prev_env)
            lref = resolve_visual_ref(lhs_s, prev_env)
            rref = resolve_visual_ref(rhs_s, prev_env)
            nice_op = {"<=": "≤", ">=": "≥", "!=": "≠", "==": "=="}.get(op, op)
            if ok_l and ok_r:
                expr_str = f"{_pretty_val(lv, prev_env)} {nice_op} {_pretty_val(rv, prev_env)}"
                truth = None
                try:
                    if op == "<=": truth = lv <= rv
                    elif op == ">=": truth = lv >= rv
                    elif op == "<": truth = lv < rv
                    elif op == ">": truth = lv > rv
                    elif op == "==": truth = lv == rv
                    elif op == "!=": truth = lv != rv
                except Exception:
                    pass
                return True, expr_str, truth, lref, rref
            return False, c, None, lref, rref
        neg = c.startswith("!")
        inner = c[1:].strip() if neg else c
        ok_v, val = eval_cpp_expr(inner, prev_env)
        lref = resolve_visual_ref(inner, prev_env)
        if ok_v:
            if neg:
                truth = not bool(val)
                return True, f"!({inner}) → {'true' if truth else 'false'}", truth, lref, None
            truth = bool(val)
            return True, f"{inner} = {_pretty_val(val, prev_env)}", truth, lref, None
        return False, c, None, lref, None

    if "&&" in cond_expr and "||" not in cond_expr:
        parts = [p.strip() for p in cond_expr.split("&&") if p.strip()]
        eval_parts = []
        for idx_p, part in enumerate(parts):
            ok_p, es_p, tr_p, lr_p, rr_p = _eval_single_clause(part)
            if ok_p:
                eval_parts.append(es_p)
                if lr_p and not lhs_ref:
                    lhs_ref = lr_p
                if rr_p and not rhs_ref:
                    rhs_ref = rr_p
                elif lr_p and rr_p:
                    lhs_ref, rhs_ref = lr_p, rr_p
                if tr_p is False:
                    if idx_p < len(parts) - 1:
                        eval_parts[-1] = f"{es_p} (短路)"
                    break
            else:
                eval_parts.append(part)
        if eval_parts:
            evaluated_expr = " 且 ".join(eval_parts)
    elif "||" not in cond_expr:
        ok_c, es_c, tr_c, lr_c, rr_c = _eval_single_clause(cond_expr)
        lhs_ref = lr_c
        rhs_ref = rr_c
        if ok_c:
            evaluated_expr = es_c
            if result is None and tr_c is not None:
                result = tr_c

    # Override visual compare anchors if `@flow check ... compare=a,b` was specified
    if check_directive and check_directive.get("compare"):
        cp = check_directive["compare"]
        if len(cp) >= 1:
            lhs_ref = resolve_visual_ref(cp[0], prev_env) or lhs_ref
        if len(cp) >= 2:
            rhs_ref = resolve_visual_ref(cp[1], prev_env) or rhs_ref

    if result is None:
        return None

    question = check_directive["question"] if check_directive else f"判断 {cond_expr}"
    if check_directive:
        verdict_text = interpolate_template(
            check_directive["true_text"] if result else check_directive["false_text"],
            prev_env,
        )
    else:
        if stmt_kind == "while" or stmt_kind == "for":
            verdict_text = "成立，继续循环" if result else "不成立，结束循环"
        else:
            verdict_text = "成立，进入分支" if result else "不成立，跳过分支"

    return {
        "expr": cond_expr,
        "evaluated_expr": evaluated_expr,
        "question": interpolate_template(question, prev_env),
        "result": bool(result),
        "verdict_text": verdict_text,
        "lhs_ref": lhs_ref,
        "rhs_ref": rhs_ref,
    }


def evaluate_zones(spec: Dict[str, Any], env: Dict[str, Any]) -> List[Dict[str, Any]]:
    """Compute live semantic zone ranges (e.g. [low..i] '≤ 基准区') for the current step."""
    zones: List[Dict[str, Any]] = []
    for idx, z in enumerate(spec.get("zones", [])):
        ent = env["entity_by_name"].get(z["entity"])
        if not ent:
            continue
        ok_s, sv = eval_cpp_expr(z["start_expr"], env)
        ok_e, ev = eval_cpp_expr(z["end_expr"], env)
        if not (ok_s and ok_e and isinstance(sv, int) and isinstance(ev, int)):
            continue
        # Only render non-empty valid intervals within array bounds
        elems = ent["data"].get("elements", [])
        if sv > ev or ev < 0 or sv >= len(elems):
            continue
        zones.append({
            "id": f"zone_{idx}_{z['entity']}",
            "entity_name": z["entity"],
            "entity_id": ent["id"],
            "start": max(0, sv),
            "end": min(len(elems) - 1, ev),
            "label": interpolate_template(z["label"], env),
            "color": z["color"],
            "style": z["style"],
        })
    return zones


def evaluate_focus(spec: Dict[str, Any], env: Dict[str, Any]) -> Optional[Dict[str, Any]]:
    for rule in spec.get("focus_rules", []):
        ent = env["entity_by_name"].get(rule["entity"])
        if not ent:
            continue
        ok_s, sv = eval_cpp_expr(rule["start_expr"], env)
        ok_e, ev = eval_cpp_expr(rule["end_expr"], env)
        if ok_s and ok_e and isinstance(sv, int) and isinstance(ev, int) and sv <= ev:
            return {"entity_id": ent["id"], "start": sv, "end": ev}
    return None


def evaluate_transfers(
    exec_line: int,
    spec: Dict[str, Any],
    prev_env: Dict[str, Any],
    curr_env: Dict[str, Any],
) -> List[Dict[str, Any]]:
    """Build luminous data-flow transfer arcs for `@flow transfer` lines."""
    t_dir = spec.get("line_transfer", {}).get(exec_line)
    if not t_dir:
        return []
    sources = []
    for s_expr in t_dir["sources"]:
        ref = resolve_visual_ref(s_expr, prev_env)
        if ref:
            sources.append(ref)
    # Resolve target indices in prev_env (where loop/block indices like `c`, `idx` are guaranteed in scope),
    # then pull the post-execution value from curr_env if available!
    target = resolve_visual_ref(t_dir["target"], prev_env) or resolve_visual_ref(t_dir["target"], curr_env)
    if target and target.get("kind") == "matrix_cell":
        mat = curr_env["matrices"].get(t_dir["target"].split("[")[0].strip())
        r, c = target.get("row"), target.get("col")
        if mat and isinstance(r, int) and isinstance(c, int) and 0 <= r < len(mat) and 0 <= c < len(mat[r]):
            target["value"] = mat[r][c]
    elif target and target.get("kind") == "array_cell":
        arr = curr_env["arrays"].get(t_dir["target"].split("[")[0].strip())
        idx = target.get("index")
        if arr and isinstance(idx, int) and 0 <= idx < len(arr):
            target["value"] = arr[idx]
    if not target or not sources:
        return []
    label = interpolate_template(t_dir["label"], prev_env) if t_dir.get("label") else ""
    return [{
        "sources": sources,
        "target": target,
        "label": label,
        "color": t_dir.get("color", "gold"),
    }]


def build_persistent_role_roster(
    spec: Dict[str, Any],
    enriched_steps: List[Dict[str, Any]],
) -> List[Dict[str, str]]:
    """
    Build a deterministic, non-flickering ordered roster of key tracked variables across the whole trace.
    Explicit `//@flow var` entries come first; otherwise key scalar/pointer variables are auto-discovered.
    """
    roster: List[Dict[str, str]] = []
    seen = set()

    # 1. Explicit @flow var definitions (guaranteed order & rich descriptions)
    for vname, meta in spec.get("var_roles", {}).items():
        seen.add(vname)
        roster.append({
            "name": vname,
            "label": meta["label"],
            "color": meta["color"],
            "desc": meta.get("desc", ""),
        })

    # 2. Auto-discover important scalars/pointers if no explicit @flow var was provided
    if not roster:
        palette = ["blue", "emerald", "gold", "rose", "violet", "cyan"]
        for st in enriched_steps:
            for frame in st.get("frames", []):
                for v in frame.get("locals", []):
                    if v["kind"] not in ("scalar", "pointer"):
                        continue
                    vname = v["name"]
                    if vname in seen or vname in ("n", "x"):
                        continue
                    seen.add(vname)
                    if vname in DEFAULT_VAR_HINTS:
                        lbl, col, desc = DEFAULT_VAR_HINTS[vname]
                    else:
                        lbl = vname
                        col = palette[len(roster) % len(palette)]
                        desc = f"{v['type']} 变量"
                    roster.append({"name": vname, "label": lbl, "color": col, "desc": desc})
                    if len(roster) >= 7:
                        return roster

    return roster


def snapshot_role_cards(
    roster: List[Dict[str, str]],
    curr_step: Dict[str, Any],
    last_known_values: Dict[str, str],
    prev_step_values: Dict[str, Optional[str]],
) -> List[Dict[str, Any]]:
    """
    Produce persistent role cards for every variable in `roster`.
    Variables temporarily out of block scope stay gently dimmed instead of disappearing!
    """
    # Lookup current values (preferring active frame, fallback to outer frames)
    live_map: Dict[str, str] = {}
    heap = curr_step.get("heap", {})
    for frame in curr_step.get("frames", []):
        for v in frame.get("locals", []):
            vname = v["name"]
            if v["kind"] == "pointer":
                tgt = v.get("target_addr")
                if tgt and tgt in heap:
                    live_map[vname] = f"→ 节点({heap[tgt]['display_value']})"
                elif tgt:
                    live_map[vname] = f"→ {tgt[-5:]}"
                else:
                    live_map[vname] = "nullptr"
            elif v["kind"] == "scalar":
                live_map[vname] = v["display_value"]

    cards: List[Dict[str, Any]] = []
    for item in roster:
        vname = item["name"]
        if vname in live_map:
            cur_val = live_map[vname]
            prev_val = prev_step_values.get(vname)
            changed = prev_val is not None and prev_val != cur_val
            last_known_values[vname] = cur_val
            cards.append({
                "name": vname,
                "label": item["label"],
                "color": item["color"],
                "desc": item["desc"],
                "value": cur_val,
                "prev_value": prev_val if changed else None,
                "status": "changed" if changed else "active",
            })
        elif vname in last_known_values:
            # Stay anchored & gently dimmed instead of popping out of existence!
            cards.append({
                "name": vname,
                "label": item["label"],
                "color": item["color"],
                "desc": item["desc"],
                "value": last_known_values[vname],
                "prev_value": None,
                "status": "dimmed",
            })
        else:
            cards.append({
                "name": vname,
                "label": item["label"],
                "color": item["color"],
                "desc": item["desc"],
                "value": "待初始化",
                "prev_value": None,
                "status": "uninitialized",
            })

    return cards
