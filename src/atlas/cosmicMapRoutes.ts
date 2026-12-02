import { Container, Graphics } from 'pixi.js'
import { routeEndpointKey, type MapNavigation, type MapRouter } from '../domain/mapNavigation'
import type { Circle } from '../layout/geometry'
import type { AtlasSceneRegion } from './createAtlasSceneModel'

type Point = Pick<Circle, 'x' | 'y'>

export interface MapRouteSegment {
  from: Point
  to: Point
  sourceRouter?: string
}

export function clipMapRoute(source: Circle, destination: Circle) {
  const dx = destination.x - source.x
  const dy = destination.y - source.y
  const distance = Math.hypot(dx, dy)
  if (distance <= source.radius + destination.radius) return undefined

  const x = dx / distance
  const y = dy / distance
  return {
    from: { x: source.x + x * source.radius, y: source.y + y * source.radius },
    to: { x: destination.x - x * destination.radius, y: destination.y - y * destination.radius },
  }
}

export function resolveMapRoutes(
  navigation: MapNavigation,
  regions: readonly AtlasSceneRegion[],
): MapRouteSegment[] {
  const circles = new Map<string, Circle>()
  for (const region of regions) circles.set(`region:${region.id}`, region)
  for (const router of navigation.routers) circles.set(`router:${router.id}`, router)

  return navigation.routes.flatMap(({ from, to }) => {
    const source = circles.get(routeEndpointKey(from))
    const target = circles.get(routeEndpointKey(to))
    const segment = source && target && clipMapRoute(source, target)
    if (!segment) return []
    return [{ ...segment, sourceRouter: from.kind === 'router' ? from.id : undefined }]
  })
}

export function hitMapRouter(
  routers: readonly MapRouter[],
  point: Point | undefined,
  minimumRadius: number,
): MapRouter | undefined {
  if (!point) return
  let nearest: MapRouter | undefined
  let bestDistance = Infinity
  for (const router of routers) {
    const distance = Math.hypot(point.x - router.x, point.y - router.y)
    if (distance <= Math.max(minimumRadius, router.radius) && distance < bestDistance) {
      nearest = router
      bestDistance = distance
    }
  }
  return nearest
}

function drawPath(graphics: Graphics, { from, to }: MapRouteSegment, active: boolean) {
  const dx = to.x - from.x
  const dy = to.y - from.y
  const distance = Math.hypot(dx, dy)
  const arrowLength = Math.min(20, distance / 3)
  const arrowWidth = arrowLength * 0.48
  const unitX = dx / distance
  const unitY = dy / distance
  const baseX = to.x - unitX * arrowLength
  const baseY = to.y - unitY * arrowLength
  const color = active ? 0x9deaff : 0x7d99ce

  if (active) {
    graphics
      .moveTo(from.x, from.y)
      .lineTo(to.x, to.y)
      .stroke({ color, alpha: 0.2, width: 10, cap: 'round' })
  }
  graphics
    .moveTo(from.x, from.y)
    .lineTo(to.x, to.y)
    .stroke({ color, alpha: active ? 0.95 : 0.58, width: active ? 4.5 : 2.8, cap: 'round' })
    .moveTo(baseX + unitY * arrowWidth, baseY - unitX * arrowWidth)
    .lineTo(to.x, to.y)
    .lineTo(baseX - unitY * arrowWidth, baseY + unitX * arrowWidth)
    .stroke({
      color,
      alpha: active ? 0.95 : 0.58,
      width: active ? 4.5 : 2.8,
      cap: 'round',
      join: 'round',
    })
}

export function createCosmicMapRoutes(
  camera: Container,
  navigation: MapNavigation,
  regions: readonly AtlasSceneRegion[],
) {
  const paths = resolveMapRoutes(navigation, regions)
  const layer = new Container({ label: 'Map navigation' })
  const baseline = new Graphics({ label: 'Map routes' })
  const active = new Graphics({ label: 'Active map routes' })
  const rims = new Graphics({ label: 'Map routers' })
  layer.addChild(baseline, active, rims)
  camera.addChild(layer)
  for (const path of paths) drawPath(baseline, path, false)

  function setSelectedRouter(id: string | undefined) {
    active.clear()
    rims.clear()
    if (id !== undefined) {
      for (const path of paths) {
        if (path.sourceRouter === id) drawPath(active, path, true)
      }
    }
    for (const { id: routerId, x, y, radius } of navigation.routers) {
      const selected = id === routerId
      const color = selected ? 0x9deaff : 0x7d99ce
      rims
        .circle(x, y, radius)
        .fill({ color: 0x182b48, alpha: selected ? 0.94 : 0.78 })
        .stroke({ color, alpha: selected ? 1 : 0.9, width: selected ? 3.2 : 2.4 })
    }
  }

  setSelectedRouter(undefined)
  return { setSelectedRouter }
}
