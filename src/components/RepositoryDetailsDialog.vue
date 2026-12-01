<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import type { NodeActivationOrigin } from '../atlas/mountAtlasScene'
import type { RepositoryDetails } from '../domain/repositoryDetails'
import { createRepositoryDialogMotion } from './repositoryDialogMotion'

const visibleRelationCount = 4
const props = defineProps<{
  details: RepositoryDetails
  outsideResults: boolean
  canFocus: boolean
  repositoryHref: (id: string) => string
  accent?: string
  origin?: NodeActivationOrigin
}>()
const emit = defineEmits<{ close: []; reveal: []; focus: []; select: [id: string] }>()
const dialog = ref<HTMLDialogElement | null>(null)
const heading = ref<HTMLHeadingElement | null>(null)
const panel = ref<HTMLElement | null>(null)
const starGlyph = ref<HTMLElement | null>(null)
const flightHalo = ref<HTMLElement | null>(null)
const scrollBody = ref<HTMLElement | null>(null)
let motion: ReturnType<typeof createRepositoryDialogMotion> | undefined
const repository = computed(() => props.details.repository)
const provenance = { owned: 'Owned', fork: 'Fork', external: 'External' } as const
const stars = new Intl.NumberFormat()
const shareOpen = ref(false)
const showAllRelations = ref(false)
const manualCopyInput = ref<HTMLInputElement | null>(null)
const copyFeedback = ref<{ message: string; url?: string }>()
let copyVersion = 0

const summary = computed(
  () => repository.value.purpose?.trim() || repository.value.description.trim(),
)
const supportingDescription = computed(() => {
  const description = repository.value.description.trim()
  const normalize = (text: string) => text.replace(/\s+/gu, ' ').toLowerCase()
  return normalize(description) !== normalize(summary.value) ? description : ''
})
const notes = computed(() => repository.value.notes?.trim() || '')
const metadataAvailable = computed(() => {
  const repo = repository.value
  return Boolean(
    repo.tags.length ||
    repo.license ||
    repo.stars !== undefined ||
    repo.metadataUpdatedAt ||
    props.details.categories.length > 1,
  )
})
const related = computed(() =>
  showAllRelations.value
    ? props.details.relationships
    : props.details.relationships.slice(0, visibleRelationCount),
)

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

function resetCopyFeedback() {
  copyVersion++
  copyFeedback.value = undefined
}

function toggleShare() {
  shareOpen.value = !shareOpen.value
  if (!shareOpen.value) resetCopyFeedback()
}

async function copyUrl(label: string, url: string) {
  resetCopyFeedback()
  const version = copyVersion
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
  if (scrollBody.value) scrollBody.value.scrollTop = 0
  heading.value?.focus({ preventScroll: true })
}

onMounted(() => {
  dialog.value?.showModal()
  focusHeading()
  motion = createRepositoryDialogMotion(window)
  motion.open(panel.value, starGlyph.value, flightHalo.value, props.origin)
})

watch(
  () => repository.value.id,
  () => {
    resetCopyFeedback()
    shareOpen.value = false
    showAllRelations.value = false
  },
  { flush: 'sync' },
)
watch(
  () => repository.value.id,
  () => {
    focusHeading()
    motion?.update(scrollBody.value)
  },
  { flush: 'post' },
)

onBeforeUnmount(() => {
  motion?.dispose()
  resetCopyFeedback()
  if (dialog.value?.open) dialog.value.close()
})

defineExpose({ focusHeading })
</script>

