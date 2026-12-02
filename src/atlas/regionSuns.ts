import { Container, Sprite, type Texture } from 'pixi.js'
import { regionStarRadius } from '../layout/regionStarGeometry'
import type { AtlasSceneRegion } from './createAtlasSceneModel'
import { bakeRadialTexture, type BakeTexture } from './radialTexture'

const mainRays = [
  { angle: 0.08, length: 0.93, alpha: 0.52 },
  { angle: 1.65, length: 0.66, alpha: 0.37 },
  { angle: 3.22, length: 0.82, alpha: 0.45 },
  { angle: 4.79, length: 0.58, alpha: 0.31 },
]

const fineRays = [
  { angle: 0.67, length: 0.56, alpha: 0.28 },
  { angle: 2.26, length: 0.45, alpha: 0.21 },
  { angle: 3.76, length: 0.5, alpha: 0.24 },
  { angle: 5.41, length: 0.41, alpha: 0.19 },
]

function mix(first: number, second: number, amount: number) {
  const red = Math.round(((first >> 16) & 255) * (1 - amount) + ((second >> 16) & 255) * amount)
  const green = Math.round(((first >> 8) & 255) * (1 - amount) + ((second >> 8) & 255) * amount)
  const blue = Math.round((first & 255) * (1 - amount) + (second & 255) * amount)
  return (red << 16) | (green << 8) | blue
}

function glow(texture: Texture, diameter: number, tint: number, alpha: number) {
  const sprite = new Sprite({ texture, anchor: 0.5, tint, alpha })
  sprite.setSize(diameter)
  return sprite
}

function addRays(
  layer: Container,
  texture: Texture,
  radius: number,
  tint: number,
  rays: typeof mainRays,
  width: number,
) {
  for (const { angle, length, alpha } of rays) {
    const rayLength = length * radius
    const ray = new Sprite({ texture, tint, alpha, anchor: 0.5, rotation: angle })
    ray.setSize(rayLength * 1.12, width)
    ray.position.set(Math.cos(angle) * rayLength * 0.44, Math.sin(angle) * rayLength * 0.44)
    layer.addChild(ray)
  }
}

export function createRegionSuns(
  viewport: Container,
  regions: readonly AtlasSceneRegion[],
  bake: BakeTexture,
) {
  const layer = new Container({ label: 'Region suns', eventMode: 'none' })
  const haloTexture = bakeRadialTexture(
    bake,
    () => 1,
    (distance) => (1 - distance) ** 2.1,
  )
  const coreTexture = bakeRadialTexture(
    bake,
    () => 1,
    (distance) => (1 - distance ** 1.9) ** 2,
  )
  const details = regions.map(({ id, x, y, memberIds, color }, index) => {
    const count = memberIds.length
    const radius = regionStarRadius(count)
    const heat = Math.min(1, Math.log2(Math.max(1, count)) / 3.5)
    const temperature = mix(0xff9f49, 0x90caff, heat)
    const tint = mix(temperature, color, 0.2)
    const light = mix(tint, 0xffffff, 0.66)
    const sun = new Container({ label: `Region sun: ${id}` })
    sun.position.set(x, y)
    const primary = new Container({ rotation: (index % 4) * 0.22 - 0.15 })
    const fine = new Container({ label: 'Fine solar rays', rotation: primary.rotation, alpha: 0 })
    addRays(primary, haloTexture, radius, light, mainRays, 4)
    addRays(fine, haloTexture, radius, tint, fineRays, 2.6)
    sun.addChild(
      glow(haloTexture, radius * 2, tint, 0.75),
      glow(haloTexture, radius * 1.13, tint, 0.95),
      primary,
      fine,
      glow(coreTexture, 17 + 3 * heat, light, 1),
      glow(coreTexture, 11, 0xfffcf4, 1),
    )
    layer.addChild(sun)
    return { fine, radius }
  })
  viewport.addChild(layer)
  return {
    layer,
    updateDetail(scale: number) {
      for (const { fine, radius } of details) {
        const projectedRadius = radius * scale
        fine.alpha = Math.max(0, Math.min(1, (projectedRadius - 17) / 17))
        fine.visible = fine.alpha > 0
      }
    },
  }
}
