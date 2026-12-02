import { afterEach, describe, expect, it, vi } from 'vitest'
import { bindAtlasInput, dragThreshold } from '../atlas/bindAtlasInput'
const node = { id: 'target' }
const otherNode = { id: 'other' }
type Node = typeof node

function setup() {
  const canvas = document.createElement('canvas')
  document.body.append(canvas)
  const hitNode = vi.fn<(x: number, y: number) => Node | undefined>((x) => {
    if (x === 50) return node
    if (x === 51) return otherNode
  })
  const selectNode = vi.fn<(node: Node) => void>()
  const contextAction = vi.fn<(node: Node) => void>()
  const activateEmptySpace = vi.fn<() => void>()
  const dispose = bindAtlasInput(canvas, { hitNode, selectNode, activateEmptySpace, contextAction })
  cleanup.push(() => {
    dispose()
    canvas.remove()
  })

  function pointer(type: string, options: PointerEventInit = {}, target: EventTarget = canvas) {
    target.dispatchEvent(
      new PointerEvent(type, {
        bubbles: true,
        pointerId: 1,
        pointerType: 'mouse',
        isPrimary: true,
        button: 0,
        clientX: 50,
        clientY: 60,
        ...options,
      }),
    )
  }

  return { canvas, selectNode, activateEmptySpace, contextAction, dispose, pointer }
}

const cleanup: Array<() => void> = []
afterEach(() => {
  for (const dispose of cleanup.splice(0)) dispose()
})

