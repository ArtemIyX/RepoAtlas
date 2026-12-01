import { flushPromises, mount, type VueWrapper } from '@vue/test-utils'
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import App from '../App.vue'
import NebulaSky from '../components/NebulaSky.vue'
import RepositoryDetailsDialog from '../components/RepositoryDetailsDialog.vue'
import generatedAtlas from '../generated/atlas.json'
import { createAtlasSceneModel } from '../atlas/createAtlasSceneModel'
import { mountAtlasScene, type AtlasSceneSelection } from '../atlas/mountAtlasScene'
import type { GeneratedAtlas } from '../domain/generatedAtlas'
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

const mountScene = vi.mocked(mountAtlasScene)
const createModel = vi.mocked(createAtlasSceneModel)
const setSelection = vi.fn<AtlasSceneSelection['setSelection']>()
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

const dialogPrototype = HTMLDialogElement.prototype
const nativeDialogMethods = new Map(
  ['showModal', 'close'].map((name) => [
    name,
    Object.getOwnPropertyDescriptor(dialogPrototype, name),
  ]),
)

beforeAll(() => {
  Object.defineProperties(dialogPrototype, {
    showModal: {
      configurable: true,
      value(this: HTMLDialogElement) {
        this.open = true
      },
    },
    close: {
      configurable: true,
      value(this: HTMLDialogElement) {
        this.open = false
      },
    },
  })
})

afterAll(() => {
  for (const [name, descriptor] of nativeDialogMethods) {
    if (descriptor) Object.defineProperty(dialogPrototype, name, descriptor)
    else Reflect.deleteProperty(dialogPrototype, name)
  }
})

