import { describe, expect, it } from 'vitest'
import {
  placeMapLabels,
  selectLabelRegion,
  updateNearLabel,
  type LabelStar,
} from '../atlas/mapLabels'

function star(id: string, x: number, y = 80): LabelStar {
  return { id, name: id, x, y, radiusX: 5, radiusY: 5 }
}

describe('map label policy', () => {
  it('requires an 80 ms dwell and clears on leave', () => {
    const stars = [star('a', 100)]
    const pointer = { x: 28, y: 80 }
    let state = updateNearLabel({ since: 0 }, pointer, stars, 100)
    expect(state.visible).toBeUndefined()
    state = updateNearLabel(state, pointer, stars, 179)
    expect(state.visible).toBeUndefined()
    state = updateNearLabel(state, pointer, stars, 180)
    expect(state.visible).toBe('a')
    expect(updateNearLabel(state, undefined, stars, 181).visible).toBeUndefined()
  })

  it('holds a name to 92 px and switches only to a substantially closer star', () => {
    const stars = [star('a', 100), star('b', 140)]
    const active = { visible: 'a', since: 0 }
    expect(updateNearLabel(active, { x: 8, y: 80 }, stars, 100).visible).toBe('a')
    expect(updateNearLabel(active, { x: 7, y: 80 }, stars, 100).visible).toBeUndefined()
    const mid = updateNearLabel(active, { x: 124, y: 80 }, stars, 100)
    expect(mid.visible).toBe('a')
    expect(mid.pending).toBeUndefined()
    const close = updateNearLabel(mid, { x: 130, y: 80 }, stars, 120)
    expect(close.pending).toBe('b')
    expect(updateNearLabel(close, { x: 130, y: 80 }, stars, 200).visible).toBe('b')
  })

  it('retains the zoomed region across rim and zoom jitter', () => {
    const regions = [
      { id: 'b', x: 0, y: 0, radius: 100 },
      { id: 'a', x: 0, y: 0, radius: 100 },
    ]
    expect(selectLabelRegion(regions, { x: 0, y: 0 }, 1.64)).toBeUndefined()
    expect(selectLabelRegion(regions, { x: 0, y: 0 }, 1.65)).toBe('a')
    expect(selectLabelRegion(regions, { x: 101, y: 0 }, 1.5, 'b')).toBe('b')
    expect(selectLabelRegion(regions, { x: 107, y: 0 }, 1.65, 'b')).toBeUndefined()
    expect(selectLabelRegion(regions, { x: 0, y: 0 }, 1.44, 'b')).toBeUndefined()
    expect(selectLabelRegion(regions, { x: 0, y: 0 }, 1.1, undefined, 'b')).toBe('b')
  })

  it('centers labels above their stars and skips blocked or clipped positions', () => {
    const main = star('target', 105)
    const config = {
      width: 400,
      height: 190,
      stars: [main, star('adjacent', 135)],
      candidates: [main],
      obstacles: [],
      activeIds: new Set<string>(),
      measure: () => 55,
    }
    const [label] = placeMapLabels(config)
    expect(label).toMatchObject({ id: main.id, x: 75.5, y: 49, width: 59, height: 19 })
    const hud = { x: 90, y: 52, width: 18, height: 12 }
    expect(placeMapLabels({ ...config, obstacles: [hud] })).toEqual([])
    const shortObstacle = { x: 90, y: 64, width: 18, height: 6 }
    expect(placeMapLabels({ ...config, obstacles: [shortObstacle] })[0]).toMatchObject({
      x: 75.5,
      y: 42,
    })
    expect(placeMapLabels({ ...config, stars: [main, star('above', 105, 56)] })).toEqual([])
    expect(placeMapLabels({ ...config, candidates: [star('edge', 390)] })).toEqual([])
  })

  it('deduplicates labels and applies the compact and desktop budgets', () => {
    const candidates = Array.from({ length: 14 }, (_, index) =>
      star('star-' + index, 65 + (index % 7) * 55, 50 + Math.floor(index / 7) * 65),
    )
    const config = {
      width: 500,
      height: 200,
      stars: candidates,
      candidates: [...candidates.slice(0, 1), ...candidates],
      obstacles: [],
      activeIds: new Set<string>(),
      measure: () => 24,
    }
    const compact = placeMapLabels(config)
    expect(compact).toHaveLength(5)
    expect(new Set(compact.map(({ id }) => id)).size).toBe(compact.length)
    expect(placeMapLabels({ ...config, width: 820 })).toHaveLength(10)
  })
})
