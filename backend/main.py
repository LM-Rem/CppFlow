from __future__ import annotations
from typing import List, Literal, Optional

from fastapi import FastAPI, Query
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles

from compiler import LocalMinGWRunner
from file_manager import LocalFileManager
from models import (
    DialogOpenRequest,
    DialogSaveRequest,
    FileActionResponse,
    OpenFileRequest,
    PresetItem,
    RecentFilesResponse,
    SaveFileRequest,
    TraceRequest,
    TraceResponse,
    UpdateCheckResponse,
    UpdateDownloadRequest,
    UpdateStatusResponse,
)
from presets import PRESETS
from runtime_paths import get_frontend_dist, is_frozen
from updater import PortableUpdater
from version import APP_VERSION

app = FastAPI(title="CppFlow Tracer API", version=APP_VERSION)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

runner = LocalMinGWRunner(compile_timeout=15, run_timeout=22)
file_manager = LocalFileManager()
updater = PortableUpdater()


@app.get("/api/health")
def health():
    return {
        "status": "ok",
        "version": APP_VERSION,
        "is_portable": is_frozen(),
        "gpp": runner.gpp,
        "gdb": runner.gdb,
        "toolchain_mode": runner.toolchain_mode,
        "presets_count": len(PRESETS),
        "dialog_supported": file_manager.dialog_supported,
    }


@app.get("/api/presets", response_model=List[PresetItem])
def get_presets():
    return PRESETS


@app.post("/api/trace", response_model=TraceResponse)
def trace_code(req: TraceRequest):
    return runner.compile_and_trace(req)


@app.get("/api/files/recent", response_model=RecentFilesResponse)
def get_recent_files():
    return RecentFilesResponse(
        files=file_manager.list_recent(),
        dialog_supported=file_manager.dialog_supported,
    )


@app.delete("/api/files/recent", response_model=RecentFilesResponse)
def delete_recent_files(path: Optional[str] = Query(default=None)):
    return RecentFilesResponse(
        files=file_manager.remove_recent(path),
        dialog_supported=file_manager.dialog_supported,
    )


@app.post("/api/files/open", response_model=FileActionResponse)
def open_local_file(req: OpenFileRequest):
    return file_manager.open_file(req.path)


@app.post("/api/files/save", response_model=FileActionResponse)
def save_local_file(req: SaveFileRequest):
    return file_manager.save_file(req.path, req.content)


@app.post("/api/files/dialog/open", response_model=FileActionResponse)
def open_file_dialog(req: DialogOpenRequest):
    return file_manager.open_via_dialog(initial_dir=req.initial_dir)


@app.post("/api/files/dialog/save", response_model=FileActionResponse)
def save_file_dialog(req: DialogSaveRequest):
    return file_manager.save_via_dialog(
        content=req.content,
        suggested_name=req.suggested_name,
        initial_dir=req.initial_dir,
    )


@app.get("/api/update/check", response_model=UpdateCheckResponse)
def check_for_updates(source: Literal["auto", "gitee", "github"] = Query(default="auto")):
    return updater.check_for_updates(preferred_source=source)


@app.get("/api/update/status", response_model=UpdateStatusResponse)
def get_update_status():
    return updater.get_status()


@app.post("/api/update/download", response_model=UpdateStatusResponse)
def download_update(req: UpdateDownloadRequest):
    return updater.start_download(
        download_url=req.download_url,
        target_version=req.target_version,
        source=req.source,
        expected_sha256=req.sha256,
    )


@app.post("/api/update/apply", response_model=UpdateStatusResponse)
def apply_update():
    return updater.apply_staged_update()


# Serve built frontend bundle when running as single server / portable exe
FRONTEND_DIST = get_frontend_dist()
if FRONTEND_DIST is not None:
    app.mount("/", StaticFiles(directory=str(FRONTEND_DIST), html=True), name="static")


if __name__ == "__main__":
    import uvicorn
    uvicorn.run("main:app", host="127.0.0.1", port=8000, reload=True)
