import { Container, Graphics } from 'pixi.js'
import type { AtlasSceneEdge, AtlasSceneNode } from './createAtlasSceneModel'

const pulseLimit = 24
const pulseTravelMs = 850
const pulseCycleMs = 1120
const hoverColor = 0x69f9ff
const selectionColor = 0xff70ba

interface Connection {
  source: AtlasSceneNode
  target: AtlasSceneNode
  direction: AtlasSceneEdge['direction']
}

interface Pulse {
  graphic: Graphics
  startX: number
  startY: number
  dx: number
  dy: number
  stationary: boolean
}

export function createCosmicConnections(
  parent: Container,
  edges: readonly AtlasSceneEdge[],
  nodesById: ReadonlyMap<string, AtlasSceneNode>,
) {
  const adjacency = new Map<string, Connection[]>()
  function index(id: string, connection: Connection) {
    const incident = adjacency.get(id) ?? []
    incident.push(connection)
    adjacency.set(id, incident)
  }

  for (const { source: sourceId, target: targetId, direction } of edges) {
    const source = nodesById.get(sourceId)
    const target = nodesById.get(targetId)
    if (!source || !target) continue
    const connection = { source, target, direction }
    index(sourceId, connection)
    index(targetId, connection)
  }

  const layer = new Container({ label: 'Connection accents' })
  const hoveredLines = new Graphics({ label: 'Hovered connections' })
  const selectedLines = new Graphics({ label: 'Selected connections' })
  const pulseLayer = new Container({ label: 'Connection pulses' })
  pulseLayer.visible = false
  layer.addChild(hoveredLines, selectedLines, pulseLayer)
  parent.addChild(layer)

  const pulses: Pulse[] = []
  let pulseCount = 0
  let elapsed = 0
  let hoveredId: string | undefined
  let selectedId: string | undefined
  let matchingIds: ReadonlySet<string> | undefined

  function addPulse(
    source: AtlasSceneNode,
    target: AtlasSceneNode,
    color: number,
    stationary: boolean,
  ) {
    let pulse = pulses[pulseCount]
    if (!pulse) {
      const graphic = new Graphics()
        .circle(0, 0, 4)
        .fill({ color: 0xffffff, alpha: 0.26 })
        .circle(0, 0, 1.8)
        .fill(0xffffff)
      pulseLayer.addChild(graphic)
      pulse = { graphic, startX: 0, startY: 0, dx: 0, dy: 0, stationary: false }
      pulses.push(pulse)
    }
    pulse.dx = stationary ? 0 : target.x - source.x
    pulse.dy = stationary ? 0 : target.y - source.y
    pulse.startX = stationary ? (source.x + target.x) / 2 : source.x
    pulse.startY = stationary ? (source.y + target.y) / 2 : source.y
    pulse.stationary = stationary
    pulse.graphic.tint = color
    pulseCount++
  }

  function addConnectionPulses(connection: Connection, color: number) {
    const { source, target, direction } = connection
    // Keep an edge with two authored directions paired if fewer slots remain.
    if (pulseCount + (direction === 'both' ? 2 : 1) > pulseLimit) return
    if (direction === 'undirected') {
      addPulse(source, target, color, true)
      return
    }
    if (direction !== 'reverse') addPulse(source, target, color, false)
    if (direction !== 'forward') addPulse(target, source, color, false)
  }

  function rebuild() {
    pulseCount = 0
    pulseLayer.visible = false
    const seen = new Set<Connection>()

    function emphasize(id: string | undefined, lines: Graphics, color: number, selected: boolean) {
      lines.clear()
      if (id === undefined) return
      for (const connection of adjacency.get(id) ?? []) {
        const { source, target } = connection
        if (seen.has(connection)) continue
        if (matchingIds && (!matchingIds.has(source.id) || !matchingIds.has(target.id))) continue
        seen.add(connection)
        lines.moveTo(source.x, source.y).lineTo(target.x, target.y)
        addConnectionPulses(connection, color)
      }
      lines.stroke({ color, width: selected ? 2.4 : 2, alpha: selected ? 0.68 : 0.54 })
    }

    emphasize(selectedId, selectedLines, selectionColor, true)
    emphasize(hoveredId, hoveredLines, hoverColor, false)
    for (let index = pulseCount; index < pulses.length; index++) {
      pulses[index]!.graphic.visible = false
    }
  }

  function setTargets(hovered: string | undefined, selected: string | undefined) {
    if (hovered === hoveredId && selected === selectedId) return
    if (selected !== selectedId) elapsed = 0
    hoveredId = hovered
    selectedId = selected
    rebuild()
  }

  function setMatchingIds(ids: ReadonlySet<string>) {
    if (matchingIds === ids) return
    matchingIds = ids
    if (hoveredId !== undefined || selectedId !== undefined) rebuild()
  }

  function draw(deltaMS: number, animated: boolean) {
    pulseLayer.visible = animated && pulseCount > 0
    if (!pulseLayer.visible) return

    elapsed = (elapsed + Math.min(deltaMS, 50)) % pulseCycleMs
    for (let index = 0; index < pulseCount; index++) {
      const { graphic, startX, startY, dx, dy, stationary } = pulses[index]!
      const phase = (elapsed + (index % 7) * 26) % pulseCycleMs
      graphic.visible = phase < pulseTravelMs
      if (!graphic.visible) continue

      const progress = phase / pulseTravelMs
      graphic.position.set(startX + dx * progress, startY + dy * progress)
      graphic.scale.set(stationary ? 0.7 + progress * 0.7 : 1)
      graphic.alpha = (0.32 + Math.sin(progress * Math.PI) * 0.63) * (1 - progress * 0.5)
    }
  }

  return { setTargets, setMatchingIds, draw }
}
