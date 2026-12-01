import type { z } from 'zod'
import { parseGitHubRepositoryUrl } from './githubRepositoryUrl.ts'
import {
  atlasConfigSchema,
  categoriesSchema,
  relationshipsSchema,
  repositoriesSchema,
} from './schema.ts'
import type { AtlasConfig, Category, Relationship, Repository } from './types.ts'

export const catalogFiles = [
  'atlas.config.json',
  'categories.json',
  'repositories.json',
  'relationships.json',
] as const

export type CatalogFile = (typeof catalogFiles)[number]
export type CatalogInput = Partial<Record<CatalogFile, unknown>>

export interface CatalogDiagnostic {
  file: CatalogFile
  recordId?: string
  path: (string | number)[]
  message: string
}

interface NormalizedCatalog {
  config: AtlasConfig
  categories: Category[]
  repositories: Repository[]
  relationships: Relationship[]
}

type ValidationResult =
  { ok: true; catalog: NormalizedCatalog } | { ok: false; diagnostics: CatalogDiagnostic[] }

export function validateCatalog(
  input: CatalogInput,
  loadDiagnostics: readonly CatalogDiagnostic[] = [],
): ValidationResult {
  const diagnostics = [...loadDiagnostics]
  const config = parseFile('atlas.config.json', atlasConfigSchema, input, diagnostics)
  const categories = parseFile('categories.json', categoriesSchema, input, diagnostics)
  const repositories = parseFile('repositories.json', repositoriesSchema, input, diagnostics)
  const relationships = parseFile('relationships.json', relationshipsSchema, input, diagnostics)

  const categoryIds = categories && collectIds('categories.json', categories, diagnostics)
  const repositoryIds = repositories && collectIds('repositories.json', repositories, diagnostics)
  const normalizedRepositories =
    repositories &&
    validateRepositories(repositories, input['repositories.json'], categoryIds, diagnostics)
  if (relationships) validateRelationships(relationships, repositoryIds, diagnostics)

  if (!config || !categories || !normalizedRepositories || !relationships || diagnostics.length) {
    return { ok: false, diagnostics }
  }
  return {
    ok: true,
    catalog: { config, categories, repositories: normalizedRepositories, relationships },
  }
}

function parseFile<T>(
  file: CatalogFile,
  schema: z.ZodType<T>,
  input: CatalogInput,
  diagnostics: CatalogDiagnostic[],
): T | undefined {
  if (
    !Object.prototype.hasOwnProperty.call(input, file) &&
    diagnostics.some((diagnostic) => diagnostic.file === file)
  ) {
    return
  }
  const raw = input[file]
  const result = schema.safeParse(raw)
  if (result.success) return result.data

  for (const issue of result.error.issues) {
    const path = issue.path.map((part) => (typeof part === 'symbol' ? String(part) : part))
    const record = typeof path[0] === 'number' ? recordAt(raw, path[0]) : undefined
    const recordId = typeof record?.id === 'string' ? record.id : undefined
    diagnostics.push({ file, recordId, path, message: issue.message })
  }
}

function recordAt(raw: unknown, index: number): Record<string, unknown> | undefined {
  if (!Array.isArray(raw)) return
  const record: unknown = raw[index]
  if (typeof record === 'object' && record !== null && !Array.isArray(record)) {
    return record as Record<string, unknown>
  }
}

function collectIds(
  file: CatalogFile,
  records: readonly { id: string }[],
  diagnostics: CatalogDiagnostic[],
): Set<string> {
  const ids = new Set<string>()
  records.forEach(({ id }, index) => {
    if (alreadySeen(ids, id)) {
      diagnostics.push({ file, recordId: id, path: [index, 'id'], message: 'Duplicate ID' })
    }
  })
  return ids
}

