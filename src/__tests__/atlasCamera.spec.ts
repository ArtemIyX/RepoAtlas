import { describe, expect, it } from 'vitest'
import {
  getAtlasCategoryFraming,
  getAtlasFraming,
  isAtlasOverviewScale,
} from '../atlas/atlasCamera'

describe('atlas viewport fit', () => {
  it('centers signed, offset bounds and leaves screen padding', () => {
    const bounds = { minX: -130, maxX: 270, minY: -120, maxY: 180 }
    const fit = getAtlasFraming(bounds, 800, 600)

    expect(fit.center).toEqual({ x: 70, y: 30 })
    expect(fit.worldWidth * fit.fitScale).toBeLessThan(800)
    expect(fit.worldHeight * fit.fitScale).toBeLessThan(600)
    expect(fit.minScale).toBeLessThan(fit.fitScale)
    expect(fit.maxScale).toBeGreaterThan(fit.fitScale)
  })

  it('allows fitting a very large world on a narrow screen', () => {
    const bounds = { minX: 0, maxX: 16_000, minY: 0, maxY: 8_000 }
    const fit = getAtlasFraming(bounds, 320, 480)

    expect(fit.fitScale).toBeLessThan(0.1)
    expect(fit.minScale).toBeGreaterThan(0)
    expect(fit.worldWidth * fit.fitScale).toBeLessThan(320)
    expect(fit.worldHeight * fit.fitScale).toBeLessThan(480)
  })

  it('fits a category inside a narrow viewport and honors the atlas zoom limits', () => {
    const overview = getAtlasFraming({ minX: -600, maxX: 600, minY: -400, maxY: 400 }, 390, 844)
    const category = { minX: -400, maxX: -240, minY: 120, maxY: 300 }
    const fit = getAtlasCategoryFraming(category, 390, 844, overview)

    expect(fit.center).toEqual({ x: -320, y: 210 })
    expect(160 * fit.scale).toBeLessThan(390)
    expect(180 * fit.scale).toBeLessThan(844)
    expect(fit.scale).toBeGreaterThan(overview.fitScale)
    expect(fit.scale).toBeLessThanOrEqual(overview.maxScale)
    expect(isAtlasOverviewScale(overview.fitScale, overview.fitScale)).toBe(true)
    expect(isAtlasOverviewScale(fit.scale, overview.fitScale)).toBe(false)
  })

  it('bounds the initial magnification of empty and singleton maps', () => {
    const empty = getAtlasFraming({ minX: 0, minY: 0, maxX: 0, maxY: 0 }, 900, 600)
    const single = getAtlasFraming({ minX: -10, minY: -10, maxX: 10, maxY: 10 }, 900, 600)

    expect(empty.fitScale).toBeGreaterThan(0)
    expect(single.fitScale).toBeLessThanOrEqual(3.2)
    expect(Number.isFinite(empty.fitScale)).toBe(true)
  })
})
