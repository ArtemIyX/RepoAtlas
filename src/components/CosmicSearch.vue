<script setup lang="ts">
import { computed, nextTick, onMounted, ref, useId } from 'vue'
import type { CatalogRepository } from '../domain/catalog'

const props = defineProps<{
  repositories: readonly Pick<CatalogRepository, 'id' | 'owner' | 'name'>[]
  canFocus?: boolean
}>()
const query = defineModel<string>('query', { required: true })
const activeId = defineModel<string | undefined>('activeId')
const emit = defineEmits<{
  close: []
  select: [id: string, opener: HTMLElement]
  focus: [id: string]
}>()

const input = ref<HTMLInputElement | null>(null)
const showResults = ref(false)
const id = useId()
const listboxId = `${id}-ranked-repositories`
const panelId = `${id}-repository-results`
const composing = ref(false)

const activeIndex = computed(() => {
  const index = props.repositories.findIndex((repository) => repository.id === activeId.value)
  return index < 0 && props.repositories.length > 0 ? 0 : index
})
const activeRepository = computed(() => props.repositories[activeIndex.value])
const optionStart = computed(() => Math.max(0, activeIndex.value - 3))
const accessibleOptions = computed(() =>
  props.repositories.slice(optionStart.value, activeIndex.value + 4),
)
const matchCount = computed(() => props.repositories.length)
const countText = computed(() => {
  if (!matchCount.value) return 'No repositories match.'
  return matchCount.value === 1 ? '1 match' : `${matchCount.value} matches`
})

function optionId(repositoryId: string) {
  return `${id}-option-${repositoryId}`
}

function focusInput() {
  const field = input.value
  if (!field) return
  const wasFocused = document.activeElement === field
  field.focus({ preventScroll: true })
  if (!wasFocused) field.setSelectionRange(field.value.length, field.value.length)
}

async function insertText(text: string) {
  query.value += text
  await nextTick()
  focusInput()
  const field = input.value
  if (field) field.setSelectionRange(field.value.length, field.value.length)
}

function openCandidate(opener: HTMLElement | null = input.value) {
  const repository = activeRepository.value
  if (!composing.value && repository && opener) emit('select', repository.id, opener)
}

function onSearchKey(event: KeyboardEvent) {
  if (event.defaultPrevented || event.isComposing || composing.value) return
  if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return

  if (event.key === 'Enter') {
    event.preventDefault()
    openCandidate()
    return
  }

  const direction = event.key === 'ArrowDown' ? 1 : event.key === 'ArrowUp' ? -1 : 0
  if (!direction || !matchCount.value) return
  event.preventDefault()
  const index = (activeIndex.value + direction + matchCount.value) % matchCount.value
  activeId.value = props.repositories[index]?.id
}

function onEscape(event: KeyboardEvent) {
  if (event.defaultPrevented || event.isComposing || composing.value) return
  event.preventDefault()
  event.stopPropagation()
  emit('close')
}

onMounted(focusInput)
defineExpose({ focusInput, insertText })
</script>

<template>
  <section class="cosmic-search" role="search" aria-label="Search the map" @keydown.esc="onEscape">
    <form class="cosmic-search__form" @submit.prevent="openCandidate()">
      <label class="cosmic-search__sr-only" for="cosmic-search-input">Search repositories</label>
      <input
        id="cosmic-search-input"
        ref="input"
        v-model="query"
        class="cosmic-search__input"
        type="text"
        role="combobox"
        :aria-expanded="Boolean(activeRepository)"
        aria-autocomplete="list"
        :aria-controls="activeRepository ? listboxId : undefined"
        :aria-activedescendant="activeRepository ? optionId(activeRepository.id) : undefined"
        autocomplete="off"
        autocapitalize="off"
        spellcheck="false"
        placeholder="Search repositories"
        enterkeyhint="search"
        @keydown="onSearchKey"
        @compositionstart="composing = true"
        @compositionend="composing = false"
      />

      <ul
        v-if="activeRepository"
        :id="listboxId"
        class="cosmic-search__sr-only"
        role="listbox"
        aria-label="Ranked repository matches"
      >
        <li
          v-for="(repository, index) in accessibleOptions"
          :id="optionId(repository.id)"
          :key="repository.id"
          role="option"
          :aria-posinset="optionStart + index + 1"
          :aria-setsize="matchCount"
          :aria-selected="repository.id === activeRepository.id"
        >
          {{ repository.owner }}/{{ repository.name }}
        </li>
      </ul>
    </form>

    <div class="cosmic-search__status">
      <p class="cosmic-search__count" role="status">{{ countText }}</p>
      <button
        v-if="activeRepository"
        class="cosmic-search__candidate"
        type="button"
        aria-haspopup="dialog"
        @click="openCandidate($event.currentTarget as HTMLButtonElement)"
      >
        {{ activeRepository.owner }}/{{ activeRepository.name }}
      </button>
    </div>

    <div class="cosmic-search__tools">
      <button
        v-if="canFocus && activeRepository"
        type="button"
        @click="emit('focus', activeRepository.id)"
      >
        Focus in map
      </button>
      <button
        v-if="$slots.default"
        type="button"
        :aria-expanded="showResults"
        :aria-controls="panelId"
        @click="showResults = !showResults"
      >
        Results and filters
      </button>
      <slot name="tools" />
      <button type="button" @click="emit('close')">Close search</button>
    </div>
    <div v-if="$slots.default" v-show="showResults" :id="panelId" class="cosmic-search__results">
      <slot v-if="showResults" />
    </div>
  </section>
