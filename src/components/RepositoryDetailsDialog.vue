<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import type { CatalogRepository } from '../domain/catalog'
import { discoveryTagKey } from '../domain/discoveryFilters'

const props = defineProps<{ repository: CatalogRepository; outsideResults?: boolean }>()
const emit = defineEmits<{ close: []; reveal: [] }>()
const dialog = ref<HTMLDialogElement | null>(null)
const heading = ref<HTMLHeadingElement | null>(null)
const scrollBody = ref<HTMLElement | null>(null)
const manualCopyInput = ref<HTMLInputElement | null>(null)
const copyState = ref<'idle' | 'copied' | 'manual'>('idle')
let copyVersion = 0
let copyTimer: ReturnType<typeof setTimeout> | undefined
let backdropPress: { id: number; x: number; y: number } | undefined

const slug = computed(() => `${props.repository.owner}/${props.repository.name}`)
const description = computed(
  () => props.repository.description.trim() || props.repository.purpose?.trim(),
)
const topics = computed(() => {
  const seen = new Set<string>()
  return props.repository.tags
    .map((tag) => tag.trim())
    .filter((tag) => {
      const key = discoveryTagKey(tag)
      if (!key || seen.has(key)) return false
      seen.add(key)
      return true
    })
    .slice(0, 5)
})

function resetCopyFeedback() {
  copyVersion++
  clearTimeout(copyTimer)
  copyState.value = 'idle'
}

async function copyGitHubLink(event: MouseEvent) {
  if (event.currentTarget instanceof HTMLButtonElement) {
    event.currentTarget.focus({ preventScroll: true })
  }
  resetCopyFeedback()
  const version = copyVersion
  const url = props.repository.url
  try {
    if (navigator.clipboard) {
      await navigator.clipboard.writeText(url)
      if (version === copyVersion) {
        copyState.value = 'copied'
        copyTimer = setTimeout(resetCopyFeedback, 1800)
      }
      return
    }
  } catch {
    // The browser can deny clipboard access even when the API is present.
  }

  if (version !== copyVersion) return
  copyState.value = 'manual'
  await nextTick()
  if (version !== copyVersion) return
  manualCopyInput.value?.focus()
  manualCopyInput.value?.select()
}

function isBackdrop(event: PointerEvent) {
  const element = dialog.value
  if (!element || event.target !== element) return false
  const { left, right, top, bottom } = element.getBoundingClientRect()
  return (
    event.clientX < left || event.clientX > right || event.clientY < top || event.clientY > bottom
  )
}

function startBackdropPress(event: PointerEvent) {
  backdropPress =
    event.isPrimary && event.button === 0 && isBackdrop(event)
      ? { id: event.pointerId, x: event.clientX, y: event.clientY }
      : undefined
}

function cancelBackdropPress() {
  backdropPress = undefined
}

function trackBackdropPress(event: PointerEvent) {
  const press = backdropPress
  if (
    press?.id === event.pointerId &&
    Math.hypot(event.clientX - press.x, event.clientY - press.y) > 8
  ) {
    cancelBackdropPress()
  }
}

function finishBackdropPress(event: PointerEvent) {
  trackBackdropPress(event)
  const shouldClose = backdropPress?.id === event.pointerId && isBackdrop(event)
  cancelBackdropPress()
  if (shouldClose) emit('close')
}

function focusHeading() {
  if (scrollBody.value) scrollBody.value.scrollTop = 0
  heading.value?.focus({ preventScroll: true })
}

onMounted(() => {
  dialog.value?.showModal()
  focusHeading()
})

watch([() => props.repository.id, () => props.repository.url], resetCopyFeedback, { flush: 'sync' })
watch(() => props.repository.id, focusHeading, { flush: 'post' })
watch(
  () => props.outsideResults,
  (outsideResults) => {
    if (!outsideResults) focusHeading()
  },
  { flush: 'post' },
)

onBeforeUnmount(() => {
  resetCopyFeedback()
  if (dialog.value?.open) dialog.value.close()
})
</script>

