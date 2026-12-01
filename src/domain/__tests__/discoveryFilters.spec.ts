import { describe, expect, it } from 'vitest'

import { defaultDiscoveryFilters, filterRepositories } from '../discoveryFilters'
import type { DiscoveryFilters } from '../discoveryFilters'
import type { Repository } from '../types'

function repository(id: string, extra: Partial<Repository> = {}): Repository {
  return {
    id,
    owner: 'discovery-fixture',
    name: id,
    url: `https://github.com/discovery-fixture/${id}`,
    description: '',
    aliases: [],
    tags: [],
    primaryCategoryId: 'tooling',
    secondaryCategoryIds: [],
    origin: 'external',
    starred: false,
    featured: false,
    archived: false,
    ...extra,
  }
}

const fork = repository('fork', {
  origin: 'fork',
  secondaryCategoryIds: ['frameworks'],
  tags: ['Dev Server', 'Café'],
})
const owned = repository('owned', {
  origin: 'owned',
  primaryCategoryId: 'frameworks',
  tags: ['Dev Server', 'Café'],
})
const starred = repository('starred', {
  starred: true,
  tags: ['Dev Server'],
})
const archived = repository('archived', {
  archived: true,
  primaryCategoryId: 'tutorials',
  tags: ['Dev Server'],
})

const catalog = [fork, owned, starred, archived]
const rankedIds = ['starred', 'archived', 'owned', 'fork']

function filter(overrides: Partial<DiscoveryFilters> = {}, ids: readonly string[] = rankedIds) {
  return filterRepositories(catalog, ids, { ...defaultDiscoveryFilters, ...overrides })
}

describe('filterRepositories', () => {
  it('keeps search rank and excludes archives from matches by default', () => {
    const result = filter()
    expect(result.repositories).toEqual([starred, owned, fork])
    expect(result.matchingIds).toEqual(new Set(['starred', 'owned', 'fork']))
    expect(result.matched).toBe(3)
    expect(result.total).toBe(4)
    expect(result.categoryCounts.get('tutorials')).toEqual({ matched: 0, total: 1 })
    expect(filter({ includeArchived: true }).repositories).toEqual([starred, archived, owned, fork])
  })

  it('accepts any category selected and includes secondary memberships', () => {
    expect(filter({ categoryIds: ['frameworks'] }).repositories).toEqual([owned, fork])
    expect(
      filter({ categoryIds: ['frameworks', 'tutorials'], includeArchived: true }).repositories,
    ).toEqual([archived, owned, fork])
  })

  it('accepts any selected provenance flag and treats starred as independent', () => {
    expect(filter({ provenance: ['starred', 'fork'] }).repositories).toEqual([starred, fork])
    expect(filter({ provenance: ['external'] }).repositories).toEqual([starred])
    expect(filter({ provenance: ['starred', 'owned'] }).repositories).toEqual([starred, owned])
  })

  it('requires all tags and normalizes tag spelling across repositories', () => {
    expect(filter({ tags: ['dev server', ' CAFE\u0301 '] }).repositories).toEqual([owned, fork])
  })

  it('intersects search candidates, categories, provenance, tags, and archives', () => {
    const filters = {
      categoryIds: ['frameworks', 'tutorials'],
      provenance: ['fork', 'external'],
      tags: ['Dev Server'],
    } satisfies Partial<DiscoveryFilters>

    expect(filter(filters, ['owned', 'archived', 'fork']).repositories).toEqual([fork])
    expect(
      filter({ ...filters, includeArchived: true }, ['owned', 'archived']).repositories,
    ).toEqual([archived])
  })

  it('counts unique IDs globally and in each category', () => {
    const overlapping = repository('overlap', { secondaryCategoryIds: ['tooling', 'frameworks'] })
    const result = filterRepositories(
      [...catalog, overlapping, overlapping],
      ['overlap', 'overlap', 'unknown', 'fork'],
      defaultDiscoveryFilters,
    )

    expect(result.repositories).toEqual([overlapping, fork])
    expect(result.matched).toBe(2)
    expect(result.total).toBe(5)
    expect(result.categoryCounts.get('tooling')).toEqual({ matched: 2, total: 3 })
    expect(result.categoryCounts.get('frameworks')).toEqual({ matched: 2, total: 3 })
  })

  it('returns zero matches with full totals when search finds no candidates', () => {
    const result = filter({}, [])
    expect(result.repositories).toEqual([])
    expect(result.matchingIds.size).toBe(0)
    expect(result.matched).toBe(0)
    expect(result.total).toBe(4)
    expect(result.categoryCounts.get('frameworks')).toEqual({ matched: 0, total: 2 })
  })
})