<template>
  <dialog
    ref="dialog"
    class="repository-dialog"
    :style="{ '--repository-accent': accent }"
    aria-labelledby="atlas-repository-title"
    @cancel.prevent="emit('close')"
  >
    <div ref="panel" class="repository-dialog__panel">
      <header class="repository-dialog__header">
        <span
          ref="starGlyph"
          class="repository-dialog__star"
          :data-origin="repository.origin"
          :data-starred="repository.starred || undefined"
          aria-hidden="true"
        ></span>
        <div class="repository-dialog__identity">
          <h2 id="atlas-repository-title" ref="heading" tabindex="-1">
            <span class="repository-dialog__owner">{{ repository.owner }}/</span>
            <span>{{ repository.name }}</span>
          </h2>
          <p class="repository-dialog__status">
            {{ provenance[repository.origin]
            }}<template v-if="repository.starred"> · Starred</template
            ><template v-if="repository.featured"> · Featured</template
            ><span v-if="repository.archived" class="repository-dialog__archived"> · Archived</span>
          </p>
        </div>
        <button class="repository-dialog__close" type="button" @click="emit('close')">
          <span class="repository-dialog__close-icon" aria-hidden="true"></span>
          Close
        </button>
      </header>

      <div ref="scrollBody" class="repository-dialog__body">
        <p v-if="summary" class="repository-dialog__purpose">{{ summary }}</p>
        <p
          v-if="details.categories.length || repository.language"
          class="repository-dialog__context"
        >
          <span v-if="details.categories[0]">{{ details.categories[0].name }}</span>
          <span v-if="repository.language">{{ repository.language }}</span>
        </p>

        <div v-if="outsideResults" class="repository-dialog__notice">
          <p>This repository is outside the current results.</p>
          <button type="button" @click="emit('reveal')">Show in results</button>
        </div>

        <div class="repository-dialog__actions">
          <a
            class="repository-dialog__primary"
            :href="repository.url"
            target="_blank"
            rel="noopener noreferrer"
          >
            Open on GitHub
            <span class="repository-dialog__external-icon" aria-hidden="true"></span>
          </a>
          <button v-if="canFocus && !outsideResults" type="button" @click="emit('focus')">
            Focus in map
          </button>
          <button
            type="button"
            :aria-expanded="shareOpen"
            aria-controls="atlas-repository-share"
            @click="toggleShare"
          >
            Share <span class="repository-dialog__chevron" aria-hidden="true"></span>
          </button>
        </div>

        <section
          v-show="shareOpen"
          id="atlas-repository-share"
          class="repository-dialog__share"
          aria-label="Share repository"
        >
          <div class="repository-dialog__share-actions">
            <button type="button" @click="copyUrl('Atlas link', repositoryHref(repository.id))">
              Copy atlas link
            </button>
            <button type="button" @click="copyUrl('GitHub URL', repository.url)">
              Copy GitHub URL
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
        </section>

        <section v-if="related.length" class="repository-dialog__related">
          <h3>Related repositories</h3>
          <ul id="atlas-repository-related" class="repository-dialog__relationships">
            <li v-for="relation in related" :key="relation.id">
              <a
                :href="repositoryHref(relation.repository.id)"
                @click="followRepository($event, relation.repository.id)"
              >
                <span class="repository-dialog__relation-label">{{ relation.label }}</span>
                <strong>{{ relation.repository.owner }}/{{ relation.repository.name }}</strong>
                <span v-if="relation.description" class="repository-dialog__relation-description">{{
                  relation.description
                }}</span>
                <span class="repository-dialog__relation-arrow" aria-hidden="true"></span>
              </a>
            </li>
          </ul>
          <button
            v-if="details.relationships.length > visibleRelationCount"
            type="button"
            class="repository-dialog__show-more"
            :aria-expanded="showAllRelations"
            aria-controls="atlas-repository-related"
            @click="showAllRelations = !showAllRelations"
          >
            {{
              showAllRelations
                ? 'Show fewer related repositories'
                : 'Show more related repositories'
            }}
          </button>
        </section>

        <details
          v-if="supportingDescription || notes || metadataAvailable"
          :key="repository.id"
          class="repository-dialog__more"
        >
          <summary>
            More details <span class="repository-dialog__chevron" aria-hidden="true"></span>
          </summary>
          <p v-if="supportingDescription">{{ supportingDescription }}</p>
          <section v-if="notes" class="repository-dialog__notes">
            <h3>Curated notes</h3>
            <p>{{ notes }}</p>
          </section>
          <dl v-if="metadataAvailable" class="repository-dialog__metadata">
            <template v-if="details.categories.length > 1">
              <dt>Categories</dt>
              <dd>{{ details.categories.map(({ name }) => name).join(', ') }}</dd>
            </template>
            <template v-if="repository.tags.length">
              <dt>Tags</dt>
              <dd>{{ repository.tags.join(', ') }}</dd>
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
        </details>
      </div>
    </div>
    <span ref="flightHalo" class="repository-dialog__flight" aria-hidden="true"></span>
  </dialog>
</template>

<style>
html:has(.repository-dialog[open]) {
  overflow: hidden;
}
</style>