<template>
  <dialog
    ref="dialog"
    class="repository-dialog"
    aria-labelledby="atlas-repository-title"
    @cancel.prevent="emit('close')"
    @pointerdown="startBackdropPress"
    @pointermove="trackBackdropPress"
    @pointerup="finishBackdropPress"
    @pointercancel="cancelBackdropPress"
  >
    <header class="repository-dialog__utility">
      <button
        type="button"
        class="repository-dialog__icon"
        aria-label="Close repository details"
        title="Close"
        @click="emit('close')"
      >
        <svg
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          stroke-width="1.6"
          aria-hidden="true"
        >
          <path d="m6 6 12 12M18 6 6 18" />
        </svg>
      </button>
    </header>

    <div ref="scrollBody" class="repository-dialog__body">
      <p class="repository-dialog__owner">{{ repository.owner }}</p>
      <div class="repository-dialog__identity">
        <h2 id="atlas-repository-title" ref="heading" :aria-label="slug" tabindex="-1">
          <button
            type="button"
            class="repository-dialog__copy"
            aria-describedby="atlas-repository-copy-intent"
            title="Copy GitHub link"
            @click="copyGitHubLink"
          >
            <span>{{ repository.name }}</span>
            <svg
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              stroke-width="1.6"
              aria-hidden="true"
            >
              <rect x="8" y="8" width="12" height="12" rx="1" />
              <path d="M16 8V5a1 1 0 0 0-1-1H5a1 1 0 0 0-1 1v10a1 1 0 0 0 1 1h3" />
            </svg>
          </button>
        </h2>
        <span id="atlas-repository-copy-intent" hidden>Copy GitHub link</span>
        <a
          class="repository-dialog__icon"
          :href="repository.url"
          :aria-label="`Open ${slug} on GitHub`"
          title="Open on GitHub"
          target="_blank"
          rel="noopener noreferrer"
        >
          <svg viewBox="0 0 16 16" fill="currentColor" aria-hidden="true">
            <path
              d="M8 0C3.58 0 0 3.58 0 8c0 3.54 2.29 6.53 5.47 7.59.4.07.55-.17.55-.38v-1.49c-2.23.48-2.7-.95-2.7-.95-.37-.93-.89-1.17-.89-1.17-.73-.5.06-.49.06-.49.81.06 1.23.83 1.23.83.71 1.22 1.87.87 2.33.67.07-.52.28-.87.51-1.07-1.78-.2-3.64-.89-3.64-3.95 0-.88.31-1.59.82-2.15-.08-.2-.36-1.02.08-2.12 0 0 .67-.21 2.2.82A7.7 7.7 0 0 1 8 3.87c.68 0 1.36.09 2 .27 1.53-1.04 2.2-.82 2.2-.82.43 1.1.16 1.92.08 2.12.51.56.82 1.27.82 2.15 0 3.07-1.87 3.75-3.65 3.95.29.25.54.73.54 1.48v2.19c0 .21.14.46.55.38A8 8 0 0 0 16 8c0-4.42-3.58-8-8-8Z"
            />
          </svg>
        </a>
        <span class="repository-dialog__copy-status" role="status">{{
          copyState === 'copied' ? 'Saved to clipboard' : ''
        }}</span>
      </div>

      <label v-if="copyState === 'manual'" class="repository-dialog__manual-copy">
        Select and copy the link
        <input ref="manualCopyInput" :value="repository.url" type="url" readonly />
      </label>

      <p v-if="description" class="repository-dialog__description">{{ description }}</p>
      <ul v-if="topics.length" class="repository-dialog__topics" aria-label="Topics">
        <li v-for="topic in topics" :key="topic">{{ topic }}</li>
      </ul>
      <p v-if="outsideResults" class="repository-dialog__outside-results">
        This repository is outside the current results.
        <button type="button" @click="emit('reveal')">Show in results</button>
      </p>
    </div>
  </dialog>
</template>

<style scoped>
.repository-dialog {
  --dialog-surface: #16191d;
  --dialog-border: #383e45;
  --dialog-text: #f0f3f6;
  --dialog-muted: #a4acb5;
  --dialog-focus: #a8c9ff;
  --dialog-motion-distance: 4px;
  --dialog-motion-duration: 130ms;
  box-sizing: border-box;
  width: min(660px, calc(100% - 48px));
  max-width: none;
  max-height: calc(100dvh - 48px);
  padding: 0;
  overflow: hidden;
  border: 1px solid var(--dialog-border);
  border-radius: 0;
  background: var(--dialog-surface);
  color: var(--dialog-text);
  color-scheme: dark;
  box-shadow: 0 24px 80px #0007;
}

.repository-dialog[open] {
  display: flex;
  flex-direction: column;
  animation: repository-dialog-reveal var(--dialog-motion-duration) ease-out both;
}

