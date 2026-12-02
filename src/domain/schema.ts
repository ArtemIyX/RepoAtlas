import { z } from 'zod'

const catalogId = z.string().regex(/^[a-z0-9][a-z0-9-]*$/, 'Expected a URL-safe catalog ID')
const nonBlank = z.string().regex(/\S/u, 'Expected non-blank text')
const url = z.url()

export const repositoryOriginSchema = z.enum(['owned', 'fork', 'external'])

export const relationTypeSchema = z.enum([
  'depends-on',
  'fork-of',
  'integrates-with',
  'alternative-to',
  'related-to',
  'example-of',
])

export const categorySchema = z.strictObject({
  id: catalogId,
  name: nonBlank,
  description: z.string().max(500).optional(),
  color: z.string().regex(/^#[0-9a-f]{6}$/i, 'Expected a #RRGGBB color'),
  icon: nonBlank.optional(),
  order: z.number(),
})

export const repositorySchema = z.strictObject({
  id: catalogId,
  githubId: z.int().positive().optional(),
  owner: nonBlank,
  name: nonBlank,
  url,
  description: z.string().max(500),
  purpose: z.string().max(1000).optional(),
  notes: z.string().max(4000).optional(),
  aliases: z.array(nonBlank),
  tags: z.array(nonBlank).max(32),
  primaryCategoryId: catalogId,
  secondaryCategoryIds: z.array(catalogId),
  origin: repositoryOriginSchema,
  starred: z.boolean(),
  featured: z.boolean(),
  archived: z.boolean(),
  language: nonBlank.optional(),
  license: nonBlank.optional(),
  upstreamUrl: url.optional(),
  stars: z.int().nonnegative().optional(),
  metadataUpdatedAt: z.iso.datetime().optional(),
})

export const relationshipSchema = z.strictObject({
  id: catalogId,
  source: catalogId,
  target: catalogId,
  type: relationTypeSchema,
  description: z.string().max(500).optional(),
  weight: z.number().min(0).max(1).optional(),
})

export const atlasConfigSchema = z.strictObject({
  schemaVersion: z.literal(1),
  title: nonBlank,
  subtitle: z.string(),
  owner: nonBlank.optional(),
  theme: z.enum(['dark', 'light']),
  layout: z.strictObject({
    algorithmVersion: z.int().positive(),
    seed: z.int(),
    nodeSpacing: z.number().positive(),
    clusterSpacing: z.number().positive(),
    ticks: z.int().positive(),
  }),
})

export const categoriesSchema = z.array(categorySchema)
export const repositoriesSchema = z.array(repositorySchema)
export const relationshipsSchema = z.array(relationshipSchema)
