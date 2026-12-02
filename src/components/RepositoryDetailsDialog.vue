<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import type { RepositoryDetails } from '../domain/repositoryDetails'

const props = defineProps<{
  details: RepositoryDetails
  outsideResults: boolean
  canFocus: boolean
  repositoryHref: (id: string) => string
}>()
const emit = defineEmits<{ close: []; reveal: []; focus: []; select: [id: string] }>()
const dialog = ref<HTMLDialogElement | null>(null)
const heading = ref<HTMLHeadingElement | null>(null)
const repository = computed(() => props.details.repository)
const provenance = { owned: 'Owned', fork: 'Fork', external: 'External' } as const
const stars = new Intl.NumberFormat()
const manualCopyInput = ref<HTMLInputElement | null>(null)
const copyFeedback = ref<{ message: string; url?: string }>()
let copyVersion = 0

function followRepository(event: MouseEvent, id: string) {
  if (
    event.defaultPrevented ||
    event.button !== 0 ||
    event.altKey ||
    event.ctrlKey ||
    event.metaKey ||
    event.shiftKey
  ) {
    return
  }
  event.preventDefault()
  emit('select', id)
}

async function copyUrl(label: string, url: string) {
  const version = ++copyVersion
  copyFeedback.value = undefined
  try {
    if (navigator.clipboard) {
      await navigator.clipboard.writeText(url)
      if (version === copyVersion) copyFeedback.value = { message: label + ' copied.' }
      return
    }
  } catch {
    // The browser can deny clipboard access even when the API is present.
  }
  if (version !== copyVersion) return
  copyFeedback.value = { message: 'Clipboard unavailable. Copy the URL below.', url }
  await nextTick()
  if (version !== copyVersion) return
  manualCopyInput.value?.focus()
  manualCopyInput.value?.select()
}

function focusHeading() {
  if (dialog.value) dialog.value.scrollTop = 0
  heading.value?.focus({ preventScroll: true })
}

onMounted(() => {
  dialog.value?.showModal()
  focusHeading()
})

watch(
  () => repository.value.id,
  () => {
    copyVersion++
    copyFeedback.value = undefined
  },
  { flush: 'sync' },
)
watch(() => repository.value.id, focusHeading, { flush: 'post' })

onBeforeUnmount(() => {
  copyVersion++
  if (dialog.value?.open) dialog.value.close()
})

defineExpose({ focusHeading })
</script>

<template>
  <dialog
    ref="dialog"
    class="repository-dialog"
    aria-labelledby="atlas-repository-title"
    @cancel.prevent="emit('close')"
  >
    <header class="repository-dialog__header">
      <h2 id="atlas-repository-title" ref="heading" tabindex="-1">
        {{ repository.owner }}/{{ repository.name }}
      </h2>
      <button type="button" @click="emit('close')">Close</button>
    </header>

    <p v-if="repository.purpose?.trim()" class="repository-dialog__purpose">
      {{ repository.purpose }}
    </p>
    <p v-if="repository.description.trim()">{{ repository.description }}</p>

    <div v-if="outsideResults" class="repository-dialog__notice">
      <p>This repository is outside the current results.</p>
      <button type="button" @click="emit('reveal')">Show in results</button>
    </div>

    <div class="repository-dialog__actions">
      <a :href="repository.url" target="_blank" rel="noopener noreferrer">Open on GitHub</a>
      <button v-if="canFocus && !outsideResults" type="button" @click="emit('focus')">
        Focus in map
      </button>
      <button type="button" @click="copyUrl('GitHub URL', repository.url)">Copy GitHub URL</button>
      <button type="button" @click="copyUrl('Atlas link', repositoryHref(repository.id))">
        Copy atlas link
      </button>
    </div>
    <p class="repository-dialog__copy-status" role="status">{{ copyFeedback?.message }}</p>
    <input
      v-if="copyFeedback?.url"
      ref="manualCopyInput"
      class="repository-dialog__copy-url"
      type="text"
      :value="copyFeedback.url"
      aria-label="URL to copy"
      readonly
    />

    <dl class="repository-dialog__metadata">
      <dt>Provenance</dt>
      <dd>
        {{ provenance[repository.origin] }}<template v-if="repository.starred"> · Starred</template>
      </dd>
      <template v-if="repository.archived || repository.featured">
        <dt>Status</dt>
        <dd>
          {{
            [repository.archived && 'Archived', repository.featured && 'Featured']
              .filter(Boolean)
              .join(' · ')
          }}
        </dd>
      </template>
      <template v-if="details.categories.length">
        <dt>Categories</dt>
        <dd>{{ details.categories.map(({ name }) => name).join(', ') }}</dd>
      </template>
      <template v-if="repository.tags.length">
        <dt>Tags</dt>
        <dd>{{ repository.tags.join(', ') }}</dd>
      </template>
      <template v-if="repository.language">
        <dt>Language</dt>
        <dd>{{ repository.language }}</dd>
      </template>
      <template v-if="repository.license">
        <dt>License</dt>
        <dd>{{ repository.license }}</dd>
      </template>
      <template v-if="repository.stars !== undefined">
        <dt>Stars (snapshot)</dt>
        <dd>{{ stars.format(repository.stars) }}</dd>
      </template>
      <template v-if="repository.metadataUpdatedAt">
        <dt>Metadata updated</dt>
        <dd>
          <time :datetime="repository.metadataUpdatedAt">{{
            repository.metadataUpdatedAt.slice(0, 10)
          }}</time>
        </dd>
      </template>
    </dl>

    <section v-if="repository.notes?.trim()">
      <h3>Curated notes</h3>
      <p class="repository-dialog__notes">{{ repository.notes }}</p>
    </section>

    <section v-if="details.relationships.length">
      <h3>Related repositories</h3>
      <ul class="repository-dialog__relationships">
        <li v-for="relation in details.relationships" :key="relation.id">
          <a
            :href="repositoryHref(relation.repository.id)"
            @click="followRepository($event, relation.repository.id)"
          >
            <span>{{ relation.label }}</span>
            <strong>{{ relation.repository.owner }}/{{ relation.repository.name }}</strong>
          </a>
          <p v-if="relation.description">{{ relation.description }}</p>
        </li>
      </ul>
    </section>
  </dialog>
