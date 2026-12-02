export const dragThreshold = 5

interface AtlasInputOptions<Node> {
  hitNode: (clientX: number, clientY: number, pointerType?: string) => Node | undefined
  selectNode: (node: Node) => void
  setPressedNode?: (node: Node | undefined) => void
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
  let releasedTap: { x: number; y: number; timeStamp: number } | undefined

  function clearCandidate() {
    if (candidate?.node) options.setPressedNode?.(undefined)
    candidate = undefined
  }

  function pointerDown(event: PointerEvent) {
    // A fresh press always owns its eventual click, including a press in the popup.
    releasedTap = undefined
    if (event.button !== 0) return
    const startsOnCanvas = event.composedPath().includes(canvas)
    if (!startsOnCanvas && (event.pointerType !== 'touch' || activePointers.size === 0)) return

    activePointers.add(event.pointerId)
    clearCandidate()
    if (
      !startsOnCanvas ||
      activePointers.size !== 1 ||
      (event.pointerType === 'touch' && !event.isPrimary)
    ) {
      return
    }

    const node = options.hitNode(event.clientX, event.clientY, event.pointerType)
    if (node || options.activateEmptySpace) {
      candidate = { pointerId: event.pointerId, x: event.clientX, y: event.clientY, node }
      if (node) options.setPressedNode?.(node)
    }
  }

  function pointerMove(event: PointerEvent) {
    if (candidate?.pointerId === event.pointerId && hasMoved(event, candidate)) {
      clearCandidate()
    }
  }

  function pointerUp(event: PointerEvent) {
    if (!activePointers.delete(event.pointerId)) return
    const pending = candidate
    clearCandidate()
    if (pending?.pointerId !== event.pointerId || event.button !== 0 || hasMoved(event, pending)) {
      return
    }

    const node = options.hitNode(event.clientX, event.clientY, event.pointerType)
    if (pending.node) {
      if (node?.id === pending.node.id) activate(event, pending.node)
    } else if (!node && event.composedPath().includes(canvas)) {
      const hit = canvas.ownerDocument.elementFromPoint?.(event.clientX, event.clientY)
      if (!hit || hit === canvas) activate(event)
    }
  }

  function activate(event: PointerEvent, node?: Node) {
    if (event.pointerType === 'touch') {
      releasedTap = { x: event.clientX, y: event.clientY, timeStamp: event.timeStamp }
    }
    if (node) options.selectNode(node)
    else options.activateEmptySpace?.()
  }

  function suppressTouchClick(event: MouseEvent) {
    const tap = releasedTap
    // A touch release can open or move a card before the browser dispatches its click.
    // Swallow that click if it targets a control under the completed map tap.
    if (!tap || event.detail === 0 || event.button !== 0) return
    const elapsed = event.timeStamp - tap.timeStamp
    if (elapsed < 0 || elapsed > 750 || hasMoved(event, tap)) return
    releasedTap = undefined
    if (event.composedPath().includes(canvas)) return
    event.preventDefault()
    event.stopImmediatePropagation()
  }

  function cancelPointer(event: PointerEvent) {
    if (activePointers.delete(event.pointerId)) clearCandidate()
  }

  function losePointerCapture(event: PointerEvent) {
    if (activePointers.has(event.pointerId)) clearCandidate()
  }

  function resetPointers() {
    activePointers.clear()
    clearCandidate()
    releasedTap = undefined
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
  window.addEventListener('click', suppressTouchClick, capture)
  if (options.contextAction) canvas.addEventListener('contextmenu', contextMenu, { signal })
  canvas.addEventListener('lostpointercapture', losePointerCapture, { signal })
  window.addEventListener('blur', resetPointers, { signal })

  return () => {
    listeners.abort()
    resetPointers()
  }
}

function hasMoved(event: MouseEvent, candidate: { x: number; y: number }): boolean {
  return Math.hypot(event.clientX - candidate.x, event.clientY - candidate.y) >= dragThreshold
}