.repository-dialog::backdrop {
  background: rgb(3 6 11 / 48%);
}

.repository-dialog__utility {
  display: flex;
  flex-shrink: 0;
  justify-content: flex-end;
  border-bottom: 1px solid var(--dialog-border);
}

.repository-dialog__body {
  min-height: 0;
  padding: 24px 28px 28px;
  overflow: auto;
  overscroll-behavior: contain;
}

.repository-dialog__owner {
  margin: 0;
  color: var(--dialog-muted);
  font-size: 0.875rem;
  overflow-wrap: anywhere;
}

.repository-dialog__identity {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  column-gap: 4px;
}

.repository-dialog h2 {
  min-width: 0;
  max-width: 100%;
  margin: 0;
  font-size: clamp(1.5rem, 3.4vw, 2rem);
  line-height: 1.15;
  letter-spacing: -0.035em;
}

.repository-dialog__copy,
.repository-dialog__icon {
  display: inline-flex;
  align-items: center;
  min-height: 44px;
  padding: 0;
  border: 0;
  border-radius: 0;
  background: transparent;
  color: inherit;
  font: inherit;
  cursor: pointer;
}

.repository-dialog__copy {
  max-width: 100%;
  gap: 8px;
  text-align: start;
  letter-spacing: inherit;
}

.repository-dialog__copy span {
  min-width: 0;
  overflow-wrap: anywhere;
}

.repository-dialog__icon {
  justify-content: center;
  min-width: 44px;
}

.repository-dialog__copy svg,
.repository-dialog__icon svg {
  flex: 0 0 17px;
  width: 17px;
  height: 17px;
}

.repository-dialog__copy svg {
  color: var(--dialog-muted);
}

.repository-dialog :is(button, a):hover,
.repository-dialog__copy:hover svg {
  color: var(--dialog-focus);
}

.repository-dialog :is(h2, button, a, input):focus-visible {
  outline: 2px solid var(--dialog-focus);
  outline-offset: -2px;
}

.repository-dialog h2:focus-visible {
  outline-offset: 3px;
}

.repository-dialog__copy-status {
  color: var(--dialog-focus);
  font-size: 0.8rem;
}

.repository-dialog__copy-status:empty {
  position: absolute;
}

.repository-dialog__manual-copy {
  display: grid;
  gap: 6px;
  margin-top: 12px;
  color: var(--dialog-muted);
  font-size: 0.875rem;
}

.repository-dialog__manual-copy input {
  box-sizing: border-box;
  width: 100%;
  min-width: 0;
  min-height: 44px;
  padding: 8px 10px;
  border: 1px solid var(--dialog-border);
  background: #101317;
  color: var(--dialog-text);
  font: inherit;
}

.repository-dialog__description {
  margin: 10px 0 0;
  color: #d3dae2;
  font-size: 1rem;
  line-height: 1.55;
  overflow-wrap: anywhere;
}

.repository-dialog__topics {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
  margin: 14px 0 0;
  padding: 0;
  list-style: none;
}

.repository-dialog__topics li {
  max-width: 100%;
  padding: 3px 7px;
  border: 1px solid var(--dialog-border);
  background: #20242a;
  color: #c9d1da;
  font-size: 0.75rem;
  overflow-wrap: anywhere;
}

.repository-dialog__outside-results {
  margin: 10px 0 0;
  color: var(--dialog-muted);
  font-size: 0.875rem;
}

.repository-dialog__outside-results button {
  min-height: 44px;
  padding: 0 4px;
  border: 0;
  background: transparent;
  color: var(--dialog-focus);
  font: inherit;
  text-decoration: underline;
  cursor: pointer;
}

@keyframes repository-dialog-reveal {
  from {
    opacity: 0;
    transform: translateY(var(--dialog-motion-distance));
  }

  to {
    opacity: 1;
    transform: none;
  }
}

@media (max-width: 600px) {
  .repository-dialog {
    --dialog-motion-distance: 8px;
    --dialog-motion-duration: 150ms;
    inset: auto 0 0;
    width: 100%;
    max-height: min(85dvh, calc(100dvh - 1rem));
    margin: 0;
    border-inline: 0;
    border-bottom: 0;
  }

  .repository-dialog__body {
    padding: 18px 20px max(22px, env(safe-area-inset-bottom));
  }
}

@media (prefers-reduced-motion: reduce) {
  .repository-dialog[open] {
    animation: none;
  }
}
</style>
