"""
Local C++ file open/save manager and persistent Recent-10 files tracker.

- Uses native Windows Explorer file dialogs via Win32 `comdlg32` (ctypes) with zero
  tkinter dependency, so PyInstaller portable builds stay lean.
- Persists up to 10 most recently opened/saved `.cpp` files in `.cppflow/recent_files.json`.
- Supports UTF-8, UTF-8-BOM, and GB18030/GBK decoding for legacy Windows C++ files.
"""

from __future__ import annotations

import json
import os
import tempfile
import threading
import time
from pathlib import Path
from typing import Any, Dict, List, Literal, Optional, Tuple

from models import FileActionResponse, RecentFileItem
from runtime_paths import get_user_data_dir

MAX_RECENT_FILES = 10
MAX_FILE_BYTES = 512 * 1024  # 512 KB

_CPP_FILTER_WIN = (
    "C++ 源文件 (*.cpp;*.cc;*.cxx;*.c;*.h;*.hpp)\0"
    "*.cpp;*.cc;*.cxx;*.c;*.h;*.hpp\0"
    "所有文件 (*.*)\0*.*\0\0"
)


def _norm_key(path_str: str) -> str:
    return os.path.normcase(os.path.normpath(path_str))


def _is_win_dialog_supported() -> bool:
    return os.name == "nt"


