export class Graph {
  constructor() { this.adjacency = new Map() }
  addVertex(vertex) {
    if (!this.adjacency.has(vertex)) this.adjacency.set(vertex, [])
  }
  addEdge(a, b, weight) {
    this.addVertex(a)
    this.addVertex(b)
    this.adjacency.get(a).push({ node: b, weight })
    this.adjacency.get(b).push({ node: a, weight })
  }
  neighbors(vertex) { return this.adjacency.get(vertex) ?? [] }
  vertices() { return [...this.adjacency.keys()] }
}
