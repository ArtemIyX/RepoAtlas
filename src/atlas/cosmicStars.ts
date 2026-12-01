import { Container, Graphics, Sprite, type Texture } from 'pixi.js'
import type { AtlasSceneNode } from './createAtlasSceneModel'

interface StarVisual {
  node: AtlasSceneNode
  core: Sprite
  halo: Sprite
  matched: boolean
  hover: number
  proximity: number
}

type BakeTexture = (graphics: Graphics) => Texture

const excludedAlpha = 0.18
const glowAlpha = 0.44
const glowDiameter = 5.2
const cyan = 0x69f9ff
const magenta = 0xff70ba

function bakeRadialTexture(
  bake: BakeTexture,
  brightness: (distance: number) => number,
  opacity: (distance: number) => number,
) {
  const shape = new Graphics()
  const steps = 32
  let previousOpacity = 0
  for (let step = steps; step > 0; step--) {
    const distance = (step - 1) / steps
    const alpha = opacity(distance)
    const value = Math.round(255 * brightness(distance))
    const color = value * 0x010101
    shape.circle(0, 0, (step * 20) / steps).fill({
      color,
      alpha: previousOpacity < 1 ? (alpha - previousOpacity) / (1 - previousOpacity) : 1,
    })
    previousOpacity = alpha
  }
  try {
    return bake(shape)
  } finally {
    shape.destroy({ context: true })
  }
}

function coreTint(color: number) {
  const brighten = (channel: number) => Math.round(channel + 0.4 * (255 - channel))
  return (
    (brighten((color >> 16) & 255) << 16) |
    (brighten((color >> 8) & 255) << 8) |
    brighten(color & 255)
  )
}

