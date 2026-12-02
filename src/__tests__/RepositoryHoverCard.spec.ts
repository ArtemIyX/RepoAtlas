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
  it('shows the GitHub identity, description and distinct topics without ownership labels', () => {
    const wrapper = mount(RepositoryHoverCard, {
      props: {
        repository: repo,
        profile: {
          id: repo.id,
          slug: 'Upstream/NativeWeb',
          owner: 'Upstream',
          name: 'NativeWeb',
          url: 'https://github.com/Upstream/NativeWeb',
          description: 'GitHub description',
          topics: [' native ', 'Native', 'web', 'unreal', 'renderer', 'desktop', 'engine'],
          defaultBranch: 'main',
          githubId: 1,
        },
        anchor: { x: 120, y: 180, width: 900, height: 650 },
      },
    })
    const tooltip = wrapper.get('[role="tooltip"]')
    expect(tooltip.text()).toContain('Upstream/NativeWeb')
    expect(tooltip.text()).toContain('GitHub description')
    expect(tooltip.text()).not.toMatch(/Owned project|External repository|Starred/)
    expect(tooltip.text()).not.toContain(repo.description)
    expect(
      tooltip
        .get('[aria-label="Topics"]')
        .findAll('li')
        .map((topic) => topic.text()),
    ).toEqual(['native', 'web', 'unreal', 'renderer', 'desktop'])
    expect(tooltip.findAll('button, a, input, [tabindex]')).toHaveLength(0)
  })

  it('places both states above and to the right with a leader from the star center', async () => {
    const wrapper = mount(RepositoryHoverCard, {
      props: { repository: repo, anchor: { x: 220, y: 300, width: 1100, height: 700 } },
    })
    for (const pinned of [false, true]) {
      await wrapper.setProps({ pinned })
      const placement = wrapper.get<HTMLElement>('.repository-preview').element.style
      expect(placement.getPropertyValue('--preview-left')).toBe('284px')
      expect(placement.getPropertyValue('--preview-top')).toBe('246px')
      expect(placement.getPropertyValue('--preview-star-x')).toBe('220px')
      expect(placement.getPropertyValue('--preview-star-y')).toBe('300px')
      expect(placement.getPropertyValue('--preview-line-length')).toBe(
        String(Math.hypot(64, -28)) + 'px',
      )
      expect(wrapper.find('.repository-card-identity__star').exists()).toBe(true)
    }
  })

  it('uses the available space when the full right offset will not fit', () => {
    const wrapper = mount(RepositoryHoverCard, {
      props: { repository: repo, anchor: { x: 693, y: 300, width: 1100, height: 700 } },
    })
    expect(
      wrapper
        .get<HTMLElement>('.repository-preview')
        .element.style.getPropertyValue('--preview-left'),
    ).toBe('744px')
  })

  it('flips to the left near the right edge and moves inward from the corner text', async () => {
    const wrapper = mount(RepositoryHoverCard, {
      props: { repository: repo, anchor: { x: 850, y: 25, width: 900, height: 650 } },
    })
    const placement = wrapper.get<HTMLElement>('.repository-preview').element.style
    expect(placement.getPropertyValue('--preview-left')).toBe('472px')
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
    expect(placement.getPropertyValue('--preview-top')).toBe('182px')
    expect(placement.getPropertyValue('--preview-max-width')).toBe('260px')
    expect(wrapper.get('[role="tooltip"]').text()).toContain(repo.description)
    expect(wrapper.find('[aria-label="Topics"]').exists()).toBe(false)

    await wrapper.setProps({ anchor: null })
    expect(wrapper.find('[role="tooltip"]').exists()).toBe(false)
  })

  it('reports pointer crossings to the grace period for mouse input only', async () => {
    const wrapper = mount(RepositoryHoverCard, {
      props: { repository: repo, anchor: { x: 120, y: 180, width: 900, height: 650 } },
    })
    const card = wrapper.get('.repository-hover-card')
    await card.trigger('pointerenter', { pointerType: 'mouse' })
    await card.trigger('pointerleave', { pointerType: 'mouse' })
    await card.trigger('pointerenter', { pointerType: 'touch' })
    await card.trigger('pointerleave', { pointerType: 'touch' })
    await wrapper.setProps({ pinned: true })
    await card.trigger('pointerenter', { pointerType: 'mouse' })
    await card.trigger('pointerleave', { pointerType: 'mouse' })
    expect(wrapper.emitted('enter')).toHaveLength(1)
    expect(wrapper.emitted('leave')).toHaveLength(1)
  })
})
