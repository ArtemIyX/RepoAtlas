import type { NodeActivationOrigin } from '../atlas/mountAtlasScene'

const desktopEntrance = 'cubic-bezier(0.18, 0.75, 0.22, 1)'
const drawerQuery = '(max-width: 39rem)'

export function createRepositoryDialogMotion(browser: Window) {
  const running = new Set<Animation>()
  const reduced = browser.matchMedia?.('(prefers-reduced-motion: reduce)')
  const lifetime = new AbortController()

  function cancel() {
    for (const animation of running) animation.cancel()
    running.clear()
  }

  function play(element: HTMLElement | null, frames: Keyframe[], duration: number) {
    if (!element || reduced?.matches || typeof element.animate !== 'function') return
    const animation = element.animate(frames, { duration, easing: desktopEntrance })
    running.add(animation)
    const settled = () => running.delete(animation)
    void animation.finished.then(settled, settled)
  }

  function open(
    panel: HTMLElement | null,
    glyph: HTMLElement | null,
    halo: HTMLElement | null,
    origin: NodeActivationOrigin | undefined,
  ) {
    cancel()
    if (reduced?.matches) return
    const drawer = browser.matchMedia?.(drawerQuery).matches ?? false
    const destination = glyph?.getBoundingClientRect()
    play(
      panel,
      [
        { opacity: 0.72, transform: `translateY(${drawer ? 14 : 11}px)` },
        { opacity: 1, transform: 'translateY(0)' },
      ],
      drawer ? 150 : 165,
    )

    if (
      drawer ||
      !origin ||
      !destination ||
      destination.width <= 0 ||
      !Number.isFinite(origin.x) ||
      !Number.isFinite(origin.y) ||
      origin.x < 0 ||
      origin.y < 0 ||
      origin.x >= browser.innerWidth ||
      origin.y >= browser.innerHeight
    ) {
      return
    }

    const radius =
      typeof origin.radius === 'number' && Number.isFinite(origin.radius) ? origin.radius : 10
    const scale = Math.max(0.38, Math.min(1.15, radius / 20))
    const x = destination.x + destination.width / 2
    const y = destination.y + destination.height / 2
    play(
      halo,
      [
        {
          opacity: 0.9,
          transform: `translate(${origin.x}px, ${origin.y}px) translate(-50%, -50%) scale(${scale})`,
        },
        {
          opacity: 0,
          transform: `translate(${x}px, ${y}px) translate(-50%, -50%) scale(1.3)`,
        },
      ],
      210,
    )
  }

  const options = { signal: lifetime.signal }
  browser.addEventListener('resize', cancel, options)
  browser.visualViewport?.addEventListener('resize', cancel, options)
  reduced?.addEventListener('change', cancel, options)

  return {
    open,
    update(body: HTMLElement | null) {
      cancel()
      play(body, [{ opacity: 0.75 }, { opacity: 1 }], 120)
    },
    dispose() {
      lifetime.abort()
      cancel()
    },
  }
}
