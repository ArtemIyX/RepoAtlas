import { createCatalog, type Catalog, type CatalogRepository } from '../domain/catalog'
import { parseGeneratedAtlas } from '../domain/generatedAtlas'
import { extendMapBounds, type MapNavigation } from '../domain/mapNavigation'
import { isSymmetricRelationship } from '../domain/relationships'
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

export interface AtlasSceneRegion {
  id: string
  label: string
  x: number
  y: number
  radius: number
  color: number
  bounds: Bounds
  memberIds: readonly string[]
}

export interface AtlasSceneEdge {
  source: string
  target: string
  direction: 'forward' | 'reverse' | 'both' | 'undirected'
}

export interface AtlasSceneData {
  bounds: Bounds
  nodes: readonly AtlasSceneNode[]
  regions: readonly AtlasSceneRegion[]
  edges: readonly AtlasSceneEdge[]
  navigation?: MapNavigation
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
      id: cluster.categoryId,
      ...cluster.center,
      radius: cluster.radius,
      label: category.name,
      color: parseInt(category.color.slice(1), 16),
      bounds: cluster.bounds,
      memberIds: catalog.getPrimaryCategoryMembers(cluster.categoryId).map(({ id }) => id),
    }
  })
  const edgesByPair = new Map<string, AtlasSceneEdge>()
  for (const { source, target, type } of atlas.relationships) {
    // IDs cannot contain a colon. Keep every relation in the catalog and draw one line per pair.
    const key = source < target ? `${source}:${target}` : `${target}:${source}`
    let edge = edgesByPair.get(key)
    if (!edge) {
      edge = { source, target, direction: 'undirected' }
      edgesByPair.set(key, edge)
    }
    if (isSymmetricRelationship(type)) continue

    const direction = edge.source === source ? 'forward' : 'reverse'
    if (edge.direction === 'undirected') edge.direction = direction
    else if (edge.direction !== direction) edge.direction = 'both'
  }
  const edges = [...edgesByPair.values()]

  return {
    title: atlas.config.title,
    catalog,
    repositories: Object.freeze(repositories),
    categories: Object.freeze(categories),
    scene: {
      bounds: extendMapBounds(atlas.layout.bounds, atlas.navigation?.routers ?? []),
      nodes,
      regions,
      edges,
      navigation: atlas.navigation,
    },
  }
}
