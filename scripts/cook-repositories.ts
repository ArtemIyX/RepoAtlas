import { readdirSync, unlinkSync } from 'node:fs'
import { basename, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import type {
  RepositoryContent,
  RepositoryContentManifest,
  RepositoryReadmeAsset,
} from '../src/domain/repositoryContentTypes.ts'
import { checkedCover, checkedReadmeAttachment } from './repository-content-cover.ts'
import { compileReadme, UnsupportedReadmeMarkup } from './repository-content-markdown.ts'
import {
  atomicWrite,
  cacheMatchesTarget,
  cachedReadmePolicy,
  contentTargets,
  ensureAssetDirectory,
  githubBlobUrl,
  noticeLimit,
  policyFor,
  readContentCache,
  readContentPolicy,
  readmeAttachmentLimit,
  readmeLimit,
  readmePolicyHash,
  readmeLicenseMatches,
  sha256,
} from './repository-content-model.ts'
import type { CachedEntry, ContentPolicy, ContentTarget } from './repository-content-model.ts'

const assetLocation = 'repository-content'
const assetNamePattern = /^[a-f0-9]{64}\.(?:json|png|jpg|webp)$/
const output = fileURLToPath(new URL('../src/generated/repository-content.json', import.meta.url))
const assetDirectory = fileURLToPath(new URL('../public/repository-content/', import.meta.url))

export function cookRepositories(
  targets: ContentTarget[],
  policy: ContentPolicy,
  cache: CachedEntry[],
) {
  const files = new Map<string, string | Buffer>()
  const entries = new Map(cache.map((entry) => [entry.metadata.id, entry]))
  const repositories: Record<string, RepositoryContent> = Object.create(null)

  function addFile(content: string | Buffer, extension: string, outputFiles = files) {
    const name = `${sha256(content)}.${extension}`
    outputFiles.set(name, content)
    return `${assetLocation}/${name}`
  }

  for (const target of targets) {
    const entry = entries.get(target.id)
    if (!entry || !cacheMatchesTarget(entry, target)) continue
    const approved = policyFor(policy, target.slug)
    const repository: RepositoryContent = { ...entry.metadata }

    const readme = entry.readme
    const readmePolicy = cachedReadmePolicy(approved?.readme, readme, entry.githubLicense)
    const ref = readme?.commit ?? readme?.ref
    if (readme && ref) {
      const { commit, path, markdown, sha256: digest, policyHash, notices } = readme
      const { url, description } = repository
      const sourceUrl = githubBlobUrl(url, ref, path)
      repository.readme = { ...(commit && { commit }), path, sourceUrl }
      if (
        commit &&
        readmePolicy &&
        readmeLicenseMatches(readme, readmePolicy, entry.githubLicense) &&
        readmePolicy.paths.includes(path) &&
        /\.(?:md|markdown)$/i.test(path) &&
        policyHash === readmePolicyHash(readmePolicy) &&
        markdown &&
        Buffer.byteLength(markdown) <= readmeLimit &&
        digest === sha256(markdown) &&
        notices?.length === readmePolicy.notices.length &&
        notices.every(
          (notice, index) =>
            notice.path === readmePolicy.notices[index] &&
            Buffer.byteLength(notice.text) <= noticeLimit,
        )
      ) {
        try {
          const imageFiles = new Map<string, string | Buffer>()
          const attachments = new Map(
            readme.attachments?.map((attachment) => [attachment.url, attachment]),
          )
          const attachmentPaths = new Map<string, string>()
          let remaining = readmeAttachmentLimit
          const { html, excerpt } = compileReadme(
            markdown,
            { url, path, commit, description, defaultBranch: repository.defaultBranch },
            (imageUrl) => {
              const publishedPath = attachmentPaths.get(imageUrl)
              if (publishedPath) return publishedPath
              const attachment = attachments.get(imageUrl)
              if (!attachment) return
              const bytes = checkedReadmeAttachment(attachment)
              if (!bytes || bytes.length > remaining) return
              remaining -= bytes.length
              const imagePath = './' + addFile(bytes, attachment.format, imageFiles)
              attachmentPaths.set(imageUrl, imagePath)
              return imagePath
            },
          )
          if (html.trim() && html.length <= 2_097_152) {
            for (const [name, bytes] of imageFiles) files.set(name, bytes)
            const asset: RepositoryReadmeAsset = {
              schemaVersion: 1,
              html,
              sourceUrl,
              commit,
              notices: notices.map((notice) => ({
                ...notice,
                sourceUrl: githubBlobUrl(url, commit, notice.path),
              })),
            }
            repository.readme.file = addFile(JSON.stringify(asset) + '\n', 'json')
            repository.readme.excerpt = excerpt
            repository.readme.license = readmePolicy.license
          }
        } catch (error) {
          const reason =
            error instanceof UnsupportedReadmeMarkup
              ? 'README contains unsupported embedded content'
              : 'README rendering failed'
          console.warn(`[${target.id}] ${reason}. Using the source link.`)
        }
      }
    }

    if (entry.cover && approved?.cover) {
      const bytes = checkedCover(entry.cover, approved.cover, repository.githubId)
      if (bytes) {
        repository.cover = {
          ...(approved.cover.mode !== 'reference' && { file: addFile(bytes, entry.cover.format) }),
          sourceUrl: entry.cover.url,
          alt: approved.cover.alt ?? '',
        }
      }
    }

    repositories[target.id] = repository
  }

  const manifest: RepositoryContentManifest = { schemaVersion: 1, repositories }
  return { manifest, files }
}

function main() {
  const targets = contentTargets()
  const cache = readContentCache()
  const { manifest, files } = cookRepositories(targets, readContentPolicy(), cache)
  ensureAssetDirectory(assetDirectory)
  for (const [name, content] of files) atomicWrite(join(assetDirectory, name), content)
  atomicWrite(output, JSON.stringify(manifest) + '\n')

  const cached = new Map(cache.map((entry) => [entry.metadata.id, entry]))
  const coverage = { inline: 0, 'GitHub link': 0, 'no README': 0, unavailable: 0 }
  for (const target of targets) {
    const readme = manifest.repositories[target.id]?.readme
    const entry = cached.get(target.id)
    if (readme?.file) coverage.inline++
    else if (readme?.sourceUrl) coverage['GitHub link']++
    else if (entry?.readmeChecked && cacheMatchesTarget(entry, target)) coverage['no README']++
    else coverage.unavailable++
  }
  console.log(
    `README coverage (${targets.length} repositories): ` +
      Object.entries(coverage).map(([label, count]) => `${count} ${label}`).join(', '),
  )

  // Remove only content-addressed generated files, never directories or unrelated public assets.
  for (const entry of readdirSync(assetDirectory, { withFileTypes: true })) {
    const name = basename(entry.name)
    if (entry.isFile() && assetNamePattern.test(name) && !files.has(name)) {
      try {
        unlinkSync(join(assetDirectory, name))
      } catch (error) {
        if (!(error instanceof Error && 'code' in error && error.code === 'ENOENT')) throw error
      }
    }
  }
}

if (process.argv[1] === fileURLToPath(import.meta.url)) main()
