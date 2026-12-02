<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { createNebulaRenderer, type SkyLens } from '../atlas/nebulaSky'

const props = defineProps<{ enabled: boolean }>()
const canvas = ref<HTMLCanvasElement | null>(null)
const drawn = ref(false)

const frameInterval = 1000 / 30
const listeners = new AbortController()
let motion: MediaQueryList | undefined
let mouse: MediaQueryList | undefined
let renderer: ReturnType<typeof createNebulaRenderer>
let observer: ResizeObserver | undefined
let frame: number | undefined
let initialized = false
let unavailable = false
let contextLost = false
let previous = 0
let elapsed = 0
let targetX = 0
let targetY = 0
let pointerX = 0
let pointerY = 0
let routerLens: SkyLens | undefined

defineExpose({
  setRouterLens(lens: SkyLens | undefined) {
    routerLens = lens
  },
})

function eligible() {
  return props.enabled && mouse?.matches && !motion?.matches
}

function resize() {
  const surface = canvas.value
  if (surface) renderer?.resize(surface.clientWidth, surface.clientHeight)
}

function pause() {
  if (frame !== undefined) window.cancelAnimationFrame(frame)
  frame = undefined
  previous = 0
}

function stop() {
  pause()
  drawn.value = false
  renderer?.dispose()
  renderer = undefined
  targetX = targetY = pointerX = pointerY = 0
}

function paint(now: number) {
  frame = undefined
  if (!renderer) return
  const difference = previous ? now - previous : frameInterval
  if (difference >= frameInterval - 1) {
    previous = now
    const delta = Math.min(difference, 70)
    elapsed += delta
    const easing = 1 - Math.exp(-delta / 220)
    pointerX += (targetX - pointerX) * easing
    pointerY += (targetY - pointerY) * easing
    if (!renderer.draw(elapsed / 1000, pointerX, pointerY, routerLens)) {
      stop()
      return
    }
    drawn.value = true
  }
  frame = window.requestAnimationFrame(paint)
}

function sync() {
  if (!initialized) return
  if (!eligible() || unavailable || contextLost) {
    stop()
    return
  }
  if (document.hidden) {
    pause()
    return
  }
  if (!renderer && canvas.value) {
    try {
      renderer = createNebulaRenderer(canvas.value)
    } catch {
      // The CSS sky already covers the viewport.
    }
    if (!renderer) {
      unavailable = true
      return
    }
    resize()
  }
  if (renderer && frame === undefined) frame = window.requestAnimationFrame(paint)
}

function pointAt(event: PointerEvent) {
  if (!renderer || event.pointerType !== 'mouse') return
  targetX = Math.max(-1, Math.min(1, (event.clientX / window.innerWidth) * 2 - 1))
  targetY = Math.max(-1, Math.min(1, 1 - (event.clientY / window.innerHeight) * 2))
}

function centerPointer() {
  targetX = targetY = 0
}

function loseContext(event: Event) {
  event.preventDefault()
  contextLost = true
  stop()
}

function restoreContext() {
  contextLost = false
  sync()
}

onMounted(() => {
  mouse = window.matchMedia?.('(hover: hover) and (pointer: fine)')
  motion = window.matchMedia?.('(prefers-reduced-motion: reduce)')
  const options = { signal: listeners.signal }
  mouse?.addEventListener('change', sync, options)
  motion?.addEventListener('change', sync, options)
  document.addEventListener('visibilitychange', sync, options)
  window.addEventListener('resize', resize, options)
  window.addEventListener('pointermove', pointAt, { ...options, passive: true })
  window.addEventListener('blur', centerPointer, options)
  canvas.value?.addEventListener('webglcontextlost', loseContext, options)
  canvas.value?.addEventListener('webglcontextrestored', restoreContext, options)

  if (canvas.value && typeof ResizeObserver !== 'undefined') {
    observer = new ResizeObserver(resize)
    observer.observe(canvas.value)
  }
  initialized = true
  sync()
})

watch(() => props.enabled, sync)
onBeforeUnmount(() => {
  initialized = false
  listeners.abort()
  observer?.disconnect()
  stop()
})
</script>

<template>
  <canvas
    ref="canvas"
    class="nebula-sky"
    :data-sky="drawn ? 'animated' : 'static'"
    aria-hidden="true"
  ></canvas>
</template>

<style scoped>
.nebula-sky {
  position: absolute;
  z-index: -1;
  inset: 0;
  inline-size: 100%;
  block-size: 100%;
  display: block;
  opacity: 0;
  pointer-events: none;
}

.nebula-sky[data-sky='animated'] {
  opacity: 1;
}
</style>
