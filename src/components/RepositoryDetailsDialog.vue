<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, shallowRef, watch } from 'vue'
import type { CatalogRepository } from '../domain/catalog'
import { repositoryProfile } from '../domain/repositoryProfile'
import {
  parseRepositoryReadmeAsset,
  repositoryContentUrl,
  repositoryCoverUrl,
  type RepositoryContent,
  type RepositoryReadmeAsset,
} from '../domain/repositoryContent'
import RepositoryCardIdentity from './RepositoryCardIdentity.vue'
import RepositoryReadmeArticle from './RepositoryReadmeArticle.vue'

const props = defineProps<{
  repository: CatalogRepository
  profile?: RepositoryContent
  outsideResults?: boolean
}>()
const emit = defineEmits<{ reveal: [] }>()
const heading = ref<HTMLHeadingElement | null>(null)
const dialog = ref<HTMLElement | null>(null)
const scrollBody = ref<HTMLElement | null>(null)
const openReaderButton = ref<HTMLButtonElement | null>(null)
const readerHeading = ref<HTMLHeadingElement | null>(null)
const manualCopyInput = ref<HTMLInputElement | null>(null)
const failedCover = ref(false)
const reader = shallowRef<
  { phase: 'loading' | 'failed' } | { phase: 'ready'; asset: RepositoryReadmeAsset }
>()
let readerRequest: AbortController | undefined
let summaryScroll = 0
let readerResize: Animation | undefined
const copyState = ref<'idle' | 'copied' | 'manual'>('idle')
let copyVersion = 0
let copyTimer: ReturnType<typeof setTimeout> | undefined

const display = computed(() => repositoryProfile(props.repository, props.profile))
const repositoryUrl = computed(() => display.value.url)
const description = computed(() => display.value.description)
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

function focusReaderTarget(target: HTMLElement) {
  target.focus({ preventScroll: true })
  const scroller = scrollBody.value
  if (!scroller) return
  const top = target.getBoundingClientRect().top - scroller.getBoundingClientRect().top
  scroller.scrollTop += top - 12
}

function resetReader() {
  readerRequest?.abort()
  readerRequest = undefined
  readerResize?.cancel()
  readerResize = undefined
  reader.value = undefined
}

function animateReaderResize(previousHeight: number) {
  readerResize?.cancel()
  const element = dialog.value
  if (
    !element?.animate ||
    !previousHeight ||
    window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
  ) {
    return
  }

  const height = element.offsetHeight
  if (previousHeight === height) return
  readerResize = element.animate(
    [{ blockSize: `${previousHeight}px` }, { blockSize: `${height}px` }],
    { duration: 200, easing: 'ease-out' },
  )
}