</template>

<style>
html:has(.repository-dialog[open]) {
  overflow: hidden;
}
</style>

<style scoped>
.repository-dialog {
  box-sizing: border-box;
  inline-size: min(42rem, calc(100% - 1.5rem));
  max-block-size: calc(100dvh - 1.5rem);
  margin: auto;
  padding: clamp(1rem, 3vw, 1.75rem);
  overflow: auto;
  overscroll-behavior: contain;
  overflow-wrap: anywhere;
  border: 1px solid var(--atlas-control-border);
  border-radius: var(--atlas-radius);
  background: var(--atlas-surface);
  color: inherit;
  color-scheme: dark;
}

.repository-dialog::backdrop {
  background: rgb(5 9 16 / 74%);
}

.repository-dialog__header,
.repository-dialog__actions {
  display: flex;
  align-items: center;
  gap: 0.75rem;
}

.repository-dialog__header {
  justify-content: space-between;
}

.repository-dialog__actions {
  flex-wrap: wrap;
  margin-block: 1rem;
}

.repository-dialog :is(h2, h3, p) {
  margin: 0;
}

.repository-dialog h2 {
  font-size: clamp(1.25rem, 4vw, 1.75rem);
  line-height: 1.2;
}

.repository-dialog h3 {
  font-size: 1.05rem;
  margin-block-end: 0.5rem;
}

.repository-dialog p {
  color: var(--atlas-muted);
  line-height: 1.5;
}

.repository-dialog > p {
  margin-block-start: 0.75rem;
}

.repository-dialog p.repository-dialog__purpose {
  color: inherit;
  font-weight: 600;
}

.repository-dialog > section {
  margin-block-start: 1.25rem;
}

.repository-dialog button,
.repository-dialog__actions a {
  display: inline-flex;
  align-items: center;
  box-sizing: border-box;
  min-block-size: 2.75rem;
  padding: 0.4rem 0.75rem;
  border: 1px solid var(--atlas-control-border);
  border-radius: 0.375rem;
  background: transparent;
  color: inherit;
  font: inherit;
  cursor: pointer;
}

.repository-dialog__actions a {
  background: var(--atlas-selected);
  color: var(--atlas-focus);
  text-underline-offset: 0.2em;
}

.repository-dialog :is(button, a):hover {
  border-color: var(--atlas-focus);
}

.repository-dialog :is(button, a, input, [tabindex]):focus-visible {
  outline: 2px solid var(--atlas-focus);
  outline-offset: 3px;
}

.repository-dialog p.repository-dialog__copy-status:empty {
  margin: 0;
}

.repository-dialog__copy-url {
  box-sizing: border-box;
  inline-size: 100%;
  margin-block-start: 0.5rem;
  padding: 0.55rem 0.75rem;
  border: 1px solid var(--atlas-control-border);
  border-radius: 0.375rem;
  color: inherit;
  background: var(--atlas-selected);
  font: inherit;
}

.repository-dialog__notice {
  margin-block-start: 1rem;
  padding: 0.75rem;
  border-inline-start: 2px solid var(--atlas-focus);
  background: var(--atlas-selected);
}

.repository-dialog__notice button {
  margin-block-start: 0.5rem;
}

.repository-dialog__metadata {
  display: grid;
  grid-template-columns: minmax(7.5rem, max-content) minmax(0, 1fr);
  gap: 0.5rem 1rem;
  margin-block: 1rem 0;
  padding-block: 0.875rem;
  border-block: 1px solid var(--atlas-border);
}

.repository-dialog__metadata dt,
.repository-dialog__relationships span {
  color: var(--atlas-muted);
}

.repository-dialog__metadata dd {
  margin: 0;
}

.repository-dialog__notes {
  white-space: pre-wrap;
}

.repository-dialog__relationships {
  display: grid;
  gap: 0.5rem;
  margin: 0;
  padding: 0;
  list-style: none;
}

.repository-dialog__relationships li {
  padding: 0.65rem 0.75rem;
  border: 1px solid var(--atlas-border);
  border-radius: 0.375rem;
}

.repository-dialog__relationships a {
  display: inline-flex;
  flex-wrap: wrap;
  align-items: center;
  min-block-size: 2rem;
  color: var(--atlas-focus);
  text-underline-offset: 0.2em;
}

.repository-dialog__relationships strong {
  margin-inline-start: 0.3rem;
}
</style>
