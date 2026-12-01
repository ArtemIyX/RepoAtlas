<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, shallowRef, watch } from 'vue'
import { createAtlasSceneModel } from './atlas/createAtlasSceneModel'
import type {
  AtlasSceneSelection,
  NodeActivationOrigin,
  NodeAnchor,
  NodeHoverTarget,
} from './atlas/mountAtlasScene'
import CosmicSearch from './components/CosmicSearch.vue'
import NebulaSky from './components/NebulaSky.vue'
import RepositoryDetailsDialog from './components/RepositoryDetailsDialog.vue'
import RepositoryDiscovery from './components/RepositoryDiscovery.vue'
import RepositoryHoverCard from './components/RepositoryHoverCard.vue'
import {
  defaultDiscoveryFilters,
  discoveryTagKey,
  filterRepositories,
} from './domain/discoveryFilters'
import { getRepositoryDetails } from './domain/repositoryDetails'
import { createRepositorySearch } from './domain/repositorySearch'
import generatedAtlas from './generated/atlas.json'
import { startRepositoryNavigation, type RepositoryLocation } from './router/repositoryNavigation'

const canvasHost = ref<HTMLElement | null>(null)
const mapRegion = ref<HTMLElement | null>(null)
const status = ref<'loading' | 'ready' | 'empty' | 'catalog-error' | 'renderer-error'>('loading')
const lifetime = new AbortController()
const model = shallowRef<ReturnType<typeof createAtlasSceneModel>>()
const selectedRepositoryId = ref<string>()
const focusedRepositoryId = ref<string>()
const anchor = shallowRef<NodeAnchor | null>(null)
const discoveryPanel = ref<InstanceType<typeof RepositoryDiscovery> | null>(null)
const detailsDialog = ref<InstanceType<typeof RepositoryDetailsDialog> | null>(null)
const dialogOrigin = shallowRef<NodeActivationOrigin>()
const query = ref('')
const filters = shallowRef(defaultDiscoveryFilters)
const linkError = ref('')
const searchOpen = ref(false)
const staticSky = ref(false)
const android = ref(false)
const canSwitchSky = computed(() => status.value === 'ready' && !android.value)
const skyPreferenceKey = 'repoatlas.staticSky'
const searchControl = ref<InstanceType<typeof CosmicSearch> | null>(null)
const activeSearchId = ref<string>()
const visibleHover = shallowRef<NodeHoverTarget | null>(null)
let pointerTarget: NodeHoverTarget | null = null
let previewTimer: ReturnType<typeof setTimeout> | undefined
let pointerOnCard = false
let sceneSelection: AtlasSceneSelection | undefined
let navigation: ReturnType<typeof startRepositoryNavigation> | undefined
let detailsOpener: HTMLElement | undefined
let pendingOrigin: { repositoryId: string; point: NodeActivationOrigin } | undefined

const search = computed(() => {
  const catalog = model.value
  return catalog && createRepositorySearch(catalog.repositories, catalog.categories)
})
const rankedIds = computed(() => search.value?.search(query.value) ?? [])
const results = computed(() => {
  const catalog = model.value
  return catalog && filterRepositories(catalog.repositories, rankedIds.value, filters.value)
})
watch(
  () => results.value?.matchingIds,
  (ids) => {
    if (ids) sceneSelection?.setMatchingIds(ids)
  },
)
const categoryFocusAvailability = computed(() => {
  const regions = model.value?.scene.regions
  const matchingIds = results.value?.matchingIds
  if (status.value !== 'ready' || !regions || !matchingIds) return undefined

  return new Map(
    regions.map(({ id, memberIds }) => [
      id,
      memberIds.some((memberId) => matchingIds.has(memberId)),
    ]),
  )
})
const tags = computed(() => {
  const labels = new Map<string, string>()
  for (const repository of model.value?.repositories ?? []) {
    for (const tag of repository.tags) {
      const key = discoveryTagKey(tag)
      if (!labels.has(key)) labels.set(key, tag)
    }
  }
  return [...labels.values()].sort()
})