def _show_win32_file_dialog(
    mode: Literal["open", "save"],
    title: str,
    initial_dir: Optional[str] = None,
    suggested_name: str = "",
) -> Tuple[Optional[str], Optional[str]]:
    """
    Invoke native Windows GetOpenFileNameW / GetSaveFileNameW in a dedicated STA thread
    with an invisible WS_EX_TOPMOST owner window so the dialog pops cleanly above the browser.

    Returns: (selected_path_or_None, error_message_or_None)
    """
    if os.name != "nt":
        return None, "当前系统不支持原生文件对话框"

    import ctypes
    from ctypes import wintypes

    COINIT_APARTMENTTHREADED = 0x2
    WS_EX_TOPMOST = 0x00000008
    OFN_OVERWRITEPROMPT = 0x00000002
    OFN_NOCHANGEDIR = 0x00000008
    OFN_PATHMUSTEXIST = 0x00000800
    OFN_FILEMUSTEXIST = 0x00001000
    OFN_EXPLORER = 0x00080000

    class OPENFILENAMEW(ctypes.Structure):
        _fields_ = [
            ("lStructSize", wintypes.DWORD),
            ("hwndOwner", wintypes.HWND),
            ("hInstance", wintypes.HINSTANCE),
            ("lpstrFilter", wintypes.LPCWSTR),
            ("lpstrCustomFilter", wintypes.LPWSTR),
            ("nMaxCustFilter", wintypes.DWORD),
            ("nFilterIndex", wintypes.DWORD),
            ("lpstrFile", wintypes.LPWSTR),
            ("nMaxFile", wintypes.DWORD),
            ("lpstrFileTitle", wintypes.LPWSTR),
            ("nMaxFileTitle", wintypes.DWORD),
            ("lpstrInitialDir", wintypes.LPCWSTR),
            ("lpstrTitle", wintypes.LPCWSTR),
            ("Flags", wintypes.DWORD),
            ("nFileOffset", wintypes.WORD),
            ("nFileExtension", wintypes.WORD),
            ("lpstrDefExt", wintypes.LPCWSTR),
            ("lCustData", ctypes.c_ssize_t),
            ("lpfnHook", ctypes.c_void_p),
            ("lpTemplateName", wintypes.LPCWSTR),
            ("pvReserved", ctypes.c_void_p),
            ("dwReserved", wintypes.DWORD),
            ("FlagsEx", wintypes.DWORD),
        ]

    result_holder: Dict[str, Optional[str]] = {"path": None, "error": None}

    def _run_dialog() -> None:
        ole32 = ctypes.windll.ole32
        user32 = ctypes.windll.user32
        comdlg32 = ctypes.windll.comdlg32

        user32.CreateWindowExW.argtypes = [
            wintypes.DWORD,
            wintypes.LPCWSTR,
            wintypes.LPCWSTR,
            wintypes.DWORD,
            ctypes.c_int,
            ctypes.c_int,
            ctypes.c_int,
            ctypes.c_int,
            wintypes.HWND,
            wintypes.HMENU,
            wintypes.HINSTANCE,
            wintypes.LPVOID,
        ]
        user32.CreateWindowExW.restype = wintypes.HWND
        user32.DestroyWindow.argtypes = [wintypes.HWND]
        user32.DestroyWindow.restype = wintypes.BOOL

        comdlg32.GetOpenFileNameW.argtypes = [ctypes.POINTER(OPENFILENAMEW)]
        comdlg32.GetOpenFileNameW.restype = wintypes.BOOL
        comdlg32.GetSaveFileNameW.argtypes = [ctypes.POINTER(OPENFILENAMEW)]
        comdlg32.GetSaveFileNameW.restype = wintypes.BOOL
        comdlg32.CommDlgExtendedError.argtypes = []
        comdlg32.CommDlgExtendedError.restype = wintypes.DWORD

        hr = ole32.CoInitializeEx(None, COINIT_APARTMENTTHREADED)
        com_initialized = hr in (0, 1)  # S_OK or S_FALSE
        owner_hwnd = None

        try:
            owner_hwnd = user32.CreateWindowExW(
                WS_EX_TOPMOST,
                "STATIC",
                "",
                0,
                0,
                0,
                0,
                0,
                None,
                None,
                None,
                None,
            )

            # Keep strong references to every ctypes buffer until dialog finishes
            max_file = 32768
            file_buf = ctypes.create_unicode_buffer(max_file)
            if mode == "save" and suggested_name:
                safe_name = os.path.basename(suggested_name).strip()[:240]
                if safe_name:
                    file_buf.value = safe_name

            filter_buf = ctypes.create_unicode_buffer(_CPP_FILTER_WIN)
            title_buf = ctypes.create_unicode_buffer(title)
            def_ext_buf = ctypes.create_unicode_buffer("cpp")
            init_dir_buf = (
                ctypes.create_unicode_buffer(initial_dir)
                if initial_dir and os.path.isdir(initial_dir)
                else None
            )

            ofn = OPENFILENAMEW()
            ofn.lStructSize = ctypes.sizeof(OPENFILENAMEW)
            ofn.hwndOwner = owner_hwnd
            ofn.lpstrFilter = ctypes.cast(filter_buf, wintypes.LPCWSTR)
            ofn.nFilterIndex = 1
            ofn.lpstrFile = ctypes.cast(file_buf, wintypes.LPWSTR)
            ofn.nMaxFile = max_file
            ofn.lpstrTitle = ctypes.cast(title_buf, wintypes.LPCWSTR)
            ofn.lpstrDefExt = ctypes.cast(def_ext_buf, wintypes.LPCWSTR)
            if init_dir_buf is not None:
                ofn.lpstrInitialDir = ctypes.cast(init_dir_buf, wintypes.LPCWSTR)

            if mode == "open":
                ofn.Flags = OFN_EXPLORER | OFN_FILEMUSTEXIST | OFN_PATHMUSTEXIST | OFN_NOCHANGEDIR
                ok = bool(comdlg32.GetOpenFileNameW(ctypes.byref(ofn)))
            else:
                ofn.Flags = OFN_EXPLORER | OFN_PATHMUSTEXIST | OFN_OVERWRITEPROMPT | OFN_NOCHANGEDIR
                ok = bool(comdlg32.GetSaveFileNameW(ctypes.byref(ofn)))

            if ok:
                result_holder["path"] = file_buf.value
            else:
                err_code = int(comdlg32.CommDlgExtendedError())
                if err_code != 0:
                    result_holder["error"] = f"打开系统文件对话框失败 (错误码 0x{err_code:X})"
        except Exception as exc:
            result_holder["error"] = f"调用系统文件对话框失败：{exc}"
        finally:
            if owner_hwnd:
                try:
                    user32.DestroyWindow(owner_hwnd)
                except Exception:
                    pass
            if com_initialized:
                try:
                    ole32.CoUninitialize()
                except Exception:
                    pass

    thread = threading.Thread(target=_run_dialog, name="cppflow-file-dialog", daemon=True)
    thread.start()
    thread.join()
    return result_holder["path"], result_holder["error"]


