import { describe, expect, it } from 'vitest'

import authoredCategories from '../../../data/categories.json'
import authoredRepositories from '../../../data/repositories.json'
import { createRepositorySearch } from '../repositorySearch'
import { categoriesSchema, repositoriesSchema } from '../schema'
import type { Category, Repository } from '../types'

const categories = categoriesSchema.parse(authoredCategories)
const repositories = repositoriesSchema.parse(authoredRepositories)
const search = createRepositorySearch(repositories, categories).search

const sampleCategory: Category = {
  id: 'samples',
  name: 'Sample projects',
  color: '#334455',
  order: 1,
}

function repository(id: string, overrides: Partial<Repository> = {}): Repository {
  return {
    id,
    owner: 'example',
    name: id,
    url: `https://github.com/example/${id}`,
    primaryCategoryId: sampleCategory.id,
    secondaryCategoryIds: [],
    description: '',
    aliases: [],
    tags: [],
    origin: 'external',
    starred: false,
    featured: false,
    archived: false,
    ...overrides,
  }
}

describe('repository search', () => {
  it.each([
    ['reactive user interfaces', 'vue'],
    ['dev server', 'vite'],
    ['browser navigation', 'vue-router'],
    ['reusable components update with state', 'react'],
    ['components compiled to javascript', 'svelte'],
    ['interface changed state', 'solid'],
    ['small browser ui', 'preact'],
    ['remove unused exports', 'rollup'],
    ['transform frontend code', 'esbuild'],
    ['asset pipeline and code splitting', 'webpack'],
    ['minimal bundler setup', 'parcel'],
    ['catch type errors', 'typescript'],
    ['unit and component tests', 'vitest'],
    ['browser automation', 'playwright'],
    ['static analysis conventions', 'eslint'],
    ['consistent source code formatting', 'prettier'],
    ['fast rust linting', 'oxc'],
    ['find elements by labels and roles', 'dom-testing-library'],
    ['canvas sprites and glyphs', 'pixijs'],
    ['scales and custom visualizations', 'd3'],
    ['connected nodes layout', 'vis-network'],
    ['3d cameras geometry', 'three-js'],
    ['infer typescript type', 'zod'],
    ['check JSON messages schema', 'ajv'],
    ['transform form values', 'yup'],
    ['import only needed checks', 'valibot'],
  ])('ranks a relevant repository in the top three for "%s"', (query, expected) => {
    expect(search(query).slice(0, 3)).toContain(expected)
  })

  it('prioritizes exact identifiers, owner/name, names, aliases and trusted GitHub URLs', () => {
    expect(search(' vite ')[0]).toBe('vite')
    expect(search('VUE-ROUTER')[0]).toBe('vue-router')
    expect(search('vueJs/CORE')[0]).toBe('vue')
    expect(search('router')[0]).toBe('vue-router')
    expect(search('　Ｖｕｅ．ｊｓ　')[0]).toBe('vue')
    expect(search(' https://GitHub.com/VUEJS/core/ ')).toEqual(['vue'])
    expect(search('https://github.com/unrelated/core')).toEqual([])
    expect(search('https://github.com/vuejs/core/issues')).not.toContain('vue')
  })

  it('matches across fields and both kinds of category membership', () => {
    const index = createRepositorySearch(
      [
        repository('handy-runtime', {
          language: 'TypeScript',
          notes: 'Embeds a lightweight scripting runtime.',
          secondaryCategoryIds: ['visuals'],
        }),
        repository('other', {
          tags: ['TypeScript', 'scripting'],
        }),
      ],
      [sampleCategory, { ...sampleCategory, id: 'visuals', name: 'Visual tools' }],
    )
    expect(index.search('typescript scripting visual')).toEqual(['handy-runtime'])
    expect(index.search('scripting projects')).toEqual(['other', 'handy-runtime'])
    expect(index.search('typescript unavailable')).toEqual([])
  })

  it('tolerates one substitution, transposition, insertion or deletion', () => {
    expect(search('playwrigth')[0]).toBe('playwright')
    expect(search('playwrxght')[0]).toBe('playwright')
    expect(search('playwrights')[0]).toBe('playwright')
    expect(search('playwrght')[0]).toBe('playwright')
    expect(search('playwriqkt')).not.toContain('playwright')
  })

  it('keeps C++ and C# distinct and accepts deliberate spelling aliases', () => {
    const index = createRepositorySearch(
      [
        repository('plus', { language: 'C++', tags: ['WebGPU'] }),
        repository('sharp', { language: 'C#', tags: ['UE5'] }),
        repository('plain', { language: 'C' }),
      ],
      [sampleCategory],
    )
    expect(index.search('C++')).toEqual(['plus'])
    expect(index.search('cpp webgpu')).toEqual(['plus'])
    expect(index.search('C#')).toEqual(['sharp'])
    expect(index.search('csharp ue5')).toEqual(['sharp'])
    expect(index.search('c')).toEqual(['plain'])
  })

  it('preserves stable ID order for ties and returns all matching IDs', () => {
    const list = Array.from({ length: 60 }, (_, index) =>
      repository(`tool-${index}`, { tags: ['adapter'] }),
    ).reverse()
    const ids = list.map(({ id }) => id).sort()
    const index = createRepositorySearch(list, [sampleCategory])
    expect(index.search('')).toEqual(ids)
    expect(index.search('  \n')).toEqual(ids)
    expect(index.search('adapter')).toEqual(ids)
    expect(index.search('%%%')).toEqual([])
    expect(createRepositorySearch([], []).search('')).toEqual([])
  })
})
