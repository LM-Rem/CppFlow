"""
Dual-source (Gitee-first + GitHub fallback) green-software updater for CppFlow Studio.

Key design points:
- Queries Gitee Release API first (fast in China) and falls back to GitHub Release API.
- Prefers lightweight update packages (`CppFlow-Update-v*.zip`, ~15 MB, no MinGW toolchain)
  so updates fit cleanly under Gitee's 100 MB attachment limit and finish in seconds.
- Verifies SHA256 checksum when `.sha256` asset or release-body checksum is available.
- Stages extracted files in the OS temp folder (outside `.cache/`) and launches an external
  PowerShell updater script that waits for `CppFlow.exe` to exit, atomically replaces only
  app binaries/assets while preserving `toolchain/` and `.cppflow/`, rolls back on error,
  and relaunches the updated `CppFlow.exe`.
"""

from __future__ import annotations

import hashlib
import json
import os
import re
import shutil
import subprocess
import sys
import tempfile
import threading
import time
import urllib.error
import urllib.request
import zipfile
from pathlib import Path
from typing import Any, Dict, List, Literal, Optional, Tuple

from models import UpdateCheckResponse, UpdateStatusResponse
from runtime_paths import get_app_root, is_frozen
from version import (
    APP_VERSION,
    GITEE_RELEASES_API,
    GITEE_RELEASES_URL,
    GITEE_REPO_URL,
    GITHUB_RELEASES_API,
    GITHUB_RELEASES_URL,
    GITHUB_REPO_URL,
)

UpdateSource = Literal["auto", "gitee", "github"]

_USER_AGENT = f"CppFlow-Studio/{APP_VERSION} (Windows Portable Updater)"
_SEMVER_RE = re.compile(r"v?(\d+)(?:\.(\d+))?(?:\.(\d+))?(?:[-+].*)?$", re.IGNORECASE)
_SHA256_RE = re.compile(r"\b([0-9a-fA-F]{64})\b")
_MAX_UPDATE_BYTES = 350 * 1024 * 1024  # 350 MB hard cap


def parse_version(ver: str) -> Tuple[int, int, int]:
    m = _SEMVER_RE.search((ver or "").strip())
    if not m:
        return (0, 0, 0)
    return (
        int(m.group(1) or 0),
        int(m.group(2) or 0),
        int(m.group(3) or 0),
    )


def is_newer_version(remote_ver: str, local_ver: str = APP_VERSION) -> bool:
    return parse_version(remote_ver) > parse_version(local_ver)


def _http_get_json(url: str, timeout: float = 8.0) -> Tuple[Optional[Dict[str, Any]], Optional[int], Optional[str]]:
    req = urllib.request.Request(
        url,
        headers={
            "User-Agent": _USER_AGENT,
            "Accept": "application/json",
        },
    )
    try:
        with urllib.request.urlopen(req, timeout=timeout) as resp:
            raw = resp.read().decode("utf-8", errors="replace")
            data = json.loads(raw)
            if isinstance(data, dict):
                return data, int(resp.status), None
            return None, int(resp.status), "返回的 Release 数据格式无效"
    except urllib.error.HTTPError as exc:
        return None, int(exc.code), f"HTTP {exc.code}"
    except urllib.error.URLError as exc:
        return None, None, f"网络不可达 ({exc.reason})"
    except Exception as exc:
        return None, None, str(exc)


def _http_get_text(url: str, timeout: float = 8.0) -> Optional[str]:
    req = urllib.request.Request(url, headers={"User-Agent": _USER_AGENT})
    try:
        with urllib.request.urlopen(req, timeout=timeout) as resp:
            return resp.read(32768).decode("utf-8", errors="replace")
    except Exception:
        return None


