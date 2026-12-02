import {
  forceCollide,
  forceLink,
  forceManyBody,
  forceSimulation,
  forceX,
  forceY,
  type SimulationLinkDatum,
  type SimulationNodeDatum,
} from 'd3-force'
import type { NormalizedCatalog } from '../domain/validateCatalog.ts'
import type { AtlasConfig, Relationship } from '../domain/types.ts'
import { findOverlappingCircles, LAYOUT_PRECISION } from './geometry.ts'
import { assertAtlasLayout, type AtlasLayout } from './layoutSchema.ts'
import { regionStarClearance } from './regionStarGeometry.ts'

const GLYPH_RADIUS = 12
const MIN_WORLD_SIZE = 120
const GOLDEN_ANGLE = Math.PI * (3 - Math.sqrt(5))

type LayoutNode = AtlasLayout['nodes'][number]
type LayoutSettings = AtlasConfig['layout']

interface SimNode extends SimulationNodeDatum {
  id: string
  x: number
  y: number
}

interface SimLink extends SimulationLinkDatum<SimNode> {
  weight: number
}

interface LocalCluster {
  categoryId: string
  radius: number
  nodes: LayoutNode[]
}

function byId(first: { id: string }, second: { id: string }): number {
  return first.id < second.id ? -1 : first.id > second.id ? 1 : 0
}

function addToGroup<T>(groups: Map<string, T[]>, key: string, value: T): void {
  const group = groups.get(key)
  if (group) group.push(value)
  else groups.set(key, [value])
}

function randomSource(seed: number, key: string): () => number {
  let state = (seed ^ Math.trunc(seed / 0x1_0000_0000)) >>> 0
  for (let index = 0; index < key.length; index++) {
    state = Math.imul(state ^ key.charCodeAt(index), 0x01000193) >>> 0
  }
  return () => {
    state = (Math.imul(state, 1_664_525) + 1_013_904_223) >>> 0
    return state / 0x1_0000_0000
  }
}

function round(value: number): number {
  if (!Number.isSafeInteger(Math.round(value * LAYOUT_PRECISION))) {
    throw new Error('Atlas layout exceeds safe coordinate precision. Reduce layout spacing.')
  }
  return Math.round(value * LAYOUT_PRECISION) / LAYOUT_PRECISION || 0
}

function roundedNode(id: string, x: number, y: number): LayoutNode {
  return { id, x: round(x), y: round(y), radius: GLYPH_RADIUS }
}

function lattice(ids: readonly string[], spacing: number): LayoutNode[] {
  const columns = Math.ceil(Math.sqrt(ids.length))
  const rows = Math.ceil(ids.length / columns)
  const spanY = ((rows - 1) * spacing * Math.sqrt(3)) / 2
  return ids.map((id, index) => {
    const row = Math.floor(index / columns)
    const x = ((index % columns) + (row % 2) * 0.5 - (columns - 0.5) / 2) * spacing
    const y = (row * spacing * Math.sqrt(3)) / 2 - spanY / 2
    return roundedNode(id, x, y)
  })
}

function solveCluster(
  categoryId: string,
  ids: readonly string[],
  relations: readonly Relationship[],
  settings: LayoutSettings,
): LocalCluster {
  const spacing = Math.max(settings.nodeSpacing, 2 * GLYPH_RADIUS + 1)
  const padding = Math.max(16, Math.min(spacing * 0.4, 70))
  const clearance = settings.algorithmVersion >= 2 ? regionStarClearance(ids.length) : 0
  const [first] = ids
  if (first === undefined) throw new Error(`Cannot solve empty cluster "${categoryId}"`)
  if (ids.length === 1) {
    const x = clearance ? clearance + GLYPH_RADIUS + 0.01 : 0
    return {
      categoryId,
      radius: round(x + GLYPH_RADIUS + padding + 0.001),
      nodes: [roundedNode(first, x, 0)],
    }
  }

  const nodes: SimNode[] = ids.map((id, index) => {
    const radius = Math.max(
      clearance ? clearance + GLYPH_RADIUS : 0,
      spacing * 0.55 * Math.sqrt(index),
    )
    const angle = index * GOLDEN_ANGLE
    return { id, x: Math.cos(angle) * radius, y: Math.sin(angle) * radius }
  })
  // D3 replaces link endpoints and mutates node coordinates, velocities, and indices.
  const links: SimLink[] = relations.map(({ source, target, weight }) => ({
    source,
    target,
    weight: weight ?? 0.5,
  }))
  const centralObstacle: SimNode = { id: '_region-center', x: 0, y: 0, fx: 0, fy: 0 }
  const simulation = forceSimulation(clearance ? [...nodes, centralObstacle] : nodes)
    .stop()
    .randomSource(randomSource(settings.seed, categoryId))
    .force('charge', forceManyBody().strength(-spacing * spacing * 0.035))
    .force(
      'collision',
      forceCollide<SimNode>((node) =>
        node === centralObstacle ? clearance : Math.max(GLYPH_RADIUS + 0.01, spacing * 0.38),
      ).iterations(2),
    )
    .force('x', forceX(0).strength(0.055))
    .force('y', forceY(0).strength(0.055))
    .force(
      'links',
      forceLink<SimNode, SimLink>(links)
        .id((node) => node.id)
        .distance(spacing * 1.35)
        .strength((link) => 0.03 + link.weight * 0.09),
    )
  simulation.tick(settings.ticks)

  // A soft D3 collision force cannot prove the final rounded glyphs are separated.
  // Expanding preserves the local shape; the lattice is a bounded last resort.
  let rounded: LayoutNode[] | undefined
  for (const factor of [1, 1.12, 1.3, 1.6]) {
    const candidate = nodes.map(({ id, x, y }) => roundedNode(id, x * factor, y * factor))
    const clearsCenter =
      !clearance || candidate.every(({ x, y, radius }) => Math.hypot(x, y) - radius >= clearance)
    if (clearsCenter && !findOverlappingCircles(candidate)) {
      rounded = candidate
      break
    }
  }
  let positioned = rounded ?? lattice(ids, spacing)
  if (!rounded && clearance) {
    const leftEdge = positioned.reduce(
      (left, { x, radius }) => Math.min(left, x - radius),
      Infinity,
    )
    const shift = Math.max(0, clearance - leftEdge + 0.01)
    positioned = positioned.map(({ id, x, y }) => roundedNode(id, x + shift, y))
  }
  const extent = positioned.reduce(
    (largest, node) => Math.max(largest, Math.hypot(node.x, node.y) + node.radius),
    0,
  )
  // Round the enclosing radius outward so it can never clip a glyph.
  const radius = round(Math.ceil((extent + padding) * LAYOUT_PRECISION) / LAYOUT_PRECISION)
  return { categoryId, radius, nodes: positioned }
}

