import type { MapRouter } from '../domain/mapNavigation'
import { routerLabelOffset, routerTouchRadius } from '../domain/routerGeometry'
import './mapRouterControls.css'

export function createMapRouterControls(
  routers: readonly MapRouter[],
  activate: (id: string) => void,
  setPressed: (id: string | undefined) => void,
) {
  const element = document.createElement('div')
  element.className = 'atlas-router-controls'
  const controls = routers.map((router) => {
    const button = document.createElement('button')
    button.type = 'button'
    button.className = 'atlas-router-control'
    button.dataset.routerId = router.id
    const label = document.createElement('span')
    label.textContent = router.label
    button.append(label)
    button.setAttribute('aria-pressed', 'false')
    button.addEventListener('click', () => activate(router.id))
    button.addEventListener('keydown', (event) => {
      if (event.key === ' ' && !event.repeat) setPressed(router.id)
    })
    button.addEventListener('keyup', (event) => {
      if (event.key === ' ') setPressed(undefined)
    })
    button.addEventListener('blur', () => setPressed(undefined))
    element.append(button)
    return { router, button }
  })

  return {
    element,
    position(
      bounds: DOMRect,
      project: (router: MapRouter, bounds: DOMRect) => { x: number; y: number },
      scale: number,
    ) {
      for (const { router, button } of controls) {
        const { x, y } = project(router, bounds)
        button.hidden = x < 0 || y < 0 || x >= bounds.width || y >= bounds.height
        if (!button.hidden) {
          button.style.left = `${x}px`
          button.style.top = `${y}px`
          button.style.setProperty(
            '--router-diameter',
            `${Math.max(routerTouchRadius * 2, router.radius * scale * 2)}px`,
          )
          button.style.setProperty(
            '--router-label-offset',
            `${router.radius * scale * routerLabelOffset + 7}px`,
          )
        }
      }
    },
    setSelectedRouter(id: string | undefined) {
      for (const { router, button } of controls) {
        button.setAttribute('aria-pressed', String(router.id === id))
      }
    },
    setEnabled(enabled: boolean) {
      for (const { button } of controls) button.disabled = !enabled
    },
  }
}
