import type { Catalog, CatalogRepository } from './catalog'
import type { Category, RelationType } from './types'

interface RelatedRepository {
  readonly id: string
  readonly repository: CatalogRepository
  readonly label: string
  readonly description?: string
}

export interface RepositoryDetails {
  readonly repository: CatalogRepository
  readonly categories: readonly Readonly<Category>[]
  readonly relationships: readonly RelatedRepository[]
}

const relationshipLabels: Record<RelationType, { label: string; incoming?: string }> = {
  'depends-on': { label: 'Depends on', incoming: 'Used by' },
  'fork-of': { label: 'Fork of', incoming: 'Forked by' },
  'integrates-with': { label: 'Integrates with' },
  'alternative-to': { label: 'Alternative to' },
  'related-to': { label: 'Related to' },
  'example-of': { label: 'Example of', incoming: 'Shown in example' },
}

export function getRepositoryDetails(
  catalog: Readonly<Catalog>,
  id: string,
): RepositoryDetails | undefined {
  const repository = catalog.getRepository(id)
  if (!repository) return undefined

  const categories: Readonly<Category>[] = []
  for (const categoryId of [repository.primaryCategoryId, ...repository.secondaryCategoryIds]) {
    const category = catalog.getCategory(categoryId)
    if (category) categories.push(category)
  }

  const relationships: RelatedRepository[] = []
  for (const { relationship, otherRepositoryId, direction } of catalog.getRelationships(id)) {
    const related = catalog.getRepository(otherRepositoryId)
    if (!related) continue

    const labels = relationshipLabels[relationship.type]
    const label = direction === 'incoming' ? (labels.incoming ?? labels.label) : labels.label
    const description = relationship.description?.trim()
    relationships.push({
      id: relationship.id,
      repository: related,
      label,
      ...(description ? { description } : {}),
    })
  }

  return { repository, categories, relationships }
}
