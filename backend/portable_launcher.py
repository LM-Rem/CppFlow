"""
Portable green-software entry point for CppFlow (packaged as CppFlow.exe).
- Auto-finds a free localhost port (8000..8100)
- Serves offline bundled React + Monaco UI & FastAPI + MinGW64 GDB tracer
- Auto-opens the default browser once healthy
- Cleans up local `.cache` on exit
"""

from __future__ import annotations
import argparse
import atexit
import os
import shutil
import socket
import sys
import threading
import time
import urllib.request
import webbrowser

import uvicorn

from main import app, runner
from runtime_paths import get_app_root, get_frontend_dist
from version import APP_VERSION


def _enable_utf8_console() -> None:
    if os.name == "nt":
        try:
            import ctypes
            ctypes.windll.kernel32.SetConsoleOutputCP(65001)
        except Exception:
            pass
    try:
        if hasattr(sys.stdout, "reconfigure"):
            sys.stdout.reconfigure(encoding="utf-8", errors="replace")
    except Exception:
        pass


def find_free_port(start: int = 8000, end: int = 8100) -> int:
    for port in range(start, end + 1):
        with socket.socket(socket.AF_INET, socket.SOCK_STREAM) as s:
            try:
                s.bind(("127.0.0.1", port))
                return port
            except OSError:
                continue
    with socket.socket(socket.AF_INET, socket.SOCK_STREAM) as s:
        s.bind(("127.0.0.1", 0))
        return int(s.getsockname()[1])


def open_browser_when_ready(url: str) -> None:
    health_url = f"{url}/api/health"
    for _ in range(80):
        time.sleep(0.15)
        try:
            with urllib.request.urlopen(health_url, timeout=1.0) as resp:
                if resp.status == 200:
                    webbrowser.open(url)
                    return
        except Exception:
            pass


def cleanup_cache() -> None:
    cache_dir = get_app_root() / ".cache"
    if cache_dir.exists():
        shutil.rmtree(cache_dir, ignore_errors=True)


def main() -> None:
    _enable_utf8_console()
    parser = argparse.ArgumentParser(description="CppFlow Portable Studio")
    parser.add_argument("--port", type=int, default=0, help="Port to bind (0 = auto free port)")
    parser.add_argument("--no-browser", action="store_true", help="Do not auto-open browser")
    args = parser.parse_args()

    atexit.register(cleanup_cache)

    port = args.port if args.port > 0 else find_free_port(8000, 8100)
    url = f"http://127.0.0.1:{port}"
    web_dir = get_frontend_dist()

    print("=" * 60)
    print(f"  CppFlow Studio v{APP_VERSION} — C++ 数据结构与算法流动可视化（绿色便携版）")
    print("=" * 60)
    print(f"  访问地址   : {url}")
    print(f"  工具链模式 : {runner.toolchain_mode} ({runner.gpp})")
    print(f"  前端资源   : {web_dir if web_dir else '未找到 web 目录!'}")
    print("  提示       : 关闭此窗口即可完全退出 CppFlow（零后台残留）")
    print("=" * 60, flush=True)

    if not args.no_browser:
        threading.Thread(target=open_browser_when_ready, args=(url,), daemon=True).start()

    uvicorn.run(
        app,
        host="127.0.0.1",
        port=port,
        log_level="warning",
        access_log=False,
    )


if __name__ == "__main__":
    main()
