import { mount } from '@vue/test-utils'
import { describe, expect, it } from 'vitest'
import CosmicSearch from '../components/CosmicSearch.vue'

const repositories = [
  { id: 'vue', owner: 'vuejs', name: 'core' },
  { id: 'vite', owner: 'vitejs', name: 'vite' },
  { id: 'vitest', owner: 'vitest-dev', name: 'vitest' },
]

describe('cosmic search', () => {
  it('keeps focus in the search field while cycling candidates and opens the active repository', async () => {
    const wrapper = mount(CosmicSearch, {
      attachTo: document.body,
      props: { query: 'dev', repositories },
    })
    const input = wrapper.get<HTMLInputElement>('#cosmic-search-input')

    expect(document.activeElement).toBe(input.element)
    expect(input.element.selectionStart).toBe(3)
    expect(wrapper.get('[role="status"]').text()).toBe('3 matches')
    expect(wrapper.get('.cosmic-search__candidate').text()).toBe('vuejs/core')

    await input.trigger('keydown', { key: 'ArrowDown' })
    expect(wrapper.emitted('update:activeId')).toEqual([['vite']])
    await wrapper.setProps({ activeId: 'vite' })
    const activeOption = wrapper.get('[aria-selected="true"]')
    expect(activeOption.text()).toBe('vitejs/vite')
    expect(input.attributes('aria-activedescendant')).toBe(activeOption.attributes('id'))
    expect(document.activeElement).toBe(input.element)

    await input.trigger('keydown', { key: 'Enter' })
    expect(wrapper.emitted('select')).toEqual([['vite', input.element]])
    await wrapper.get('.cosmic-search__candidate').trigger('click')
    expect(wrapper.emitted('select')?.[1]).toEqual([
      'vite',
      wrapper.get('.cosmic-search__candidate').element,
    ])
    await input.trigger('keydown', { key: 'Escape' })
    expect(wrapper.emitted('close')).toHaveLength(1)
    wrapper.unmount()
  })

  it('respects composition, reveals filters on demand, and handles empty results', async () => {
    const wrapper = mount(CosmicSearch, {
      props: { query: '', repositories: [] },
      slots: { default: '<input aria-label="Catalog filter" />' },
    })
    const input = wrapper.get('#cosmic-search-input')
    expect(wrapper.get('[role="status"]').text()).toBe('No repositories match.')
    expect(input.attributes('aria-activedescendant')).toBeUndefined()
    expect(wrapper.find('[role="listbox"]').exists()).toBe(false)
    expect(wrapper.find('[aria-label="Catalog filter"]').exists()).toBe(false)

    const disclosure = wrapper
      .findAll('button')
      .find((button) => button.text() === 'Results and filters')
    if (!disclosure) throw new Error('Missing results and filters control')
    await disclosure.trigger('click')
    expect(disclosure.attributes('aria-expanded')).toBe('true')
    expect(wrapper.find('[aria-label="Catalog filter"]').exists()).toBe(true)

    await wrapper.setProps({ repositories })
    await input.trigger('compositionstart')
    await input.trigger('keydown', { key: 'ArrowDown', isComposing: true })
    await input.trigger('keydown', { key: 'Enter' })
    await input.trigger('keydown', { key: 'Escape', isComposing: true })
    expect(wrapper.emitted('update:activeId')).toBeUndefined()
    expect(wrapper.emitted('select')).toBeUndefined()
    expect(wrapper.emitted('close')).toBeUndefined()
    await input.trigger('compositionend')
    await input.trigger('keydown', { key: 'ArrowUp' })
    expect(wrapper.emitted('update:activeId')).toEqual([['vitest']])
    wrapper.unmount()
  })

  it('exposes an explicit map focus command when a candidate can be focused', async () => {
    const wrapper = mount(CosmicSearch, {
      props: { query: '', repositories, activeId: 'vite', canFocus: true },
    })
    const focus = wrapper.findAll('button').find((button) => button.text() === 'Focus in map')
    if (!focus) throw new Error('Missing map focus action')
    await focus.trigger('click')
    expect(wrapper.emitted('focus')).toEqual([['vite']])
    await wrapper.setProps({ canFocus: false })
    expect(wrapper.text()).not.toContain('Focus in map')
    wrapper.unmount()
  })
})
