import { flushPromises, mount } from '@vue/test-utils'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import App from '../App.vue'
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
  categories: [{ id: 'tools', name: 'Tools', color: '#34D399', order: 0 }],
  repositories: [
    repo('vue', 'vuejs', 'core', 'Build interactive interfaces.'),
    repo('vite', 'vitejs', 'vite', 'Build and preview web projects.'),
  ],
  relationships: [{ id: 'tool-pair', source: 'vue', target: 'vite', type: 'related-to' }],
  layout: {
    bounds: { minX: -50, minY: -50, maxX: 50, maxY: 50 },
    nodes: [
      { id: 'vue', x: -18, y: 0, radius: 8 },
      { id: 'vite', x: 18, y: 0, radius: 8 },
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
const { createAtlasSceneModel: createScene } = await vi.importActual<
  typeof import('../atlas/createAtlasSceneModel')
>('../atlas/createAtlasSceneModel')

describe('RepoAtlas', () => {
  beforeEach(() => {
    mountScene.mockReset()
    mountScene.mockResolvedValue({ setSelection })
    createModel.mockReset()
    createModel.mockReturnValue(createScene(fixture))
    setSelection.mockReset()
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
      return { setSelection }
    })
    const container = document.createElement('div')
    const first = mount(App, { attachTo: container })

    await flushPromises()
    expect(first.get('h1').text()).toBe(fixture.config.title)
    expect(first.text()).toContain(`${fixture.repositories.length} repositories`)
    expect(mountScene.mock.lastCall?.[3].nodes).toHaveLength(fixture.repositories.length)
    expect(container.querySelectorAll('canvas')).toHaveLength(1)
    expect(first.find('[role="status"]').exists()).toBe(false)

    first.unmount()
    expect(container.querySelectorAll('canvas')).toHaveLength(0)
    expect(mountScene.mock.calls[0]?.[1].aborted).toBe(true)

    const second = mount(App, { attachTo: container })
    await flushPromises()
    expect(container.querySelectorAll('canvas')).toHaveLength(1)
    second.unmount()
  })

  it('announces an initialization failure', async () => {
    mountScene.mockRejectedValueOnce(new Error('WebGL unavailable'))
    const wrapper = mount(App)

    expect(wrapper.get('[role="status"]').text()).toBe('Loading the map…')
    await flushPromises()
    expect(wrapper.get('[role="alert"]').text()).toContain('The map renderer could not start')
    expect(wrapper.find('[role="status"]').exists()).toBe(false)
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
    expect(wrapper.get<HTMLSelectElement>('#atlas-repository').element.value).toBe('vue')
    expect(wrapper.get('.atlas-repository-summary h2').text()).toBe('vuejs/core')
    expect(wrapper.get('.atlas-repository-summary a').attributes('href')).toBe(
      'https://github.com/vuejs/core',
    )

    callbacks.positionLabel({ x: 75, y: 40, width: 400, height: 300 })
    await wrapper.vm.$nextTick()
    expect(label.attributes('style')).toContain('--anchor-x: 75px')

    callbacks.positionLabel(null)
    await wrapper.vm.$nextTick()
    expect(wrapper.find('.atlas-node-label').exists()).toBe(false)
    expect(wrapper.get('.atlas-repository-summary h2').text()).toBe('vuejs/core')
    wrapper.unmount()
  })

  it('selects a repository through its labeled HTML control and shows plain details', async () => {
    const wrapper = mount(App)
    await flushPromises()
    expect(wrapper.get('label[for="atlas-repository"]').text()).toBe('Repository')
    setSelection.mockClear()

    await wrapper.get('#atlas-repository').setValue('vite')

    expect(setSelection).toHaveBeenCalledExactlyOnceWith('vite')
    expect(wrapper.get('.atlas-repository-summary h2').text()).toBe('vitejs/vite')
    expect(wrapper.get('.atlas-repository-summary p').text()).toBe(
      fixture.repositories.find(({ id }) => id === 'vite')?.purpose,
    )
    const link = wrapper.get('.atlas-repository-summary a')
    expect(link.text()).toBe('Open on GitHub')
    expect(link.attributes('href')).toBe('https://github.com/vitejs/vite')
    expect(link.attributes('target')).toBeUndefined()

    await wrapper.get('#atlas-repository').setValue('')
    expect(setSelection).toHaveBeenLastCalledWith(undefined)
    expect(wrapper.find('.atlas-repository-summary').exists()).toBe(false)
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
    await wrapper.get('#atlas-repository').setValue('vue')

    expect(wrapper.get('.atlas-repository-summary p').text()).toBe(purpose)
    expect(wrapper.find('.atlas-repository-summary em').exists()).toBe(false)
    wrapper.unmount()
  })

  it('keeps the catalog selector and link usable when WebGL is unavailable', async () => {
    mountScene.mockRejectedValueOnce(new Error('WebGL unavailable'))
    const wrapper = mount(App)
    await flushPromises()
    expect(wrapper.get('[role="alert"]').text()).toContain('The map renderer could not start')

    await wrapper.get('#atlas-repository').setValue('vue')
    expect(wrapper.get('.atlas-repository-summary a').attributes('href')).toBe(
      'https://github.com/vuejs/core',
    )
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
      await wrapper.get('#atlas-repository').setValue('vue')
      await wrapper.get('#atlas-repository').setValue('vite')
      expect(wrapper.get('.atlas-repository-summary h2').text()).toBe('vitejs/vite')
      expect(setSelection).not.toHaveBeenCalled()
      if (unmount) wrapper.unmount()

      finish({ setSelection })
      await flushPromises()
      if (unmount) {
        expect(setSelection).not.toHaveBeenCalled()
      } else {
        expect(setSelection).toHaveBeenCalledExactlyOnceWith('vite')
        wrapper.unmount()
      }
    },
  )

  it('distinguishes a catalog error from a renderer failure', async () => {
    createModel.mockImplementationOnce(() => {
      throw new Error('Invalid catalog')
    })
    const wrapper = mount(App)
    await flushPromises()
    expect(wrapper.get('[role="alert"]').text()).toBe('The published catalog could not be loaded.')
    expect(wrapper.find('#atlas-repository').exists()).toBe(false)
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
    expect(wrapper.find('#atlas-repository').exists()).toBe(false)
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