<style scoped>
.repository-dialog {
  --dialog-accent: var(--repository-accent, #69f9ff);
  --dialog-ink: #101529;
  --dialog-text: #eaf3ff;
  --dialog-muted: #aabbd9;
  --dialog-rule: #354965;
  --dialog-outline: #607995;
  --dialog-focus: #00ffff;
  --dialog-gutter: clamp(1.125rem, 3.2vw, 2rem);
  position: fixed;
  box-sizing: border-box;
  inline-size: min(47rem, calc(100% - 2rem));
  max-inline-size: none;
  max-block-size: none;
  margin: auto;
  padding: 0;
  overflow: visible;
  border: 0;
  background: transparent;
  color: var(--dialog-text);
  color-scheme: dark;
}

.repository-dialog__flight {
  position: fixed;
  inset: 0 auto auto 0;
  z-index: 1;
  inline-size: 40px;
  block-size: 40px;
  border-radius: 50%;
  background: radial-gradient(
    circle,
    #f5ffff 0 8%,
    var(--dialog-accent) 15%,
    color-mix(in srgb, var(--dialog-accent) 52%, transparent) 27%,
    transparent 66%
  );
  opacity: 0;
  pointer-events: none;
}

.repository-dialog::backdrop {
  background: rgb(5 8 19 / 73%);
}

.repository-dialog__panel {
  display: grid;
  grid-template-rows: auto minmax(0, 1fr);
  max-block-size: min(48rem, calc(100dvh - 2rem));
  overflow: hidden;
  overflow-wrap: anywhere;
  border: 1px solid var(--dialog-rule);
  border-block-start-color: color-mix(in srgb, var(--dialog-accent), #435471 54%);
  border-radius: 1.125rem;
  background:
    radial-gradient(
      ellipse at 9% -10%,
      color-mix(in srgb, var(--dialog-accent) 15%, transparent),
      transparent 57%
    ),
    var(--dialog-ink);
  box-shadow:
    0 1.5rem 5rem rgb(0 0 0 / 47%),
    0 0 2.7rem color-mix(in srgb, var(--dialog-accent) 11%, transparent);
}

.repository-dialog__header {
  display: grid;
  grid-template-columns: auto minmax(0, 1fr) auto;
  align-items: start;
  gap: clamp(0.65rem, 2vw, 1.25rem);
  padding: var(--dialog-gutter);
  padding-block-end: 1rem;
}

.repository-dialog__identity {
  min-inline-size: 0;
}

.repository-dialog__header h2,
.repository-dialog__body :is(h3, p) {
  margin: 0;
}

.repository-dialog__header h2 {
  font-size: clamp(1.55rem, 4vw, 2.25rem);
  font-weight: 720;
  line-height: 1.08;
  letter-spacing: -0.035em;
}

.repository-dialog__owner,
.repository-dialog__status,
.repository-dialog__context,
.repository-dialog__relation-label,
.repository-dialog__metadata dt {
  color: var(--dialog-muted);
  font-family: var(--atlas-hud-font, ui-monospace, monospace);
  font-size: 0.81rem;
  letter-spacing: 0.015em;
  line-height: 1.4;
}

.repository-dialog__owner {
  display: block;
  margin-block-end: 0.25rem;
  line-height: 1.2;
}

.repository-dialog__status {
  margin: 0.45rem 0 0;
}

.repository-dialog__archived {
  color: #ffd298;
}

.repository-dialog__star {
  position: relative;
  display: grid;
  place-items: center;
  inline-size: clamp(2.5rem, 8vw, 3.5rem);
  aspect-ratio: 1;
  border: 1px solid color-mix(in srgb, var(--dialog-accent) 41%, #394b67);
  border-radius: 0.75rem;
  background: radial-gradient(
    circle,
    color-mix(in srgb, var(--dialog-accent) 28%, transparent),
    transparent 74%
  );
  color: var(--dialog-accent);
}

.repository-dialog__star::before {
  inline-size: 37%;
  aspect-ratio: 1;
  border-radius: 50%;
  background: radial-gradient(circle at 41% 38%, #f5fbff 5%, currentColor 50%, #2e4166 100%);
  box-shadow: 0 0 1rem currentColor;
  content: '';
}

.repository-dialog__star[data-origin='owned']::after,
.repository-dialog__star[data-origin='fork']::after {
  position: absolute;
  inline-size: 24%;
  aspect-ratio: 1;
  border: 1px solid #293951;
  border-radius: 50%;
  content: '';
}

.repository-dialog__star[data-origin='fork']::after {
  border-radius: 0.06rem;
  rotate: 45deg;
}

.repository-dialog__star[data-starred='true']::before {
  outline: 1px solid currentColor;
  outline-offset: 0.23rem;
}

.repository-dialog__body {
  min-block-size: 0;
  padding: 0 var(--dialog-gutter) var(--dialog-gutter);
  overflow: auto;
  overscroll-behavior: contain;
}

.repository-dialog__purpose {
  max-inline-size: 58ch;
  font-size: clamp(1rem, 2vw, 1.13rem);
  line-height: 1.6;
}

.repository-dialog__body .repository-dialog__context {
  display: flex;
  flex-wrap: wrap;
  gap: 0.2rem 0.75rem;
  margin-block-start: 0.5rem;
}

.repository-dialog__context span + span::before {
  margin-inline-end: 0.75rem;
  content: '·';
}

.repository-dialog__actions,
.repository-dialog__share-actions {
  display: flex;
  flex-wrap: wrap;
  gap: 0.625rem;
}

.repository-dialog__actions {
  margin-block: 1.2rem;
}

.repository-dialog :is(button, .repository-dialog__primary, summary) {
  display: inline-flex;
  box-sizing: border-box;
  min-block-size: 2.75rem;
  align-items: center;
  justify-content: center;
  gap: 0.5rem;
  padding: 0.55rem 0.85rem;
  border: 1px solid var(--dialog-outline);
  border-radius: 0.5rem;
  background: #152038;
  color: var(--dialog-text);
  cursor: pointer;
  font: inherit;
  font-size: 0.86rem;
  font-weight: 620;
  line-height: 1.25;
  text-align: center;
  transition:
    background-color 140ms,
    border-color 140ms,
    transform 80ms;
}

.repository-dialog .repository-dialog__primary {
  border-color: #9ffaff;
  background: #9ffaff;
  color: #071523;
  font-weight: 760;
  text-decoration: none;
}

.repository-dialog :is(button, summary):hover {
  border-color: var(--dialog-focus);
  background: #202e4a;
}

.repository-dialog .repository-dialog__primary:hover {
  border-color: #c5ffff;
  background: #c5ffff;
}

.repository-dialog :is(button, .repository-dialog__primary, summary):active {
  transform: translateY(1px);
}

.repository-dialog :is(button, a, input, summary, [tabindex]):focus-visible {
  outline: 2px solid var(--dialog-focus);
  outline-offset: 3px;
}

.repository-dialog .repository-dialog__close {
  align-self: start;
  padding-inline: 0.7rem;
  background: transparent;
  white-space: nowrap;
}

.repository-dialog__close-icon,
.repository-dialog__external-icon,
.repository-dialog__chevron,
.repository-dialog__relation-arrow {
  position: relative;
  flex: none;
  inline-size: 0.65rem;
  block-size: 0.65rem;
}

.repository-dialog__close-icon::before,
.repository-dialog__close-icon::after {
  position: absolute;
  inset: auto 0;
  inset-block-start: 46%;
  border-block-start: 1px solid currentColor;
  rotate: 45deg;
  content: '';
}

.repository-dialog__close-icon::after {
  rotate: -45deg;
}

.repository-dialog__external-icon {
  border-block-start: 1px solid currentColor;
  border-inline-end: 1px solid currentColor;
}

.repository-dialog__external-icon::after {
  position: absolute;
  inset: 45% -16% auto;
  border-block-start: 1px solid currentColor;
  rotate: -45deg;
  content: '';
}

.repository-dialog__chevron,
.repository-dialog__relation-arrow {
  inline-size: 0.45rem;
  block-size: 0.45rem;
  border-block-end: 1px solid currentColor;
  border-inline-end: 1px solid currentColor;
  rotate: 45deg;
}

.repository-dialog button[aria-expanded='true'] .repository-dialog__chevron,
.repository-dialog details[open] .repository-dialog__chevron {
  rotate: 225deg;
}

.repository-dialog__notice,
.repository-dialog__share {
  padding: 0.75rem;
  border-inline-start: 2px solid var(--dialog-accent);
  border-radius: 0 0.5rem 0.5rem 0;
  background: #18243c;
}

.repository-dialog__notice {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 0.5rem 0.75rem;
  margin-block-start: 0.75rem;
  color: var(--dialog-muted);
  font-size: 0.85rem;
}

.repository-dialog__body .repository-dialog__copy-status {
  min-block-size: 0;
  margin-block-start: 0.55rem;
  color: var(--dialog-muted);
  font-size: 0.84rem;
}

.repository-dialog__body .repository-dialog__copy-status:empty {
  margin: 0;
}

.repository-dialog__copy-url {
  box-sizing: border-box;
  inline-size: 100%;
  margin-block-start: 0.55rem;
  padding: 0.55rem 0.75rem;
  border: 1px solid var(--dialog-outline);
  border-radius: 0.375rem;
  background: var(--dialog-ink);
  color: var(--dialog-text);
  font: inherit;
}

.repository-dialog__related,
.repository-dialog__more {
  margin-block-start: 1.25rem;
  padding-block-start: 1.05rem;
  border-block-start: 1px solid var(--dialog-rule);
}

.repository-dialog__body h3 {
  font-size: 0.99rem;
  line-height: 1.3;
}

.repository-dialog__relationships {
  display: grid;
  gap: 0.4rem;
  margin: 0.6rem 0 0;
  padding: 0;
  list-style: none;
}

.repository-dialog__relationships a {
  display: grid;
  grid-template-columns: minmax(6.75rem, 0.31fr) minmax(0, 1fr) auto;
  grid-template-areas:
    'relation name arrow'
    '. description .';
  align-items: center;
  gap: 0 0.65rem;
  box-sizing: border-box;
  min-block-size: 2.75rem;
  padding: 0.5rem 0.75rem;
  border: 1px solid var(--dialog-rule);
  border-radius: 0.5rem;
  background: #141d34;
  color: var(--dialog-text);
  line-height: 1.3;
  text-decoration: none;
}

.repository-dialog__relationships a:hover {
  border-color: var(--dialog-focus);
  background: #202e4a;
}

.repository-dialog__relation-label {
  grid-area: relation;
}

.repository-dialog__relationships strong {
  grid-area: name;
  font-size: 0.92rem;
}

.repository-dialog__relation-description {
  grid-area: description;
  margin-block-start: 0.3rem;
  color: var(--dialog-muted);
  font-size: 0.79rem;
  line-height: 1.45;
}

.repository-dialog__relation-arrow {
  grid-area: arrow;
  margin-inline: 0.2rem;
  color: var(--dialog-focus);
  rotate: -45deg;
}

.repository-dialog__show-more {
  margin-block-start: 0.65rem;
}

.repository-dialog .repository-dialog__more summary {
  justify-content: flex-start;
  background: transparent;
  list-style: none;
}

.repository-dialog__more summary::-webkit-details-marker {
  display: none;
}

.repository-dialog__more > :not(summary) {
  margin-block-start: 0.75rem;
  color: var(--dialog-muted);
  font-size: 0.89rem;
  line-height: 1.5;
}

.repository-dialog__notes p {
  margin-block-start: 0.25rem;
  white-space: pre-wrap;
}

.repository-dialog__metadata {
  display: grid;
  grid-template-columns: minmax(6rem, max-content) minmax(0, 1fr);
  gap: 0.4rem 0.75rem;
  margin-block-end: 0;
}

.repository-dialog__metadata dd {
  margin: 0;
}

@media (max-width: 39rem) {
  .repository-dialog {
    inset-block: auto 0;
    inset-inline: 0;
    inline-size: 100%;
    margin: 0 auto;
  }

  .repository-dialog__panel {
    max-block-size: calc(100dvh - max(0.75rem, env(safe-area-inset-top)));
    border-radius: 1.125rem 1.125rem 0 0;
  }

  .repository-dialog__body {
    padding-block-end: max(var(--dialog-gutter), env(safe-area-inset-bottom));
  }

  .repository-dialog__actions {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(7rem, 1fr));
  }

  .repository-dialog .repository-dialog__primary {
    grid-column: 1 / -1;
  }

  .repository-dialog__relationships a {
    grid-template-columns: minmax(0, 1fr) auto;
    grid-template-areas:
      'relation arrow'
      'name arrow'
      'description arrow';
    row-gap: 0.12rem;
  }
}

@media (prefers-reduced-motion: reduce) {
  .repository-dialog :is(button, a, summary) {
    transition: none;
  }

  .repository-dialog :is(button, a, summary):active {
    transform: none;
  }
}

@media (forced-colors: active) {
  .repository-dialog__panel {
    border-color: CanvasText;
    background: Canvas;
    color: CanvasText;
  }

  .repository-dialog :is(button, a, input, summary, [tabindex]):focus-visible {
    outline-color: Highlight;
  }
}
</style>
