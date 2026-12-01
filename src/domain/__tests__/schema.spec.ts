import { describe, expect, expectTypeOf, it } from 'vitest'

import atlasConfig from '../../../data/atlas.config.json'
import categories from '../../../data/categories.json'
import relationships from '../../../data/relationships.json'
import repositories from '../../../data/repositories.json'
import {
  atlasConfigSchema,
  categoriesSchema,
  categorySchema,
  relationshipsSchema,
  relationshipSchema,
  repositoriesSchema,
  repositorySchema,
} from '../schema'
import type {
  AtlasConfig,
  Category,
  Relationship,
  RelationType,
  Repository,
  RepositoryOrigin,
} from '../types'

describe('catalog authoring schemas', () => {
  const repository = repositoriesSchema.parse(repositories)[0]!
  const category = categoriesSchema.parse(categories)[0]!
  const relationship = relationshipsSchema.parse(relationships)[0]!

  it('parses the committed examples and exposes their inferred types', () => {
    const configResult = atlasConfigSchema.parse(atlasConfig)
    const categoryResult = categoriesSchema.parse(categories)
    const repositoryResult = repositoriesSchema.parse(repositories)
    const relationshipResult = relationshipsSchema.parse(relationships)

    expect(configResult).toEqual(atlasConfig)
    expect(categoryResult).toEqual(categories)
    expect(repositoryResult).toEqual(repositories)
    expect(relationshipResult).toEqual(relationships)

    expectTypeOf(configResult).toEqualTypeOf<AtlasConfig>()
    expectTypeOf(categoryResult).toEqualTypeOf<Category[]>()
    expectTypeOf(repositoryResult).toEqualTypeOf<Repository[]>()
    expectTypeOf(relationshipResult).toEqualTypeOf<Relationship[]>()
    expectTypeOf<Repository['origin']>().toEqualTypeOf<RepositoryOrigin>()
    expectTypeOf<Relationship['type']>().toEqualTypeOf<RelationType>()
  })

  it('reports the path for an unsupported schema version or invalid layout spacing', () => {
    const result = atlasConfigSchema.safeParse({
      ...atlasConfig,
      schemaVersion: 2,
      layout: { ...atlasConfig.layout, nodeSpacing: 0 },
    })

    expect(result.error?.issues).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ path: ['schemaVersion'] }),
        expect.objectContaining({ path: ['layout', 'nodeSpacing'] }),
      ]),
    )
  })

  it('reports field paths for a missing flag and malformed records in a collection', () => {
    const { starred: _starred, ...missingFlag } = repository
    const result = repositoriesSchema.safeParse([
      missingFlag,
      { ...repository, id: 'Vue Core', origin: 'starred' },
    ])

    expect(result.error?.issues).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ path: [0, 'starred'] }),
        expect.objectContaining({ path: [1, 'id'] }),
        expect.objectContaining({ path: [1, 'origin'] }),
      ]),
    )
  })

  it('accepts fractional category order and rejects nonfinite order', () => {
    expect(categorySchema.parse({ ...category, order: 10.5 }).order).toBe(10.5)

    const result = categorySchema.safeParse({ ...category, order: Infinity })

    expect(result.error?.issues).toContainEqual(expect.objectContaining({ path: ['order'] }))
  })

  it('rejects invalid colors and unknown category fields', () => {
    const result = categorySchema.safeParse({ ...category, color: 'blue', label: 'Duplicate name' })

    expect(result.error?.issues).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ path: ['color'] }),
        expect.objectContaining({ code: 'unrecognized_keys', keys: ['label'] }),
      ]),
    )
  })

  it('rejects invalid numeric ranges, malformed URLs, and invalid timestamps', () => {
    const result = repositorySchema.safeParse({
      ...repository,
      githubId: 0,
      url: 'github.com/vuejs/core',
      stars: -1,
      metadataUpdatedAt: '2026-02-30T00:00:00Z',
    })

    expect(result.error?.issues).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ path: ['githubId'] }),
        expect.objectContaining({ path: ['url'] }),
        expect.objectContaining({ path: ['stars'] }),
        expect.objectContaining({ path: ['metadataUpdatedAt'] }),
      ]),
    )
  })

  it('checks a relationship target ID, type, and weight', () => {
    const result = relationshipSchema.safeParse({
      ...relationship,
      target: 'QuickJS Unreal',
      type: 'similar-to',
      weight: 1.01,
    })

    expect(result.error?.issues).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ path: ['target'] }),
        expect.objectContaining({ path: ['type'] }),
        expect.objectContaining({ path: ['weight'] }),
      ]),
    )
  })

  it.each([
    { origin: 'owned', starred: true },
    { origin: 'fork', starred: true },
    { origin: 'external', starred: false },
  ] satisfies Pick<Repository, 'origin' | 'starred'>[])(
    'accepts $origin with starred set to $starred',
    (provenance) => {
      expect(repositorySchema.parse({ ...repository, ...provenance })).toMatchObject(provenance)
    },
  )
})
