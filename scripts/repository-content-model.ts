import { githubCoverRepositoryId } from '../src/domain/repositoryContentTypes.ts'
import { createHash, randomUUID } from 'node:crypto'
import { lstatSync, mkdirSync, readFileSync, renameSync, unlinkSync, writeFileSync } from 'node:fs'
import { basename, dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { z } from 'zod'
import type { RepositoryContent } from '../src/domain/repositoryContentTypes.ts'
import { defaultCatalogDirectory, formatCatalogDiagnostic, readCatalog } from './catalog-files.ts'

export const cachePath = fileURLToPath(
  new URL('../.cache/repository-content.json', import.meta.url),
)
const policyPath = fileURLToPath(new URL('../data/repository-content-policy.json', import.meta.url))
export const readmeLimit = 256 * 1024
export const noticeLimit = 64 * 1024
export const coverLimit = 1024 * 1024
export const readmeAttachmentLimit = 4 * coverLimit
export const readmeAttachmentCount = 8

export function isGitHubReadmeAttachment(value: string) {
  return /^https:\/\/github\.com\/user-attachments\/assets\/[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(
    value,
  )
}
export const slugSchema = z
  .string()
  .regex(/^[a-z0-9-]+\/[a-z0-9_.-]+$/i)
  .max(150)
export const commitSchema = z.string().regex(/^[a-f0-9]{40}$/)
const digestSchema = z.string().regex(/^[a-f0-9]{64}$/)
const pathSchema = z
  .string()
  .max(512)
  .refine((path) =>
    path
      .split('/')
      .every((part) => part && part !== '.' && part !== '..' && !/[\\\u0000-\u001f]/.test(part)),
  )

const approvedCoverUrl = githubCoverRepositoryId
export { approvedCoverUrl }

const readmeLicenseSchema = z.enum(['Apache-2.0', 'MIT', 'BSD-2-Clause', 'BSD-3-Clause', 'ISC'])
const readmePolicySchema = z
  .strictObject({
    license: readmeLicenseSchema,
    paths: z.array(pathSchema).min(1).max(8),
    notices: z.array(pathSchema).min(1).max(8),
    pinned: z
      .strictObject({
        commit: commitSchema,
        path: pathSchema,
        licensePath: pathSchema,
        licenseSha256: digestSchema,
      })
      .optional(),
  })
  .refine(
    ({ pinned, paths, notices }) =>
      !pinned || (paths.includes(pinned.path) && notices.includes(pinned.licensePath)),
  )
const coverPolicySchema = z.strictObject({
  mode: z.literal('reference').optional(),
  url: z.string().refine((value) => approvedCoverUrl(value) !== undefined),
  sha256: digestSchema,
  permission: z.string().min(1).max(512),
  alt: z.string().min(1).max(180).optional(),
})
const policySchema = z.record(
  slugSchema,
  z.strictObject({
    readme: readmePolicySchema.optional(),
    cover: coverPolicySchema.optional(),
  }),
)

const metadataSchema = z.strictObject({
  id: z.string().max(200),
  slug: slugSchema,
  owner: z.string().max(100),
  name: z.string().max(100),
  url: z.string().max(250),
  description: z.string().max(500).nullable(),
  topics: z.array(z.string().max(80)).max(30),
  defaultBranch: z.string().min(1).max(255),
  githubId: z.int().positive(),
})
const imageFormat = z.enum(['png', 'jpg', 'webp'])
const cachedReadmeAttachmentSchema = z.strictObject({
  url: z.string().refine(isGitHubReadmeAttachment),
  format: imageFormat,
  base64: z.string().max(Math.ceil(coverLimit / 3) * 4),
  sha256: digestSchema,
})
const cachedReadmeSchema = z.strictObject({
  commit: commitSchema.optional(),
  ref: pathSchema.optional(),
  path: pathSchema,
  selectionVerified: z.boolean().optional(),
  automaticLicensePath: pathSchema.optional(),
  markdown: z.string().max(readmeLimit).optional(),
  sha256: digestSchema.optional(),
  policyHash: digestSchema.optional(),
  attachments: z.array(cachedReadmeAttachmentSchema).max(readmeAttachmentCount).optional(),
  notices: z
    .array(z.strictObject({ path: pathSchema, text: z.string().min(1).max(noticeLimit) }))
    .max(8)
    .optional(),
})
const cachedCoverSchema = z.strictObject({
  url: z.string().refine((value) => approvedCoverUrl(value) !== undefined),
  format: imageFormat,
  base64: z.string().max(Math.ceil(coverLimit / 3) * 4),
})
export const cacheEntrySchema = z.strictObject({
  catalogUrl: z.string().max(250),
  metadata: metadataSchema,
  metadataEtag: z
    .string()
    .regex(/^(?:W\/)?"[^"\r\n]{1,250}"$/)
    .optional(),
  githubLicense: z.string().max(80).nullish(),
  readmeChecked: z.boolean().optional(),
  readme: cachedReadmeSchema.optional(),
  cover: cachedCoverSchema.optional(),
})
const snapshotSchema = z.strictObject({
  schemaVersion: z.literal(1),
  entries: z.array(cacheEntrySchema),
})

export type ContentPolicy = z.infer<typeof policySchema>
export type ReadmePolicy = z.infer<typeof readmePolicySchema>
export type CoverPolicy = z.infer<typeof coverPolicySchema>
export type CachedEntry = z.infer<typeof cacheEntrySchema>
export type CachedReadme = z.infer<typeof cachedReadmeSchema>
export type CachedReadmeAttachment = z.infer<typeof cachedReadmeAttachmentSchema>
export type CachedCover = z.infer<typeof cachedCoverSchema>
export type ContentMetadata = Omit<RepositoryContent, 'readme' | 'cover'>
export type ContentTarget = { id: string; slug: string; url: string; githubId?: number }

export function sha256(value: string | Uint8Array): string {
  return createHash('sha256').update(value).digest('hex')
}

export function supportedReadmeLicense(value: unknown): ReadmePolicy['license'] | undefined {
  return readmeLicenseSchema.safeParse(value).data
}

export function cachedReadmePolicy(
  override: ReadmePolicy | undefined,
  readme: CachedReadme | undefined,
  githubLicense: CachedEntry['githubLicense'],
): ReadmePolicy | undefined {
  if (override) return override
  if (!readme?.selectionVerified || !readme.automaticLicensePath || !readme.notices) return
  const license = supportedReadmeLicense(githubLicense)
  const notices = readme.notices.map(({ path }) => path)
  if (!license || !notices.includes(readme.automaticLicensePath)) return
  return { license, paths: [readme.path], notices }
}

export function readmePolicyHash(policy: ReadmePolicy): string {
  return sha256(
    JSON.stringify([
      policy.license,
      policy.paths,
      policy.notices,
      ...(policy.pinned ? [policy.pinned] : []),
    ]),
  )
}

export function readmeLicenseMatches(
  readme: CachedReadme,
  policy: ReadmePolicy,
  githubLicense: CachedEntry['githubLicense'],
): boolean {
  const pinned = policy.pinned
  if (!pinned) return githubLicense === policy.license
  const notice = readme.notices?.find(({ path }) => path === pinned.licensePath)
  return (
    readme.commit === pinned.commit &&
    readme.path === pinned.path &&
    notice !== undefined &&
    sha256(notice.text) === pinned.licenseSha256
  )
}

export function encodeRepositoryPath(path: string): string {
  return path.split('/').map(encodeURIComponent).join('/')
}

export function githubBlobUrl(url: string, ref: string, path: string): string {
  return `${url}/blob/${encodeRepositoryPath(ref)}/${encodeRepositoryPath(path)}`
}

export function isRepositoryPath(value: string): boolean {
  return pathSchema.safeParse(value).success
}

export function contentTargets(): ContentTarget[] {
  const result = readCatalog(defaultCatalogDirectory)
  if (!result.ok) {
    throw new Error(
      result.diagnostics
        .map((diagnostic) => formatCatalogDiagnostic(defaultCatalogDirectory, diagnostic))
        .join('\n'),
    )
  }

  return result.catalog.repositories.map(({ id, url, githubId }) => ({
    id,
    url,
    githubId,
    slug: new URL(url).pathname.replace(/^\/|\/$/g, ''),
  }))
}

export function readContentPolicy(): ContentPolicy {
  return policySchema.parse(JSON.parse(readFileSync(policyPath, 'utf8')))
}

export function policyFor(policy: ContentPolicy, slug: string) {
  const key = slug.toLowerCase()
  return Object.prototype.hasOwnProperty.call(policy, key) ? policy[key] : undefined
}

export function readContentCache(path = cachePath): CachedEntry[] {
  try {
    return snapshotSchema.parse(JSON.parse(readFileSync(path, 'utf8'))).entries
  } catch (error) {
    if (!(error instanceof Error && 'code' in error && error.code === 'ENOENT')) {
      console.warn('Repository content cache could not be read. Using catalog-only data.')
    }
    return []
  }
}

export function cacheMatchesTarget(entry: CachedEntry, target: ContentTarget): boolean {
  const { metadata } = entry
  // ID, original catalog URL, canonical metadata URL, and owner/name must still agree.
  return (
    target.id === metadata.id &&
    target.url === entry.catalogUrl &&
    (target.githubId === undefined || target.githubId === metadata.githubId) &&
    target.slug.toLowerCase() === metadata.slug.toLowerCase() &&
    metadata.slug === `${metadata.owner}/${metadata.name}` &&
    metadata.url === `https://github.com/${metadata.slug}`
  )
}

export function atomicWrite(path: string, value: string | Uint8Array) {
  mkdirSync(dirname(path), { recursive: true })
  const temporary = join(dirname(path), `.${basename(path)}.${randomUUID()}.tmp`)
  writeFileSync(temporary, value, { flag: 'wx' })
  try {
    renameSync(temporary, path)
  } catch (error) {
    unlinkSync(temporary)
    throw error
  }
}

// Protect the known generated asset directory from a symlink or junction.
export function ensureAssetDirectory(path: string) {
  mkdirSync(path, { recursive: true })
  if (!lstatSync(path).isDirectory()) throw new Error('Repository content path must be a directory')
}
