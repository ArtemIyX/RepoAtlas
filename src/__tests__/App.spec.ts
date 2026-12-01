import { flushPromises, mount } from '@vue/test-utils'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import App from '../App.vue'
import { mountAtlasScene } from '../atlas/mountAtlasScene'
import { sampleNodes } from '../atlas/sampleGraph'

vi.mock('../atlas/mountAtlasScene', () => ({
  mountAtlasScene: vi.fn<typeof mountAtlasScene>(),
}))

const mountScene = vi.mocked(mountAtlasScene)

describe('RepoAtlas', () => {
  beforeEach(() => {
    mountScene.mockReset()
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
    expect(first.get('h1').text()).toBe('RepoAtlas')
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
    expect(wrapper.get('[role="alert"]').text()).toContain('The map could not start')
    expect(wrapper.find('[role="status"]').exists()).toBe(false)
    wrapper.unmount()
  })

  it('shows the selected label and hides it when its anchor leaves the map', async () => {
    mountScene.mockResolvedValueOnce()
    const wrapper = mount(App)
    await flushPromises()
    const callbacks = mountScene.mock.lastCall?.[2]
    const node = sampleNodes[0]
    if (!callbacks || !node) throw new Error('Missing sample scene')
    expect(wrapper.find('.atlas-node-label').exists()).toBe(false)

    callbacks.selectNode(node)
    callbacks.positionLabel({ x: 120, y: 80, width: 400, height: 300 })
    await wrapper.vm.$nextTick()
    const label = wrapper.get('.atlas-node-label')
    expect(label.text()).toBe('Sample repository 01')
    expect(label.attributes('data-node-id')).toBe('sample-1')
    expect(label.attributes('style')).toContain('--anchor-x: 120px')

    callbacks.positionLabel({ x: 75, y: 40, width: 400, height: 300 })
    await wrapper.vm.$nextTick()
    expect(label.attributes('style')).toContain('--anchor-x: 75px')

    callbacks.positionLabel(null)
    await wrapper.vm.$nextTick()
    expect(wrapper.find('.atlas-node-label').exists()).toBe(false)
    wrapper.unmount()
  })

  it('announces the sample context action without changing selection', async () => {
    mountScene.mockResolvedValueOnce()
    const wrapper = mount(App)
    await flushPromises()
    const callbacks = mountScene.mock.lastCall?.[2]
    const node = sampleNodes[0]
    if (!callbacks || !node) throw new Error('Missing sample scene')

    callbacks.openSampleAction(node)
    await wrapper.vm.$nextTick()
    expect(wrapper.get('.atlas-context-status').text()).toBe('Sample action: Sample repository 01')
    expect(wrapper.find('.atlas-node-label').exists()).toBe(false)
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
    const signal = mountScene.mock.calls[0]?.[1]

    expect(signal?.aborted).toBe(false)
    wrapper.unmount()
    await flushPromises()
    expect(signal?.aborted).toBe(true)
  })
})
