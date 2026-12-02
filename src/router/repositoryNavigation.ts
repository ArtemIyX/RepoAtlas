import { repositorySchema } from '../domain/schema'

export type RepositoryLocation =
  { kind: 'overview' } | { kind: 'repository'; id: string } | { kind: 'invalid' }

const repositoryPrefix = '#repo/'
const repositoryId = repositorySchema.shape.id

function readLocation(hash: string): RepositoryLocation {
  if (!hash) return { kind: 'overview' }
  if (!hash.startsWith(repositoryPrefix)) return { kind: 'invalid' }

  try {
    const id = decodeURIComponent(hash.slice(repositoryPrefix.length))
    if (repositoryId.safeParse(id).success) return { kind: 'repository', id }
  } catch {
    // Malformed percent encoding is an invalid link.
  }
  return { kind: 'invalid' }
}

export function startRepositoryNavigation(
  browser: Window,
  onLocation: (location: RepositoryLocation) => void,
) {
  let previousHash: string | undefined

  // Back and Forward can fire both events for one change of fragment.
  function syncLocation() {
    const hash = browser.location.hash
    if (hash === previousHash) return
    previousHash = hash
    onLocation(readLocation(hash))
  }

  function shareUrl(id: string) {
    const url = new URL(browser.location.href)
    url.hash = repositoryPrefix + repositoryId.parse(id)
    return url.href
  }

  function open(id: string) {
    const current = readLocation(browser.location.hash)
    if (current.kind !== 'repository' || current.id !== id) {
      browser.history.pushState(null, '', shareUrl(id))
    }
    syncLocation()
  }

  function close() {
    const url = new URL(browser.location.href)
    if (!url.hash) return
    url.hash = ''
    browser.history.replaceState(browser.history.state, '', url.href)
    syncLocation()
  }

  syncLocation()
  browser.addEventListener('popstate', syncLocation)
  browser.addEventListener('hashchange', syncLocation)

  return {
    open,
    close,
    shareUrl,
    dispose() {
      browser.removeEventListener('popstate', syncLocation)
      browser.removeEventListener('hashchange', syncLocation)
    },
  }
}
