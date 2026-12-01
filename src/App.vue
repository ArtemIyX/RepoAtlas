<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, shallowRef, watch } from 'vue'
import { createAtlasSceneModel } from './atlas/createAtlasSceneModel'
import type { AtlasSceneSelection, NodeAnchor } from './atlas/mountAtlasScene'
import RepositoryDetailsDialog from './components/RepositoryDetailsDialog.vue'
import RepositoryDiscovery from './components/RepositoryDiscovery.vue'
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
const query = ref('')
const filters = shallowRef(defaultDiscoveryFilters)
const linkError = ref('')
let sceneSelection: AtlasSceneSelection | undefined
let navigation: ReturnType<typeof startRepositoryNavigation> | undefined
let detailsOpener: HTMLElement | undefined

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

const selectedDetails = computed(() => {
  const id = selectedRepositoryId.value
  const catalog = model.value?.catalog
  return id && catalog ? getRepositoryDetails(catalog, id) : undefined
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

function openRepository(id: string, opener?: HTMLElement) {
  if (!model.value?.catalog.getRepository(id)) return
  if (!selectedRepositoryId.value) detailsOpener = opener
  navigation?.open(id)
}

function applyLocation(location: RepositoryLocation) {
  linkError.value = ''
  if (location.kind === 'repository' && model.value?.catalog.getRepository(location.id)) {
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
  else discoveryPanel.value?.focusResult()
}

async function focusRepositoryOnMap() {
  const id = mapSelectedId.value
  if (!id || !sceneSelection) return
  focusedRepositoryId.value = id
  closeRepository()
  await nextTick()
  if (selectedRepositoryId.value || lifetime.signal.aborted || !results.value?.matchingIds.has(id))
    return
  mapRegion.value?.focus()
  sceneSelection.focusNode(id)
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

onMounted(async () => {
  const host = canvasHost.value
  if (!host) return

  try {
    model.value = createAtlasSceneModel(generatedAtlas)
  } catch {
    status.value = 'catalog-error'
    return
  }
  navigation = startRepositoryNavigation(window, applyLocation)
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
        selectNode(node) {
          if (!selectedRepositoryId.value && results.value?.matchingIds.has(node.id)) {
            openRepository(node.id)
          }
        },
        positionLabel(position) {
          anchor.value = mapSelectedId.value ? position : null
        },
      },
      model.value.scene,
    )
    if (lifetime.signal.aborted) return
    sceneSelection = selection
    if (results.value) sceneSelection.setMatchingIds(results.value.matchingIds)
    sceneSelection.setSelection(mapSelectedId.value)
    sceneSelection.setInputEnabled(!selectedRepositoryId.value)
    status.value = 'ready'
  } catch {
    if (!lifetime.signal.aborted) status.value = 'renderer-error'
  }
})

onBeforeUnmount(() => {
  navigation?.dispose()
  lifetime.abort()
})
</script>

<template>
  <main class="atlas">
    <header class="atlas-header">
      <div>
        <h1>{{ model?.title ?? 'RepoAtlas' }}</h1>
        <p v-if="model">{{ model.scene.nodes.length }} repositories</p>
      </div>
      <div v-if="status === 'ready'" class="atlas-controls">
        <p>Click or tap to select. Drag to pan. Scroll or pinch to zoom.</p>
        <button type="button" class="atlas-action" @click="sceneSelection?.resetView()">
          Reset map view
        </button>
      </div>
    </header>

    <div
      class="atlas-layout"
      :class="{ 'atlas-layout--details': model?.scene.nodes.length || linkError }"
    >
      <div
        v-if="model && results && (model.repositories.length > 0 || linkError)"
        class="atlas-details"
      >
        <p v-if="linkError" class="atlas-link-error" role="alert">{{ linkError }}</p>
        <RepositoryDiscovery
          v-if="model.repositories.length > 0"
          ref="discoveryPanel"
          v-model:query="query"
          v-model:filters="filters"
          :results="results"
          :categories="model.categories"
          :tags="tags"
          :selected-id="selectedRepositoryId ?? focusedRepositoryId"
          @select="selectFromList"
        />
      </div>

      <section ref="mapRegion" class="atlas-map" tabindex="-1" aria-label="Repository map">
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
        <p v-else-if="status === 'renderer-error'" class="atlas-status" role="alert">
          The map renderer could not start. Use search and filters to explore the catalog.
        </p>
      </section>
    </div>
    <RepositoryDetailsDialog
      v-if="selectedDetails"
      ref="detailsDialog"
      :details="selectedDetails"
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
  background: #0c111b;
  color: #e8edf8;
  font-family: system-ui, sans-serif;
}
</style>

