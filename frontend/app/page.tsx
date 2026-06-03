"use client"

import { FormEvent, useEffect, useState } from 'react'

const pipeline = [
  { id: 'research', label: 'Research', note: 'Sources, citations, raw evidence' },
  { id: 'market', label: 'Market', note: 'TAM, SAM, SOM, category shape' },
  { id: 'risk', label: 'Risk', note: 'Failure modes and red flags' },
  { id: 'finance', label: 'Finance', note: 'Assumptions and sensitivities' },
  { id: 'report', label: 'Report', note: 'Decision memo and recommendation' },
] as const

const defaultApiBaseUrl = process.env.NEXT_PUBLIC_API_BASE_URL ?? 'http://localhost:8000'
const sampleStartupUrl = 'https://stripe.com'

type RunStatus = 'queued' | 'running' | 'completed' | 'failed'

type AnalysisRun = {
  run_id: string
  status: RunStatus
  workflow: string
  current_step: string | null
}

type StreamMessage = {
  step?: string
  status?: RunStatus | string
  run_id?: string
}

type LogEntry = {
  id: string
  title: string
  detail: string
}

function stepLabel(stepId: string) {
  return pipeline.find((step) => step.id === stepId)?.label ?? stepId
}

function statusTone(status: RunStatus | 'idle') {
  if (status === 'completed') return 'completed'
  if (status === 'running') return 'running'
  if (status === 'failed') return 'failed'
  return 'queued'
}

