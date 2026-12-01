import { describe, expect, it } from 'vitest'
import { getAtlasFraming } from '../atlas/atlasCamera'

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

  it('bounds the initial magnification of empty and singleton maps', () => {
    const empty = getAtlasFraming({ minX: 0, minY: 0, maxX: 0, maxY: 0 }, 900, 600)
    const single = getAtlasFraming({ minX: -10, minY: -10, maxX: 10, maxY: 10 }, 900, 600)

    expect(empty.fitScale).toBeGreaterThan(0)
    expect(single.fitScale).toBeLessThanOrEqual(3.2)
    expect(Number.isFinite(empty.fitScale)).toBe(true)
  })
})
