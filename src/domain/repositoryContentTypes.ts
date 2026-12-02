export interface RepositoryReadme {
  sourceUrl: string
  commit?: string
  path: string
  excerpt?: string
  file?: string
  license?: string
}

export interface RepositoryNotice {
  path: string
  sourceUrl: string
  text: string
}

export function githubCoverRepositoryId(url: string): number | undefined {
  const match =
    /^https:\/\/repository-images\.githubusercontent\.com\/([1-9]\d*)\/[a-z0-9_-]+$/i.exec(url)
  const id = match ? Number(match[1]) : undefined
  return Number.isSafeInteger(id) ? id : undefined
}

export interface RepositoryCover {
  file?: string
  sourceUrl: string
  alt?: string
}

export interface RepositoryContent {
  id: string
  slug: string
  owner: string
  name: string
  url: string
  description: string | null
  topics: string[]
  defaultBranch: string
  githubId: number
  readme?: RepositoryReadme
  cover?: RepositoryCover
}

export interface RepositoryReadmeAsset {
  schemaVersion: 1
  html: string
  sourceUrl: string
  commit: string
  notices: RepositoryNotice[]
}

export interface RepositoryContentManifest {
  schemaVersion: 1
  repositories: Record<string, RepositoryContent>
}
