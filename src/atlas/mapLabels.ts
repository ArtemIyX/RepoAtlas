export interface LabelPoint {
  x: number
  y: number
}

export interface LabelBounds extends LabelPoint {
  width: number
  height: number
}

export interface LabelStar extends LabelPoint {
  id: string
  name: string
  radiusX: number
  radiusY: number
}

export interface MapLabel extends LabelBounds {
  id: string
  name: string
  active: boolean
}

interface NearLabelState {
  visible?: string
  pending?: string
  since: number
}

const nearEnter = 72
const nearExit = 92
const nearSwitch = 12
export const nearLabelDelay = 80
const regionEnter = 1.65
const regionExit = 1.45
const labelGap = 7
const labelHeight = 19
const padding = 6

export function updateNearLabel(
  previous: NearLabelState,
  pointer: LabelPoint | undefined,
  candidates: readonly LabelStar[],
  now: number,
): NearLabelState {
  if (!pointer) return { since: now }

  let closest: LabelStar | undefined
  let closestDistance = Infinity
  let visibleDistance = Infinity
  for (const candidate of candidates) {
    const distance = Math.hypot(candidate.x - pointer.x, candidate.y - pointer.y)
    if (candidate.id === previous.visible) visibleDistance = distance
    if (
      distance < closestDistance ||
      (distance === closestDistance && closest && candidate.id < closest.id)
    ) {
      closest = candidate
      closestDistance = distance
    }
  }

  const visible = visibleDistance <= nearExit ? previous.visible : undefined
  const next = closestDistance <= nearEnter ? closest?.id : undefined
  if (!next || next === visible || visibleDistance - closestDistance < nearSwitch) {
    return { visible, since: now }
  }

  if (previous.pending === next && now - previous.since >= nearLabelDelay) {
    return { visible: next, since: now }
  }

  return { visible, pending: next, since: previous.pending === next ? previous.since : now }
}

export function selectLabelRegion(
  regions: readonly (LabelPoint & { id: string; radius: number })[],
  center: LabelPoint,
  zoom: number,
  previousId?: string,
  explicitId?: string,
) {
  let nearest: string | undefined
  let nearestDistance = Infinity
  let previous: string | undefined

  for (const region of regions) {
    const distance = Math.hypot(center.x - region.x, center.y - region.y)
    if (region.id === explicitId && distance <= region.radius) return region.id
    if (region.id === previousId && zoom >= regionExit && distance <= region.radius * 1.06) {
      previous = region.id
    }
    if (zoom < regionEnter || distance > region.radius * 0.94) continue
    if (
      distance < nearestDistance ||
      (distance === nearestDistance && nearest && region.id < nearest)
    ) {
      nearest = region.id
      nearestDistance = distance
    }
  }

  return previous ?? nearest
}

interface LabelLayout {
  width: number
  height: number
  stars: readonly LabelStar[]
  candidates: readonly LabelStar[]
  activeIds: ReadonlySet<string>
  obstacles: readonly LabelBounds[]
  measure: (text: string, active: boolean) => number
}

function overlaps(a: LabelBounds, b: LabelBounds) {
  return (
    a.x < b.x + b.width + 2 &&
    a.x + a.width + 2 > b.x &&
    a.y < b.y + b.height + 2 &&
    a.y + a.height + 2 > b.y
  )
}

export function placeMapLabels(layout: LabelLayout): readonly MapLabel[] {
  const compact = layout.width < 600
  const maxLabels = compact ? 5 : 10
  const maxLabelWidth = Math.min(210, layout.width * (compact ? 0.28 : 0.42))
  const verticalOffsets = compact ? [0, 7, 14] : [0]
  const placed: MapLabel[] = []
  const attempted = new Set<string>()
  const obstacles = [
    ...layout.obstacles,
    ...layout.stars.map(({ x, y, radiusX, radiusY }) => ({
      x: x - radiusX,
      y: y - radiusY,
      width: radiusX * 2,
      height: radiusY * 2,
    })),
  ]

  for (const star of layout.candidates) {
    if (placed.length === maxLabels) break
    if (attempted.has(star.id)) continue
    attempted.add(star.id)
    const active = layout.activeIds.has(star.id)
    const width = Math.min(maxLabelWidth, Math.ceil(layout.measure(star.name, active)) + 4)
    const x = star.x - width / 2
    if (x < padding || x + width > layout.width - padding) continue

    for (const offset of verticalOffsets) {
      const label: MapLabel = {
        id: star.id,
        name: star.name,
        active,
        x,
        y: star.y - star.radiusY - labelGap - labelHeight - offset,
        width,
        height: labelHeight,
      }
      if (label.y < padding) break
      if (obstacles.some((obstacle) => overlaps(label, obstacle))) continue
      placed.push(label)
      obstacles.push(label)
      break
    }
  }

  return placed
}

export function sameMapLabels(previous: readonly MapLabel[], next: readonly MapLabel[]) {
  return (
    previous.length === next.length &&
    previous.every((a, index) => {
      const b = next[index]
      return (
        a.id === b?.id && a.x === b.x && a.y === b.y && a.width === b.width && a.active === b.active
      )
    })
  )
}
