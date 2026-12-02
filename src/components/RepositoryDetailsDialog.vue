<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, shallowRef, watch } from 'vue'
import type { CatalogRepository } from '../domain/catalog'
import { discoveryTagKey } from '../domain/discoveryFilters'
import {
  parseRepositoryReadmeAsset,
  repositoryContentUrl,
  repositoryCoverUrl,
  type RepositoryContent,
  type RepositoryReadmeAsset,
} from '../domain/repositoryContent'
import RepositoryReadmeArticle from './RepositoryReadmeArticle.vue'

const props = defineProps<{
  repository: CatalogRepository
  profile?: RepositoryContent
  outsideResults?: boolean
}>()
const emit = defineEmits<{ close: []; reveal: [] }>()
const dialog = ref<HTMLDialogElement | null>(null)
const heading = ref<HTMLHeadingElement | null>(null)
const scrollBody = ref<HTMLElement | null>(null)
const profileHeader = ref<HTMLElement | null>(null)
const openReaderButton = ref<HTMLButtonElement | null>(null)
const readerHeading = ref<HTMLHeadingElement | null>(null)
const manualCopyInput = ref<HTMLInputElement | null>(null)
const failedCover = ref(false)
const reader = shallowRef<
  { phase: 'loading' | 'failed' } | { phase: 'ready'; asset: RepositoryReadmeAsset }
>()
let readerRequest: AbortController | undefined
let profileResize: ResizeObserver | undefined
let summaryScroll = 0
const copyState = ref<'idle' | 'copied' | 'manual'>('idle')
let copyVersion = 0
let copyTimer: ReturnType<typeof setTimeout> | undefined
let backdropPress: { id: number; x: number; y: number } | undefined

const owner = computed(() => props.profile?.owner ?? props.repository.owner)
const name = computed(() => props.profile?.name ?? props.repository.name)
const repositoryUrl = computed(() => props.profile?.url ?? props.repository.url)
const slug = computed(() => `${owner.value}/${name.value}`)
const description = computed(
  () =>
    props.profile?.description?.trim() ||
    props.repository.description.trim() ||
    props.repository.purpose?.trim(),
)
const coverUrl = computed(() => {
  const profile = props.profile
  return profile?.cover ? repositoryCoverUrl(profile.cover, profile.githubId) : ''
})
const readme = computed(() => props.profile?.readme)
const readmeUrl = computed(() => {
  const file = readme.value?.file
  return file?.endsWith('.json') ? repositoryContentUrl(file) : ''
})
const excerpt = computed(() => {
  const text = readme.value?.excerpt?.trim()
  const normalize = (value: string | undefined) => value?.replace(/\s+/gu, ' ').toLowerCase()
  return text && normalize(text) !== normalize(description.value) ? text : ''
})
const topics = computed(() => {
  const seen = new Set<string>()
  return (props.profile?.topics ?? props.repository.tags)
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
  const url = repositoryUrl.value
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

function measureProfileHeader() {
  const height = profileHeader.value?.getBoundingClientRect().height ?? 0
  scrollBody.value?.style.setProperty('--repository-identity-height', `${height}px`)
}

function focusReaderTarget(target: HTMLElement) {
  target.focus({ preventScroll: true })
  const scroller = scrollBody.value
  if (!scroller) return
  const top = target.getBoundingClientRect().top - scroller.getBoundingClientRect().top
  const headerHeight = profileHeader.value?.getBoundingClientRect().height ?? 0
  scroller.scrollTop += top - headerHeight - 12
}

function resetReader() {
  readerRequest?.abort()
  readerRequest = undefined
  reader.value = undefined
}

async function openReader() {
  const source = readme.value
  const url = readmeUrl.value
  if (!source || !url || reader.value) return

  summaryScroll = scrollBody.value?.scrollTop ?? 0
  const request = new AbortController()
  readerRequest = request
  reader.value = { phase: 'loading' }

  void nextTick(() => {
    if (!request.signal.aborted && readerHeading.value) {
      focusReaderTarget(readerHeading.value)
    }
  })

  try {
    const response = await fetch(url, {
      signal: request.signal,
      mode: 'same-origin',
      redirect: 'error',
    })
    if (!response.ok) throw new Error('README unavailable')
    const asset = parseRepositoryReadmeAsset(await response.json(), source)
    if (!request.signal.aborted) {
      reader.value = asset ? { phase: 'ready', asset } : { phase: 'failed' }
    }
  } catch {
    if (!request.signal.aborted) reader.value = { phase: 'failed' }
  }
}

async function returnToSummary() {
  const id = props.repository.id
  resetReader()
  await nextTick()
  if (reader.value || props.repository.id !== id) return
  if (scrollBody.value) scrollBody.value.scrollTop = summaryScroll
  openReaderButton.value?.focus({ preventScroll: true })
}

function dismiss() {
  if (reader.value) void returnToSummary()
  else emit('close')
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
  measureProfileHeader()
  if (typeof ResizeObserver !== 'undefined' && profileHeader.value) {
    profileResize = new ResizeObserver(measureProfileHeader)
    profileResize.observe(profileHeader.value)
  }
})

watch([() => props.repository.id, repositoryUrl], resetCopyFeedback, { flush: 'sync' })
watch([() => props.repository.id, readmeUrl, () => readme.value?.sourceUrl], resetReader, {
  flush: 'sync',
})
watch(coverUrl, () => {
  failedCover.value = false
})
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
  resetReader()
  profileResize?.disconnect()
  if (dialog.value?.open) dialog.value.close()
})
</script>

