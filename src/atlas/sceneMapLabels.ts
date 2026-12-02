import type { Application, Container } from 'pixi.js'
import type { Viewport } from 'pixi-viewport'
import type { AtlasSceneData } from './createAtlasSceneModel'
import {
  nearLabelDelay,
  placeMapLabels,
  sameMapLabels,
  selectLabelRegion,
  updateNearLabel,
  type LabelBounds,
  type LabelPoint,
  type LabelStar,
  type MapLabel,
} from './mapLabels'

export interface MapLabelLayerCallbacks {
  positionLabels?: (labels: readonly MapLabel[]) => void
  labelUiElements?: () => readonly Element[]
  labelUiState?: () => readonly unknown[]
  previewLabelId?: () => string | undefined
}

interface MapLabelState {
  overviewScale: number
  matchingIds: ReadonlySet<string>
  pointer?: LabelPoint
  focusedId?: string
  searchId?: string
  explicitRegionId?: string
}

const noLabels: readonly MapLabel[] = []

export function createMapLabelLayer(
  app: Application,
  camera: Viewport,
  scene: AtlasSceneData,
  categoryLabels: Container,
  callbacks: MapLabelLayerCallbacks,
) {
  const { positionLabels, labelUiElements, labelUiState, previewLabelId } = callbacks
  if (!positionLabels) return undefined

  const shortNames = scene.nodes.map(({ label }) => label.slice(label.indexOf('/') + 1))
  const names = new Map<string, number>()
  for (const name of shortNames) {
    const key = name.toLowerCase()
    names.set(key, (names.get(key) ?? 0) + 1)
  }

  const displayNames = new Map(
    scene.nodes.map(({ id, label }, index) => {
      const name = shortNames[index] ?? label
      return [id, names.get(name.toLowerCase()) === 1 ? name : label]
    }),
  )
  const regionsById = new Map(scene.regions.map((region) => [region.id, region]))
  const context =
    typeof CanvasRenderingContext2D === 'undefined'
      ? null
      : document.createElement('canvas').getContext('2d')
  const widths = new Map<string, number>()
  let lastInputs: readonly unknown[] | undefined
  let regionId: string | undefined
  let near: ReturnType<typeof updateNearLabel> = { since: 0 }
  let labels = noLabels
  let observedUi: readonly Element[] = []
  let uiDirty = false
  const uiObserver = labelUiElements
    ? new ResizeObserver(() => {
        uiDirty = true
      })
    : undefined

  function uiObstacles(left: number, top: number): LabelBounds[] {
    const elements = labelUiElements?.() ?? []
    if (
      elements.length !== observedUi.length ||
      elements.some((element, index) => element !== observedUi[index])
    ) {
      uiObserver?.disconnect()
      for (const element of elements) uiObserver?.observe(element)
      observedUi = elements
    }

    return elements.flatMap((element) => {
      const rect = element.getBoundingClientRect()
      return rect.width > 0 && rect.height > 0
        ? [{ x: rect.left - left, y: rect.top - top, width: rect.width, height: rect.height }]
        : []
    })
  }

  function measure(name: string, active: boolean) {
    const key = `${active}:${name}`
    const cached = widths.get(key)
    if (cached !== undefined) return cached
    if (context) context.font = active ? '650 14px system-ui' : '500 13px system-ui'
    const width = context?.measureText(name).width ?? name.length * 8
    widths.set(key, width)
    return width
  }

  function publish(next: readonly MapLabel[]) {
    if (sameMapLabels(labels, next)) return
    labels = next
    positionLabels?.(labels)
  }

  function update(state: MapLabelState) {
    const now = performance.now()
    const previewId = previewLabelId?.()
    const inputs = [
      state.overviewScale,
      state.matchingIds,
      state.pointer,
      state.focusedId,
      state.searchId,
      state.explicitRegionId,
      previewId,
      app.screen.width,
      app.screen.height,
      camera.x,
      camera.y,
      camera.scale.x,
      camera.scale.y,
      camera.pause,
      document.hidden,
      ...(labelUiState?.() ?? []),
    ]
    const pending = near.pending !== undefined && now - near.since >= nearLabelDelay
    if (
      lastInputs?.length === inputs.length &&
      lastInputs.every((before, index) => before === inputs[index]) &&
      !pending &&
      !uiDirty
    ) {
      return
    }
    lastInputs = inputs
    uiDirty = false

    if (camera.pause || document.hidden) {
      near = { since: now }
      publish(noLabels)
      return
    }

    regionId = selectLabelRegion(
      scene.regions.filter(({ memberIds }) => memberIds.some((id) => state.matchingIds.has(id))),
      camera.center,
      camera.scale.x / state.overviewScale,
      regionId,
      state.explicitRegionId,
    )
    if (!regionId && !state.pointer && !state.focusedId && !state.searchId) {
      near = { since: now }
      publish(noLabels)
      return
    }

    const bounds = app.canvas.getBoundingClientRect()
    const { width, height, left, top } = bounds
    if (width <= 0 || height <= 0) {
      publish(noLabels)
      return
    }
    const ratioX = width / app.screen.width
    const ratioY = height / app.screen.height
    const scaleX = camera.scale.x * ratioX
    const scaleY = camera.scale.y * ratioY
    const origin = camera.toScreen(0, 0)
    const originX = origin.x * ratioX
    const originY = origin.y * ratioY
    const stars: LabelStar[] = []
    const visible = new Map<string, LabelStar>()
    for (const node of scene.nodes) {
      const x = originX + node.x * scaleX
      const y = originY + node.y * scaleY
      const radiusX = node.radius * scaleX
      const radiusY = node.radius * scaleY
      if (x + radiusX < 0 || y + radiusY < 0 || x - radiusX > width || y - radiusY > height) {
        continue
      }
      const star = {
        id: node.id,
        name: displayNames.get(node.id) ?? node.label,
        x,
        y,
        radiusX,
        radiusY,
      }
      stars.push(star)
      if (x >= 0 && y >= 0 && x < width && y < height && state.matchingIds.has(node.id)) {
        visible.set(node.id, star)
      }
    }

    const pointer = state.pointer && { x: state.pointer.x - left, y: state.pointer.y - top }
    const pointerOnMap =
      pointer && pointer.x >= 0 && pointer.y >= 0 && pointer.x < width && pointer.y < height
    near = updateNearLabel(near, pointerOnMap ? pointer : undefined, [...visible.values()], now)
    const activeIds = new Set<string>()
    const candidates: LabelStar[] = []
    for (const id of [state.focusedId, near.visible, state.searchId]) {
      const star = id && id !== previewId ? visible.get(id) : undefined
      if (star) {
        activeIds.add(star.id)
        candidates.push(star)
      }
    }
    const focusedRegion = regionId ? regionsById.get(regionId) : undefined
    if (focusedRegion) {
      const centerX = width / 2
      const centerY = height / 2
      const distance = ({ x, y }: LabelStar) => (x - centerX) ** 2 + (y - centerY) ** 2
      const members = focusedRegion.memberIds
        .filter((id) => !activeIds.has(id) && id !== previewId)
        .flatMap((id) => {
          const star = visible.get(id)
          return star ? [star] : []
        })
        .sort((a, b) => distance(a) - distance(b) || (a.id < b.id ? -1 : 1))
      candidates.push(...members.slice(0, 64))
    }

    const obstacles = uiObstacles(left, top)
    if (context && candidates.length) {
      for (const label of categoryLabels.children) {
        const labelWidth = label.width * scaleX
        const labelHeight = label.height * scaleY
        obstacles.push({
          x: originX + label.x * scaleX - labelWidth / 2,
          y: originY + label.y * scaleY - labelHeight,
          width: labelWidth,
          height: labelHeight,
        })
      }
    }
    publish(
      placeMapLabels({
        width,
        height,
        stars,
        candidates,
        activeIds,
        obstacles,
        previous: labels,
        measure,
      }),
    )
  }

  return { update, dispose: () => uiObserver?.disconnect() }
}
