// @vitest-environment node
import { describe, expect, it } from 'vitest'
import { cookRepositories } from '../../scripts/cook-repositories.ts'
import { refreshRepositories } from '../../scripts/refresh-repositories.ts'
import { createGitHubClient } from '../../scripts/repository-content-github.ts'
import { compileReadme } from '../../scripts/repository-content-markdown.ts'
import { readmePolicyHash, sha256 } from '../../scripts/repository-content-model.ts'
import type {
  CachedEntry,
  ContentPolicy,
  ContentTarget,
} from '../../scripts/repository-content-model.ts'
import {
  parseRepositoryReadmeAsset,
  repositoryContentUrl,
  repositoryCoverUrl,
} from '../domain/repositoryContent.ts'

const commit = 'a'.repeat(40)
const url = 'https://github.com/example/atlas'
const target = { id: 'atlas', slug: 'example/atlas', url }
const policy = {
  'example/atlas': {
    readme: { license: 'MIT', paths: ['docs/README.md'], notices: ['LICENSE'] },
  },
} satisfies ContentPolicy
const license = 'Fixture license terms.'
const markdown = '# Atlas\n\nRepository Atlas maps software by its dependencies and their purposes.'
const readme = policy['example/atlas'].readme
const metadata = {
  id: 'atlas',
  slug: 'example/atlas',
  owner: 'example',
  name: 'atlas',
  url,
  description: 'Short project description.',
  topics: ['maps'],
  defaultBranch: 'main',
  githubId: 100,
}
const cached: CachedEntry = {
  catalogUrl: url,
  metadata,
  githubLicense: 'MIT',
  metadataEtag: '"repo-1"',
  readme: {
    commit,
    path: 'docs/README.md',
    markdown,
    sha256: sha256(markdown),
    policyHash: readmePolicyHash(readme),
    notices: [{ path: 'LICENSE', text: license }],
  },
}
const source = { url, path: 'docs/README.md', commit, description: metadata.description }
const preview = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jA1sAAAAASUVORK5CYII=',
  'base64',
)
const coverUrl = 'https://repository-images.githubusercontent.com/100/approved-cover'
const coverPolicy = {
  url: coverUrl,
  sha256: sha256(preview),
  permission: 'Fixture author approval',
}

function repositoryJson() {
  return {
    id: metadata.githubId,
    full_name: metadata.slug,
    html_url: url,
    owner: { login: metadata.owner },
    name: metadata.name,
    description: metadata.description,
    topics: ['maps', 'maps'],
    default_branch: metadata.defaultBranch,
    private: false,
    visibility: 'public',
    license: { spdx_id: 'MIT' },
  }
}

function fileJson(path: string, text: string) {
  return {
    type: 'file',
    path,
    encoding: 'base64',
    size: Buffer.byteLength(text),
    content: Buffer.from(text).toString('base64'),
  }
}

