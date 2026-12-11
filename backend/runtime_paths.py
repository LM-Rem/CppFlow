from __future__ import annotations
import os
import shutil
import sys
import tempfile
from pathlib import Path
from typing import Optional, Tuple


def is_frozen() -> bool:
    return bool(getattr(sys, "frozen", False))


def get_app_root() -> Path:
    """
    Return the application root directory:
      - In frozen portable mode (CppFlow.exe): folder containing CppFlow.exe
      - In development mode: repository root (parent of backend/)
    """
    if is_frozen():
        return Path(sys.executable).resolve().parent
    return Path(__file__).resolve().parent.parent


def get_frontend_dist() -> Optional[Path]:
    root = get_app_root()
    candidates = [
        root / "web",
        root / "frontend" / "dist",
    ]
    meipass = getattr(sys, "_MEIPASS", None)
    if meipass:
        candidates.append(Path(meipass) / "web")
    for c in candidates:
        if c.exists() and (c / "index.html").exists():
            return c
    return None


def get_gdb_tracer_script() -> Path:
    root = get_app_root()
    candidates = [
        root / "backend" / "gdb_tracer.py",
        Path(__file__).resolve().parent / "gdb_tracer.py",
    ]
    meipass = getattr(sys, "_MEIPASS", None)
    if meipass:
        candidates.append(Path(meipass) / "gdb_tracer.py")
    for c in candidates:
        if c.exists():
            return c
    return Path(__file__).resolve().parent / "gdb_tracer.py"


def resolve_toolchain() -> Tuple[str, str, Optional[Path], str]:
    """
    Locate g++ and gdb, strongly preferring a bundled portable MinGW64 toolchain
    so CppFlow runs identically on any Windows PC without system PATH setup.

    Returns: (gpp_path, gdb_path, bundled_bin_dir_or_None, mode: 'portable' | 'system')
    """
    root = get_app_root()
    exe_ext = ".exe" if os.name == "nt" else ""
    bundled_bins = [
        root / "toolchain" / "mingw64" / "bin",
        root / "mingw64" / "bin",
    ]
    for bin_dir in bundled_bins:
        gpp = bin_dir / f"g++{exe_ext}"
        gdb = bin_dir / f"gdb{exe_ext}"
        if gpp.exists() and gdb.exists():
            return str(gpp), str(gdb), bin_dir, "portable"

    gpp_sys = shutil.which("g++") or "g++"
    gdb_sys = shutil.which("gdb") or "gdb"
    return gpp_sys, gdb_sys, None, "system"


def get_temp_base_dir() -> Path:
    """
    In portable mode, prefer a local `.cache` directory beside CppFlow.exe (if writable)
    so temporary build artifacts remain self-contained inside the green folder.
    """
    if is_frozen():
        local_cache = get_app_root() / ".cache"
        try:
            local_cache.mkdir(parents=True, exist_ok=True)
            probe = local_cache / ".write_test"
            probe.write_text("ok", encoding="utf-8")
            probe.unlink(missing_ok=True)
            return local_cache
        except Exception:
            pass
    return Path(tempfile.gettempdir())


def get_user_data_dir() -> Path:
    """
    Return a persistent directory for user editor state (such as recent_files.json).
    Prefers `.cppflow` inside the application root so portable builds keep history
    across restarts and port changes; falls back to `~/.cppflow` if not writable.
    """
    candidates = [
        get_app_root() / ".cppflow",
        Path.home() / ".cppflow",
    ]
    for candidate in candidates:
        try:
            candidate.mkdir(parents=True, exist_ok=True)
            probe = candidate / ".write_test"
            probe.write_text("ok", encoding="utf-8")
            probe.unlink(missing_ok=True)
            return candidate
        except Exception:
            continue
    return Path(tempfile.gettempdir()) / "cppflow_user_data"
