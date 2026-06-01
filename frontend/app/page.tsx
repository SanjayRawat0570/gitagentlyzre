const pipeline = [
  { id: 'research', label: 'Research', note: 'Sources, citations, raw evidence' },
  { id: 'market', label: 'Market', note: 'TAM, SAM, SOM, category shape' },
  { id: 'risk', label: 'Risk', note: 'Failure modes and red flags' },
  { id: 'finance', label: 'Finance', note: 'Assumptions and sensitivities' },
  { id: 'report', label: 'Report', note: 'Decision memo and recommendation' },
]

export default function Home() {
  return (
    <main className="shell">
      <section className="hero">
        <div className="eyebrow">GitAgent Protocol Demo</div>
        <h1>Startup diligence that looks like a serious product, not a prompt pile.</h1>
        <p>
          Each agent is versioned in git, the workflow is explicit, and the final memo can be
          reviewed, diffed, and exported.
        </p>

        <div className="actions">
          <button className="primary">Run due diligence</button>
          <button className="secondary">Export system prompt</button>
        </div>
      </section>

      <section className="panel">
        <div className="panelHeader">
          <h2>Pipeline status</h2>
          <span className="badge">Live</span>
        </div>

        <div className="graph">
          {pipeline.map((step, index) => (
            <article key={step.id} className="node">
              <div className="nodeTop">
                <span className="nodeIndex">0{index + 1}</span>
                <span className="nodeDot" />
              </div>
              <h3>{step.label}</h3>
              <p>{step.note}</p>
            </article>
          ))}
        </div>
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
