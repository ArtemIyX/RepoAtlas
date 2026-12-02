import { z } from 'zod'
import { checkedReadmeAttachment, coverFormat } from './repository-content-cover.ts'
import { findReadmeAttachments } from './repository-content-markdown.ts'
import {
  approvedCoverUrl,
  cachedReadmePolicy,
  commitSchema,
  coverLimit,
  encodeRepositoryPath,
  githubBlobUrl,
  isRepositoryPath,
  noticeLimit,
  readmeAttachmentLimit,
  readmeLimit,
  readmePolicyHash,
  readmeLicenseMatches,
  sha256,
  supportedReadmeLicense,
} from './repository-content-model.ts'
import type {
  CachedCover,
  CachedReadme,
  CachedReadmeAttachment,
  ContentMetadata,
  ContentTarget,
  CoverPolicy,
  ReadmePolicy,
} from './repository-content-model.ts'

const api = 'https://api.github.com'
const rawGitHub = 'https://raw.githubusercontent.com'
const attachmentOrigins = new Set([
  'https://github-production-user-asset-6210df.s3.amazonaws.com',
  'https://user-images.githubusercontent.com',
  'https://private-user-images.githubusercontent.com',
])
const jsonLimit = 1024 * 1024
const githubPageLimit = 2 * 1024 * 1024
const retryLimitMs = 1_000

const repositoryResponse = z.object({
  owner: z.object({ login: z.string().max(100) }),
  name: z.string().max(100),
  full_name: z.string().max(201),
  html_url: z.string().max(250),
  description: z.string().max(500).nullable(),
  topics: z.array(z.string().max(80)).max(30).default([]),
  default_branch: z.string().min(1).max(255),
  id: z.int().positive(),
  private: z.boolean(),
  visibility: z.string().optional(),
  license: z.object({ spdx_id: z.string().nullable() }).nullable().optional(),
})
const shaResponse = z.object({ sha: commitSchema })
const fileIdentity = z.object({
  type: z.literal('file'),
  path: z.string().refine(isRepositoryPath),
})
const sourceFile = fileIdentity.extend({ html_url: z.string().max(1200) })
const detectedLicenseFile = fileIdentity.extend({
  license: z.object({ spdx_id: z.string().nullable() }).nullable(),
})
const directoryListing = z
  .array(z.object({ type: z.string(), path: z.string().refine(isRepositoryPath) }))
  .max(1000)
const licenseName = /^(?:licen[cs]es?|copying)(?:[._-]|$)/i
const noticeName = /^(?:notice|copyright)(?:[._-]|$)/i
const graphResponse = z.object({
  data: z.object({
    repository: z
      .object({
        databaseId: z.int().nullable(),
        isPrivate: z.boolean(),
        nameWithOwner: z.string(),
        usesCustomOpenGraphImage: z.boolean(),
        openGraphImageUrl: z.string(),
      })
      .nullable(),
  }),
})
const mediaTypes = { png: 'image/png', jpg: 'image/jpeg', webp: 'image/webp' } as const
const etagPattern = /^(?:W\/)?"[^"\r\n]{1,250}"$/

export class RequestFailure extends Error {
  readonly reason: string
  constructor(reason: string) {
    super(reason)
    this.reason = reason
  }
}

async function boundedBody(response: Response, limit: number): Promise<Buffer | undefined> {
  const size = Number(response.headers.get('content-length'))
  if (size > limit) {
    await response.body?.cancel()
    return undefined
  }

  const reader = response.body?.getReader()
  if (!reader) return Buffer.alloc(0)
  const chunks: Uint8Array[] = []
  let length = 0
  try {
    while (true) {
      const { value, done } = await reader.read()
      if (done) return Buffer.concat(chunks, length)
      length += value.length
      if (length > limit) {
        await reader.cancel()
        return undefined
      }
      chunks.push(value)
    }
  } catch {
    throw new RequestFailure('response body interrupted')
  } finally {
    reader.releaseLock()
  }
}

