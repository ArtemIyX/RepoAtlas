import type { Bounds } from '../layout/layoutSchema'

const maxFitScale = 3.2

export function getAtlasFraming(bounds: Bounds, screenWidth: number, screenHeight: number) {
  const worldWidth = Math.max(bounds.maxX - bounds.minX, 1)
  const worldHeight = Math.max(bounds.maxY - bounds.minY, 1)
  const inset = Math.min(32, Math.min(screenWidth, screenHeight) / 8)
  const fitScale = Math.min(
    maxFitScale,
    Math.max(1, screenWidth - 2 * inset) / worldWidth,
    Math.max(1, screenHeight - 2 * inset) / worldHeight,
  )

  return {
    worldWidth,
    worldHeight,
    center: { x: bounds.minX / 2 + bounds.maxX / 2, y: bounds.minY / 2 + bounds.maxY / 2 },
    fitScale,
    minScale: fitScale / 3,
    maxScale: Math.max(maxFitScale, fitScale * 6),
  }
}