<template>
  <dialog
    ref="dialog"
    class="repository-dialog"
    :class="{ 'repository-dialog--reading': reader }"
    aria-labelledby="atlas-repository-title"
    @cancel.prevent="dismiss"
    @pointerdown="startBackdropPress"
    @pointermove="trackBackdropPress"
    @pointerup="finishBackdropPress"
    @pointercancel="cancelBackdropPress"
  >
    <header class="repository-dialog__utility">
      <button
        v-if="reader"
        type="button"
        class="repository-dialog__text-action"
        @click="returnToSummary"
      >
        Back to summary
      </button>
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
      <img
        v-if="coverUrl && !failedCover"
        :key="coverUrl"
        class="repository-dialog__cover"
        :src="coverUrl"
        :alt="profile?.cover?.alt ?? ''"
        referrerpolicy="no-referrer"
        @error="failedCover = true"
      />
      <div ref="profileHeader" class="repository-dialog__profile-header">
        <p class="repository-dialog__owner">{{ owner }}</p>
        <div class="repository-dialog__identity">
          <h2 id="atlas-repository-title" ref="heading" :aria-label="slug" tabindex="-1">
            <button
              type="button"
              class="repository-dialog__copy"
              aria-describedby="atlas-repository-copy-intent"
              title="Copy GitHub link"
              @click="copyGitHubLink"
            >
              <span>{{ name }}</span>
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
            :href="repositoryUrl"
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
          <input ref="manualCopyInput" :value="repositoryUrl" type="url" readonly />
        </label>
      </div>

      <div class="repository-dialog__summary">
        <p v-if="description" class="repository-dialog__description">{{ description }}</p>
        <ul v-if="topics.length" class="repository-dialog__topics" aria-label="Topics">
          <li v-for="topic in topics" :key="topic">{{ topic }}</li>
        </ul>
        <p v-if="outsideResults" class="repository-dialog__outside-results">
          This repository is outside the current results.
          <button type="button" @click="emit('reveal')">Show in results</button>
        </p>
      </div>

      <section v-if="readme && (excerpt || !reader)" class="repository-dialog__preview">
        <h3 v-if="excerpt">README preview</h3>
        <p v-if="excerpt">{{ excerpt }}</p>
        <button
          v-if="readmeUrl && !reader"
          ref="openReaderButton"
          type="button"
          class="repository-dialog__text-action"
          @click="openReader"
        >
          Read full README
        </button>
        <a
          v-else-if="!reader"
          class="repository-dialog__text-action"
          :href="readme.sourceUrl"
          target="_blank"
          rel="noopener noreferrer"
        >
          Read README on GitHub
        </a>
      </section>

      <section
        v-if="reader && readme"
        class="repository-dialog__reader"
        aria-labelledby="atlas-readme-title"
      >
        <h3 id="atlas-readme-title" ref="readerHeading" tabindex="-1">README</h3>
        <p v-if="reader.phase === 'loading'" role="status">Loading README…</p>
        <p v-else-if="reader.phase === 'failed'" role="status">The README could not be loaded.</p>
        <a
          class="repository-dialog__text-action"
          :href="readme.sourceUrl"
          target="_blank"
          rel="noopener noreferrer"
        >
          Read README on GitHub
        </a>
        <RepositoryReadmeArticle
          v-if="reader.phase === 'ready'"
          :asset="reader.asset"
          :license="readme.license"
          @follow-anchor="focusReaderTarget"
        />
      </section>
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
  --dialog-reader-surface: #111419;
  --dialog-gutter: 28px;
  --dialog-bottom-padding: 28px;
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

