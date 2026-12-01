import { Container, Graphics, Sprite, Text, Texture } from 'pixi.js'
import type { AtlasSceneRegion } from './createAtlasSceneModel'

interface RegionVisual {
  region: AtlasSceneRegion
  gas: Sprite
  rim: Graphics
  label: Text
  phase: number
  matched: number
  pointerStrength: number
  pointerOffsetX: number
  pointerOffsetY: number
  strength: number
  offsetX: number
  offsetY: number
}

type WorldPoint = { x: number; y: number }

const rippleDurationMS = 620
const gasTextureRadius = 32

function bakeGasTexture(bake: (graphics: Graphics) => Texture) {
  const shape = new Graphics()
  const steps = 24
  let previousOpacity = 0

  for (let step = steps; step > 0; step--) {
    const radius = (step / steps) * gasTextureRadius
    const opacity = 0.26 * (1 - (step - 1) / steps) ** 2
    shape.circle(0, 0, radius).fill({
      color: 0xffffff,
      alpha: (opacity - previousOpacity) / (1 - previousOpacity),
    })
    previousOpacity = opacity
  }

  try {
    return bake(shape)
  } finally {
    shape.destroy({ context: true })
  }
}

function labelFor(region: AtlasSceneRegion, matched: number) {
  const total = region.memberIds.length
  const count = matched === total ? String(total) : `${matched} of ${total}`
  const noun = matched === 1 && total === 1 ? 'repository' : 'repositories'
  return `${region.label}\n${count} ${noun}`
}

