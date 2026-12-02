import { describe, expect, it } from 'vitest'
import type { AtlasSceneRegion } from '../atlas/createAtlasSceneModel'
import { clipMapRoute, hitMapRouter, resolveMapRoutes } from '../atlas/cosmicMapRoutes'
import {
  assertMapNavigation,
  assertRouterPlacement,
  extendMapBounds,
  mapNavigationSchema,
  type MapNavigation,
} from '../domain/mapNavigation'
import { parseGeneratedAtlas } from '../domain/generatedAtlas'
import publishedAtlas from '../generated/atlas.json'
import authoredNavigation from '../../data/map-navigation.json'

const web = { id: 'web', label: 'Web', x: 0, y: 0, radius: 10 }
const toolbelt = { id: 'toolbelt', label: 'Toolbelt', x: 50, y: 0, radius: 8 }
const frameworkRegion: AtlasSceneRegion = {
  id: 'frameworks',
  label: 'Frontend frameworks',
  x: 0,
  y: 50,
  radius: 12,
  bounds: { minX: -12, maxX: 12, minY: 38, maxY: 62 },
  color: 0xaaeeff,
  memberIds: ['a'],
}
const toolingRegion = { ...frameworkRegion, id: 'tooling', x: 50 }
const navigation: MapNavigation = {
  schemaVersion: 1,
  routers: [web, toolbelt],
  routes: [
    { from: { kind: 'router', id: 'web' }, to: { kind: 'region', id: 'frameworks' } },
    { from: { kind: 'router', id: 'web' }, to: { kind: 'router', id: 'toolbelt' } },
    { from: { kind: 'region', id: 'frameworks' }, to: { kind: 'region', id: 'tooling' } },
    { from: { kind: 'router', id: 'toolbelt' }, to: { kind: 'region', id: 'tooling' } },
  ],
}

describe('map navigation routes', () => {
  it('resolves all endpoint kinds and stops the paths at each circle rim', () => {
    const regions = [frameworkRegion, toolingRegion]
    expect(() =>
      assertMapNavigation(navigation, new Set(regions.map(({ id }) => id))),
    ).not.toThrow()
    expect(resolveMapRoutes(navigation, regions)).toEqual([
      { from: { x: 0, y: 10 }, to: { x: 0, y: 38 }, sourceRouter: 'web' },
      { from: { x: 10, y: 0 }, to: { x: 42, y: 0 }, sourceRouter: 'web' },
      { from: { x: 12, y: 50 }, to: { x: 38, y: 50 }, sourceRouter: undefined },
      { from: { x: 50, y: 8 }, to: { x: 50, y: 38 }, sourceRouter: 'toolbelt' },
    ])
    expect(clipMapRoute(web, { x: 5, y: 0, radius: 5 })).toBeUndefined()
  })

  it('rejects duplicate routers and duplicate, self and unknown links', () => {
    const regionIds = new Set(['frameworks', 'tooling'])
    expect(() => assertMapNavigation({ ...navigation, routers: [web, web] }, regionIds)).toThrow(
      'Duplicate map router',
    )
    expect(() =>
      assertMapNavigation(
        { ...navigation, routes: [navigation.routes[0]!, navigation.routes[0]!] },
        regionIds,
      ),
    ).toThrow('Duplicate map route')
    expect(() =>
      assertMapNavigation(
        {
          ...navigation,
          routes: [{ from: { kind: 'router', id: 'web' }, to: { kind: 'router', id: 'web' } }],
        },
        regionIds,
      ),
    ).toThrow('cannot link to itself')
    expect(() => assertMapNavigation(navigation, new Set(['frameworks']))).toThrow(
      'Unknown map route endpoint "region:tooling"',
    )
    expect(() => assertMapNavigation({ ...navigation, routers: [web] }, regionIds)).toThrow(
      'Unknown map route endpoint "router:toolbelt"',
    )
  })

  it('selects the nearest router inside its visible rim or minimum hit radius', () => {
    expect(hitMapRouter(navigation.routers, { x: 12, y: 0 }, 0)).toBeUndefined()
    expect(hitMapRouter(navigation.routers, { x: 12, y: 0 }, 18)).toBe(web)
    expect(hitMapRouter(navigation.routers, { x: 36, y: 0 }, 40)).toBe(toolbelt)
  })

  it('preserves published coordinates and only grows framing for routers outside the layout', () => {
    const atlas = parseGeneratedAtlas(publishedAtlas)
    expect(atlas.navigation).toEqual(authoredNavigation)
    expect(extendMapBounds(atlas.layout.bounds, atlas.navigation!.routers)).toEqual(
      atlas.layout.bounds,
    )
    const world = { minX: 0, maxX: 40, minY: 0, maxY: 40 }
    expect(extendMapBounds(world, navigation.routers)).toEqual({
      minX: -10,
      maxX: 58,
      minY: -10,
      maxY: 40,
    })
    expect(world).toEqual({ minX: 0, maxX: 40, minY: 0, maxY: 40 })
    expect(() =>
      assertRouterPlacement({ ...navigation, routers: [web, { ...toolbelt, x: 2 }] }, atlas.layout),
    ).toThrow('Overlapping map navigation circles')
    expect(
      mapNavigationSchema.safeParse({ ...navigation, routers: [{ ...web, radius: -1 }] }).success,
    ).toBe(false)
  })
})
