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
    ['frame latency memory allocations', 'tracy'],
    ['serialize message schemas', 'protobuf'],
    ['2d graphics text shapes', 'skia'],
    ['embedded microcontroller browser', 'agave'],
    ['agent github actions workflows', 'gh-aw'],
    ['queryable graph codebase exploration', 'graphify'],
    ['video humanoid retargeting', 'toyxyz-rgbmocap'],
    ['simd x86 arm webassembly', 'fastsimd'],
    ['voxel octree pathfinding', 'nav3d'],
    ['frequently used maps toolbar', 'rkdcommonmaps'],
    ['shader compilation pipeline warm up', 'pso-autopilot'],
    ['terrain chunk streaming', 'voxellandunreal'],
    ['custom recast navmeshes', 'customnavigationunreal'],
    ['csv string table localization', 'locflowunreal'],
  ])('ranks a relevant repository in the top three for "%s"', (query, expected) => {
    expect(search(query).slice(0, 3)).toContain(expected)
  })

  it('prioritizes exact identifiers, owner/name, names, aliases and trusted GitHub URLs', () => {
    expect(search(' tracy ')[0]).toBe('tracy')
    expect(search('GH-AW')[0]).toBe('gh-aw')
    expect(search('google/SKIA')[0]).toBe('skia')
    expect(search('SKIA')[0]).toBe('skia')
    expect(search('　Ｔｒａｃｙ Ｐｒｏｆｉｌｅｒ　')[0]).toBe('tracy')
    expect(search(' https://GitHub.com/WOLFPLD/tracy/ ')).toEqual(['tracy'])
    expect(search('https://github.com/unrelated/tracy')).toEqual([])
    expect(search('https://github.com/wolfpld/tracy/issues')).not.toContain('tracy')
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
    const index = createRepositorySearch([repository('playwright')], [sampleCategory])
    expect(index.search('playwrigth')[0]).toBe('playwright')
    expect(index.search('playwrxght')[0]).toBe('playwright')
    expect(index.search('playwrights')[0]).toBe('playwright')
    expect(index.search('playwrght')[0]).toBe('playwright')
    expect(index.search('playwriqkt')).not.toContain('playwright')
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