export function createCosmicStars(
  camera: Container,
  nodes: readonly AtlasSceneNode[],
  bake: BakeTexture,
) {
  const coreTexture = bakeRadialTexture(
    bake,
    (distance) => 1 - distance ** 1.15 * 0.53,
    (distance) => Math.min(1, (1 - distance) * 11),
  )
  const haloTexture = bakeRadialTexture(
    bake,
    () => 1,
    (distance) => (1 - distance) ** 2.45,
  )
  const haloLayer = new Container({ label: 'Star halos' })
  const emphasisLayer = new Container({ label: 'Star emphasis' })
  camera.addChild(haloLayer)
  const visuals = new Map<string, StarVisual>()
  const ambient: StarVisual[] = []
  const ambientStride = Math.max(1, Math.ceil(nodes.length / 20))
  for (const [index, node] of nodes.entries()) {
    const halo = new Sprite({ texture: haloTexture, anchor: 0.5 })
    halo.position.set(node.x, node.y)
    halo.setSize(node.radius * glowDiameter)
    halo.tint = node.color
    halo.alpha = glowAlpha
    haloLayer.addChild(halo)

    const core = new Sprite({ texture: coreTexture, anchor: 0.5 })
    core.position.set(node.x, node.y)
    core.setSize(node.radius * 2)
    core.tint = coreTint(node.color)
    camera.addChild(core)

    const visual = { node, core, halo, matched: true, hover: 0, proximity: 0 }
    visuals.set(node.id, visual)
    if (index % ambientStride === 0) ambient.push(visual)
  }

  function makeOutline(color: number, broad: boolean) {
    const outline = new Graphics()
      .circle(0, 0, 12)
      .stroke({ width: broad ? 1.9 : 1.3, color, alpha: 0.95 })
      .circle(0, 0, broad ? 16.3 : 15.4)
      .stroke({ width: 0.7, color, alpha: 0.48 })
    outline.visible = false
    emphasisLayer.addChild(outline)
    return outline
  }
  const pointerRing = makeOutline(0xdffbff, false)
  const searchRing = makeOutline(cyan, false)
  const selectionRing = makeOutline(magenta, true)
  const pulse = new Graphics().circle(0, 0, 12).stroke({ width: 1, color: magenta, alpha: 0.8 })
  pulse.visible = false
  emphasisLayer.addChild(pulse)

  let hoveredId: string | undefined
  let selectedId: string | undefined
  let candidateId: string | undefined
  let settledTime = 0
  let pulseElapsed = Number.POSITIVE_INFINITY
  let fadingSelection: string | undefined
  let fadeElapsed = 0
  let animatedLastFrame = false
  const nearby = new Map<string, number>()
  const reacting = new Set<StarVisual>()

  function targetOutline(outline: Graphics, id: string | undefined, radiusScale: number) {
    const visual = id === undefined ? undefined : visuals.get(id)
    outline.visible = !!visual?.matched
    if (!visual?.matched) return
    const { node } = visual
    outline.position.set(node.x, node.y)
    outline.scale.set((node.radius / 12) * radiusScale)
  }

  function updateOutline() {
    targetOutline(selectionRing, selectedId ?? fadingSelection, 1.23)
    selectionRing.alpha = selectedId ? 1 : Math.max(0, 1 - fadeElapsed / 120)
    targetOutline(searchRing, candidateId === selectedId ? undefined : candidateId, 1.23)
    const hoverCovered = hoveredId === selectedId || hoveredId === candidateId
    targetOutline(pointerRing, hoverCovered ? undefined : hoveredId, 1.27)
  }

  function setMatch(id: string, matched: boolean) {
    const visual = visuals.get(id)
    if (!visual) return
    visual.matched = matched
    visual.core.alpha = matched ? 1 : excludedAlpha
    visual.halo.alpha = matched ? glowAlpha : 0
  }

  function setSelected(id: string | undefined) {
    if (selectedId !== id) pulseElapsed = 0
    if (id) fadingSelection = undefined
    selectedId = id
    updateOutline()
  }

  function fadeSelection(id: string) {
    fadingSelection = id
    fadeElapsed = 0
    updateOutline()
  }

  function setCandidate(id: string | undefined) {
    candidateId = id
    updateOutline()
  }

  function setHover(id: string | undefined) {
    const old = hoveredId === undefined ? undefined : visuals.get(hoveredId)
    const next = id === undefined ? undefined : visuals.get(id)
    if (old) reacting.add(old)
    if (next) reacting.add(next)
    hoveredId = id
    updateOutline()
  }

  function setNearby(nodes: ReadonlyMap<string, number>) {
    for (const id of nearby.keys()) {
      const visual = visuals.get(id)
      if (visual) reacting.add(visual)
    }
    nearby.clear()
    for (const [id, strength] of nodes) {
      const visual = visuals.get(id)
      if (!visual) continue
      nearby.set(id, strength)
      reacting.add(visual)
    }
  }

  function applyHalo(visual: StarVisual, ambientStrength = 0) {
    visual.halo.alpha = visual.matched
      ? Math.min(1, glowAlpha + ambientStrength + 0.3 * visual.hover + 0.25 * visual.proximity)
      : 0
  }

  function draw(delta: number, animated: boolean) {
    if (animated) settledTime += delta
    const ease = animated ? 1 - Math.exp(-delta / 72) : 1
    if (animated || animatedLastFrame) {
      for (const [index, visual] of ambient.entries()) {
        const period = 5_000 + (index % 5) * 990
        const phase = ((settledTime + index * 941) / period) * Math.PI * 2
        applyHalo(visual, animated ? Math.sin(phase) * 0.095 : 0)
      }
    }
    animatedLastFrame = animated

    for (const visual of reacting) {
      const hover = visual.matched && visual.node.id === hoveredId ? 1 : 0
      const proximity = animated && visual.matched ? (nearby.get(visual.node.id) ?? 0) : 0
      visual.hover += (hover - visual.hover) * ease
      visual.proximity += (proximity - visual.proximity) * ease
      const settled =
        Math.abs(hover - visual.hover) < 0.002 && Math.abs(proximity - visual.proximity) < 0.002
      if (settled) {
        visual.hover = hover
        visual.proximity = proximity
      }
      visual.core.setSize(visual.node.radius * 2 * (1 + visual.hover * 0.13))
      visual.halo.setSize(
        visual.node.radius * glowDiameter * (1 + visual.hover * 0.13 + visual.proximity * 0.1),
      )
      applyHalo(visual)
      if (settled) reacting.delete(visual)
    }

    if (fadingSelection) {
      fadeElapsed += animated ? delta : 120
      if (fadeElapsed >= 120) fadingSelection = undefined
      updateOutline()
    }
    pulseElapsed = animated ? pulseElapsed + delta : Number.POSITIVE_INFINITY
    const progress = pulseElapsed / 245
    targetOutline(pulse, progress < 1 ? selectedId : undefined, 1.2 + progress * 0.86)
    pulse.alpha = progress < 1 ? 0.78 * (1 - progress) : 0
  }

  return {
    emphasisLayer,
    setMatch,
    setSelected,
    fadeSelection,
    setCandidate,
    setHover,
    setNearby,
    draw,
  }
}
