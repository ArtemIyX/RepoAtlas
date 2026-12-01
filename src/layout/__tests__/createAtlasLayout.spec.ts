import { describe, expect, it } from 'vitest'
import type { NormalizedCatalog } from '../../domain/validateCatalog.ts'
import { createAtlasLayout } from '../createAtlasLayout.ts'
import { LAYOUT_PRECISION } from '../geometry.ts'
import { assertAtlasLayout } from '../layoutSchema.ts'

function catalogWith(counts: readonly number[]): NormalizedCatalog {
  const categories = counts.map((_, index) => ({
    id: `category-${index}`,
    name: `Category ${index}`,
    color: '#667799',
    order: index,
  }))
  const repositories = counts.flatMap((count, category) =>
    Array.from({ length: count }, (_, index) => {
      const id = `repo-${category}-${String(index).padStart(4, '0')}`
      return {
        id,
        owner: 'demo',
        name: id,
        url: `https://github.com/demo/${id}`,
        description: 'Layout test repository',
        aliases: [],
        tags: [],
        primaryCategoryId: `category-${category}`,
        secondaryCategoryIds: [],
        origin: 'external' as const,
        starred: false,
        featured: false,
        archived: false,
      }
    }),
  )
  return {
    config: {
      schemaVersion: 1,
      title: 'Layout test',
      subtitle: 'Deterministic fixture',
      theme: 'dark',
      layout: {
        algorithmVersion: 1,
        seed: -123456,
        nodeSpacing: 64,
        clusterSpacing: 96,
        ticks: 64,
      },
    },
    categories,
    repositories,
    relationships: [],
  }
}

describe('createAtlasLayout', () => {
  it('handles empty and singleton catalogs with positive minimum atlas bounds', () => {
    const empty = createAtlasLayout(catalogWith([0, 0]))
    expect(empty.nodes).toEqual([])
    expect(empty.clusters).toEqual([])
    expect(empty.bounds.maxX).toBeGreaterThan(empty.bounds.minX)
    expect(empty.bounds.maxY).toBeGreaterThan(empty.bounds.minY)

    const singleton = createAtlasLayout(catalogWith([0, 1, 0]))
    expect(singleton.clusters).toHaveLength(1)
    expect(singleton.nodes).toHaveLength(1)
    const cluster = singleton.clusters[0]!
    expect(singleton.nodes[0]).toMatchObject({ ...cluster.center, id: 'repo-1-0000' })
    expect(singleton.bounds.maxX - singleton.bounds.minX).toBeGreaterThan(2 * cluster.radius)
    expect(singleton.bounds.maxY - singleton.bounds.minY).toBeGreaterThan(2 * cluster.radius)
  })

  it('preserves one layout position per repository, including disconnected and secondary members', () => {
    const catalog = catalogWith([6, 3, 0])
    catalog.repositories[0]!.secondaryCategoryIds = ['category-1', 'category-2']
    catalog.relationships = [
      { id: 'local', source: 'repo-0-0000', target: 'repo-0-0001', type: 'related-to' },
      { id: 'cross', source: 'repo-0-0000', target: 'repo-1-0000', type: 'depends-on' },
    ]
    const snapshot = structuredClone(catalog)
    const layout = createAtlasLayout(catalog)

    expect(catalog).toEqual(snapshot)
    expect(layout.nodes.map(({ id }) => id)).toEqual(catalog.repositories.map(({ id }) => id))
    expect(layout.clusters.map(({ categoryId }) => categoryId)).toEqual([
      'category-0',
      'category-1',
    ])
    expect(() => assertAtlasLayout(catalog, layout)).not.toThrow()
    for (const { x, y } of layout.nodes) {
      expect(x).toBeGreaterThan(0)
      expect(y).toBeGreaterThan(0)
      expect(x * LAYOUT_PRECISION).toBeCloseTo(Math.round(x * LAYOUT_PRECISION), 7)
      expect(y * LAYOUT_PRECISION).toBeCloseTo(Math.round(y * LAYOUT_PRECISION), 7)
    }
  })

  it('sorts category order with an ID tie-break and ignores authored array order', () => {
    const catalog = catalogWith([5, 6, 5])
    catalog.categories[0]!.order = 2
    catalog.categories[2]!.order = 1
    catalog.relationships = [
      {
        id: 'z-link',
        source: 'repo-0-0000',
        target: 'repo-0-0001',
        type: 'related-to',
        weight: 0.3,
      },
      {
        id: 'a-link',
        source: 'repo-0-0002',
        target: 'repo-0-0004',
        type: 'related-to',
        weight: 0.7,
      },
    ]
    const first = createAtlasLayout(catalog)
    expect(first.clusters.map(({ categoryId }) => categoryId)).toEqual([
      'category-1',
      'category-2',
      'category-0',
    ])
    const shuffled = structuredClone(catalog)
    shuffled.categories.reverse()
    shuffled.repositories.reverse()
    shuffled.relationships.reverse()
    expect(JSON.stringify(createAtlasLayout(shuffled))).toBe(JSON.stringify(first))
  })

  it('does not move any coordinates after metadata-only edits', () => {
    const catalog = catalogWith([7, 4])
    const baseline = createAtlasLayout(catalog)
    catalog.config.title = 'New title'
    catalog.repositories[0] = {
      ...catalog.repositories[0]!,
      name: 'new-name',
      url: 'https://github.com/demo/new-name',
      description: 'New description',
      purpose: 'New purpose',
      notes: 'New notes',
      tags: ['changed'],
      aliases: ['changed'],
      secondaryCategoryIds: ['category-1'],
      starred: true,
      featured: true,
    }
    catalog.categories[0]!.name = 'Renamed category'
    catalog.categories[0]!.color = '#123456'

    expect(createAtlasLayout(catalog)).toEqual(baseline)
  })

  it('packs a skewed 1,000-repository fixture without clipped or overlapping glyphs', () => {
    const catalog = catalogWith([925, 50, 20, 5, 0])
    catalog.config.layout.ticks = 36
    const layout = createAtlasLayout(catalog)
    expect(layout.nodes).toHaveLength(1000)
    expect(layout.clusters).toHaveLength(4)
    expect(() => assertAtlasLayout(catalog, layout)).not.toThrow()
  })
})

