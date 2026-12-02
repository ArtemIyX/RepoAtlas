import { z } from 'zod'
import type { NormalizedCatalog } from '../domain/validateCatalog.ts'
import { findOverlappingCircles, LAYOUT_TOLERANCE } from './geometry.ts'
import { regionStarClearance } from './regionStarGeometry.ts'

export const boundsSchema = z
  .strictObject({
    minX: z.number(),
    minY: z.number(),
    maxX: z.number(),
    maxY: z.number(),
  })
  .refine(({ minX, minY, maxX, maxY }) => {
    const width = maxX - minX
    const height = maxY - minY
    return Number.isFinite(width) && width > 0 && Number.isFinite(height) && height > 0
  }, 'Layout bounds must have finite, positive width and height')

export const layoutSchema = z.strictObject({
  bounds: boundsSchema,
  nodes: z.array(
    z.strictObject({
      id: z.string().min(1),
      x: z.number(),
      y: z.number(),
      radius: z.number().positive(),
    }),
  ),
  clusters: z.array(
    z.strictObject({
      categoryId: z.string().min(1),
      center: z.strictObject({ x: z.number(), y: z.number() }),
      radius: z.number().positive(),
      bounds: boundsSchema,
    }),
  ),
})

export type Bounds = z.infer<typeof boundsSchema>
export type AtlasLayout = z.infer<typeof layoutSchema>
type LayoutCluster = AtlasLayout['clusters'][number]

function containsBounds(outer: Bounds, inner: Bounds): boolean {
  return (
    inner.minX >= outer.minX - LAYOUT_TOLERANCE &&
    inner.minY >= outer.minY - LAYOUT_TOLERANCE &&
    inner.maxX <= outer.maxX + LAYOUT_TOLERANCE &&
    inner.maxY <= outer.maxY + LAYOUT_TOLERANCE
  )
}

function circleBounds(x: number, y: number, radius: number): Bounds {
  return { minX: x - radius, minY: y - radius, maxX: x + radius, maxY: y + radius }
}

export function assertAtlasLayout(catalog: NormalizedCatalog, layout: AtlasLayout): void {
  const checked = layoutSchema.safeParse(layout)
  if (!checked.success) {
    throw new Error(`Invalid atlas layout: ${z.prettifyError(checked.error)}`)
  }

  const repositories = new Map(catalog.repositories.map((repo) => [repo.id, repo]))
  const repositoryCounts = new Map<string, number>()
  for (const { primaryCategoryId } of catalog.repositories) {
    repositoryCounts.set(primaryCategoryId, (repositoryCounts.get(primaryCategoryId) ?? 0) + 1)
  }
  const clusters = new Map<string, LayoutCluster>()
  for (const cluster of layout.clusters) {
    const { categoryId, center, radius, bounds } = cluster
    if (!repositoryCounts.has(categoryId)) {
      throw new Error(`Unexpected layout cluster "${categoryId}"`)
    }
    if (clusters.has(categoryId)) throw new Error(`Duplicate layout cluster "${categoryId}"`)
    if (!containsBounds(layout.bounds, bounds)) {
      throw new Error(`Layout cluster "${categoryId}" exceeds atlas bounds`)
    }
    if (!containsBounds(bounds, circleBounds(center.x, center.y, radius))) {
      throw new Error(`Layout cluster "${categoryId}" exceeds its declared bounds`)
    }
    clusters.set(categoryId, cluster)
  }

  for (const categoryId of repositoryCounts.keys()) {
    if (!clusters.has(categoryId)) throw new Error(`Missing layout cluster "${categoryId}"`)
  }

  const positioned = new Set<string>()
  for (const node of layout.nodes) {
    const repository = repositories.get(node.id)
    if (!repository) throw new Error(`Unknown repository "${node.id}" in atlas layout`)
    if (positioned.has(node.id)) throw new Error(`Duplicate layout node "${node.id}"`)
    const cluster = clusters.get(repository.primaryCategoryId)
    if (!cluster) throw new Error(`Missing layout cluster "${repository.primaryCategoryId}"`)
    const distance = Math.hypot(node.x - cluster.center.x, node.y - cluster.center.y)
    if (distance + node.radius > cluster.radius + LAYOUT_TOLERANCE) {
      throw new Error(
        `Layout node "${node.id}" exceeds its primary cluster "${cluster.categoryId}"`,
      )
    }
    if (
      catalog.config.layout.algorithmVersion >= 2 &&
      distance - node.radius + LAYOUT_TOLERANCE <
        regionStarClearance(repositoryCounts.get(cluster.categoryId)!)
    ) {
      throw new Error(
        `Layout node "${node.id}" overlaps the reserved center of "${cluster.categoryId}"`,
      )
    }
    if (!containsBounds(layout.bounds, circleBounds(node.x, node.y, node.radius))) {
      throw new Error(`Layout node "${node.id}" exceeds atlas bounds`)
    }
    positioned.add(node.id)
  }

  for (const id of repositories.keys()) {
    if (!positioned.has(id)) throw new Error(`Missing layout node "${id}"`)
  }

  const overlappingNodes = findOverlappingCircles(layout.nodes)
  if (overlappingNodes) {
    const [first, second] = overlappingNodes
    throw new Error(`Layout nodes "${first.id}" and "${second.id}" overlap`)
  }
  const overlappingClusters = findOverlappingCircles(
    layout.clusters.map((cluster) => ({
      ...cluster.center,
      radius: cluster.radius,
      id: cluster.categoryId,
    })),
  )
  if (overlappingClusters) {
    const [first, second] = overlappingClusters
    throw new Error(`Layout clusters "${first.id}" and "${second.id}" overlap`)
  }
}
