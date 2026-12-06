export class MinHeap {
  constructor() { this.items = [] }
  get size() { return this.items.length }
  push(item) {
    this.items.push(item)
    this.#bubbleUp(this.items.length - 1)
  }
  pop() {
    if (!this.items.length) return null
    const min = this.items[0]
    const last = this.items.pop()
    if (this.items.length) {
      this.items[0] = last
      this.#bubbleDown(0)
    }
    return min
  }
  toArray() { return [...this.items].sort((a, b) => a.priority - b.priority) }
  #bubbleUp(index) {
    while (index > 0) {
      const parent = Math.floor((index - 1) / 2)
      if (this.items[parent].priority <= this.items[index].priority) break
      ;[this.items[parent], this.items[index]] = [this.items[index], this.items[parent]]
      index = parent
    }
  }
  #bubbleDown(index) {
    const length = this.items.length
    while (true) {
      let smallest = index
      const left = 2 * index + 1
      const right = 2 * index + 2
      if (left < length && this.items[left].priority < this.items[smallest].priority) smallest = left
      if (right < length && this.items[right].priority < this.items[smallest].priority) smallest = right
      if (smallest === index) break
      ;[this.items[index], this.items[smallest]] = [this.items[smallest], this.items[index]]
      index = smallest
    }
  }
}
