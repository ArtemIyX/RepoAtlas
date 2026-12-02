import { describe, expect, it } from 'vitest'

import { createCatalogFixture } from '../../../scripts/catalog-fixtures.ts'
import { validateCatalog } from '../validateCatalog'
import type { Relationship } from '../types'

const fixture = createCatalogFixture({ profile: 'small' })
const config = fixture['atlas.config.json']
const [frameworks, tooling] = fixture['categories.json']
const [first, second] = fixture['repositories.json']
if (!frameworks || !tooling || !first || !second)
  throw new Error('Expected catalog fixture records')

const categories = [frameworks, tooling]
const vue = {
  ...first,
  id: 'vue',
  owner: 'vuejs',
  name: 'core',
  url: 'https://github.com/vuejs/core',
  primaryCategoryId: frameworks.id,
}
const vite = {
  ...second,
  id: 'vite',
  owner: 'vitejs',
  name: 'vite',
  url: 'https://github.com/vitejs/vite',
  primaryCategoryId: tooling.id,
}
const relation: Relationship = {
  id: 'vue-and-vite',
  source: vue.id,
  target: vite.id,
  type: 'related-to',
}

const authored = {
  'atlas.config.json': config,
  'categories.json': categories,
  'repositories.json': [vue, vite],
  'relationships.json': [relation],
}

