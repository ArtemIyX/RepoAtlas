import { fileURLToPath } from 'node:url'
import { checkedCover } from './repository-content-cover.ts'
import { createGitHubClient, RequestFailure } from './repository-content-github.ts'
import {
  atomicWrite,
  cacheMatchesTarget,
  cachePath,
  contentTargets,
  policyFor,
  readmePolicyHash,
  readmeLicenseMatches,
  readContentCache,
  readContentPolicy,
} from './repository-content-model.ts'
import type {
  CachedEntry,
  ContentPolicy,
  ContentTarget,
  ReadmePolicy,
} from './repository-content-model.ts'

function reportFailure(target: ContentTarget, field: string, error: unknown) {
  const reason = error instanceof RequestFailure ? error.reason : 'unexpected response'
  console.warn(`[${target.id}] ${field}: ${reason}`)
}

function retainReadme(entry: CachedEntry, approved: ReadmePolicy | undefined) {
  const previous = entry.readme
  if (
    !previous?.markdown ||
    (approved &&
      readmeLicenseMatches(previous, approved, entry.githubLicense) &&
      previous.policyHash === readmePolicyHash(approved))
  )
    return previous

  const { commit, ref, path } = previous
  return { ...(commit && { commit }), ...(ref && { ref }), path }
}

// Workers share the client's rate-limit state. The cache writer publishes one complete snapshot.
export async function refreshRepositories(
  targets: ContentTarget[],
  policy: ContentPolicy,
  cache: CachedEntry[],
  github: ReturnType<typeof createGitHubClient>,
): Promise<CachedEntry[]> {
  const previous = new Map(cache.map((entry) => [entry.metadata.id, entry]))
  const next = new Map<string, CachedEntry>()
  let targetIndex = 0

  async function worker() {
    while (targetIndex < targets.length) {
      const target = targets[targetIndex++]!
      const last = previous.get(target.id)
      const existing = last && cacheMatchesTarget(last, target) ? last : undefined
      const approved = policyFor(policy, target.slug)
      let record: CachedEntry
      try {
        const response = await github.repository(target, existing?.metadataEtag)
        if (response.state === 'absent') {
          console.warn(`[${target.id}] public repository not found at its catalog URL`)
          continue
        }
        if (response.state === 'unchanged') {
          if (!existing) continue
          record = { ...existing }
        } else {
          const retained =
            response.metadata.githubId === existing?.metadata.githubId ? existing : undefined
          record = {
            catalogUrl: target.url,
            metadata: response.metadata,
            metadataEtag: response.etag,
            githubLicense: response.license,
            readme: retained?.readme,
            cover: retained?.cover,
          }
        }
      } catch (error) {
        reportFailure(target, 'metadata', error)
        if (!existing) continue
        if (!approved?.readme?.pinned) {
          const retainedReadme = retainReadme(existing, approved?.readme)
          next.set(
            target.id,
            retainedReadme === existing.readme ? existing : { ...existing, readme: retainedReadme },
          )
          continue
        }
        // Pinned public files can be verified without the GitHub API.
        record = { ...existing }
      }

      record.readme = retainReadme(record, approved?.readme)
      try {
        record.readme = approved?.readme
          ? await github.readme(
              record.metadata,
              approved.readme,
              record.githubLicense,
              record.readme,
            )
          : await github.readmeSource(record.metadata)
        if (approved?.readme && record.readme && !record.readme.markdown) {
          console.warn(`[${target.id}] README retained as a GitHub source link`)
        }
      } catch (error) {
        reportFailure(target, 'README', error)
      }

      if (approved?.cover) {
        const cover = approved.cover
        try {
          record.cover = await github.cover(record.metadata, cover)
        } catch (error) {
          reportFailure(target, 'cover', error)
          if (!checkedCover(record.cover, cover, record.metadata.githubId)) delete record.cover
        }
      } else {
        delete record.cover
      }

      next.set(target.id, record)
    }
  }

  await Promise.all([worker(), worker()])
  return targets.flatMap(({ id }) => {
    const entry = next.get(id)
    return entry ? [entry] : []
  })
}

async function main() {
  const targets = contentTargets()
  const policy = readContentPolicy()
  const cache = readContentCache()
  const github = createGitHubClient({ token: process.env.GITHUB_TOKEN?.trim() || undefined })
  const entries = await refreshRepositories(targets, policy, cache, github)
  atomicWrite(cachePath, JSON.stringify({ schemaVersion: 1, entries }) + '\n')
  const readers = entries.filter((entry) => entry.readme?.markdown).length
  const covers = entries.filter((entry) => entry.cover).length
  console.log(
    `Repository snapshot: ${entries.length}/${targets.length} profiles, ${readers} inline READMEs, ${covers} approved covers.`,
  )
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  await main()
}
