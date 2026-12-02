import { z } from 'zod'
import { assertAtlasLayout, layoutSchema } from '../layout/layoutSchema.ts'
import {
  atlasConfigSchema,
  categoriesSchema,
  relationshipsSchema,
  repositoriesSchema,
} from './schema.ts'
import { assertMapNavigation, assertRouterPlacement, mapNavigationSchema } from './mapNavigation.ts'
import { validateCatalog } from './validateCatalog.ts'

const sha256Schema = z.string().regex(/^[0-9a-f]{64}$/)

export const generatedAtlasSchema = z.strictObject({
  schemaVersion: z.literal(1),
  catalogHash: sha256Schema,
  layoutAlgorithmVersion: z.int().positive(),
  config: atlasConfigSchema,
  categories: categoriesSchema,
  repositories: repositoriesSchema,
  relationships: relationshipsSchema,
  layout: layoutSchema,
  navigation: mapNavigationSchema.optional(),
})

export type GeneratedAtlas = z.infer<typeof generatedAtlasSchema>

export function parseGeneratedAtlas(raw: unknown): GeneratedAtlas {
  const bundle = generatedAtlasSchema.parse(raw)
  // Check authored URL spelling before the shape parser's z.url() transforms it.
  const source = raw as Record<string, unknown>
  const result = validateCatalog({
    'atlas.config.json': source.config,
    'categories.json': source.categories,
    'repositories.json': source.repositories,
    'relationships.json': source.relationships,
  })
  if (!result.ok) {
    const details = result.diagnostics.map(({ file, path, message }) =>
      [file, ...path, message].join(' '),
    )
    throw new Error(`Invalid generated catalog: ${details.join('; ')}`)
  }
  if (bundle.layoutAlgorithmVersion !== result.catalog.config.layout.algorithmVersion) {
    throw new Error('Generated layout algorithm version does not match the catalog configuration')
  }
  assertAtlasLayout(result.catalog, bundle.layout)
  if (bundle.navigation) {
    assertMapNavigation(
      bundle.navigation,
      new Set(bundle.layout.clusters.map(({ categoryId }) => categoryId)),
    )
    assertRouterPlacement(bundle.navigation, bundle.layout)
  }
  return { ...bundle, ...result.catalog }
}
