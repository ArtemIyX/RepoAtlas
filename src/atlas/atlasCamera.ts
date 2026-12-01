import type { Bounds } from '../layout/layoutSchema'

const maxOverviewScale = 3.2

export function getAtlasFraming(
  bounds: Bounds,
  screenWidth: number,
  screenHeight: number,
  fitLimit = maxOverviewScale,
) {
  const worldWidth = Math.max(bounds.maxX - bounds.minX, 1)
  const worldHeight = Math.max(bounds.maxY - bounds.minY, 1)
  const inset = Math.min(32, Math.min(screenWidth, screenHeight) / 8)
  const fitScale = Math.min(
    fitLimit,
    Math.max(1, screenWidth - 2 * inset) / worldWidth,
    Math.max(1, screenHeight - 2 * inset) / worldHeight,
  )

  return {
    worldWidth,
    worldHeight,
    center: { x: bounds.minX / 2 + bounds.maxX / 2, y: bounds.minY / 2 + bounds.maxY / 2 },
    fitScale,
    minScale: fitScale / 3,
    maxScale: Math.max(maxOverviewScale, fitScale * 6),
  }
}

export function getAtlasCategoryFraming(
  bounds: Bounds,
  screenWidth: number,
  screenHeight: number,
  { minScale, maxScale }: Pick<ReturnType<typeof getAtlasFraming>, 'minScale' | 'maxScale'>,
) {
  // Leave room around the category so the user retains a sense of the surrounding map.
  const framing = getAtlasFraming(bounds, screenWidth * 0.8, screenHeight * 0.8, maxScale)
  return { center: framing.center, scale: Math.max(minScale, framing.fitScale) }
}

export function isAtlasOverviewScale(scale: number, overviewScale: number): boolean {
  return scale <= overviewScale * 1.35
}
