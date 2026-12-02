import { describe, expect, it } from 'vitest'
import { createAtlasSceneModel, type AtlasSceneRegion } from '../atlas/createAtlasSceneModel'
import { hitMapRouter, resolveMapRoutes } from '../atlas/cosmicMapRoutes'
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
    { from: { kind: 'router', id: 'toolbelt' }, to: { kind: 'region', id: 'tooling' } },
  ],
}

describe('map navigation routes', () => {
  it('joins router rings and clips region destinations at their circumference', () => {
    const regions = [frameworkRegion, toolingRegion]
    expect(() =>
      assertMapNavigation(navigation, new Set(regions.map(({ id }) => id))),
    ).not.toThrow()
    const [frameworks, toolsRouter, tooling] = resolveMapRoutes(navigation, regions)
    expect(frameworks).toMatchObject({
      from: { x: 0, y: 8 },
      to: { x: 0, y: 38 },
      sourceRouter: 'web',
    })
    expect(toolsRouter?.targetRouter).toBe('toolbelt')
    expect(toolsRouter?.from.x).toBeCloseTo(8)
    expect(toolsRouter?.to.x).toBeCloseTo(43.6)
    expect(tooling?.to).toEqual({ x: 50, y: 38 })

    const tight = resolveMapRoutes(navigation, [{ ...frameworkRegion, y: 8 }, toolingRegion])
    expect(tight).toHaveLength(2)
    expect(tight[0]?.targetRouter).toBe('toolbelt')
  })

  it('rejects routes originating in a region', () => {
    expect(
      mapNavigationSchema.safeParse({
        ...navigation,
        routes: [
          { from: { kind: 'region', id: 'frameworks' }, to: { kind: 'region', id: 'tooling' } },
        ],
      }).success,
    ).toBe(false)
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

  it('publishes the six curated regions and keeps Tracy in Programms', () => {
    const atlas = parseGeneratedAtlas(publishedAtlas)
    const counts = new Map<string, number>()
    for (const repo of atlas.repositories) {
      counts.set(repo.primaryCategoryId, (counts.get(repo.primaryCategoryId) ?? 0) + 1)
    }
    expect(Object.fromEntries(counts)).toEqual({
      programms: 9,
      'web-ui': 9,
      'vibe-coding': 12,
      'random-cool-stuff': 9,
      'featured-plugins-thirdparty': 41,
      'own-unreal-engine-plugins': 40,
    })
    expect(atlas.repositories).toContainEqual(
      expect.objectContaining({ id: 'tracy', primaryCategoryId: 'programms' }),
    )
    expect(atlas.repositories.map(({ id }) => id)).not.toContain('vue-router')
    expect(atlas.layout.clusters).toHaveLength(6)
    expect(atlas.layout.nodes).toHaveLength(120)
  })

  it('publishes three drawable routes and reserves clearance around the routers', () => {
    const atlas = parseGeneratedAtlas(publishedAtlas)
    expect(atlas.navigation).toEqual(authoredNavigation)
    const { scene } = createAtlasSceneModel(atlas)
    expect(atlas.navigation?.routes.map(({ from, to }) => [from.id, to.id])).toEqual([
      ['web', 'web-ui'],
      ['unreal', 'featured-plugins-thirdparty'],
      ['unreal', 'own-unreal-engine-plugins'],
    ])
    const routes = resolveMapRoutes(atlas.navigation!, scene.regions)
    expect(routes).toHaveLength(3)
    expect(routes.every(({ from, to }) => Math.hypot(from.x - to.x, from.y - to.y) > 0)).toBe(true)
    const { center } = atlas.layout.clusters[0]!
    expect(() => assertRouterPlacement(atlas.navigation!, atlas.layout)).not.toThrow()
    expect(() =>
      assertRouterPlacement(
        {
          ...atlas.navigation!,
          routers: [{ ...atlas.navigation!.routers[0]!, ...center }],
        },
        atlas.layout,
      ),
    ).toThrow('Overlapping map navigation circles')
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
