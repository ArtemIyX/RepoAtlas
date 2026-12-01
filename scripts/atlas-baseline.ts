import { createHash } from 'node:crypto'
import { z } from 'zod'
import type { NormalizedCatalog } from '../src/domain/validateCatalog.ts'
import { layoutSchema } from '../src/layout/layoutSchema.ts'
import type { AtlasLayout } from '../src/layout/layoutSchema.ts'

export const baselineSchema = z.strictObject({
  schemaVersion: z.literal(1),
  layoutAlgorithmVersion: z.int().positive(),
  layoutFingerprint: z.string().regex(/^[0-9a-f]{64}$/),
  layout: layoutSchema,
})

export type LayoutBaseline = z.infer<typeof baselineSchema>

function compareKey(left: string, right: string) {
  return left < right ? -1 : left > right ? 1 : 0
}

export function canonicalJson(value: unknown, indent?: number): string {
  return JSON.stringify(
    value,
    (_key, item: unknown) =>
      item !== null && typeof item === 'object' && !Array.isArray(item)
        ? Object.fromEntries(Object.entries(item).sort(([a], [b]) => compareKey(a, b)))
        : item,
    indent,
  )
}

function fingerprint(value: unknown): string {
  return createHash('sha256').update(canonicalJson(value)).digest('hex')
}

export function catalogFingerprint(catalog: NormalizedCatalog): string {
  return fingerprint(catalog)
}

export function layoutFingerprint(catalog: NormalizedCatalog): string {
  return fingerprint({
    settings: catalog.config.layout,
    categories: catalog.categories
      .map(({ id, order }) => ({ id, order }))
      .sort((a, b) => compareKey(a.id, b.id)),
    repositories: catalog.repositories
      .map(({ id, primaryCategoryId }) => ({ id, primaryCategoryId }))
      .sort((a, b) => compareKey(a.id, b.id)),
    relationships: catalog.relationships
      .map(({ id, source, target, type, weight }) => ({ id, source, target, type, weight }))
      .sort((a, b) => compareKey(a.id, b.id)),
  })
}

type Point = { id: string; x: number; y: number }

function displacement(previous: readonly Point[], next: readonly Point[]) {
  const byId = new Map(previous.map((point) => [point.id, point]))
  return next.flatMap((point) => {
    const before = byId.get(point.id)
    return before ? [{ x: point.x - before.x, y: point.y - before.y }] : []
  })
}

function median(values: readonly number[]) {
  const sorted = [...values].sort((a, b) => a - b)
  const middle = Math.floor(sorted.length / 2)
  const upper = sorted[middle]
  if (upper === undefined) return 0
  return sorted.length % 2 ? upper : ((sorted[middle - 1] ?? upper) + upper) / 2
}

function clusterCenters(layout?: AtlasLayout): Point[] {
  return layout?.clusters.map(({ categoryId, center }) => ({ id: categoryId, ...center })) ?? []
}

export function describeLayoutRefresh(
  previous: AtlasLayout | undefined,
  next: AtlasLayout,
): string {
  const nodeDeltas = displacement(previous?.nodes ?? [], next.nodes)
  const clusterDeltas = displacement(clusterCenters(previous), clusterCenters(next))
  // The median shared-node displacement is a robust estimate of global translation.
  const reference = nodeDeltas.length ? nodeDeltas : clusterDeltas
  const dx = median(reference.map(({ x }) => x))
  const dy = median(reference.map(({ y }) => y))
  function describe(
    label: string,
    deltas: { x: number; y: number }[],
    before: number,
    after: number,
  ) {
    const distances = deltas.map(({ x, y }) => Math.hypot(x - dx, y - dy))
    const moved = distances.filter((distance) => distance > 1e-6).length
    const max = distances.reduce((greatest, distance) => Math.max(greatest, distance), 0)
    return `${label}: ${moved} moved, ${after - deltas.length} added, ${before - deltas.length} removed; median ${median(distances).toFixed(3)}, max ${max.toFixed(3)}`
  }
  return [
    `Estimated global translation (median shared displacement): x=${dx.toFixed(3)}, y=${dy.toFixed(3)}`,
    'Movement after subtracting that translation (world units):',
    describe('Nodes', nodeDeltas, previous?.nodes.length ?? 0, next.nodes.length),
    describe('Clusters', clusterDeltas, previous?.clusters.length ?? 0, next.clusters.length),
  ].join('\n')
}
