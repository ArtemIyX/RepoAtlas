import type { CatalogRepository } from './catalog.ts'
import { parseGitHubRepositoryUrl } from './githubRepositoryUrl.ts'
import type { Category } from './types.ts'

const fillerWords = new Set(['a', 'an', 'and', 'for', 'in', 'of', 'the', 'to', 'with'])
const technicalAliases = new Map([
  ['cpp', 'c++'],
  ['csharp', 'c#'],
])

interface SearchScore {
  exact: number
  prefixes: number
  weight: number
}

function normalize(value: string) {
  return value.normalize('NFKC').toLowerCase().trim().replace(/\s+/gu, ' ')
}

function tokenize(value: string) {
  const tokens = value.match(/[\p{L}\p{M}\p{N}]+(?:\+{1,2}|#)?[\p{L}\p{M}\p{N}]*/gu) ?? []
  return tokens.map((token) => technicalAliases.get(token) ?? token)
}

function compareId(left: string, right: string) {
  return left < right ? -1 : Number(left > right)
}

function fieldTokens(
  repository: CatalogRepository,
  categoryNames: ReadonlyMap<string, string>,
  upstreamTopics: readonly string[],
) {
  const tokens = new Map<string, number>()

  function add(value: string | undefined, weight: number) {
    if (!value) return
    for (const token of tokenize(normalize(value))) {
      if (weight > (tokens.get(token) ?? 0)) tokens.set(token, weight)
    }
  }

  add(repository.id, 30)
  add(repository.name, 30)
  for (const alias of repository.aliases) add(alias, 20)
  for (const tag of repository.tags) add(tag, 18)
  for (const topic of upstreamTopics) add(topic, 18)
  add(repository.purpose, 15)
  add(repository.language, 12)
  add(categoryNames.get(repository.primaryCategoryId), 7)
  for (const categoryId of repository.secondaryCategoryIds) add(categoryNames.get(categoryId), 7)
  add(repository.description, 6)
  add(repository.owner, 4)
  add(repository.notes, 3)

  return tokens
}

// Walk only to the first mismatch. One deletion, insertion, substitution or
// neighboring transposition may fix it. Short and punctuation-sensitive terms
// opt out of fuzzy matching so languages such as C++ and C# remain distinct.
function isSingleTypo(left: string, right: string) {
  if (Math.abs(left.length - right.length) > 1) return false
  let mismatch = 0
  while (mismatch < left.length && left[mismatch] === right[mismatch]) mismatch++

  if (left.length > right.length) return left.slice(mismatch + 1) === right.slice(mismatch)
  if (right.length > left.length) return left.slice(mismatch) === right.slice(mismatch + 1)
  if (left.slice(mismatch + 1) === right.slice(mismatch + 1)) return true

  return (
    left[mismatch] === right[mismatch + 1] &&
    left[mismatch + 1] === right[mismatch] &&
    left.slice(mismatch + 2) === right.slice(mismatch + 2)
  )
}

const plainWord = /^\p{L}[\p{L}\p{M}]*$/u

function compareScore(left: SearchScore, right: SearchScore) {
  return right.exact - left.exact || right.prefixes - left.prefixes || right.weight - left.weight
}

export function createRepositorySearch(
  repositories: readonly CatalogRepository[],
  categories: readonly Readonly<Category>[],
  topicsForRepository: (id: string) => readonly string[] | undefined = () => undefined,
) {
  const categoryNames = new Map(categories.map(({ id, name }) => [id, name]))
  const ids = Object.freeze(repositories.map(({ id }) => id).sort(compareId))
  const postings = new Map<string, Map<string, number>>()
  const exactNames = new Map<string, Map<string, number>>()
  const ownerNames = new Map<string, string>()

  function addExact(value: string, id: string, priority: number) {
    const key = normalize(value)
    const matches = exactNames.get(key) ?? new Map<string, number>()
    matches.set(id, Math.max(priority, matches.get(id) ?? 0))
    exactNames.set(key, matches)
  }

  for (const repository of repositories) {
    const { id, owner, name, aliases } = repository
    const ownerName = normalize(`${owner}/${name}`)
    ownerNames.set(ownerName, id)
    addExact(id, id, 3)
    addExact(ownerName, id, 3)
    addExact(name, id, 2)
    for (const alias of aliases) addExact(alias, id, 2)

    for (const [token, weight] of fieldTokens(
      repository,
      categoryNames,
      topicsForRepository(id) ?? [],
    )) {
      const byId = postings.get(token) ?? new Map<string, number>()
      byId.set(id, weight)
      postings.set(token, byId)
    }
  }

  function matchTerm(term: string) {
    const matches = new Map<string, SearchScore>()
    const fuzzy = term.length >= 4 && plainWord.test(term)

    for (const [token, byId] of postings) {
      const exact = Number(token === term)
      const prefixes = Number(!exact && term.length >= 2 && token.startsWith(term))
      if (!exact && !prefixes && !(fuzzy && plainWord.test(token) && isSingleTypo(term, token)))
        continue

      for (const [id, weight] of byId) {
        const previous = matches.get(id)
        const candidate = { exact, prefixes, weight }
        if (!previous || compareScore(candidate, previous) < 0) matches.set(id, candidate)
      }
    }

    return matches
  }

  function search(query: string): readonly string[] {
    const key = normalize(query)
    if (!key) return ids

    const url = parseGitHubRepositoryUrl(query.trim())
    if (url) {
      const id = ownerNames.get(normalize(`${url.owner}/${url.name}`))
      return id ? [id] : []
    }

    const exact = exactNames.get(key)
    const queryTerms = tokenize(key)
    const meaningfulTerms = queryTerms.filter((term) => !fillerWords.has(term))
    const [firstTerm, ...remaining] = new Set(meaningfulTerms.length ? meaningfulTerms : queryTerms)
    const ranked = firstTerm ? matchTerm(firstTerm) : new Map<string, SearchScore>()

    for (const term of remaining) {
      if (!ranked.size) break
      const matches = matchTerm(term)
      for (const [id, score] of ranked) {
        const match = matches.get(id)
        if (!match) {
          ranked.delete(id)
          continue
        }
        score.exact += match.exact
        score.prefixes += match.prefixes
        score.weight += match.weight
      }
    }

    // Exact names and aliases remain available even if punctuation produces
    // no searchable terms. All other candidates must cover every query term.
    for (const id of exact?.keys() ?? []) {
      if (!ranked.has(id)) ranked.set(id, { exact: 0, prefixes: 0, weight: 0 })
    }

    return [...ranked]
      .sort(([leftId, left], [rightId, right]) => {
        return (
          (exact?.get(rightId) ?? 0) - (exact?.get(leftId) ?? 0) ||
          compareScore(left, right) ||
          compareId(leftId, rightId)
        )
      })
      .map(([id]) => id)
  }

  return { search }
}
