import { createCatalog, type Catalog, type CatalogRepository } from '../domain/catalog'
import { parseGeneratedAtlas } from '../domain/generatedAtlas'
import type { Category, RepositoryOrigin } from '../domain/types'
import type { Bounds } from '../layout/layoutSchema'

export interface AtlasSceneNode {
  id: string
  label: string
  x: number
  y: number
  radius: number
  color: number
  origin: RepositoryOrigin
  starred: boolean
}

interface AtlasSceneRegion {
  label: string
  x: number
  y: number
  radius: number
  color: number
}

export interface AtlasSceneData {
  bounds: Bounds
  nodes: readonly AtlasSceneNode[]
  regions: readonly AtlasSceneRegion[]
  edges: readonly { source: string; target: string }[]
}

interface AtlasSceneModel {
  title: string
  catalog: Readonly<Catalog>
  repositories: readonly CatalogRepository[]
  categories: readonly Readonly<Category>[]
  scene: AtlasSceneData
}

export function createAtlasSceneModel(raw: unknown): AtlasSceneModel {
  const atlas = parseGeneratedAtlas(raw)
  const catalog = createCatalog(atlas)
  const repositories: CatalogRepository[] = []
  const categories = atlas.categories.map(({ id }) => {
    const category = catalog.getCategory(id)
    if (!category) throw new Error('Unresolved atlas category: ' + id)
    return category
  })
  const nodes = atlas.layout.nodes.map((position): AtlasSceneNode => {
    const repo = catalog.getRepository(position.id)
    const category = repo && catalog.getCategory(repo.primaryCategoryId)
    if (!repo || !category) throw new Error('Unresolved atlas node: ' + position.id)
    repositories.push(repo)
    return {
      ...position,
      label: `${repo.owner}/${repo.name}`,
      color: parseInt(category.color.slice(1), 16),
      origin: repo.origin,
      starred: repo.starred,
    }
  })
  const regions = atlas.layout.clusters.map((cluster): AtlasSceneRegion => {
    const category = catalog.getCategory(cluster.categoryId)
    if (!category) throw new Error('Unresolved atlas category: ' + cluster.categoryId)
    return {
      ...cluster.center,
      radius: cluster.radius,
      label: category.name,
      color: parseInt(category.color.slice(1), 16),
    }
  })
  const seen = new Set<string>()
  const edges: { source: string; target: string }[] = []
  for (const { source, target } of atlas.relationships) {
    // IDs cannot contain a colon. Keep every relation in the catalog and draw one line per pair.
    const key = source < target ? `${source}:${target}` : `${target}:${source}`
    if (seen.has(key)) continue
    seen.add(key)
    edges.push({ source, target })
  }

  return {
    title: atlas.config.title,
    catalog,
    repositories: Object.freeze(repositories),
    categories: Object.freeze(categories),
    scene: { bounds: atlas.layout.bounds, nodes, regions, edges },
  }
}
