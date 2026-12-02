import type { z } from 'zod'
import type {
  atlasConfigSchema,
  categorySchema,
  relationshipSchema,
  relationTypeSchema,
  repositoryOriginSchema,
  repositorySchema,
} from './schema'

export type AtlasConfig = z.infer<typeof atlasConfigSchema>
export type Category = z.infer<typeof categorySchema>
export type Repository = z.infer<typeof repositorySchema>
export type Relationship = z.infer<typeof relationshipSchema>
export type RepositoryOrigin = z.infer<typeof repositoryOriginSchema>
export type RelationType = z.infer<typeof relationTypeSchema>