async function parseJson<T>(response: Response, schema: z.ZodType<T>): Promise<T> {
  const body = await boundedBody(response, jsonLimit)
  if (!body) throw new RequestFailure('oversized GitHub API response')
  try {
    return schema.parse(JSON.parse(body.toString('utf8')))
  } catch {
    throw new RequestFailure('invalid GitHub API response')
  }
}

function retryDelay(response: Response): number | undefined {
  const retry = response.headers.get('retry-after')
  if (retry !== null) {
    const seconds = Number(retry)
    return Number.isNaN(seconds) ? Math.max(0, Date.parse(retry) - Date.now()) : seconds * 1000
  }
  const reset = response.headers.get('x-ratelimit-reset')
  return reset ? Math.max(0, Number(reset) * 1000 - Date.now()) : undefined
}

function hasSocialPreview(html: string, url: string): boolean {
  const head = html.match(/<head\b[^>]*>([\s\S]*?)<\/head\s*>/i)?.[1]
  if (!head) return false
  for (const tag of head.matchAll(/<meta\s+[^>]*>/gi)) {
    const attributes = new Map(
      [...tag[0].matchAll(/\s([\w:-]+)\s*=\s*(?:"([^"]*)"|'([^']*)')/g)].map(
        ([, key, double, single]) => [key?.toLowerCase(), double ?? single],
      ),
    )
    if (attributes.get('property') === 'og:image' && attributes.get('content') === url) return true
  }
  return false
}

