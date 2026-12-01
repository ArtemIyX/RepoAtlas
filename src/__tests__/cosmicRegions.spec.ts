import { Container, Graphics, Sprite, Text, Texture } from 'pixi.js'
import { describe, expect, it, vi } from 'vitest'
import type { AtlasSceneRegion } from '../atlas/createAtlasSceneModel'
import { createCosmicRegions } from '../atlas/cosmicRegions'

function region(id: string, x: number, memberIds: readonly string[]): AtlasSceneRegion {
  return {
    id,
    label: id.toUpperCase(),
    x,
    y: 80,
    radius: 48,
    color: id === 'tools' ? 0x4fdbe9 : 0x9256ce,
    bounds: { minX: x - 48, minY: 32, maxX: x + 48, maxY: 128 },
    memberIds,
  }
}

function setup() {
  const parent = new Container()
  const backLayer = new Container({ label: 'Back layer' })
  parent.addChild(backLayer)
  const bake = vi.fn(() => Texture.WHITE)
  const input = [region('tools', -20, ['build', 'test']), region('apps', 120, ['chat'])]
  const handle = createCosmicRegions(parent, input, bake)
  const edges = new Container({ label: 'Connections' })
  parent.addChild(edges)
  handle.addLabels(parent)
  return { parent, input, handle, bake }
}

function child<T extends Container>(parent: Container, label: string) {
  const object = parent.getChildByLabel(label, true)
  if (!object) throw new Error('Missing render object ' + label)
  return object as T
}

describe('cosmic category regions', () => {
  it('shares one gradient behind connections and keeps true member counts in separate labels', () => {
    const { parent, input, handle, bake } = setup()
    expect(bake).toHaveBeenCalledOnce()
    expect(parent.children.map(({ label }) => label)).toEqual([
      'Back layer',
      'Category atmosphere',
      'Connections',
      'Category labels',
    ])
    const tools = child<Text>(parent, 'Category label: tools')
    const apps = child<Text>(parent, 'Category label: apps')
    expect(tools.text).toBe('TOOLS\n2 repositories')
    expect(tools.anchor.y).toBe(1)
    expect(tools.y).toBeLessThan(input[0]!.bounds.minY)
    expect(apps.text).toBe('APPS\n1 repository')

    handle.setMatchingIds(new Set(['test', 'outside']))
    handle.draw(16, false)
    expect(tools.text).toBe('TOOLS\n1 of 2 repositories')
    expect(apps.text).toBe('APPS\n0 of 1 repositories')
    expect(apps.alpha).toBeLessThan(tools.alpha)
    parent.destroy({ children: true, context: true })
  })

  it('responds near the pointer while keeping canonical positions and calm-mode gas fixed', () => {
    const { parent, input, handle } = setup()
    const gas = child<Sprite>(parent, 'Category gas: tools')
    const rim = child<Graphics>(parent, 'Category rim: tools')
    const unrelated = child<Graphics>(parent, 'Category rim: apps')
    const start = rim.alpha
    handle.setPointer({ x: -6, y: 94 })
    handle.draw(48, true)

    expect(rim.alpha).toBeGreaterThan(start)
    expect(rim.alpha).toBeGreaterThan(unrelated.alpha)
    expect(gas.x).not.toBe(input[0]?.x)
    expect(rim.x).toBe(input[0]?.x)
    expect(rim.y).toBe(input[0]?.y)

    handle.draw(16, false)
    expect(gas.x).toBe(input[0]?.x)
    expect(gas.y).toBe(input[0]?.y)
    expect(rim.alpha).toBeGreaterThan(start)

    handle.setPointer(undefined)
    handle.draw(16, false)
    expect(rim.alpha).toBe(start)
    parent.destroy({ children: true, context: true })
  })

  it('emphasizes a selected region and ends its ripple until a new activation', () => {
    const { parent, handle } = setup()
    const tools = child<Graphics>(parent, 'Category rim: tools')
    const apps = child<Graphics>(parent, 'Category rim: apps')
    const ripple = child<Graphics>(parent, 'Category selection ripple')

    handle.setSelected('tools', 'build')
    handle.draw(20, true)
    expect(ripple.visible).toBe(true)
    expect(ripple.x).toBe(-20)
    const startScale = ripple.scale.x
    handle.draw(200, true)
    expect(ripple.scale.x).toBeGreaterThan(startScale)
    handle.draw(620, true)
    expect(ripple.visible).toBe(false)

    handle.setSelected('tools', 'build')
    handle.draw(16, true)
    expect(ripple.visible).toBe(false)
    handle.setSelected('tools', 'test')
    handle.draw(16, true)
    expect(ripple.visible).toBe(true)

    handle.draw(16, false)
    expect(ripple.visible).toBe(false)
    expect(tools.alpha).toBeGreaterThan(apps.alpha)
    handle.draw(16, true)
    expect(ripple.visible).toBe(false)
    handle.setMatchingIds(new Set(['chat']))
    handle.draw(16, false)
    expect(apps.alpha).toBeGreaterThan(tools.alpha)
    parent.destroy({ children: true, context: true })
  })
})
