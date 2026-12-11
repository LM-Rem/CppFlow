"""
GDB-embedded Python execution tracer for CppFlow.
Executed via: gdb --batch -q -x gdb_tracer.py <executable>
Environment variables consumed:
  CPPFLOW_SOURCE_FILE   : canonical path/basename of user source file (e.g. main.cpp)
  CPPFLOW_OUTPUT_JSON   : path to write raw trace JSON
  CPPFLOW_STDOUT_FILE   : path to program stdout capture file
  CPPFLOW_STDIN_FILE    : path to program stdin file
  CPPFLOW_MAX_STEPS     : max recorded user-source steps
"""

import gdb
import json
import os
import re
import traceback

SOURCE_FILE = os.environ.get("CPPFLOW_SOURCE_FILE", "main.cpp")
SOURCE_BASENAME = os.path.basename(SOURCE_FILE).lower()
OUTPUT_JSON = os.environ.get("CPPFLOW_OUTPUT_JSON", "trace_raw.json")
STDOUT_FILE = os.environ.get("CPPFLOW_STDOUT_FILE", "program_stdout.txt")
STDIN_FILE = os.environ.get("CPPFLOW_STDIN_FILE", "program_stdin.txt")
MAX_STEPS = int(os.environ.get("CPPFLOW_MAX_STEPS", "600"))
MAX_CONTAINER_ITEMS = 64
MAX_HEAP_NODES = 120

INT_CODES = (gdb.TYPE_CODE_INT, gdb.TYPE_CODE_ENUM, gdb.TYPE_CODE_BOOL)
FLOAT_CODES = (gdb.TYPE_CODE_FLT,)


def clean_type_name(type_str: str) -> str:
    s = str(type_str)
    s = re.sub(r"std::__cxx11::basic_string<char[^>]*>", "std::string", s)
    s = re.sub(r",\s*std::allocator<[^<>]+(?:<[^<>]*>)?\s*>", "", s)
    s = re.sub(r",\s*std::less<[^<>]+(?:<[^<>]*>)?\s*>", "", s)
    s = re.sub(r",\s*std::hash<[^<>]+(?:<[^<>]*>)?\s*>,\s*std::equal_to<[^<>]+(?:<[^<>]*>)?\s*>", "", s)
    s = re.sub(r",\s*std::deque<[^<>]+(?:<[^<>]*>)?\s*>", "", s)
    s = re.sub(r"\s+>", ">", s)
    return s.strip()


def is_user_sal(sal) -> bool:
    if not sal or not sal.symtab or not sal.symtab.filename:
        return False
    fname = os.path.basename(sal.symtab.filename).lower()
    return fname == SOURCE_BASENAME and sal.line > 0


def format_addr(addr_val) -> str:
    try:
        iv = int(addr_val)
        if iv == 0:
            return "0x0"
        return hex(iv)
    except Exception:
        return "0x0"


def is_valid_heap_ptr(addr_int: int) -> bool:
    return 0x10000 <= addr_int <= 0x7FFFFFFFFFFF


def safe_read_string(val) -> str:
    try:
        viz = gdb.default_visualizer(val)
        if viz is not None and hasattr(viz, "to_string"):
            s = str(viz.to_string())
            if len(s) >= 2 and s[0] == '"' and s[-1] == '"':
                return s[1:-1]
            return s
    except Exception:
        pass
    try:
        s = str(val)
        if len(s) >= 2 and s[0] == '"' and s[-1] == '"':
            return s[1:-1]
        return s
    except Exception:
        return "?"


def classify_stl_type(t_str: str):
    c = clean_type_name(t_str)
    if c.startswith("std::vector<std::vector<"):
        return "matrix"
    if c.startswith("std::vector<") or c.startswith("std::deque<") or c.startswith("std::list<") or c.startswith("std::array<"):
        return "array"
    if c.startswith("std::stack<"):
        return "stack"
    if c.startswith("std::queue<") or c.startswith("std::priority_queue<"):
        return "queue"
    if c.startswith("std::unordered_map<") or c.startswith("std::map<"):
        return "hash_map"
    if c.startswith("std::unordered_set<") or c.startswith("std::set<"):
        return "set"
    if c == "std::string" or "basic_string" in t_str:
        return "string"
    if c.startswith("std::pair<"):
        return "pair"
    return None


