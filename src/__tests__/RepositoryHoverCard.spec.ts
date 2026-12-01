import { mount } from '@vue/test-utils'
import { describe, expect, it } from 'vitest'
import RepositoryHoverCard from '../components/RepositoryHoverCard.vue'
import type { CatalogRepository } from '../domain/catalog'

const repo: CatalogRepository = {
  id: 'native-web-unreal',
  owner: 'Example',
  name: 'NativeWebUnreal',
  url: 'https://github.com/Example/NativeWebUnreal',
  purpose: 'Render native HTML and CSS inside Unreal Engine.',
  description: 'Repository description',
  primaryCategoryId: 'native-web',
  secondaryCategoryIds: [],
  tags: ['C++', 'UE5', 'MIT', 'Desktop'],
  aliases: [],
  origin: 'owned',
  archived: false,
  featured: false,
  starred: true,
}

describe('RepositoryHoverCard', () => {
  it('uses the curated purpose and shows at most three tags', () => {
    const wrapper = mount(RepositoryHoverCard, {
      props: { repository: repo, anchor: { x: 120, y: 180, width: 900, height: 650 } },
    })
    const tooltip = wrapper.get('[role="tooltip"]')
    expect(tooltip.text()).toContain('Example/NativeWebUnreal')
    expect(tooltip.text()).toContain('Owned project · Starred')
    expect(tooltip.text()).toContain(repo.purpose)
    expect(tooltip.text()).not.toContain(repo.description)
    expect(tooltip.findAll('li').map((tag) => tag.text())).toEqual(['C++', 'UE5', 'MIT'])
    expect(tooltip.findAll('button, a, input, [tabindex]')).toHaveLength(0)
  })

  it('flips to the left near the right edge and moves inward from the corner text', async () => {
    const wrapper = mount(RepositoryHoverCard, {
      props: { repository: repo, anchor: { x: 850, y: 25, width: 900, height: 650 } },
    })
    const placement = wrapper.get<HTMLElement>('.repository-preview').element.style
    expect(placement.getPropertyValue('--preview-left')).toBe('498px')
    expect(placement.getPropertyValue('--preview-top')).toBe('92px')
    expect(placement.getPropertyValue('--preview-line-length')).not.toBe('0px')

    await wrapper.setProps({ anchor: { x: 890, y: 625, width: 900, height: 650 } })
    expect(placement.getPropertyValue('--preview-top')).toBe('414px')
    expect(placement.getPropertyValue('--preview-max-height')).toBe('478px')
  })

  it('fits a narrow viewport and hides when the star leaves the scene', async () => {
    const wrapper = mount(RepositoryHoverCard, {
      props: {
        repository: { ...repo, purpose: undefined },
        anchor: { x: 150, y: 140, width: 300, height: 560 },
      },
    })
    const placement = wrapper.get<HTMLElement>('.repository-preview').element.style
    expect(placement.getPropertyValue('--preview-left')).toBe('20px')
    expect(placement.getPropertyValue('--preview-top')).toBe('156px')
    expect(placement.getPropertyValue('--preview-max-width')).toBe('260px')
    expect(wrapper.get('[role="tooltip"]').text()).toContain(repo.description)

    await wrapper.setProps({ anchor: null })
    expect(wrapper.find('[role="tooltip"]').exists()).toBe(false)
  })

  it('reports pointer crossings to the grace period for mouse input only', async () => {
    const wrapper = mount(RepositoryHoverCard, {
      props: { repository: repo, anchor: { x: 120, y: 180, width: 900, height: 650 } },
    })
    const tooltip = wrapper.get('[role="tooltip"]')
    await tooltip.trigger('pointerenter', { pointerType: 'mouse' })
    await tooltip.trigger('pointerleave', { pointerType: 'mouse' })
    await tooltip.trigger('pointerenter', { pointerType: 'touch' })
    await tooltip.trigger('pointerleave', { pointerType: 'touch' })
    expect(wrapper.emitted('enter')).toHaveLength(1)
    expect(wrapper.emitted('leave')).toHaveLength(1)
  })
})