const searchAvailable = computed(
  () => !!model.value?.repositories.length && status.value !== 'renderer-error',
)
const hoverEnabled = computed(
  () => status.value === 'ready' && !searchOpen.value && !selectedRepositoryId.value,
)
const hoverRepository = computed(() => {
  const hovered = visibleHover.value
  return hovered ? model.value?.catalog.getRepository(hovered.id) : undefined
})
const hoverAccent = computed(() => {
  const categoryId = hoverRepository.value?.primaryCategoryId
  return categoryId ? model.value?.catalog.getCategory(categoryId)?.color : undefined
})
const hasSearchScope = computed(() => {
  const { categoryIds, provenance, tags, includeArchived } = filters.value
  return Boolean(
    query.value.trim() || categoryIds.length || provenance.length || tags.length || includeArchived,
  )
})
const searchCandidate = computed(() =>
  searchOpen.value && !selectedRepositoryId.value ? activeSearchId.value : undefined,
)

watch([query, () => results.value?.repositories], ([text, repositories], [previousText]) => {
  if (
    text !== previousText ||
    !repositories?.some((repository) => repository.id === activeSearchId.value)
  ) {
    activeSearchId.value = repositories?.[0]?.id
  }
})
watch(searchCandidate, (id) => sceneSelection?.setSearchCandidate(id))
watch(hoverEnabled, (enabled) => {
  if (!enabled) clearPreview()
  sceneSelection?.setHoverEnabled(enabled)
})

function cancelPreviewTimer() {
  clearTimeout(previewTimer)
  previewTimer = undefined
}

function clearPreview() {
  cancelPreviewTimer()
  pointerTarget = null
  pointerOnCard = false
  visibleHover.value = null
}

function schedulePreviewExit() {
  cancelPreviewTimer()
  if (!pointerOnCard) {
    previewTimer = setTimeout(() => {
      visibleHover.value = null
    }, 100)
  }
}

function updateHover(target: NodeHoverTarget | null, immediate = false) {
  if (!hoverEnabled.value || immediate) {
    clearPreview()
    return
  }
  const previousId = pointerTarget?.id
  pointerTarget = target
  if (!target) {
    schedulePreviewExit()
    return
  }
  if (visibleHover.value?.id === target.id) {
    cancelPreviewTimer()
    visibleHover.value = target
    return
  }
  if (previousId === target.id) return

  cancelPreviewTimer()
  pointerOnCard = false
  visibleHover.value = null
  previewTimer = setTimeout(() => {
    if (pointerTarget?.id === target.id && hoverEnabled.value) visibleHover.value = pointerTarget
  }, 120)
}

function enterPreview() {
  pointerOnCard = true
  cancelPreviewTimer()
}

function leavePreview() {
  pointerOnCard = false
  if (!pointerTarget) schedulePreviewExit()
}

function focusMapRegion() {
  mapRegion.value?.focus({ preventScroll: true })
}

function openSearch(initialText?: string) {
  if (!searchAvailable.value || selectedRepositoryId.value) return
  if (initialText !== undefined) query.value = initialText
  searchOpen.value = true
  void nextTick(() => searchControl.value?.focusInput())
}

function clearSearch() {
  searchOpen.value = false
  query.value = ''
  filters.value = defaultDiscoveryFilters
  focusMapRegion()
}

function focusMapTarget(id?: string) {
  if (!sceneSelection) return
  if (id && !results.value?.matchingIds.has(id)) return
  searchOpen.value = false
  focusMapRegion()
  if (!id) {
    sceneSelection.resetView()
    return
  }
  focusedRepositoryId.value = id
  sceneSelection.focusNode(id)
}

function focusCategory(id: string) {
  if (!sceneSelection?.focusCategory(id)) return
  searchOpen.value = false
  focusMapRegion()
}

