import { describe, expect, it } from 'vitest'

import config from '../../../data/atlas.config.json'
import categories from '../../../data/categories.json'
import relationships from '../../../data/relationships.json'
import repositories from '../../../data/repositories.json'
import { createCatalogFixture } from '../../../scripts/catalog-fixtures.ts'
import { createCatalog } from '../catalog'
import type { Relationship } from '../types'
import { validateCatalog } from '../validateCatalog'
import type { CatalogInput } from '../validateCatalog'

const fixture = createCatalogFixture({ profile: 'small' })
const [example] = fixture['repositories.json']
const [firstCategory, secondCategory] = fixture['categories.json']
if (!example || !firstCategory || !secondCategory)
  throw new Error('Expected catalog fixture records')

const frameworks = { ...firstCategory, id: 'frameworks' }
const tooling = { ...secondCategory, id: 'tooling' }
const vue = {
  ...example,
  id: 'vue',
  name: 'vue',
  url: 'https://github.com/repoatlas-fixture/vue',
  primaryCategoryId: frameworks.id,
}
const vite = {
  ...example,
  id: 'vite',
  name: 'vite',
  url: 'https://github.com/repoatlas-fixture/vite',
  primaryCategoryId: tooling.id,
  starred: false,
}

const authored = {
  'atlas.config.json': config,
  'categories.json': categories,
  'repositories.json': repositories,
  'relationships.json': relationships,
}

function validated(input: CatalogInput = authored) {
  const result = validateCatalog(input)
  if (!result.ok) throw new Error(JSON.stringify(result.diagnostics))
  return result.catalog
}

const mixedRelationships: Relationship[] = [
  { id: 'alternative', source: 'other', target: 'vue', type: 'alternative-to' },
  { id: 'depends', source: 'vite', target: 'vue', type: 'depends-on' },
  { id: 'fork', source: 'vue', target: 'vite', type: 'fork-of' },
  { id: 'example', source: 'vue', target: 'vite', type: 'example-of' },
  { id: 'related', source: 'vue', target: 'vite', type: 'related-to' },
  { id: 'integration', source: 'vite', target: 'vue', type: 'integrates-with' },
  { id: 'reverse-depends', source: 'vue', target: 'vite', type: 'depends-on' },
]

function mixedInput() {
  return validated({
    'atlas.config.json': fixture['atlas.config.json'],
    'categories.json': [frameworks, tooling, { ...frameworks, id: 'empty' }],
    'repositories.json': [
      { ...vite, secondaryCategoryIds: ['frameworks'] },
      { ...vue, origin: 'owned', starred: true },
      {
        ...vue,
        id: 'isolated',
        name: 'isolated',
        url: 'https://github.com/repoatlas-fixture/isolated',
        origin: 'fork',
        starred: true,
      },
      { ...vue, id: 'other', name: 'other', url: 'https://github.com/repoatlas-fixture/other' },
    ],
    'relationships.json': mixedRelationships,
  })
}

