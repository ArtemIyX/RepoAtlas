import { flushPromises, mount, type VueWrapper } from '@vue/test-utils'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import App from '../App.vue'
import NebulaSky from '../components/NebulaSky.vue'
import generatedAtlas from '../generated/atlas.json'
import { createAtlasSceneModel } from '../atlas/createAtlasSceneModel'
import { mountAtlasScene, type AtlasSceneSelection } from '../atlas/mountAtlasScene'
import type { GeneratedAtlas } from '../domain/generatedAtlas'
import { getRepositoryContent } from '../domain/repositoryContent'
import type { Repository } from '../domain/types'

function repo(id: string, owner: string, name: string, purpose: string): Repository {
  return {
    id,
    owner,
    name,
    purpose,
    url: `https://github.com/${owner}/${name}`,
    description: '',
    aliases: [],
    tags: [],
    primaryCategoryId: 'tools',
    secondaryCategoryIds: [],
    origin: 'external',
    starred: false,
    featured: false,
    archived: false,
  }
}

const fixture: GeneratedAtlas = {
  schemaVersion: 1,
  catalogHash: 'a'.repeat(64),
  layoutAlgorithmVersion: 1,
  config: {
    schemaVersion: 1,
    title: 'Test catalog',
    subtitle: '',
    theme: 'dark',
    layout: { algorithmVersion: 1, seed: 1, nodeSpacing: 40, clusterSpacing: 40, ticks: 20 },
  },
  categories: [
    { id: 'tools', name: 'Tools', color: '#34D399', order: 0 },
    { id: 'templates', name: 'Templates', color: '#86BBFD', order: 1 },
  ],
  repositories: [
    {
      ...repo('vue', 'vuejs', 'core', 'Build interactive interfaces.'),
      tags: ['components', 'JavaScript'],
      origin: 'owned',
      starred: true,
    },
    {
      ...repo('vite', 'vitejs', 'vite', 'Build and preview web projects.'),
      tags: ['build', 'javascript'],
      secondaryCategoryIds: ['templates'],
    },
    {
      ...repo('legacy', 'example', 'legacy', 'Read an archived example.'),
      tags: ['components'],
      archived: true,
      origin: 'fork',
    },
  ],
  relationships: [{ id: 'tool-pair', source: 'vue', target: 'vite', type: 'related-to' }],
  layout: {
    bounds: { minX: -50, minY: -50, maxX: 50, maxY: 50 },
    nodes: [
      { id: 'vue', x: -18, y: 0, radius: 8 },
      { id: 'vite', x: 18, y: 0, radius: 8 },
      { id: 'legacy', x: 0, y: 18, radius: 8 },
    ],
    clusters: [
      {
        categoryId: 'tools',
        center: { x: 0, y: 0 },
        radius: 40,
        bounds: { minX: -40, minY: -40, maxX: 40, maxY: 40 },
      },
    ],
  },
}

vi.mock('../atlas/createAtlasSceneModel', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../atlas/createAtlasSceneModel')>()
  return { ...actual, createAtlasSceneModel: vi.fn(actual.createAtlasSceneModel) }
})

vi.mock('../atlas/mountAtlasScene', () => ({
  mountAtlasScene: vi.fn<typeof mountAtlasScene>(),
}))

vi.mock('../domain/repositoryContent', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../domain/repositoryContent')>()
  return { ...actual, getRepositoryContent: vi.fn<typeof getRepositoryContent>() }
})

const mountScene = vi.mocked(mountAtlasScene)
const createModel = vi.mocked(createAtlasSceneModel)
const setSelection = vi.fn<AtlasSceneSelection['setSelection']>()
const setPinnedRepository = vi.fn<AtlasSceneSelection['setPinnedRepository']>()
const setMatchingIds = vi.fn<AtlasSceneSelection['setMatchingIds']>()
const focusNode = vi.fn<AtlasSceneSelection['focusNode']>()
const focusCategory = vi.fn<AtlasSceneSelection['focusCategory']>()
const cancelFocus = vi.fn<AtlasSceneSelection['cancelFocus']>()
const resetView = vi.fn<AtlasSceneSelection['resetView']>()
const setInputEnabled = vi.fn<AtlasSceneSelection['setInputEnabled']>()
const setSearchCandidate = vi.fn<(id: string | undefined) => void>()
const setHoverEnabled = vi.fn<(enabled: boolean) => void>()
const sceneHandle = {
  setSelection,
  setPinnedRepository,
  setMatchingIds,
  focusNode,
  focusCategory,
  cancelFocus,
  resetView,
  setInputEnabled,
  setSearchCandidate,
  setHoverEnabled,
}
const { createAtlasSceneModel: createScene } = await vi.importActual<
  typeof import('../atlas/createAtlasSceneModel')
>('../atlas/createAtlasSceneModel')

afterEach(() => {
  vi.unstubAllGlobals()
  vi.useRealTimers()
})

