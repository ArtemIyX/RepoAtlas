import { flushPromises, mount } from '@vue/test-utils'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import NebulaSky from '../components/NebulaSky.vue'
import { createNebulaRenderer, getNebulaResolution } from '../atlas/nebulaSky'

vi.mock('../atlas/nebulaSky', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../atlas/nebulaSky')>()
  return { ...actual, createNebulaRenderer: vi.fn<typeof actual.createNebulaRenderer>() }
})

const create = vi.mocked(createNebulaRenderer)
const windows = () => ({
  mouse: Object.assign(new EventTarget(), { matches: true }),
  motion: Object.assign(new EventTarget(), { matches: false }),
})

describe('nebula sky', () => {
  let media: ReturnType<typeof windows>
  let frames: Map<number, FrameRequestCallback>
  let nextFrame: number
  let renderer: { resize: () => void; draw: () => boolean; dispose: () => void }

  function paint() {
    const next = frames.entries().next().value
    if (!next) throw new Error('No sky frame is pending')
    frames.delete(next[0])
    next[1](32)
  }

  beforeEach(() => {
    media = windows()
    frames = new Map()
    nextFrame = 0
    renderer = { resize: vi.fn(), draw: vi.fn(() => true), dispose: vi.fn() }
    create.mockReset()
    create.mockReturnValue(renderer)
    vi.stubGlobal('matchMedia', (query: string) =>
      query.includes('reduced-motion') ? media.motion : media.mouse,
    )
    vi.stubGlobal('requestAnimationFrame', (callback: FrameRequestCallback) => {
      frames.set(++nextFrame, callback)
      return nextFrame
    })
    vi.stubGlobal('cancelAnimationFrame', (id: number) => frames.delete(id))
  })

  afterEach(() => vi.unstubAllGlobals())

  it('limits backing buffer area while retaining the viewport aspect ratio', () => {
    expect(getNebulaResolution(1440, 900)).toEqual({ width: 792, height: 495 })
    const large = getNebulaResolution(7680, 4320)
    expect(large.width * large.height).toBeLessThanOrEqual(1280 * 720)
    expect(large.width / large.height).toBeCloseTo(7680 / 4320, 2)
  })

  it('uses the static sky with a coarse pointer, reduced motion, or the low-quality setting', async () => {
    media.mouse.matches = false
    const wrapper = mount(NebulaSky, { props: { enabled: true } })
    expect(create).not.toHaveBeenCalled()

    media.motion.matches = true
    media.mouse.matches = true
    media.mouse.dispatchEvent(new Event('change'))
    expect(create).not.toHaveBeenCalled()
    expect(wrapper.attributes('data-sky')).toBe('static')

    media.motion.matches = false
    media.motion.dispatchEvent(new Event('change'))
    paint()
    await flushPromises()
    expect(wrapper.attributes('data-sky')).toBe('animated')

    await wrapper.setProps({ enabled: false })
    expect(renderer.dispose).toHaveBeenCalledOnce()
    expect(frames.size).toBe(0)
    expect(wrapper.attributes('data-sky')).toBe('static')
    wrapper.unmount()
  })

  it('falls back after an initialization failure without scheduling draw frames', () => {
    create.mockReturnValueOnce(undefined)
    const wrapper = mount(NebulaSky, { props: { enabled: true } })
    expect(create).toHaveBeenCalledOnce()
    expect(wrapper.attributes('data-sky')).toBe('static')
    expect(frames.size).toBe(0)
    wrapper.unmount()
  })

  it('stops animating on context loss and recreates the shader when restored', async () => {
    const wrapper = mount(NebulaSky, { props: { enabled: true } })
    const lost = new Event('webglcontextlost', { cancelable: true })
    expect(wrapper.element.dispatchEvent(lost)).toBe(false)
    expect(frames.size).toBe(0)
    expect(renderer.dispose).toHaveBeenCalledOnce()

    wrapper.element.dispatchEvent(new Event('webglcontextrestored'))
    paint()
    await flushPromises()
    expect(create).toHaveBeenCalledTimes(2)
    expect(wrapper.attributes('data-sky')).toBe('animated')
    wrapper.unmount()
    expect(frames.size).toBe(0)
  })
})