describe('repository content', () => {
  it('compiles GitHub Markdown with scoped anchors, pinned links, and safe image fallbacks', () => {
    const input = [
      '# Intro!',
      '# Intro!',
      '# Héllo, 城',
      '',
      '[Second](#intro-1) [Unicode](#h%C3%A9llo-%E5%9F%8E)',
      '',
      '[Relative](../Getting%20Started.md) [Root](/CONTRIBUTING.md) [Child](examples/demo.md)',
      '',
      '![Screenshot](screen.png) [Other](https://example.com/)',
      '',
      '<details><summary>Architecture</summary><p>Project layout</p></details>',
      '',
      '<p><a href="https://example.com/"><img src="https://example.com/badge.svg" alt="Build badge" onload="bad()"></a></p>',
      '',
      '<script>unsafe()</script>',
      '',
      '- [x] Tested',
      '',
      '| Key | Value |',
      '| --- | ----- |',
      '| foo | bar   |',
      '',
      '~~old~~',
      '',
      '```js',
      'let a = 1',
      '```',
      '',
      '**Repository Atlas** maps links among public software repositories.',
      '',
      'A second summary paragraph can include a [guide](./guide.md) and other sources.',
    ].join('\n')
    const { html, excerpt } = compileReadme(input, source)
    expect(html).toContain('id="readme-intro"')
    expect(html).toContain('id="readme-intro-1"')
    expect(html).toContain('href="#readme-intro-1"')
    expect(html).toContain('id="readme-héllo-城"')
    expect(html).toContain('href="#readme-héllo-城"')
    expect(html).toContain(`href="${url}/blob/${commit}/Getting%20Started.md"`)
    expect(html).toContain(`href="${url}/blob/${commit}/CONTRIBUTING.md"`)
    expect(html).toContain(`href="${url}/blob/${commit}/docs/examples/demo.md"`)
    expect(html).toContain(
      `src="https://raw.githubusercontent.com/example/atlas/${commit}/docs/screen.png"`,
    )
    expect(html).toContain('alt="Screenshot"')
    expect(html).toContain('loading="lazy"')
    expect(html).toContain('decoding="async"')
    expect(html).toContain('referrerpolicy="no-referrer"')
    expect(html).toContain('type="checkbox"')
    expect(html).toContain('disabled')
    expect(html).toContain('<table>')
    expect(html).toContain('<del>old</del>')
    expect(html).toContain('language-js')
    expect(html).toContain(
      '<details><summary>Architecture</summary><p>Project layout</p></details>',
    )
    expect(html).toContain('href="https://example.com/"><span>Build badge</span>')
    expect(html).not.toContain('unsafe()')
    expect(html).not.toContain('onload')
    expect(html).not.toContain('src="https://example.com/badge.svg"')
    expect(excerpt).toContain('Repository Atlas maps links')
  })

  it('renders the README with individual links for unsupported images', () => {
    const { html } = compileReadme(
      [
        '# Documentation',
        '![Diagram](https://raw.githubusercontent.com/another/project/main/diagram.png)',
        '![Benchmark chart](benchmark.svg)',
        '<img src="javascript:alert(1)" alt="Unsafe image">',
      ].join('\n\n'),
      source,
    )
    expect(html).toContain('<h1 id="readme-documentation">Documentation</h1>')
    expect(html).toContain(
      'href="https://raw.githubusercontent.com/another/project/main/diagram.png"',
    )
    expect(html).toContain(`href="${url}/blob/${commit}/docs/benchmark.svg"`)
    expect(html).toContain(`href="${url}/blob/${commit}/docs/README.md">Unsafe image</a>`)
    expect(html).not.toContain('<img')
    expect(html).not.toContain('javascript:')
  })

  it('mirrors valid GitHub attachments and links rejected ones without sending the token', async () => {
    const imageBase = 'https://github.com/user-attachments/assets/00000000-0000-0000-0000-'
    const supported = imageBase + '000000000001'
    const unsupported = imageBase + '000000000002'
    const offHost = imageBase + '000000000003'
    const redirect =
      'https://github-production-user-asset-6210df.s3.amazonaws.com/example?signature=temporary'
    const readmeMarkdown = [
      '# Guide',
      '![Screenshot][attached]',
      `[attached]: ${supported}`,
      `<img alt="Vector image" src="${unsupported}">`,
      `![External redirect](${offHost})`,
      `![Duplicate](${supported})`,
    ].join('\n\n')
    const entry: CachedEntry = {
      ...cached,
      readme: {
        ...cached.readme!,
        markdown: readmeMarkdown,
        sha256: sha256(readmeMarkdown),
        selectionVerified: true,
      },
    }
    const imageRequests: string[] = []
    const fetcher: typeof fetch = async (input, init) => {
      const address = String(input)
      if (address.endsWith('/commits/main')) return Response.json({ sha: commit })
      expect(new Headers(init?.headers).get('authorization')).toBeNull()
      expect(init?.redirect).toBe('manual')
      imageRequests.push(address)
      if (address === supported) return Response.redirect(redirect)
      if (address === unsupported)
        return new Response('<svg></svg>', { headers: { 'content-type': 'image/svg+xml' } })
      if (address === offHost) return Response.redirect('https://example.com/untrusted.png')
      if (address === redirect)
        return new Response(new Uint8Array(preview), { headers: { 'content-type': 'image/png' } })
      throw new Error(`Unexpected request to ${address}`)
    }
    const github = createGitHubClient({ fetcher, token: 'fixture-token' })
    const snapshot = await github.readme(metadata, readme, 'MIT', entry.readme)
    expect(imageRequests).toEqual([supported, redirect, unsupported, offHost])
    expect(snapshot?.attachments?.map((image) => image.url)).toEqual([supported])

    const cooked = cookRepositories([target], policy, [{ ...entry, readme: snapshot }])
    const imageFile = `${sha256(preview)}.png`
    const readmeFile = cooked.manifest.repositories.atlas?.readme?.file?.split('/').pop() ?? ''
    const { html } = JSON.parse(String(cooked.files.get(readmeFile)))
    expect(cooked.files.get(imageFile)).toEqual(preview)
    expect(cooked.files.size).toBe(2)
    expect(html).toContain(`src="./repository-content/${imageFile}" alt="Screenshot"`)
    expect(html).toContain(`href="${unsupported}">Vector image</a>`)
    expect(html).toContain(`href="${offHost}">External redirect</a>`)
    expect(html).not.toContain('signature=temporary')

    await github.readme(metadata, readme, 'MIT', snapshot)
    expect(imageRequests.filter((address) => address === supported)).toHaveLength(1)
  })

  it('keeps the pinned source link when an iframe cannot be shown in full', () => {
    const input = '# Docs\n\nSome normal prose.\n\n<iframe src="https://example.com/tutorial"></iframe>'
    const entry = {
      ...cached,
      readme: { ...cached.readme!, markdown: input, sha256: sha256(input) },
    }
    const result = cookRepositories([target], policy, [entry])
    expect(result.files.size).toBe(0)
    expect(result.manifest.repositories.atlas?.readme).toEqual({
      commit,
      path: 'docs/README.md',
      sourceUrl: `${url}/blob/${commit}/docs/README.md`,
    })
  })

  it('re-pins same-repository raw raster URLs to the selected README revision', () => {
    const input =
      '![Diagram](https://raw.githubusercontent.com/example/atlas/main/pictures/diagram.webp)'
    const { html } = compileReadme(input, { ...source, defaultBranch: 'main' })
    expect(html).toContain(
      `src="https://raw.githubusercontent.com/example/atlas/${commit}/pictures/diagram.webp"`,
    )
    expect(html).not.toContain('/main/')
  })

  it('cooks a deterministic, lazy document with notices and only publishes currently eligible content', () => {
    const { manifest, files } = cookRepositories([target], policy, [cached])
    const pilot = manifest.repositories.atlas?.readme
    expect(pilot).toMatchObject({
      sourceUrl: `${url}/blob/${commit}/docs/README.md`,
      license: 'MIT',
      excerpt: expect.any(String),
    })
    expect(pilot?.file).toMatch(/^repository-content\/[a-f0-9]{64}\.json$/)
    expect(files.size).toBe(1)
    expect(cookRepositories([target], policy, [cached])).toEqual({ manifest, files })
    const body = files.get(pilot!.file!.split('/')[1]!) as string
    expect(parseRepositoryReadmeAsset(JSON.parse(body), pilot!)).toMatchObject({
      html: expect.stringContaining('<h1 id="readme-atlas">Atlas</h1>'),
      notices: [{ path: 'LICENSE', sourceUrl: `${url}/blob/${commit}/LICENSE`, text: license }],
    })
    expect(
      parseRepositoryReadmeAsset({ ...JSON.parse(body), commit: 'wrong' }, pilot!),
    ).toBeUndefined()
    expect(repositoryContentUrl(pilot!.file!)).toBe(import.meta.env.BASE_URL + pilot!.file)
    expect(repositoryContentUrl('https://github.com/a/b')).toBe('')
    expect(repositoryContentUrl('repository-content/../readme.json')).toBe('')
    expect(cookRepositories([target], {}, [cached]).files.size).toBe(0)
    expect(
      cookRepositories([{ ...target, url: `${url}-renamed` }], policy, [cached]).manifest
        .repositories,
    ).toEqual({})
    expect(
      cookRepositories([target], policy, [{ ...cached, githubLicense: 'NOASSERTION' }]).files.size,
    ).toBe(0)
  })

  it('uses a verified pinned license and README when GitHub has no SPDX match', async () => {
    const pinnedReadme = {
      ...readme,
      pinned: {
        commit,
        path: 'docs/README.md',
        licensePath: 'LICENSE',
        licenseSha256: sha256(license),
      },
    }
    const approved: ContentPolicy = { [metadata.slug]: { readme: pinnedReadme } }
    const base = `https://raw.githubusercontent.com/example/atlas/${commit}/`
    const fetcher: typeof fetch = async (input) => {
      const address = String(input)
      if (address.startsWith('https://api.github.com/')) {
        return new Response(null, { status: 403, headers: { 'x-ratelimit-remaining': '0' } })
      }
      if (address === base + 'docs/README.md') return new Response(markdown)
      if (address === base + 'LICENSE') return new Response(license)
      throw new Error('Unexpected refresh request: ' + address)
    }
    const sourceOnly = {
      ...cached,
      githubLicense: 'NOASSERTION',
      readme: { ref: 'main', path: 'docs/README.md' },
    }
    const github = createGitHubClient({ fetcher })
    const entries = await refreshRepositories([target], approved, [sourceOnly], github)
    const result = entries[0]!
    expect(result.readme?.markdown).toBe(markdown)
    expect(cookRepositories([target], approved, entries).files.size).toBe(1)
    expect(
      cookRepositories([target], approved, [
        {
          ...result,
          readme: { ...result.readme!, notices: [{ path: 'LICENSE', text: 'Changed' }] },
        },
      ]).files.size,
    ).toBe(0)
    const rejected = await github.readme(
      metadata,
      {
        ...pinnedReadme,
        pinned: { ...pinnedReadme.pinned, licenseSha256: sha256('Changed') },
      },
      'NOASSERTION',
    )
    expect(rejected).toEqual({ commit, path: 'docs/README.md' })
  })

  it('refreshes pinned public files and only mirrors the verified approved cover', async () => {
    const requests: string[] = []
    const fetcher: typeof fetch = async (input, init) => {
      const address = String(input)
      requests.push(address)
      expect(init?.redirect).toBe('manual')
      if (address === coverUrl) {
        expect(new Headers(init?.headers).get('authorization')).toBeNull()
        return new Response(new Uint8Array(preview), { headers: { 'content-type': 'image/png' } })
      }
      if (address.endsWith('/graphql')) {
        expect(new Headers(init?.headers).get('authorization')).toBe('Bearer fixture-token')
        return Response.json({
          data: {
            repository: {
              databaseId: 100,
              isPrivate: false,
              nameWithOwner: metadata.slug,
              usesCustomOpenGraphImage: true,
              openGraphImageUrl: coverUrl,
            },
          },
        })
      }

      if (address.endsWith('/commits/main')) return Response.json({ sha: commit })
      if (address.endsWith(`/readme?ref=${commit}`)) {
        return Response.json(fileJson('docs/README.md', markdown))
      }
      if (address.startsWith('https://raw.githubusercontent.com/')) {
        expect(new Headers(init?.headers).get('authorization')).toBeNull()
        const base = `https://raw.githubusercontent.com/example/atlas/${commit}/`
        if (address === base + 'docs/README.md') return new Response(markdown)
        if (address === base + 'LICENSE') return new Response(license)
        throw new Error('Unexpected raw asset: ' + address)
      }
      return Response.json(repositoryJson(), { headers: { etag: '"repo-1"' } })
    }
    const approved: ContentPolicy = {
      [metadata.slug]: { readme, cover: coverPolicy },
    }
    const cache = await refreshRepositories(
      [target],
      approved,
      [],
      createGitHubClient({ fetcher, token: 'fixture-token' }),
    )
    const { manifest, files } = cookRepositories([target], approved, cache)
    expect(requests).toHaveLength(7)
    expect(cache[0]?.readme?.selectionVerified).toBe(true)
    expect(cache[0]?.metadata).toEqual(metadata)
    expect(manifest.repositories.atlas?.cover?.file).toMatch(/\.png$/)
    expect(files.size).toBe(2)
    const changed = {
      [metadata.slug]: { readme, cover: { ...coverPolicy, sha256: '0'.repeat(64) } },
    }
    expect(cookRepositories([target], changed, cache).files.size).toBe(1)
  })

  it('cooks an automatically licensed README with its notices and keeps ambiguous ones as links', async () => {
    const root = 'https://api.github.com/repos/example/atlas'
    let competingLicense = false
    const fetcher: typeof fetch = async (input) => {
      const address = String(input)
      if (address === root) {
        return Response.json({ ...repositoryJson(), license: { spdx_id: 'Apache-2.0' } })
      }
      if (address === `${root}/commits/main`) return Response.json({ sha: commit })
      if (address === `${root}/readme?ref=${commit}`) {
        return Response.json(fileJson('docs/README.md', markdown))
      }
      if (address === `${root}/license?ref=${commit}`) {
        return Response.json({ ...fileJson('LICENSE', license), license: { spdx_id: 'Apache-2.0' } })
      }
      if (address === `${root}/contents/?ref=${commit}`) {
        return Response.json([{ path: 'LICENSE', type: 'file' }, { path: 'NOTICE', type: 'file' }])
      }
      if (address === `${root}/contents/docs?ref=${commit}`) {
        const files = [{ path: 'docs/README.md', type: 'file' }]
        if (competingLicense) files.push({ path: 'docs/LICENSE', type: 'file' })
        return Response.json(files)
      }
      const raw = `https://raw.githubusercontent.com/example/atlas/${commit}`
      if (address === `${raw}/docs/README.md`) return new Response(markdown)
      if (address === `${raw}/LICENSE`) return new Response(license)
      if (address === `${raw}/NOTICE`) return new Response('Fixture notice')
      throw new Error(`Unexpected request to ${address}`)
    }
    const github = createGitHubClient({ fetcher })
    const snapshot = await refreshRepositories([target], {}, [], github)
    const { manifest, files } = cookRepositories([target], {}, snapshot)
    expect(manifest.repositories.atlas?.readme).toMatchObject({
      commit,
      license: 'Apache-2.0',
      file: expect.stringMatching(/\.json$/),
    })
    expect(JSON.parse(String([...files.values()][0])).notices).toEqual([
      { path: 'LICENSE', text: license, sourceUrl: `${url}/blob/${commit}/LICENSE` },
      { path: 'NOTICE', text: 'Fixture notice', sourceUrl: `${url}/blob/${commit}/NOTICE` },
    ])
    expect(
      cookRepositories([target], {}, [{ ...snapshot[0]!, githubLicense: 'MIT' }]).files.size,
    ).toBe(0)

    competingLicense = true
    const ambiguous = await refreshRepositories([target], {}, [], github)
    expect(ambiguous[0]?.readme).toEqual({ commit, path: 'docs/README.md' })
    expect(cookRepositories([target], {}, ambiguous).files.size).toBe(0)
  })

  it('discovers and retains a verified source link without caching unapproved README prose', async () => {
    let status = 200
    let responseUrl = url + '/blob/main/docs/README.md'
    const fetcher: typeof fetch = async (input) => {
      if (String(input).endsWith('/readme?ref=main')) {
        return status === 200
          ? Response.json({ ...fileJson('docs/README.md', markdown), html_url: responseUrl })
          : new Response(null, { status })
      }
      expect(String(input)).toBe('https://api.github.com/repos/example/atlas')
      return Response.json({ ...repositoryJson(), license: null })
    }
    const github = createGitHubClient({ fetcher })
    const snapshot = await refreshRepositories([target], {}, [], github)
    expect(snapshot[0]?.readme).toEqual({ ref: 'main', path: 'docs/README.md' })
    const cooked = cookRepositories([target], {}, snapshot)
    expect(cooked.manifest.repositories.atlas?.readme).toEqual({
      path: 'docs/README.md',
      sourceUrl: responseUrl,
    })
    expect(cooked.files.size).toBe(0)

    status = 503
    const retained = await refreshRepositories([target], {}, [cached], github)
    expect(retained[0]?.readme).toEqual({ commit, path: 'docs/README.md' })
    status = 200
    responseUrl = 'https://github.com/example/other/blob/main/docs/README.md'
    expect((await refreshRepositories([target], {}, [], github))[0]?.readme).toBeUndefined()
    status = 404
    expect((await refreshRepositories([target], {}, snapshot, github))[0]?.readme).toBeUndefined()
  })

  it('links only the verified publisher preview and omits the image from the artifact', async () => {
    const meta = `<meta content='${coverUrl}' property="og:image">`
    let markup = `<html><head>${meta}</head><body></body></html>`
    let fetches = 0
    const fetcher: typeof fetch = async (input, init) => {
      expect(new Headers(init?.headers).get('authorization')).toBeNull()
      const address = String(input)
      if (address === coverUrl) {
        fetches += 1
        return new Response(new Uint8Array(preview), { headers: { 'content-type': 'image/png' } })
      }
      if (address === url) {
        return new Response(markup, { headers: { 'content-type': 'text/html; charset=utf-8' } })
      }
      if (address.endsWith('/readme?ref=main')) return new Response(null, { status: 404 })
      expect(address).toBe('https://api.github.com/repos/example/atlas')
      return Response.json({ ...repositoryJson(), license: null })
    }
    const cover = { ...coverPolicy, mode: 'reference' as const }
    const approved: ContentPolicy = { [metadata.slug]: { cover } }
    const github = createGitHubClient({ fetcher })
    const snapshot = await refreshRepositories([target], approved, [], github)
    const cooked = cookRepositories([target], approved, snapshot)
    const reference = cooked.manifest.repositories.atlas?.cover
    expect(reference).toEqual({ sourceUrl: coverUrl, alt: '' })
    expect(cooked.files.size).toBe(0)
    expect(repositoryCoverUrl(reference!, metadata.githubId)).toBe(coverUrl)
    expect(repositoryCoverUrl(reference!, metadata.githubId + 1)).toBe('')
    expect(repositoryCoverUrl({ sourceUrl: coverUrl + '?tracking=1' }, metadata.githubId)).toBe('')
    expect(
      repositoryCoverUrl(
        { sourceUrl: coverUrl, file: 'repository-content/' + 'a'.repeat(64) + '.json' },
        metadata.githubId,
      ),
    ).toBe('')

    markup = `<html><head></head><body>${meta}</body></html>`
    const updated = await refreshRepositories([target], approved, snapshot, github)
    expect(updated[0]?.cover).toBeUndefined()
    expect(fetches).toBe(1)
  })

  it('uses the last-good identity on a temporary failure and drops authoritative redirects', async () => {
    const transient: typeof fetch = async (_input, init) => {
      expect(new Headers(init?.headers).get('if-none-match')).toBe('"repo-1"')
      return new Response(null, { status: 503 })
    }
    const targets = [target, { id: 'other', slug: 'example/other', url: url + '-other' }]
    // Check uncached failures separately since they have no conditional request.
    const unavailable: typeof fetch = async () => new Response(null, { status: 503 })
    expect(
      await refreshRepositories(
        [target],
        policy,
        [cached],
        createGitHubClient({ fetcher: transient }),
      ),
    ).toEqual([cached])
    expect(
      await refreshRepositories(
        targets,
        policy,
        [cached],
        createGitHubClient({ fetcher: unavailable }),
      ),
    ).toEqual([cached])
    const redirected: typeof fetch = async () =>
      new Response(null, {
        status: 301,
        headers: { location: 'https://api.github.com/repos/example/renamed' },
      })
    expect(
      await refreshRepositories(
        [target],
        policy,
        [cached],
        createGitHubClient({ fetcher: redirected }),
      ),
    ).toEqual([])
  })

  it('does not mirror the older approved README when GitHub selects another path', async () => {
    const replacementCommit = 'b'.repeat(40)
    const fetcher: typeof fetch = async (input) => {
      const address = String(input)
      expect(address).not.toContain('raw.githubusercontent.com')
      if (address.endsWith('/commits/main')) return Response.json({ sha: replacementCommit })
      if (address.endsWith(`/readme?ref=${replacementCommit}`)) {
        return Response.json(fileJson('.github/README.md', '# New repository README'))
      }
      expect(address).toBe('https://api.github.com/repos/example/atlas')
      return Response.json(repositoryJson())
    }
    const snapshot = await refreshRepositories(
      [target],
      policy,
      [cached],
      createGitHubClient({ fetcher }),
    )
    const cooked = cookRepositories([target], policy, snapshot)
    expect(cooked.files.size).toBe(0)
    expect(cooked.manifest.repositories.atlas?.readme).toEqual({
      commit: replacementCommit,
      path: '.github/README.md',
      sourceUrl: `${url}/blob/${replacementCommit}/.github/README.md`,
    })
  })

  it('preserves verified README links for unsupported documents and honors an authoritative document 404', async () => {
    let absent = false
    const fetcher: typeof fetch = async (input) => {
      const address = String(input)
      if (address.endsWith('/commits/main')) return Response.json({ sha: commit })
      if (address.startsWith('https://raw.githubusercontent.com/'))
        return new Response(null, { status: 404 })
      if (address.endsWith(`/readme?ref=${commit}`)) {
        return absent
          ? new Response(null, { status: 404 })
          : Response.json(fileJson('README.adoc', 'Fixture'))
      }
      return Response.json(repositoryJson())
    }
    const targets: ContentTarget[] = [target]
    const first = await refreshRepositories(targets, policy, [], createGitHubClient({ fetcher }))
    const unsupported = cookRepositories(targets, policy, first)
    expect(unsupported.manifest.repositories.atlas?.readme).toEqual({
      commit,
      path: 'README.adoc',
      sourceUrl: `${url}/blob/${commit}/README.adoc`,
    })
    expect(unsupported.files.size).toBe(0)
    absent = true
    const second = await refreshRepositories(
      targets,
      policy,
      first,
      createGitHubClient({ fetcher }),
    )
    expect(second[0]?.readme).toBeUndefined()
  })
})
