import type { AtlasConfig, Category, Relationship, Repository } from '../src/domain/types.ts'

interface FixtureShape {
  repositories: number
  categories: number
  relationships: number
  connectedRepositories?: number
  skewed?: boolean
}

const shapes = {
  empty: { repositories: 0, categories: 0, relationships: 0 },
  singleton: { repositories: 1, categories: 1, relationships: 0 },
  small: { repositories: 10, categories: 3, relationships: 12 },
  disconnected: { repositories: 12, categories: 4, relationships: 8, connectedRepositories: 6 },
  uneven: { repositories: 100, categories: 8, relationships: 200, skewed: true },
  dense: { repositories: 48, categories: 4, relationships: 800 },
  benchmark: { repositories: 1_000, categories: 20, relationships: 2_500 },
  stress: { repositories: 5_000, categories: 20, relationships: 15_000 },
} satisfies Record<string, FixtureShape>

export type CatalogFixtureProfile = keyof typeof shapes

export const catalogFixtureProfiles = Object.keys(shapes) as CatalogFixtureProfile[]

export interface CatalogFixture {
  'atlas.config.json': AtlasConfig
  'categories.json': Category[]
  'repositories.json': Repository[]
  'relationships.json': Relationship[]
}

export function createCatalogFixture({
  profile,
  seed = 42,
}: {
  profile: CatalogFixtureProfile
  seed?: number
}): CatalogFixture {
  if (!Number.isSafeInteger(seed)) throw new Error('Fixture seed must be a safe integer')

  const shape: FixtureShape = shapes[profile]
  const config: AtlasConfig = {
    schemaVersion: 1,
    title: `Synthetic ${profile} catalog`,
    subtitle: 'Seeded fixture for layout checks',
    theme: 'dark',
    layout: { algorithmVersion: 1, seed, nodeSpacing: 72, clusterSpacing: 160, ticks: 300 },
  }
  const categories: Category[] = Array.from({ length: shape.categories }, (_, index) => ({
    id: `fixture-category-${index + 1}`,
    name: `Fixture category ${index + 1}`,
    color: ['#38BDF8', '#A78BFA', '#34D399', '#FBBF24', '#F472B6'][index % 5]!,
    order: index,
  }))

  const skewedCount = shape.skewed ? Math.floor(shape.repositories * 0.8) : 0
  const repositories: Repository[] = Array.from({ length: shape.repositories }, (_, index) => {
    const number = index + 1
    const name = `project-${number}`
    const categoryIndex = shape.skewed
      ? index < skewedCount
        ? 0
        : 1 + ((index - skewedCount) % (categories.length - 1))
      : index % categories.length
    const category = categories[categoryIndex]!

    return {
      id: `fixture-repo-${number}`,
      owner: 'repoatlas-fixture',
      name,
      url: `https://github.com/repoatlas-fixture/${name}`,
      description: `Synthetic repository ${number}.`,
      purpose: 'Exercise the catalog and layout pipeline.',
      aliases: [],
      tags: ['synthetic'],
      primaryCategoryId: category.id,
      secondaryCategoryIds: [],
      origin: 'external',
      starred: index % 11 === 0,
      featured: false,
      archived: false,
    }
  })

  return {
    'atlas.config.json': config,
    'categories.json': categories,
    'repositories.json': repositories,
    'relationships.json': createRelationships(
      shape.connectedRepositories ?? repositories.length,
      shape.relationships,
      seed,
    ),
  }
}

function createRelationships(repositoryCount: number, relationCount: number, seed: number) {
  const pairCount = (repositoryCount * (repositoryCount - 1)) / 2
  const selected = new Set<number>()
  let state = (seed ^ Math.floor(seed / 0x1_0000_0000)) >>> 0

  // Sample pair indices without replacement, using memory proportional to the edge count.
  for (let upper = pairCount - relationCount; upper < pairCount; upper += 1) {
    state = (Math.imul(state, 1_664_525) + 1_013_904_223) >>> 0
    const candidate = Math.floor((state / 0x1_0000_0000) * (upper + 1))
    selected.add(selected.has(candidate) ? upper : candidate)
  }

  return Array.from(selected, (pair, index): Relationship => {
    // Pairs are numbered by their larger endpoint: (0, 1), (0, 2), (1, 2), ...
    const target = Math.floor((1 + Math.sqrt(1 + 8 * pair)) / 2)
    const source = pair - (target * (target - 1)) / 2
    return {
      id: `fixture-relation-${index + 1}`,
      source: `fixture-repo-${source + 1}`,
      target: `fixture-repo-${target + 1}`,
      type: 'related-to',
    }
  })
}

if (import.meta.main) {
  const profile = process.argv[2] ?? 'small'
  const seed = Number(process.argv[3] ?? 42)
  if (
    !Object.prototype.hasOwnProperty.call(shapes, profile) ||
    !Number.isSafeInteger(seed) ||
    process.argv[4] !== undefined
  ) {
    console.error(
      `Usage: node scripts/catalog-fixtures.ts [${catalogFixtureProfiles.join('|')}] [integer seed]`,
    )
    process.exitCode = 1
  } else {
    console.log(
      JSON.stringify(
        createCatalogFixture({ profile: profile as CatalogFixtureProfile, seed }),
        null,
        2,
      ),
    )
  }
}