describe('validateCatalog', () => {
  it('accepts and normalizes a complete catalog without modifying the inputs', () => {
    const input = {
      ...authored,
      'repositories.json': [
        {
          ...vue,
          url: 'HTTPS://GitHub.com:443/VueJS/Core/',
          upstreamUrl: 'https://github.com/other/project/',
          tags: [' C++  ', 'c++', 'C#', ' CAFE\u0301 ', 'café'],
          aliases: [' Vue.js ', 'vue.js', 'Vue'],
        },
        vite,
      ],
    }
    const original = JSON.stringify(input)
    const result = validateCatalog(input)

    expect(result).toMatchObject({
      ok: true,
      catalog: {
        config,
        categories,
        relationships: [relation],
        repositories: [
          {
            owner: vue.owner,
            name: vue.name,
            url: 'https://github.com/VueJS/Core',
            upstreamUrl: 'https://github.com/other/project',
            tags: ['C++', 'C#', 'CAFÉ'],
            aliases: ['Vue.js', 'Vue'],
          },
          vite,
        ],
      },
    })
    expect(validateCatalog(input)).toEqual(result)
    expect(JSON.stringify(input)).toBe(original)
  })

  it.each([
    ' https://github.com/vuejs/core',
    'https://github.com/vuejs/core\n',
    'https://github.com/vuejs/co\tre',
    'http://github.com/vuejs/core',
    '//github.com/vuejs/core',
    'https://github.com.example/vuejs/core',
    'https://@github.com/vuejs/core',
    'https://github.com:444/vuejs/core',
    'https://github.com/vuejs/core?',
    'https://github.com/vuejs/core#',
    'https://github.com/vuejs/core/issues',
    'https://github.com/vuejs/core//',
    'https://github.com/vuejs\\core',
    'https://github.com/other/../vuejs/core',
    'https://github.com/vuejs/core/%2e',
    'https://github.com/vuejs%2fcore',
  ])('rejects a repository URL outside policy: %j', (url) => {
    const result = validateCatalog({ ...authored, 'repositories.json': [{ ...vue, url }, vite] })

    expect(result).toMatchObject({
      ok: false,
      diagnostics: [
        expect.objectContaining({ file: 'repositories.json', recordId: vue.id, path: [0, 'url'] }),
      ],
    })
  })

  it('reports the main URL identity mismatch and applies strict policy to upstream URLs', () => {
    const result = validateCatalog({
      ...authored,
      'repositories.json': [
        { ...vue, url: 'https://github.com/vuejs/router', upstreamUrl: 'https://example.org/a/b' },
        vite,
      ],
    })

    expect(result).toMatchObject({
      ok: false,
      diagnostics: [
        expect.objectContaining({
          recordId: vue.id,
          path: [0, 'url'],
          message: expect.stringContaining('match'),
        }),
        expect.objectContaining({ recordId: vue.id, path: [0, 'upstreamUrl'] }),
      ],
    })
  })

  it('reports duplicate IDs per collection, repository identity, and supplied GitHub ID', () => {
    const result = validateCatalog({
      ...authored,
      'categories.json': [...categories, frameworks],
      'repositories.json': [
        { ...vue, githubId: 42 },
        { ...vite, githubId: 42, id: vue.id },
        { ...vue, id: 'alternate-vue', owner: 'VUEJS', name: 'Core' },
      ],
      'relationships.json': [relation, relation],
    })

    expect(result).toMatchObject({
      ok: false,
      diagnostics: expect.arrayContaining([
        expect.objectContaining({
          file: 'categories.json',
          recordId: frameworks.id,
          path: [categories.length, 'id'],
        }),
        expect.objectContaining({ file: 'repositories.json', recordId: vue.id, path: [1, 'id'] }),
        expect.objectContaining({
          file: 'repositories.json',
          recordId: vue.id,
          path: [1, 'githubId'],
        }),
        expect.objectContaining({
          file: 'repositories.json',
          recordId: 'alternate-vue',
          path: [2, 'name'],
        }),
        expect.objectContaining({
          file: 'relationships.json',
          recordId: relation.id,
          path: [1, 'id'],
        }),
      ]),
    })
  })

  it('reports invalid category references with array positions', () => {
    const missing = 'missing-category'
    const result = validateCatalog({
      ...authored,
      'repositories.json': [
        {
          ...vue,
          primaryCategoryId: missing,
          secondaryCategoryIds: [missing, vite.primaryCategoryId, vite.primaryCategoryId],
        },
        vite,
      ],
    })

    expect(result).toMatchObject({
      ok: false,
      diagnostics: [
        expect.objectContaining({ recordId: vue.id, path: [0, 'primaryCategoryId'] }),
        expect.objectContaining({ recordId: vue.id, path: [0, 'secondaryCategoryIds', 0] }),
        expect.objectContaining({ recordId: vue.id, path: [0, 'secondaryCategoryIds', 2] }),
      ],
    })
  })

  it('allows the same ID in separate collections', () => {
    const result = validateCatalog({
      ...authored,
      'categories.json': [...categories, { ...frameworks, id: vue.id }],
    })

    expect(result.ok).toBe(true)
  })

  it('rejects unknown endpoints, self-links, and duplicate symmetric and directed triples', () => {
    const result = validateCatalog({
      ...authored,
      'relationships.json': [
        relation,
        { ...relation, id: 'reverse-related', source: relation.target, target: relation.source },
        { ...relation, id: 'dangling', source: 'missing-source', target: 'missing-target' },
        { ...relation, id: 'self-link', target: relation.source },
        { ...relation, id: 'forward-depends', type: 'depends-on' },
        { ...relation, id: 'duplicate-depends', type: 'depends-on' },
      ],
    })

    expect(result).toMatchObject({
      ok: false,
      diagnostics: [
        expect.objectContaining({ recordId: 'reverse-related', path: [1, 'type'] }),
        expect.objectContaining({ recordId: 'dangling', path: [2, 'source'] }),
        expect.objectContaining({ recordId: 'dangling', path: [2, 'target'] }),
        expect.objectContaining({ recordId: 'self-link', path: [3, 'target'] }),
        expect.objectContaining({ recordId: 'duplicate-depends', path: [5, 'type'] }),
      ],
    })
  })

  it('allows reversed directional relations and different relation types for the same pair', () => {
    const forward: Relationship = { ...relation, id: 'forward', type: 'depends-on' }
    const backwards: Relationship = {
      ...forward,
      id: 'backwards',
      source: forward.target,
      target: forward.source,
    }
    const result = validateCatalog({
      ...authored,
      'relationships.json': [relation, forward, backwards],
    })

    expect(result.ok).toBe(true)
  })

  it('reports a schema error and continues validating other available files', () => {
    const result = validateCatalog({
      ...authored,
      'repositories.json': [{ ...vue, starred: 'true' }, vite],
      'relationships.json': [relation, { ...relation, id: 'duplicate-triple' }],
    })

    expect(result).toMatchObject({
      ok: false,
      diagnostics: [
        expect.objectContaining({ recordId: vue.id, path: [0, 'starred'] }),
        expect.objectContaining({ recordId: 'duplicate-triple', path: [1, 'type'] }),
      ],
    })
  })
})
