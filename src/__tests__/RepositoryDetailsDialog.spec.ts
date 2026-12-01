import { mount } from '@vue/test-utils'
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'
import RepositoryDetailsDialog from '../components/RepositoryDetailsDialog.vue'
import type { CatalogRepository } from '../domain/catalog'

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

const repo: CatalogRepository = {
  id: 'tool',
  name: 'tool',
  owner: 'demo',
  url: 'https://github.com/demo/tool',
  primaryCategoryId: 'tools',
  description: 'Navigate the atlas.',
  purpose: 'Open your repository map.',
  aliases: [],
  tags: [],
  secondaryCategoryIds: [],
  origin: 'fork',
  starred: false,
  archived: true,
  featured: false,
}

function open(repository = repo) {
  return mount(RepositoryDetailsDialog, { props: { repository } })
}

describe('repository detail panel', () => {
  it('uses the catalog description and up to five distinct tags, with a sparse fallback', async () => {
    const panel = open({
      ...repo,
      tags: [' alpha ', 'ALPHA', 'Beta', 'gamma', 'delta', 'epsilon', 'zeta'],
    })

    expect(panel.get('.repository-dialog__owner').text()).toBe('demo')
    expect(panel.get('h2 button').text()).toBe('tool')
    expect(panel.get('h2 button').attributes('title')).toBe('Copy GitHub link')
    expect(panel.get('.repository-dialog__description').text()).toBe(repo.description)
    expect(panel.findAll('[aria-label="Topics"] li').map((item) => item.text())).toEqual([
      'alpha',
      'Beta',
      'gamma',
      'delta',
      'epsilon',
    ])

    await panel.setProps({ repository: { ...repo, description: '' } })
    expect(panel.get('.repository-dialog__description').text()).toBe(repo.purpose)
    expect(panel.find('[aria-label="Topics"]').exists()).toBe(false)
    panel.unmount()
  })

  it('only closes for an intentional pointer press and release on the backdrop', () => {
    const panel = open()
    const dialog = panel.get('dialog')
    const body = panel.get('.repository-dialog__body')
    vi.spyOn(dialog.element, 'getBoundingClientRect').mockReturnValue(
      new DOMRect(100, 100, 200, 200),
    )

    function send(target: Element, type: string, clientX: number) {
      target.dispatchEvent(
        Object.assign(new MouseEvent(type, { bubbles: true, clientX, clientY: 150 }), {
          pointerId: 1,
          isPrimary: true,
        }),
      )
    }

    send(dialog.element, 'pointerup', 90)
    send(body.element, 'pointerdown', 105)
    send(dialog.element, 'pointerup', 90)
    send(dialog.element, 'pointerdown', 90)
    send(body.element, 'pointerup', 105)
    send(dialog.element, 'pointerdown', 90)
    send(dialog.element, 'pointermove', 60)
    send(dialog.element, 'pointerup', 90)
    send(dialog.element, 'pointerdown', 90)
    send(dialog.element, 'pointercancel', 90)
    send(dialog.element, 'pointerup', 90)
    expect(panel.emitted('close')).toBeUndefined()

    send(dialog.element, 'pointerdown', 90)
    send(dialog.element, 'pointerup', 92)
    expect(panel.emitted('close')).toHaveLength(1)
    panel.unmount()
  })
})
