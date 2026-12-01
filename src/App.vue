<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, shallowRef } from 'vue'
import { createAtlasSceneModel } from './atlas/createAtlasSceneModel'
import type { AtlasSceneSelection, NodeAnchor } from './atlas/mountAtlasScene'
import generatedAtlas from './generated/atlas.json'

const canvasHost = ref<HTMLElement | null>(null)
const status = ref<'loading' | 'ready' | 'empty' | 'catalog-error' | 'renderer-error'>('loading')
const lifetime = new AbortController()
const model = shallowRef<ReturnType<typeof createAtlasSceneModel>>()
const selectedRepositoryId = ref<string>()
const anchor = shallowRef<NodeAnchor | null>(null)
let sceneSelection: AtlasSceneSelection | undefined

const selectedRepository = computed(() => {
  const id = selectedRepositoryId.value
  return id === undefined ? undefined : model.value?.catalog.getRepository(id)
})

function selectFromControl(event: Event) {
  const { value } = event.currentTarget as HTMLSelectElement
  selectedRepositoryId.value = value || undefined
  anchor.value = null
  sceneSelection?.setSelection(selectedRepositoryId.value)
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
          selectedRepositoryId.value = node.id
        },
        positionLabel(position) {
          anchor.value = position
        },
      },
      model.value.scene,
    )
    if (lifetime.signal.aborted) return
    sceneSelection = selection
    sceneSelection.setSelection(selectedRepositoryId.value)
    status.value = 'ready'
  } catch {
    if (!lifetime.signal.aborted) status.value = 'renderer-error'
  }
})

onBeforeUnmount(() => lifetime.abort())
</script>

<template>
  <main class="atlas">
    <header class="atlas-header">
      <div>
        <h1>{{ model?.title ?? 'RepoAtlas' }}</h1>
        <p v-if="model">{{ model.scene.nodes.length }} repositories</p>
      </div>
      <p v-if="status === 'ready'" class="atlas-controls">
        Click or tap to select. Drag to pan. Scroll or pinch to zoom.
      </p>
    </header>

    <div class="atlas-layout" :class="{ 'atlas-layout--details': model?.scene.nodes.length }">
      <section
        v-if="model && model.scene.nodes.length > 0"
        class="atlas-details"
        aria-label="Repository details"
      >
        <label for="atlas-repository">Repository</label>
        <select
          id="atlas-repository"
          :value="selectedRepositoryId ?? ''"
          @change="selectFromControl"
        >
          <option value="">Select a repository</option>
          <option v-for="node in model.scene.nodes" :key="node.id" :value="node.id">
            {{ node.label }}
          </option>
        </select>
        <div v-if="selectedRepository" class="atlas-repository-summary">
          <h2>{{ selectedRepository.owner }}/{{ selectedRepository.name }}</h2>
          <p v-if="selectedRepository.purpose || selectedRepository.description">
            {{ selectedRepository.purpose || selectedRepository.description }}
          </p>
          <a :href="selectedRepository.url">Open on GitHub</a>
        </div>
      </section>

      <section class="atlas-map" aria-label="Repository map">
        <div ref="canvasHost" class="atlas-canvas"></div>
        <p
          v-if="selectedRepository && anchor"
          class="atlas-node-label"
          :class="{ 'atlas-node-label-below': anchor.y < 42 }"
          :data-node-id="selectedRepository.id"
          :style="labelStyle"
          role="status"
        >
          {{ selectedRepository.owner }}/{{ selectedRepository.name }}
        </p>
        <p v-if="status === 'loading'" class="atlas-status" role="status">Loading the map…</p>
        <p v-else-if="status === 'empty'" class="atlas-status" role="status">
          The catalog has no repositories yet.
        </p>
        <p v-else-if="status === 'catalog-error'" class="atlas-status" role="alert">
          The published catalog could not be loaded.
        </p>
        <p v-else-if="status === 'renderer-error'" class="atlas-status" role="alert">
          The map renderer could not start. Check that WebGL is available and reload to try again.
        </p>
      </section>
    </div>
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
  --atlas-surface: #101826;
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

.atlas-details label {
  display: block;
  margin-block-end: 0.375rem;
  color: var(--atlas-muted);
  font-size: 0.875rem;
  font-weight: 600;
}

.atlas-details select {
  box-sizing: border-box;
  inline-size: 100%;
  min-block-size: 2.75rem;
  padding-inline: 0.625rem;
  border: 1px solid #53688d;
  border-radius: 0.375rem;
  background: var(--atlas-surface);
  color: inherit;
  color-scheme: dark;
  font: inherit;
}

.atlas-details :is(select, a):focus-visible {
  outline: 2px solid var(--atlas-focus);
  outline-offset: 3px;
}

.atlas-repository-summary {
  margin-block-start: 1rem;
}

.atlas-repository-summary h2 {
  margin: 0;
  font-size: 1.125rem;
}

.atlas-repository-summary p {
  margin-block: 0.5rem;
  color: var(--atlas-muted);
  line-height: 1.5;
}

.atlas-repository-summary a {
  display: inline-flex;
  align-items: center;
  min-block-size: 2.75rem;
  color: var(--atlas-focus);
  text-underline-offset: 0.2em;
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
  .atlas-layout--details {
    grid-template-columns: minmax(0, 1fr) minmax(14rem, min(29%, 21rem));
    grid-template-rows: minmax(19rem, 1fr);
  }

  .atlas-layout--details > .atlas-map {
    grid-column: 1;
    grid-row: 1;
  }

  .atlas-details {
    grid-column: 2;
    grid-row: 1;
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
  border: 1px solid #53688d;
  border-radius: 0.375rem;
  background: #101826;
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
