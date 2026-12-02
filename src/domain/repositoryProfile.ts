import type { CatalogRepository } from './catalog'
import { discoveryTagKey } from './discoveryFilters'
import type { RepositoryContent } from './repositoryContentTypes'

export function repositoryProfile(repository: CatalogRepository, profile?: RepositoryContent) {
  const owner = profile?.owner ?? repository.owner
  const name = profile?.name ?? repository.name
  const seen = new Set<string>()
  const topics = (profile?.topics ?? [])
    .map((topic) => topic.trim())
    .filter((topic) => {
      const key = discoveryTagKey(topic)
      if (!key || seen.has(key)) return false
      seen.add(key)
      return true
    })
    .slice(0, 5)

  return {
    owner,
    name,
    slug: `${owner}/${name}`,
    url: profile?.url ?? repository.url,
    description:
      profile?.description?.trim() || repository.description.trim() || repository.purpose?.trim(),
    topics,
  }
}
