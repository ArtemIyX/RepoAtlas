import { flushPromises, mount } from '@vue/test-utils'
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest'
import RepositoryDetailsDialog from '../components/RepositoryDetailsDialog.vue'
import type { CatalogRepository } from '../domain/catalog'
import type { RepositoryContent, RepositoryReadmeAsset } from '../domain/repositoryContent'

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

afterEach(() => {
  vi.unstubAllGlobals()
  vi.unstubAllEnvs()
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

const sourceCommit = 'a'.repeat(40)
const sourceBase = `https://github.com/upstream/project/blob/${sourceCommit}`
const readmeFile = `repository-content/${'b'.repeat(64)}.json`
const coverFile = `repository-content/${'c'.repeat(64)}.png`
const profile: RepositoryContent = {
  id: repo.id,
  slug: 'upstream/project',
  owner: 'upstream',
  name: 'project',
  url: 'https://github.com/upstream/project',
  description: '<em>Upstream description</em>',
  topics: ['Alpha', 'alpha', 'Beta', 'gamma', 'delta', 'epsilon', 'zeta'],
  defaultBranch: 'main',
  githubId: 1,
  cover: { file: coverFile, sourceUrl: 'https://opengraph.githubassets.com/verified', alt: 'Logo' },
  readme: {
    sourceUrl: `${sourceBase}/README.md`,
    commit: sourceCommit,
    path: 'README.md',
    excerpt: 'Learn the basics of this project.',
    file: readmeFile,
    license: 'MIT',
  },
}

const asset: RepositoryReadmeAsset = {
  schemaVersion: 1,
  html:
    '<p><a href="#readme-guide"><strong>Jump to guide</strong></a></p>' +
    '<p><a href="#unknown">Missing section</a></p><h2 id="readme-guide">Guide</h2>' +
    '<table><tbody><tr><td>Cell</td></tr></tbody></table><pre><code>npm test</code></pre>' +
    '<a href="https://github.com/upstream/project/blob/main/manual.md">Manual</a>',
  sourceUrl: `${sourceBase}/README.md`,
  commit: sourceCommit,
  notices: [{ path: 'LICENSE', sourceUrl: `${sourceBase}/LICENSE`, text: 'License text' }],
}

function open(repository = repo, snapshot?: RepositoryContent) {
  return mount(RepositoryDetailsDialog, {
    attachTo: document.body,
    props: { repository, profile: snapshot },
  })
}

function mockReadmeRequest() {
  const request = vi.fn<typeof fetch>()
  vi.stubGlobal('fetch', request)
  vi.stubEnv('BASE_URL', '/RepoAtlas/')
  return request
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

  it('renders upstream identity, canonical copy, plain description, and a collapsible local cover', async () => {
    const fetch = mockReadmeRequest()
    const writeText = vi.fn<(text: string) => Promise<void>>().mockResolvedValue(undefined)
    vi.stubGlobal('navigator', { clipboard: { writeText } })
    const panel = open(repo, profile)
    const cover = panel.get('img')
    expect(cover.attributes('src')).toBe('/RepoAtlas/' + coverFile)
    expect(cover.attributes('alt')).toBe('Logo')
    expect(cover.attributes('referrerpolicy')).toBe('no-referrer')
    expect(panel.get('h2').attributes('aria-label')).toBe('upstream/project')
    expect(panel.get('[aria-label="Open upstream/project on GitHub"]').attributes('href')).toBe(
      profile.url,
    )
    expect(panel.get('.repository-dialog__description').text()).toBe(profile.description)
    expect(panel.find('.repository-dialog__description em').exists()).toBe(false)
    expect(panel.findAll('[aria-label="Topics"] li').map((item) => item.text())).toEqual([
      'Alpha',
      'Beta',
      'gamma',
      'delta',
      'epsilon',
    ])
    await panel.get('h2 button').trigger('click')
    expect(writeText).toHaveBeenCalledExactlyOnceWith(profile.url)
    await cover.trigger('error')
    expect(panel.find('img').exists()).toBe(false)
    expect(fetch).not.toHaveBeenCalled()
    panel.unmount()
  })

  it('renders only the verified publisher-hosted cover for this repository', async () => {
    const sourceUrl = 'https://repository-images.githubusercontent.com/1/01234567-abcd'
    const panel = open(repo, { ...profile, cover: { sourceUrl } })
    expect(panel.get('img').attributes('src')).toBe(sourceUrl)

    await panel.setProps({ profile: { ...profile, githubId: 2, cover: { sourceUrl } } })
    expect(panel.find('img').exists()).toBe(false)
    panel.unmount()
  })

  it('loads one local README only on demand, keeps anchors within the reader, and restores the summary', async () => {
    const fetch = mockReadmeRequest()
    fetch.mockResolvedValue(new Response(JSON.stringify(asset)))
    const panel = open(repo, profile)
    const path = location.href
    expect(panel.get('.repository-dialog__preview').text()).toContain('Learn the basics')
    expect(panel.find('#atlas-readme-title').exists()).toBe(false)
    expect(fetch).not.toHaveBeenCalled()

    const body = panel.get<HTMLElement>('.repository-dialog__body').element
    body.scrollTop = 42
    const action = panel.get('.repository-dialog__preview button')
    await action.trigger('click')
    await flushPromises()
    expect(fetch).toHaveBeenCalledExactlyOnceWith('/RepoAtlas/' + readmeFile, {
      mode: 'same-origin',
      redirect: 'error',
      signal: expect.any(AbortSignal),
    })
    expect(document.activeElement).toBe(panel.get('#atlas-readme-title').element)
    expect(panel.get('.repository-readme__table-scroll table').text()).toBe('Cell')
    expect(panel.get('pre[tabindex="0"]').text()).toBe('npm test')
    expect(panel.get('.repository-readme__notices').text()).toContain('License text')

    await panel.get('a[href="#readme-guide"] strong').trigger('click')
    expect(location.href).toBe(path)
    expect(document.activeElement).toBe(panel.get('#readme-guide').element)
    await panel.get('a[href="#unknown"]').trigger('click')
    expect(location.href).toBe(path)

    await panel.get('dialog').trigger('cancel')
    expect(panel.find('#atlas-readme-title').exists()).toBe(false)
    expect(document.activeElement).toBe(panel.get('.repository-dialog__preview button').element)
    expect(body.scrollTop).toBe(42)
    expect(panel.emitted('close')).toBeUndefined()
    await panel.get('dialog').trigger('cancel')
    expect(panel.emitted('close')).toHaveLength(1)
    panel.unmount()
  })

  it('aborts stale requests and offers the verified source if compilation or loading is unavailable', async () => {
    const fetch = mockReadmeRequest()
    let finish!: (response: Response) => void
    fetch.mockReturnValueOnce(
      new Promise((resolve) => {
        finish = resolve
      }),
    )
    fetch.mockResolvedValueOnce(new Response('Not found', { status: 404 }))
    const panel = open(repo, profile)
    await panel.get('.repository-dialog__preview button').trigger('click')
    expect(panel.get('.repository-dialog__reader [role="status"]').text()).toBe('Loading README…')
    const request = fetch.mock.calls[0]?.[1]
    await panel.setProps({
      repository: { ...repo, id: 'moved' },
      profile: undefined,
    })
    expect(request?.signal?.aborted).toBe(true)
    finish(new Response(JSON.stringify(asset)))
    await flushPromises()
    expect(panel.find('.repository-dialog__reader').exists()).toBe(false)
    expect(panel.find('.repository-dialog__preview').exists()).toBe(false)
    await panel.setProps({ repository: repo, profile })
    await panel.get('.repository-dialog__preview button').trigger('click')
    await flushPromises()
    expect(panel.get('.repository-dialog__reader [role="status"]').text()).toContain(
      'could not be loaded',
    )
    expect(panel.get('.repository-dialog__reader a').attributes('href')).toBe(
      profile.readme?.sourceUrl,
    )
    const sourceOnly = { sourceUrl: `${sourceBase}/README.md`, path: 'README.md' }
    await panel.setProps({ profile: { ...profile, readme: sourceOnly } })
    expect(panel.find('.repository-dialog__preview button').exists()).toBe(false)
    expect(panel.get('.repository-dialog__preview a').attributes('href')).toBe(sourceOnly.sourceUrl)
    expect(fetch).toHaveBeenCalledTimes(2)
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