export default function Home() {
  const [apiBaseUrl, setApiBaseUrl] = useState(defaultApiBaseUrl)
  const [startupUrl, setStartupUrl] = useState(sampleStartupUrl)
  const [run, setRun] = useState<AnalysisRun | null>(null)
  const [stream, setStream] = useState<StreamMessage[]>([])
  const [logs, setLogs] = useState<LogEntry[]>([])
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    if (!run?.run_id) {
      return undefined
    }

    const normalizedBaseUrl = apiBaseUrl.replace(/\/$/, '')
    const source = new EventSource(`${normalizedBaseUrl}/runs/${run.run_id}/events`)

    source.onopen = () => {
      setLogs((current) => [
        ...current,
        {
          id: crypto.randomUUID(),
          title: 'Stream connected',
          detail: `Listening to run ${run.run_id}`,
        },
      ])
    }

    source.onmessage = (event) => {
      const message = JSON.parse(event.data) as StreamMessage
      setStream((current) => [...current, message])

      if (message.status) {
        setRun((current) =>
          current
            ? {
                ...current,
                status: message.status as RunStatus,
                current_step: message.step ?? current.current_step,
              }
            : current,
        )
      }

      if (message.step) {
        const step = message.step
        setLogs((current) => [
          ...current,
          {
            id: crypto.randomUUID(),
            title: `${stepLabel(step)} ${message.status ?? 'update'}`,
            detail: `Live event from the backend stream for ${step}.`,
          },
        ])
      }
    }

    source.onerror = () => {
      setLogs((current) => [
        ...current,
        {
          id: crypto.randomUUID(),
          title: 'Stream paused',
          detail: 'The event stream disconnected. The page will reconnect on the next run.',
        },
      ])
      source.close()
    }

    return () => {
      source.close()
    }
  }, [apiBaseUrl, run?.run_id])

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setIsSubmitting(true)
    setError(null)
    setStream([])
    setLogs([])

    try {
      const normalizedBaseUrl = apiBaseUrl.replace(/\/$/, '')
      const createResponse = await fetch(`${normalizedBaseUrl}/runs`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ startup_url: startupUrl }),
      })

      if (!createResponse.ok) {
        throw new Error(`Run creation failed: ${createResponse.status}`)
      }

      const createdRun = (await createResponse.json()) as AnalysisRun

      const startResponse = await fetch(`${normalizedBaseUrl}/runs/${createdRun.run_id}/start`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ startup_url: startupUrl }),
      })

      if (!startResponse.ok) {
        const fallbackMessage = await startResponse.text()
        throw new Error(fallbackMessage || `Run start failed: ${startResponse.status}`)
      }

      const startedRun = (await startResponse.json()) as AnalysisRun
      setRun(startedRun)
      setLogs([
        {
          id: crypto.randomUUID(),
          title: 'Run started',
          detail: `Backend accepted ${startedRun.run_id} for ${startupUrl}.`,
        },
      ])
    } catch (caughtError) {
      setRun(null)
      setError(caughtError instanceof Error ? caughtError.message : 'Unable to start the run.')
    } finally {
      setIsSubmitting(false)
    }
  }

  const status = run?.status ?? 'idle'
  const statusText = run
    ? run.status === 'running'
      ? `Running ${run.current_step ? `through ${stepLabel(run.current_step)}` : 'now'}`
      : run.status === 'completed'
        ? 'Completed'
        : 'Queued'
    : 'Ready'

  const stepStates = pipeline.map((step) => {
    const stepEvents = stream.filter((event) => event.step === step.id)
    const latest = stepEvents[stepEvents.length - 1]

    if (latest?.status === 'completed') {
      return 'completed'
    }

    if (latest?.status === 'running') {
      return 'running'
    }

    if (run?.status === 'completed') {
      return 'completed'
    }

    if (run?.status === 'running' && run.current_step === step.id) {
      return 'running'
    }

    if (run && pipeline.findIndex((candidate) => candidate.id === step.id) < pipeline.findIndex((candidate) => candidate.id === (run.current_step ?? 'research'))) {
      return 'completed'
    }

    return 'queued'
  })

  return (
    <main className="shell">
      <section className="hero heroGrid">
        <div>
          <div className="eyebrow">GitAgent protocol demo</div>
          <h1>Startup diligence that actually connects the operator UI to the backend.</h1>
          <p>
            Enter a startup URL, trigger the FastAPI run, and watch the workflow stream back live
            progress, state transitions, and the final memo path.
          </p>

          <form className="actions formRow" onSubmit={handleSubmit}>
            <label className="field">
              <span>Startup URL</span>
              <input
                type="url"
                value={startupUrl}
                onChange={(event) => setStartupUrl(event.target.value)}
                placeholder="https://example.com"
                required
              />
            </label>

            <label className="field">
              <span>Backend URL</span>
              <input
                type="url"
                value={apiBaseUrl}
                onChange={(event) => setApiBaseUrl(event.target.value)}
                placeholder="http://localhost:8000"
                required
              />
            </label>

            <div className="buttonRow">
              <button className="primary" type="submit" disabled={isSubmitting}>
                {isSubmitting ? 'Launching...' : 'Run due diligence'}
              </button>
              <button
                className="secondary"
                type="button"
                onClick={() => {
                  setStartupUrl(sampleStartupUrl)
                  setError(null)
                }}
              >
                Load demo URL
              </button>
            </div>
          </form>

          {error ? <p className="errorBanner">{error}</p> : null}
        </div>

        <aside className="statusCard">
          <span className={`statusPill ${statusTone(status)}`}>{statusText}</span>
          <h2>{run ? `Run ${run.run_id.slice(0, 8)}` : 'Waiting for a run'}</h2>
          <p>
            {run
              ? `Workflow: ${run.workflow}`
              : 'The backend is idle until you start a due-diligence request.'}
          </p>

          <div className="statusGrid">
            <div>
              <span>API</span>
              <strong>{apiBaseUrl}</strong>
            </div>
            <div>
              <span>Startup</span>
              <strong>{startupUrl}</strong>
            </div>
            <div>
              <span>Events</span>
              <strong>{stream.length}</strong>
            </div>
            <div>
              <span>Step</span>
              <strong>{run?.current_step ? stepLabel(run.current_step) : 'Queued'}</strong>
            </div>
          </div>
        </aside>
      </section>

      <section className="panel">
        <div className="panelHeader">
          <h2>Pipeline status</h2>
          <span className="badge">Live backend stream</span>
        </div>

        <div className="graph">
          {pipeline.map((step, index) => {
            const stepState = stepStates[index]

            return (
              <article key={step.id} className="node">
                <div className="nodeTop">
                  <span className="nodeIndex">0{index + 1}</span>
                  <span className={`nodeDot ${stepState}`} />
                </div>
                <h3>{step.label}</h3>
                <p>{step.note}</p>
                <div className={`nodeStatus ${stepState}`}>{stepState}</div>
              </article>
            )
          })}
        </div>
      </section>

      <section className="panel streamPanel">
        <div className="panelHeader">
          <h2>Backend events</h2>
          <span className="badge subtle">Server-sent events</span>
        </div>

        {logs.length > 0 ? (
          <div className="streamList">
            {logs.map((entry) => (
              <article key={entry.id} className="streamItem">
                <strong>{entry.title}</strong>
                <p>{entry.detail}</p>
              </article>
            ))}
          </div>
        ) : (
          <p className="memoLead">Start a run to see the live backend events appear here.</p>
        )}
      </section>

      <section className="panel memo">
        <div className="panelHeader">
          <h2>Final memo preview</h2>
          <span className="badge subtle">Markdown</span>
        </div>
        <p className="memoLead">
          The startup shows promise, but the model depends on a narrow assumption set and a
          handful of unverified claims.
        </p>
        <ul>
          <li>Research is citation-first and reproducible.</li>
          <li>Segregation of duties is enforced in the workflow, not just the UI.</li>
          <li>Runtime memory persists the latest evidence trail.</li>
        </ul>
      </section>
    </main>
  )
}
