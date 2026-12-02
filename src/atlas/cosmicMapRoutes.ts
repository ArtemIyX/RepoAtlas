import { Container, Graphics, type GlProgram, type Rectangle } from 'pixi.js'
import { routeEndpointKey, type MapNavigation, type MapRouter } from '../domain/mapNavigation'
import { routerLightExtent, routerRim } from '../domain/routerGeometry'
import type { Circle } from '../layout/geometry'
import type { AtlasSceneRegion } from './createAtlasSceneModel'
import {
  createRouterRingProgram,
  createRouterRingShader,
  type RouterRingState,
} from './routerRingShader'

type Point = Pick<Circle, 'x' | 'y'>

export interface MapRouteSegment {
  from: Point
  to: Point
  sourceRouter: string
  targetRouter?: string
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
    if (!source || !target) return []
    const dx = target.x - source.x
    const dy = target.y - source.y
    const length = Math.hypot(dx, dy)
    const sourceRim = source.radius * routerRim
    const targetRim = target.radius * (to.kind === 'router' ? routerRim : 1)
    if (length <= sourceRim + targetRim) return []
    const x = dx / length
    const y = dy / length
    return [
      {
        from: { x: source.x + x * sourceRim, y: source.y + y * sourceRim },
        to: { x: target.x - x * targetRim, y: target.y - y * targetRim },
        sourceRouter: from.id,
        targetRouter: to.kind === 'router' ? to.id : undefined,
      },
    ]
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

function drawPath(
  graphics: Graphics,
  { from, to, targetRouter }: MapRouteSegment,
  scale: number,
  active: boolean,
) {
  const dx = to.x - from.x
  const dy = to.y - from.y
  const overlap = Math.min(0.18, 2 / (scale * Math.hypot(dx, dy)))
  graphics
    .moveTo(from.x - dx * overlap, from.y - dy * overlap)
    .lineTo(to.x + (targetRouter ? dx * overlap : 0), to.y + (targetRouter ? dy * overlap : 0))
    .stroke({
      color: active ? 0xffc28f : 0xa2afcf,
      alpha: active ? 0.9 : 0.48,
      width: (active ? 1.5 : 0.75) / scale,
      cap: 'round',
    })
}

function createVectorRing(radius: number) {
  const ring = radius * routerRim
  const layer = new Container({ label: 'Vector router ring' })
  const halo = new Graphics()
  for (let band = 4; band > 0; band--) {
    halo.circle(0, 0, ring + (radius * band) / 16).fill({ color: 0xffa55e, alpha: 0.055 })
  }
  const face = new Graphics()
    .circle(0, 0, ring)
    .fill({ color: 0x10101e, alpha: 0.48 })
    .stroke({ color: 0xd99860, width: radius * 0.029 })
  const highlight = new Graphics()
    .circle(0, 0, ring)
    .stroke({ color: 0xffd19a, width: radius * 0.045 })
  const streaks = new Graphics()
  for (const [distance, angle, length] of [
    [0.59, 0.55, 0.36],
    [0.72, 2.45, 0.28],
    [0.52, 4.55, 0.3],
  ]) {
    streaks
      .arc(0, 0, ring * distance!, angle!, angle! + length!)
      .stroke({ color: 0x9baedb, alpha: 0.42, width: radius * 0.025, cap: 'round' })
  }
  layer.addChild(halo, face, streaks, highlight)
  return {
    layer,
    draw({ breath, hover, held, selected }: RouterRingState) {
      halo.scale.set(1 + 0.04 * breath - 0.15 * held)
      halo.alpha = 0.53 + 0.22 * breath + 0.18 * hover + 0.2 * selected
      highlight.alpha = Math.max(hover * 0.65, held * 0.82, selected)
    },
  }
}

function easeState(value: number, target: number, seconds: number) {
  return Math.abs(value - target) < 0.002
    ? target
    : value + (target - value) * Math.min(1, seconds / (target > value ? 0.055 : 0.08))
}

export function createCosmicMapRoutes(
  camera: Container,
  navigation: MapNavigation,
  regions: readonly AtlasSceneRegion[],
  validateProgram: (program: GlProgram) => boolean,
) {
  const paths = resolveMapRoutes(navigation, regions)
  const layer = new Container({ label: 'Map navigation', eventMode: 'none' })
  const baseline = new Graphics({ label: 'Map routes' })
  const active = new Graphics({ label: 'Active map routes' })
  const pulses = new Graphics({ label: 'Map route pulses' })
  const vectorLayer = new Container({ label: 'Map routers' })
  const shaderLayer = new Container({ label: 'Router ring shaders', visible: false })
  const contacts = new Graphics({ label: 'Router route junctions' })
  layer.addChild(baseline, active, pulses, vectorLayer, shaderLayer, contacts)
  camera.addChild(layer)

  const routers = navigation.routers.map((router, index) => {
    const vector = createVectorRing(router.radius)
    vector.layer.position.set(router.x, router.y)
    vectorLayer.addChild(vector.layer)
    const state: RouterRingState = { breath: 0.5, hover: 0, held: 0, selected: 0, ripple: 1 }
    vector.draw(state)
    return {
      router,
      vector,
      state,
      phase: index * 1.77,
      shader: undefined as ReturnType<typeof createRouterRingShader> | undefined,
    }
  })
  let shaderAttempted = false
  let selectedRouter: string | undefined
  let hoveredRouter: string | undefined
  let pressedRouter: string | undefined
  let scale = 1
  let time = 0
  let selectionStart: number | undefined
  let rippleRouter: string | undefined
  let rippleStart = 0

  function redrawPaths() {
    baseline.clear()
    active.clear()
    for (const path of paths) {
      const selected = path.sourceRouter === selectedRouter
      drawPath(selected ? active : baseline, path, scale, selected)
    }
  }

  function dispose() {
    for (const item of routers) {
      item.shader?.dispose()
      item.shader = undefined
    }
    shaderLayer.visible = false
    vectorLayer.visible = true
  }

  function enableShaders() {
    shaderAttempted = true
    if (!routers.length) return
    try {
      const program = createRouterRingProgram()
      if (!validateProgram(program)) return
      for (const item of routers) {
        const { radius, x, y } = item.router
        item.shader = createRouterRingShader(radius, program)
        item.shader.mesh.position.set(x, y)
        shaderLayer.addChild(item.shader.mesh)
      }
    } catch {
      dispose()
    }
  }

  function draw(
    delta: number,
    animated: boolean,
    nextScale: number,
    detailed: boolean,
    bounds: Rectangle,
    rasterScale: number,
  ) {
    if (detailed && !shaderAttempted) enableShaders()
    const showShaders = detailed && routers.some(({ shader }) => shader !== undefined)
    shaderLayer.visible = showShaders
    vectorLayer.visible = !showShaders
    if (nextScale !== scale) {
      scale = nextScale
      redrawPaths()
    }
    const seconds = delta / 1000
    if (animated) time += seconds
    else {
      selectionStart = undefined
      rippleRouter = undefined
    }
    if (animated || pulses.context.instructions.length) pulses.clear()
    if (animated) {
      paths.forEach(({ from, to, sourceRouter }, index) => {
        const dx = to.x - from.x
        const dy = to.y - from.y
        const length = Math.hypot(dx, dy) * scale
        const selected = sourceRouter === selectedRouter
        const progress = selected
          ? selectionStart === undefined
            ? 1
            : (time - selectionStart) / 0.58
          : ((time * 32 + index * 16) % (length + 94)) / length
        if (progress <= 0 || progress >= 1) return
        const start = Math.max(0, progress - Math.min(0.3, 18 / length))
        pulses
          .moveTo(from.x + dx * start, from.y + dy * start)
          .lineTo(from.x + dx * progress, from.y + dy * progress)
          .stroke({
            color: selected ? 0xffebcc : 0xd4e3ff,
            alpha: Math.sin(progress * Math.PI) * (selected ? 1 : 0.42),
            width: (selected ? 2 : 0.85) / scale,
            cap: 'round',
          })
      })
    }

    contacts.clear()
    let lens: { x: number; y: number; radius: number; hover: number; ripple: number } | undefined
    let lensPriority = -1
    for (const {
      router: { id, x, y, radius },
      state,
      vector,
      shader,
      phase,
    } of routers) {
      const extent = radius * routerLightExtent
      const visible =
        x + extent >= bounds.left &&
        x - extent <= bounds.right &&
        y + extent >= bounds.top &&
        y - extent <= bounds.bottom
      vector.layer.renderable = visible
      if (shader) shader.mesh.renderable = visible
      state.breath = animated ? 0.5 + 0.5 * Math.sin((time * Math.PI) / 3.2 + phase) : 0.5
      const hover = Number(id === hoveredRouter)
      const held = Number(id === pressedRouter)
      const selected = Number(id === selectedRouter)
      state.hover = animated ? easeState(state.hover, hover, seconds) : hover
      state.held = animated ? easeState(state.held, held, seconds) : held
      state.selected = animated ? easeState(state.selected, selected, seconds) : selected
      state.ripple = id === rippleRouter ? Math.min(1, (time - rippleStart) / 0.42) : 1
      if (!visible) continue
      if (showShaders) {
        shader?.draw(state, rasterScale)
        const priority = held * 4 + Number(state.ripple < 1) * 3 + hover * 2 + selected
        if (priority > lensPriority) {
          lens = { x, y, radius, hover: state.hover, ripple: state.ripple }
          lensPriority = priority
        }
      } else vector.draw(state)
      const glow = Math.max(state.hover, state.held, state.selected * 0.8)
      if (glow < 0.01) continue
      for (const path of paths) {
        const point =
          path.sourceRouter === id ? path.from : path.targetRouter === id ? path.to : undefined
        if (!point) continue
        contacts
          .circle(point.x, point.y, 4 / scale)
          .fill({ color: 0xffb875, alpha: glow * 0.2 })
          .circle(point.x, point.y, 1.8 / scale)
          .fill({ color: 0xffdbac, alpha: glow })
      }
    }
    return lens
  }

  redrawPaths()
  return {
    draw,
    dispose,
    restoreContext() {
      dispose()
      shaderAttempted = false
    },
    branchEndpoints(id: string) {
      return paths.filter((path) => path.sourceRouter === id).map(({ to }) => to)
    },
    setHoveredRouter(id: string | undefined) {
      hoveredRouter = id
    },
    setPressedRouter(id: string | undefined) {
      pressedRouter = id
      const state = routers.find(({ router }) => router.id === id)?.state
      if (state) {
        state.held = Math.max(0.35, state.held)
        rippleRouter = id
        rippleStart = time
      }
    },
    setSelectedRouter(id: string | undefined) {
      selectedRouter = id
      selectionStart = id === undefined ? undefined : time
      redrawPaths()
    },
  }
}
