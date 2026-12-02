import {
  Application,
  Graphics,
  RendererType,
  UPDATE_PRIORITY,
  type Texture,
  type Ticker,
} from 'pixi.js'
import { Viewport } from 'pixi-viewport'
import { routerLightExtent, routerRim, routerTouchRadius } from '../domain/routerGeometry'
import type { SkyLens } from './nebulaSky'
import { getAtlasCategoryFraming, getAtlasFraming, isAtlasOverviewScale } from './atlasCamera'
import { bindAtlasInput, dragThreshold } from './bindAtlasInput'
import { createCosmicConnections } from './cosmicConnections'
import { createCosmicMapRoutes, hitMapRouter } from './cosmicMapRoutes'
import { createCosmicRegions } from './cosmicRegions'
import { createCosmicStars } from './cosmicStars'
import type { AtlasSceneData, AtlasSceneNode, AtlasSceneRegion } from './createAtlasSceneModel'
import { createMapRouterControls } from './mapRouterControls'
import { createRegionSuns } from './regionSuns'
import { createMapLabelLayer, type MapLabelLayerCallbacks } from './sceneMapLabels'

export interface NodeAnchor {
  x: number
  y: number
  width: number
  height: number
}

export interface NodeHoverTarget {
  id: string
  anchor: NodeAnchor
}

interface AtlasSceneCallbacks extends MapLabelLayerCallbacks {
  selectNode: (node: AtlasSceneNode) => void
  hoverNode?: (target: NodeHoverTarget | null, immediate?: boolean) => void
  activateEmptySpace?: () => void
  positionPinnedRepository?: (target: NodeHoverTarget | null) => void
  focusCategory?: (id: string) => void
  positionRouterLens?: (lens: SkyLens | undefined) => void
}

export interface AtlasSceneSelection {
  setSelection(id: string | undefined): void
  setPinnedRepository(id: string | undefined): void
  setMatchingIds(ids: ReadonlySet<string>): void
  setInputEnabled(enabled: boolean): void
  setHoverEnabled(enabled: boolean): void
  setSearchCandidate(id: string | undefined): void
  focusNode(id: string): void
  focusCategory(id: string): boolean
  cancelFocus(): void
  resetView(): void
  clearRouterSelection?(): void
}

type MapHit =
  | { id: string; node: AtlasSceneNode }
  | { id: string; region: AtlasSceneRegion }
  | { id: string; routerId: string }

interface CameraFocus {
  kind: 'repository' | 'category' | 'router'
  id: string
  center: { x: number; y: number }
  scale: number
}

const excludedAlpha = 0.18
const proximityRadius = 90
const proximityLimit = 8
const noNearbyStars: ReadonlyMap<string, number> = new Map()
const projectionOrigin = { x: 0, y: 0 }