</template>

<style scoped>
.cosmic-search {
  --cosmic-search-accent: #00ffff;
  --cosmic-search-top: max(4.5rem, 11svh);
  position: absolute;
  z-index: 4;
  inset-block-start: var(--cosmic-search-top);
  inset-inline-start: max(clamp(1.25rem, 7vw, 8rem), env(safe-area-inset-left));
  inset-inline-end: max(clamp(1.25rem, 7vw, 8rem), env(safe-area-inset-right));
  max-inline-size: 60rem;
  max-block-size: calc(100dvh - var(--cosmic-search-top) - max(1rem, env(safe-area-inset-bottom)));
  margin-inline: auto;
  overflow-y: auto;
  overscroll-behavior: contain;
  color: #eaf3ff;
  font-family: 'Space Mono', monospace;
  text-shadow:
    0 2px 7px #050611,
    0 0 15px #050611;
}

.cosmic-search__form {
  margin: 0;
}

.cosmic-search__input {
  box-sizing: border-box;
  display: block;
  inline-size: 100%;
  min-block-size: 1.38em;
  padding: 0.06em 0;
  border: 0;
  border-block-end: 1px solid rgb(0 255 255 / 54%);
  border-radius: 0;
  background: radial-gradient(ellipse at 29% 56%, rgb(5 6 17 / 86%), transparent 72%);
  color: #f4ffff;
  caret-color: var(--cosmic-search-accent);
  font: inherit;
  font-size: clamp(2rem, 7vw, 5.5rem);
  line-height: 1.16;
  text-shadow: 0 0 22px rgb(0 255 255 / 30%);
}

.cosmic-search__input::placeholder {
  color: #a3b9cf;
  opacity: 1;
}

.cosmic-search__input:focus-visible {
  outline: 0;
  border-block-end-color: var(--cosmic-search-accent);
  box-shadow: 0 1px 9px -5px var(--cosmic-search-accent);
}

.cosmic-search__status,
.cosmic-search__tools {
  display: flex;
  flex-wrap: wrap;
  align-items: baseline;
  column-gap: clamp(0.75rem, 2vw, 1.75rem);
}

.cosmic-search__status {
  margin-block-start: 0.75rem;
}

.cosmic-search__count {
  margin: 0;
  color: #b7c8e3;
  font-size: 0.875rem;
  font-variant-numeric: tabular-nums;
}

.cosmic-search :is(.cosmic-search__candidate, .cosmic-search__tools button),
.cosmic-search__tools :slotted(button) {
  padding: 0;
  border: 0;
  background: transparent;
  cursor: pointer;
  text-align: start;
  text-shadow: inherit;
}

.cosmic-search__candidate {
  min-block-size: 2.75rem;
  color: var(--cosmic-search-accent);
  font: inherit;
  overflow-wrap: anywhere;
}

.cosmic-search__tools button,
.cosmic-search__tools :slotted(button) {
  min-block-size: 2.75rem;
  color: #d3dcf4;
  font: inherit;
  font-size: 0.8125rem;
  text-underline-offset: 0.2em;
}

.cosmic-search
  :is(.cosmic-search__candidate, .cosmic-search__tools button):is(:hover, :focus-visible) {
  color: var(--cosmic-search-accent);
  text-decoration: underline;
}

.cosmic-search :is(.cosmic-search__candidate, .cosmic-search__tools button):focus-visible,
.cosmic-search__tools :slotted(button:focus-visible) {
  outline: 1px solid var(--cosmic-search-accent);
  outline-offset: 0.18rem;
}

.cosmic-search__results {
  box-sizing: border-box;
  inline-size: min(100%, 32rem);
  max-block-size: 48svh;
  padding: 1rem;
  overflow: auto;
  overscroll-behavior: contain;
  border: 1px solid var(--atlas-border, #32445e);
  border-radius: 0.5rem;
  background: rgb(5 6 17 / 95%);
  text-shadow: none;
}

.cosmic-search__sr-only {
  position: absolute;
  inline-size: 1px;
  block-size: 1px;
  padding: 0;
  overflow: hidden;
  border: 0;
  clip-path: inset(50%);
  white-space: nowrap;
}
</style>