def extract_primitive(val):
    t = val.type.strip_typedefs()
    code = t.code
    if code == gdb.TYPE_CODE_BOOL:
        return bool(int(val))
    if code == gdb.TYPE_CODE_INT:
        if t.sizeof == 1 and str(t) in ("char", "signed char"):
            iv = int(val)
            if 32 <= iv <= 126:
                return f"'{chr(iv)}'"
            return iv
        return int(val)
    if code == gdb.TYPE_CODE_ENUM:
        return str(val)
    if code == gdb.TYPE_CODE_FLT:
        return round(float(val), 4)
    return str(val)


def extract_value_recursive(val, heap_map: dict, visited_addrs: set, depth: int = 0):
    if depth > 4:
        return {"kind": "scalar", "value": "...", "display": "..."}

    t = val.type.strip_typedefs()
    if t.code == gdb.TYPE_CODE_REF:
        try:
            val = val.referenced_value()
            t = val.type.strip_typedefs()
        except Exception:
            return {"kind": "scalar", "value": "<ref>", "display": "<ref>"}

    t_str = str(t)
    clean_t = clean_type_name(t_str)

    # 1. Primitives
    if t.code in (gdb.TYPE_CODE_INT, gdb.TYPE_CODE_BOOL, gdb.TYPE_CODE_ENUM, gdb.TYPE_CODE_FLT):
        pv = extract_primitive(val)
        return {"kind": "scalar", "value": pv, "display": str(pv)}

    # 2. Pointers
    if t.code == gdb.TYPE_CODE_PTR:
        try:
            addr_int = int(val)
        except Exception:
            addr_int = 0
        addr_hex = format_addr(addr_int)
        target_t = t.target().strip_typedefs()

        # C-string char*
        if str(target_t) in ("char", "const char") and is_valid_heap_ptr(addr_int):
            try:
                s = val.string(length=48)
                return {"kind": "scalar", "value": s, "display": f'"{s}"', "target_addr": addr_hex}
            except Exception:
                pass

        if is_valid_heap_ptr(addr_int) and target_t.code == gdb.TYPE_CODE_STRUCT:
            crawl_heap_struct(val, heap_map, visited_addrs)

        return {
            "kind": "pointer",
            "value": None if addr_int == 0 else addr_hex,
            "display": "nullptr" if addr_int == 0 else addr_hex,
            "target_addr": None if addr_int == 0 else addr_hex,
        }

    # 3. C-style Arrays
    if t.code == gdb.TYPE_CODE_ARRAY:
        try:
            lo, hi = t.range()
            length = min(max(0, hi - lo + 1), MAX_CONTAINER_ITEMS)
            elem_t = t.target().strip_typedefs()
            # char[] string
            if str(elem_t) == "char":
                try:
                    s = val.string(length=length)
                    return {"kind": "scalar", "value": s, "display": f'"{s}"'}
                except Exception:
                    pass
            # 2D C-array
            if elem_t.code == gdb.TYPE_CODE_ARRAY:
                rows = []
                for i in range(min(length, 24)):
                    row_res = extract_value_recursive(val[i], heap_map, visited_addrs, depth + 1)
                    rows.append(row_res.get("elements", []))
                return {
                    "kind": "matrix",
                    "elements": rows,
                    "display": f"{len(rows)}x{len(rows[0]) if rows else 0}",
                }
            elems = []
            for i in range(length):
                er = extract_value_recursive(val[i], heap_map, visited_addrs, depth + 1)
                elems.append(er.get("value") if er["kind"] in ("scalar", "pointer") else er)
            return {"kind": "array", "elements": elems, "display": f"[{len(elems)}]"}
        except Exception:
            return {"kind": "array", "elements": [], "display": "[]"}

    # 4. STL Containers via GDB pretty printers
    stl_kind = classify_stl_type(t_str)
    if stl_kind == "string":
        s = safe_read_string(val)
        return {"kind": "scalar", "value": s, "display": f'"{s}"'}

    if stl_kind == "pair":
        try:
            f = extract_value_recursive(val["first"], heap_map, visited_addrs, depth + 1)
            s = extract_value_recursive(val["second"], heap_map, visited_addrs, depth + 1)
            fv = f.get("value", f.get("display"))
            sv = s.get("value", s.get("display"))
            return {"kind": "scalar", "value": [fv, sv], "display": f"({fv}, {sv})"}
        except Exception:
            return {"kind": "scalar", "value": str(val), "display": str(val)}

    if stl_kind in ("array", "matrix", "stack", "queue", "set", "hash_map"):
        return extract_stl_container(val, stl_kind, clean_t, heap_map, visited_addrs, depth)

    # 5. User Struct / Class
    if t.code == gdb.TYPE_CODE_STRUCT:
        fields_list = []
        primary_val = None
        for f in t.fields():
            if f.artificial or f.is_base_class:
                continue
            try:
                fval = val[f.name]
                ft = fval.type.strip_typedefs()
                fr = extract_value_recursive(fval, heap_map, visited_addrs, depth + 1)
                is_ptr = ft.code == gdb.TYPE_CODE_PTR
                fields_list.append({
                    "name": f.name,
                    "type": clean_type_name(str(fval.type)),
                    "value": fr.get("display") if fr.get("kind") not in ("scalar", "pointer") else fr.get("value"),
                    "is_pointer": is_ptr,
                    "target_addr": fr.get("target_addr"),
                })
                if primary_val is None and not is_ptr and fr.get("kind") == "scalar":
                    primary_val = fr.get("display")
            except Exception:
                pass
        return {
            "kind": "struct",
            "fields": fields_list,
            "display": str(primary_val) if primary_val is not None else clean_t,
            "value": primary_val,
        }

    return {"kind": "scalar", "value": str(val), "display": str(val)}


