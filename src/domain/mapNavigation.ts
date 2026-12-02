import { z } from 'zod'
import { findOverlappingCircles } from '../layout/geometry.ts'
import type { AtlasLayout, Bounds } from '../layout/layoutSchema.ts'
import { routerLightExtent } from './routerGeometry.ts'

export const mapNavigationFile = 'map-navigation.json'

const endpointId = z.string().regex(/^[a-z0-9][a-z0-9-]*$/)
const endpoint = z.strictObject({
  kind: z.enum(['region', 'router']),
  id: endpointId,
})

export const mapNavigationSchema = z.strictObject({
  schemaVersion: z.literal(1),
  routers: z.array(
    z.strictObject({
      id: endpointId,
      label: z.string().trim().min(1),
      x: z.number(),
      y: z.number(),
      radius: z.number().positive(),
    }),
  ),
  routes: z.array(
    z.strictObject({
      from: z.strictObject({ kind: z.literal('router'), id: endpointId }),
      to: endpoint,
    }),
  ),
})

export type MapNavigation = z.infer<typeof mapNavigationSchema>
export type MapRouter = MapNavigation['routers'][number]
export type RouteEndpoint = z.infer<typeof endpoint>

export function routeEndpointKey({ kind, id }: RouteEndpoint): string {
  return `${kind}:${id}`
}

export function assertMapNavigation(navigation: MapNavigation, regionIds: ReadonlySet<string>) {
  const routerIds = new Set<string>()
  for (const { id } of navigation.routers) {
    if (routerIds.has(id)) throw new Error(`Duplicate map router "${id}"`)
    routerIds.add(id)
  }

  const directedPairs = new Set<string>()
  for (const { from, to } of navigation.routes) {
    for (const endpoint of [from, to]) {
      const knownIds = endpoint.kind === 'router' ? routerIds : regionIds
      if (!knownIds.has(endpoint.id)) {
        throw new Error(`Unknown map route endpoint "${routeEndpointKey(endpoint)}"`)
      }
    }
    const source = routeEndpointKey(from)
    const target = routeEndpointKey(to)
    if (source === target) throw new Error(`Map route "${source}" cannot link to itself`)
    const pair = `${source} -> ${target}`
    if (directedPairs.has(pair)) throw new Error(`Duplicate map route "${pair}"`)
    directedPairs.add(pair)
  }
}

export function assertRouterPlacement(navigation: MapNavigation, layout: AtlasLayout) {
  const circles = [
    ...layout.clusters.map(({ categoryId, center, radius }) => ({
      ...center,
      radius,
      endpoint: `region:${categoryId}`,
    })),
    ...navigation.routers.map((router) => ({
      ...router,
      radius: router.radius * routerLightExtent,
      endpoint: `router:${router.id}`,
    })),
  ]
  const overlap = findOverlappingCircles(circles)
  if (overlap) {
    throw new Error(
      `Overlapping map navigation circles "${overlap[0].endpoint}" and "${overlap[1].endpoint}"`,
    )
  }
}

export function extendMapBounds(bounds: Bounds, routers: readonly MapRouter[]): Bounds {
  return routers.reduce(
    (current, { x, y, radius }) => ({
      minX: Math.min(current.minX, x - radius),
      minY: Math.min(current.minY, y - radius),
      maxX: Math.max(current.maxX, x + radius),
      maxY: Math.max(current.maxY, y + radius),
    }),
    bounds,
  )
}