export function createCosmicRegions(
  parent: Container,
  regions: readonly AtlasSceneRegion[],
  bake: (graphics: Graphics) => Texture,
) {
  const atmosphere = new Container({ label: 'Category atmosphere' })
  const labels = new Container({ label: 'Category labels' })
  parent.addChild(atmosphere)
  const texture = regions.length > 0 ? bakeGasTexture(bake) : Texture.EMPTY
  const visuals: RegionVisual[] = []
  const byId = new Map<string, RegionVisual>()

  for (const [index, region] of regions.entries()) {
    const { x, y, radius, color } = region
    const gas = new Sprite({ texture, anchor: 0.5, label: `Category gas: ${region.id}` })
    gas.tint = color
    gas.position.set(x, y)
    gas.setSize(radius * 1.94)
    atmosphere.addChild(gas)

    const rim = new Graphics({ label: `Category rim: ${region.id}` })
      .circle(0, 0, radius)
      .fill({ color, alpha: 0.035 })
      .stroke({ color, alpha: 0.8, width: 1.3 })
    rim.position.set(x, y)
    atmosphere.addChild(rim)

    const label = new Text({
      label: `Category label: ${region.id}`,
      text: labelFor(region, region.memberIds.length),
      style: {
        fill: 0xe8edf8,
        fontFamily: 'Space Mono, Consolas, monospace',
        fontSize: 17,
        fontWeight: '600',
        align: 'center',
        wordWrap: true,
        wordWrapWidth: Math.max(100, radius * 1.75),
        breakWords: true,
        lineHeight: 20,
      },
    })
    label.anchor.set(0.5, 0)
    label.position.set(x, y - radius + 10)
    labels.addChild(label)

    const visual = {
      region,
      gas,
      rim,
      label,
      phase: (index * 2.4) % (2 * Math.PI),
      matched: region.memberIds.length,
      pointerStrength: 0,
      pointerOffsetX: 0,
      pointerOffsetY: 0,
      strength: 0,
      offsetX: 0,
      offsetY: 0,
    }
    visuals.push(visual)
    byId.set(region.id, visual)
  }

  const ripple = new Graphics({ label: 'Category selection ripple' })
    .circle(0, 0, 100)
    .stroke({ color: 0xffffff, width: 1.5 })
  ripple.visible = false
  atmosphere.addChild(ripple)

  let selected: RegionVisual | undefined
  let selectionKey: string | undefined
  let rippleElapsed = rippleDurationMS
  let elapsed = 0
  let dirty = true
  let animatedLastFrame = false

  function setPointer(point: WorldPoint | undefined) {
    for (const visual of visuals) {
      const { x, y, radius } = visual.region
      const dx = point ? point.x - x : 0
      const dy = point ? point.y - y : 0
      const distance = Math.hypot(dx, dy)
      const coverage = point ? Math.max(0, 1 - distance / (radius * 1.08)) : 0
      visual.pointerStrength = coverage * coverage * (3 - 2 * coverage)
      visual.pointerOffsetX = dx * 0.16 * visual.pointerStrength
      visual.pointerOffsetY = dy * 0.16 * visual.pointerStrength
    }
    dirty = true
  }

  function setSelected(id: string | undefined, activationKey = id) {
    const next = id === undefined ? undefined : byId.get(id)
    if (selected === next && selectionKey === activationKey) return
    selected = next
    selectionKey = activationKey
    rippleElapsed = selected?.matched ? 0 : rippleDurationMS
    ripple.visible = false
    dirty = true
  }

  function setMatchingIds(ids: ReadonlySet<string>) {
    for (const visual of visuals) {
      let matched = 0
      for (const id of visual.region.memberIds) {
        if (ids.has(id)) matched++
      }
      if (matched === visual.matched) continue
      visual.matched = matched
      visual.label.text = labelFor(visual.region, matched)
      dirty = true
    }
    if (!selected?.matched) {
      rippleElapsed = rippleDurationMS
      ripple.visible = false
    }
  }

  function draw(deltaMS: number, animated: boolean) {
    if (!animated && !animatedLastFrame && !dirty) return
    dirty = false
    animatedLastFrame = animated
    if (animated) elapsed = (elapsed + deltaMS) % 12000
    const damping = animated ? 1 - Math.exp(-deltaMS / 110) : 1
    const emphasized = selected?.matched ? selected : undefined

    for (const visual of visuals) {
      const { region, gas, rim, label } = visual
      const active = visual === emphasized
      const contextOpacity = visual.matched ? (emphasized && !active ? 0.58 : 1) : 0.32
      visual.strength += (visual.pointerStrength - visual.strength) * damping
      const offsetX = animated ? visual.pointerOffsetX : 0
      const offsetY = animated ? visual.pointerOffsetY : 0
      visual.offsetX += (offsetX - visual.offsetX) * damping
      visual.offsetY += (offsetY - visual.offsetY) * damping

      const phase = (elapsed * Math.PI) / 3000 + visual.phase
      const breath = animated ? Math.sin(phase) * 0.06 : 0
      const driftX = animated ? Math.cos(phase) * region.radius * 0.018 : 0
      const driftY = animated ? Math.sin(phase) * region.radius * 0.018 : 0
      gas.position.set(region.x + driftX + visual.offsetX, region.y + driftY + visual.offsetY)
      gas.alpha = (0.62 + breath + visual.strength * 0.17 + (active ? 0.16 : 0)) * contextOpacity
      rim.alpha = (0.32 + breath + visual.strength * 0.22 + (active ? 0.27 : 0)) * contextOpacity
      label.alpha = active ? 1 : 0.58 + 0.32 * contextOpacity
    }

    if (!animated || !emphasized || rippleElapsed >= rippleDurationMS) {
      rippleElapsed = rippleDurationMS
      ripple.visible = false
      return
    }
    rippleElapsed += deltaMS
    const progress = Math.min(1, rippleElapsed / rippleDurationMS)
    const eased = 1 - (1 - progress) ** 3
    const { x, y, radius, color } = emphasized.region
    ripple.position.set(x, y)
    ripple.scale.set((radius / 100) * (0.74 + eased * 0.34))
    ripple.tint = color
    ripple.alpha = (1 - progress) * 0.62
    ripple.visible = progress < 1
  }

  draw(0, false)
  return {
    addLabels: (labelParent: Container) => labelParent.addChild(labels),
    setPointer,
    setSelected,
    setMatchingIds,
    draw,
  }
}
