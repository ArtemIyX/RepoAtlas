import { afterEach, describe, expect, it, vi } from 'vitest'
import { createRepositoryDialogMotion } from '../components/repositoryDialogMotion'

afterEach(() => vi.unstubAllGlobals())

function animatedElement() {
  const element = document.createElement('span')
  const cancel = vi.fn<() => void>()
  const animate = vi.fn((_frames: Keyframe[], _options: KeyframeAnimationOptions) => ({
    cancel,
    finished: new Promise(() => {}),
  }))
  Object.defineProperty(element, 'animate', { value: animate })
  return { element, animate, cancel }
}

function setup(drawer = false) {
  const reduced = Object.assign(new EventTarget(), { matches: false })
  vi.stubGlobal('matchMedia', (query: string) =>
    query.includes('reduced-motion') ? reduced : { matches: drawer },
  )
  const panel = animatedElement()
  const halo = animatedElement()
  const glyph = document.createElement('span')
  glyph.getBoundingClientRect = () => new DOMRect(302, 196, 56, 56)
  return { reduced, panel, halo, glyph, motion: createRepositoryDialogMotion(window) }
}

describe('repository dialog motion', () => {
  it('moves a single halo from the activated star to the header and cancels it on navigation', () => {
    const { panel, halo, glyph, motion } = setup()
    motion.open(panel.element, glyph, halo.element, { x: 80, y: 120, radius: 9 })
    const frames = halo.animate.mock.calls[0]?.[0]
    expect(frames?.[0]?.transform).toContain('translate(80px, 120px)')
    expect(frames?.[1]?.transform).toContain('translate(330px, 224px)')
    expect(panel.animate).toHaveBeenCalledOnce()

    motion.update(panel.element)
    expect(halo.cancel).toHaveBeenCalledOnce()
    expect(panel.animate).toHaveBeenCalledTimes(2)
    motion.dispose()
  })

  it('uses the panel reveal alone for direct routes, off-screen targets, and touch drawer layout', () => {
    const desktop = setup()
    desktop.motion.open(desktop.panel.element, desktop.glyph, desktop.halo.element, undefined)
    desktop.motion.open(desktop.panel.element, desktop.glyph, desktop.halo.element, {
      x: -1,
      y: 25,
    })
    expect(desktop.panel.animate).toHaveBeenCalledTimes(2)
    expect(desktop.halo.animate).not.toHaveBeenCalled()
    desktop.motion.dispose()

    const mobile = setup(true)
    mobile.motion.open(mobile.panel.element, mobile.glyph, mobile.halo.element, { x: 80, y: 120 })
    expect(mobile.panel.animate.mock.calls[0]?.[1].duration).toBe(150)
    expect(mobile.halo.animate).not.toHaveBeenCalled()
    mobile.motion.dispose()
  })

  it('cancels the live entrance on a reduced-motion change and skips later animation', () => {
    const { reduced, panel, halo, glyph, motion } = setup()
    motion.open(panel.element, glyph, halo.element, { x: 80, y: 120 })
    reduced.matches = true
    reduced.dispatchEvent(new Event('change'))
    expect(panel.cancel).toHaveBeenCalledOnce()
    expect(halo.cancel).toHaveBeenCalledOnce()
    motion.open(panel.element, glyph, halo.element, { x: 90, y: 130 })
    expect(panel.animate).toHaveBeenCalledOnce()
    expect(halo.animate).toHaveBeenCalledOnce()
    motion.dispose()
  })
})
