from __future__ import annotations
from typing import List

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles

from compiler import LocalMinGWRunner
from models import PresetItem, TraceRequest, TraceResponse
from presets import PRESETS
from runtime_paths import get_frontend_dist

app = FastAPI(title="CppFlow Tracer API", version="2.0.0")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

runner = LocalMinGWRunner(compile_timeout=15, run_timeout=22)


@app.get("/api/health")
def health():
    return {
        "status": "ok",
        "gpp": runner.gpp,
        "gdb": runner.gdb,
        "toolchain_mode": runner.toolchain_mode,
        "presets_count": len(PRESETS),
    }


@app.get("/api/presets", response_model=List[PresetItem])
def get_presets():
    return PRESETS


@app.post("/api/trace", response_model=TraceResponse)
def trace_code(req: TraceRequest):
    return runner.compile_and_trace(req)


# Serve built frontend bundle when running as single server / portable exe
FRONTEND_DIST = get_frontend_dist()
if FRONTEND_DIST is not None:
    app.mount("/", StaticFiles(directory=str(FRONTEND_DIST), html=True), name="static")


if __name__ == "__main__":
    import uvicorn
    uvicorn.run("main:app", host="127.0.0.1", port=8000, reload=True)
