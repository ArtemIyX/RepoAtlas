import { Application, Graphics, Sprite, type Texture } from 'pixi.js'
import { Viewport } from 'pixi-viewport'
import { sampleEdges, sampleNodes, worldHeight, worldWidth } from './sampleGraph'

export async function mountAtlasScene(host: HTMLElement, signal: AbortSignal): Promise<void> {
  const app = new Application()
  let viewport: Viewport | undefined
  let nodeTexture: Texture | undefined
  let observer: ResizeObserver | undefined
  let resize: (() => void) | undefined

  function dispose() {
    signal.removeEventListener('abort', dispose)
    observer?.disconnect()
    if (resize) window.removeEventListener('resize', resize)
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
    }
    resize = layout
    layout()

    app.canvas.setAttribute('role', 'img')
    app.canvas.setAttribute('aria-label', 'Map of 50 sample repositories connected by lines')
    host.append(app.canvas)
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