function packClusters(local: readonly LocalCluster[], configuredGap: number): AtlasLayout {
  const gap = Math.max(configuredGap, 1)
  const margin = Math.max(28, Math.min(gap * 0.3, 72))
  const layout: AtlasLayout = {
    bounds: { minX: 0, minY: 0, maxX: MIN_WORLD_SIZE, maxY: MIN_WORLD_SIZE },
    nodes: [],
    clusters: [],
  }
  if (!local.length) return layout

  const area = local.reduce((total, { radius }) => total + (2 * radius + gap) ** 2, 0)
  const widest = local.reduce((largest, { radius }) => Math.max(largest, 2 * radius), 0)
  const shelfWidth = Math.max(widest, Math.sqrt(area) * 1.15)
  let left = margin
  let top = margin
  let rowHeight = 0

  // Reserve each category's entire extent on a shelf, including the inter-category gap.
  for (const { categoryId, radius, nodes } of local) {
    const diameter = 2 * radius
    if (left > margin && left + diameter > margin + shelfWidth) {
      left = margin
      top += rowHeight + gap
      rowHeight = 0
    }

    const center = { x: round(left + radius), y: round(top + radius) }
    const bounds = {
      minX: round(center.x - radius),
      minY: round(center.y - radius),
      maxX: round(center.x + radius),
      maxY: round(center.y + radius),
    }
    layout.clusters.push({ categoryId, center, radius, bounds })
    for (const node of nodes) {
      layout.nodes.push(roundedNode(node.id, center.x + node.x, center.y + node.y))
    }
    layout.bounds.maxX = Math.max(layout.bounds.maxX, round(bounds.maxX + margin))
    layout.bounds.maxY = Math.max(layout.bounds.maxY, round(bounds.maxY + margin))
    left += diameter + gap
    rowHeight = Math.max(rowHeight, diameter)
  }

  layout.nodes.sort(byId)
  return layout
}

export function createAtlasLayout(catalog: NormalizedCatalog): AtlasLayout {
  const settings = catalog.config.layout
  const repositoryIds = new Map<string, string[]>()
  const primaryCategoryById = new Map<string, string>()
  for (const { id, primaryCategoryId } of [...catalog.repositories].sort(byId)) {
    addToGroup(repositoryIds, primaryCategoryId, id)
    primaryCategoryById.set(id, primaryCategoryId)
  }

  const localRelations = new Map<string, Relationship[]>()
  for (const relation of [...catalog.relationships].sort(byId)) {
    const categoryId = primaryCategoryById.get(relation.source)
    if (categoryId !== undefined && categoryId === primaryCategoryById.get(relation.target)) {
      addToGroup(localRelations, categoryId, relation)
    }
  }

  const local: LocalCluster[] = []
  for (const category of [...catalog.categories].sort((a, b) => a.order - b.order || byId(a, b))) {
    const ids = repositoryIds.get(category.id)
    if (ids)
      local.push(solveCluster(category.id, ids, localRelations.get(category.id) ?? [], settings))
  }

  const layout = packClusters(local, settings.clusterSpacing)
  assertAtlasLayout(catalog, layout)
  return layout
}
