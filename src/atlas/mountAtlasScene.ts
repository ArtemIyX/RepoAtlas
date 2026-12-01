import { Application, Graphics, Text, UPDATE_PRIORITY, type Texture, type Ticker } from 'pixi.js'
import { Viewport } from 'pixi-viewport'
import { getAtlasFraming } from './atlasCamera'
import { bindAtlasInput, dragThreshold } from './bindAtlasInput'
import { createCosmicStars } from './cosmicStars'
import type { AtlasSceneData, AtlasSceneNode } from './createAtlasSceneModel'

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

interface AtlasSceneCallbacks {
  selectNode: (node: AtlasSceneNode) => void
  positionLabel: (anchor: NodeAnchor | null) => void
  hoverNode?: (target: NodeHoverTarget | null, immediate?: boolean) => void
}

export interface AtlasSceneSelection {
  setSelection(id: string | undefined): void
  setMatchingIds(ids: ReadonlySet<string>): void
  setInputEnabled(enabled: boolean): void
  setHoverEnabled(enabled: boolean): void
  setSearchCandidate(id: string | undefined): void
  focusNode(id: string): void
  cancelFocus(): void
  resetView(): void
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

  function dispose() {
    signal.removeEventListener('abort', dispose)
    observer?.disconnect()
    if (resize) window.removeEventListener('resize', resize)
    disposeInteractions?.()
    viewport?.plugins.removeAll()
    viewport?.destroy({ children: true, context: true })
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

    const framing = getAtlasFraming(scene.bounds, app.screen.width, app.screen.height)
    const camera = new Viewport({
      screenWidth: app.screen.width,
      screenHeight: app.screen.height,
      worldWidth: framing.worldWidth,
      worldHeight: framing.worldHeight,
      events: app.renderer.events,
      ticker: app.ticker,
      passiveWheel: false,
      threshold: dragThreshold,
    })
    viewport = camera
    app.stage.addChild(camera)

    const regions = new Graphics()
    camera.addChild(regions)
    for (const region of scene.regions) {
      regions
        .circle(region.x, region.y, region.radius)
        .fill({ color: region.color, alpha: 0.075 })
        .stroke({ color: region.color, alpha: 0.25, width: 1.2 })
    }

    const nodesById = new Map(scene.nodes.map((node) => [node.id, node]))
    const connections = new Graphics()
    const matchingConnections = new Graphics()
    camera.addChild(connections, matchingConnections)

    function drawConnections(
      graphics: Graphics,
      isDrawn: (edge: AtlasSceneData['edges'][number]) => boolean = () => true,
    ) {
      graphics.clear()
      for (const edge of scene.edges) {
        if (!isDrawn(edge)) continue
        const from = nodesById.get(edge.source)
        const to = nodesById.get(edge.target)
        if (from && to) graphics.moveTo(from.x, from.y).lineTo(to.x, to.y)
      }
      graphics.stroke({ color: 0x7187ac, width: 1.4, alpha: 0.55 })
    }
    drawConnections(connections)
    matchingConnections.visible = false

    for (const region of scene.regions) {
      const label = new Text({
        text: region.label,
        style: {
          fill: 0xe8edf8,
          fontFamily: 'Space Mono, Consolas, monospace',
          fontSize: 18,
          fontWeight: '600',
          align: 'center',
          wordWrap: true,
          wordWrapWidth: region.radius * 1.4,
          breakWords: true,
        },
      })
      label.anchor.set(0.5, 0)
      label.position.set(region.x, region.y - region.radius + 10)
      camera.addChild(label)
    }

    const stars = createCosmicStars(camera, scene.nodes, (target) => {
      const texture = app.renderer.generateTexture({ target, resolution: 2, antialias: true })
      generatedTextures.push(texture)
      return texture
    })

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
      if (type === 'drag' || type === 'wheel' || type === 'pinch') cancelFocus()
    }
    camera.on('moved', markNavigated)
    camera.on('zoomed', markNavigated)

    let selectedNode: AtlasSceneNode | undefined
    let matchingIds: ReadonlySet<string> = new Set(nodesById.keys())
    let focusTarget: string | undefined
    const motionPreference = window.matchMedia?.('(prefers-reduced-motion: reduce)')
    const coarsePointer = window.matchMedia?.('(pointer: coarse)')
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