async function showSearchResults(wrapper: VueWrapper) {
  await wrapper.get('.atlas-search-entry').trigger('click')
  const results = wrapper
    .findAll('button')
    .find((button) => button.text() === 'Results and filters')
  if (!results) throw new Error('Missing results control')
  await results.trigger('click')
}

describe('RepoAtlas', () => {
  beforeEach(() => {
    // Node's native localStorage can shadow the browser storage provided by jsdom.
    const storage = jsdom.window.localStorage
    storage.clear()
    vi.stubGlobal('localStorage', storage)
    window.history.replaceState(null, '', window.location.pathname)
    vi.mocked(getRepositoryContent).mockReset()
    mountScene.mockReset()
    mountScene.mockResolvedValue(sceneHandle)
    createModel.mockReset()
    createModel.mockReturnValue(createScene(fixture))
    setSelection.mockReset()
    setPinnedRepository.mockReset()
    setMatchingIds.mockReset()
    focusNode.mockReset()
    focusCategory.mockReset()
    focusCategory.mockImplementation((id) => {
      mountScene.mock.lastCall?.[2].focusCategory?.(id)
      return true
    })
    cancelFocus.mockReset()
    setInputEnabled.mockReset()
    setSearchCandidate.mockReset()
    setHoverEnabled.mockReset()
    resetView.mockReset()
  })

  it('switches desktop sky modes by keyboard without reopening search', async () => {
    const wrapper = mount(App, { attachTo: document.body })
    await flushPromises()
    const sky = wrapper.getComponent(NebulaSky)
    const map = wrapper.get('.atlas-map')
    const shortcut = { code: 'KeyG', key: 'G', altKey: true, shiftKey: true }

    expect(sky.props('enabled')).toBe(true)
    await map.trigger('keydown', shortcut)
    expect(sky.props('enabled')).toBe(false)
    expect(window.localStorage.getItem('repoatlas.staticSky')).toBe('true')
    expect(wrapper.find('#cosmic-search-input').exists()).toBe(false)

    await map.trigger('keydown', { ...shortcut, repeat: true })
    expect(sky.props('enabled')).toBe(false)
    await map.trigger('keydown', shortcut)
    expect(sky.props('enabled')).toBe(true)
    wrapper.unmount()
  })

  it('keeps the nebula disabled on Android when the desktop shortcut is pressed', async () => {
    vi.stubGlobal('navigator', { userAgent: 'Mozilla/5.0 (Linux; Android 15)' })
    const wrapper = mount(App, { attachTo: document.body })
    await flushPromises()
    const sky = wrapper.getComponent(NebulaSky)

    expect(sky.props('enabled')).toBe(false)
    await wrapper.get('.atlas-map').trigger('keydown', {
      code: 'KeyG',
      key: 'G',
      altKey: true,
      shiftKey: true,
    })
    expect(sky.props('enabled')).toBe(false)
    expect(window.localStorage.getItem('repoatlas.staticSky')).toBeNull()
    wrapper.unmount()
  })

  it('opens type-to-search without a standing panel and activates the ranked star immediately', async () => {
    const wrapper = mount(App, { attachTo: document.body })
    await flushPromises()
    expect(wrapper.find('#cosmic-search-input').exists()).toBe(false)
    expect(wrapper.find('#atlas-search').exists()).toBe(false)
    const map = wrapper.get('.atlas-map')
    expect(map.attributes('tabindex')).toBe('0')

    await map.trigger('keydown', { key: 'v', isComposing: true })
    expect(wrapper.find('#cosmic-search-input').exists()).toBe(false)
    await map.trigger('keydown', { key: 'v' })

    const input = wrapper.get<HTMLInputElement>('#cosmic-search-input')
    expect(input.element.value).toBe('v')
    expect(document.activeElement).toBe(input.element)
    expect(setHoverEnabled).toHaveBeenLastCalledWith(false)
    expect(focusNode).not.toHaveBeenCalled()

    await input.setValue('https://github.com/vitejs/vite')
    expect(setSearchCandidate).toHaveBeenLastCalledWith('vite')
    expect(wrapper.get('.cosmic-search__candidate').text()).toBe('vitejs/vite')
    await input.trigger('keydown', { key: 'Enter' })
    expect(wrapper.get('.repository-dialog h2').attributes('aria-label')).toBe('vitejs/vite')
    expect(focusNode).not.toHaveBeenCalled()

    await wrapper.get('.repository-dialog h2').trigger('keydown', { key: 'Escape' })
    await input.trigger('keydown', { key: 'Escape' })
    expect(wrapper.find('#cosmic-search-input').exists()).toBe(false)
    expect(document.activeElement).toBe(map.element)
    expect(setHoverEnabled).toHaveBeenLastCalledWith(true)
    await map.trigger('keydown', { key: ' ' })
    expect(resetView).toHaveBeenCalledOnce()
    wrapper.unmount()
  })

  it('focuses a matching category without changing the query, filters, or route', async () => {
    const wrapper = mount(App, { attachTo: document.body })
    await flushPromises()
    await showSearchResults(wrapper)
    const categoryFocus = wrapper.get<HTMLButtonElement>('[aria-label="Focus Tools on map"]')
    expect(wrapper.find('[aria-label="Focus Templates on map"]').exists()).toBe(false)
    expect(categoryFocus.element.disabled).toBe(false)

    const box = wrapper.get<HTMLInputElement>(
      'input[aria-describedby="atlas-category-count-tools"]',
    )
    await box.setValue(true)
    await wrapper.get('#atlas-search').setValue('impossible query zxjq')
    expect(categoryFocus.element.disabled).toBe(true)
    await wrapper.get('#atlas-search').setValue('https://github.com/vitejs/vite')
    expect(categoryFocus.element.disabled).toBe(false)

    const originalLocation = window.location.href
    categoryFocus.element.focus()
    await categoryFocus.trigger('click', { detail: 0 })
    expect(focusCategory).toHaveBeenCalledExactlyOnceWith('tools')
    expect(wrapper.find('#cosmic-search-input').exists()).toBe(false)
    expect(wrapper.find('.repository-dialog').exists()).toBe(false)
    expect(window.location.href).toBe(originalLocation)
    expect(document.activeElement).toBe(wrapper.get('.atlas-map').element)

    await showSearchResults(wrapper)
    expect(wrapper.get<HTMLInputElement>('#atlas-search').element.value).toBe(
      'https://github.com/vitejs/vite',
    )
    expect(
      wrapper.get<HTMLInputElement>('input[aria-describedby="atlas-category-count-tools"]').element
        .checked,
    ).toBe(true)
    wrapper.unmount()
  })

  it('clears a transient repository highlight when the renderer accepts a category click', async () => {
    const wrapper = mount(App, { attachTo: document.body })
    await flushPromises()
    await wrapper.get('.atlas-search-entry').trigger('click')
    await wrapper.get('#cosmic-search-input').setValue('https://github.com/vitejs/vite')
    const focusResult = wrapper
      .findAll('button')
      .find((control) => control.text() === 'Focus in map')
    if (!focusResult) throw new Error('Missing repository focus control')
    await focusResult.trigger('click')
    expect(setSelection).toHaveBeenLastCalledWith('vite')

    const originalLocation = window.location.href
    mountScene.mock.lastCall?.[2].focusCategory?.('tools')
    expect(setSelection).toHaveBeenLastCalledWith(undefined)
    expect(window.location.href).toBe(originalLocation)
    expect(wrapper.find('.repository-dialog').exists()).toBe(false)
    wrapper.unmount()
  })

  it('leaves no search indicator after the last facet is removed', async () => {
    const wrapper = mount(App)
    await flushPromises()
    await wrapper.get('.atlas-search-entry').trigger('click')
    const button = (label: string) => {
      const match = wrapper.findAll('button').find((control) => control.text() === label)
      if (!match) throw new Error('Missing button ' + label)
      return match
    }
    await button('Results and filters').trigger('click')
    const starred = wrapper.findAll('label').find((label) => label.text() === 'Starred')
    if (!starred) throw new Error('Missing starred filter')
    await starred.get('input').setValue(true)
    await starred.get('input').setValue(false)
    await button('Focus in map').trigger('click')
    expect(wrapper.find('.atlas-scope').exists()).toBe(false)
    wrapper.unmount()
  })

  it('keeps one hover preview through the pointer gap and suppresses it on navigation', async () => {
    const wrapper = mount(App)
    await flushPromises()
    vi.useFakeTimers()
    const hover = mountScene.mock.lastCall?.[2].hoverNode
    if (!hover) throw new Error('Missing hover callback')

    const first = { id: 'vue', anchor: { x: 120, y: 120, width: 720, height: 480 } }
    const second = { id: 'vite', anchor: { x: 420, y: 120, width: 720, height: 480 } }
    hover(first)
    await vi.advanceTimersByTimeAsync(80)
    expect(wrapper.find('.repository-hover-card').exists()).toBe(false)
    hover(second)
    await vi.advanceTimersByTimeAsync(120)
    expect(wrapper.get('.repository-hover-card').text()).toContain('vitejs/vite')

    hover(null)
    await vi.advanceTimersByTimeAsync(140)
    await wrapper.get('.repository-hover-card').trigger('pointerenter', { pointerType: 'mouse' })
    await vi.advanceTimersByTimeAsync(125)
    expect(wrapper.get('.repository-hover-card').text()).toContain('vitejs/vite')

    hover(null, true)
    await wrapper.vm.$nextTick()
    expect(wrapper.find('.repository-hover-card').exists()).toBe(false)
    wrapper.unmount()
  })

  it('expands one hover surface, tracks its star, and switches pinned repositories', async () => {
    const wrapper = mount(App, { attachTo: document.body })
    vi.mocked(getRepositoryContent).mockImplementation((id) =>
      id === 'vite'
        ? {
            id,
            slug: 'vitejs/vite',
            owner: 'vitejs',
            name: 'vite',
            url: 'https://github.com/vitejs/vite',
            description: 'From GitHub',
            topics: ['Bundler', 'hmr'],
            defaultBranch: 'main',
            githubId: 1,
            readme: {
              sourceUrl: 'https://github.com/vitejs/vite/blob/main/README.md',
              file: `repository-content/${'b'.repeat(64)}.json`,
              path: 'README.md',
            },
          }
        : undefined,
    )
    await flushPromises()
    vi.useFakeTimers()
    const call = mountScene.mock.lastCall
    const vite = call?.[3].nodes.find(({ id }) => id === 'vite')
    const vue = call?.[3].nodes.find(({ id }) => id === 'vue')
    if (!call || !vite || !vue) throw new Error('Missing fixture nodes')
    const cb = call[2]
    const anchor = { id: 'vite', anchor: { x: 180, y: 120, width: 720, height: 480 } }
    cb.hoverNode?.(anchor)
    await vi.advanceTimersByTimeAsync(120)
    const shell = wrapper.get('.repository-hover-card')
    expect(shell.get('[aria-label="Topics"]').text()).toBe('Bundlerhmr')
    expect(shell.text()).not.toContain('External repository')
    cb.selectNode(vite)
    cb.positionPinnedRepository?.(anchor)
    await wrapper.vm.$nextTick()
    expect(wrapper.get('.repository-hover-card').element).toBe(shell.element)
    expect(wrapper.get('.repository-preview').attributes('data-card-mode')).toBe('anchored')
    expect(shell.get('[aria-label="Topics"]').text()).toBe('Bundlerhmr')
    const fetch = vi.fn<typeof globalThis.fetch>().mockImplementation(() => new Promise(() => {}))
    vi.stubGlobal('fetch', fetch)
    await shell.get('.repository-dialog__preview button').trigger('click')
    const scroller = shell.get<HTMLElement>('.repository-dialog__body').element
    scroller.scrollTop = 42

    cb.positionPinnedRepository?.(null)
    await wrapper.vm.$nextTick()
    expect(wrapper.get('.repository-preview').attributes('data-card-mode')).toBe('docked')
    cb.positionPinnedRepository?.(anchor)
    await wrapper.vm.$nextTick()
    expect(wrapper.get('.repository-preview').attributes('data-card-mode')).toBe('anchored')
    expect(shell.get('.repository-dialog__body').element).toBe(scroller)
    expect(scroller.scrollTop).toBe(42)

    cb.selectNode(vue)
    await wrapper.vm.$nextTick()
    expect(fetch.mock.calls[0]?.[1]?.signal?.aborted).toBe(true)
    expect(wrapper.get('.repository-dialog h2').attributes('aria-label')).toBe('vuejs/core')
    expect(wrapper.find('[aria-label="Topics"]').exists()).toBe(false)
    expect(setInputEnabled).not.toHaveBeenCalled()
    expect(location.hash).toBe('#repo/vue')
    cb.activateEmptySpace?.()
    await wrapper.vm.$nextTick()
    expect(wrapper.find('.repository-dialog').exists()).toBe(false)
    expect(location.hash).toBe('')
    wrapper.unmount()
  })

  it('passes the generated catalog to the runtime model', async () => {
    createModel.mockImplementationOnce(createScene)
    const wrapper = mount(App)
    await flushPromises()

    expect(createModel).toHaveBeenCalledExactlyOnceWith(generatedAtlas)
    expect(wrapper.get('h1').text()).toBe(generatedAtlas.config.title)
    const count = generatedAtlas.repositories.length
    expect(wrapper.text()).toContain(`${count} repositories`)
    if (count === 0) {
      expect(mountScene).not.toHaveBeenCalled()
    } else {
      expect(mountScene.mock.lastCall?.[3].nodes).toHaveLength(count)
    }
    wrapper.unmount()
  })

  it('mounts a canvas, then removes it before mounting a new scene', async () => {
    mountScene.mockImplementation(async (host, signal) => {
      const canvas = document.createElement('canvas')
      host.append(canvas)
      signal.addEventListener('abort', () => canvas.remove(), { once: true })
      return sceneHandle
    })
    const container = document.createElement('div')
    const first = mount(App, { attachTo: container })

    await flushPromises()
    expect(first.get('h1').text()).toBe(fixture.config.title)
    expect(first.text()).toContain(`${fixture.repositories.length} repositories`)
    expect(mountScene.mock.lastCall?.[3].nodes).toHaveLength(fixture.repositories.length)
    expect(container.querySelectorAll('.atlas-canvas canvas')).toHaveLength(1)
    expect(first.find('.atlas-status').exists()).toBe(false)

    first.unmount()
    expect(container.querySelectorAll('.atlas-canvas canvas')).toHaveLength(0)
    expect(mountScene.mock.calls[0]?.[1].aborted).toBe(true)

    const second = mount(App, { attachTo: container })
    await flushPromises()
    expect(container.querySelectorAll('.atlas-canvas canvas')).toHaveLength(1)
    second.unmount()
  })

  it('announces an initialization failure', async () => {
    mountScene.mockRejectedValueOnce(new Error('WebGL unavailable'))
    const wrapper = mount(App)

    expect(wrapper.get('.atlas-status').text()).toBe('Loading the map…')
    await flushPromises()
    expect(wrapper.get('[role="alert"]').text()).toContain('The map renderer could not start')
    expect(wrapper.find('.atlas-status[role="status"]').exists()).toBe(false)
    expect(wrapper.find('[aria-label="Focus Tools on map"]').exists()).toBe(false)
    wrapper.unmount()
  })

  it('keeps projected map labels decorative while the profile is pinned', async () => {
    const wrapper = mount(App)
    await flushPromises()
    const call = mountScene.mock.lastCall
    const node = call?.[3].nodes.find(({ id }) => id === 'vue')
    if (!call || !node) throw new Error('Missing Vue catalog node')
    const callbacks = call[2]
    expect(wrapper.find('.atlas-node-label').exists()).toBe(false)

    const layout = {
      id: 'vue',
      name: 'core',
      x: 120,
      y: 80,
      width: 35,
      height: 19,
      active: true,
    }
    callbacks.positionLabels?.([layout])
    await wrapper.vm.$nextTick()
    const label = wrapper.get('.atlas-node-label')
    expect(label.text()).toBe('core')
    expect(label.attributes('data-node-id')).toBe('vue')
    expect(label.attributes('style')).toContain('left: 120px')
    expect(wrapper.get('.atlas-labels').attributes('aria-hidden')).toBe('true')

    callbacks.positionLabels?.([{ ...layout, x: 75 }])
    await wrapper.vm.$nextTick()
    expect(label.attributes('style')).toContain('left: 75px')

    callbacks.selectNode(node)
    await wrapper.vm.$nextTick()
    expect(wrapper.find('.atlas-node-label').exists()).toBe(true)
    expect(wrapper.get('.repository-dialog a').attributes('href')).toBe(
      'https://github.com/vuejs/core',
    )
    wrapper.unmount()
  })

  it('selects a ranked repository and gives keyboard users focus in its details', async () => {
    const wrapper = mount(App, { attachTo: document.body })
    await flushPromises()
    await showSearchResults(wrapper)
    expect(wrapper.get('label[for="atlas-search"]').text()).toBe('Search repositories')
    setSelection.mockClear()

    await wrapper.get('#atlas-search').setValue('https://github.com/vitejs/vite')
    expect(wrapper.get('#atlas-result-count').text()).toBe('1 of 3 repositories')
    setInputEnabled.mockClear()
    const result = wrapper.get<HTMLButtonElement>('[data-repository-id="vite"]')
    result.element.focus()
    await result.trigger('click', { detail: 0 })

    expect(setSelection).toHaveBeenCalledExactlyOnceWith('vite')
    expect(focusNode).not.toHaveBeenCalled()
    expect(setInputEnabled).not.toHaveBeenCalled()
    expect(wrapper.find('dialog').exists()).toBe(false)
    expect(setPinnedRepository).toHaveBeenLastCalledWith('vite')
    const dialog = wrapper.get('.repository-dialog')
    const title = dialog.get('h2')
    expect(title.attributes('aria-label')).toBe('vitejs/vite')
    expect(dialog.attributes('aria-labelledby')).toBe(title.attributes('id'))
    expect(dialog.get('.repository-dialog__description').text()).toBe(
      'Build and preview web projects.',
    )
    expect(dialog.find('[aria-label="Topics"]').exists()).toBe(false)
    const link = dialog.get('a')
    expect(link.attributes('aria-label')).toBe('Open vitejs/vite on GitHub')
    expect(link.attributes('href')).toBe('https://github.com/vitejs/vite')
    expect(link.attributes('target')).toBe('_blank')
    expect(link.attributes('rel')).toBe('noopener noreferrer')
    expect(document.activeElement).toBe(title.element)

    expect(dialog.find('[aria-label="Close repository details"]').exists()).toBe(false)
    await title.trigger('keydown', { key: 'Escape' })
    await flushPromises()
    expect(setSelection).toHaveBeenLastCalledWith(undefined)
    expect(setPinnedRepository).toHaveBeenLastCalledWith(undefined)
    expect(setInputEnabled).not.toHaveBeenCalled()
    expect(wrapper.find('.repository-dialog').exists()).toBe(false)
    expect(document.activeElement).toBe(result.element)
    wrapper.unmount()
  })

  it('finds upstream topics beyond the five displayed while continuing to match curated tags', async () => {
    vi.mocked(getRepositoryContent).mockImplementation((id) =>
      id === 'vite'
        ? {
            id,
            slug: 'vitejs/vite',
            owner: 'vitejs',
            name: 'vite',
            url: 'https://github.com/vitejs/vite',
            description: null,
            topics: ['vite', 'bundler', 'hmr', 'dev', 'frontend', 'EcoSystem'],
            defaultBranch: 'main',
            githubId: 1,
          }
        : undefined,
    )
    const wrapper = mount(App)
    await flushPromises()
    await showSearchResults(wrapper)
    const search = wrapper.get('#atlas-search')
    await search.setValue('ecosystem build')
    expect(wrapper.findAll('[data-repository-id]')).toHaveLength(1)
    await wrapper.get('[data-repository-id="vite"]').trigger('click')
    expect(wrapper.get('.repository-dialog [aria-label="Topics"]').text()).not.toContain(
      'EcoSystem',
    )
    wrapper.unmount()
  })

  it('updates ranked results, category counts, and the archived filter', async () => {
    const wrapper = mount(App)
    await flushPromises()
    await showSearchResults(wrapper)

    const ids = () =>
      wrapper.findAll('[data-repository-id]').map((item) => item.attributes('data-repository-id'))
    const check = (label: string) => {
      const item = wrapper
        .findAll('label')
        .find((item) => item.text().toLowerCase() === label.toLowerCase())
      if (!item) throw new Error(`Missing filter ${label}`)
      return item.get('input')
    }

    expect(ids()).toEqual(['vite', 'vue'])
    expect(wrapper.get('#atlas-category-count-tools').text()).toBe('2 / 3')
    await check('Templates').setValue(true)
    expect(ids()).toEqual(['vite'])
    await check('Owned').setValue(true)
    expect(ids()).toEqual([])
    expect(wrapper.get('#atlas-results').text()).toBe(
      'No repositories match. Try a different search or adjust the filters.',
    )

    const clearFilters = wrapper
      .findAll('button')
      .find((button) => button.text() === 'Clear filters')
    if (!clearFilters) throw new Error('Missing clear filters button')
    await clearFilters.trigger('click')
    await check('Include archived').setValue(true)
    expect(ids()).toEqual(['legacy', 'vite', 'vue'])
    expect(wrapper.get('#atlas-category-count-tools').text()).toBe('3 / 3')
    await check('components').setValue(true)
    expect(ids()).toEqual(['legacy', 'vue'])
    await check('javascript').setValue(true)
    expect(ids()).toEqual(['vue'])
    wrapper.unmount()
  })

  it('keeps excluded profiles open and reveals them with compatible filters', async () => {
    const wrapper = mount(App, { attachTo: document.body })
    await flushPromises()
    await showSearchResults(wrapper)
    await wrapper.get('[data-repository-id="vue"]').trigger('click')
    const starred = wrapper.findAll('label').find((label) => label.text() === 'Starred')
    if (!starred) throw new Error('Missing starred filter')
    await starred.get('input').setValue(true)
    await wrapper.get('#atlas-search').setValue('vite')

    expect(wrapper.find('[data-repository-id="vue"]').exists()).toBe(false)
    expect(wrapper.get('.repository-dialog h2').attributes('aria-label')).toBe('vuejs/core')
    expect(setSelection).toHaveBeenLastCalledWith(undefined)
    expect(setInputEnabled).not.toHaveBeenCalled()

    const recovery = wrapper.get('.repository-dialog__outside-results')
    expect(recovery.text()).toContain('outside the current results')
    await recovery.get('button').trigger('click')
    expect(wrapper.find('.repository-dialog__outside-results').exists()).toBe(false)
    expect(wrapper.get<HTMLInputElement>('#atlas-search').element.value).toBe('')
    expect(wrapper.get('[data-repository-id="vue"]').attributes('aria-pressed')).toBe('true')
    expect(starred.get<HTMLInputElement>('input').element.checked).toBe(true)
    expect(setSelection).toHaveBeenLastCalledWith('vue')
    expect(document.activeElement).toBe(wrapper.get('.repository-dialog h2').element)
    wrapper.unmount()
  })

  it('renders authored metadata as text', async () => {
    const description = '<em>Curated description</em>'
    const model = createScene({
      ...fixture,
      repositories: fixture.repositories.map((repo) =>
        repo.id === 'vue' ? { ...repo, description } : repo,
      ),
    })
    createModel.mockReturnValueOnce(model)
    const wrapper = mount(App)
    await flushPromises()
    await showSearchResults(wrapper)
    await wrapper.get('[data-repository-id="vue"]').trigger('click')

    expect(wrapper.get('.repository-dialog__description').text()).toBe(description)
    expect(wrapper.find('.repository-dialog em').exists()).toBe(false)
    wrapper.unmount()
  })

  it('keeps search, filters, and the repository link usable when WebGL is unavailable', async () => {
    mountScene.mockRejectedValueOnce(new Error('WebGL unavailable'))
    const wrapper = mount(App)
    await flushPromises()
    expect(wrapper.get('[role="alert"]').text()).toContain('The map renderer could not start')

    await wrapper.get('#atlas-search').setValue('interactive interfaces')
    await wrapper.get('[data-repository-id="vue"]').trigger('click')
    expect(wrapper.get('.repository-dialog a').attributes('href')).toBe(
      'https://github.com/vuejs/core',
    )
    expect(setSelection).not.toHaveBeenCalled()
    await wrapper.get('.repository-dialog__summary').trigger('click')
    expect(wrapper.find('.repository-dialog').exists()).toBe(true)
    await wrapper.get('.atlas').trigger('click')
    expect(wrapper.find('.repository-dialog').exists()).toBe(false)
    wrapper.unmount()
  })

  it.each([false, true])(
    'handles keyboard selection before the renderer is ready (unmount=%s)',
    async (unmount) => {
      let finish!: (selection: AtlasSceneSelection) => void
      mountScene.mockReturnValueOnce(
        new Promise((resolve) => {
          finish = resolve
        }),
      )

      const wrapper = mount(App)
      await flushPromises()
      await showSearchResults(wrapper)
      await wrapper.get('[data-repository-id="vue"]').trigger('click')
      await wrapper.get('[data-repository-id="vite"]').trigger('click')
      expect(wrapper.findAll('.repository-dialog')).toHaveLength(1)
      expect(wrapper.get('.repository-dialog h2').attributes('aria-label')).toBe('vitejs/vite')
      expect(setSelection).not.toHaveBeenCalled()
      if (unmount) wrapper.unmount()

      finish(sceneHandle)
      await flushPromises()
      if (unmount) {
        expect(setSelection).not.toHaveBeenCalled()
        expect(setInputEnabled).not.toHaveBeenCalled()
      } else {
        expect(setSelection).toHaveBeenCalledExactlyOnceWith('vite')
        expect(setInputEnabled).not.toHaveBeenCalled()
        expect(focusNode).not.toHaveBeenCalled()
        wrapper.unmount()
      }
    },
  )

  it('gives a late-mounted map the latest complete matching set and follows subsequent queries', async () => {
    let finish!: (selection: AtlasSceneSelection) => void
    mountScene.mockReturnValueOnce(
      new Promise((resolve) => {
        finish = resolve
      }),
    )

    const wrapper = mount(App)
    await flushPromises()
    await showSearchResults(wrapper)
    await wrapper.get('[data-repository-id="vue"]').trigger('click')
    await wrapper.get('#atlas-search').setValue('https://github.com/vitejs/vite')
    expect(setMatchingIds).not.toHaveBeenCalled()

    finish(sceneHandle)
    await flushPromises()
    expect(setMatchingIds).toHaveBeenCalledExactlyOnceWith(new Set(['vite']))
    expect(focusNode).not.toHaveBeenCalled()
    expect(wrapper.get('.repository-dialog h2').attributes('aria-label')).toBe('vuejs/core')

    await wrapper.get('#atlas-search').setValue('https://github.com/vuejs/core')
    expect(setMatchingIds).toHaveBeenLastCalledWith(new Set(['vue']))
    expect(wrapper.find('[data-repository-id="vite"]').exists()).toBe(false)
    wrapper.unmount()
  })

  it('closes on Escape and restores map focus if the map was the opener', async () => {
    const wrapper = mount(App, { attachTo: document.body })
    await flushPromises()
    const call = mountScene.mock.lastCall
    const node = call?.[3].nodes.find(({ id }) => id === 'vue')
    if (!call || !node) throw new Error('Missing Vue catalog node')
    call[2].selectNode(node)
    await wrapper.vm.$nextTick()

    const escape = new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true })
    expect(wrapper.get('.repository-dialog').element.dispatchEvent(escape)).toBe(false)
    await flushPromises()
    expect(wrapper.find('.repository-dialog').exists()).toBe(false)
    expect(document.activeElement).toBe(wrapper.get('.atlas-map').element)
    wrapper.unmount()
  })

  it('opens a direct repository link immediately and honors route changes during scene initialization', async () => {
    window.history.replaceState(null, '', '/RepoAtlas/#repo/vue')
    let finish!: (selection: AtlasSceneSelection) => void
    mountScene.mockReturnValueOnce(
      new Promise((resolve) => {
        finish = resolve
      }),
    )

    const wrapper = mount(App)
    await flushPromises()
    expect(wrapper.get('.repository-dialog h2').attributes('aria-label')).toBe('vuejs/core')
    const original = wrapper.get('.repository-hover-card').element
    expect(focusNode).not.toHaveBeenCalled()

    window.history.pushState(null, '', '#repo/vite')
    window.dispatchEvent(new PopStateEvent('popstate'))
    await wrapper.vm.$nextTick()
    expect(wrapper.get('.repository-dialog h2').attributes('aria-label')).toBe('vitejs/vite')
    expect(wrapper.get('.repository-hover-card').element).toBe(original)

    finish(sceneHandle)
    await flushPromises()
    expect(setSelection).toHaveBeenLastCalledWith('vite')
    expect(setInputEnabled).not.toHaveBeenCalled()
    expect(focusNode).not.toHaveBeenCalled()
    const historyLength = window.history.length

    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }))
    await wrapper.vm.$nextTick()
    expect(window.location.pathname).toBe('/RepoAtlas/')
    expect(window.location.hash).toBe('')
    expect(window.history.length).toBe(historyLength)
    wrapper.unmount()
  })

  it('reports invalid and missing repository links while keeping search usable', async () => {
    window.history.replaceState(null, '', '#repo/%zz')
    const wrapper = mount(App)
    await flushPromises()
    expect(wrapper.get('.atlas-link-error').text()).toBe('This atlas link is invalid.')
    expect(wrapper.find('.repository-dialog').exists()).toBe(false)

    window.history.pushState(null, '', '#repo/missing')
    window.dispatchEvent(new HashChangeEvent('hashchange'))
    await wrapper.vm.$nextTick()
    expect(wrapper.get('.atlas-link-error').text()).toContain('no longer in the catalog')
    await showSearchResults(wrapper)

    await wrapper.get('[data-repository-id="vite"]').trigger('click')
    expect(wrapper.get('.repository-dialog h2').attributes('aria-label')).toBe('vitejs/vite')
    expect(wrapper.find('.atlas-link-error').exists()).toBe(false)
    expect(window.location.hash).toBe('#repo/vite')
    wrapper.unmount()
  })

  it('copies the current GitHub link and ignores results from a previous repository', async () => {
    window.history.replaceState(null, '', '/RepoAtlas/#repo/vue')
    const wrapper = mount(App, { attachTo: document.body })
    await flushPromises()
    const writeText = vi.fn<(url: string) => Promise<void>>().mockResolvedValue(undefined)
    vi.stubGlobal('navigator', { clipboard: { writeText } })
    const title = () => wrapper.get('.repository-dialog h2 button')
    const status = () => wrapper.get('.repository-dialog [role="status"]')

    await title().trigger('click')
    await flushPromises()
    expect(writeText).toHaveBeenLastCalledWith('https://github.com/vuejs/core')
    expect(document.activeElement).toBe(title().element)
    expect(status().text()).toBe('Saved to clipboard')

    vi.stubGlobal('navigator', {})
    await title().trigger('click')
    await flushPromises()
    const field = wrapper.get<HTMLInputElement>('.repository-dialog input[readonly]').element
    expect(field.value).toBe('https://github.com/vuejs/core')
    expect(document.activeElement).toBe(field)
    expect(field.selectionStart).toBe(0)
    expect(field.selectionEnd).toBe(field.value.length)

    let reject!: () => void
    writeText.mockReturnValueOnce(
      new Promise((_, fail) => {
        reject = () => fail(new Error('Clipboard rejected'))
      }),
    )
    vi.stubGlobal('navigator', { clipboard: { writeText } })
    await title().trigger('click')
    window.history.pushState(null, '', '#repo/vite')
    window.dispatchEvent(new PopStateEvent('popstate'))
    await wrapper.vm.$nextTick()
    const nextHeading = wrapper.get('.repository-dialog h2')
    reject()
    await flushPromises()
    expect(nextHeading.attributes('aria-label')).toBe('vitejs/vite')
    expect(document.activeElement).toBe(nextHeading.element)
    expect(wrapper.find('.repository-dialog input[readonly]').exists()).toBe(false)
    expect(status().text()).toBe('')
    wrapper.unmount()
  })

  it('distinguishes a catalog error from a renderer failure', async () => {
    createModel.mockImplementationOnce(() => {
      throw new Error('Invalid catalog')
    })
    const wrapper = mount(App)
    await flushPromises()
    expect(wrapper.get('[role="alert"]').text()).toBe('The published catalog could not be loaded.')
    expect(wrapper.find('#atlas-search').exists()).toBe(false)
    expect(mountScene).not.toHaveBeenCalled()
    wrapper.unmount()
  })

  it('shows an empty state without starting the renderer', async () => {
    createModel.mockReturnValueOnce(
      createScene({
        ...fixture,
        repositories: [],
        relationships: [],
        layout: { ...fixture.layout, nodes: [], clusters: [] },
      }),
    )
    const wrapper = mount(App)
    await flushPromises()
    expect(wrapper.get('[role="status"]').text()).toBe('The catalog has no repositories yet.')
    expect(wrapper.find('#atlas-search').exists()).toBe(false)
    expect(mountScene).not.toHaveBeenCalled()
    wrapper.unmount()
  })

  it('aborts pending initialization when unmounted', async () => {
    mountScene.mockImplementationOnce(
      (_, signal) =>
        new Promise((_, reject) => {
          signal.addEventListener('abort', () => reject(signal.reason), { once: true })
        }),
    )
    const wrapper = mount(App)
    await flushPromises()
    const signal = mountScene.mock.calls[0]?.[1]

    expect(signal?.aborted).toBe(false)
    wrapper.unmount()
    await flushPromises()
    expect(signal?.aborted).toBe(true)
  })
})