function handleShortcuts(event: KeyboardEvent) {
  if (event.defaultPrevented || event.isComposing || selectedRepositoryId.value) return
  if (event.code === 'KeyG' && event.altKey && event.shiftKey && !event.ctrlKey && !event.metaKey) {
    if (!canSwitchSky.value) return
    event.preventDefault()
    if (!event.repeat) toggleStaticSky()
    return
  }
  const target = event.target instanceof Element ? event.target : null
  const editing = target?.closest(
    'input, textarea, select, [contenteditable]:not([contenteditable="false"])',
  )
  const interactive = target?.closest('button, a[href], summary')
  if (event.key.toLowerCase() === 'k' && (event.ctrlKey || event.metaKey) && !event.altKey) {
    if (!searchAvailable.value) return
    event.preventDefault()
    openSearch()
    return
  }
  if (editing || event.ctrlKey || event.metaKey || event.altKey || !searchAvailable.value) return
  if (event.key === 'Escape' && (searchOpen.value || hasSearchScope.value)) {
    event.preventDefault()
    clearSearch()
  } else if (
    event.key === '/' ||
    (!searchOpen.value && !interactive && event.key.length === 1 && event.key !== ' ')
  ) {
    event.preventDefault()
    openSearch(event.key === '/' ? undefined : event.key)
  } else if (event.key === ' ' && !interactive && !searchOpen.value && sceneSelection) {
    event.preventDefault()
    focusMapTarget(mapSelectedId.value ?? (hasSearchScope.value ? activeSearchId.value : undefined))
  } else if (event.key === 'Home' && !interactive && !searchOpen.value && sceneSelection) {
    event.preventDefault()
    focusMapTarget()
  }
}

const selectedDetails = computed(() => {
  const id = selectedRepositoryId.value
  const catalog = model.value?.catalog
  return id && catalog ? getRepositoryDetails(catalog, id) : undefined
})
const dialogAccent = computed(() => {
  const categoryId = selectedDetails.value?.repository.primaryCategoryId
  return categoryId ? model.value?.catalog.getCategory(categoryId)?.color : undefined
})

const mapSelectedId = computed(() => {
  const id = selectedRepositoryId.value ?? focusedRepositoryId.value
  return id && results.value?.matchingIds.has(id) ? id : undefined
})
const mapSelectedRepository = computed(() =>
  mapSelectedId.value ? model.value?.catalog.getRepository(mapSelectedId.value) : undefined,
)

watch(
  mapSelectedId,
  (id) => {
    anchor.value = null
    sceneSelection?.setSelection(id)
  },
  { flush: 'sync' },
)

function openRepository(id: string, opener?: HTMLElement, origin?: NodeActivationOrigin) {
  if (!navigation || !model.value?.catalog.getRepository(id)) return
  if (!selectedRepositoryId.value) detailsOpener = opener

  // The route owner applies in-app navigation synchronously. An origin belongs only to that request.
  pendingOrigin = origin ? { repositoryId: id, point: origin } : undefined
  try {
    navigation.open(id)
  } finally {
    pendingOrigin = undefined
  }
}

function applyLocation(location: RepositoryLocation) {
  const origin = pendingOrigin
  pendingOrigin = undefined
  dialogOrigin.value = undefined
  linkError.value = ''
  if (location.kind === 'repository' && model.value?.catalog.getRepository(location.id)) {
    if (!selectedRepositoryId.value && origin?.repositoryId === location.id) {
      dialogOrigin.value = origin.point
    }
    sceneSelection?.setInputEnabled(false)
    selectedRepositoryId.value = location.id
    focusedRepositoryId.value = undefined
    return
  }
  if (location.kind !== 'overview') {
    focusedRepositoryId.value = undefined
    linkError.value =
      location.kind === 'invalid'
        ? 'This atlas link is invalid.'
        : 'The repository in this atlas link is no longer in the catalog.'
  }
  void hideRepository()
}

function closeRepository() {
  navigation?.close()
}

function repositoryHref(id: string) {
  return navigation?.shareUrl(id) ?? ''
}

function selectFromList(id: string, opener: HTMLElement) {
  if (results.value?.matchingIds.has(id)) openRepository(id, opener)
}

async function hideRepository() {
  if (!selectedRepositoryId.value) return
  const opener = detailsOpener
  detailsOpener = undefined
  selectedRepositoryId.value = undefined
  await nextTick()
  if (selectedRepositoryId.value || lifetime.signal.aborted) return
  sceneSelection?.setInputEnabled(true)
  if (focusedRepositoryId.value) return
  if (opener?.isConnected) opener.focus()
  else if (status.value === 'renderer-error') discoveryPanel.value?.focusResult()
  else if (searchOpen.value) searchControl.value?.focusInput()
  else focusMapRegion()
}