def extract_stl_container(val, stl_kind: str, clean_t: str, heap_map: dict, visited_addrs: set, depth: int):
    try:
        # Handle std::priority_queue explicitly via underlying container `c`
        if clean_t.startswith("std::priority_queue<"):
            c_val = val["c"]
            res = extract_stl_container(c_val, "array", clean_type_name(str(c_val.type)), heap_map, visited_addrs, depth + 1)
            return {
                "kind": "queue",
                "elements": res.get("elements", []),
                "display": f"pq[{len(res.get('elements', []))}]",
            }

        viz = gdb.default_visualizer(val)
        if viz is None or not hasattr(viz, "children"):
            return {"kind": stl_kind, "elements": [], "entries": [], "display": "[]"}

        # Sanity check size from to_string() to avoid reading uninitialized garbage
        if hasattr(viz, "to_string"):
            desc = str(viz.to_string())
            m = re.search(r"(?:length|with)\s+(-?\d+)", desc)
            if m:
                cnt = int(m.group(1))
                if cnt < 0 or cnt > 100000:
                    return {"kind": stl_kind, "elements": [], "entries": [], "display": "<uninit>"}

        children = []
        for idx, (k, cv) in enumerate(viz.children()):
            if idx >= MAX_CONTAINER_ITEMS * 2:
                break
            children.append((k, cv))

        if stl_kind == "hash_map":
            entries = []
            # GDB libstdc++ map/unordered_map pretty printer yields alternating [0]=key, [1]=val, ...
            i = 0
            while i + 1 < len(children):
                _, kv = children[i]
                _, vv = children[i + 1]
                kr = extract_value_recursive(kv, heap_map, visited_addrs, depth + 1)
                vr = extract_value_recursive(vv, heap_map, visited_addrs, depth + 1)
                entries.append({
                    "key": kr.get("value", kr.get("display")),
                    "key_display": kr.get("display", str(kr.get("value"))),
                    "value": vr.get("value", vr.get("elements", vr.get("display"))),
                    "value_display": vr.get("display", str(vr.get("value"))),
                })
                i += 2
            return {
                "kind": "hash_map",
                "entries": entries,
                "display": f"{{{len(entries)}}}",
            }

        if stl_kind == "matrix":
            rows = []
            for _, rv in children[:24]:
                rr = extract_value_recursive(rv, heap_map, visited_addrs, depth + 1)
                rows.append(rr.get("elements", []))
            cols = max((len(r) for r in rows), default=0)
            return {
                "kind": "matrix",
                "elements": rows,
                "display": f"{len(rows)}x{cols}",
            }

        elems = []
        for _, cv in children[:MAX_CONTAINER_ITEMS]:
            er = extract_value_recursive(cv, heap_map, visited_addrs, depth + 1)
            if er["kind"] == "pointer":
                elems.append({
                    "__ptr__": True,
                    "addr": er.get("target_addr"),
                    "display": er.get("display"),
                })
            elif er["kind"] == "scalar":
                elems.append(er.get("value"))
            elif er["kind"] == "struct":
                elems.append(er.get("display"))
            else:
                elems.append(er.get("elements", er.get("display")))

        return {
            "kind": stl_kind,
            "elements": elems,
            "display": f"[{len(elems)}]",
        }
    except Exception:
        return {"kind": stl_kind, "elements": [], "entries": [], "display": "[]"}