.repository-dialog--reading {
  height: calc(100dvh - 56px);
}

.repository-dialog::backdrop {
  background: rgb(3 6 11 / 48%);
}

.repository-dialog__utility {
  display: flex;
  flex-shrink: 0;
  justify-content: space-between;
  padding-inline-start: var(--dialog-gutter);
  border-bottom: 1px solid var(--dialog-border);
}

.repository-dialog__utility .repository-dialog__icon {
  margin-inline-start: auto;
}

.repository-dialog__body {
  flex: 1;
  min-block-size: 0;
  overflow-y: auto;
  overscroll-behavior: contain;
}

.repository-dialog--reading .repository-dialog__body {
  scroll-padding-block-start: calc(var(--repository-identity-height, 76px) + 12px);
  background: var(--dialog-reader-surface);
}

.repository-dialog__cover {
  box-sizing: border-box;
  display: block;
  width: 100%;
  max-height: min(295px, 36dvh);
  aspect-ratio: 2.1;
  border-bottom: 1px solid var(--dialog-border);
  background: #202327;
  object-fit: contain;
}

.repository-dialog__profile-header,
.repository-dialog__summary {
  padding-inline: var(--dialog-gutter);
  background: var(--dialog-surface);
}

.repository-dialog__profile-header {
  padding-block: 20px 8px;
}

.repository-dialog--reading .repository-dialog__profile-header {
  position: sticky;
  z-index: 1;
  inset-block-start: 0;
  border-bottom: 1px solid var(--dialog-border);
}

.repository-dialog__summary {
  display: flow-root;
  padding-block-end: var(--dialog-bottom-padding);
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

.repository-dialog :is(h2, h3, button, a, input):focus-visible {
  outline: 2px solid var(--dialog-focus);
  outline-offset: -2px;
}

.repository-dialog :is(h2, h3):focus-visible {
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

.repository-dialog__text-action {
  display: inline-flex;
  align-items: center;
  min-height: 44px;
  padding: 0;
  border: 0;
  background: transparent;
  color: var(--dialog-focus);
  font: inherit;
  font-size: 0.875rem;
  text-decoration: underline;
  text-underline-offset: 3px;
  cursor: pointer;
}

.repository-dialog__preview,
.repository-dialog__reader {
  padding: 16px var(--dialog-gutter) var(--dialog-bottom-padding);
  border-top: 1px solid var(--dialog-border);
  overflow-wrap: anywhere;
}

.repository-dialog__preview {
  background: var(--dialog-surface);
}

.repository-dialog__preview h3,
.repository-dialog__reader h3 {
  margin-block: 0 8px;
  letter-spacing: -0.02em;
}

.repository-dialog__preview h3 {
  font-size: 1rem;
}

.repository-dialog__reader > h3 {
  font-size: 1.5rem;
}

.repository-dialog__preview p,
.repository-dialog__reader > p {
  margin-block: 0 6px;
  color: #d3dae2;
  line-height: 1.55;
}

.repository-dialog__reader .repository-dialog__text-action {
  text-align: start;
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
    --dialog-gutter: 20px;
    --dialog-bottom-padding: max(22px, env(safe-area-inset-bottom));
    --dialog-motion-distance: 8px;
    --dialog-motion-duration: 150ms;
    inset: auto 0 0;
    width: 100%;
    max-height: min(85dvh, calc(100dvh - 1rem));
    margin: 0;
    border-inline: 0;
    border-bottom: 0;
  }

  .repository-dialog--reading {
    height: min(82dvh, calc(100dvh - 1rem));
  }

  .repository-dialog__cover {
    max-height: 176px;
  }

  .repository-dialog__profile-header {
    padding-block-start: 12px;
  }
}

@media (prefers-reduced-motion: reduce) {
  .repository-dialog[open] {
    animation: none;
  }
}
</style>