async function focusRepositoryOnMap() {
  const id = mapSelectedId.value
  if (!id || !sceneSelection) return
  focusedRepositoryId.value = id
  closeRepository()
  await nextTick()
  if (selectedRepositoryId.value || lifetime.signal.aborted || !results.value?.matchingIds.has(id))
    return
  focusMapTarget(id)
}

async function revealSelectedRepository() {
  const repository = selectedDetails.value?.repository
  if (!repository) return
  const { categoryIds, provenance, tags, includeArchived } = filters.value
  const categoryMatches = categoryIds.some(
    (id) => id === repository.primaryCategoryId || repository.secondaryCategoryIds.includes(id),
  )
  const provenanceMatches = provenance.some(
    (flag) => flag === repository.origin || (flag === 'starred' && repository.starred),
  )
  const supportedTags = new Set(repository.tags.map(discoveryTagKey))
  if (!rankedIds.value.includes(repository.id)) query.value = ''
  filters.value = {
    categoryIds: categoryMatches ? categoryIds : [],
    provenance: provenanceMatches ? provenance : [],
    tags: tags.filter((tag) => supportedTags.has(discoveryTagKey(tag))),
    includeArchived: includeArchived || repository.archived,
  }
  await nextTick()
  detailsDialog.value?.focusHeading()
}

const labelStyle = computed(() => {
  if (!anchor.value) return {}
  const { x, y, width, height } = anchor.value
  return {
    '--anchor-x': `${x}px`,
    '--anchor-y': `${y}px`,
    '--canvas-width': `${width}px`,
    '--canvas-height': `${height}px`,
  }
})

function toggleStaticSky() {
  staticSky.value = !staticSky.value
  try {
    window.localStorage.setItem(skyPreferenceKey, String(staticSky.value))
  } catch {
    // The preference still applies for this visit.
  }
}

onMounted(async () => {
  android.value = /Android/i.test(window.navigator.userAgent)
  try {
    staticSky.value = window.localStorage.getItem(skyPreferenceKey) === 'true'
  } catch {
    // The default still follows the input and motion preferences.
  }
  const host = canvasHost.value
  if (!host) return

  try {
    model.value = createAtlasSceneModel(generatedAtlas)
  } catch {
    status.value = 'catalog-error'
    return
  }
  navigation = startRepositoryNavigation(window, applyLocation)
  window.addEventListener('keydown', handleShortcuts, { signal: lifetime.signal })
  if (model.value.scene.nodes.length === 0) {
    status.value = 'empty'
    return
  }

  try {
    const { mountAtlasScene } = await import('./atlas/mountAtlasScene')
    if (lifetime.signal.aborted) return
    const selection = await mountAtlasScene(
      host,
      lifetime.signal,
      {
        selectNode(node, origin) {
          if (!selectedRepositoryId.value && results.value?.matchingIds.has(node.id)) {
            openRepository(node.id, undefined, origin)
          }
        },
        focusCategory() {
          focusedRepositoryId.value = undefined
        },
        positionLabel(position) {
          anchor.value = mapSelectedId.value ? position : null
        },
        hoverNode: updateHover,
      },
      model.value.scene,
    )
    if (lifetime.signal.aborted) return
    sceneSelection = selection
    if (results.value) sceneSelection.setMatchingIds(results.value.matchingIds)
    sceneSelection.setSelection(mapSelectedId.value)
    sceneSelection.setInputEnabled(!selectedRepositoryId.value)
    status.value = 'ready'
    sceneSelection.setSearchCandidate(searchCandidate.value)
    sceneSelection.setHoverEnabled(hoverEnabled.value)
  } catch {
    if (!lifetime.signal.aborted) {
      const transferSearchFocus = searchOpen.value && !selectedRepositoryId.value
      searchOpen.value = false
      status.value = 'renderer-error'
      if (transferSearchFocus) {
        void nextTick(() => discoveryPanel.value?.focusResult())
      }
    }
  }
})