describe('createCatalog', () => {
  it('looks up repositories, categories, and relationships in the committed catalog', () => {
    const input = validated()
    const catalog = createCatalog(input)

    for (const repository of input.repositories) {
      expect(catalog.getRepository(repository.id)).toEqual(repository)
      expect(catalog.getPrimaryCategoryMembers(repository.primaryCategoryId)).toContainEqual(
        repository,
      )
    }
    for (const category of input.categories) {
      expect(catalog.getCategory(category.id)).toEqual(category)
    }
    for (const relationship of input.relationships) {
      expect(catalog.getRelationships(relationship.source)).toContainEqual(
        expect.objectContaining({ relationship, otherRepositoryId: relationship.target }),
      )
      expect(catalog.getNeighbors(relationship.source)).toContain(relationship.target)
      expect(catalog.getNeighbors(relationship.target)).toContain(relationship.source)
    }
  })

  it('returns primary and all category members in repository order', () => {
    const catalog = createCatalog(mixedInput())

    expect(catalog.getPrimaryCategoryMembers('frameworks').map(({ id }) => id)).toEqual([
      'vue',
      'isolated',
      'other',
    ])
    expect(catalog.getCategoryMembers('frameworks').map(({ id }) => id)).toEqual([
      'vite',
      'vue',
      'isolated',
      'other',
    ])
    expect(catalog.getCategoryMembers('tooling').map(({ id }) => id)).toEqual(['vite'])
    expect(catalog.getCategoryMembers('frameworks')[0]).toBe(catalog.getRepository('vite'))
  })

  it('preserves all relationship directions and authored order at both endpoints', () => {
    const catalog = createCatalog(mixedInput())
    const entries = (id: string) =>
      catalog
        .getRelationships(id)
        .map(({ relationship, otherRepositoryId, direction }) => [
          relationship.id,
          otherRepositoryId,
          direction,
        ])

    expect(entries('vue')).toEqual([
      ['alternative', 'other', 'symmetric'],
      ['depends', 'vite', 'incoming'],
      ['fork', 'vite', 'outgoing'],
      ['example', 'vite', 'outgoing'],
      ['related', 'vite', 'symmetric'],
      ['integration', 'vite', 'symmetric'],
      ['reverse-depends', 'vite', 'outgoing'],
    ])
    expect(entries('vite')).toEqual([
      ['depends', 'vue', 'outgoing'],
      ['fork', 'vue', 'incoming'],
      ['example', 'vue', 'incoming'],
      ['related', 'vue', 'symmetric'],
      ['integration', 'vue', 'symmetric'],
      ['reverse-depends', 'vue', 'incoming'],
    ])
    expect(entries('other')).toEqual([['alternative', 'vue', 'symmetric']])
  })

  it('returns unique neighbors in first incident authored relationship order', () => {
    const catalog = createCatalog(mixedInput())

    expect(catalog.getNeighbors('vue')).toEqual(['other', 'vite'])
    expect(catalog.getNeighbors('vite')).toEqual(['vue'])
    expect(catalog.getNeighbors('other')).toEqual(['vue'])
  })

  it('derives provenance from origin and starred status independently', () => {
    const catalog = createCatalog(mixedInput())

    expect(catalog.getProvenance('vue')).toEqual({
      owned: true,
      fork: false,
      external: false,
      starred: true,
    })
    expect(catalog.getProvenance('isolated')).toEqual({
      owned: false,
      fork: true,
      external: false,
      starred: true,
    })
    expect(catalog.getProvenance('vite')).toEqual({
      owned: false,
      fork: false,
      external: true,
      starred: false,
    })
  })

  it('returns empty collections for missing, empty, and isolated records', () => {
    const catalog = createCatalog(mixedInput())

    expect(catalog.getRepository('missing')).toBeUndefined()
    expect(catalog.getCategory('missing')).toBeUndefined()
    expect(catalog.getProvenance('missing')).toBeUndefined()
    expect(catalog.getPrimaryCategoryMembers('missing')).toEqual([])
    expect(catalog.getPrimaryCategoryMembers('empty')).toEqual([])
    expect(catalog.getCategoryMembers('missing')).toEqual([])
    expect(catalog.getCategoryMembers('empty')).toEqual([])
    expect(catalog.getRelationships('missing')).toEqual([])
    expect(catalog.getRelationships('isolated')).toEqual([])
    expect(catalog.getNeighbors('missing')).toEqual([])
    expect(catalog.getNeighbors('isolated')).toEqual([])
  })

  it('retains the indexed snapshot when validated input records and arrays change', () => {
    const input = mixedInput()
    const catalog = createCatalog(input)
    const [repository] = input.repositories
    const [category] = input.categories
    const [relationship] = input.relationships
    if (!repository || !category || !relationship) throw new Error('Expected mixed catalog records')
    const originalAliases = [...repository.aliases]
    const originalTags = [...repository.tags]

    repository.id = 'changed'
    repository.primaryCategoryId = 'empty'
    repository.secondaryCategoryIds.length = 0
    repository.aliases.push('new alias')
    repository.tags.push('new tag')
    repository.origin = 'fork'
    repository.starred = true
    category.id = 'changed'
    relationship.source = 'changed'
    input.repositories.length = 0
    input.categories.length = 0
    input.relationships.length = 0

    expect(catalog.getRepository('vite')).toMatchObject({
      id: 'vite',
      primaryCategoryId: 'tooling',
      secondaryCategoryIds: ['frameworks'],
      aliases: originalAliases,
      tags: originalTags,
    })
    expect(catalog.getRepository('changed')).toBeUndefined()
    expect(catalog.getCategory('frameworks')?.id).toBe('frameworks')
    expect(catalog.getCategoryMembers('frameworks')[0]?.id).toBe('vite')
    expect(catalog.getPrimaryCategoryMembers('tooling')[0]?.id).toBe('vite')
    expect(catalog.getRelationships('vue')[0]?.relationship.source).toBe('other')
    expect(catalog.getNeighbors('vue')).toEqual(['other', 'vite'])
    expect(catalog.getProvenance('vite')).toMatchObject({
      external: true,
      fork: false,
      starred: false,
    })
  })

  it('protects returned records, nested arrays, entries, lists, and flags at runtime', () => {
    const catalog = createCatalog(mixedInput())
    const repository = catalog.getRepository('vite')!
    const category = catalog.getCategory('frameworks')!
    const relationships = catalog.getRelationships('vue')
    const entry = relationships[0]!
    const members = catalog.getCategoryMembers('frameworks')
    const primaryMembers = catalog.getPrimaryCategoryMembers('frameworks')
    const provenance = catalog.getProvenance('vue')!
    const neighbors = catalog.getNeighbors('vue')

    expect(Reflect.set(catalog, 'getRepository', () => undefined)).toBe(false)
    expect(Reflect.set(repository, 'id', 'changed')).toBe(false)
    expect(Reflect.set(repository.aliases, 0, 'changed')).toBe(false)
    expect(Reflect.set(repository.tags, 0, 'changed')).toBe(false)
    expect(Reflect.set(repository.secondaryCategoryIds, 0, 'changed')).toBe(false)
    expect(Reflect.set(category, 'id', 'changed')).toBe(false)
    expect(Reflect.set(members, 0, undefined)).toBe(false)
    expect(Reflect.set(primaryMembers, 0, undefined)).toBe(false)
    expect(Reflect.set(relationships, 0, undefined)).toBe(false)
    expect(Reflect.set(entry, 'otherRepositoryId', 'changed')).toBe(false)
    expect(Reflect.set(entry.relationship, 'source', 'changed')).toBe(false)
    expect(Reflect.set(provenance, 'starred', false)).toBe(false)
    expect(Reflect.set(neighbors, 0, 'changed')).toBe(false)
    expect(Reflect.set(catalog.getCategoryMembers('empty'), 0, repository)).toBe(false)
    expect(Reflect.set(catalog.getRelationships('missing'), 0, entry)).toBe(false)

    expect(catalog.getRepository('vite')?.id).toBe('vite')
    expect(catalog.getRepository('vite')?.secondaryCategoryIds).toEqual(['frameworks'])
    expect(catalog.getCategory('frameworks')?.id).toBe('frameworks')
    expect(catalog.getCategoryMembers('frameworks')[0]?.id).toBe('vite')
    expect(catalog.getPrimaryCategoryMembers('frameworks')[0]?.id).toBe('vue')
    expect(catalog.getRelationships('vue')[0]).toBe(entry)
    expect(catalog.getRelationships('other')[0]?.relationship).toBe(entry.relationship)
    expect(catalog.getNeighbors('vue')).toEqual(['other', 'vite'])
    expect(catalog.getProvenance('vue')?.starred).toBe(true)
  })
})