function validateRepositories(
  repositories: readonly Repository[],
  raw: unknown,
  categoryIds: ReadonlySet<string> | undefined,
  diagnostics: CatalogDiagnostic[],
): Repository[] {
  const identities = new Set<string>()
  const githubIds = new Set<number>()

  return repositories.map((repository, index) => {
    function report(field: string, message: string, item?: number) {
      diagnostics.push({
        file: 'repositories.json',
        recordId: repository.id,
        path: item === undefined ? [index, field] : [index, field, item],
        message,
      })
    }

    const identity = repositoryIdentity(repository.owner, repository.name)
    if (alreadySeen(identities, identity)) report('name', 'Duplicate repository owner and name')
    if (repository.githubId !== undefined && alreadySeen(githubIds, repository.githubId)) {
      report('githubId', 'Duplicate GitHub ID')
    }

    // Zod's URL parser can strip whitespace. Apply the repository policy to the source string.
    const inputRecord = recordAt(raw, index)
    const rawUrl = inputRecord?.url
    const url = typeof rawUrl === 'string' ? parseGitHubRepositoryUrl(rawUrl) : undefined
    if (!url) {
      report('url', invalidUrlMessage)
    } else if (repositoryIdentity(url.owner, url.name) !== identity) {
      report('url', 'URL owner and repository name must match this record')
    }
    const rawUpstream = inputRecord?.upstreamUrl
    const upstreamUrl =
      typeof rawUpstream === 'string' ? parseGitHubRepositoryUrl(rawUpstream) : undefined
    if (repository.upstreamUrl !== undefined && !upstreamUrl) {
      report('upstreamUrl', invalidUrlMessage)
    }

    if (categoryIds && !categoryIds.has(repository.primaryCategoryId)) {
      report(
        'primaryCategoryId',
        `Category ID ${JSON.stringify(repository.primaryCategoryId)} does not exist`,
      )
    }
    const secondaryIds = new Set<string>()
    repository.secondaryCategoryIds.forEach((id, item) => {
      if (alreadySeen(secondaryIds, id)) {
        report('secondaryCategoryIds', 'Duplicate secondary category', item)
      }
      if (id === repository.primaryCategoryId) {
        report('secondaryCategoryIds', 'Secondary category must differ from primary category', item)
      } else if (categoryIds && !categoryIds.has(id)) {
        report('secondaryCategoryIds', `Category ID ${JSON.stringify(id)} does not exist`, item)
      }
    })

    return {
      ...repository,
      url: url?.url ?? repository.url,
      ...(upstreamUrl && { upstreamUrl: upstreamUrl.url }),
      tags: normalizeLabels(repository.tags),
      aliases: normalizeLabels(repository.aliases),
    }
  })
}

const invalidUrlMessage = 'Expected an HTTPS GitHub repository root URL'
const symmetricTypes = new Set<Relationship['type']>([
  'alternative-to',
  'integrates-with',
  'related-to',
])

function validateRelationships(
  relationships: readonly Relationship[],
  repositoryIds: ReadonlySet<string> | undefined,
  diagnostics: CatalogDiagnostic[],
) {
  collectIds('relationships.json', relationships, diagnostics)
  const triples = new Set<string>()

  relationships.forEach(({ id, source, target, type }, index) => {
    function report(field: 'source' | 'target' | 'type', message: string) {
      diagnostics.push({
        file: 'relationships.json',
        recordId: id,
        path: [index, field],
        message,
      })
    }

    if (repositoryIds && !repositoryIds.has(source)) {
      report('source', `Repository ID ${JSON.stringify(source)} does not exist`)
    }
    if (repositoryIds && !repositoryIds.has(target)) {
      report('target', `Repository ID ${JSON.stringify(target)} does not exist`)
    }
    if (source === target) report('target', 'Relationship must connect two different repositories')

    const reversed = symmetricTypes.has(type) && source > target
    const triple = reversed ? `${type}:${target}:${source}` : `${type}:${source}:${target}`
    if (alreadySeen(triples, triple)) report('type', 'Duplicate relationship')
  })
}

function repositoryIdentity(owner: string, name: string) {
  return `${owner.toLowerCase()}/${name.toLowerCase()}`
}

function normalizeLabels(values: readonly string[]): string[] {
  const seen = new Set<string>()
  return values
    .map((value) => value.trim().normalize('NFC'))
    .filter((value) => {
      return !alreadySeen(seen, value.toLowerCase().normalize('NFC'))
    })
}

function alreadySeen<T>(seen: Set<T>, value: T): boolean {
  if (seen.has(value)) return true
  seen.add(value)
  return false
}
