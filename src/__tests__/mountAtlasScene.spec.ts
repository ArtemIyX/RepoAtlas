import { EventBoundary, FederatedPointerEvent, Graphics, Point, Sprite, type Ticker } from 'pixi.js'
import { Viewport } from 'pixi-viewport'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { AtlasSceneData, AtlasSceneNode } from '../atlas/createAtlasSceneModel'
import { mountAtlasScene, type NodeHoverTarget } from '../atlas/mountAtlasScene'

import type { MapLabel } from '../atlas/mapLabels'

const { captureCamera, captureTick } = vi.hoisted(() => ({
  captureCamera: vi.fn<(camera: Viewport) => void>(),
  captureTick: vi.fn<(update: (ticker: Ticker) => void) => void>(),
}))

vi.mock('pixi.js', async (importOriginal) => {
  const pixi = await importOriginal<typeof import('pixi.js')>()
  return {
    ...pixi,
    Application: class {
      canvas = document.createElement('canvas')
      screen = { width: 400, height: 300 }
      stage = new pixi.Container()
      ticker = { add: captureTick, remove: vi.fn() }
      renderer = {
        resolution: 1,
        generateTexture: () => new pixi.Texture({}),
        resize() {},
      }

      async init() {
        this.canvas.getBoundingClientRect = () => new DOMRect(0, 0, 400, 300)
      }

      render() {}
      start() {}
      destroy() {
        this.canvas.remove()
      }
    },
  }
})

vi.mock('pixi-viewport', async () => {
  const { Container } = await import('pixi.js')
  class TestViewport extends Container {
    center = { x: 200, y: 150 }
    pause = false
    input = { clear: vi.fn<() => void>() }
    plugins = { removeAll() {}, remove: vi.fn<(name: string) => void>() }
    animate = vi.fn<Viewport['animate']>(() => this as unknown as Viewport)
    setZoom = vi.fn<Viewport['setZoom']>(() => this as unknown as Viewport)
    moveCenter = vi.fn<Viewport['moveCenter']>(() => this as unknown as Viewport)

    constructor() {
      super()
      captureCamera(this as unknown as Viewport)
    }

    drag = vi.fn<Viewport['drag']>(() => this as unknown as Viewport)
    pinch = vi.fn<Viewport['pinch']>(() => this as unknown as Viewport)
    wheel = vi.fn<Viewport['wheel']>(() => this as unknown as Viewport)

    clampZoom() {}
    resize() {}
    getVisibleBounds() {
      return new DOMRect(0, 0, 400, 300)
    }
    toScreen(x: number, y: number) {
      return { x, y }
    }
    toWorld(x: number, y: number) {
      return { x, y }
    }
  }

  return { Viewport: TestViewport }
})