def crawl_heap_struct(ptr_val, heap_map: dict, visited_addrs: set):
    """BFS crawl reachable heap-allocated user structs (linked list / tree / graph nodes)."""
    queue = [ptr_val]
    while queue and len(heap_map) < MAX_HEAP_NODES:
        cur_ptr = queue.pop(0)
        try:
            addr_int = int(cur_ptr)
        except Exception:
            continue
        if not is_valid_heap_ptr(addr_int):
            continue
        addr_hex = format_addr(addr_int)
        if addr_hex in visited_addrs:
            continue
        visited_addrs.add(addr_hex)

        try:
            obj = cur_ptr.dereference()
            t = obj.type.strip_typedefs()
            if t.code != gdb.TYPE_CODE_STRUCT:
                continue
        except Exception:
            continue

        clean_t = clean_type_name(str(obj.type))
        if clean_t.startswith("std::"):
            continue

        fields = []
        pointers = {}
        display_val = None
        preferred_names = ("val", "value", "data", "key", "id", "name", "weight", "label")

        for f in t.fields():
            if f.artificial or f.is_base_class:
                continue
            try:
                fval = obj[f.name]
                ft = fval.type.strip_typedefs()
                if ft.code == gdb.TYPE_CODE_PTR:
                    try:
                        p_int = int(fval)
                    except Exception:
                        p_int = 0
                    p_hex = format_addr(p_int) if is_valid_heap_ptr(p_int) else None
                    pointers[f.name] = p_hex
                    fields.append({
                        "name": f.name,
                        "type": clean_type_name(str(fval.type)),
                        "value": p_hex or "nullptr",
                        "is_pointer": True,
                        "target_addr": p_hex,
                    })
                    if p_hex and ft.target().strip_typedefs().code == gdb.TYPE_CODE_STRUCT:
                        queue.append(fval)
                else:
                    fr = extract_value_recursive(fval, heap_map, visited_addrs, depth=2)
                    f_disp = fr.get("display", str(fr.get("value")))
                    fields.append({
                        "name": f.name,
                        "type": clean_type_name(str(fval.type)),
                        "value": fr.get("value") if fr.get("kind") == "scalar" else f_disp,
                        "is_pointer": False,
                        "target_addr": None,
                    })
                    if f.name.lower() in preferred_names and display_val is None:
                        display_val = f_disp
            except Exception:
                pass

        if display_val is None:
            for fd in fields:
                if not fd["is_pointer"]:
                    display_val = str(fd["value"])
                    break
        if display_val is None:
            display_val = addr_hex[-4:]

        heap_map[addr_hex] = {
            "addr": addr_hex,
            "type": clean_t,
            "display_value": str(display_val),
            "fields": fields,
            "pointers": pointers,
        }


