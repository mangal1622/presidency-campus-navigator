import { MinHeap } from './MinHeap.js'

// Returns a complete trace so the DSA Lab can replay each algorithm step.
export function dijkstra(graph, start, destination) {
  const distances = Object.fromEntries(graph.vertices().map(v => [v, Infinity]))
  const previous = Object.fromEntries(graph.vertices().map(v => [v, null]))
  const visited = new Set()
  const heap = new MinHeap()
  const steps = []

  if (!graph.adjacency.has(start) || !graph.adjacency.has(destination)) {
    return { path: [], distance: Infinity, steps, distances, previous }
  }

  distances[start] = 0
  heap.push({ node: start, priority: 0 })
  steps.push(snapshot('Initialize source distance to 0; all other distances are infinity.', start, visited, distances, heap, null))

  while (heap.size) {
    const current = heap.pop()
    if (visited.has(current.node)) continue
    visited.add(current.node)

    steps.push(snapshot(`Select ${current.node} because it has the smallest tentative distance (${distances[current.node]} m).`, current.node, visited, distances, heap, null))

    if (current.node === destination) {
      steps.push(snapshot(`Destination ${destination} reached. Reconstruct the shortest path.`, current.node, visited, distances, heap, null))
      break
    }

    for (const edge of graph.neighbors(current.node)) {
      if (visited.has(edge.node)) continue
      const candidate = distances[current.node] + edge.weight
      const updated = candidate < distances[edge.node]
      if (updated) {
        distances[edge.node] = candidate
        previous[edge.node] = current.node
        heap.push({ node: edge.node, priority: candidate })
      }
      steps.push(snapshot(
        updated
          ? `Relax edge ${current.node} → ${edge.node}: ${distances[current.node]} + ${edge.weight} = ${candidate} m. Update distance.`
          : `Check edge ${current.node} → ${edge.node}: ${candidate} m is not shorter than ${distances[edge.node]} m.`,
        current.node, visited, distances, heap, { from: current.node, to: edge.node, updated, weight: edge.weight }
      ))
    }
  }

  const path = []
  if (Number.isFinite(distances[destination])) {
    let cursor = destination
    while (cursor) { path.unshift(cursor); cursor = previous[cursor] }
  }
  return { path, distance: distances[destination], steps, distances, previous }
}

function snapshot(message, current, visited, distances, heap, edge) {
  return {
    message, current, visited: [...visited], distances: { ...distances },
    queue: heap.toArray().map(item => ({ ...item })), edge
  }
}



/**
 * Generates multiple alternative loop-free paths using
 * Yen's K-shortest paths algorithm.
 *
 * The original dijkstra() function remains unchanged.
 */
export function alternativeDijkstra(
  graph,
  start,
  destination,
  maxCandidates = 20
) {
  const shortest = dijkstra(graph, start, destination)

  if (!shortest.path.length || !Number.isFinite(shortest.distance)) {
    return []
  }

  const acceptedPaths = [
    {
      path: shortest.path,
      distance: shortest.distance
    }
  ]

  const candidates = new Map()

  for (let k = 1; k <= maxCandidates; k++) {
    const previousPath = acceptedPaths[k - 1].path

    for (let i = 0; i < previousPath.length - 1; i++) {
      const rootPath = previousPath.slice(0, i + 1)
      const bannedEdges = new Set()

      for (const accepted of acceptedPaths) {
        const path = accepted.path

        const matchesRoot = rootPath.every(
          (node, index) => path[index] === node
        )

        if (matchesRoot && path.length > i + 1) {
          bannedEdges.add(edgeKey(path[i], path[i + 1]))
        }
      }

      const bannedNodes = new Set(rootPath.slice(0, -1))

      const spurPath = shortestPathAvoiding(
        graph,
        rootPath[rootPath.length - 1],
        destination,
        bannedNodes,
        bannedEdges
      )

      if (!spurPath) continue

      const totalPath = [
        ...rootPath.slice(0, -1),
        ...spurPath
      ]

      const key = JSON.stringify(totalPath)

      if (
        acceptedPaths.some(
          item => JSON.stringify(item.path) === key
        ) ||
        candidates.has(key)
      ) {
        continue
      }

      candidates.set(key, {
        path: totalPath,
        distance: calculatePathDistance(graph, totalPath)
      })
    }

    if (candidates.size === 0) break

    const next = [...candidates.entries()]
      .sort((a, b) => a[1].distance - b[1].distance)[0]

    acceptedPaths.push(next[1])
    candidates.delete(next[0])
  }

  return acceptedPaths.slice(1)
}

function shortestPathAvoiding(
  graph,
  start,
  destination,
  bannedNodes,
  bannedEdges
) {
  const distances = new Map()
  const previous = new Map()
  const unvisited = new Set(graph.vertices())

  for (const vertex of unvisited) {
    distances.set(vertex, Infinity)
    previous.set(vertex, null)
  }

  if (
    !unvisited.has(start) ||
    !unvisited.has(destination) ||
    bannedNodes.has(start) ||
    bannedNodes.has(destination)
  ) {
    return null
  }

  distances.set(start, 0)

  while (unvisited.size > 0) {
    let current = null
    let minimum = Infinity

    for (const vertex of unvisited) {
      if (distances.get(vertex) < minimum) {
        minimum = distances.get(vertex)
        current = vertex
      }
    }

    if (current === null) break
    if (current === destination) break

    unvisited.delete(current)

    for (const edge of graph.neighbors(current)) {
      const next = edge.node

      if (!unvisited.has(next)) continue
      if (bannedNodes.has(next)) continue
      if (bannedEdges.has(edgeKey(current, next))) continue

      const candidate = minimum + edge.weight

      if (candidate < distances.get(next)) {
        distances.set(next, candidate)
        previous.set(next, current)
      }
    }
  }

  if (!Number.isFinite(distances.get(destination))) {
    return null
  }

  const path = []
  let cursor = destination

  while (cursor !== null) {
    path.unshift(cursor)
    cursor = previous.get(cursor)
  }

  return path[0] === start ? path : null
}

function edgeKey(a, b) {
  return [String(a), String(b)].sort().join('::')
}

function calculatePathDistance(graph, path) {
  let total = 0

  for (let i = 0; i < path.length - 1; i++) {
    const edge = graph.neighbors(path[i]).find(
      item => item.node === path[i + 1]
    )

    if (!edge) return Infinity

    total += edge.weight
  }

  return total
}


