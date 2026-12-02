import { Graphics, type Texture } from 'pixi.js'

export type BakeTexture = (graphics: Graphics) => Texture

export function bakeRadialTexture(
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