async function openReader() {
  const source = readme.value
  const url = readmeUrl.value
  if (!source || !url || reader.value) return

  const previousHeight = dialog.value?.offsetHeight ?? 0
  summaryScroll = scrollBody.value?.scrollTop ?? 0
  const request = new AbortController()
  readerRequest = request
  reader.value = { phase: 'loading' }

  void nextTick(() => {
    if (!request.signal.aborted && readerHeading.value) {
      animateReaderResize(previousHeight)
      if (scrollBody.value) scrollBody.value.scrollTop = 0
      readerHeading.value.focus({ preventScroll: true })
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
  const previousHeight = dialog.value?.offsetHeight ?? 0
  resetReader()
  await nextTick()
  if (reader.value || props.repository.id !== id) return
  if (scrollBody.value) scrollBody.value.scrollTop = summaryScroll
  openReaderButton.value?.focus({ preventScroll: true })
  animateReaderResize(previousHeight)
}

function focusHeading() {
  if (scrollBody.value) scrollBody.value.scrollTop = 0
  heading.value?.focus({ preventScroll: true })
}

onMounted(focusHeading)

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
})
</script>

<template>
  <section
    ref="dialog"
    class="repository-dialog"
    :class="{ 'repository-dialog--reading': reader }"
    aria-labelledby="atlas-repository-title"
  >
    <div class="repository-dialog__profile-header">
      <RepositoryCardIdentity>
        <div class="repository-dialog__identity">
          <h2 id="atlas-repository-title" ref="heading" :aria-label="display.slug" tabindex="-1">
            <button
              type="button"
              class="repository-dialog__copy"
              aria-describedby="atlas-repository-copy-intent"
              title="Copy GitHub link"
              @click="copyGitHubLink"
            >
              <span>{{ display.slug }}</span>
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
            :aria-label="`Open ${display.slug} on GitHub`"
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
      </RepositoryCardIdentity>

      <label v-if="copyState === 'manual'" class="repository-dialog__manual-copy">
        Select and copy the link
        <input ref="manualCopyInput" :value="repositoryUrl" type="url" readonly />
      </label>

      <button
        v-if="reader"
        type="button"
        class="repository-dialog__text-action"
        @click="returnToSummary"
      >
        Back to summary
      </button>
    </div>

    <div ref="scrollBody" class="repository-dialog__body">
      <template v-if="!reader">
        <div class="repository-dialog__summary">
          <p v-if="description" class="repository-dialog__description">{{ description }}</p>
          <ul v-if="display.topics.length" class="repository-dialog__topics" aria-label="Topics">
            <li v-for="topic in display.topics" :key="topic">{{ topic }}</li>
          </ul>
          <p v-if="outsideResults" class="repository-dialog__outside-results">
            This repository is outside the current results.
            <button type="button" @click="emit('reveal')">Show in results</button>
          </p>
        </div>

        <img
          v-if="coverUrl && !failedCover"
          :key="coverUrl"
          class="repository-dialog__cover"
          :src="coverUrl"
          :alt="profile?.cover?.alt ?? ''"
          referrerpolicy="no-referrer"
          @error="failedCover = true"
        />

        <section v-if="readme" class="repository-dialog__preview">
          <p v-if="excerpt">{{ excerpt }}</p>
          <button
            v-if="readmeUrl"
            ref="openReaderButton"
            type="button"
            class="repository-dialog__text-action"
            @click="openReader"
          >
            Read full README
          </button>
          <a
            v-else
            class="repository-dialog__text-action"
            :href="readme.sourceUrl"
            target="_blank"
            rel="noopener noreferrer"
          >
            Read README on GitHub
          </a>
        </section>
      </template>

      <section
        v-else-if="readme"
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
  </section>
</template>

<style scoped>
.repository-dialog {
  --dialog-accent: var(--preview-accent, #00ffff);
  --dialog-border: color-mix(in srgb, var(--dialog-accent) 24%, #172139);
  --dialog-text: #eaf3ff;
  --dialog-muted: #c3d3ea;
  --dialog-focus: color-mix(in srgb, var(--dialog-accent) 43%, var(--dialog-text));
  --dialog-inset: color-mix(in srgb, var(--dialog-accent) 8%, #0c1527);
  --dialog-gutter: 20px;
  --dialog-bottom-padding: 20px;
  display: flex;
  flex-direction: column;
  min-width: 0;
  --dialog-height: calc(var(--pinned-card-height, 76dvh) - 2px);
  max-block-size: var(--dialog-height);
  overflow: clip;
  color: var(--dialog-text);
  color-scheme: dark;
  animation: repository-card-content 170ms ease-out both;
}

.repository-dialog--reading {
  block-size: var(--dialog-height);
}

.repository-dialog__body {
  flex: 1;
  min-block-size: 0;
  overflow-y: auto;
  overscroll-behavior: contain;
}

.repository-dialog--reading .repository-dialog__body {
  scroll-padding-block-start: 12px;
  scrollbar-color: var(--dialog-border) transparent;
}

.repository-dialog__cover {
  display: block;
  max-inline-size: calc(100% - 2 * var(--dialog-gutter));
  max-block-size: min(295px, 36dvh);
  margin-inline: auto;
  border-radius: 0.5rem;
}

.repository-dialog__profile-header,
.repository-dialog__summary {
  padding-inline: var(--dialog-gutter);
}

.repository-dialog__profile-header {
  flex-shrink: 0;
  padding-block: 13px 0;
}

.repository-dialog--reading .repository-dialog__profile-header {
  border-block-end: 1px solid var(--dialog-border);
}

.repository-dialog__summary {
  display: flow-root;
  padding-block-end: var(--dialog-bottom-padding);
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
  font: inherit;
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

.repository-dialog :is([tabindex], button, a, input):focus-visible {
  outline: 2px solid var(--dialog-focus);
  outline-offset: 2px;
}

.repository-dialog :is(h2, h3)[tabindex]:focus {
  outline: none;
  box-shadow: -2px 0 0 var(--dialog-focus);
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
  background: var(--dialog-inset);
  color: var(--dialog-text);
  font: inherit;
}

.repository-dialog__description {
  margin: 10px 0 0;
  color: var(--dialog-muted);
  font-size: 0.875rem;
  line-height: 1.45;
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
  border: 1px solid color-mix(in srgb, var(--dialog-accent) 22%, transparent);
  border-radius: 0.35rem;
  color: #d3e2f7;
  background: var(--dialog-inset);
  font-family: var(--atlas-mono, ui-monospace, monospace);
  font-size: 0.67rem;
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
  overflow-wrap: anywhere;
}

.repository-dialog__preview {
  border-block-start: 1px solid var(--dialog-border);
}

.repository-dialog__cover + .repository-dialog__preview {
  border-block-start: 0;
  padding-block-start: 12px;
}

.repository-dialog__reader,
.repository-dialog__reader > :deep(.repository-readme) {
  animation: repository-reader-reveal 200ms ease-out both;
}

@keyframes repository-reader-reveal {
  from {
    opacity: 0;
  }
}

.repository-dialog__reader h3 {
  margin-block: 0 8px;
  letter-spacing: -0.02em;
}

.repository-dialog__reader > h3 {
  font-size: 1.5rem;
}

.repository-dialog__preview p,
.repository-dialog__reader > p {
  margin-block: 0 6px;
  color: var(--dialog-muted);
  line-height: 1.55;
}

.repository-dialog__reader .repository-dialog__text-action {
  text-align: start;
}

@keyframes repository-card-content {
  from {
    opacity: 0;
    transform: translateY(3px);
  }

  to {
    opacity: 1;
    transform: none;
  }
}

@media (max-width: 600px) {
  .repository-dialog {
    --dialog-gutter: 16px;
    --dialog-bottom-padding: max(20px, env(safe-area-inset-bottom));
  }

  .repository-dialog__cover {
    max-block-size: 176px;
  }

  .repository-dialog__profile-header {
    padding-block-start: 12px;
  }
}

@media (prefers-reduced-motion: reduce) {
  .repository-dialog {
    animation: none;
  }

  .repository-dialog__reader,
  .repository-dialog__reader > :deep(.repository-readme) {
    animation: none;
  }
}
</style>