export function createGitHubClient({
  fetcher = fetch,
  token,
}: {
  fetcher?: typeof fetch
  token?: string
} = {}) {
  let rateLimited = false

  async function request(
    url: string,
    options: RequestInit = {},
    githubApi = true,
  ): Promise<Response> {
    if (githubApi && rateLimited) throw new RequestFailure('GitHub rate limit reached')

    const headers = new Headers(options.headers)
    headers.set('user-agent', 'RepoAtlas repository content refresh')
    if (githubApi) {
      headers.set('accept', 'application/vnd.github+json')
      headers.set('x-github-api-version', '2022-11-28')
      if (token) headers.set('authorization', `Bearer ${token}`)
    }

    for (let attempt = 0; ; attempt++) {
      let response: Response
      try {
        response = await fetcher(url, {
          ...options,
          headers,
          redirect: 'manual',
          signal: options.signal ?? AbortSignal.timeout(8_000),
        })
      } catch {
        throw new RequestFailure('request timed out or failed')
      }
      const rateLimitResponse =
        response.status === 429 ||
        (response.status === 403 &&
          (response.headers.get('x-ratelimit-remaining') === '0' ||
            response.headers.has('retry-after')))
      if (rateLimitResponse && githubApi) {
        const delay = retryDelay(response)
        await response.body?.cancel()
        if (attempt === 0 && delay !== undefined && delay >= 0 && delay <= retryLimitMs) {
          await new Promise((resolve) => setTimeout(resolve, delay))
          continue
        }
        rateLimited = true
        throw new RequestFailure('GitHub rate limit reached')
      }
      if (
        !response.ok &&
        response.status !== 304 &&
        response.status !== 404 &&
        !(response.status >= 301 && response.status <= 308)
      ) {
        await response.body?.cancel()
        throw new RequestFailure(`HTTP ${response.status}`)
      }
      return response
    }
  }

  async function repository(target: ContentTarget, etag?: string) {
    const response = await request(`${api}/repos/${target.slug}`, {
      headers: etag ? { 'if-none-match': etag } : undefined,
    })
    if (response.status === 304) return { state: 'unchanged' as const }
    if (!response.ok) {
      await response.body?.cancel()
      return { state: 'absent' as const }
    }
    const source = await parseJson(response, repositoryResponse)
    const slug = `${source.owner.login}/${source.name}`
    // Repository redirects and nonpublic responses never grant publication.
    if (
      source.private ||
      (target.githubId !== undefined && target.githubId !== source.id) ||
      (source.visibility !== undefined && source.visibility !== 'public') ||
      slug.toLowerCase() !== target.slug.toLowerCase() ||
      source.full_name !== slug ||
      source.html_url !== `https://github.com/${slug}`
    )
      return { state: 'absent' as const }

    const metadata: ContentMetadata = {
      id: target.id,
      slug,
      owner: source.owner.login,
      name: source.name,
      url: source.html_url,
      description: source.description,
      topics: [...new Set(source.topics)].sort(),
      defaultBranch: source.default_branch,
      githubId: source.id,
    }
    const returnedEtag = response.headers.get('etag')
    return {
      state: 'updated' as const,
      metadata,
      etag: returnedEtag && etagPattern.test(returnedEtag) ? returnedEtag : undefined,
      license: source.license?.spdx_id,
    }
  }

  async function readmeSource(metadata: ContentMetadata): Promise<CachedReadme | undefined> {
    const ref = metadata.defaultBranch
    if (!isRepositoryPath(ref)) throw new RequestFailure('invalid default ref')
    const response = await request(
      `${api}/repos/${metadata.slug}/readme?ref=${encodeURIComponent(ref)}`,
    )
    if (response.status === 404) {
      await response.body?.cancel()
      return undefined
    }
    if (!response.ok) {
      await response.body?.cancel()
      throw new RequestFailure('README moved')
    }
    const file = await parseJson(response, sourceFile)
    try {
      const canonical = new URL(githubBlobUrl(metadata.url, ref, file.path))
      const provided = new URL(file.html_url)
      if (
        provided.origin === canonical.origin &&
        !provided.username &&
        !provided.password &&
        !provided.search &&
        !provided.hash &&
        decodeURIComponent(provided.pathname) === decodeURIComponent(canonical.pathname)
      )
        return { ref, path: file.path }
    } catch {
      // Report a malformed or mismatched URL without logging the response.
    }
    throw new RequestFailure('README source did not match the repository and ref')
  }

  async function pinnedText(
    slug: string,
    commit: string,
    path: string,
    limit: number,
  ): Promise<string | undefined> {
    const response = await request(
      `${rawGitHub}/${slug}/${commit}/${encodeRepositoryPath(path)}`,
      {},
      false,
    )
    if (!response.ok) {
      await response.body?.cancel()
      if (response.status === 404) return undefined
      throw new RequestFailure('pinned GitHub source moved')
    }
    const bytes = await boundedBody(response, limit)
    if (!bytes) return undefined
    try {
      return new TextDecoder('utf-8', { fatal: true }).decode(bytes)
    } catch {
      return undefined
    }
  }

  async function discoverReadmePolicy(
    repo: string,
    commit: string,
    readmePath: string,
    githubLicense: string | null | undefined,
  ) {
    const license = supportedReadmeLicense(githubLicense)
    if (!license) return
    const response = await request(`${repo}/license?ref=${commit}`)
    if (!response.ok) {
      await response.body?.cancel()
      if (response.status === 404) return
      throw new RequestFailure('README license source moved')
    }
    const detected = await parseJson(response, detectedLicenseFile)
    if (detected.license?.spdx_id !== license || detected.path.includes('/')) return

    // Inspect the repository root and README ancestors for competing terms and notices.
    const directories = readmePath.split('/').slice(0, -1)
    const notices = [detected.path]
    for (let depth = 0; depth <= directories.length; depth++) {
      const directory = directories.slice(0, depth).join('/')
      const prefix = directory ? `${directory}/` : ''
      const listing = await request(
        `${repo}/contents/${encodeRepositoryPath(directory)}?ref=${commit}`,
      )
      if (!listing.ok) {
        await listing.body?.cancel()
        if (listing.status === 404) return
        throw new RequestFailure('README notice directory moved')
      }
      const files = await parseJson(listing, directoryListing)
      if (files.length === 1000) return
      if (depth === 0 && !files.some(({ path, type }) => path === detected.path && type === 'file'))
        return
      if (
        depth === directories.length &&
        !files.some(({ path, type }) => path === readmePath && type === 'file')
      )
        return

      for (const { path, type } of files) {
        const name = path.slice(prefix.length)
        if (!path.startsWith(prefix) || !name || name.includes('/')) return
        if (path === detected.path) continue
        if (licenseName.test(name)) return
        if (noticeName.test(name)) {
          if (type !== 'file') return
          notices.push(path)
        }
      }
    }
    if (notices.length > 8) return
    const policy: ReadmePolicy = { license, paths: [readmePath], notices: notices.sort() }
    return { policy, licensePath: detected.path }
  }

  async function readmeAttachment(
    url: string,
    limit: number,
    signal: AbortSignal,
  ): Promise<CachedReadmeAttachment | undefined> {
    let image = await request(url, { signal }, false)
    if (image.status >= 301 && image.status <= 308) {
      const location = image.headers.get('location')
      await image.body?.cancel()
      if (!location) return
      const redirect = new URL(location, url)
      if (!attachmentOrigins.has(redirect.origin) || redirect.username || redirect.password) return
      image = await request(redirect.href, { signal }, false)
    }
    const mime = image.headers.get('content-type')?.split(';')[0]?.trim().toLowerCase()
    if (!image.ok || !Object.values(mediaTypes).some((type) => type === mime)) {
      await image.body?.cancel()
      return
    }
    const bytes = await boundedBody(image, limit)
    if (!bytes) return
    const format = coverFormat(bytes)
    if (!format || mediaTypes[format] !== mime) return
    return { url, format, base64: bytes.toString('base64'), sha256: sha256(bytes) }
  }

  async function withReadmeAttachments(readme: CachedReadme): Promise<CachedReadme> {
    if (!readme.markdown) return readme
    const cached = new Map(readme.attachments?.map((attachment) => [attachment.url, attachment]))
    const attachments: CachedReadmeAttachment[] = []
    const signal = AbortSignal.timeout(8_000)
    let remaining = readmeAttachmentLimit
    for (const url of findReadmeAttachments(readme.markdown)) {
      if (remaining <= 0) break
      const existing = cached.get(url)
      const bytes = existing && checkedReadmeAttachment(existing)
      if (existing && bytes && bytes.length <= remaining) {
        remaining -= bytes.length
        attachments.push(existing)
        continue
      }
      if (signal.aborted) continue
      try {
        const image = await readmeAttachment(url, Math.min(coverLimit, remaining), signal)
        if (image) {
          remaining -= Buffer.byteLength(image.base64, 'base64')
          attachments.push(image)
        }
      } catch {
        // Attachment availability does not determine whether the README can be read.
      }
    }
    return attachments.length || readme.attachments ? { ...readme, attachments } : readme
  }

  async function readme(
    metadata: ContentMetadata,
    override: ReadmePolicy | undefined,
    githubLicense: string | null | undefined,
    previous?: CachedReadme,
  ) {
    const pinned = override?.pinned
    const eligibleLicense = override
      ? githubLicense === override.license
      : supportedReadmeLicense(githubLicense) !== undefined
    if (!pinned && !eligibleLicense) return readmeSource(metadata)
    const repo = `${api}/repos/${metadata.slug}`
    let commit = pinned?.commit
    if (!commit) {
      const revision = await request(
        `${repo}/commits/${encodeURIComponent(metadata.defaultBranch)}`,
      )
      if (revision.status === 404) {
        await revision.body?.cancel()
        return undefined
      }
      if (!revision.ok) {
        await revision.body?.cancel()
        throw new RequestFailure('default branch moved')
      }
      commit = (await parseJson(revision, shaResponse)).sha
    }
    const previousPolicy = cachedReadmePolicy(override, previous, githubLicense)
    if (
      previous?.commit === commit &&
      previous.selectionVerified &&
      previousPolicy &&
      previous.policyHash === readmePolicyHash(previousPolicy) &&
      previous.markdown &&
      readmeLicenseMatches(previous, previousPolicy, githubLicense)
    ) {
      return withReadmeAttachments(previous)
    }

    let path = pinned?.path
    if (!path) {
      const document = await request(`${repo}/readme?ref=${commit}`)
      if (!document.ok) {
        await document.body?.cancel()
        if (document.status === 404) return undefined
        throw new RequestFailure('README moved')
      }
      path = (await parseJson(document, fileIdentity)).path
    }
    const source: CachedReadme = { commit, path }
    if (!/\.(?:md|markdown)$/i.test(path) || (override && !override.paths.includes(path)))
      return source
    const automatic = override
      ? undefined
      : await discoverReadmePolicy(repo, commit, path, githubLicense)
    const approved = override ?? automatic?.policy
    if (!approved) return source
    const markdown = await pinnedText(metadata.slug, commit, path, readmeLimit)
    if (!markdown?.trim()) return source
    // The raw host returns a relative symlink target as plain text. Keep its GitHub link.
    if (/^(?:\.{1,2}\/)?(?:[\w.-]+\/)+[\w.-]+\.(?:md|markdown)$/i.test(markdown.trim()))
      return source

    const notices: NonNullable<CachedReadme['notices']> = []
    for (const notice of approved.notices) {
      const text = await pinnedText(metadata.slug, commit, notice, noticeLimit)
      if (!text?.trim()) return source
      notices.push({ path: notice, text })
    }
    if (!readmeLicenseMatches({ ...source, notices }, approved, githubLicense)) return source
    return withReadmeAttachments({
      ...source,
      selectionVerified: true,
      markdown,
      sha256: sha256(markdown),
      policyHash: readmePolicyHash(approved),
      ...(automatic && { automaticLicensePath: automatic.licensePath }),
      notices,
    })
  }

  async function cover(
    metadata: ContentMetadata,
    approved: CoverPolicy,
  ): Promise<CachedCover | undefined> {
    if (approvedCoverUrl(approved.url) !== metadata.githubId) return
    if (approved.mode === 'reference') {
      const page = await request(metadata.url, { headers: { accept: 'text/html' } }, false)
      if (!page.ok || !page.headers.get('content-type')?.startsWith('text/html')) {
        await page.body?.cancel()
        return
      }
      const html = await boundedBody(page, githubPageLimit)
      if (!html || !hasSocialPreview(html.toString('utf8'), approved.url)) return
    } else if (token) {
      const response = await request(`${api}/graphql`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          query:
            'query ($owner: String!, $name: String!) { repository(owner: $owner, name: $name) { databaseId isPrivate nameWithOwner usesCustomOpenGraphImage openGraphImageUrl } }',
          variables: { owner: metadata.owner, name: metadata.name },
        }),
      })
      if (!response.ok) {
        await response.body?.cancel()
        return
      }
      const { data } = await parseJson(response, graphResponse)
      const repo = data.repository
      if (
        !repo ||
        repo.isPrivate ||
        repo.databaseId !== metadata.githubId ||
        repo.nameWithOwner !== metadata.slug ||
        !repo.usesCustomOpenGraphImage ||
        repo.openGraphImageUrl !== approved.url
      )
        return
    }

    const image = await request(approved.url, {}, false)
    if (!image.ok) {
      await image.body?.cancel()
      return
    }
    const bytes = await boundedBody(image, coverLimit)
    if (!bytes) return
    const format = coverFormat(bytes)
    const mime = image.headers.get('content-type')?.split(';')[0]
    if (!format || mime !== mediaTypes[format] || sha256(bytes) !== approved.sha256) return
    return { url: approved.url, format, base64: bytes.toString('base64') }
  }

  return { repository, readme, readmeSource, cover }
}