describe('atlas map gestures', () => {
  it.each(['mouse', 'touch'])('activates a %s press exactly once', (pointerType) => {
    const { pointer, selectNode } = setup()
    pointer('pointerdown', { pointerType })
    pointer('pointerup', { pointerType })
    pointer('pointerup', { pointerType })
    expect(selectNode).toHaveBeenCalledExactlyOnceWith(node)
  })

  it.each([50, 70])(
    'blocks the click retargeted after a qualifying touch at x=%s only',
    (clientX) => {
      const { pointer } = setup()
      const control = document.createElement('button')
      const onClick = vi.fn<() => void>()
      control.addEventListener('click', onClick)
      document.body.append(control)
      cleanup.push(() => control.remove())
      const tap = { clientX, pointerType: 'touch' }
      const click = (detail = 1) =>
        control.dispatchEvent(
          new MouseEvent('click', {
            detail,
            clientX,
            clientY: 60,
            bubbles: true,
            cancelable: true,
          }),
        )

      pointer('pointerdown', tap)
      pointer('pointerup', tap)
      expect(click(0)).toBe(true)
      expect(click()).toBe(false)
      expect(onClick).toHaveBeenCalledOnce()
      expect(click()).toBe(true)

      pointer('pointerdown', tap)
      pointer('pointerup', tap)
      pointer('pointerdown', tap, control)
      pointer('pointerup', tap, control)
      expect(click()).toBe(true)
      expect(onClick).toHaveBeenCalledTimes(3)
    },
  )

  it.each(['mouse', 'touch'])('activates only a true empty %s click', (pointerType) => {
    const { pointer, activateEmptySpace, selectNode } = setup()
    const empty = { clientX: 70, pointerType }
    pointer('pointerdown', empty)
    pointer('pointermove', { ...empty, clientX: 70 + dragThreshold })
    pointer('pointerup', empty)
    pointer('pointerdown', empty)
    pointer('pointerup', empty, document.body)
    pointer('pointerdown', empty, document.body)
    pointer('pointerup', empty)
    pointer('pointerdown', empty)
    pointer('pointerdown', { ...empty, pointerId: 2, isPrimary: false })
    pointer('pointerup', { ...empty, pointerId: 2, isPrimary: false })
    pointer('pointerup', empty)
    expect(activateEmptySpace).not.toHaveBeenCalled()
    pointer('pointerdown', empty)
    pointer('pointerup', empty)
    expect(activateEmptySpace).toHaveBeenCalledOnce()
    expect(selectNode).not.toHaveBeenCalled()
  })

  it('cancels a drag even if it returns to the starting point', () => {
    const { pointer, selectNode } = setup()
    pointer('pointerdown')
    pointer('pointermove', { clientX: 50 + dragThreshold })
    pointer('pointermove')
    pointer('pointerup')
    expect(selectNode).not.toHaveBeenCalled()
  })

  it('cancels a drag even if outside UI stops the move event', () => {
    const { pointer, selectNode } = setup()
    pointer('pointerdown')
    document.body.addEventListener('pointermove', (event) => event.stopPropagation(), {
      once: true,
    })
    pointer('pointermove', { clientX: 50 + dragThreshold }, document.body)
    pointer('pointermove')
    pointer('pointerup')
    expect(selectNode).not.toHaveBeenCalled()
  })

  it('checks the release distance even without an intermediate move event', () => {
    const { pointer, selectNode } = setup()
    pointer('pointerdown')
    pointer('pointerup', { clientY: 60 + dragThreshold })
    expect(selectNode).not.toHaveBeenCalled()
  })

  it('requires press and release on the same node', () => {
    const { pointer, selectNode } = setup()
    pointer('pointerdown', { clientX: 49 })
    pointer('pointerup')
    pointer('pointerdown')
    pointer('pointerup', { clientX: 51 })
    pointer('pointerdown')
    pointer('pointerup', { clientX: 49 })
    expect(selectNode).not.toHaveBeenCalled()
  })

  it('suppresses taps during a pinch until all participating pointers release', () => {
    const { pointer, selectNode } = setup()
    const touch = (pointerId: number) => ({
      pointerType: 'touch',
      pointerId,
      isPrimary: pointerId === 1 || pointerId === 4,
    })
    pointer('pointerdown', touch(1))
    pointer('pointerdown', touch(2))
    pointer('pointerup', touch(1))
    pointer('pointerdown', touch(3))
    pointer('pointerup', touch(3))
    pointer('pointerup', touch(2))
    expect(selectNode).not.toHaveBeenCalled()

    pointer('pointerdown', touch(4))
    pointer('pointerup', touch(4))
    expect(selectNode).toHaveBeenCalledExactlyOnceWith(node)
  })

  it.each(['first', 'second'])(
    'cancels a node tap when a second touch starts outside and releases %s',
    (releaseOutside) => {
      const { pointer, selectNode } = setup()
      const inside = { pointerType: 'touch' }
      const outside = { pointerType: 'touch', pointerId: 2, isPrimary: false }
      pointer('pointerdown', inside)
      document.body.addEventListener('pointerdown', (event) => event.stopPropagation(), {
        once: true,
      })
      pointer('pointerdown', outside, document.body)
      if (releaseOutside === 'first') pointer('pointerup', outside, document.body)
      pointer('pointerup', inside)
      if (releaseOutside === 'second') pointer('pointerup', outside, document.body)
      expect(selectNode).not.toHaveBeenCalled()

      pointer('pointerdown', inside)
      pointer('pointerup', inside)
      expect(selectNode).toHaveBeenCalledExactlyOnceWith(node)
    },
  )

  it.each(['pointerup', 'pointercancel'])(
    'recovers from a two-contact gesture when outside UI stops %s',
    (endType) => {
      const { pointer, selectNode } = setup()
      const inside = { pointerType: 'touch' }
      const outside = { pointerType: 'touch', pointerId: 2, isPrimary: false }
      pointer('pointerdown', inside)
      pointer('pointerdown', outside, document.body)
      pointer('pointerup', inside)
      document.body.addEventListener(endType, (event) => event.stopPropagation(), { once: true })
      pointer(endType, outside, document.body)
      expect(selectNode).not.toHaveBeenCalled()

      pointer('pointerdown', inside)
      pointer('pointerup', inside)
      expect(selectNode).toHaveBeenCalledExactlyOnceWith(node)
    },
  )

  it('ignores a nonprimary touch when the primary touch began outside the map', () => {
    const { pointer, selectNode } = setup()
    const touch = { pointerType: 'touch', isPrimary: false }
    pointer('pointerdown', touch)
    pointer('pointerup', touch)
    expect(selectNode).not.toHaveBeenCalled()
  })

  it('does not rearm a pinch while a pointer that lost capture is still down', () => {
    const { pointer, selectNode } = setup()
    const touch = (pointerId: number) => ({ pointerType: 'touch', pointerId })
    pointer('pointerdown', touch(1))
    pointer('pointerdown', touch(2))
    pointer('pointerup', touch(1))
    pointer('lostpointercapture', touch(2))
    pointer('pointerdown', touch(3))
    pointer('pointerup', touch(3))
    pointer('pointerup', touch(2))
    expect(selectNode).not.toHaveBeenCalled()
  })

  it.each(['pointercancel', 'lostpointercapture', 'blur'])(
    'clears pending activation on %s and accepts the next press',
    (reason) => {
      const { pointer, selectNode } = setup()
      pointer('pointerdown')
      if (reason === 'blur') window.dispatchEvent(new Event('blur'))
      else pointer(reason)
      pointer('pointerup')
      expect(selectNode).not.toHaveBeenCalled()

      pointer('pointerdown')
      pointer('pointerup')
      expect(selectNode).toHaveBeenCalledExactlyOnceWith(node)
    },
  )

  it('calls an explicit context action synchronously for a right-click hit only', () => {
    const { canvas, contextAction, selectNode } = setup()
    function menu(button: number, clientX: number, pointerType = 'mouse') {
      const event = new PointerEvent('contextmenu', {
        cancelable: true,
        button,
        clientX,
        clientY: 60,
        pointerType,
      })
      canvas.dispatchEvent(event)
      return event.defaultPrevented
    }

    expect(menu(2, 49)).toBe(false)
    expect(menu(0, 50)).toBe(false)
    expect(menu(2, 50, 'touch')).toBe(false)
    expect(contextAction).not.toHaveBeenCalled()
    expect(menu(2, 50)).toBe(true)
    expect(contextAction).toHaveBeenCalledExactlyOnceWith(node)
    expect(selectNode).not.toHaveBeenCalled()
  })

  it('preserves the native menu when there is no context action', () => {
    const canvas = document.createElement('canvas')
    document.body.append(canvas)
    const selectNode = vi.fn()
    const dispose = bindAtlasInput(canvas, { hitNode: () => node, selectNode })
    cleanup.push(() => {
      dispose()
      canvas.remove()
    })
    const event = new MouseEvent('contextmenu', { cancelable: true, button: 2 })
    canvas.dispatchEvent(event)
    expect(event.defaultPrevented).toBe(false)
    expect(selectNode).not.toHaveBeenCalled()
  })

  it('removes gesture and context listeners when disposed', () => {
    const { canvas, pointer, selectNode, contextAction, dispose } = setup()
    pointer('pointerdown')
    dispose()
    pointer('pointerup')
    pointer('pointerdown')
    pointer('pointerup')
    const event = new MouseEvent('contextmenu', { cancelable: true, button: 2, clientX: 50 })
    canvas.dispatchEvent(event)
    expect(event.defaultPrevented).toBe(false)
    expect(selectNode).not.toHaveBeenCalled()
    expect(contextAction).not.toHaveBeenCalled()
  })
})
