import { describe, expect, it } from 'vitest'

import { createCatalogFixture } from '../../../scripts/catalog-fixtures.ts'
import config from '../../../data/atlas.config.json'
import categories from '../../../data/categories.json'
import relationships from '../../../data/relationships.json'
import repositories from '../../../data/repositories.json'
import { validateCatalog } from '../validateCatalog'

describe('catalog fixtures', () => {
  it('keeps the curated public catalog valid and complete', () => {
    const result = validateCatalog({
      'atlas.config.json': config,
      'categories.json': categories,
      'repositories.json': repositories,
      'relationships.json': relationships,
    })

    if (!result.ok) throw new Error(JSON.stringify(result.diagnostics))

    expect(result.catalog.repositories).toHaveLength(120)
    expect(result.catalog.categories).toHaveLength(6)
    expect(result.catalog.repositories.every(({ starred }) => starred)).toBe(true)
    expect(result.catalog.repositories.every(({ purpose }) => Boolean(purpose?.trim()))).toBe(true)
  })

  it.each([
    ['empty', 0, 0],
    ['singleton', 1, 0],
    ['small', 10, 12],
    ['disconnected', 12, 8],
    ['uneven', 100, 200],
    ['dense', 48, 800],
    ['benchmark', 1_000, 2_500],
  ] as const)('builds a repeatable, valid %s catalog', (profile, nodes, edges) => {
    const options = { profile, seed: 351 }
    const fixture = createCatalogFixture(options)
    expect(createCatalogFixture(options)).toEqual(fixture)
    expect(validateCatalog(fixture).ok).toBe(true)
    expect(fixture['repositories.json']).toHaveLength(nodes)
    expect(fixture['relationships.json']).toHaveLength(edges)
  })

  it('uses the seed for edge selection as well as recording it in the layout settings', () => {
    const first = createCatalogFixture({ profile: 'small', seed: 10 })
    const second = createCatalogFixture({ profile: 'small', seed: 11 })
    expect(first['atlas.config.json'].layout.seed).toBe(10)
    expect(second['relationships.json']).not.toEqual(first['relationships.json'])
  })

  it('leaves half of a disconnected catalog isolated', () => {
    const fixture = createCatalogFixture({ profile: 'disconnected' })
    const incidentIds = new Set(
      fixture['relationships.json'].flatMap(({ source, target }) => [source, target]),
    )

    expect(fixture['repositories.json'].slice(6).every(({ id }) => !incidentIds.has(id))).toBe(true)
  })

  it('concentrates 80 percent of an uneven catalog into the first category', () => {
    const fixture = createCatalogFixture({ profile: 'uneven' })

    expect(
      fixture['repositories.json'].filter(
        ({ primaryCategoryId }) => primaryCategoryId === fixture['categories.json'][0]!.id,
      ),
    ).toHaveLength(80)
  })

  it('rejects invalid fixture seeds', () => {
    expect(() => createCatalogFixture({ profile: 'small', seed: 1.5 })).toThrow(/integer/)
  })
})
