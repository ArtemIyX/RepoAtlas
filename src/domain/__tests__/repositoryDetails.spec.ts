import { describe, expect, it } from 'vitest'

import config from '../../../data/atlas.config.json'
import categories from '../../../data/categories.json'
import relationships from '../../../data/relationships.json'
import repositories from '../../../data/repositories.json'
import { createCatalogFixture } from '../../../scripts/catalog-fixtures.ts'
import { createCatalog } from '../catalog'
import { getRepositoryDetails } from '../repositoryDetails'
import type { RelationType } from '../types'
import { validateCatalog, type CatalogInput } from '../validateCatalog'

function validated(input: CatalogInput) {
  const result = validateCatalog(input)
  if (!result.ok) throw new Error(JSON.stringify(result.diagnostics))
  return createCatalog(result.catalog)
}

describe('getRepositoryDetails', () => {
  it('uses the authored catalog to describe Vue Router’s relationship to Vue in both directions', () => {
    const catalog = validated({
      'atlas.config.json': config,
      'categories.json': categories,
      'repositories.json': repositories,
      'relationships.json': relationships,
    })

    const router = getRepositoryDetails(catalog, 'vue-router')
    const vue = getRepositoryDetails(catalog, 'vue')
    const vite = getRepositoryDetails(catalog, 'vite')

    expect(router?.repository.url).toBe('https://github.com/vuejs/router')
    expect(router?.categories.map(({ id }) => id)).toEqual(['frameworks', 'tooling'])
    expect(router?.relationships).toContainEqual({
      id: 'vue-router-and-vue',
      repository: vue?.repository,
      label: 'Depends on',
      description: 'Vue Router routes between components in a Vue application.',
    })
    expect(vue?.relationships).toContainEqual(
      expect.objectContaining({ repository: router?.repository, label: 'Used by' }),
    )
    expect(vue?.relationships).toContainEqual(
      expect.objectContaining({ repository: vite?.repository, label: 'Related to' }),
    )
    expect(vite?.relationships).toContainEqual(
      expect.objectContaining({ repository: vue?.repository, label: 'Related to' }),
    )
  })

  it('derives all typed relationship labels and omits blank optional descriptions', () => {
    const fixture = createCatalogFixture({ profile: 'small' })
    const [source, target] = fixture['repositories.json']
    if (!source || !target) throw new Error('Expected two fixture repositories')

    const examples = [
      ['depends-on', 'Depends on', 'Used by'],
      ['fork-of', 'Fork of', 'Forked by'],
      ['integrates-with', 'Integrates with', 'Integrates with'],
      ['alternative-to', 'Alternative to', 'Alternative to'],
      ['related-to', 'Related to', 'Related to'],
      ['example-of', 'Example of', 'Shown in example'],
    ] as const satisfies readonly (readonly [RelationType, string, string])[]
    const catalog = validated({
      ...fixture,
      'relationships.json': examples.map(([type], index) => ({
        id: type,
        source: source.id,
        target: target.id,
        type,
        ...(index === 0 ? { description: ' ' } : {}),
      })),
    })

    const details = getRepositoryDetails(catalog, source.id)
    expect(details?.relationships.map(({ label }) => label)).toEqual(
      examples.map(([, outgoing]) => outgoing),
    )
    expect(
      getRepositoryDetails(catalog, target.id)?.relationships.map(({ label }) => label),
    ).toEqual(examples.map(([, , incoming]) => incoming))
    expect(details?.relationships[0]).not.toHaveProperty('description')
    expect(details?.repository.notes).toBeUndefined()
    expect(getRepositoryDetails(catalog, 'missing')).toBeUndefined()
  })
})
