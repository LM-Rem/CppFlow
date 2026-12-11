from __future__ import annotations
import json
import os
import re
import shutil
import subprocess
import tempfile
from abc import ABC, abstractmethod
from pathlib import Path
from typing import Dict, Tuple

from models import TraceRequest, TraceResponse
from runtime_paths import get_gdb_tracer_script, get_temp_base_dir, resolve_toolchain
from trace_analyzer import analyze_raw_trace

GDB_TRACER_SCRIPT = get_gdb_tracer_script()
NO_WINDOW_FLAGS = getattr(subprocess, "CREATE_NO_WINDOW", 0) if os.name == "nt" else 0

# Basic local security guardrails against accidental destructive calls
FORBIDDEN_PATTERNS = [
    (r"\bsystem\s*\(", "出于安全限制，禁止调用 system()"),
    (r"\bpopen\s*\(", "出于安全限制，禁止调用 popen()"),
    (r"\bCreateProcess", "出于安全限制，禁止调用进程创建 API"),
    (r"\bfork\s*\(", "出于安全限制，禁止调用 fork()"),
    (r"\bexec[lv][pe]?\s*\(", "出于安全限制，禁止调用 exec*()"),
    (r"\bremove\s*\(", "出于安全限制，禁止删除文件 remove()"),
    (r"\bunlink\s*\(", "出于安全限制，禁止删除文件 unlink()"),
    (r"#\s*include\s*<\s*(?:windows\.h|winsock|sys/socket|filesystem|fstream)\s*>", "出于安全限制，禁止引入系统/文件/网络头文件"),
]

# Single-line unbuffered stdout preamble with `#line 1 "main.cpp"` so user line numbers stay 100% exact!
UNBUF_PREAMBLE = (
    '#include <cstdio>\n'
    'struct __CppFlowUnbuf { __CppFlowUnbuf() { std::setvbuf(stdout, nullptr, _IONBF, 0); } } static __cppflow_unbuf_init;\n'
    '#line 1 "main.cpp"\n'
)


def check_code_safety(code: str) -> str | None:
    for pattern, msg in FORBIDDEN_PATTERNS:
        if re.search(pattern, code):
            return msg
    return None


class SandboxRunner(ABC):
    """Extensible execution interface. LocalRunner runs native g++/gdb; DockerRunner can plug in for public deployment."""

    @abstractmethod
    def compile_and_trace(self, req: TraceRequest) -> TraceResponse:
        raise NotImplementedError


class LocalMinGWRunner(SandboxRunner):
    def __init__(self, compile_timeout: int = 12, run_timeout: int = 18):
        self.compile_timeout = compile_timeout
        self.run_timeout = run_timeout
        self.gpp, self.gdb, self.toolchain_bin, self.toolchain_mode = resolve_toolchain()

    def _build_env(self) -> Dict[str, str]:
        env = os.environ.copy()
        if self.toolchain_bin is not None:
            # Put bundled portable toolchain (and its opt/bin Python DLLs if present) first on PATH
            extra_paths = [str(self.toolchain_bin)]
            opt_bin = self.toolchain_bin.parent / "opt" / "bin"
            if opt_bin.exists():
                extra_paths.append(str(opt_bin))
            env["PATH"] = os.pathsep.join(extra_paths + [env.get("PATH", "")])
        return env

    def compile_and_trace(self, req: TraceRequest) -> TraceResponse:
        safety_err = check_code_safety(req.code)
        if safety_err:
            return TraceResponse(ok=False, error_type="security", error=safety_err)

        temp_base = get_temp_base_dir()
        work_dir = Path(tempfile.mkdtemp(prefix="cppflow_", dir=str(temp_base)))
        try:
            src_path = work_dir / "main.cpp"
            exe_path = work_dir / ("prog.exe" if os.name == "nt" else "prog")
            stdin_path = work_dir / "stdin.txt"
            stdout_path = work_dir / "stdout.txt"
            trace_json_path = work_dir / "trace_raw.json"

            src_path.write_text(UNBUF_PREAMBLE + req.code + "\n", encoding="utf-8")
            stdin_path.write_text(req.stdin or "", encoding="utf-8")
            stdout_path.write_text("", encoding="utf-8")

            base_env = self._build_env()

            # 1. Compile with debug info and no optimization so every line & variable is crisp
            compile_cmd = [
                self.gpp,
                "-g",
                "-O0",
                f"-std={req.cpp_standard}",
                "-fno-omit-frame-pointer",
                str(src_path),
                "-o",
                str(exe_path),
            ]
            try:
                comp = subprocess.run(
                    compile_cmd,
                    capture_output=True,
                    text=True,
                    encoding="utf-8",
                    errors="replace",
                    timeout=self.compile_timeout,
                    cwd=str(work_dir),
                    env=base_env,
                    creationflags=NO_WINDOW_FLAGS,
                )
            except subprocess.TimeoutExpired:
                return TraceResponse(ok=False, error_type="timeout", error="C++ 编译超时，请检查代码是否包含复杂模板循环。")

            if comp.returncode != 0:
                err_msg = (comp.stderr or comp.stdout or "编译失败").replace(str(work_dir) + os.sep, "")
                return TraceResponse(ok=False, error_type="compile", error=err_msg.strip())

            compile_warnings = (comp.stderr or "").replace(str(work_dir) + os.sep, "").strip()

            # 2. Execute under GDB Python tracer
            env = base_env.copy()
            env["CPPFLOW_SOURCE_FILE"] = "main.cpp"
            env["CPPFLOW_OUTPUT_JSON"] = str(trace_json_path)
            env["CPPFLOW_STDOUT_FILE"] = str(stdout_path)
            env["CPPFLOW_STDIN_FILE"] = str(stdin_path)
            env["CPPFLOW_MAX_STEPS"] = str(req.max_steps)

            tracer_script = get_gdb_tracer_script()
            gdb_cmd = [
                self.gdb,
                "--batch",
                "-q",
                "-x",
                str(tracer_script),
                str(exe_path),
            ]

            try:
                proc = subprocess.run(
                    gdb_cmd,
                    capture_output=True,
                    text=True,
                    encoding="utf-8",
                    errors="replace",
                    timeout=self.run_timeout,
                    cwd=str(work_dir),
                    env=env,
                    creationflags=NO_WINDOW_FLAGS,
                )
            except subprocess.TimeoutExpired:
                return TraceResponse(
                    ok=False,
                    error_type="timeout",
                    error=f"程序追踪超时（>{self.run_timeout}s），可能存在死循环或步数过多。",
                )

            if not trace_json_path.exists():
                detail = (proc.stderr or proc.stdout or "GDB 未生成轨迹文件").strip()
                return TraceResponse(ok=False, error_type="runtime", error=detail[:2000])

            raw_trace = json.loads(trace_json_path.read_text(encoding="utf-8"))
            analyzed = analyze_raw_trace(raw_trace, req.code)

            return TraceResponse(
                ok=analyzed["ok"],
                error_type=None if analyzed["ok"] else "runtime",
                error=analyzed.get("error"),
                compile_warnings=compile_warnings,
                truncated=analyzed["truncated"],
                total_steps=analyzed["total_steps"],
                stdout=analyzed["stdout"],
                viz_hints=analyzed["viz_hints"],
                flow_meta=analyzed.get("flow_meta", {}),
                steps=analyzed["steps"],
            )
        except Exception as exc:
            return TraceResponse(ok=False, error_type="internal", error=f"后端追踪异常: {exc}")
        finally:
            shutil.rmtree(work_dir, ignore_errors=True)