const cleanup: Array<() => void> = []
afterEach(() => {
  for (const dispose of cleanup.splice(0)) dispose()
  captureCamera.mockClear()
  captureTick.mockClear()
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

function node(id: string, x: number, origin: AtlasSceneNode['origin']): AtlasSceneNode {
  return { id, label: id, x, y: 150, radius: 8, color: 0x78dda2, origin, starred: true }
}

async function setup(
  reducedMotion = false,
  touchOnly = false,
  navigation?: AtlasSceneData['navigation'],
) {
  const motionPreference = Object.assign(new EventTarget(), { matches: reducedMotion })
  const coarsePointer = Object.assign(new EventTarget(), { matches: touchOnly })
  vi.stubGlobal('matchMedia', (query: string) =>
    query.includes('pointer') ? coarsePointer : motionPreference,
  )
  vi.stubGlobal(
    'ResizeObserver',
    class {
      observe() {}
      disconnect() {}
    },
  )
  const host = document.createElement('section')
  document.body.append(host)
  Object.defineProperties(host, {
    clientWidth: { value: 400 },
    clientHeight: { value: 300 },
  })
  const a = node('a', 100, 'owned')
  const b = node('b', 200, 'fork')
  const c = node('c', 300, 'external')
  const scene: AtlasSceneData = {
    bounds: { minX: 25, maxX: 375, minY: 25, maxY: 275 },
    nodes: [a, b, c],
    navigation,
    regions: [
      {
        id: 'b',
        label: 'Core maps',
        x: 146,
        y: 150,
        radius: 64,
        color: 0xff70ba,
        bounds: { minX: 82, maxX: 210, minY: 86, maxY: 214 },
        memberIds: ['a'],
      },
    ],
    edges: [
      { source: a.id, target: c.id, direction: 'undirected' },
      { source: b.id, target: c.id, direction: 'forward' },
    ],
  }
  const abort = new AbortController()
  cleanup.push(() => {
    abort.abort()
    host.remove()
  })
  const callbacks = {
    selectNode: vi.fn<(node: AtlasSceneNode) => void>(),
    positionLabels: vi.fn<(labels: readonly MapLabel[]) => void>(),
    previewLabelId: vi.fn<() => string | undefined>(),
    hoverNode: vi.fn<(target: NodeHoverTarget | null, immediate?: boolean) => void>(),
    focusCategory: vi.fn<(id: string) => void>(),
    positionPinnedRepository: vi.fn<(target: NodeHoverTarget | null) => void>(),
    activateEmptySpace: vi.fn<() => void>(),
  }
  const handle = await mountAtlasScene(host, abort.signal, callbacks, scene)
  const camera = captureCamera.mock.calls[0]![0]
  const canvas = host.querySelector('canvas')!

  function pointer(
    type: string,
    clientX: number,
    pointerType = 'mouse',
    pointerId = 1,
    clientY = 150,
  ) {
    canvas.dispatchEvent(
      new PointerEvent(type, {
        bubbles: true,
        clientX,
        clientY,
        pointerId,
        pointerType,
        isPrimary: pointerId === 1,
      }),
    )
  }

  function tick(deltaMS = 16) {
    captureTick.mock.calls[0]?.[0]({ deltaMS } as Ticker)
  }

  return { camera, callbacks, handle, pointer, canvas, abort, motionPreference, tick }
}

describe('map routers', () => {
  it('omits repository lines that leave a region', async () => {
    const { camera } = await setup()
    const base = camera.getChildByLabel('Base connections') as Graphics
    const stroke = base.context.instructions.find(({ action }) => action === 'stroke')
    expect(stroke?.action === 'stroke' && stroke.data.path.instructions).toEqual([
      { action: 'moveTo', data: [200, 150] },
      { action: 'lineTo', data: [300, 150] },
    ])
  })

  const navigation: NonNullable<AtlasSceneData['navigation']> = {
    schemaVersion: 1,
    routers: [
      { id: 'web', label: 'Web', x: 266, y: 75, radius: 20 },
      { id: 'tools', label: 'Tools', x: 315, y: 75, radius: 14 },
    ],
    routes: [
      { from: { kind: 'router', id: 'web' }, to: { kind: 'region', id: 'b' } },
      { from: { kind: 'router', id: 'web' }, to: { kind: 'router', id: 'tools' } },
      { from: { kind: 'router', id: 'tools' }, to: { kind: 'region', id: 'b' } },
    ],
  }

  it.each(['mouse', 'touch'])(
    'focuses the router and activates only its direct paths by %s',
    async (type) => {
      const { camera, callbacks, pointer, canvas } = await setup(
        false,
        type === 'touch',
        navigation,
      )
      const controls = canvas.parentElement!.querySelectorAll<HTMLButtonElement>('[data-router-id]')
      expect(controls[0]?.getAttribute('aria-pressed')).toBe('false')
      const layer = camera.getChildByLabel('Map navigation')!
      const active = layer.getChildByLabel('Active map routes') as Graphics
      expect(active.context.instructions).toHaveLength(0)
      vi.mocked(camera.setZoom).mockClear()
      vi.mocked(camera.moveCenter).mockClear()

      pointer('pointerdown', 266, type, 1, 75)
      pointer('pointerup', 266, type, 1, 75)

      expect(controls[0]?.getAttribute('aria-pressed')).toBe('true')
      expect(active.context.instructions).toHaveLength(2)
      expect(callbacks.selectNode).not.toHaveBeenCalled()
      expect(callbacks.focusCategory).not.toHaveBeenCalled()
      expect(camera.setZoom).not.toHaveBeenCalled()
      expect(camera.moveCenter).not.toHaveBeenCalled()
      expect(camera.animate).toHaveBeenCalledExactlyOnceWith(
        expect.objectContaining({ position: { x: 266, y: 75 } }),
      )

      camera.emit('moved', { type: 'drag', viewport: camera })
      camera.emit('zoomed', { type: 'wheel', viewport: camera })
      expect(controls[0]?.getAttribute('aria-pressed')).toBe('true')

      pointer('pointerdown', 380, type)
      pointer('pointerup', 380, type)
      expect(callbacks.activateEmptySpace).toHaveBeenCalledOnce()
      expect(controls[0]?.getAttribute('aria-pressed')).toBe('false')
      expect(active.context.instructions).toHaveLength(0)

      pointer('pointerdown', 266, type, 1, 75)
      pointer('pointerup', 266, type, 1, 75)
      pointer('pointerdown', 126, type)
      pointer('pointerup', 126, type)
      expect(callbacks.focusCategory).toHaveBeenCalledWith('b')
      expect(controls[0]?.getAttribute('aria-pressed')).toBe('false')
      expect(active.context.instructions).toHaveLength(0)
    },
  )

  it.each(['pointer', 'keyboard'])(
    'replaces an in-flight camera focus when activated by %s',
    async (input) => {
      const { camera, canvas, handle, pointer } = await setup(false, false, navigation)
      const webButton =
        canvas.parentElement!.querySelector<HTMLButtonElement>('[data-router-id="web"]')!
      expect(handle.focusCategory('b')).toBe(true)
      expect(camera.animate).toHaveBeenCalledTimes(1)
      const center = { ...camera.center }
      const scale = camera.scale.x
      vi.mocked(camera.setZoom).mockClear()
      vi.mocked(camera.moveCenter).mockClear()

      if (input === 'keyboard') {
        webButton.focus()
        webButton.click()
      } else {
        pointer('pointerdown', 266, 'mouse', 1, 75)
        pointer('pointerup', 266, 'mouse', 1, 75)
      }

      expect(camera.plugins.remove).toHaveBeenCalledWith('animate')
      expect(camera.animate).toHaveBeenCalledTimes(2)
      expect(camera.animate).toHaveBeenLastCalledWith(
        expect.objectContaining({ position: { x: 266, y: 75 } }),
      )
      expect(camera.setZoom).not.toHaveBeenCalled()
      expect(camera.moveCenter).not.toHaveBeenCalled()
      expect(camera.center).toEqual(center)
      expect(camera.scale.x).toBe(scale)
      expect(webButton.getAttribute('aria-pressed')).toBe('true')
    },
  )

  it('responds while held and releases one pulse along each outgoing branch', async () => {
    const { camera, canvas, pointer, tick } = await setup(false, false, {
      ...navigation,
      routes: navigation.routes.filter(({ from }) => from.id === 'web'),
    })
    const button = canvas.parentElement!.querySelector('[data-router-id="web"]')
    const layer = camera.getChildByLabel('Map navigation')!
    const pulses = layer.getChildByLabel('Map route pulses') as Graphics
    const contacts = layer.getChildByLabel('Router route junctions') as Graphics

    pointer('pointerdown', 266, 'mouse', 1, 75)
    tick(50)
    expect(button?.getAttribute('aria-pressed')).toBe('false')
    expect(contacts.context.instructions).toHaveLength(4)
    pointer('pointermove', 296, 'mouse', 1, 75)
    for (let frame = 0; frame < 12; frame++) tick(50)
    expect(contacts.context.instructions).toHaveLength(0)
    pointer('pointerup', 296, 'mouse', 1, 75)
    expect(button?.getAttribute('aria-pressed')).toBe('false')

    pointer('pointerdown', 266, 'mouse', 1, 75)
    pointer('pointerup', 266, 'mouse', 1, 75)
    tick(50)
    expect(button?.getAttribute('aria-pressed')).toBe('true')
    expect(pulses.context.instructions).toHaveLength(2)
    for (let frame = 0; frame < 12; frame++) tick(50)
    expect(pulses.context.instructions).toHaveLength(0)

    pointer('pointerdown', 266, 'mouse', 1, 75)
    pointer('pointerup', 266, 'mouse', 1, 75)
    tick(50)
    expect(pulses.context.instructions).toHaveLength(2)
  })

  it('centers a selected router immediately with reduced motion', async () => {
    const { camera, canvas } = await setup(true, false, navigation)
    canvas.parentElement!.querySelector<HTMLButtonElement>('[data-router-id="web"]')!.click()
    expect(camera.moveCenter).toHaveBeenLastCalledWith({ x: 266, y: 75 })
    expect(camera.animate).not.toHaveBeenCalled()
  })

  it('provides positioned native controls and clears route selection on a repository click', async () => {
    const { canvas, handle, pointer, callbacks, abort } = await setup(true, false, navigation)
    const host = canvas.parentElement!
    const webButton = host.querySelector<HTMLButtonElement>('[data-router-id="web"]')!
    expect(webButton.textContent).toBe('Web')
    expect(webButton.style.left).toBe('266px')
    expect(webButton.style.top).toBe('75px')

    webButton.focus()
    webButton.click()
    expect(document.activeElement).toBe(webButton)
    expect(webButton.getAttribute('aria-pressed')).toBe('true')

    handle.clearRouterSelection?.()
    expect(webButton.getAttribute('aria-pressed')).toBe('false')
    webButton.click()
    pointer('pointerdown', 100)
    pointer('pointerup', 100)
    expect(callbacks.selectNode).toHaveBeenCalledWith(expect.objectContaining({ id: 'a' }))
    expect(webButton.getAttribute('aria-pressed')).toBe('false')

    abort.abort()
    expect(host.querySelector('[data-router-id]')).toBeNull()
  })
})

describe('repository map labels', () => {
  it('reveals nearby names after dwell and lets the exact preview replace the matching name', async () => {
    const now = vi.spyOn(performance, 'now').mockReturnValue(200)
    const { callbacks, pointer, tick } = await setup()
    pointer('pointermove', 163)
    tick()
    expect(callbacks.positionLabels).not.toHaveBeenCalled()

    now.mockReturnValue(281)
    tick()
    expect(callbacks.positionLabels).toHaveBeenLastCalledWith([
      expect.objectContaining({ id: 'b', name: 'b' }),
    ])

    callbacks.previewLabelId.mockReturnValue('b')
    tick()
    expect(callbacks.positionLabels).toHaveBeenLastCalledWith([])
    callbacks.previewLabelId.mockReturnValue(undefined)
    tick()
    expect(callbacks.positionLabels).toHaveBeenLastCalledWith([
      expect.objectContaining({ id: 'b' }),
    ])

    pointer('pointerleave', 163)
    tick()
    expect(callbacks.positionLabels).toHaveBeenLastCalledWith([])
  })

  it('reveals region members from category focus with coarse input', async () => {
    const { callbacks, camera, handle, pointer, tick } = await setup(true, true)
    pointer('pointermove', 163, 'touch')
    tick()
    expect(callbacks.positionLabels).not.toHaveBeenCalled()
    expect(handle.focusCategory('b')).toBe(true)
    Object.defineProperty(camera, 'center', { value: { x: 146, y: 150 } })
    tick()
    expect(callbacks.positionLabels).toHaveBeenLastCalledWith([
      expect.objectContaining({ id: 'a', active: false }),
    ])
  })
})

describe('category focus', () => {
  it('gives stars priority and only activates overview regions without a drag or pinch', async () => {
    const { camera, callbacks, pointer } = await setup()
    pointer('pointerdown', 200)
    pointer('pointerup', 200)
    expect(callbacks.selectNode).toHaveBeenCalledWith(expect.objectContaining({ id: 'b' }))
    expect(callbacks.focusCategory).not.toHaveBeenCalled()

    pointer('pointerdown', 146)
    pointer('pointermove', 174)
    pointer('pointerup', 146)
    pointer('pointerdown', 146, 'touch')
    pointer('pointerdown', 155, 'touch', 2)
    pointer('pointerup', 155, 'touch', 2)
    pointer('pointerup', 146, 'touch')
    expect(callbacks.focusCategory).not.toHaveBeenCalled()

    pointer('pointerdown', 146, 'touch')
    pointer('pointerup', 146, 'touch')
    expect(callbacks.focusCategory).toHaveBeenCalledExactlyOnceWith('b')
    expect(camera.animate).toHaveBeenLastCalledWith(
      expect.objectContaining({ position: { x: 146, y: 150 }, scale: expect.any(Number) }),
    )

    camera.scale.set(3)
    pointer('pointerdown', 146)
    pointer('pointerup', 146)
    expect(callbacks.focusCategory).toHaveBeenCalledOnce()
  })

  it('cannot release a category press on a repository with the same ID', async () => {
    const { callbacks, handle, pointer } = await setup()
    handle.setMatchingIds(new Set(['a']))
    pointer('pointerdown', 200)
    handle.setMatchingIds(new Set(['a', 'b']))
    pointer('pointerup', 200)
    expect(callbacks.focusCategory).not.toHaveBeenCalled()
    expect(callbacks.selectNode).not.toHaveBeenCalled()
  })

  it('shares move cancellation, filters, and live reduced motion with star focus', async () => {
    const { camera, callbacks, handle, motionPreference } = await setup()
    expect(handle.focusCategory('b')).toBe(true)
    camera.emit('drag-start', {
      event: new FederatedPointerEvent(new EventBoundary(camera)),
      viewport: camera,
      screen: new Point(),
      world: new Point(),
    })
    expect(camera.plugins.remove).toHaveBeenCalledExactlyOnceWith('animate')

    expect(handle.focusCategory('b')).toBe(true)
    handle.setMatchingIds(new Set(['b', 'c']))
    expect(camera.plugins.remove).toHaveBeenCalledTimes(2)
    expect(handle.focusCategory('b')).toBe(false)

    handle.setMatchingIds(new Set(['a', 'b', 'c']))
    expect(handle.focusCategory('b')).toBe(true)
    motionPreference.matches = true
    motionPreference.dispatchEvent(new Event('change'))
    expect(camera.plugins.remove).toHaveBeenCalledTimes(3)
    expect(camera.moveCenter).toHaveBeenLastCalledWith({ x: 146, y: 150 })
    expect(callbacks.focusCategory).toHaveBeenCalledTimes(3)
  })
})

describe('map input suspension', () => {
  it('cancels focus and drops an in-progress press until a fresh gesture starts', async () => {
    const { camera, callbacks, handle, pointer } = await setup()
    handle.focusNode('a')
    pointer('pointerdown', 100)

    handle.setInputEnabled(false)
    handle.setInputEnabled(false)
    expect(camera.pause).toBe(true)
    expect(camera.input.clear).toHaveBeenCalledOnce()
    expect(camera.plugins.remove).toHaveBeenCalledExactlyOnceWith('animate')

    handle.focusNode('b')
    expect(camera.animate).toHaveBeenCalledOnce()
    pointer('pointerdown', 200)
    pointer('pointerup', 200)
    expect(callbacks.selectNode).not.toHaveBeenCalled()

    handle.setInputEnabled(true)
    handle.setInputEnabled(true)
    expect(camera.pause).toBe(false)
    expect(camera.drag).toHaveBeenCalledTimes(2)
    expect(camera.pinch).toHaveBeenCalledTimes(2)
    expect(camera.wheel).toHaveBeenCalledTimes(2)
    pointer('pointerup', 100)
    expect(callbacks.selectNode).not.toHaveBeenCalled()

    pointer('pointerdown', 200)
    pointer('pointerup', 200)
    expect(callbacks.selectNode).toHaveBeenCalledExactlyOnceWith(
      expect.objectContaining({ id: 'b' }),
    )
    handle.focusNode('b')
    expect(camera.animate).toHaveBeenCalledTimes(2)
  })
})

describe('map discovery results', () => {
  it('dims excluded graphics, including incident edges, without changing the camera', async () => {
    const { camera, handle } = await setup()
    const excludedEdges = camera.getChildByLabel('Base connections') as Graphics
    const matchedEdges = camera.getChildByLabel('Matching connections') as Graphics
    const sprites = camera.children.filter((child) => child instanceof Sprite)
    const excludedLine = vi.spyOn(excludedEdges!, 'moveTo')
    const matchedLine = vi.spyOn(matchedEdges!, 'moveTo')
    vi.mocked(camera.moveCenter).mockClear()
    vi.mocked(camera.setZoom).mockClear()

    handle.setMatchingIds(new Set(['a', 'c']))

    expect(sprites.map((sprite) => sprite.alpha)).toEqual([1, 0.18, 1])
    expect(excludedEdges?.alpha).toBe(0.18)
    expect(matchedEdges?.alpha).toBe(1)
    expect(excludedLine).toHaveBeenCalledExactlyOnceWith(200, 150)
    expect(matchedLine).not.toHaveBeenCalled()

    handle.setMatchingIds(new Set(['c', 'a']))
    expect(excludedLine).toHaveBeenCalledTimes(1)
    expect(matchedLine).not.toHaveBeenCalled()

    handle.setMatchingIds(new Set(['b', 'c']))
    expect(matchedLine).toHaveBeenCalledExactlyOnceWith(200, 150)

    handle.setMatchingIds(new Set(['a', 'b', 'c']))
    expect(matchedEdges?.visible).toBe(false)
    expect(excludedEdges?.alpha).toBe(1)
    expect(sprites.map((sprite) => sprite.alpha)).toEqual([1, 1, 1])
    expect(camera.moveCenter).not.toHaveBeenCalled()
    expect(camera.setZoom).not.toHaveBeenCalled()
  })

  it('drops filtered hits and hides or restores the current label using the same results', async () => {
    const { callbacks, handle, pointer, tick } = await setup()
    handle.setSelection('b')
    tick()
    expect(callbacks.positionLabels).toHaveBeenLastCalledWith([
      expect.objectContaining({ id: 'b', x: 194, y: 116 }),
    ])
    pointer('pointerdown', 200)
    handle.setMatchingIds(new Set(['a', 'c']))
    tick()
    expect(callbacks.positionLabels).toHaveBeenLastCalledWith([])
    pointer('pointerup', 200)
    pointer('pointerdown', 200)
    pointer('pointerup', 200)
    expect(callbacks.selectNode).not.toHaveBeenCalled()

    handle.setMatchingIds(new Set(['a', 'b', 'c']))
    tick()
    expect(callbacks.positionLabels).toHaveBeenLastCalledWith([
      expect.objectContaining({ id: 'b', x: 194, y: 116 }),
    ])
    pointer('pointerdown', 200)
    pointer('pointerup', 200)
    expect(callbacks.selectNode).toHaveBeenCalledExactlyOnceWith(
      expect.objectContaining({ id: 'b' }),
    )
  })
})

describe('cosmic star presentation', () => {
  it('uses distinct tints inside a shared regional hue', async () => {
    const { camera } = await setup()
    const cores = camera.children.filter((child) => child instanceof Sprite)
    const tints = cores.map((core) => core.tint as number)
    expect(tints).toHaveLength(3)
    expect(new Set(tints).size).toBe(tints.length)
    for (const tint of tints) {
      const red = (tint >> 16) & 255
      const green = (tint >> 8) & 255
      const blue = tint & 255
      expect(green).toBeGreaterThan(Math.max(red, blue))
    }
  })

  it('reports the canonical hovered center and clears it on leave, filter change, and input lock', async () => {
    const { handle, callbacks, pointer, tick } = await setup()
    pointer('pointermove', 100)
    tick()
    expect(callbacks.hoverNode).toHaveBeenLastCalledWith({
      id: 'a',
      anchor: { x: 100, y: 150, width: 400, height: 300 },
    })

    pointer('pointerleave', 100)
    expect(callbacks.hoverNode).toHaveBeenLastCalledWith(null, false)
    pointer('pointermove', 200)
    tick()
    expect(callbacks.hoverNode).toHaveBeenLastCalledWith({
      id: 'b',
      anchor: { x: 200, y: 150, width: 400, height: 300 },
    })
    handle.setMatchingIds(new Set(['a', 'c']))
    expect(callbacks.hoverNode).toHaveBeenLastCalledWith(null, true)
    pointer('pointermove', 100)
    tick()
    expect(callbacks.hoverNode).toHaveBeenLastCalledWith(expect.objectContaining({ id: 'a' }))
    handle.setInputEnabled(false)
    expect(callbacks.hoverNode).toHaveBeenLastCalledWith(null, true)
  })

  it('distinguishes pointer proximity from hover and stops decorating in reduced motion', async () => {
    const { callbacks, camera, pointer, tick, motionPreference } = await setup()
    const haloLayer = camera.getChildByLabel('Star halos')!
    const firstHalo = haloLayer.children[0] as Sprite
    const baseWidth = firstHalo.width
    pointer('pointermove', 138)
    tick(50)
    expect(firstHalo.width).toBeGreaterThan(baseWidth)
    expect(callbacks.hoverNode).not.toHaveBeenCalled()

    motionPreference.matches = true
    motionPreference.dispatchEvent(new Event('change'))
    tick(50)
    expect(firstHalo.width).toBeCloseTo(baseWidth)
    const settledAlpha = firstHalo.alpha
    tick(50)
    expect(firstHalo.alpha).toBe(settledAlpha)
  })

  it('suppresses hover for search, gestures, and touch while retaining ordinary tap selection', async () => {
    const { callbacks, camera, pointer, handle, tick } = await setup(false, true)
    pointer('pointermove', 100, 'touch')
    tick()
    expect(callbacks.hoverNode).not.toHaveBeenCalled()
    pointer('pointermove', 100)
    tick()
    expect(callbacks.hoverNode).toHaveBeenLastCalledWith(expect.objectContaining({ id: 'a' }))

    camera.emit('pinch-start', camera)
    expect(callbacks.hoverNode).toHaveBeenLastCalledWith(null, true)
    handle.setHoverEnabled(false)
    pointer('pointermove', 200)
    tick()
    expect(callbacks.hoverNode).toHaveBeenLastCalledWith(null, true)
    pointer('pointerdown', 200, 'touch')
    pointer('pointerup', 200, 'touch')
    expect(callbacks.selectNode).toHaveBeenLastCalledWith(expect.objectContaining({ id: 'b' }))
  })

  it('distinguishes search and selection rings and projects a cue for an offscreen candidate', async () => {
    const { camera, handle } = await setup()
    const emphasis = camera.getChildByLabel('Star emphasis')!
    const [, search, selection] = emphasis.children
    const cue = camera.parent!.children[1]!
    handle.setSearchCandidate('a')
    expect(search?.visible).toBe(true)
    expect(selection?.visible).toBe(false)
    expect(cue.visible).toBe(false)

    const project = vi.spyOn(camera, 'toScreen').mockReturnValue(new Point(530, 150))
    camera.emit('moved', { type: 'drag', viewport: camera })
    expect(cue.visible).toBe(true)
    expect(cue.x).toBeLessThan(400)
    expect(cue.rotation).toBe(0)
    project.mockRestore()

    handle.setSelection('a')
    expect(search?.visible).toBe(false)
    expect(selection?.visible).toBe(true)
    handle.setMatchingIds(new Set(['b', 'c']))
    expect(search?.visible).toBe(false)
    expect(selection?.visible).toBe(false)
    expect(cue.visible).toBe(false)
  })
})

describe('pinned repository interaction', () => {
  it('follows camera changes and waits for the star to clear the viewport edge before reattaching', async () => {
    const { camera, callbacks, handle, tick } = await setup()
    handle.setPinnedRepository('a')
    expect(callbacks.positionPinnedRepository).toHaveBeenLastCalledWith({
      id: 'a',
      anchor: { x: 100, y: 150, width: 400, height: 300 },
    })
    const toScreen = vi.spyOn(camera, 'toScreen').mockReturnValue(new Point(-2, 150))
    tick()
    expect(callbacks.positionPinnedRepository).toHaveBeenLastCalledWith(null)
    toScreen.mockReturnValue(new Point(5, 150))
    tick()
    expect(callbacks.positionPinnedRepository).toHaveBeenCalledTimes(2)
    toScreen.mockReturnValue(new Point(25, 150))
    tick()
    tick()
    expect(callbacks.positionPinnedRepository).toHaveBeenCalledTimes(3)
    expect(callbacks.positionPinnedRepository).toHaveBeenLastCalledWith({
      id: 'a',
      anchor: { x: 25, y: 150, width: 400, height: 300 },
    })
  })

  it('keeps category and star clicks separate from empty map clicks', async () => {
    const { callbacks, pointer } = await setup()
    pointer('pointerdown', 380, 'touch')
    pointer('pointerup', 380, 'touch')
    expect(callbacks.activateEmptySpace).toHaveBeenCalledOnce()
    pointer('pointerdown', 155)
    pointer('pointerup', 155)
    expect(callbacks.focusCategory).toHaveBeenCalledWith('b')
    pointer('pointerdown', 100)
    pointer('pointerup', 100)
    expect(callbacks.selectNode).toHaveBeenCalledOnce()
    expect(callbacks.activateEmptySpace).toHaveBeenCalledOnce()
  })
})

describe('map focus', () => {
  it('replaces its only animation and cancels when filters exclude the active target', async () => {
    const { camera, handle } = await setup()
    handle.focusNode('a')
    expect(camera.animate).toHaveBeenLastCalledWith(
      expect.objectContaining({ position: { x: 100, y: 150 } }),
    )
    expect(camera.plugins.remove).not.toHaveBeenCalled()

    handle.focusNode('b')
    expect(camera.plugins.remove).toHaveBeenCalledExactlyOnceWith('animate')
    expect(camera.animate).toHaveBeenLastCalledWith(
      expect.objectContaining({ position: { x: 200, y: 150 } }),
    )
    handle.setMatchingIds(new Set(['b', 'c']))
    expect(camera.plugins.remove).toHaveBeenCalledTimes(1)
    handle.setMatchingIds(new Set(['c']))
    expect(camera.plugins.remove).toHaveBeenCalledTimes(2)
    handle.focusNode('b')
    expect(camera.animate).toHaveBeenCalledTimes(2)
  })

  it.each(['drag-start', 'pinch-start', 'wheel-start'])(
    'cancels focus at %s without changing selection',
    async (eventName) => {
      const { camera, callbacks, handle } = await setup()
      handle.setSelection('a')
      handle.focusNode('a')
      callbacks.positionLabels.mockClear()

      camera.emit(eventName)

      expect(camera.plugins.remove).toHaveBeenCalledExactlyOnceWith('animate')
      expect(callbacks.positionLabels).not.toHaveBeenCalled()
      expect(callbacks.selectNode).not.toHaveBeenCalled()
    },
  )

  it('cancels on selection, reset, and teardown, and resets to canonical bounds', async () => {
    const { camera, callbacks, handle, abort, tick } = await setup()
    handle.setSelection('a')
    handle.focusNode('a')
    handle.setSelection('b')
    expect(camera.plugins.remove).toHaveBeenCalledTimes(1)

    handle.focusNode('b')
    handle.setMatchingIds(new Set(['b']))
    const initialZoom = vi.mocked(camera.setZoom).mock.calls[0]![0]
    handle.resetView()
    expect(camera.plugins.remove).toHaveBeenCalledTimes(2)
    expect(camera.moveCenter).toHaveBeenLastCalledWith({ x: 200, y: 150 })
    expect(camera.setZoom).toHaveBeenLastCalledWith(initialZoom)
    tick()
    expect(callbacks.positionLabels).toHaveBeenLastCalledWith([
      expect.objectContaining({ id: 'b', x: 194, y: 116 }),
    ])

    handle.focusNode('b')
    abort.abort()
    expect(camera.plugins.remove).toHaveBeenCalledTimes(3)
    handle.focusNode('b')
    expect(camera.animate).toHaveBeenCalledTimes(3)
  })

  it('finishes in-flight focus immediately when reduced motion is enabled', async () => {
    const { camera, handle, motionPreference, abort } = await setup()
    const removeListener = vi.spyOn(motionPreference, 'removeEventListener')
    handle.focusNode('a')
    expect(camera.animate).toHaveBeenCalledOnce()

    motionPreference.matches = true
    motionPreference.dispatchEvent(new Event('change'))
    expect(camera.plugins.remove).toHaveBeenCalledExactlyOnceWith('animate')
    expect(camera.animate).toHaveBeenCalledOnce()
    expect(camera.moveCenter).toHaveBeenLastCalledWith({ x: 100, y: 150 })

    abort.abort()
    expect(removeListener).toHaveBeenCalledExactlyOnceWith('change', expect.any(Function))
  })

  it('uses the same viewport for immediate reduced-motion focus', async () => {
    const { camera, handle } = await setup(true)
    handle.focusNode('a')
    expect(camera.animate).not.toHaveBeenCalled()
    expect(camera.moveCenter).toHaveBeenLastCalledWith({ x: 100, y: 150 })
    expect(camera.setZoom).toHaveBeenLastCalledWith(expect.any(Number))
  })
})