<style scoped>
.atlas {
  --atlas-border: #293852;
  --atlas-control-border: #53688d;
  --atlas-surface: #101826;
  --atlas-selected: #192d4a;
  --atlas-muted: #aab8d2;
  --atlas-focus: #a7ceff;
  --atlas-radius: 0.75rem;
  --atlas-gap: 1.25rem;
  box-sizing: border-box;
  display: grid;
  min-block-size: 100dvh;
  grid-template-rows: auto 1fr;
  gap: var(--atlas-gap);
  padding: clamp(1rem, 3vw, 2rem);
}

.atlas-header {
  display: flex;
  flex-wrap: wrap;
  justify-content: space-between;
  align-items: end;
  gap: 0.75rem 2rem;
}

.atlas-controls {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 0.5rem 1rem;
}

.atlas-header h1,
.atlas-header p {
  margin: 0;
}

.atlas-header h1 {
  font-size: clamp(1.75rem, 4vw, 2.5rem);
  line-height: 1.15;
  letter-spacing: -0.035em;
}

.atlas-header p {
  margin-block-start: 0.35rem;
  color: var(--atlas-muted);
  font-size: 0.9375rem;
}

.atlas-layout {
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  grid-template-rows: minmax(19rem, 1fr);
  gap: var(--atlas-gap);
  min-inline-size: 0;
}

.atlas-layout--details {
  grid-template-rows: auto minmax(19rem, 1fr);
}

.atlas-details {
  align-self: start;
  min-inline-size: 0;
  padding: 1rem;
  border: 1px solid var(--atlas-border);
  border-radius: var(--atlas-radius);
  background: var(--atlas-surface);
  overflow-wrap: anywhere;
}

.atlas-link-error {
  margin: 0 0 1rem;
  color: #ffd5a1;
}

.atlas :is(button, input, summary, a, [tabindex]):focus-visible {
  outline: 2px solid var(--atlas-focus);
  outline-offset: 3px;
}

.atlas-action {
  min-block-size: 2.75rem;
  padding-inline: 0.625rem;
  border: 1px solid var(--atlas-control-border);
  border-radius: 0.375rem;
  background: var(--atlas-surface);
  color: inherit;
  font: inherit;
  cursor: pointer;
}

.atlas-action:hover {
  border-color: var(--atlas-focus);
}

.atlas-map {
  position: relative;
  min-block-size: 19rem;
  overflow: hidden;
  border: 1px solid var(--atlas-border);
  border-radius: var(--atlas-radius);
  background: radial-gradient(circle at center, #17243a 0%, var(--atlas-surface) 68%);
}

@media (min-width: 58rem) {
  .atlas {
    block-size: max(100dvh, 27rem);
    grid-template-rows: auto minmax(0, 1fr);
  }

  .atlas-layout--details {
    grid-template-columns: minmax(0, 1fr) minmax(18rem, min(34%, 24rem));
    grid-template-rows: minmax(19rem, 1fr);
  }

  .atlas-layout--details > .atlas-map {
    grid-column: 1;
    grid-row: 1;
  }

  .atlas-details {
    box-sizing: border-box;
    grid-column: 2;
    grid-row: 1;
    max-block-size: 100%;
    overflow: auto;
  }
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
  border: 1px solid var(--atlas-control-border);
  border-radius: 0.375rem;
  background: var(--atlas-surface);
  color: #e8edf8;
  font-size: 0.8125rem;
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