onBeforeUnmount(() => {
  navigation?.dispose()
  lifetime.abort()
  cancelPreviewTimer()
})
</script>

<template>
  <main class="atlas" :class="{ 'atlas--fallback': status === 'renderer-error' }">
    <NebulaSky :enabled="canSwitchSky && !staticSky" />
    <header class="atlas-header">
      <h1>{{ model?.title ?? 'RepoAtlas' }}</h1>
      <p v-if="model">{{ model.scene.nodes.length }} repositories</p>
    </header>
    <p v-if="linkError" class="atlas-link-error" role="alert">{{ linkError }}</p>

    <section
      ref="mapRegion"
      class="atlas-map"
      :tabindex="status === 'ready' ? 0 : -1"
      aria-label="Repository map"
      :aria-describedby="status === 'ready' && !searchOpen ? 'atlas-map-hints' : undefined"
    >
      <div ref="canvasHost" class="atlas-canvas"></div>
      <p
        v-if="mapSelectedRepository && anchor"
        class="atlas-node-label"
        :class="{ 'atlas-node-label-below': anchor.y < 42 }"
        :data-node-id="mapSelectedRepository.id"
        :style="labelStyle"
        role="status"
      >
        {{ mapSelectedRepository.owner }}/{{ mapSelectedRepository.name }}
      </p>
      <p v-if="status === 'loading'" class="atlas-status" role="status">Loading the map…</p>
      <p v-else-if="status === 'empty'" class="atlas-status" role="status">
        The catalog has no repositories yet.
      </p>
      <p v-else-if="status === 'catalog-error'" class="atlas-status" role="alert">
        The published catalog could not be loaded.
      </p>
      <RepositoryHoverCard
        :repository="hoverRepository"
        :anchor="visibleHover?.anchor ?? null"
        :accent="hoverAccent"
        @enter="enterPreview"
        @leave="leavePreview"
      />
    </section>

    <div v-if="searchAvailable && !searchOpen" id="atlas-map-hints" class="atlas-hints">
      <button class="atlas-search-entry" type="button" @click="openSearch()">
        <span class="atlas-keyboard-hint">Type to search</span>
        <span class="atlas-touch-hint">Search</span>
      </button>
      <span class="atlas-keyboard-hint"
        >Click stars or overview regions · Drag to pan · Scroll to zoom</span
      >
      <span class="atlas-touch-hint">Tap stars or overview regions · Drag · Pinch</span>
      <span v-if="hasSearchScope" class="atlas-scope">
        {{ results?.matched ?? 0 }} matching
        <button class="atlas-search-entry" type="button" @click="clearSearch">Clear search</button>
      </span>
    </div>
    <p v-if="status === 'ready' && !searchOpen" class="atlas-camera-hints atlas-keyboard-hint">
      <kbd>Space</kbd> Focus · <kbd>Home</kbd> Fit map<span v-if="canSwitchSky">
        · <kbd>Alt+Shift+G</kbd> Sky</span
      >
    </p>

    <CosmicSearch
      v-if="searchOpen && searchAvailable && model && results"
      ref="searchControl"
      v-model:query="query"
      v-model:active-id="activeSearchId"
      :repositories="results.repositories"
      :can-focus="status === 'ready'"
      @select="selectFromList"
      @focus="focusMapTarget"
      @close="clearSearch"
    >
      <template #tools>
        <button
          v-if="canSwitchSky"
          type="button"
          :aria-pressed="staticSky"
          aria-keyshortcuts="Alt+Shift+G"
          @click="toggleStaticSky"
        >
          Use static sky
        </button>
      </template>
      <RepositoryDiscovery
        v-model:query="query"
        v-model:filters="filters"
        :results="results"
        :categories="model.categories"
        :tags="tags"
        :selected-id="selectedRepositoryId ?? focusedRepositoryId"
        :category-focus-availability="categoryFocusAvailability"
        @select="selectFromList"
        @focus-category="focusCategory"
      />
    </CosmicSearch>

    <section
      v-if="status === 'renderer-error' && model && results"
      class="atlas-fallback"
      aria-label="Repository search fallback"
    >
      <p class="atlas-status" role="alert">
        The map renderer could not start. Use search and filters to explore the catalog.
      </p>
      <RepositoryDiscovery
        ref="discoveryPanel"
        v-model:query="query"
        v-model:filters="filters"
        :results="results"
        :categories="model.categories"
        :tags="tags"
        :selected-id="selectedRepositoryId ?? focusedRepositoryId"
        @select="selectFromList"
      />
    </section>

    <RepositoryDetailsDialog
      v-if="selectedDetails"
      ref="detailsDialog"
      :details="selectedDetails"
      :accent="dialogAccent"
      :origin="dialogOrigin"
      :outside-results="mapSelectedId === undefined"
      :can-focus="status === 'ready'"
      :repository-href="repositoryHref"
      @select="openRepository"
      @close="closeRepository()"
      @reveal="revealSelectedRepository"
      @focus="focusRepositoryOnMap"
    />
  </main>
