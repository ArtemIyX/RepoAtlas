import { Container, Graphics } from 'pixi.js'
import { describe, expect, it, vi } from 'vitest'
import { createCosmicConnections } from '../atlas/cosmicConnections'
import type { AtlasSceneEdge, AtlasSceneNode } from '../atlas/createAtlasSceneModel'

function node(id: string, x: number, y = 0): AtlasSceneNode {
  return { id, label: id, x, y, radius: 5, color: 0xffffff, origin: 'external', starred: false }
}

function edge(
  source: string,
  target: string,
  direction: AtlasSceneEdge['direction'] = 'forward',
): AtlasSceneEdge {
  return { source, target, direction }
}

function fixture(nodes: AtlasSceneNode[], edges: AtlasSceneEdge[]) {
  const parent = new Container()
  const overlay = createCosmicConnections(
    parent,
    edges,
    new Map(nodes.map((node) => [node.id, node])),
  )
  const layer = parent.getChildByLabel('Connection accents')
  const hovered = layer?.getChildByLabel('Hovered connections')
  const selected = layer?.getChildByLabel('Selected connections')
  const pulses = layer?.getChildByLabel('Connection pulses')
  if (!(hovered instanceof Graphics) || !(selected instanceof Graphics) || !pulses) {
    throw new Error('Expected connection accents')
  }
  return { overlay, hovered, selected, pulses }
}

describe('cosmic connection accents', () => {
  it('lights only directly connected, matching edges and draws shared edges once for selection', () => {
    const { overlay, hovered, selected, pulses } = fixture(
      [node('a', 0), node('b', 60), node('c', 120), node('d', 180), node('e', 240)],
      [edge('a', 'b'), edge('b', 'c'), edge('a', 'd'), edge('c', 'e')],
    )
    const hoverPaths = vi.spyOn(hovered, 'lineTo')
    const selectionPaths = vi.spyOn(selected, 'lineTo')

    overlay.setMatchingIds(new Set(['a', 'b', 'c', 'e']))
    overlay.setTargets('b', 'a')
    expect(selectionPaths.mock.calls).toEqual([[60, 0]])
    expect(hoverPaths.mock.calls).toEqual([[120, 0]])
    expect(pulses.children).toHaveLength(2)

    overlay.setMatchingIds(new Set(['a', 'b', 'e']))
    overlay.draw(16, true)
    expect(hoverPaths).toHaveBeenCalledTimes(1)
    expect(pulses.children.filter((pulse) => pulse.visible)).toHaveLength(1)

    overlay.setTargets(undefined, undefined)
    overlay.draw(16, true)
    expect(pulses.visible).toBe(false)
  })

  it('travels in the authored direction and pulses a symmetric edge in place', () => {
    const { overlay, pulses } = fixture(
      [node('a', 0), node('b', 100), node('c', 120), node('d', 140), node('e', 160)],
      [
        edge('a', 'b'),
        edge('a', 'c', 'reverse'),
        edge('a', 'd', 'both'),
        edge('a', 'e', 'undirected'),
      ],
    )

    overlay.setTargets('a', undefined)
    overlay.draw(0, true)
    const previous = pulses.children.map((pulse) => pulse.x)
    overlay.draw(48, true)

    expect(pulses.children[0]?.x).toBeGreaterThan(previous[0]!)
    expect(pulses.children[1]?.x).toBeLessThan(previous[1]!)
    expect(pulses.children[2]?.x).toBeGreaterThan(previous[2]!)
    expect(pulses.children[3]?.x).toBeLessThan(previous[3]!)
    expect(pulses.children[4]?.x).toBe(80)
    expect(pulses.children[4]?.scale.x).toBeGreaterThan(0.7)
  })

  it('budgets pooled pulses for selected connections before hovered connections', () => {
    const nodes = [node('selected', 0), node('hovered', 0, 100)]
    const edges: AtlasSceneEdge[] = []
    for (let index = 0; index < 26; index++) {
      const selectedPeer = node('selected-' + index, index + 10)
      const hoveredPeer = node('hovered-' + index, index + 10, 100)
      nodes.push(selectedPeer, hoveredPeer)
      edges.push(edge('hovered', hoveredPeer.id), edge('selected', selectedPeer.id))
    }
    const { overlay, pulses } = fixture(nodes, edges)

    overlay.setTargets('hovered', 'selected')
    overlay.draw(16, true)
    const allocated = pulses.children.slice()
    expect(allocated).toHaveLength(24)
    expect(allocated.every((pulse) => pulse.y === 0)).toBe(true)

    overlay.setTargets('hovered', undefined)
    overlay.draw(16, true)
    expect(pulses.children).toEqual(allocated)
    expect(allocated.every((pulse) => pulse.y === 100)).toBe(true)
  })

  it('keeps the static emphasis in reduced motion without rebuilding geometry each frame', () => {
    const { overlay, hovered, pulses } = fixture([node('a', 0), node('b', 100)], [edge('a', 'b')])
    const drawStroke = vi.spyOn(hovered, 'stroke')

    overlay.setTargets('a', undefined)
    overlay.draw(16, true)
    expect(pulses.visible).toBe(true)
    overlay.draw(16, false)
    expect(pulses.visible).toBe(false)
    expect(drawStroke).toHaveBeenCalledTimes(1)

    overlay.draw(16, true)
    expect(pulses.visible).toBe(true)
    expect(drawStroke).toHaveBeenCalledTimes(1)
  })
})
