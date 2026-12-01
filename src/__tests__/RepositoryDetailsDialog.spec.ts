import { mount } from '@vue/test-utils'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import RepositoryDetailsDialog from '../components/RepositoryDetailsDialog.vue'
import type { RepositoryDetails } from '../domain/repositoryDetails'

const methods = ['showModal', 'close'] as const
const originalMethods = methods.map((method) =>
  Object.getOwnPropertyDescriptor(HTMLDialogElement.prototype, method),
)

beforeAll(() => {
  for (const [index, method] of methods.entries()) {
    Object.defineProperty(HTMLDialogElement.prototype, method, {
      configurable: true,
      value(this: HTMLDialogElement) {
        this.open = index === 0
      },
    })
  }
})

afterAll(() => {
  for (const [index, method] of methods.entries()) {
    const descriptor = originalMethods[index]
    if (descriptor) Object.defineProperty(HTMLDialogElement.prototype, method, descriptor)
    else Reflect.deleteProperty(HTMLDialogElement.prototype, method)
  }
})

const repo: RepositoryDetails['repository'] = {
  id: 'tool',
  name: 'tool',
  owner: 'demo',
  url: 'https://github.com/demo/tool',
  primaryCategoryId: 'tools',
  description: 'Navigate the atlas.',
  purpose: '  Navigate the atlas.  ',
  aliases: [],
  tags: [],
  secondaryCategoryIds: [],
  origin: 'fork',
  starred: false,
  archived: true,
  featured: false,
}

function details(relatedCount: number): RepositoryDetails {
  return {
    repository: repo,
    categories: [],
    relationships: Array.from({ length: relatedCount }, (_, index) => {
      const id = 'neighbor-' + index
      return {
        id,
        label: 'Depends on',
        repository: { ...repo, id, name: id, url: 'https://github.com/demo/' + id },
      }
    }),
  }
}

function open(data: RepositoryDetails) {
  return mount(RepositoryDetailsDialog, {
    props: {
      details: data,
      outsideResults: false,
      canFocus: true,
      repositoryHref: (id) => '#repo/' + id,
    },
  })
}

describe('repository detail panel', () => {
  it('keeps archive and provenance visible and omits repeated or missing details', async () => {
    const data = details(0)
    const panel = open(data)

    expect(panel.get('.repository-dialog__status').text()).toContain('Fork · Archived')
    expect(panel.get('.repository-dialog__purpose').text()).toBe('Navigate the atlas.')
    expect(panel.find('.repository-dialog__more').exists()).toBe(false)
    expect(panel.find('.repository-dialog__related').exists()).toBe(false)

    await panel.setProps({
      details: {
        ...data,
        repository: { ...repo, description: 'More about its keyboard controls.' },
      },
    })
    expect(panel.get('.repository-dialog__more summary').text()).toBe('More details')
    expect(panel.get('.repository-dialog__more p').text()).toBe('More about its keyboard controls.')
    panel.unmount()
  })

  it('starts with four related links and resets the disclosure for another repository', async () => {
    const data = details(6)
    const panel = open(data)
    const rows = () => panel.findAll('.repository-dialog__relationships a')
    const more = () => panel.get('.repository-dialog__show-more')

    expect(rows()).toHaveLength(4)
    expect(more().attributes('aria-expanded')).toBe('false')
    await more().trigger('click')
    expect(rows()).toHaveLength(6)
    expect(more().attributes('aria-expanded')).toBe('true')
    expect(rows()[5]?.attributes('href')).toBe('#repo/neighbor-5')

    await panel.setProps({
      details: { ...data, repository: { ...repo, id: 'other', name: 'other' } },
    })
    expect(rows()).toHaveLength(4)
    expect(more().attributes('aria-expanded')).toBe('false')
    panel.unmount()
  })
})
