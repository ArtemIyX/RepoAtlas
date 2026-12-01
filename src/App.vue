<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, shallowRef } from 'vue'
import { createAtlasSceneModel, type AtlasSceneNode } from './atlas/createAtlasSceneModel'
import type { NodeAnchor } from './atlas/mountAtlasScene'
import generatedAtlas from './generated/atlas.json'

const canvasHost = ref<HTMLElement | null>(null)
const status = ref<'loading' | 'ready' | 'empty' | 'catalog-error' | 'renderer-error'>('loading')
const lifetime = new AbortController()
const model = shallowRef<ReturnType<typeof createAtlasSceneModel>>()
const selectedNode = shallowRef<AtlasSceneNode>()
const anchor = shallowRef<NodeAnchor | null>(null)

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
    await mountAtlasScene(
      host,
      lifetime.signal,
      {
        selectNode(node) {
          selectedNode.value = node
        },
        positionLabel(position) {
          anchor.value = position
        },
      },
      model.value.scene,
    )
    if (!lifetime.signal.aborted) status.value = 'ready'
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

    <section class="atlas-map" aria-label="Repository map">
      <div ref="canvasHost" class="atlas-canvas"></div>
      <p
        v-if="selectedNode && anchor"
        class="atlas-node-label"
        :class="{ 'atlas-node-label-below': anchor.y < 42 }"
        :data-node-id="selectedNode.id"
        :style="labelStyle"
        role="status"
      >
        {{ selectedNode.label }}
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
  box-sizing: border-box;
  display: grid;
  min-block-size: 100dvh;
  grid-template-rows: auto 1fr;
  gap: 1.25rem;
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
  color: #aab8d2;
  font-size: 0.9375rem;
}

.atlas-map {
  position: relative;
  min-block-size: 19rem;
  overflow: hidden;
  border: 1px solid #293852;
  border-radius: 0.75rem;
  background: radial-gradient(circle at center, #17243a 0%, #101826 68%);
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