def _select_release_assets(
    assets: List[Dict[str, Any]],
) -> Tuple[Optional[Dict[str, Any]], str, Optional[str]]:
    """
    Pick the best downloadable update archive and optional `.sha256` checksum URL.
    Returns: (asset_dict_or_None, asset_kind: 'update'|'portable'|'none', sha256_url_or_None)
    """
    update_zip: Optional[Dict[str, Any]] = None
    portable_zip: Optional[Dict[str, Any]] = None
    any_zip: Optional[Dict[str, Any]] = None
    sha_urls: Dict[str, str] = {}
    generic_sha_url: Optional[str] = None

    for asset in assets:
        if not isinstance(asset, dict):
            continue
        name = str(asset.get("name") or "").strip()
        url = str(asset.get("browser_download_url") or "").strip()
        if not name or not url:
            continue
        lower = name.lower()

        if lower.endswith(".sha256") or lower == "sha256sums.txt":
            if lower.endswith(".sha256"):
                base_zip = lower[: -len(".sha256")]
                sha_urls[base_zip] = url
            else:
                generic_sha_url = url
            continue

        if lower.endswith(".zip"):
            if "update" in lower and update_zip is None:
                update_zip = asset
            elif "portable" in lower and portable_zip is None:
                portable_zip = asset
            elif any_zip is None:
                any_zip = asset

    chosen = update_zip or portable_zip or any_zip
    if not chosen:
        return None, "none", None

    kind = "update" if chosen is update_zip else "portable"
    chosen_lower = str(chosen.get("name") or "").strip().lower()
    sha_url = sha_urls.get(chosen_lower) or generic_sha_url
    return chosen, kind, sha_url


def _extract_sha256_for_asset(text: str, asset_name: str) -> Optional[str]:
    if not text:
        return None
    target_lower = asset_name.lower()
    for line in text.splitlines():
        line_s = line.strip()
        if not line_s:
            continue
        if target_lower in line_s.lower():
            m = _SHA256_RE.search(line_s)
            if m:
                return m.group(1).lower()
    # Fallback: if single-line sha256 file or explicit "SHA256:" marker in release body
    for line in text.splitlines():
        if "sha256" in line.lower() or len(line.strip()) == 64:
            m = _SHA256_RE.search(line)
            if m:
                return m.group(1).lower()
    return None


def _safe_extract_zip(zip_path: Path, dest_dir: Path) -> Path:
    """
    Extract zip securely (preventing Zip Slip) and unwrap a single top-level directory
    if `CppFlow.exe` resides one level down.
    """
    dest_resolved = dest_dir.resolve()
    dest_resolved.mkdir(parents=True, exist_ok=True)

    with zipfile.ZipFile(zip_path, "r") as zf:
        for member in zf.infolist():
            member_path = (dest_resolved / member.filename).resolve()
            if not str(member_path).startswith(str(dest_resolved) + os.sep) and member_path != dest_resolved:
                raise ValueError(f"检测到非法压缩包路径：{member.filename}")
        zf.extractall(dest_resolved)

    if (dest_resolved / "CppFlow.exe").is_file():
        return dest_resolved

    # Check if wrapped in a single folder such as CppFlow-Portable/
    children = [p for p in dest_resolved.iterdir() if p.is_dir() and p.name != "__MACOSX"]
    if len(children) == 1 and (children[0] / "CppFlow.exe").is_file():
        return children[0]

    raise ValueError("更新包中未找到 CppFlow.exe，可能不是有效的 Windows 更新包")


def _compute_file_sha256(file_path: Path) -> str:
    h = hashlib.sha256()
    with file_path.open("rb") as fh:
        while True:
            chunk = fh.read(256 * 1024)
            if not chunk:
                break
            h.update(chunk)
    return h.hexdigest().lower()


