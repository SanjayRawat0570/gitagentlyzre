# Startup Due Diligence GitAgent

Founders and investors spend hours on diligence that should be structured, repeatable, and auditable. This repo demonstrates that workflow as a GitAgent-native system where prompts, rules, tools, and memory all live in git.

## Why this matters

The key idea is not just automation. It is governable automation. By keeping each agent as a versioned artifact, the system can be reviewed, diffed, rolled back, and exported like code.

## Architecture

```mermaid
flowchart TD
  A[Startup URL] --> B[Research Agent]
  B --> C[Market Agent]
  B --> D[Risk Agent]
  B --> E[Finance Agent]
  C --> F[Report Agent]
  D --> F
  E --> F
  F --> G[Markdown Memo]
  B --> H[memory/runtime/context.md]
  C --> H
  D --> H
  E --> H
  F --> H
```

## GitAgent protocol

This repository is structured around `gapman`, the GitAgent Protocol Manager. The point is to make agents portable and reviewable:

- `agent.yaml` defines the orchestrator contract.
- `SOUL.md` captures each agent's identity and behavior.
- `RULES.md` and `DUTIES.md` encode compliance and segregation of duties.
- `workflows/due-diligence.yaml` defines the SkillsFlow pipeline.
- `memory/runtime/` stores live context so runs can resume cleanly.

That makes the system look and behave like a real software project, not a one-off prompt chain.

## Setup

```bash
# Backend
cd backend
python -m venv .venv
.\.venv\Scripts\Activate.ps1
pip install -r requirements.txt
uvicron api.main:app --port 8000 --host 0.0.0.0

# Frontend
cd ..\frontend
npm install
```

Note: `@open-gitagent/gapman` is not currently available from the public npm registry, so the app itself does not depend on it to run locally.

## Demo checklist

- Show the repo structure and the git history of the agent files.
- Start the FastAPI backend and the Next.js frontend.
- Display the live pipeline graph and the final memo.
- Show a git diff on a changed `SOUL.md` file.

## Backend

The backend is a small FastAPI service that prepares and runs the workflow. It is intentionally thin so the GitAgent protocol remains the center of the submission.

## Frontend

The frontend provides a focused operator view: URL input, pipeline state, and the generated memo.

## Future work

Add human-in-the-loop review for the final memo through a branch and pull request pattern so the last mile stays auditable.
