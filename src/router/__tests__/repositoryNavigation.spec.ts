import { afterEach, describe, expect, it, vi } from 'vitest'
import { startRepositoryNavigation, type RepositoryLocation } from '../repositoryNavigation'

const handles: ReturnType<typeof startRepositoryNavigation>[] = []
const overview = '/RepoAtlas/?mode=preview'
const initialUrl = window.location.href

function start(path = overview) {
  window.history.replaceState(null, '', path)
  const onLocation = vi.fn<(location: RepositoryLocation) => void>()
  const navigation = startRepositoryNavigation(window, onLocation)
  handles.push(navigation)
  return { navigation, onLocation }
}

afterEach(() => {
  for (const handle of handles.splice(0)) handle.dispose()
  window.history.replaceState(null, '', initialUrl)
})

describe('repository hash navigation', () => {
  it('reads a direct repository link immediately and keeps the project path and query when sharing', () => {
    const { navigation, onLocation } = start(overview + '#repo/vue-router')

    expect(onLocation).toHaveBeenCalledExactlyOnceWith({ kind: 'repository', id: 'vue-router' })
    expect(navigation.shareUrl('vue')).toBe(window.location.origin + overview + '#repo/vue')
    expect(window.location.hash).toBe('#repo/vue-router')
  })

  it('decodes an encoded catalog ID once and avoids a duplicate entry for the same repository', () => {
    const { navigation, onLocation } = start(overview + '#repo/%76ue')
    const length = window.history.length

    expect(onLocation).toHaveBeenCalledExactlyOnceWith({ kind: 'repository', id: 'vue' })
    navigation.open('vue')
    expect(window.history.length).toBe(length)
    expect(onLocation).toHaveBeenCalledTimes(1)
  })

  it.each([
    '#repo/',
    '#repo/vue%ZZ',
    '#repo/%2576ue',
    '#repo/vue%2Frouter',
    '#repo/Vue',
    '#repo/vue/router',
    '#category/tooling',
  ])('reports an invalid link for %s and keeps the overview available', (hash) => {
    const { navigation, onLocation } = start(overview + hash)

    expect(onLocation).toHaveBeenCalledExactlyOnceWith({ kind: 'invalid' })
    navigation.close()
    expect(onLocation).toHaveBeenLastCalledWith({ kind: 'overview' })
    expect(window.location.hash).toBe('')
  })

  it('pushes chosen repositories and restores them once each when moving Back and Forward', async () => {
    const { navigation, onLocation } = start()
    const length = window.history.length

    expect(onLocation).toHaveBeenCalledExactlyOnceWith({ kind: 'overview' })
    navigation.open('vue-router')
    navigation.open('vue')
    expect(window.history.length).toBe(length + 2)
    expect(window.location.hash).toBe('#repo/vue')

    onLocation.mockClear()
    window.history.back()
    await vi.waitFor(() =>
      expect(onLocation).toHaveBeenCalledExactlyOnceWith({ kind: 'repository', id: 'vue-router' }),
    )

    onLocation.mockClear()
    window.history.forward()
    await vi.waitFor(() =>
      expect(onLocation).toHaveBeenCalledExactlyOnceWith({ kind: 'repository', id: 'vue' }),
    )
    expect(window.history.length).toBe(length + 2)
  })

  it('closes a direct link in place without an extra history entry or loss of URL context', () => {
    const { navigation, onLocation } = start(overview + '#repo/vite')
    window.history.replaceState({ marker: 1 }, '', window.location.href)
    const length = window.history.length

    navigation.close()

    expect(window.location.href).toBe(window.location.origin + overview)
    expect(window.history.state).toEqual({ marker: 1 })
    expect(window.history.length).toBe(length)
    expect(onLocation).toHaveBeenLastCalledWith({ kind: 'overview' })

    navigation.close()
    expect(onLocation).toHaveBeenCalledTimes(2)
  })

  it('handles external fragment edits and detaches both listeners on disposal', async () => {
    const { navigation, onLocation } = start()

    window.location.hash = '#repo/vite'
    await vi.waitFor(() =>
      expect(onLocation).toHaveBeenLastCalledWith({ kind: 'repository', id: 'vite' }),
    )
    expect(onLocation).toHaveBeenCalledTimes(2)

    navigation.dispose()
    onLocation.mockClear()
    window.history.replaceState(null, '', overview + '#repo/vue')
    window.dispatchEvent(new PopStateEvent('popstate'))
    window.dispatchEvent(new HashChangeEvent('hashchange'))
    expect(onLocation).not.toHaveBeenCalled()
  })
})