def _build_windows_apply_script(
    old_pid: int,
    app_dir: Path,
    payload_dir: Path,
    stage_root: Path,
    relaunch_args: List[str],
) -> str:
    """
    Generate a self-contained PowerShell script that:
      1. Waits for the running CppFlow.exe process to exit.
      2. Moves replaceable runtime items (CppFlow.exe, _internal, web, backend) to a backup folder.
      3. Preserves `toolchain/` (550MB MinGW64) and `.cppflow/` (user recent files).
      4. Copies new payload items into place; automatically rolls back if anything fails.
      5. Relaunches the updated CppFlow.exe and cleans up temp staging files.
    """
    app_str = str(app_dir).replace("'", "''")
    payload_str = str(payload_dir).replace("'", "''")
    stage_str = str(stage_root).replace("'", "''")
    args_ps = ", ".join("'" + a.replace("'", "''") + "'" for a in relaunch_args)

    return f"""$ErrorActionPreference = 'Stop'
$OldPid = {old_pid}
$AppDir = '{app_str}'
$PayloadDir = '{payload_str}'
$StageRoot = '{stage_str}'
$RelaunchArgs = @({args_ps})

Write-Host '======================================================' -ForegroundColor Cyan
Write-Host '  CppFlow Studio 正在应用绿色版更新，请稍候...' -ForegroundColor Cyan
Write-Host '======================================================' -ForegroundColor Cyan

# 1. Wait for previous CppFlow.exe to exit cleanly (max 25s)
for ($i = 0; $i -lt 50; $i++) {{
    $proc = Get-Process -Id $OldPid -ErrorAction SilentlyContinue
    if (-not $proc) {{ break }}
    Start-Sleep -Milliseconds 500
}}
Start-Sleep -Milliseconds 400

$BackupDir = Join-Path $AppDir ('.update_backup_' + (Get-Date -Format 'yyyyMMdd_HHmmss'))
$ReplaceItems = @('CppFlow.exe', '_internal', 'web', 'backend', '使用说明.txt')
$MovedItems = @()

try {{
    New-Item -ItemType Directory -Force -Path $BackupDir | Out-Null

    # 2. Backup existing app binaries/assets (NEVER touch toolchain/ or .cppflow/)
    foreach ($item in $ReplaceItems) {{
        $src = Join-Path $AppDir $item
        if (Test-Path $src) {{
            $dst = Join-Path $BackupDir $item
            Move-Item -Path $src -Destination $dst -Force
            $MovedItems += $item
        }}
    }}

    # 3. Copy updated payload into AppDir (skip toolchain/ and .cppflow/ if already present)
    $payloadEntries = Get-ChildItem -Path $PayloadDir -Force
    foreach ($entry in $payloadEntries) {{
        $name = $entry.Name
        if ($name -eq '.cppflow' -or $name -eq '.cache') {{ continue }}
        if ($name -eq 'toolchain' -and (Test-Path (Join-Path $AppDir 'toolchain'))) {{ continue }}
        $target = Join-Path $AppDir $name
        if (Test-Path $target) {{
            Remove-Item -Path $target -Recurse -Force
        }}
        Copy-Item -Path $entry.FullName -Destination $target -Recurse -Force
    }}

    # 4. Success -> remove backup & staging directory
    if (Test-Path $BackupDir) {{
        Remove-Item -Path $BackupDir -Recurse -Force -ErrorAction SilentlyContinue
    }}
    if (Test-Path $StageRoot) {{
        Remove-Item -Path $StageRoot -Recurse -Force -ErrorAction SilentlyContinue
    }}

    Write-Host '更新完成！正在重新启动 CppFlow Studio...' -ForegroundColor Green
}} catch {{
    Write-Host ("更新失败，正在自动回滚至旧版本: " + $_.Exception.Message) -ForegroundColor Red
    foreach ($item in $MovedItems) {{
        $bak = Join-Path $BackupDir $item
        $orig = Join-Path $AppDir $item
        if (Test-Path $orig) {{
            Remove-Item -Path $orig -Recurse -Force -ErrorAction SilentlyContinue
        }}
        if (Test-Path $bak) {{
            Move-Item -Path $bak -Destination $orig -Force -ErrorAction SilentlyContinue
        }}
    }}
    Start-Sleep -Seconds 3
}}

# 5. Relaunch CppFlow.exe
$ExePath = Join-Path $AppDir 'CppFlow.exe'
if (Test-Path $ExePath) {{
    if ($RelaunchArgs.Count -gt 0) {{
        Start-Process -FilePath $ExePath -WorkingDirectory $AppDir -ArgumentList $RelaunchArgs
    }} else {{
        Start-Process -FilePath $ExePath -WorkingDirectory $AppDir
    }}
}}

# Self-delete script
Remove-Item -Path $MyInvocation.MyCommand.Path -Force -ErrorAction SilentlyContinue
"""


