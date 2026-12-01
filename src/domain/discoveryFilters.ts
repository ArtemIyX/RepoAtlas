import type { CatalogRepository } from './catalog'
import type { RepositoryOrigin } from './types'

export interface DiscoveryFilters {
  categoryIds: readonly string[]
  provenance: readonly (RepositoryOrigin | 'starred')[]
  tags: readonly string[]
  includeArchived: boolean
}

export const defaultDiscoveryFilters: Readonly<DiscoveryFilters> = Object.freeze({
  categoryIds: Object.freeze([]),
  provenance: Object.freeze([]),
  tags: Object.freeze([]),
  includeArchived: false,
})

interface DiscoveryCount {
  readonly matched: number
  readonly total: number
}

interface FilteredRepositories extends DiscoveryCount {
  readonly repositories: readonly CatalogRepository[]
  readonly matchingIds: ReadonlySet<string>
  readonly categoryCounts: ReadonlyMap<string, DiscoveryCount>
}

export function discoveryTagKey(tag: string): string {
  return tag.trim().toLowerCase().normalize('NFC')
}

// Candidates come from search in rank order. Totals describe the full catalog, including archives.
export function filterRepositories(
  repositories: readonly CatalogRepository[],
  rankedIds: readonly string[],
  filters: DiscoveryFilters,
): FilteredRepositories {
  const repositoryById = new Map(repositories.map((repository) => [repository.id, repository]))
  const categories = new Set(filters.categoryIds)
  const provenance = new Set(filters.provenance)
  const tags = filters.tags.map(discoveryTagKey)
  const results: CatalogRepository[] = []
  const matchingIds = new Set<string>()

  for (const id of rankedIds) {
    const repository = repositoryById.get(id)
    if (!repository || matchingIds.has(id)) continue
    if (!filters.includeArchived && repository.archived) continue
    if (
      categories.size > 0 &&
      !categories.has(repository.primaryCategoryId) &&
      !repository.secondaryCategoryIds.some((categoryId) => categories.has(categoryId))
    ) {
      continue
    }
    if (
      provenance.size > 0 &&
      !provenance.has(repository.origin) &&
      !(repository.starred && provenance.has('starred'))
    ) {
      continue
    }
    if (tags.length > 0) {
      const repositoryTags = new Set(repository.tags.map(discoveryTagKey))
      if (!tags.every((tag) => repositoryTags.has(tag))) continue
    }
    results.push(repository)
    matchingIds.add(id)
  }

  const categoryCounts = new Map<string, { matched: number; total: number }>()
  for (const repository of repositoryById.values()) {
    const membership = new Set([repository.primaryCategoryId, ...repository.secondaryCategoryIds])
    const matched = matchingIds.has(repository.id)
    for (const categoryId of membership) {
      const count = categoryCounts.get(categoryId) ?? { matched: 0, total: 0 }
      count.total++
      if (matched) count.matched++
      categoryCounts.set(categoryId, count)
    }
  }

  return {
    repositories: results,
    matchingIds,
    matched: results.length,
    total: repositoryById.size,
    categoryCounts,
  }
}
