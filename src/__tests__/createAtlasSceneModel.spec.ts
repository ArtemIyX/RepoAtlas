import { describe, expect, it } from 'vitest'
import { createAtlasSceneModel } from '../atlas/createAtlasSceneModel'
import type { Repository } from '../domain/types'

const layoutConfig = {
  algorithmVersion: 1,
  seed: 1,
  nodeSpacing: 40,
  clusterSpacing: 40,
  ticks: 20,
}
const bounds = { minX: -50, minY: -50, maxX: 160, maxY: 50 }
const metadata = {
  description: '',
  aliases: [],
  tags: [],
  secondaryCategoryIds: [],
  featured: false,
  archived: false,
}
const vue: Repository = {
  ...metadata,
  id: 'vue',
  owner: 'vuejs',
  name: 'core',
  url: 'https://github.com/vuejs/core',
  origin: 'fork',
  starred: true,
  primaryCategoryId: 'frameworks',
}
const vite: Repository = {
  ...metadata,
  id: 'vite',
  owner: 'vitejs',
  name: 'vite',
  url: 'https://github.com/vitejs/vite',
  origin: 'external',
  starred: false,
  primaryCategoryId: 'tooling',
}

function fixture() {
  return {
    schemaVersion: 1,
    catalogHash: 'a'.repeat(64),
    layoutAlgorithmVersion: 1,
    config: {
      schemaVersion: 1,
      title: 'Test atlas',
      subtitle: '',
      theme: 'dark',
      layout: layoutConfig,
    },
    categories: [
      { id: 'frameworks', name: 'Frameworks', order: 0, color: '#34D399' },
      { id: 'tooling', name: 'Tooling', order: 1, color: '#60A5FA' },
    ],
    repositories: [vue, vite],
    relationships: [
      { id: 'related', source: 'vite', target: 'vue', type: 'related-to' },
      { id: 'integration', source: 'vue', target: 'vite', type: 'integrates-with' },
    ],
    layout: {
      bounds,
      nodes: [
        { id: 'vite', x: 110, y: 0, radius: 8 },
        { id: 'vue', x: 0, y: 0, radius: 8 },
      ],
      clusters: [
        {
          categoryId: 'frameworks',
          center: { x: 0, y: 0 },
          radius: 40,
          bounds: { minX: -40, minY: -40, maxX: 40, maxY: 40 },
        },
        {
          categoryId: 'tooling',
          center: { x: 110, y: 0 },
          radius: 40,
          bounds: { minX: 70, minY: -40, maxX: 150, maxY: 40 },
        },
      ],
    },
  }
}

describe('generated atlas scene adapter', () => {
  it('maps stable IDs, category colors, labels, and provenance to generated positions', () => {
    const { title, scene, catalog } = createAtlasSceneModel(fixture())

    expect(title).toBe('Test atlas')
    expect(scene.bounds).toEqual(bounds)
    expect(scene.nodes.find(({ id }) => id === 'vue')).toEqual({
      id: 'vue',
      label: 'vuejs/core',
      x: 0,
      y: 0,
      radius: 8,
      color: 0x34d399,
      origin: 'fork',
      starred: true,
    })
    expect(scene.nodes.find(({ id }) => id === 'vite')?.x).toBe(110)
    expect(scene.regions.map(({ label }) => label)).toEqual(['Frameworks', 'Tooling'])
    expect(catalog.getRepository('vite')?.url).toBe('https://github.com/vitejs/vite')
  })

  it('renders only one line for a pair while the catalog retains distinct relations', () => {
    const { scene, catalog } = createAtlasSceneModel(fixture())

    expect(scene.edges).toEqual([{ source: 'vite', target: 'vue', direction: 'undirected' }])
    expect(catalog.getRelationships('vue')).toHaveLength(2)
  })

  it('uses cluster bounds and includes only physically placed primary members', () => {
    const input = fixture()
    input.repositories = [{ ...vue, secondaryCategoryIds: ['tooling'], archived: true }, vite]

    const { scene, catalog } = createAtlasSceneModel(input)

    expect(scene.regions.map(({ id, bounds, memberIds }) => ({ id, bounds, memberIds }))).toEqual([
      { id: 'frameworks', bounds: input.layout.clusters[0]?.bounds, memberIds: ['vue'] },
      { id: 'tooling', bounds: input.layout.clusters[1]?.bounds, memberIds: ['vite'] },
    ])
    expect(catalog.getCategoryMembers('tooling').map(({ id }) => id)).toEqual(['vue', 'vite'])
  })

  it('keeps the first pair orientation while resolving actual authored directions', () => {
    const input = fixture()
    const forward = { id: 'builds-with', source: 'vite', target: 'vue', type: 'depends-on' }
    const reverse = { id: 'uses', source: 'vue', target: 'vite', type: 'depends-on' }

    expect(createAtlasSceneModel({ ...input, relationships: [forward] }).scene.edges).toEqual([
      { source: 'vite', target: 'vue', direction: 'forward' },
    ])
    expect(
      createAtlasSceneModel({ ...input, relationships: [...input.relationships, reverse] }).scene
        .edges,
    ).toEqual([{ source: 'vite', target: 'vue', direction: 'reverse' }])
    expect(
      createAtlasSceneModel({ ...input, relationships: [forward, reverse, ...input.relationships] })
        .scene.edges,
    ).toEqual([{ source: 'vite', target: 'vue', direction: 'both' }])
  })

  it('rejects an incomplete layout and unsafe repository destinations', () => {
    const missingPosition = fixture()
    missingPosition.layout.nodes.pop()
    expect(() => createAtlasSceneModel(missingPosition)).toThrow()
    expect(() =>
      createAtlasSceneModel({
        ...fixture(),
        repositories: [{ ...vue, url: 'https://example.com/vuejs/core' }, vite],
      }),
    ).toThrow()
  })

  it('accepts a catalog with no repositories', () => {
    const { scene } = createAtlasSceneModel({
      ...fixture(),
      repositories: [],
      relationships: [],
      layout: { bounds, nodes: [], clusters: [] },
    })

    expect(scene.nodes).toEqual([])
    expect(scene.regions).toEqual([])
    expect(scene.edges).toEqual([])
  })
})
