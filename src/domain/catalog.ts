import { isSymmetricRelationship } from './relationships.ts'
import type { Category, Relationship, Repository } from './types.ts'
import type { NormalizedCatalog } from './validateCatalog.ts'

export type CatalogRepository = Readonly<
  Omit<Repository, 'aliases' | 'tags' | 'secondaryCategoryIds'>
> & {
  readonly aliases: readonly string[]
  readonly tags: readonly string[]
  readonly secondaryCategoryIds: readonly string[]
}

export interface CatalogRelationshipEntry {
  readonly relationship: Readonly<Relationship>
  readonly otherRepositoryId: string
  readonly direction: 'incoming' | 'outgoing' | 'symmetric'
}

export interface CatalogProvenance {
  readonly owned: boolean
  readonly fork: boolean
  readonly external: boolean
  readonly starred: boolean
}

export interface Catalog {
  getRepository(id: string): CatalogRepository | undefined
  getCategory(id: string): Readonly<Category> | undefined
  getPrimaryCategoryMembers(categoryId: string): readonly CatalogRepository[]
  getCategoryMembers(categoryId: string): readonly CatalogRepository[]
  getRelationships(repositoryId: string): readonly CatalogRelationshipEntry[]
  getNeighbors(repositoryId: string): readonly string[]
  getProvenance(repositoryId: string): CatalogProvenance | undefined
}

const empty = Object.freeze([])

export function createCatalog(input: NormalizedCatalog): Readonly<Catalog> {
  const repositories = new Map<string, CatalogRepository>()
  const categories = new Map<string, Readonly<Category>>()
  const primaryMembers = new Map<string, CatalogRepository[]>()
  const allMembers = new Map<string, CatalogRepository[]>()
  const adjacency = new Map<string, CatalogRelationshipEntry[]>()
  const neighbors = new Map<string, readonly string[]>()
  const provenance = new Map<string, CatalogProvenance>()

  for (const category of input.categories) {
    categories.set(category.id, Object.freeze({ ...category }))
  }

  for (const repository of input.repositories) {
    const snapshot = Object.freeze({
      ...repository,
      aliases: Object.freeze([...repository.aliases]),
      tags: Object.freeze([...repository.tags]),
      secondaryCategoryIds: Object.freeze([...repository.secondaryCategoryIds]),
    })
    repositories.set(snapshot.id, snapshot)
    append(primaryMembers, snapshot.primaryCategoryId, snapshot)
    append(allMembers, snapshot.primaryCategoryId, snapshot)
    for (const categoryId of snapshot.secondaryCategoryIds) {
      append(allMembers, categoryId, snapshot)
    }
    provenance.set(
      snapshot.id,
      Object.freeze({
        owned: snapshot.origin === 'owned',
        fork: snapshot.origin === 'fork',
        external: snapshot.origin === 'external',
        starred: snapshot.starred,
      }),
    )
  }

  for (const relation of input.relationships) {
    const relationship = Object.freeze({ ...relation })
    const { source, target, type } = relationship
    const symmetric = isSymmetricRelationship(type)
    append(
      adjacency,
      source,
      Object.freeze({
        relationship,
        otherRepositoryId: target,
        direction: symmetric ? 'symmetric' : 'outgoing',
      }),
    )
    append(
      adjacency,
      target,
      Object.freeze({
        relationship,
        otherRepositoryId: source,
        direction: symmetric ? 'symmetric' : 'incoming',
      }),
    )
  }

  for (const [id, entries] of adjacency) {
    Object.freeze(entries)
    // Set iteration keeps each neighbor in first incident relationship order.
    neighbors.set(id, Object.freeze([...new Set(entries.map((entry) => entry.otherRepositoryId))]))
  }
  for (const members of primaryMembers.values()) Object.freeze(members)
  for (const members of allMembers.values()) Object.freeze(members)

  return Object.freeze<Catalog>({
    getRepository: (id) => repositories.get(id),
    getCategory: (id) => categories.get(id),
    getPrimaryCategoryMembers: (id) => primaryMembers.get(id) ?? empty,
    getCategoryMembers: (id) => allMembers.get(id) ?? empty,
    getRelationships: (id) => adjacency.get(id) ?? empty,
    getNeighbors: (id) => neighbors.get(id) ?? empty,
    getProvenance: (id) => provenance.get(id),
  })
}

function append<T>(index: Map<string, T[]>, id: string, value: T): void {
  const items = index.get(id)
  if (items) items.push(value)
  else index.set(id, [value])
}