describe('assertAtlasLayout', () => {
  it('rejects missing, duplicate, and nonfinite positions with actionable errors', () => {
    const catalog = catalogWith([2])
    const layout = createAtlasLayout(catalog)
    const first = layout.nodes[0]!
    expect(() => assertAtlasLayout(catalog, { ...layout, nodes: [first] })).toThrow(
      'Missing layout node "repo-0-0001"',
    )
    expect(() => assertAtlasLayout(catalog, { ...layout, nodes: [first, first] })).toThrow(
      'Duplicate layout node "repo-0-0000"',
    )
    expect(() =>
      assertAtlasLayout(catalog, {
        ...layout,
        nodes: [{ ...first, x: Infinity }, layout.nodes[1]!],
      }),
    ).toThrow('nodes[0].x')
  })

  it('rejects overlapping glyphs, nodes outside their primary cluster, and clipped bounds', () => {
    const catalog = catalogWith([2, 1])
    const layout = createAtlasLayout(catalog)
    const [first, second, third] = layout.nodes
    expect(() =>
      assertAtlasLayout(catalog, {
        ...layout,
        nodes: [first!, { ...second!, x: first!.x, y: first!.y }, third!],
      }),
    ).toThrow('Layout nodes "repo-0-0000" and "repo-0-0001" overlap')
    expect(() =>
      assertAtlasLayout(catalog, {
        ...layout,
        nodes: [{ ...first!, x: third!.x, y: third!.y }, second!, third!],
      }),
    ).toThrow('exceeds its primary cluster "category-0"')
    expect(() =>
      assertAtlasLayout(catalog, { ...layout, bounds: { ...layout.bounds, maxX: 1 } }),
    ).toThrow('exceeds atlas bounds')
  })

  it('rejects overlapping category footprints and bounds with infinite extents', () => {
    const catalog = catalogWith([1, 1])
    const layout = createAtlasLayout(catalog)
    const [first, second] = layout.clusters
    const radius = second!.radius
    const center = { x: first!.center.x + 1.5 * radius, y: first!.center.y }
    const bounds = {
      minX: center.x - radius,
      minY: center.y - radius,
      maxX: center.x + radius,
      maxY: center.y + radius,
    }

    expect(() =>
      assertAtlasLayout(catalog, {
        ...layout,
        clusters: [first!, { ...second!, center, bounds }],
        nodes: [layout.nodes[0]!, { ...layout.nodes[1]!, ...center }],
      }),
    ).toThrow('Layout clusters "category-0" and "category-1" overlap')
    expect(() =>
      assertAtlasLayout(catalog, {
        ...layout,
        bounds: { ...layout.bounds, minX: -Number.MAX_VALUE, maxX: Number.MAX_VALUE },
      }),
    ).toThrow('Layout bounds must have finite, positive width and height')
  })
})
