import manifest from '../generated/repository-content.json'
import { githubCoverRepositoryId } from './repositoryContentTypes.ts'

import type {
  RepositoryContent,
  RepositoryCover,
  RepositoryNotice,
  RepositoryReadme,
  RepositoryReadmeAsset,
} from './repositoryContentTypes.ts'

export type {
  RepositoryContent,
  RepositoryContentManifest,
  RepositoryCover,
  RepositoryNotice,
  RepositoryReadme,
  RepositoryReadmeAsset,
} from './repositoryContentTypes.ts'

const repositories: Readonly<Record<string, RepositoryContent>> = manifest.repositories

export function getRepositoryContent(id: string): RepositoryContent | undefined {
  return Object.prototype.hasOwnProperty.call(repositories, id) ? repositories[id] : undefined
}

export function repositoryContentUrl(file: string): string {
  return /^repository-content\/[a-f0-9]{64}\.(?:json|png|jpg|webp)$/.test(file)
    ? `${import.meta.env.BASE_URL}${file}`
    : ''
}

export function repositoryCoverUrl(cover: RepositoryCover, githubId: number): string {
  if (cover.file !== undefined) {
    return /\.(?:png|jpg|webp)$/.test(cover.file) ? repositoryContentUrl(cover.file) : ''
  }
  return githubCoverRepositoryId(cover.sourceUrl) === githubId ? cover.sourceUrl : ''
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null
}

function isNotice(value: unknown, readme: RepositoryReadme): value is RepositoryNotice {
  if (
    !isRecord(value) ||
    typeof value.path !== 'string' ||
    !value.path ||
    typeof value.text !== 'string' ||
    !value.text ||
    value.text.length > 65_536
  )
    return false

  const blob = readme.sourceUrl.split(`/blob/${readme.commit}/`)[0]
  const path = value.path.split('/').map(encodeURIComponent).join('/')
  return value.sourceUrl === `${blob}/blob/${readme.commit}/${path}`
}

export function parseRepositoryReadmeAsset(
  value: unknown,
  readme: RepositoryReadme,
): RepositoryReadmeAsset | undefined {
  if (
    !isRecord(value) ||
    value.schemaVersion !== 1 ||
    !readme.commit ||
    value.sourceUrl !== readme.sourceUrl ||
    value.commit !== readme.commit ||
    typeof value.html !== 'string' ||
    !value.html.trim() ||
    value.html.length > 2_097_152 ||
    !Array.isArray(value.notices) ||
    value.notices.length === 0 ||
    value.notices.length > 8 ||
    !value.notices.every((notice: unknown) => isNotice(notice, readme))
  )
    return undefined

  return {
    schemaVersion: 1,
    sourceUrl: readme.sourceUrl,
    commit: readme.commit,
    html: value.html,
    notices: value.notices,
  }
}
