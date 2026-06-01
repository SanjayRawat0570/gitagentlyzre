from __future__ import annotations

import asyncio
import json
import os
import subprocess
import uuid
from pathlib import Path
from typing import AsyncGenerator, Literal

from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import StreamingResponse
from pydantic import BaseModel, HttpUrl


ROOT = Path(__file__).resolve().parents[2]
WORKFLOW_PATH = ROOT / "workflows" / "due-diligence.yaml"
RUNTIME_CONTEXT_PATH = ROOT / "memory" / "runtime" / "context.md"


class StartupAnalysisRequest(BaseModel):
    startup_url: HttpUrl


class AnalysisRun(BaseModel):
    run_id: str
    status: Literal["queued", "running", "completed", "failed"]
    workflow: str


app = FastAPI(title="Startup Due Diligence API", version="1.0.0")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

_runs: dict[str, AnalysisRun] = {}


def _append_runtime_note(run_id: str, message: str) -> None:
    RUNTIME_CONTEXT_PATH.parent.mkdir(parents=True, exist_ok=True)
    with RUNTIME_CONTEXT_PATH.open("a", encoding="utf-8") as handle:
        handle.write(f"- {run_id}: {message}\n")


def _build_gapman_command(startup_url: str) -> list[str]:
    adapter = os.getenv("GAPMAN_ADAPTER", "lyzr")
    return [
        os.getenv("GAPMAN_COMMAND", "gapman"),
        "run",
        str(WORKFLOW_PATH),
        "--adapter",
        adapter,
        "--input",
        f"startup_url={startup_url}",
    ]


@app.get("/health")
def health() -> dict[str, str]:
    return {"status": "ok"}


@app.post("/runs", response_model=AnalysisRun)
def create_run(payload: StartupAnalysisRequest) -> AnalysisRun:
    run_id = str(uuid.uuid4())
    run = AnalysisRun(run_id=run_id, status="queued", workflow=str(WORKFLOW_PATH))
    _runs[run_id] = run
    _append_runtime_note(run_id, f"queued analysis for {payload.startup_url}")
    return run


@app.post("/runs/{run_id}/start", response_model=AnalysisRun)
def start_run(run_id: str, payload: StartupAnalysisRequest) -> AnalysisRun:
    run = _runs.get(run_id)
    if run is None:
        raise HTTPException(status_code=404, detail="Run not found")

    command = _build_gapman_command(str(payload.startup_url))
    execute = os.getenv("ENABLE_GAPMAN_EXECUTION", "false").lower() == "true"

    _runs[run_id] = run.model_copy(update={"status": "running"})
    _append_runtime_note(run_id, f"started workflow: {' '.join(command)}")

    if execute:
        subprocess.Popen(command, cwd=ROOT)

    completed = _runs[run_id].model_copy(update={"status": "completed"})
    _runs[run_id] = completed
    _append_runtime_note(run_id, "workflow completed")
    return completed


@app.get("/runs/{run_id}", response_model=AnalysisRun)
def get_run(run_id: str) -> AnalysisRun:
    run = _runs.get(run_id)
    if run is None:
        raise HTTPException(status_code=404, detail="Run not found")
    return run


@app.get("/runs/{run_id}/events")
async def stream_events(run_id: str) -> StreamingResponse:
    run = _runs.get(run_id)
    if run is None:
        raise HTTPException(status_code=404, detail="Run not found")

    async def event_stream() -> AsyncGenerator[str, None]:
        messages = [
            {"step": "research", "status": "running"},
            {"step": "market", "status": "running"},
            {"step": "risk", "status": "running"},
            {"step": "finance", "status": "running"},
            {"step": "report", "status": "running"},
            {"step": "report", "status": "completed"},
        ]
        for message in messages:
            yield f"data: {json.dumps(message)}\n\n"
            await asyncio.sleep(0.15)
        yield f"data: {json.dumps({'run_id': run.run_id, 'status': run.status})}\n\n"

    return StreamingResponse(event_stream(), media_type="text/event-stream")