class LocalFileManager:
    """Handles reading/writing local `.cpp` files and maintaining the Recent 10 list."""

    def __init__(self, store_path: Optional[Path] = None, max_recent: int = MAX_RECENT_FILES):
        self.store_path = store_path or (get_user_data_dir() / "recent_files.json")
        self.max_recent = max_recent
        self._lock = threading.Lock()
        self._dialog_lock = threading.Lock()

    @property
    def dialog_supported(self) -> bool:
        return _is_win_dialog_supported()

    def _load_raw_recent(self) -> List[Dict[str, Any]]:
        if not self.store_path.exists():
            return []
        try:
            data = json.loads(self.store_path.read_text(encoding="utf-8"))
            if isinstance(data, list):
                return [item for item in data if isinstance(item, dict) and isinstance(item.get("path"), str)]
        except Exception:
            pass
        return []

    def _save_raw_recent(self, items: List[Dict[str, Any]]) -> None:
        self.store_path.parent.mkdir(parents=True, exist_ok=True)
        payload = json.dumps(items[: self.max_recent], ensure_ascii=False, indent=2)
        tmp_path = self.store_path.with_suffix(".json.tmp")
        tmp_path.write_text(payload, encoding="utf-8")
        os.replace(tmp_path, self.store_path)

    def _hydrate_recent(self, raw_items: List[Dict[str, Any]]) -> List[RecentFileItem]:
        result: List[RecentFileItem] = []
        for item in raw_items[: self.max_recent]:
            path_str = str(item.get("path", "")).strip()
            if not path_str:
                continue
            p = Path(path_str)
            exists = False
            size_bytes = int(item.get("size_bytes") or 0)
            try:
                if p.is_file():
                    exists = True
                    size_bytes = p.stat().st_size
            except OSError:
                exists = False
            action: Literal["open", "save"] = "save" if item.get("last_action") == "save" else "open"
            result.append(
                RecentFileItem(
                    path=path_str,
                    name=str(item.get("name") or p.name),
                    directory=str(item.get("directory") or p.parent),
                    last_opened=float(item.get("last_opened") or 0.0),
                    last_action=action,
                    size_bytes=size_bytes,
                    exists=exists,
                )
            )
        return result

    def list_recent(self) -> List[RecentFileItem]:
        with self._lock:
            raw = self._load_raw_recent()
        return self._hydrate_recent(raw)

    def record_recent(
        self,
        file_path: Path,
        action: Literal["open", "save"] = "open",
        size_bytes: Optional[int] = None,
    ) -> List[RecentFileItem]:
        resolved = file_path.resolve()
        resolved_str = str(resolved)
        key = _norm_key(resolved_str)
        actual_size = size_bytes
        if actual_size is None:
            try:
                actual_size = resolved.stat().st_size
            except OSError:
                actual_size = 0

        entry = {
            "path": resolved_str,
            "name": resolved.name,
            "directory": str(resolved.parent),
            "last_opened": time.time(),
            "last_action": action,
            "size_bytes": actual_size,
        }

        with self._lock:
            raw = self._load_raw_recent()
            filtered = [item for item in raw if _norm_key(str(item.get("path", ""))) != key]
            updated = [entry, *filtered][: self.max_recent]
            try:
                self._save_raw_recent(updated)
            except Exception:
                pass
        return self._hydrate_recent(updated)

    def remove_recent(self, path_str: Optional[str] = None) -> List[RecentFileItem]:
        with self._lock:
            if not path_str:
                updated: List[Dict[str, Any]] = []
            else:
                key = _norm_key(path_str)
                raw = self._load_raw_recent()
                updated = [item for item in raw if _norm_key(str(item.get("path", ""))) != key]
            try:
                self._save_raw_recent(updated)
            except Exception:
                pass
        return self._hydrate_recent(updated)

    def _resolve_initial_dir(self, explicit_dir: Optional[str]) -> Optional[str]:
        candidates: List[Path] = []
        if explicit_dir:
            p = Path(explicit_dir)
            candidates.append(p.parent if p.is_file() else p)
        recent = self.list_recent()
        for item in recent:
            if item.directory:
                candidates.append(Path(item.directory))
        candidates.append(Path.home() / "Desktop")
        candidates.append(Path.home())

        for c in candidates:
            try:
                if c.is_dir():
                    return str(c)
            except OSError:
                continue
        return None

    def open_file(self, path_str: str) -> FileActionResponse:
        cleaned = path_str.strip()
        if not cleaned:
            return FileActionResponse(
                ok=False,
                dialog_supported=self.dialog_supported,
                error="文件路径不能为空",
                recent_files=self.list_recent(),
            )
        try:
            target = Path(cleaned).expanduser().resolve()
        except Exception as exc:
            return FileActionResponse(
                ok=False,
                dialog_supported=self.dialog_supported,
                error=f"无效的文件路径：{exc}",
                recent_files=self.list_recent(),
            )

        if not target.exists():
            return FileActionResponse(
                ok=False,
                dialog_supported=self.dialog_supported,
                error=f"文件不存在或已被移动：{target}",
                path=str(target),
                name=target.name,
                recent_files=self.list_recent(),
            )
        if not target.is_file():
            return FileActionResponse(
                ok=False,
                dialog_supported=self.dialog_supported,
                error=f"目标不是有效文件：{target}",
                recent_files=self.list_recent(),
            )

        try:
            stat = target.stat()
            if stat.st_size > MAX_FILE_BYTES:
                return FileActionResponse(
                    ok=False,
                    dialog_supported=self.dialog_supported,
                    error=f"文件过大（{stat.st_size // 1024} KB），当前编辑器支持最大 {MAX_FILE_BYTES // 1024} KB 的源码文件",
                    recent_files=self.list_recent(),
                )
            raw_bytes = target.read_bytes()
        except OSError as exc:
            return FileActionResponse(
                ok=False,
                dialog_supported=self.dialog_supported,
                error=f"读取文件失败：{exc}",
                recent_files=self.list_recent(),
            )

        if b"\x00" in raw_bytes:
            return FileActionResponse(
                ok=False,
                dialog_supported=self.dialog_supported,
                error="检测到二进制文件，请选择 C++ 文本源码文件",
                recent_files=self.list_recent(),
            )

        content = ""
        detected_encoding = "utf-8"
        for enc in ("utf-8-sig", "utf-8", "gb18030", "latin-1"):
            try:
                content = raw_bytes.decode(enc)
                detected_encoding = "utf-8" if enc == "utf-8-sig" else enc
                break
            except UnicodeDecodeError:
                continue

        # Normalize CRLF/CR to LF for consistent Monaco line handling and g++ compilation
        content = content.replace("\r\n", "\n").replace("\r", "\n")

        recent = self.record_recent(target, action="open", size_bytes=len(raw_bytes))
        return FileActionResponse(
            ok=True,
            cancelled=False,
            dialog_supported=self.dialog_supported,
            path=str(target),
            name=target.name,
            directory=str(target.parent),
            content=content,
            encoding=detected_encoding,
            size_bytes=len(raw_bytes),
            modified_at=stat.st_mtime,
            recent_files=recent,
        )

    def save_file(self, path_str: str, content: str) -> FileActionResponse:
        cleaned = path_str.strip()
        if not cleaned:
            return FileActionResponse(
                ok=False,
                dialog_supported=self.dialog_supported,
                error="保存路径不能为空",
                recent_files=self.list_recent(),
            )
        try:
            target = Path(cleaned).expanduser().resolve()
        except Exception as exc:
            return FileActionResponse(
                ok=False,
                dialog_supported=self.dialog_supported,
                error=f"无效的保存路径：{exc}",
                recent_files=self.list_recent(),
            )

        if target.exists() and target.is_dir():
            return FileActionResponse(
                ok=False,
                dialog_supported=self.dialog_supported,
                error="目标路径是一个文件夹，无法保存",
                recent_files=self.list_recent(),
            )

        if not target.parent.exists():
            return FileActionResponse(
                ok=False,
                dialog_supported=self.dialog_supported,
                error=f"目标目录不存在：{target.parent}",
                recent_files=self.list_recent(),
            )

        encoded = content.encode("utf-8")
        if len(encoded) > MAX_FILE_BYTES:
            return FileActionResponse(
                ok=False,
                dialog_supported=self.dialog_supported,
                error=f"代码体积超出上限（最大 {MAX_FILE_BYTES // 1024} KB）",
                recent_files=self.list_recent(),
            )

        tmp_name: Optional[str] = None
        try:
            fd, tmp_name = tempfile.mkstemp(
                prefix=".cppflow_save_",
                suffix=".tmp",
                dir=str(target.parent),
            )
            with os.fdopen(fd, "wb") as fh:
                fh.write(encoded)
            os.replace(tmp_name, target)
            tmp_name = None
            stat = target.stat()
        except OSError as exc:
            if tmp_name:
                try:
                    os.unlink(tmp_name)
                except OSError:
                    pass
            return FileActionResponse(
                ok=False,
                dialog_supported=self.dialog_supported,
                error=f"保存文件失败：{exc}",
                recent_files=self.list_recent(),
            )

        recent = self.record_recent(target, action="save", size_bytes=len(encoded))
        return FileActionResponse(
            ok=True,
            cancelled=False,
            dialog_supported=self.dialog_supported,
            path=str(target),
            name=target.name,
            directory=str(target.parent),
            encoding="utf-8",
            size_bytes=len(encoded),
            modified_at=stat.st_mtime,
            recent_files=recent,
        )

    def open_via_dialog(self, initial_dir: Optional[str] = None) -> FileActionResponse:
        if not self.dialog_supported:
            return FileActionResponse(
                ok=False,
                dialog_supported=False,
                error="当前环境不支持后端原生文件对话框",
                recent_files=self.list_recent(),
            )
        if not self._dialog_lock.acquire(blocking=False):
            return FileActionResponse(
                ok=False,
                dialog_supported=True,
                error="文件选择对话框已打开，请先完成当前选择",
                recent_files=self.list_recent(),
            )
        try:
            resolved_dir = self._resolve_initial_dir(initial_dir)
            selected, err = _show_win32_file_dialog(
                mode="open",
                title="打开 C++ 源文件",
                initial_dir=resolved_dir,
            )
        finally:
            self._dialog_lock.release()

        if err:
            return FileActionResponse(
                ok=False,
                dialog_supported=True,
                error=err,
                recent_files=self.list_recent(),
            )
        if not selected:
            return FileActionResponse(
                ok=True,
                cancelled=True,
                dialog_supported=True,
                recent_files=self.list_recent(),
            )
        return self.open_file(selected)

    def save_via_dialog(
        self,
        content: str,
        suggested_name: str = "main.cpp",
        initial_dir: Optional[str] = None,
    ) -> FileActionResponse:
        if not self.dialog_supported:
            return FileActionResponse(
                ok=False,
                dialog_supported=False,
                error="当前环境不支持后端原生文件对话框",
                recent_files=self.list_recent(),
            )
        if not self._dialog_lock.acquire(blocking=False):
            return FileActionResponse(
                ok=False,
                dialog_supported=True,
                error="文件保存对话框已打开，请先完成当前操作",
                recent_files=self.list_recent(),
            )
        try:
            resolved_dir = self._resolve_initial_dir(initial_dir)
            selected, err = _show_win32_file_dialog(
                mode="save",
                title="保存 C++ 源文件",
                initial_dir=resolved_dir,
                suggested_name=suggested_name or "main.cpp",
            )
        finally:
            self._dialog_lock.release()

        if err:
            return FileActionResponse(
                ok=False,
                dialog_supported=True,
                error=err,
                recent_files=self.list_recent(),
            )
        if not selected:
            return FileActionResponse(
                ok=True,
                cancelled=True,
                dialog_supported=True,
                recent_files=self.list_recent(),
            )
        return self.save_file(selected, content)
