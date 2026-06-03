from __future__ import annotations

import asyncio
import json
import os
import subprocess
import threading
import time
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
    current_step: str | None = None


app = FastAPI(title="Startup Due Diligence API", version="1.0.0")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=False,
    allow_methods=["*"],
    allow_headers=["*"],
)

_runs: dict[str, AnalysisRun] = {}
_run_events: dict[str, list[dict[str, str]]] = {}
_state_lock = threading.Lock()


def _append_runtime_note(run_id: str, message: str) -> None:
    RUNTIME_CONTEXT_PATH.parent.mkdir(parents=True, exist_ok=True)
    with RUNTIME_CONTEXT_PATH.open("a", encoding="utf-8") as handle:
        handle.write(f"- {run_id}: {message}\n")


def _get_run(run_id: str) -> AnalysisRun | None:
    with _state_lock:
        return _runs.get(run_id)


def _set_run(run_id: str, run: AnalysisRun) -> None:
    with _state_lock:
        _runs[run_id] = run


def _append_run_event(run_id: str, event: dict[str, str]) -> None:
    with _state_lock:
        _run_events.setdefault(run_id, []).append(event)


def _snapshot_run_events(run_id: str) -> list[dict[str, str]]:
    with _state_lock:
        return list(_run_events.get(run_id, []))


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
    _set_run(run_id, run)
    _append_run_event(run_id, {"step": "queued", "status": "queued"})
    _append_runtime_note(run_id, f"queued analysis for {payload.startup_url}")
    return run


@app.post("/runs/{run_id}/start", response_model=AnalysisRun)
def start_run(run_id: str, payload: StartupAnalysisRequest) -> AnalysisRun:
    run = _get_run(run_id)
    if run is None:
        raise HTTPException(status_code=404, detail="Run not found")

    if run.status in {"running", "completed"}:
        return run

    command = _build_gapman_command(str(payload.startup_url))
    execute = os.getenv("ENABLE_GAPMAN_EXECUTION", "false").lower() == "true"

    running = run.model_copy(update={"status": "running", "current_step": "research"})
    _set_run(run_id, running)
    _append_runtime_note(run_id, f"started workflow: {' '.join(command)}")
    _append_run_event(run_id, {"step": "research", "status": "running"})

    if execute:
        try:
            subprocess.Popen(command, cwd=ROOT)
        except FileNotFoundError as exc:
            failed = running.model_copy(update={"status": "failed"})
            _set_run(run_id, failed)
            _append_run_event(run_id, {"run_id": run_id, "status": "failed"})
            _append_runtime_note(run_id, f"workflow failed to start: {exc}")
            raise HTTPException(status_code=500, detail="gapman command not found") from exc

    def _simulate_run() -> None:
        steps = ["research", "market", "risk", "finance", "report"]

        try:
            for step in steps[1:]:
                time.sleep(0.6)
                current = _get_run(run_id)
                if current is None or current.status != "running":
                    return

                next_run = current.model_copy(update={"current_step": step})
                _set_run(run_id, next_run)
                _append_run_event(run_id, {"step": step, "status": "running"})
                _append_runtime_note(run_id, f"step running: {step}")

            time.sleep(0.6)
            current = _get_run(run_id)
            if current is None or current.status != "running":
                return

            completed = current.model_copy(update={"status": "completed", "current_step": "report"})
            _set_run(run_id, completed)
            _append_run_event(run_id, {"step": "report", "status": "completed"})
            _append_run_event(run_id, {"run_id": run_id, "status": "completed"})
            _append_runtime_note(run_id, "workflow completed")
        except Exception as exc:
            current = _get_run(run_id)
            if current is not None:
                failed = current.model_copy(update={"status": "failed"})
                _set_run(run_id, failed)
            _append_run_event(run_id, {"run_id": run_id, "status": "failed"})
            _append_runtime_note(run_id, f"workflow failed: {exc}")

    threading.Thread(target=_simulate_run, daemon=True).start()
    return running


@app.get("/runs/{run_id}", response_model=AnalysisRun)
def get_run(run_id: str) -> AnalysisRun:
    run = _get_run(run_id)
    if run is None:
        raise HTTPException(status_code=404, detail="Run not found")
    return run


@app.get("/runs/{run_id}/events")
async def stream_events(run_id: str) -> StreamingResponse:
    run = _get_run(run_id)
    if run is None:
        raise HTTPException(status_code=404, detail="Run not found")

    async def event_stream() -> AsyncGenerator[str, None]:
        delivered = 0

        while True:
            messages = _snapshot_run_events(run_id)
            while delivered < len(messages):
                yield f"data: {json.dumps(messages[delivered])}\n\n"
                delivered += 1

            current = _get_run(run_id)
            if current is not None and current.status in {"completed", "failed"} and delivered >= len(messages):
                break

            await asyncio.sleep(0.2)

    return StreamingResponse(event_stream(), media_type="text/event-stream")