def capture_stack_and_heap(frame_last_line: dict):
    frames = []
    heap_map = {}
    visited_addrs = set()

    # Walk frames from newest to oldest, keep only user-source frames
    raw_frames = []
    f = gdb.selected_frame()
    while f is not None:
        sal = f.find_sal()
        if is_user_sal(sal):
            raw_frames.append((f, sal))
        f = f.older()

    raw_frames.reverse()  # oldest (main) -> newest (active)

    for depth_idx, (frame, sal) in enumerate(raw_frames):
        func_name = frame.name() or "unknown"
        fn_parts = [p.split("<")[0].strip() for p in func_name.split("::")]
        is_ctor_frame = len(fn_parts) >= 2 and fn_parts[-1] == fn_parts[-2]
        cur_line = sal.line
        frame_key = f"{depth_idx}:{func_name}"
        prev_frame_line = frame_last_line.get(frame_key)
        # Only keep a variable declared ON `cur_line` if we jumped BACKWARDS from inside a loop body
        # (prev_frame_line >= cur_line). Entering a nested `for` from above (prev_frame_line < cur_line)
        # is a brand-new loop entry where the loop variable still holds stale stack memory!
        is_loop_back = prev_frame_line is not None and prev_frame_line >= cur_line
        frame_last_line[frame_key] = cur_line

        locals_list = []
        seen_names = set()
        try:
            block = frame.block()
            # Walk up lexical blocks inside this function
            while block is not None:
                for sym in block:
                    if not (sym.is_variable or sym.is_argument):
                        continue
                    name = sym.name
                    if name in seen_names or name.startswith("__"):
                        continue
                    # Skip implicit `this` inside struct constructors so uninitialized heap garbage is never crawled!
                    if name == "this" and is_ctor_frame:
                        continue
                    if not sym.is_argument:
                        if sym.line > cur_line:
                            continue
                        if sym.line == cur_line and not is_loop_back:
                            continue
                    seen_names.add(name)
                    try:
                        val = sym.value(frame)
                        addr_str = None
                        try:
                            if val.address is not None:
                                addr_str = format_addr(int(val.address))
                        except Exception:
                            pass
                        res = extract_value_recursive(val, heap_map, visited_addrs, depth=0)
                        locals_list.append({
                            "name": name,
                            "type": clean_type_name(str(val.type)),
                            "kind": res.get("kind", "scalar"),
                            "addr": addr_str,
                            "value": res.get("value"),
                            "display_value": str(res.get("display", "")),
                            "target_addr": res.get("target_addr"),
                            "elements": res.get("elements"),
                            "entries": res.get("entries"),
                            "fields": res.get("fields"),
                        })
                    except Exception:
                        pass
                if block.function is not None:
                    break
                block = block.superblock
        except Exception:
            pass

        frames.append({
            "id": f"frame_{depth_idx}_{func_name}",
            "func": func_name,
            "line": cur_line,
            "depth": depth_idx,
            "locals": locals_list,
        })

    return frames, heap_map


def read_stdout_file() -> str:
    try:
        with open(STDOUT_FILE, "r", encoding="utf-8", errors="replace") as f:
            return f.read()
    except Exception:
        return ""


