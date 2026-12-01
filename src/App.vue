<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref } from 'vue'
import { mountAtlasScene } from './atlas/mountAtlasScene'

const canvasHost = ref<HTMLElement | null>(null)
const status = ref<'loading' | 'ready' | 'error'>('loading')
const lifetime = new AbortController()

onMounted(async () => {
  const host = canvasHost.value
  if (!host) return

  try {
    await mountAtlasScene(host, lifetime.signal)
    if (!lifetime.signal.aborted) status.value = 'ready'
  } catch {
    if (!lifetime.signal.aborted) status.value = 'error'
  }
})

onBeforeUnmount(() => lifetime.abort())
</script>

<template>
  <main class="atlas">
    <header class="atlas-header">
      <div>
        <h1>RepoAtlas</h1>
        <p>50 sample repositories</p>
      </div>
      <p class="atlas-controls">Drag to pan. Scroll or pinch to zoom.</p>
    </header>

    <section class="atlas-map" aria-label="Repository map">
      <div ref="canvasHost" class="atlas-canvas"></div>
      <p v-if="status === 'loading'" class="atlas-status" role="status">Loading the map…</p>
      <p v-else-if="status === 'error'" class="atlas-status" role="alert">
        The map could not start. Check that WebGL is available and reload to try again.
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
