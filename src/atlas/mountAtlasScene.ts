import { Application, Graphics, Sprite, type Texture } from 'pixi.js'
import { Viewport } from 'pixi-viewport'
import { bindAtlasInput, dragThreshold } from './bindAtlasInput'
import { sampleEdges, sampleNodes, type SampleNode, worldHeight, worldWidth } from './sampleGraph'

export interface NodeAnchor {
  x: number
  y: number
  width: number
  height: number
}

interface AtlasSceneCallbacks {
  selectNode: (node: SampleNode) => void
  positionLabel: (anchor: NodeAnchor | null) => void
  openSampleAction: (node: SampleNode) => void
}

export async function mountAtlasScene(
  host: HTMLElement,
  signal: AbortSignal,
  callbacks: AtlasSceneCallbacks,
): Promise<void> {
  const app = new Application()
  let viewport: Viewport | undefined
  let nodeTexture: Texture | undefined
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
    nodeTexture?.destroy(true)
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

    const camera = new Viewport({
      screenWidth: app.screen.width,
      screenHeight: app.screen.height,
      worldWidth,
      worldHeight,
      events: app.renderer.events,
      ticker: app.ticker,
      passiveWheel: false,
      threshold: dragThreshold,
    })
    viewport = camera
    app.stage.addChild(camera)
    camera
      .drag({ mouseButtons: 'left', wheel: false })
      .pinch()
      .wheel({ trackpadPinch: true })
      .clampZoom({ minScale: 0.1, maxScale: 3.2 })

    const connections = new Graphics()
    camera.addChild(connections)
    for (const edge of sampleEdges) {
      const from = sampleNodes[edge.from]
      const to = sampleNodes[edge.to]
      if (from && to) connections.moveTo(from.x, from.y).lineTo(to.x, to.y)
    }
    connections.stroke({ color: 0x7187ac, width: 1.4, alpha: 0.55 })

    const glyph = new Graphics().circle(0, 0, 12).fill(0xffffff)
    try {
      nodeTexture = app.renderer.generateTexture({ target: glyph, resolution: 2, antialias: true })
    } finally {
      glyph.destroy({ context: true })
    }
    for (const node of sampleNodes) {
      const sprite = new Sprite({ texture: nodeTexture, anchor: 0.5 })
      sprite.position.set(node.x, node.y)
      sprite.setSize(node.radius * 2)
      sprite.tint = node.color
      camera.addChild(sprite)
    }

    let hasNavigated = false
    const markNavigated = () => {
      hasNavigated = true
    }
    camera.on('moved', markNavigated)
    camera.on('zoomed', markNavigated)

    let selectedNode: SampleNode | undefined

    function projectNode(node: SampleNode, bounds: DOMRect) {
      const point = camera.toScreen(node.x, node.y)
      return {
        x: (point.x / app.screen.width) * bounds.width,
        y: (point.y / app.screen.height) * bounds.height,
      }
    }

    function hitNode(clientX: number, clientY: number): SampleNode | undefined {
      const bounds = app.canvas.getBoundingClientRect()
      const x = clientX - bounds.left
      const y = clientY - bounds.top
      if (x < 0 || y < 0 || x >= bounds.width || y >= bounds.height) return

      // The last matching glyph is drawn on top.
      const scaleX = (camera.scale.x * bounds.width) / app.screen.width
      const scaleY = (camera.scale.y * bounds.height) / app.screen.height
      let hit: SampleNode | undefined
      for (const node of sampleNodes) {
        const point = projectNode(node, bounds)
        const radiusX = node.radius * scaleX
        const radiusY = node.radius * scaleY
        if (((x - point.x) / radiusX) ** 2 + ((y - point.y) / radiusY) ** 2 <= 1) hit = node
      }
      return hit
    }

    function updateSelectedPosition() {
      if (!selectedNode) return
      const bounds = app.canvas.getBoundingClientRect()
      const { x, y } = projectNode(selectedNode, bounds)
      const { width, height } = bounds
      callbacks.positionLabel(
        x >= 0 && y >= 0 && x < width && y < height ? { x, y, width, height } : null,
      )
    }

    const layout = () => {
      const { width, height, resolution } = measureHost(host)
      if (width < 2 || height < 2) return
      const center = camera.center
      if (
        width !== app.screen.width ||
        height !== app.screen.height ||
        resolution !== app.renderer.resolution
      ) {
        app.renderer.resize(width, height, resolution)
        camera.resize(width, height)
      }
      if (hasNavigated) camera.moveCenter(center)
      else camera.fit().moveCenter(worldWidth / 2, worldHeight / 2)
      updateSelectedPosition()
    }
    resize = layout
    layout()

    app.canvas.setAttribute('role', 'img')
    app.canvas.setAttribute('aria-label', 'Map of 50 sample repositories connected by lines')
    host.append(app.canvas)
    const disposeInput = bindAtlasInput(app.canvas, {
      hitNode,
      selectNode(node) {
        selectedNode = node
        callbacks.selectNode(node)
        updateSelectedPosition()
      },
      openSampleAction: callbacks.openSampleAction,
    })
    camera.on('moved', updateSelectedPosition)
    disposeInteractions = () => {
      disposeInput()
      camera.off('moved', updateSelectedPosition)
    }
    app.render()
    app.start()

    observer = new ResizeObserver(layout)
    observer.observe(host)
    window.addEventListener('resize', layout)
    signal.addEventListener('abort', dispose, { once: true })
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
