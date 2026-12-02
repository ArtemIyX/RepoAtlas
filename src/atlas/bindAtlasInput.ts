export const dragThreshold = 5

interface AtlasInputOptions<Node> {
  hitNode: (clientX: number, clientY: number) => Node | undefined
  selectNode: (node: Node) => void
  activateEmptySpace?: () => void
  contextAction?: (node: Node) => void
}

interface Candidate<Node> {
  pointerId: number
  x: number
  y: number
  node?: Node
}

export function bindAtlasInput<Node extends { id: string }>(
  canvas: HTMLCanvasElement,
  options: AtlasInputOptions<Node>,
): () => void {
  const activePointers = new Set<number>()
  let candidate: Candidate<Node> | undefined

  function pointerDown(event: PointerEvent) {
    if (event.button !== 0) return
    const startsOnCanvas = event.composedPath().includes(canvas)
    if (!startsOnCanvas && (event.pointerType !== 'touch' || activePointers.size === 0)) return

    activePointers.add(event.pointerId)
    candidate = undefined
    if (
      !startsOnCanvas ||
      activePointers.size !== 1 ||
      (event.pointerType === 'touch' && !event.isPrimary)
    ) {
      return
    }

    const node = options.hitNode(event.clientX, event.clientY)
    if (node || options.activateEmptySpace) {
      candidate = { pointerId: event.pointerId, x: event.clientX, y: event.clientY, node }
    }
  }

  function pointerMove(event: PointerEvent) {
    if (candidate?.pointerId === event.pointerId && hasMoved(event, candidate)) {
      candidate = undefined
    }
  }

  function pointerUp(event: PointerEvent) {
    if (!activePointers.delete(event.pointerId)) return
    const pending = candidate
    candidate = undefined
    if (pending?.pointerId !== event.pointerId || event.button !== 0 || hasMoved(event, pending)) {
      return
    }

    const node = options.hitNode(event.clientX, event.clientY)
    if (pending.node) {
      if (node?.id === pending.node.id) options.selectNode(pending.node)
    } else if (!node && event.composedPath().includes(canvas)) {
      const hit = canvas.ownerDocument.elementFromPoint?.(event.clientX, event.clientY)
      if (!hit || hit === canvas) options.activateEmptySpace?.()
    }
  }

  function cancelPointer(event: PointerEvent) {
    if (activePointers.delete(event.pointerId)) candidate = undefined
  }

  function losePointerCapture(event: PointerEvent) {
    if (activePointers.has(event.pointerId)) candidate = undefined
  }

  function resetPointers() {
    activePointers.clear()
    candidate = undefined
  }

  function contextMenu(event: MouseEvent) {
    if (event.button !== 2 || ('pointerType' in event && event.pointerType === 'touch')) return
    const node = options.hitNode(event.clientX, event.clientY)
    if (node && options.contextAction) {
      event.preventDefault()
      options.contextAction(node)
    }
  }

  const listeners = new AbortController()
  const { signal } = listeners
  const capture = { signal, capture: true }
  // Surrounding UI can receive and stop events from a gesture that began on the map.
  window.addEventListener('pointerdown', pointerDown, capture)
  window.addEventListener('pointermove', pointerMove, capture)
  window.addEventListener('pointerup', pointerUp, capture)
  window.addEventListener('pointercancel', cancelPointer, capture)
  if (options.contextAction) canvas.addEventListener('contextmenu', contextMenu, { signal })
  canvas.addEventListener('lostpointercapture', losePointerCapture, { signal })
  window.addEventListener('blur', resetPointers, { signal })

  return () => {
    listeners.abort()
    resetPointers()
  }
}

function hasMoved(event: PointerEvent, candidate: { x: number; y: number }): boolean {
  return Math.hypot(event.clientX - candidate.x, event.clientY - candidate.y) >= dragThreshold
}