afterEach(() => {
  vi.unstubAllGlobals()
  vi.useRealTimers()
  window.localStorage.removeItem('repoatlas.staticSky')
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
    window.history.replaceState(null, '', window.location.pathname)
    mountScene.mockReset()
    mountScene.mockResolvedValue(sceneHandle)
    createModel.mockReset()
    createModel.mockReturnValue(createScene(fixture))
    setSelection.mockReset()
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
    expect(wrapper.get('dialog[open] h2').text()).toBe('vitejs/vite')
    expect(focusNode).not.toHaveBeenCalled()

    await wrapper.get('dialog header button').trigger('click')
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
    expect(wrapper.find('dialog').exists()).toBe(false)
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
    expect(wrapper.find('dialog').exists()).toBe(false)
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
    await vi.advanceTimersByTimeAsync(50)
    await wrapper.get('.repository-hover-card').trigger('pointerenter', { pointerType: 'mouse' })
    await vi.advanceTimersByTimeAsync(125)
    expect(wrapper.get('.repository-hover-card').text()).toContain('vitejs/vite')

    hover(null, true)
    await wrapper.vm.$nextTick()
    expect(wrapper.find('.repository-hover-card').exists()).toBe(false)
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

  it('shows the selected label and hides it when its anchor leaves the map', async () => {
    const wrapper = mount(App)
    await flushPromises()
    const call = mountScene.mock.lastCall
    const node = call?.[3].nodes.find(({ id }) => id === 'vue')
    if (!call || !node) throw new Error('Missing Vue catalog node')
    const callbacks = call[2]
    expect(wrapper.find('.atlas-node-label').exists()).toBe(false)

    callbacks.selectNode(node)
    callbacks.positionLabel({ x: 120, y: 80, width: 400, height: 300 })
    await wrapper.vm.$nextTick()
    const label = wrapper.get('.atlas-node-label')
    expect(label.text()).toBe('vuejs/core')
    expect(label.attributes('data-node-id')).toBe('vue')
    expect(label.attributes('style')).toContain('--anchor-x: 120px')
    expect(wrapper.find('[data-repository-id="vue"]').exists()).toBe(false)
    expect(wrapper.get('dialog[open] h2').text()).toBe('vuejs/core')
    expect(wrapper.get('dialog a').attributes('href')).toBe('https://github.com/vuejs/core')

    callbacks.positionLabel({ x: 75, y: 40, width: 400, height: 300 })
    await wrapper.vm.$nextTick()
    expect(label.attributes('style')).toContain('--anchor-x: 75px')

    callbacks.positionLabel(null)
    await wrapper.vm.$nextTick()
    expect(wrapper.find('.atlas-node-label').exists()).toBe(false)
    expect(wrapper.get('dialog[open] h2').text()).toBe('vuejs/core')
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
    expect(setInputEnabled).toHaveBeenCalledExactlyOnceWith(false)
    const dialog = wrapper.get('dialog[open]')
    const title = dialog.get('h2')
    expect(title.text()).toBe('vitejs/vite')
    expect(dialog.attributes('aria-labelledby')).toBe(title.attributes('id'))
    expect(dialog.get('.repository-dialog__purpose').text()).toBe(
      fixture.repositories.find(({ id }) => id === 'vite')?.purpose,
    )
    expect(dialog.text()).toContain('Tools, Templates')
    expect(dialog.text()).toContain('Related repositories')
    const link = dialog.get('a')
    expect(link.text()).toBe('Open on GitHub')
    expect(link.attributes('href')).toBe('https://github.com/vitejs/vite')
    expect(document.activeElement).toBe(title.element)

    await dialog.get('header button').trigger('click')
    await flushPromises()
    expect(setSelection).toHaveBeenLastCalledWith(undefined)
    expect(setInputEnabled).toHaveBeenLastCalledWith(true)
    expect(wrapper.find('dialog').exists()).toBe(false)
    expect(document.activeElement).toBe(result.element)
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

  it('keeps selection details while excluded and reveals the repository with compatible filters', async () => {
    const wrapper = mount(App)
    await flushPromises()
    await showSearchResults(wrapper)
    await wrapper.get('[data-repository-id="vue"]').trigger('click')
    const starred = wrapper.findAll('label').find((label) => label.text() === 'Starred')
    if (!starred) throw new Error('Missing starred filter')
    await starred.get('input').setValue(true)
    await wrapper.get('#atlas-search').setValue('vite')

    expect(wrapper.find('[data-repository-id="vue"]').exists()).toBe(false)
    expect(wrapper.get('dialog[open] h2').text()).toBe('vuejs/core')
    expect(wrapper.get('dialog[open]').text()).toContain('outside the current results')
    expect(wrapper.get('dialog .repository-dialog__actions').text()).not.toContain('Focus in map')
    expect(setSelection).toHaveBeenLastCalledWith(undefined)

    const reveal = wrapper.findAll('button').find((button) => button.text() === 'Show in results')
    if (!reveal) throw new Error('Missing reveal button')
    await reveal.trigger('click')
    expect(wrapper.get<HTMLInputElement>('#atlas-search').element.value).toBe('')
    expect(wrapper.get('[data-repository-id="vue"]').attributes('aria-pressed')).toBe('true')
    expect(starred.get<HTMLInputElement>('input').element.checked).toBe(true)
    expect(setSelection).toHaveBeenLastCalledWith('vue')
    wrapper.unmount()
  })

  it('renders authored metadata as text', async () => {
    const purpose = '<em>Curated purpose</em>'
    const model = createScene({
      ...fixture,
      repositories: fixture.repositories.map((repo) =>
        repo.id === 'vue' ? { ...repo, purpose } : repo,
      ),
    })
    createModel.mockReturnValueOnce(model)
    const wrapper = mount(App)
    await flushPromises()
    await showSearchResults(wrapper)
    await wrapper.get('[data-repository-id="vue"]').trigger('click')

    expect(wrapper.get('.repository-dialog__purpose').text()).toBe(purpose)
    expect(wrapper.find('dialog em').exists()).toBe(false)
    wrapper.unmount()
  })

  it('keeps search, filters, and the repository link usable when WebGL is unavailable', async () => {
    mountScene.mockRejectedValueOnce(new Error('WebGL unavailable'))
    const wrapper = mount(App)
    await flushPromises()
    expect(wrapper.get('[role="alert"]').text()).toContain('The map renderer could not start')

    await wrapper.get('#atlas-search').setValue('interactive interfaces')
    await wrapper.get('[data-repository-id="vue"]').trigger('click')
    expect(wrapper.get('dialog[open] a').attributes('href')).toBe('https://github.com/vuejs/core')
    expect(setSelection).not.toHaveBeenCalled()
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
      expect(wrapper.findAll('dialog[open]')).toHaveLength(1)
      expect(wrapper.get('dialog[open] h2').text()).toBe('vitejs/vite')
      expect(setSelection).not.toHaveBeenCalled()
      if (unmount) wrapper.unmount()

      finish(sceneHandle)
      await flushPromises()
      if (unmount) {
        expect(setSelection).not.toHaveBeenCalled()
        expect(setInputEnabled).not.toHaveBeenCalled()
      } else {
        expect(setSelection).toHaveBeenCalledExactlyOnceWith('vite')
        expect(setInputEnabled).toHaveBeenCalledExactlyOnceWith(false)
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
    expect(wrapper.get('dialog[open] h2').text()).toBe('vuejs/core')

    await wrapper.get('#atlas-search').setValue('https://github.com/vuejs/core')
    expect(setMatchingIds).toHaveBeenLastCalledWith(new Set(['vue']))
    expect(wrapper.find('[data-repository-id="vite"]').exists()).toBe(false)
    wrapper.unmount()
  })

  it('closes on dialog cancellation and restores map focus if the map was the opener', async () => {
    const wrapper = mount(App, { attachTo: document.body })
    await flushPromises()
    const call = mountScene.mock.lastCall
    const node = call?.[3].nodes.find(({ id }) => id === 'vue')
    if (!call || !node) throw new Error('Missing Vue catalog node')
    call[2].selectNode(node)
    await wrapper.vm.$nextTick()

    const cancel = new Event('cancel', { cancelable: true })
    expect(wrapper.get('dialog[open]').element.dispatchEvent(cancel)).toBe(false)
    await flushPromises()
    expect(wrapper.find('dialog').exists()).toBe(false)
    expect(document.activeElement).toBe(wrapper.get('.atlas-map').element)
    wrapper.unmount()
  })

  it('closes details before focusing the map and preserves the highlight through reset', async () => {
    const wrapper = mount(App, { attachTo: document.body })
    await flushPromises()
    await showSearchResults(wrapper)

    await wrapper.get('[data-repository-id="vite"]').trigger('click')
    expect(focusNode).not.toHaveBeenCalled()
    const focus = wrapper.get('dialog[open] .repository-dialog__actions button')
    expect(focus.text()).toBe('Focus in map')
    focusNode.mockImplementationOnce(() => {
      expect(wrapper.find('dialog').exists()).toBe(false)
      expect(setInputEnabled).toHaveBeenLastCalledWith(true)
    })
    await focus.trigger('click')
    await flushPromises()
    expect(focusNode).toHaveBeenCalledExactlyOnceWith('vite')
    expect(document.activeElement).toBe(wrapper.get('[aria-label="Repository map"]').element)

    await wrapper.get('.atlas-map').trigger('keydown', { key: 'Home' })
    expect(resetView).toHaveBeenCalledOnce()
    expect(setSelection).toHaveBeenLastCalledWith('vite')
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
    expect(wrapper.get('dialog[open] h2').text()).toBe('vuejs/core')
    const original = wrapper.get('dialog').element
    expect(focusNode).not.toHaveBeenCalled()

    window.history.pushState(null, '', '#repo/vite')
    window.dispatchEvent(new PopStateEvent('popstate'))
    await wrapper.vm.$nextTick()
    expect(wrapper.get('dialog[open] h2').text()).toBe('vitejs/vite')
    expect(wrapper.get('dialog').element).toBe(original)

    finish(sceneHandle)
    await flushPromises()
    expect(setSelection).toHaveBeenLastCalledWith('vite')
    expect(setInputEnabled).toHaveBeenLastCalledWith(false)
    expect(focusNode).not.toHaveBeenCalled()
    const historyLength = window.history.length

    await wrapper.get('dialog header button').trigger('click')
    expect(window.location.pathname).toBe('/RepoAtlas/')
    expect(window.location.hash).toBe('')
    expect(window.history.length).toBe(historyLength)
    wrapper.unmount()
  })

  it('consumes a star click origin once without reusing it for the next history route', async () => {
    const wrapper = mount(App)
    await flushPromises()
    const call = mountScene.mock.lastCall
    const node = call?.[3].nodes.find(({ id }) => id === 'vue')
    if (!call || !node) throw new Error('Missing Vue node callback')
    const origin = { x: 120, y: 84, radius: 8 }

    call[2].selectNode(node, origin)
    await wrapper.vm.$nextTick()
    const details = wrapper.getComponent(RepositoryDetailsDialog)
    expect(details.props('origin')).toEqual(origin)
    expect(details.props('accent')).toMatch(/^#[0-9a-f]{6}$/i)

    window.history.pushState(null, '', '#repo/vite')
    window.dispatchEvent(new PopStateEvent('popstate'))
    await wrapper.vm.$nextTick()
    expect(details.props('details').repository.id).toBe('vite')
    expect(details.props('origin')).toBeUndefined()
    wrapper.unmount()
  })

  it('reports invalid and missing repository links while keeping search usable', async () => {
    window.history.replaceState(null, '', '#repo/%zz')
    const wrapper = mount(App)
    await flushPromises()
    expect(wrapper.get('.atlas-link-error').text()).toBe('This atlas link is invalid.')
    expect(wrapper.find('dialog').exists()).toBe(false)

    window.history.pushState(null, '', '#repo/missing')
    window.dispatchEvent(new HashChangeEvent('hashchange'))
    await wrapper.vm.$nextTick()
    expect(wrapper.get('.atlas-link-error').text()).toContain('no longer in the catalog')
    await showSearchResults(wrapper)

    await wrapper.get('[data-repository-id="vite"]').trigger('click')
    expect(wrapper.get('dialog[open] h2').text()).toBe('vitejs/vite')
    expect(wrapper.find('.atlas-link-error').exists()).toBe(false)
    expect(window.location.hash).toBe('#repo/vite')
    wrapper.unmount()
  })

  it('follows a related repository in the same dialog without changing filters', async () => {
    const wrapper = mount(App)
    await flushPromises()
    await showSearchResults(wrapper)
    await wrapper.get('#atlas-search').setValue('https://github.com/vuejs/core')
    await wrapper.get('[data-repository-id="vue"]').trigger('click')
    const original = wrapper.get('dialog').element
    const relation = wrapper.get('dialog .repository-dialog__relationships a')
    expect(new URL(relation.attributes('href') ?? '').hash).toBe('#repo/vite')

    await relation.trigger('click')
    expect(wrapper.get('dialog').element).toBe(original)
    expect(wrapper.get('dialog[open] h2').text()).toBe('vitejs/vite')
    expect(window.location.hash).toBe('#repo/vite')
    expect(wrapper.get<HTMLInputElement>('#atlas-search').element.value).toBe(
      'https://github.com/vuejs/core',
    )
    expect(wrapper.get('dialog').text()).toContain('outside the current results')
    expect(focusNode).not.toHaveBeenCalled()
    wrapper.unmount()
  })

  it('copies the current links and exposes a selectable URL when the clipboard is unavailable', async () => {
    window.history.replaceState(null, '', '/RepoAtlas/#repo/vue')
    const wrapper = mount(App, { attachTo: document.body })
    await flushPromises()
    const writeText = vi.fn<(url: string) => Promise<void>>().mockResolvedValue(undefined)
    vi.stubGlobal('navigator', { clipboard: { writeText } })
    const button = (label: string) => {
      const match = wrapper.findAll('dialog button').find((control) => control.text() === label)
      if (!match) throw new Error('Missing copy button ' + label)
      return match
    }

    expect(button('Share').attributes('aria-expanded')).toBe('false')
    expect(button('Copy atlas link').isVisible()).toBe(false)
    await button('Share').trigger('click')
    expect(button('Share').attributes('aria-expanded')).toBe('true')
    expect(button('Copy atlas link').isVisible()).toBe(true)
    await button('Copy atlas link').trigger('click')
    expect(writeText).toHaveBeenLastCalledWith(window.location.origin + '/RepoAtlas/#repo/vue')
    expect(wrapper.get('.repository-dialog__copy-status').text()).toBe('Atlas link copied.')

    vi.stubGlobal('navigator', {})
    await button('Copy GitHub URL').trigger('click')
    await flushPromises()
    const field = wrapper.get<HTMLInputElement>('input[aria-label="URL to copy"]').element
    expect(field.value).toBe('https://github.com/vuejs/core')
    expect(document.activeElement).toBe(field)
    expect(field.selectionEnd).toBe(field.value.length)

    let reject!: () => void
    writeText.mockReturnValueOnce(
      new Promise((_, fail) => {
        reject = () => fail(new Error('Clipboard rejected'))
      }),
    )
    vi.stubGlobal('navigator', { clipboard: { writeText } })
    await button('Copy atlas link').trigger('click')
    await wrapper.get('.repository-dialog__relationships a').trigger('click')
    reject()
    await flushPromises()
    expect(wrapper.get('dialog[open] h2').text()).toBe('vitejs/vite')
    expect(wrapper.find('input[aria-label="URL to copy"]').exists()).toBe(false)
    expect(wrapper.get('.repository-dialog__copy-status').text()).toBe('')
    expect(button('Share').attributes('aria-expanded')).toBe('false')
    expect(button('Copy atlas link').isVisible()).toBe(false)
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