</template>

<style>
body {
  margin: 0;
  background: #050611;
  color: #eaf3ff;
  font-family: system-ui, sans-serif;
}
</style>

<style scoped>
.atlas {
  --atlas-border: #2a355c;
  --atlas-control-border: #536488;
  --atlas-surface: #10152b;
  --atlas-selected: #172945;
  --atlas-muted: #a9b9d5;
  --atlas-focus: #00ffff;
  --atlas-selection: #ff006e;
  --atlas-radius: 0.75rem;
  --atlas-gap: 1.25rem;
  --atlas-hud-font: 'Space Mono', 'Cascadia Mono', Consolas, monospace;
  --hud-inset: clamp(1rem, 2.6vw, 2.75rem);
  --hud-start: max(var(--hud-inset), env(safe-area-inset-left));
  --hud-end: max(var(--hud-inset), env(safe-area-inset-right));
  --hud-top: max(var(--hud-inset), env(safe-area-inset-top));
  --hud-bottom: max(var(--hud-inset), env(safe-area-inset-bottom));
  box-sizing: border-box;
  position: relative;
  isolation: isolate;
  block-size: 100dvh;
  overflow: hidden;
  background:
    radial-gradient(ellipse at 32% 80%, #182143 0%, transparent 52%),
    radial-gradient(ellipse at 76% 18%, #17102e 0%, transparent 42%), #050611;
}

.atlas::before {
  position: absolute;
  z-index: -1;
  inset: 0;
  background-image:
    radial-gradient(1px 1px at 18px 49px, #b1ccf6 98%, transparent),
    radial-gradient(1px 1px at 104px 17px, #98beff 98%, transparent),
    radial-gradient(1.25px 1.25px at 48px 93px, #ddd5fb 98%, transparent),
    radial-gradient(1px 1px at 141px 128px, #d6e6ff 98%, transparent);
  background-size:
    193px 137px,
    247px 191px,
    311px 267px,
    359px 211px;
  opacity: 0.34;
  pointer-events: none;
  content: '';
}

.atlas-header,
.atlas-hints,
.atlas-camera-hints {
  position: absolute;
  z-index: 2;
  margin: 0;
  font-family: var(--atlas-hud-font);
  pointer-events: none;
}

.atlas-header {
  inset-block-start: var(--hud-top);
  inset-inline-start: var(--hud-start);
  max-inline-size: calc(100% - var(--hud-start) - var(--hud-end));
}

.atlas-header h1 {
  margin: 0;
  overflow-wrap: anywhere;
  color: #ebf7ff;
  font-size: clamp(0.9rem, 1.35vw, 1.12rem);
  font-weight: 700;
  letter-spacing: 0.02em;
}

.atlas-header p {
  margin: 0.28rem 0 0;
  color: var(--atlas-muted);
  font-size: 0.75rem;
  font-variant-numeric: tabular-nums;
}

.atlas-hints,
.atlas-camera-hints {
  inset-block-end: var(--hud-bottom);
  color: var(--atlas-muted);
  font-size: clamp(0.7rem, 0.81vw, 0.82rem);
  line-height: 1.7;
  text-shadow: 0 1px 5px #050611;
}

.atlas-hints {
  display: flex;
  flex-wrap: wrap;
  align-items: baseline;
  gap: 0.2rem 1rem;
  inset-inline-start: var(--hud-start);
  max-inline-size: calc(100% - var(--hud-start) - var(--hud-end));
}

.atlas-camera-hints {
  inset-inline-end: var(--hud-end);
}

.atlas-camera-hints kbd {
  color: #d7ecff;
  font: inherit;
}

.atlas-search-entry {
  border: 0;
  padding: 0;
  background: transparent;
  color: #b3ffff;
  cursor: pointer;
  font: inherit;
  pointer-events: auto;
}

.atlas-search-entry:hover {
  color: #fff;
  text-decoration: underline;
  text-underline-offset: 0.2em;
}

.atlas-scope {
  color: #d7ecff;
}

.atlas-scope .atlas-search-entry {
  margin-inline-start: 0.5rem;
}

.atlas-touch-hint {
  display: none;
}

@media (pointer: coarse) {
  .atlas-keyboard-hint {
    display: none;
  }

  .atlas-touch-hint {
    display: inline;
  }

  .atlas-search-entry {
    min-block-size: 2.75rem;
    padding-inline: 0.25rem;
  }
}

@media (max-width: 50rem) and (pointer: fine) {
  .atlas-camera-hints {
    inset-block-end: calc(var(--hud-bottom) + 2.4rem);
  }
}

.atlas-link-error {
  position: absolute;
  z-index: 2;
  inset-block-start: var(--hud-top);
  inset-inline-end: var(--hud-end);
  max-inline-size: min(52%, 28rem);
  margin: 0;
  color: #ffd5a1;
  font-size: 0.84rem;
  text-align: end;
  text-shadow: 0 1px 4px #050611;
  pointer-events: none;
}

.atlas :is(button, input:not(.cosmic-search__input), summary, a, [tabindex]):focus-visible {
  outline: 2px solid var(--atlas-focus);
  outline-offset: 3px;
}

.atlas-map {
  position: absolute;
  inset: 0;
  overflow: hidden;
}

.atlas-map:focus-visible {
  outline-offset: -3px;
}

.atlas--fallback {
  min-block-size: 100dvh;
  block-size: auto;
  overflow: visible;
}

.atlas-fallback {
  position: relative;
  box-sizing: border-box;
  max-inline-size: 52rem;
  margin-inline: auto;
  padding: calc(var(--hud-top) + 4.5rem) var(--hud-end) var(--hud-bottom) var(--hud-start);
}

.atlas-fallback .atlas-status {
  position: static;
  margin-block-end: 1.25rem;
  text-align: start;
}

.atlas-canvas {
  position: absolute;
  inset: 0;
}

.atlas-canvas :deep(canvas) {
  display: block;
  touch-action: none;
  cursor: grab;
}

.atlas-canvas :deep(canvas:active) {
  cursor: grabbing;
}

.atlas-node-label {
  --label-offset: calc(-100% - 0.75rem);
  position: absolute;
  top: var(--anchor-y);
  left: var(--anchor-x);
  box-sizing: border-box;
  inline-size: max-content;
  max-inline-size: calc(100% - 8px);
  margin: 0;
  padding: 0.35rem 0.6rem;
  border: 1px solid #ff006e58;
  border-radius: 0.375rem;
  background: #10152beb;
  color: #eaf3ff;
  font-family: var(--atlas-hud-font);
  font-size: 0.76rem;
  overflow-wrap: anywhere;
  pointer-events: none;
  transform: translate(
    clamp(
      calc(4px - var(--anchor-x)),
      -50%,
      calc(var(--canvas-width) - var(--anchor-x) - 100% - 4px)
    ),
    clamp(
      calc(4px - var(--anchor-y)),
      var(--label-offset),
      calc(var(--canvas-height) - var(--anchor-y) - 100% - 4px)
    )
  );
}

.atlas-node-label-below {
  --label-offset: 0.75rem;
}

.atlas-status {
  position: absolute;
  inset-inline: 1rem;
  inset-block-start: 40%;
  margin: 0;
  color: #e8edf8;
  text-align: center;
  pointer-events: none;
}
</style>