def main_trace():
    gdb.execute("set pagination off")
    gdb.execute("set confirm off")
    gdb.execute("set print elements 64")
    gdb.execute("set print repeats 0")

    # Skip standard library & compiler runtime internals for snappy stepping
    try:
        gdb.execute("skip -rfu ^std::")
        gdb.execute("skip -rfu ^__gnu_cxx::")
        gdb.execute("skip -rfu ^__gnu_debug::")
    except Exception:
        pass

    gdb.execute("break main")

    run_cmd = "run"
    if os.path.exists(STDIN_FILE):
        run_cmd += f' < "{STDIN_FILE}"'
    run_cmd += f' > "{STDOUT_FILE}" 2>&1'

    steps = []
    truncated = False
    runtime_error = None
    last_stdout = ""

    try:
        gdb.execute(run_cmd)
    except gdb.error as e:
        runtime_error = str(e)

    step_idx = 0
    prev_depth = 0
    prev_line = None
    frame_last_line = {}

    while step_idx < MAX_STEPS:
        try:
            inf = gdb.selected_inferior()
            if not inf or not inf.is_valid() or len(inf.threads()) == 0:
                break
            frame = gdb.selected_frame()
        except gdb.error:
            break

        sal = frame.find_sal()

        # If we landed outside user source (e.g. inside an inline/STL/CRT function), step back out
        guard = 0
        while not is_user_sal(sal) and guard < 40:
            guard += 1
            try:
                # Check if any older frame is in user code
                has_user_caller = False
                older = frame.older()
                while older is not None:
                    if is_user_sal(older.find_sal()):
                        has_user_caller = True
                        break
                    older = older.older()
                if has_user_caller:
                    gdb.execute("finish")
                else:
                    # Exited main into CRT startup teardown
                    frame = None
                    break
                inf = gdb.selected_inferior()
                if not inf or len(inf.threads()) == 0:
                    frame = None
                    break
                frame = gdb.selected_frame()
                sal = frame.find_sal()
            except gdb.error:
                frame = None
                break

        if frame is None or not is_user_sal(sal):
            break

        frames, heap_map = capture_stack_and_heap(frame_last_line)
        cur_depth = len(frames)
        # Clear last-line history for deeper frames that have returned
        for fk in list(frame_last_line.keys()):
            if int(fk.split(":")[0]) >= cur_depth:
                del frame_last_line[fk]
        cur_line = sal.line
        cur_func = frame.name() or "main"

        cur_stdout = read_stdout_file()
        stdout_delta = cur_stdout[len(last_stdout):] if cur_stdout.startswith(last_stdout) else cur_stdout
        last_stdout = cur_stdout

        ev = "line"
        if step_idx > 0:
            if cur_depth > prev_depth:
                ev = "call"
            elif cur_depth < prev_depth:
                ev = "return"

        # Avoid duplicate consecutive snapshots on identical line & identical state (e.g. implicit destructors)
        steps.append({
            "step": step_idx,
            "line": cur_line,
            "prev_line": prev_line,
            "func": cur_func,
            "event": ev,
            "stdout": cur_stdout,
            "stdout_delta": stdout_delta,
            "frames": frames,
            "heap": heap_map,
        })

        step_idx += 1
        prev_depth = cur_depth
        prev_line = cur_line

        try:
            gdb.execute("step")
        except gdb.error as e:
            msg = str(e)
            if "not being run" not in msg.lower() and "exited" not in msg.lower():
                runtime_error = msg
            break
    else:
        truncated = True

    final_stdout = read_stdout_file()
    if steps and final_stdout != steps[-1]["stdout"]:
        # Append final exit state capturing last stdout flush
        last = steps[-1]
        steps.append({
            "step": len(steps),
            "line": last["line"],
            "prev_line": last["line"],
            "func": last["func"],
            "event": "exit",
            "stdout": final_stdout,
            "stdout_delta": final_stdout[len(last["stdout"]):] if final_stdout.startswith(last["stdout"]) else final_stdout,
            "frames": last["frames"],
            "heap": last["heap"],
        })

    result = {
        "ok": runtime_error is None,
        "error": runtime_error,
        "truncated": truncated,
        "stdout": final_stdout,
        "steps": steps,
    }

    with open(OUTPUT_JSON, "w", encoding="utf-8") as f:
        json.dump(result, f, ensure_ascii=False)


try:
    main_trace()
except Exception as exc:
    with open(OUTPUT_JSON, "w", encoding="utf-8") as f:
        json.dump({
            "ok": False,
            "error": f"Tracer exception: {exc}\n{traceback.format_exc()}",
            "truncated": False,
            "stdout": read_stdout_file(),
            "steps": [],
        }, f, ensure_ascii=False)
finally:
    try:
        gdb.execute("quit")
    except Exception:
        pass