export async function mountAtlasScene(
  host: HTMLElement,
  signal: AbortSignal,
  callbacks: AtlasSceneCallbacks,
  scene: AtlasSceneData,
): Promise<AtlasSceneSelection> {
  const app = new Application()
  let viewport: Viewport | undefined
  const generatedTextures: Texture[] = []
  let observer: ResizeObserver | undefined
  let resize: (() => void) | undefined
  let disposeInteractions: (() => void) | undefined
  let routerControlsElement: HTMLElement | undefined
  let disposeMapRoutes: (() => void) | undefined

  function dispose() {
    signal.removeEventListener('abort', dispose)
    observer?.disconnect()
    if (resize) window.removeEventListener('resize', resize)
    disposeInteractions?.()
    routerControlsElement?.remove()
    viewport?.plugins.removeAll()
    viewport?.destroy({ children: true, context: true })
    disposeMapRoutes?.()
    for (const texture of generatedTextures) texture.destroy(true)
    if (app.renderer) app.destroy({ removeView: true }, { children: true, context: true })
    else app.stage.destroy({ children: true, context: true })
  }

  try {
    await app.init({
      ...measureHost(host),
      preference: ['webgl'],
      antialias: true,
      autoDensity: true,
      autoStart: false,
      backgroundAlpha: 0,
    })
    signal.throwIfAborted()

    let framing = getAtlasFraming(scene.bounds, app.screen.width, app.screen.height)
    const camera = new Viewport({
      screenWidth: app.screen.width,
      screenHeight: app.screen.height,
      worldWidth: framing.worldWidth,
      worldHeight: framing.worldHeight,
      events: app.renderer.events,
      ticker: app.ticker,
      passiveWheel: false,
      // Continue a map gesture through the pinned card and other HTML overlays.
      allowPreserveDragOutside: true,
      threshold: dragThreshold,
    })
    viewport = camera
    app.stage.addChild(camera)

    function bakeTexture(target: Graphics) {
      const texture = app.renderer.generateTexture({ target, resolution: 2, antialias: true })
      generatedTextures.push(texture)
      return texture
    }

    const regions = createCosmicRegions(camera, scene.regions, bakeTexture)
    const regionSuns = createRegionSuns(camera, scene.regions, bakeTexture)
    const regionsById = new Map(scene.regions.map((region) => [region.id, region]))
    const regionByMember = new Map<string, AtlasSceneRegion>()
    for (const region of scene.regions) {
      for (const id of region.memberIds) regionByMember.set(id, region)
    }

    const localEdges = scene.edges.filter(
      ({ source, target }) => regionByMember.get(source) === regionByMember.get(target),
    )
    const nodesById = new Map(scene.nodes.map((node) => [node.id, node]))
    const connections = new Graphics({ label: 'Base connections' })
    const matchingConnections = new Graphics({ label: 'Matching connections' })
    camera.addChild(connections, matchingConnections)

    function drawConnections(
      graphics: Graphics,
      isDrawn: (edge: AtlasSceneData['edges'][number]) => boolean = () => true,
    ) {
      graphics.clear()
      for (const edge of localEdges) {
        if (!isDrawn(edge)) continue
        const from = nodesById.get(edge.source)
        const to = nodesById.get(edge.target)
        if (from && to) graphics.moveTo(from.x, from.y).lineTo(to.x, to.y)
      }
      graphics.stroke({ color: 0x7187ac, width: 1.2, alpha: 0.39 })
    }
    drawConnections(connections)
    matchingConnections.visible = false

    const connectionAccents = createCosmicConnections(camera, localEdges, nodesById)
    const routers = scene.navigation?.routers ?? []
    const navigation =
      scene.navigation &&
      createCosmicMapRoutes(camera, scene.navigation, scene.regions, (program) => {
        const renderer = app.renderer
        if (renderer.type !== RendererType.WEBGL || !('gl' in renderer)) return false
        // Pixi's link step can report errors without throwing.
        const { program: linked } = renderer.shader._getProgramData(program)
        return renderer.gl.getProgramParameter(linked, renderer.gl.LINK_STATUS) === true
      })
    disposeMapRoutes = navigation?.dispose
    const routerControls = routers.length
      ? createMapRouterControls(routers, selectRouter, (id) => navigation?.setPressedRouter(id))
      : undefined
    let selectedRouterId: string | undefined

    function updateRouterSelection(id: string | undefined) {
      if (id === undefined && selectedRouterId === undefined) return
      selectedRouterId = id
      navigation?.setSelectedRouter(id)
      routerControls?.setSelectedRouter(id)
    }

    function selectRouter(id: string) {
      if (signal.aborted || camera.pause) return
      const router = routers.find((candidate) => candidate.id === id)
      if (!router) return
      updateRouterSelection(id)
      focusedRegion = undefined
      explicitLabelRegionId = undefined
      const { fitScale, minScale, maxScale } = framing
      const extent = router.radius * routerLightExtent
      let reachX = extent
      let reachY = extent
      for (const endpoint of navigation?.branchEndpoints(id) ?? []) {
        reachX = Math.max(reachX, Math.abs(router.x - endpoint.x))
        reachY = Math.max(reachY, Math.abs(router.y - endpoint.y))
      }
      const { width, height } = app.screen
      const inset = Math.min(32, Math.min(width, height) / 8)
      const routeFit = Math.min((width / 2 - inset) / reachX, (height / 2 - inset) / reachY)
      const scale = Math.max(
        minScale,
        Math.min(maxScale, routeFit, Math.max(camera.scale.x, fitScale * 1.35)),
      )
      startFocus({ kind: 'router', id, center: { x: router.x, y: router.y }, scale })
      syncRelationshipAndRegionAccents()
    }

    function clearRouterSelection() {
      if (focusTarget?.kind === 'router') cancelFocus()
      updateRouterSelection(undefined)
    }

    function positionRouterControls() {
      const bounds = app.canvas.getBoundingClientRect()
      routerControls?.position(
        bounds,
        projectNode,
        (camera.scale.x * bounds.width) / app.screen.width,
      )
    }

    const categoryLabels = regions.addLabels(camera)
    const stars = createCosmicStars(camera, scene.nodes, bakeTexture)

    const marks = new Graphics()
    const matchingMarks = new Graphics()
    camera.addChild(marks, matchingMarks, stars.emphasisLayer)
    drawMarks(marks)
    matchingMarks.visible = false

    function drawMarks(graphics: Graphics, isDrawn: (id: string) => boolean = () => true) {
      graphics.clear()
      for (const node of scene.nodes) {
        if (isDrawn(node.id)) drawProvenanceMark(graphics, node)
      }
    }

    function drawProvenanceMark(marks: Graphics, node: AtlasSceneNode) {
      const { x, y, radius } = node
      if (node.origin === 'owned') {
        marks.circle(x, y, radius * 0.7).stroke({ color: 0x101826, width: radius * 0.15 })
      } else if (node.origin === 'fork') {
        const half = radius * 0.37
        marks.rect(x - half, y - half, 2 * half, 2 * half).stroke({
          color: 0x101826,
          width: radius * 0.15,
        })
      }
      if (node.starred) {
        marks.circle(x, y - radius * 0.35, radius * 0.23).fill(0xffe6a3)
      }
    }
    let hasNavigated = false
    let fitting = false
    const markNavigated = ({ type }: { type: string }) => {
      if (!fitting) hasNavigated = true
      if (type === 'drag' || type === 'wheel' || type === 'pinch') {
        explicitLabelRegionId = undefined
        cancelFocus()
      }
    }
    camera.on('moved', markNavigated)
    camera.on('zoomed', markNavigated)

    let selectedNode: AtlasSceneNode | undefined
    let pinnedNode: AtlasSceneNode | undefined
    let pinnedTarget: NodeHoverTarget | null = null
    let matchingIds: ReadonlySet<string> = new Set(nodesById.keys())
    let focusTarget: CameraFocus | undefined
    let focusedRegion: AtlasSceneRegion | undefined
    let explicitLabelRegionId: string | undefined
    const mapLabels = createMapLabelLayer(app, camera, scene, categoryLabels, callbacks)
    const motionPreference = window.matchMedia?.('(prefers-reduced-motion: reduce)')
    const coarsePointer = window.matchMedia?.('(pointer: coarse)')
    const android = /Android/i.test(window.navigator.userAgent)
    const isDesktop = () => !android && !coarsePointer?.matches && app.screen.width >= 720
    const offscreenCue = new Graphics()
      .moveTo(-7, -5)
      .lineTo(0, 0)
      .lineTo(-7, 5)
      .stroke({ color: 0x94f8ff, width: 2.4, cap: 'round', join: 'round' })
    offscreenCue.visible = false
    app.stage.addChild(offscreenCue)
    let searchCandidate: AtlasSceneNode | undefined
    let hoverEnabled = true
    let hovered: NodeHoverTarget | null = null
    let pointer: { x: number; y: number } | undefined
    let pointerDirty = false
    let resumeHoverAt = 0

    function setSearchCandidate(id: string | undefined) {
      if (signal.aborted) return
      searchCandidate = id === undefined ? undefined : nodesById.get(id)
      stars.setCandidate(searchCandidate?.id)
      positionOffscreenCue()
    }

    function positionOffscreenCue() {
      offscreenCue.visible = false
      if (!searchCandidate || !matchingIds.has(searchCandidate.id) || camera.pause) return
      const { width, height } = app.screen
      const point = camera.toScreen(searchCandidate.x, searchCandidate.y)
      if (point.x >= 0 && point.x < width && point.y >= 0 && point.y < height) return

      // Intersect the direction to the target with a rectangle inset from the HUD.
      const offsetX = point.x - width / 2
      const offsetY = point.y - height / 2
      const insetX = Math.min(42, width / 4)
      const insetY = Math.min(86, height / 4)
      const ratio = Math.min(
        (width / 2 - insetX) / Math.abs(offsetX),
        (height / 2 - insetY) / Math.abs(offsetY),
      )
      offscreenCue.position.set(width / 2 + offsetX * ratio, height / 2 + offsetY * ratio)
      offscreenCue.rotation = Math.atan2(offsetY, offsetX)
      offscreenCue.visible = true
    }

    function syncRelationshipAndRegionAccents() {
      const selectedId =
        selectedNode && matchingIds.has(selectedNode.id) ? selectedNode.id : undefined
      connectionAccents.setTargets(hovered?.id, selectedId)
      const region = focusedRegion ?? (selectedId ? regionByMember.get(selectedId) : undefined)
      regions.setSelected(region?.id, focusedRegion ? `category:${focusedRegion.id}` : selectedId)
    }

    function clearPointer(immediate = false) {
      pointer = undefined
      pointerDirty = false
      stars.setNearby(noNearbyStars)
      regions.setPointer(undefined)
      navigation?.setHoveredRouter(undefined)
      app.canvas.style.cursor = ''
      if (hovered || immediate) {
        hovered = null
        stars.setHover(undefined)
        syncRelationshipAndRegionAccents()
        callbacks.hoverNode?.(null, immediate)
      }
    }

    function setHoverEnabled(enabled: boolean) {
      if (signal.aborted || hoverEnabled === enabled) return
      hoverEnabled = enabled
      if (!enabled) clearPointer(true)
    }

    function interruptHover() {
      resumeHoverAt = performance.now() + 135
      clearPointer(true)
    }

    function movePointer(event: PointerEvent) {
      if (
        event.pointerType === 'touch' ||
        event.buttons ||
        camera.pause ||
        !hoverEnabled ||
        focusTarget !== undefined ||
        performance.now() < resumeHoverAt
      ) {
        if (pointer || hovered) clearPointer(true)
        return
      }
      pointer = { x: event.clientX, y: event.clientY }
      pointerDirty = true
    }

    function drawCosmicEffects(ticker: Ticker) {
      const motionAllowed = !document.hidden && !motionPreference?.matches
      const animated = motionAllowed && !coarsePointer?.matches
      if (pointerDirty && pointer) {
        pointerDirty = false
        const bounds = app.canvas.getBoundingClientRect()
        const { target, nearby } = inspectPointer(pointer.x, pointer.y, bounds, animated)
        stars.setNearby(nearby)
        const world = worldAtPointer(pointer.x, pointer.y, bounds)
        regions.setPointer(world)
        const router = !target && routerAt(world, bounds)
        navigation?.setHoveredRouter(router ? router.id : undefined)
        app.canvas.style.cursor = target || router || categoryAt(world) ? 'pointer' : ''
        const anchor = target && anchorForNode(target, bounds)
        if (target && anchor) {
          if (
            hovered?.id !== target.id ||
            hovered.anchor.x !== anchor.x ||
            hovered.anchor.y !== anchor.y ||
            hovered.anchor.width !== anchor.width ||
            hovered.anchor.height !== anchor.height
          ) {
            hovered = { id: target.id, anchor }
            stars.setHover(target.id)
            syncRelationshipAndRegionAccents()
            callbacks.hoverNode?.(hovered)
          }
        } else if (hovered) {
          hovered = null
          stars.setHover(undefined)
          syncRelationshipAndRegionAccents()
          callbacks.hoverNode?.(null, false)
        }
      }
      if (pinnedNode) positionPinnedRepository()
      const delta = Math.min(ticker.deltaMS, 50)
      const desktop = isDesktop()
      regionSuns.layer.visible = desktop
      if (desktop) regionSuns.updateDetail(camera.scale.x)
      const lens = navigation?.draw(
        delta,
        motionAllowed,
        (camera.scale.x * app.canvas.getBoundingClientRect().width) / app.screen.width ||
          camera.scale.x,
        desktop && app.renderer.type === RendererType.WEBGL,
        camera.getVisibleBounds(),
        camera.scale.x * app.renderer.resolution,
      )
      if (callbacks.positionRouterLens) {
        if (lens) {
          const { width, height } = app.screen
          const point = camera.toScreen(lens.x, lens.y)
          callbacks.positionRouterLens({
            x: point.x / width,
            y: point.y / height,
            radius: (lens.radius * routerRim * camera.scale.x) / height,
            hover: lens.hover,
            ripple: lens.ripple,
          })
        } else {
          callbacks.positionRouterLens(undefined)
        }
      }
      regions.draw(delta, animated)
      connectionAccents.draw(delta, animated)
      stars.draw(delta, animated)
      mapLabels?.update({
        overviewScale: framing.fitScale,
        matchingIds,
        pointer: !coarsePointer?.matches && hoverEnabled ? pointer : undefined,
        focusedId: selectedNode?.id,
        searchId: searchCandidate?.id,
        explicitRegionId: focusTarget ? undefined : explicitLabelRegionId,
      })
    }

    function cancelFocus() {
      if (focusTarget === undefined) return
      focusTarget = undefined
      camera.plugins.remove('animate')
    }

    function snapToFocus({ center, scale }: CameraFocus) {
      camera.setZoom(scale).moveCenter(center)
      camera.hitArea = camera.getVisibleBounds()
      positionOffscreenCue()
      positionRouterControls()
    }

    function startFocus(target: CameraFocus) {
      cancelFocus()
      clearPointer(true)
      hasNavigated = true
      if (motionPreference?.matches) {
        snapToFocus(target)
        return
      }

      const { x, y } = camera.center
      const travel = Math.hypot(x - target.center.x, y - target.center.y) * camera.scale.x
      focusTarget = target
      camera.animate({
        position: target.center,
        scale: target.scale,
        time: Math.min(750, 450 + travel * 0.4),
        ease: 'easeInOutCubic',
      })
    }

    function focusNode(id: string) {
      if (signal.aborted || camera.pause) return
      const node = nodesById.get(id)
      if (!node || !matchingIds.has(id)) {
        cancelFocus()
        return
      }
      clearRouterSelection()
      focusedRegion = undefined
      explicitLabelRegionId = undefined
      const { fitScale, maxScale } = framing
      const scale = Math.min(maxScale, Math.max(camera.scale.x, fitScale * 1.8, 14 / node.radius))
      startFocus({ kind: 'repository', id, center: { x: node.x, y: node.y }, scale })
    }

    function hasMatchingMembers(region: AtlasSceneRegion) {
      return region.memberIds.some((id) => matchingIds.has(id))
    }

    function focusCategory(id: string) {
      if (signal.aborted || camera.pause) return false
      const region = regionsById.get(id)
      if (!region || !hasMatchingMembers(region)) return false
      clearRouterSelection()
      callbacks.focusCategory?.(id)
      if (signal.aborted || camera.pause) return false
      focusedRegion = region
      explicitLabelRegionId = region.id
      const fit = getAtlasCategoryFraming(
        region.bounds,
        app.screen.width,
        app.screen.height,
        framing,
      )
      startFocus({ kind: 'category', id, ...fit })
      return true
    }

    function finishFocus() {
      focusTarget = undefined
    }

    function handleMotionPreferenceChange() {
      if (motionPreference?.matches && focusTarget) {
        const target = focusTarget
        cancelFocus()
        snapToFocus(target)
      }
    }

    function setMatchingIds(ids: ReadonlySet<string>) {
      if (signal.aborted || ids === matchingIds) return
      const previous = matchingIds
      matchingIds = ids
      if (focusTarget?.kind === 'repository' && !ids.has(focusTarget.id)) cancelFocus()
      if (focusedRegion && !hasMatchingMembers(focusedRegion)) {
        explicitLabelRegionId = undefined
        focusedRegion = undefined
        if (focusTarget?.kind === 'category') cancelFocus()
      }
      if (hovered && !ids.has(hovered.id)) clearPointer(true)
      if (pointer) pointerDirty = true
      let changed = false
      let allMatch = true
      for (const { id } of scene.nodes) {
        const matches = ids.has(id)
        if (!matches) allMatch = false
        if (matches === previous.has(id)) continue
        changed = true
        stars.setMatch(id, matches)
      }
      if (!changed) return

      regions.setMatchingIds(ids)
      connectionAccents.setMatchingIds(ids)
      syncRelationshipAndRegionAccents()
      connections.alpha = marks.alpha = allMatch ? 1 : excludedAlpha
      matchingConnections.visible = matchingMarks.visible = !allMatch
      if (allMatch) {
        drawConnections(connections)
        drawMarks(marks)
      } else {
        const matchesEdge = ({ source, target }: AtlasSceneData['edges'][number]) =>
          ids.has(source) && ids.has(target)
        drawConnections(connections, (edge) => !matchesEdge(edge))
        drawConnections(matchingConnections, matchesEdge)
        drawMarks(marks, (id) => !ids.has(id))
        drawMarks(matchingMarks, (id) => ids.has(id))
      }
      stars.setSelected(selectedNode?.id)
      stars.setCandidate(searchCandidate?.id)
      positionOffscreenCue()
    }

    function projectNode(node: { x: number; y: number }, bounds: DOMRect) {
      const point = camera.toScreen(node.x, node.y)
      return {
        x: (point.x / app.screen.width) * bounds.width,
        y: (point.y / app.screen.height) * bounds.height,
      }
    }

    function inspectPointer(clientX: number, clientY: number, bounds: DOMRect, proximity: boolean) {
      const x = clientX - bounds.left
      const y = clientY - bounds.top
      if (x < 0 || y < 0 || x >= bounds.width || y >= bounds.height) {
        return { target: undefined, nearby: noNearbyStars }
      }

      // The viewport can translate and scale, and the last matching core is drawn on top.
      const origin = projectNode(projectionOrigin, bounds)
      const scaleX = (camera.scale.x * bounds.width) / app.screen.width
      const scaleY = (camera.scale.y * bounds.height) / app.screen.height
      const nearest: { id: string; distance: number }[] = []
      let target: AtlasSceneNode | undefined
      for (const node of scene.nodes) {
        if (!matchingIds.has(node.id)) continue
        const dx = x - origin.x - node.x * scaleX
        const dy = y - origin.y - node.y * scaleY
        const radiusX = node.radius * scaleX
        const radiusY = node.radius * scaleY
        if ((dx / radiusX) ** 2 + (dy / radiusY) ** 2 <= 1) target = node
        if (!proximity || Math.abs(dx) >= proximityRadius || Math.abs(dy) >= proximityRadius) {
          continue
        }
        const distance = dx * dx + dy * dy
        if (distance >= proximityRadius ** 2) continue
        const index = nearest.findIndex((entry) => distance < entry.distance)
        if (index >= 0) nearest.splice(index, 0, { id: node.id, distance })
        else if (nearest.length < proximityLimit) nearest.push({ id: node.id, distance })
        if (nearest.length > proximityLimit) nearest.pop()
      }
      const nearby = nearest.length
        ? new Map(
            nearest.map(({ id, distance }) => [
              id,
              (1 - Math.sqrt(distance) / proximityRadius) ** 2,
            ]),
          )
        : noNearbyStars
      return { target, nearby }
    }

    function worldAtPointer(clientX: number, clientY: number, bounds: DOMRect) {
      const x = clientX - bounds.left
      const y = clientY - bounds.top
      if (x < 0 || y < 0 || x >= bounds.width || y >= bounds.height) return undefined
      return camera.toWorld(
        (x / bounds.width) * app.screen.width,
        (y / bounds.height) * app.screen.height,
      )
    }

    function categoryAt(point: { x: number; y: number } | undefined) {
      if (!point || !isAtlasOverviewScale(camera.scale.x, framing.fitScale)) return undefined
      return scene.regions.find((region) => {
        const dx = point.x - region.x
        const dy = point.y - region.y
        return dx * dx + dy * dy <= region.radius ** 2 && hasMatchingMembers(region)
      })
    }

    function routerAt(point: { x: number; y: number } | undefined, bounds: DOMRect, touch = false) {
      if (!routers.length || bounds.width <= 0) return undefined
      const pixelsPerUnit = (camera.scale.x * bounds.width) / app.screen.width
      return hitMapRouter(routers, point, (touch ? routerTouchRadius : 18) / pixelsPerUnit)
    }

    function hitMapTarget(
      clientX: number,
      clientY: number,
      pointerType?: string,
    ): MapHit | undefined {
      const bounds = app.canvas.getBoundingClientRect()
      const node = inspectPointer(clientX, clientY, bounds, false).target
      if (node) return { id: `repository:${node.id}`, node }
      const world = worldAtPointer(clientX, clientY, bounds)
      const router = routerAt(world, bounds, pointerType === 'touch')
      if (router) return { id: `router:${router.id}`, routerId: router.id }
      const region = categoryAt(world)
      return region ? { id: `category:${region.id}`, region } : undefined
    }

    function anchorForNode(node: AtlasSceneNode, bounds: DOMRect): NodeAnchor | null {
      const { x, y } = projectNode(node, bounds)
      const { width, height } = bounds
      return x >= 0 && y >= 0 && x < width && y < height ? { x, y, width, height } : null
    }

    function positionPinnedRepository(initial = false) {
      if (!callbacks.positionPinnedRepository) return
      const previous = pinnedTarget
      pinnedTarget = null
      if (pinnedNode) {
        const bounds = app.canvas.getBoundingClientRect()
        const anchor = anchorForNode(pinnedNode, bounds)
        const margin = Math.min(12, bounds.width / 4, bounds.height / 4)
        if (
          anchor &&
          (initial ||
            previous?.id === pinnedNode.id ||
            (anchor.x >= margin &&
              anchor.x < anchor.width - margin &&
              anchor.y >= margin &&
              anchor.y < anchor.height - margin))
        ) {
          if (
            previous?.id === pinnedNode.id &&
            previous.anchor.x === anchor.x &&
            previous.anchor.y === anchor.y &&
            previous.anchor.width === anchor.width &&
            previous.anchor.height === anchor.height
          ) {
            pinnedTarget = previous
            return
          }
          pinnedTarget = { id: pinnedNode.id, anchor }
        }
      }
      if (pinnedTarget || previous) callbacks.positionPinnedRepository(pinnedTarget)
    }

    function setPinnedRepository(id: string | undefined) {
      if (signal.aborted) return
      const next = id === undefined ? undefined : nodesById.get(id)
      const initial = next !== pinnedNode
      pinnedNode = next
      positionPinnedRepository(initial)
    }

    const layout = () => {
      const { width, height, resolution } = measureHost(host)
      if (width < 2 || height < 2) return
      const center = camera.center
      const scale = camera.scale.x
      framing = getAtlasFraming(scene.bounds, width, height)
      const { fitScale, minScale, maxScale, center: overview } = framing
      fitting = true
      try {
        if (
          width !== app.screen.width ||
          height !== app.screen.height ||
          resolution !== app.renderer.resolution
        ) {
          cancelFocus()
          app.renderer.resize(width, height, resolution)
          camera.resize(width, height)
        }
        camera.clampZoom({ minScale, maxScale })
        camera.setZoom(hasNavigated ? scale : fitScale).moveCenter(hasNavigated ? center : overview)
        camera.hitArea = camera.getVisibleBounds()
      } finally {
        fitting = false
      }
      regionSuns.layer.visible = isDesktop()
      if (regionSuns.layer.visible) regionSuns.updateDetail(camera.scale.x)
      if (pointer) pointerDirty = true
      positionOffscreenCue()
      positionRouterControls()
    }
    function resetView() {
      if (signal.aborted || camera.pause) return
      cancelFocus()
      focusedRegion = undefined
      explicitLabelRegionId = undefined
      clearPointer(true)
      hasNavigated = false
      layout()
    }

    resize = layout
    layout()

    app.canvas.setAttribute('role', 'img')
    app.canvas.setAttribute(
      'aria-label',
      `Map of ${scene.nodes.length} repositories grouped into regions`,
    )
    host.append(app.canvas)
    if (routerControls) {
      routerControlsElement = routerControls.element
      host.append(routerControlsElement)
      positionRouterControls()
    }
    function setSelection(id: string | undefined) {
      if (signal.aborted) return
      if (
        focusTarget &&
        (focusTarget.kind === 'repository' ? id !== focusTarget.id : id !== selectedNode?.id)
      ) {
        cancelFocus()
      }
      const previousNode = selectedNode
      selectedNode = id === undefined ? undefined : nodesById.get(id)
      if (selectedNode && selectedNode !== previousNode) clearRouterSelection()
      if (selectedNode) {
        focusedRegion = undefined
        explicitLabelRegionId = undefined
      }
      stars.setSelected(selectedNode?.id)
      if (
        id === undefined &&
        previousNode &&
        matchingIds.has(previousNode.id) &&
        anchorForNode(previousNode, app.canvas.getBoundingClientRect())
      ) {
        stars.fadeSelection(previousNode.id)
      }
      syncRelationshipAndRegionAccents()
    }

    function enableInput() {
      // A paused viewport retains gesture plugin state. Installing fresh plugins
      // on resume prevents a press from before the dialog from continuing.
      camera.drag({ mouseButtons: 'left', wheel: false }).pinch().wheel({ trackpadPinch: true })
      return bindAtlasInput(app.canvas, {
        hitNode: hitMapTarget,
        setPressedNode(target) {
          navigation?.setPressedRouter(target && 'routerId' in target ? target.routerId : undefined)
        },
        activateEmptySpace() {
          clearRouterSelection()
          callbacks.activateEmptySpace?.()
        },
        selectNode(target) {
          if ('routerId' in target) {
            selectRouter(target.routerId)
            return
          }
          if ('region' in target) {
            focusCategory(target.region.id)
            return
          }
          clearRouterSelection()
          cancelFocus()
          callbacks.selectNode(target.node)
          setSelection(target.node.id)
        },
      })
    }

    let disposeInput = enableInput()
    function setInputEnabled(enabled: boolean) {
      const paused = !enabled
      if (signal.aborted || camera.pause === paused) return
      camera.pause = paused
      routerControls?.setEnabled(enabled)
      positionOffscreenCue()
      if (enabled) {
        disposeInput = enableInput()
        return
      }

      cancelFocus()
      clearPointer(true)
      disposeInput()
      camera.input.clear()
    }

    const hoverListeners = new AbortController()
    const listenerOptions = { signal: hoverListeners.signal, passive: true }
    app.canvas.addEventListener(
      'webglcontextrestored',
      () => navigation?.restoreContext(),
      listenerOptions,
    )
    app.canvas.addEventListener('pointermove', movePointer, listenerOptions)
    app.canvas.addEventListener('pointerleave', () => clearPointer(), listenerOptions)
    app.canvas.addEventListener(
      'pointerdown',
      (event) => {
        if (event.pointerType === 'touch') interruptHover()
      },
      listenerOptions,
    )
    app.canvas.addEventListener('pointercancel', interruptHover, listenerOptions)
    window.addEventListener(
      'keydown',
      (event) => {
        if (
          event.key !== 'Escape' ||
          event.defaultPrevented ||
          event.isComposing ||
          !selectedRouterId
        )
          return
        clearRouterSelection()
        event.preventDefault()
      },
      { signal: hoverListeners.signal },
    )
    window.addEventListener(
      'blur',
      () => {
        camera.input.clear()
        interruptHover()
      },
      listenerOptions,
    )
    document.addEventListener(
      'visibilitychange',
      () => {
        if (document.hidden) clearPointer(true)
      },
      listenerOptions,
    )
    camera.on('moved', positionOffscreenCue)
    camera.on('zoomed', positionOffscreenCue)
    if (routerControls) {
      camera.on('moved', positionRouterControls)
      camera.on('zoomed', positionRouterControls)
    }
    camera.on('drag-start', cancelFocus)
    camera.on('drag-start', interruptHover)
    camera.on('pinch-start', cancelFocus)
    camera.on('pinch-start', interruptHover)
    camera.on('wheel-start', cancelFocus)
    camera.on('wheel-start', interruptHover)
    camera.on('animate-end', finishFocus)
    app.ticker.add(drawCosmicEffects, undefined, UPDATE_PRIORITY.LOW + 1)
    motionPreference?.addEventListener('change', handleMotionPreferenceChange)
    disposeInteractions = () => {
      motionPreference?.removeEventListener('change', handleMotionPreferenceChange)
      hoverListeners.abort()
      app.ticker.remove(drawCosmicEffects)
      mapLabels?.dispose()
      cancelFocus()
      disposeInput()
    }
    app.render()
    app.start()

    observer = new ResizeObserver(layout)
    observer.observe(host)
    window.addEventListener('resize', layout)
    signal.addEventListener('abort', dispose, { once: true })
    return {
      setSelection,
      setPinnedRepository,
      setMatchingIds,
      setInputEnabled,
      setHoverEnabled,
      setSearchCandidate,
      focusNode,
      focusCategory,
      cancelFocus,
      resetView,
      clearRouterSelection,
    }
  } catch (error) {
    dispose()
    throw error
  }
}

function measureHost(host: HTMLElement) {
  return {
    width: Math.max(1, host.clientWidth),
    height: Math.max(1, host.clientHeight),
    resolution: Math.min(window.devicePixelRatio || 1, 2),
  }
}
