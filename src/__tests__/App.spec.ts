import { flushPromises, mount } from '@vue/test-utils'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import App from '../App.vue'
import generatedAtlas from '../generated/atlas.json'
import { createAtlasSceneModel } from '../atlas/createAtlasSceneModel'
import { mountAtlasScene } from '../atlas/mountAtlasScene'

vi.mock('../atlas/createAtlasSceneModel', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../atlas/createAtlasSceneModel')>()
  return { ...actual, createAtlasSceneModel: vi.fn(actual.createAtlasSceneModel) }
})

vi.mock('../atlas/mountAtlasScene', () => ({
  mountAtlasScene: vi.fn<typeof mountAtlasScene>(),
}))

const mountScene = vi.mocked(mountAtlasScene)
const createModel = vi.mocked(createAtlasSceneModel)

describe('RepoAtlas', () => {
  beforeEach(() => {
    mountScene.mockReset()
    createModel.mockClear()
  })

  it('mounts a canvas, then removes it before mounting a new scene', async () => {
    mountScene.mockImplementation(async (host, signal) => {
      const canvas = document.createElement('canvas')
      host.append(canvas)
      signal.addEventListener('abort', () => canvas.remove(), { once: true })
    })
    const container = document.createElement('div')
    const first = mount(App, { attachTo: container })

    await flushPromises()
    expect(first.get('h1').text()).toBe(generatedAtlas.config.title)
    expect(first.text()).toContain(`${generatedAtlas.repositories.length} repositories`)
    expect(mountScene.mock.lastCall?.[3].nodes).toHaveLength(generatedAtlas.repositories.length)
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
    mountScene.mockResolvedValueOnce()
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

    callbacks.positionLabel({ x: 75, y: 40, width: 400, height: 300 })
    await wrapper.vm.$nextTick()
    expect(label.attributes('style')).toContain('--anchor-x: 75px')

    callbacks.positionLabel(null)
    await wrapper.vm.$nextTick()
    expect(wrapper.find('.atlas-node-label').exists()).toBe(false)
    wrapper.unmount()
  })

  it('distinguishes a catalog error from a renderer failure', async () => {
    createModel.mockImplementationOnce(() => {
      throw new Error('Invalid catalog')
    })
    const wrapper = mount(App)
    await flushPromises()
    expect(wrapper.get('[role="alert"]').text()).toBe('The published catalog could not be loaded.')
    expect(mountScene).not.toHaveBeenCalled()
    wrapper.unmount()
  })

  it('shows an empty state without starting the renderer', async () => {
    const model = createAtlasSceneModel(generatedAtlas)
    createModel.mockReturnValueOnce({ ...model, scene: { ...model.scene, nodes: [] } })
    const wrapper = mount(App)
    await flushPromises()
    expect(wrapper.get('[role="status"]').text()).toBe('The catalog has no repositories yet.')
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
