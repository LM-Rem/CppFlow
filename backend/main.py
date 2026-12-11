from __future__ import annotations
import shutil
from pathlib import Path
from typing import List

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles

from compiler import LocalMinGWRunner
from models import PresetItem, TraceRequest, TraceResponse
from presets import PRESETS

app = FastAPI(title="CppFlow Tracer API", version="1.0.0")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

runner = LocalMinGWRunner(compile_timeout=12, run_timeout=20)


@app.get("/api/health")
def health():
    return {
        "status": "ok",
        "gpp": shutil.which("g++"),
        "gdb": shutil.which("gdb"),
    }


@app.get("/api/presets", response_model=List[PresetItem])
def get_presets():
    return PRESETS


@app.post("/api/trace", response_model=TraceResponse)
def trace_code(req: TraceRequest):
    return runner.compile_and_trace(req)


# Optional: serve built frontend bundle when deployed as single server
FRONTEND_DIST = Path(__file__).resolve().parent.parent / "frontend" / "dist"
if FRONTEND_DIST.exists():
    app.mount("/", StaticFiles(directory=str(FRONTEND_DIST), html=True), name="static")


if __name__ == "__main__":
    import uvicorn
    uvicorn.run("main:app", host="127.0.0.1", port=8000, reload=True)