    function clearPointer(immediate = false) {
      pointer = undefined
      pointerDirty = false
      stars.setNearby(noNearbyStars)
      if (hovered || immediate) {
        hovered = null
        stars.setHover(undefined)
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
      const animated = !document.hidden && !motionPreference?.matches && !coarsePointer?.matches
      if (pointerDirty && pointer) {
        pointerDirty = false
        const bounds = app.canvas.getBoundingClientRect()
        const { target, nearby } = inspectPointer(pointer.x, pointer.y, bounds, animated)
        stars.setNearby(nearby)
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
            callbacks.hoverNode?.(hovered)
          }
        } else if (hovered) {
          hovered = null
          stars.setHover(undefined)
          callbacks.hoverNode?.(null, false)
        }
      }
      stars.draw(Math.min(ticker.deltaMS, 50), animated)
    }

    function cancelFocus() {
      if (focusTarget === undefined) return
      focusTarget = undefined
      camera.plugins.remove('animate')
    }

    function focusNode(id: string) {
      if (signal.aborted || camera.pause) return
      cancelFocus()
      const node = nodesById.get(id)
      if (!node || !matchingIds.has(id)) return
      clearPointer(true)

      const { fitScale, maxScale } = getAtlasFraming(
        scene.bounds,
        app.screen.width,
        app.screen.height,
      )
      const scale = Math.min(maxScale, Math.max(camera.scale.x, fitScale * 1.8, 14 / node.radius))
      const position = { x: node.x, y: node.y }
      hasNavigated = true
      if (motionPreference?.matches) {
        camera.setZoom(scale).moveCenter(position)
        camera.hitArea = camera.getVisibleBounds()
        updateSelectedPosition()
        return
      }

      const center = camera.center
      const travel = Math.hypot(center.x - node.x, center.y - node.y) * camera.scale.x
      focusTarget = id
      camera.animate({
        position,
        scale,
        time: Math.min(750, 450 + travel * 0.4),
        ease: 'easeInOutCubic',
      })
    }

    function finishFocus() {
      focusTarget = undefined
      updateSelectedPosition()
    }

    function handleMotionPreferenceChange() {
      if (motionPreference?.matches && focusTarget !== undefined) focusNode(focusTarget)
    }

    function setMatchingIds(ids: ReadonlySet<string>) {
      if (signal.aborted || ids === matchingIds) return
      const previous = matchingIds
      matchingIds = ids
      if (focusTarget !== undefined && !ids.has(focusTarget)) cancelFocus()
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
      updateSelectionLabel()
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

    function hitNode(clientX: number, clientY: number) {
      return inspectPointer(clientX, clientY, app.canvas.getBoundingClientRect(), false).target
    }

    function updateSelectionLabel() {
      if (!selectedNode || !matchingIds.has(selectedNode.id)) callbacks.positionLabel(null)
      else updateSelectedPosition()
    }

    function anchorForNode(node: AtlasSceneNode, bounds: DOMRect): NodeAnchor | null {
      const { x, y } = projectNode(node, bounds)
      const { width, height } = bounds
      return x >= 0 && y >= 0 && x < width && y < height ? { x, y, width, height } : null
    }

    function updateSelectedPosition() {
      if (!selectedNode || !matchingIds.has(selectedNode.id)) return
      callbacks.positionLabel(anchorForNode(selectedNode, app.canvas.getBoundingClientRect()))
    }

    const layout = () => {
      const { width, height, resolution } = measureHost(host)
      if (width < 2 || height < 2) return
      const center = camera.center
      const scale = camera.scale.x
      const {
        fitScale,
        minScale,
        maxScale,
        center: overview,
      } = getAtlasFraming(scene.bounds, width, height)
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
      if (pointer) pointerDirty = true
      positionOffscreenCue()
      updateSelectedPosition()
    }
    function resetView() {
      if (signal.aborted || camera.pause) return
      cancelFocus()
      clearPointer(true)
      hasNavigated = false
      layout()
    }

    resize = layout
    layout()

    app.canvas.setAttribute('role', 'img')
    app.canvas.setAttribute(
      'aria-label',
      `Map of ${scene.nodes.length} repositories connected by lines`,
    )
    host.append(app.canvas)
    function setSelection(id: string | undefined) {
      if (signal.aborted) return
      if (id !== focusTarget) cancelFocus()
      selectedNode = id === undefined ? undefined : nodesById.get(id)
      stars.setSelected(selectedNode?.id)
      updateSelectionLabel()
    }

    function enableInput() {
      // A paused viewport retains gesture plugin state. Installing fresh plugins
      // on resume prevents a press from before the dialog from continuing.
      camera.drag({ mouseButtons: 'left', wheel: false }).pinch().wheel({ trackpadPinch: true })
      return bindAtlasInput(app.canvas, {
        hitNode,
        selectNode(node) {
          cancelFocus()
          callbacks.selectNode(node)
          setSelection(node.id)
        },
      })
    }

    let disposeInput = enableInput()
    function setInputEnabled(enabled: boolean) {
      const paused = !enabled
      if (signal.aborted || camera.pause === paused) return
      camera.pause = paused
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
    window.addEventListener('blur', interruptHover, listenerOptions)
    document.addEventListener(
      'visibilitychange',
      () => {
        if (document.hidden) clearPointer(true)
      },
      listenerOptions,
    )
    camera.on('moved', updateSelectedPosition)
    camera.on('moved', positionOffscreenCue)
    camera.on('zoomed', positionOffscreenCue)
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
      setMatchingIds,
      setInputEnabled,
      setHoverEnabled,
      setSearchCandidate,
      focusNode,
      cancelFocus,
      resetView,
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
