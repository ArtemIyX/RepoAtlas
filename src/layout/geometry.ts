export interface Circle {
  x: number
  y: number
  radius: number
}

export const LAYOUT_PRECISION = 1_000
// Two radii may each move by half a rounding unit during serialization.
export const LAYOUT_TOLERANCE = 1 / LAYOUT_PRECISION

export function findOverlappingCircles<T extends Circle>(
  circles: readonly T[],
): [T, T] | undefined {
  const maxRadius = circles.reduce((largest, circle) => Math.max(largest, circle.radius), 0)
  if (maxRadius <= LAYOUT_TOLERANCE / 2) return

  // Overlapping center points cannot be more than one cell apart in either axis.
  const cellSize = 2 * maxRadius
  const cells = new Map<string, T[]>()
  for (const circle of circles) {
    const x = Math.floor(circle.x / cellSize)
    const y = Math.floor(circle.y / cellSize)
    for (let dx = -1; dx <= 1; dx++) {
      for (let dy = -1; dy <= 1; dy++) {
        const cell = cells.get(`${x + dx}:${y + dy}`)
        if (!cell) continue
        for (const other of cell) {
          if (
            Math.hypot(circle.x - other.x, circle.y - other.y) <
            circle.radius + other.radius - LAYOUT_TOLERANCE
          ) {
            return [other, circle]
          }
        }
      }
    }

    const key = `${x}:${y}`
    const cell = cells.get(key)
    if (cell) cell.push(circle)
    else cells.set(key, [circle])
  }
}