class PortableUpdater:
    """Manages update checking, background download/verification, and Windows self-replacement."""

    def __init__(self) -> None:
        self._lock = threading.Lock()
        self._last_check: Optional[UpdateCheckResponse] = None
        self._status = UpdateStatusResponse(
            status="idle",
            progress=0.0,
            current_version=APP_VERSION,
            is_portable=is_frozen(),
            can_apply=False,
        )
        self._stage_root: Optional[Path] = None
        self._payload_dir: Optional[Path] = None
        self._download_thread: Optional[threading.Thread] = None

    def get_status(self) -> UpdateStatusResponse:
        with self._lock:
            return self._status.model_copy(deep=True)

    def _query_single_source(
        self,
        source: Literal["gitee", "github"],
    ) -> Tuple[Optional[UpdateCheckResponse], Optional[int], Optional[str]]:
        api_url = GITEE_RELEASES_API if source == "gitee" else GITHUB_RELEASES_API
        releases_page = GITEE_RELEASES_URL if source == "gitee" else GITHUB_RELEASES_URL
        data, http_status, err = _http_get_json(api_url, timeout=8.0)
        if data is None:
            return None, http_status, err

        tag_name = str(data.get("tag_name") or "").strip()
        if not tag_name:
            return None, http_status, "Release 缺少版本号标签"

        release_name = str(data.get("name") or tag_name).strip()
        body = str(data.get("body") or "").strip()
        published_at = str(data.get("published_at") or data.get("created_at") or "").strip()
        html_url = str(data.get("html_url") or "").strip()
        if not html_url:
            html_url = f"{GITEE_REPO_URL}/releases/tag/{tag_name}" if source == "gitee" else f"{GITHUB_REPO_URL}/releases/tag/{tag_name}"

        assets = data.get("assets") if isinstance(data.get("assets"), list) else []
        chosen_asset, asset_kind, sha_url = _select_release_assets(assets)
        asset_name = str(chosen_asset.get("name") or "") if chosen_asset else None
        download_url = str(chosen_asset.get("browser_download_url") or "") if chosen_asset else None
        asset_size = int(chosen_asset.get("size") or 0) if chosen_asset and chosen_asset.get("size") else 0

        expected_sha256: Optional[str] = None
        if asset_name:
            if sha_url:
                sha_text = _http_get_text(sha_url, timeout=6.0)
                if sha_text:
                    expected_sha256 = _extract_sha256_for_asset(sha_text, asset_name)
            if not expected_sha256 and body:
                expected_sha256 = _extract_sha256_for_asset(body, asset_name)

        has_update = is_newer_version(tag_name, APP_VERSION)
        resp = UpdateCheckResponse(
            ok=True,
            current_version=APP_VERSION,
            latest_version=tag_name.lstrip("vV"),
            tag_name=tag_name,
            has_update=has_update,
            no_release=False,
            is_portable=is_frozen(),
            source_used=source,
            release_name=release_name,
            release_notes=body,
            published_at=published_at,
            release_url=html_url or releases_page,
            asset_name=asset_name,
            asset_kind=asset_kind,
            download_url=download_url,
            asset_size=asset_size,
            sha256=expected_sha256,
            github_url=GITHUB_RELEASES_URL,
            gitee_url=GITEE_RELEASES_URL,
            message=(
                f"发现新版本 {tag_name}（来源：{'Gitee' if source == 'gitee' else 'GitHub'}）"
                if has_update
                else f"当前已是最新版本 (v{APP_VERSION})"
            ),
        )
        return resp, http_status, None

    def check_for_updates(self, preferred_source: UpdateSource = "auto") -> UpdateCheckResponse:
        order: List[Literal["gitee", "github"]] = (
            ["gitee", "github"]
            if preferred_source == "auto"
            else [preferred_source]
        )
        errors: List[str] = []
        saw_404 = False

        for src in order:
            resp, status_code, err = self._query_single_source(src)
            if resp is not None:
                with self._lock:
                    self._last_check = resp
                return resp
            if status_code == 404:
                saw_404 = True
            label = "Gitee" if src == "gitee" else "GitHub"
            errors.append(f"{label}: {err or '未知错误'}")

        if saw_404 and not any("网络" in e for e in errors):
            return UpdateCheckResponse(
                ok=True,
                current_version=APP_VERSION,
                latest_version=APP_VERSION,
                has_update=False,
                no_release=True,
                is_portable=is_frozen(),
                github_url=GITHUB_RELEASES_URL,
                gitee_url=GITEE_RELEASES_URL,
                message="仓库尚未发布任何 Release 版本，发布第一个 Release 后即可自动检测更新。",
            )

        return UpdateCheckResponse(
            ok=False,
            current_version=APP_VERSION,
            has_update=False,
            no_release=False,
            is_portable=is_frozen(),
            github_url=GITHUB_RELEASES_URL,
            gitee_url=GITEE_RELEASES_URL,
            error="检查更新失败（" + "；".join(errors) + "）",
            message="无法连接到更新源，请检查网络或稍后重试。",
        )

    def start_download(
        self,
        download_url: Optional[str] = None,
        target_version: Optional[str] = None,
        source: Optional[str] = None,
        expected_sha256: Optional[str] = None,
    ) -> UpdateStatusResponse:
        with self._lock:
            if self._status.status in ("downloading", "verifying", "extracting", "applying"):
                return self._status.model_copy(deep=True)

            if not download_url and self._last_check:
                download_url = self._last_check.download_url
                target_version = target_version or self._last_check.latest_version
                source = source or self._last_check.source_used
                expected_sha256 = expected_sha256 or self._last_check.sha256

            if not download_url:
                self._status = UpdateStatusResponse(
                    status="error",
                    progress=0.0,
                    current_version=APP_VERSION,
                    is_portable=is_frozen(),
                    can_apply=False,
                    error="未找到可下载的更新包链接，请先检查更新或前往 Release 页面手动下载。",
                    message="缺少更新包下载链接",
                )
                return self._status.model_copy(deep=True)

            self._stage_root = None
            self._payload_dir = None
            self._status = UpdateStatusResponse(
                status="downloading",
                progress=0.0,
                downloaded_bytes=0,
                total_bytes=0,
                current_version=APP_VERSION,
                target_version=target_version,
                source=source,
                is_portable=is_frozen(),
                can_apply=False,
                sha256_verified=False,
                message="正在连接更新服务器并下载更新包…",
            )

        worker = threading.Thread(
            target=self._download_and_stage_worker,
            args=(download_url, target_version, source, expected_sha256),
            name="cppflow-update-downloader",
            daemon=True,
        )
        self._download_thread = worker
        worker.start()
        return self.get_status()

    def _download_and_stage_worker(
        self,
        download_url: str,
        target_version: Optional[str],
        source: Optional[str],
        expected_sha256: Optional[str],
    ) -> None:
        stage_root = Path(tempfile.mkdtemp(prefix="cppflow_update_stage_"))
        zip_path = stage_root / "update.zip"
        extract_dir = stage_root / "extracted"

        try:
            req = urllib.request.Request(download_url, headers={"User-Agent": _USER_AGENT})
            with urllib.request.urlopen(req, timeout=25.0) as resp:
                total = int(resp.headers.get("Content-Length") or 0)
                if total > _MAX_UPDATE_BYTES:
                    raise ValueError(f"更新包体积异常 ({total // (1024 * 1024)} MB)，已取消下载")

                downloaded = 0
                with zip_path.open("wb") as fh:
                    while True:
                        chunk = resp.read(128 * 1024)
                        if not chunk:
                            break
                        fh.write(chunk)
                        downloaded += len(chunk)
                        if downloaded > _MAX_UPDATE_BYTES:
                            raise ValueError("更新包超过允许体积上限，已中止下载")
                        pct = (downloaded / total * 100.0) if total > 0 else 0.0
                        with self._lock:
                            self._status.downloaded_bytes = downloaded
                            self._status.total_bytes = total
                            self._status.progress = round(min(99.0, pct), 1)
                            self._status.message = (
                                f"正在下载更新包 ({downloaded / (1024 * 1024):.1f} / {total / (1024 * 1024):.1f} MB)…"
                                if total > 0
                                else f"正在下载更新包 ({downloaded / (1024 * 1024):.1f} MB)…"
                            )

            # Verify SHA256 if provided
            sha_verified = False
            if expected_sha256:
                with self._lock:
                    self._status.status = "verifying"
                    self._status.progress = 99.2
                    self._status.message = "正在校验更新包 SHA256 完整性…"
                actual = _compute_file_sha256(zip_path)
                if actual.lower() != expected_sha256.strip().lower():
                    raise ValueError(
                        f"SHA256 校验失败（期望 {expected_sha256[:12]}…，实际 {actual[:12]}…），已丢弃损坏文件"
                    )
                sha_verified = True

            # Extract safely
            with self._lock:
                self._status.status = "extracting"
                self._status.progress = 99.6
                self._status.message = "正在解压并校验更新文件结构…"
            payload_dir = _safe_extract_zip(zip_path, extract_dir)

            with self._lock:
                self._stage_root = stage_root
                self._payload_dir = payload_dir
                self._status.status = "ready_to_apply"
                self._status.progress = 100.0
                self._status.sha256_verified = sha_verified
                self._status.can_apply = is_frozen() and os.name == "nt"
                self._status.message = (
                    "更新包已下载并校验完毕，点击「立即应用并重启」即可完成更新（保留本地工具链与最近文件记录）。"
                    if self._status.can_apply
                    else "更新包已下载并校验完毕（开发模式不会覆盖源码，仅绿色便携版 CppFlow.exe 支持原地热替换）。"
                )
        except Exception as exc:
            shutil.rmtree(stage_root, ignore_errors=True)
            with self._lock:
                self._stage_root = None
                self._payload_dir = None
                self._status.status = "error"
                self._status.can_apply = False
                self._status.error = str(exc)
                self._status.message = f"下载或准备更新失败：{exc}"

    def apply_staged_update(self) -> UpdateStatusResponse:
        if os.name != "nt" or not is_frozen():
            return UpdateStatusResponse(
                status="error",
                progress=0.0,
                current_version=APP_VERSION,
                is_portable=is_frozen(),
                can_apply=False,
                error="当前为开发模式，仅 Windows 绿色便携版 (CppFlow.exe) 支持一键热替换更新。",
                message="开发模式不支持原地替换",
            )

        with self._lock:
            if self._status.status != "ready_to_apply" or not self._payload_dir or not self._stage_root:
                return UpdateStatusResponse(
                    status="error",
                    progress=self._status.progress,
                    current_version=APP_VERSION,
                    is_portable=True,
                    can_apply=False,
                    error="尚未准备好更新包，请先下载更新。",
                    message="未找到已解压的更新包",
                )
            payload_dir = self._payload_dir
            stage_root = self._stage_root
            self._status.status = "applying"
            self._status.can_apply = False
            self._status.message = "正在启动更新程序并重启 CppFlow Studio…"

        app_dir = get_app_root()
        relaunch_args = [a for a in sys.argv[1:] if a.strip()]
        script_content = _build_windows_apply_script(
            old_pid=os.getpid(),
            app_dir=app_dir,
            payload_dir=payload_dir,
            stage_root=stage_root,
            relaunch_args=relaunch_args,
        )

        script_path = Path(tempfile.gettempdir()) / f"cppflow_apply_update_{os.getpid()}.ps1"
        # Write UTF-8 with BOM so Windows PowerShell 5.1 renders Chinese output cleanly
        script_path.write_text(script_content, encoding="utf-8-sig")

        creationflags = (
            getattr(subprocess, "CREATE_NEW_CONSOLE", 0)
            | getattr(subprocess, "CREATE_NEW_PROCESS_GROUP", 0)
        )
        subprocess.Popen(
            [
                "powershell.exe",
                "-NoProfile",
                "-ExecutionPolicy",
                "Bypass",
                "-File",
                str(script_path),
            ],
            cwd=str(tempfile.gettempdir()),
            creationflags=creationflags,
            close_fds=True,
        )

        # Give FastAPI 0.7s to finish sending HTTP 200 back to the browser before exiting
        def _delayed_exit() -> None:
            time.sleep(0.7)
            os._exit(0)

        threading.Thread(target=_delayed_exit, name="cppflow-update-exit", daemon=True).start()
        return self.get_status()
