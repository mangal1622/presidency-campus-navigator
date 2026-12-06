import { useMemo, useState } from 'react'
import { Play, RotateCcw, ChevronLeft, ChevronRight, GitBranch, Clock3, Route } from 'lucide-react'
import { locations } from '../data/campusLocations'
import { campusEdges } from '../data/campusEdges'
import { Graph } from '../algorithms/Graph'
import { dijkstra } from '../algorithms/dijkstra'

const graph = new Graph()
locations.forEach(location => graph.addVertex(location.name))
campusEdges.forEach(([a, b, weight]) => graph.addEdge(a, b, weight))

export default function DSALab() {
  const [start, setStart] = useState('Hostel Mess')
  const [end, setEnd] = useState('Library')
  const [step, setStep] = useState(0)
  const result = useMemo(() => dijkstra(graph, start, end), [start, end])
  const current = result.steps[Math.min(step, result.steps.length - 1)]
  const pathText = result.path.join(' → ')

  function reset() { setStep(0) }
  function changeStart(value) { setStart(value); setStep(0) }
  function changeEnd(value) { setEnd(value); setStep(0) }

  return (
    <div className="page-content">
      <div className="page-heading">
        <div><div className="eyebrow">UNDER THE HOOD</div><h1>DSA Lab</h1><p>See how Dijkstra finds the shortest path through the campus graph.</p></div>
        <div className="heading-icon"><GitBranch size={22}/></div>
      </div>
      <section className="panel">
        <div className="panel-title"><span>Choose a route to simulate</span><span className="pill">Weighted graph</span></div>
        <div className="route-selects">
          <label>STARTING POINT<select value={start} onChange={e => changeStart(e.target.value)}>{locations.map(l => <option key={l.id}>{l.name}</option>)}</select></label>
          <label>DESTINATION<select value={end} onChange={e => changeEnd(e.target.value)}>{locations.map(l => <option key={l.id}>{l.name}</option>)}</select></label>
        </div>
        <div className="algorithm-meta"><span><GitBranch size={15}/> Adjacency List</span><span><Clock3 size={15}/> Min Heap Priority Queue</span><span>O((V + E) log V)</span></div>
      </section>

      <section className="panel">
        <div className="panel-title"><span>Algorithm execution</span><span className="step-count">STEP {Math.min(step + 1, result.steps.length)} / {result.steps.length}</span></div>
        <div className="trace-message"><span className="trace-dot"/>{current?.message}</div>
        <div className="trace-stats">
          <div><small>ACTIVE NODE</small><strong>{current?.current ?? '—'}</strong></div>
          <div><small>VISITED NODES</small><strong>{current?.visited?.length ?? 0}</strong></div>
          <div><small>QUEUE SIZE</small><strong>{current?.queue?.length ?? 0}</strong></div>
        </div>
        <div className="step-controls">
          <button className="btn btn-secondary" onClick={() => setStep(s => Math.max(0, s - 1))} disabled={step === 0}><ChevronLeft size={16}/> Previous</button>
          <button className="btn btn-primary" onClick={() => setStep(s => Math.min(result.steps.length - 1, s + 1))} disabled={step >= result.steps.length - 1}><Play size={15}/> Next step <ChevronRight size={15}/></button>
          <button className="icon-btn" onClick={reset} aria-label="Reset simulation"><RotateCcw size={17}/></button>
        </div>
        <div className="progress-track"><div style={{width: `${((step + 1) / Math.max(result.steps.length, 1)) * 100}%`}}/></div>
      </section>

      <div className="two-col">
        <section className="panel">
          <div className="panel-title"><span>Distance table</span><span className="pill">Metres</span></div>
          <div className="distance-list">
            {Object.entries(current?.distances ?? {}).filter(([,d]) => d !== Infinity).sort((a,b) => a[1]-b[1]).map(([name, distance]) => (
              <div className={`distance-row ${current?.current === name ? 'active' : ''}`} key={name}>
                <span className="node-indicator"/><span>{name}</span><strong>{distance} m</strong>
              </div>
            ))}
          </div>
        </section>
        <section className="panel">
          <div className="panel-title"><span>Priority queue</span><span className="pill">Min first</span></div>
          <div className="queue-list">
            {(current?.queue ?? []).slice(0, 8).map((item, i) => <div className="queue-item" key={`${item.node}-${i}`}><span>{i + 1}</span><strong>{item.node}</strong><b>{item.priority} m</b></div>)}
            {!current?.queue?.length && <p className="muted small">The queue is empty at this step.</p>}
          </div>
          <div className="visited-summary"><small>VISITED</small><p>{current?.visited?.join(' · ') || 'None yet'}</p></div>
        </section>
      </div>

      <section className="result-card">
        <div className="result-icon"><Route size={20}/></div>
        <div className="result-copy"><small>SHORTEST PATH RESULT</small><h3>{Number.isFinite(result.distance) ? `${result.distance} metres` : 'No connected route found'}</h3><p>{pathText || 'This destination is not connected to the selected source in the current supplied edge list.'}</p></div>
      </section>
      <section className="panel">
        <div className="panel-title"><span>Algorithm pseudocode</span><span className="pill">Dijkstra</span></div>
        <pre className="code-block"><code>{`1. Set distance[source] = 0; all others = ∞
2. Insert source into Min Heap
3. While Min Heap is not empty:
   a. Extract node with minimum distance
   b. Skip if node is already visited
   c. Mark node as visited
   d. For each unvisited neighbour:
      candidate = distance[node] + edgeWeight
      If candidate < distance[neighbour]:
         Update distance and parent
         Push neighbour into Min Heap
4. Reconstruct path using parent pointers`}</code></pre>
      </section>
    </div>
  )
}
