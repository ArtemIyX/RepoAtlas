<script setup lang="ts">
import { computed, nextTick, ref, watch } from 'vue'
import {
  defaultDiscoveryFilters,
  discoveryTagKey,
  type DiscoveryFilters,
  type filterRepositories,
} from '../domain/discoveryFilters'
import type { Category } from '../domain/types'

const props = defineProps<{
  categories: readonly Readonly<Category>[]
  tags: readonly string[]
  results: ReturnType<typeof filterRepositories>
  selectedId?: string
  categoryFocusAvailability?: ReadonlyMap<string, boolean>
}>()
const emit = defineEmits<{
  select: [id: string, opener: HTMLButtonElement]
  focusCategory: [id: string]
}>()
const query = defineModel<string>('query', { required: true })
const filters = defineModel<DiscoveryFilters>('filters', { required: true })
const searchInput = ref<HTMLInputElement | null>(null)
const filtersDisclosure = ref<HTMLElement | null>(null)
const resultList = ref<HTMLElement | null>(null)

const provenanceOptions = [
  { id: 'owned', label: 'Owned' },
  { id: 'fork', label: 'Fork' },
  { id: 'external', label: 'External' },
  { id: 'starred', label: 'Starred' },
] as const
const hasFilters = computed(() => {
  const { categoryIds, provenance, tags, includeArchived } = filters.value
  return Boolean(categoryIds.length || provenance.length || tags.length || includeArchived)
})

const pageSize = 24
const visibleCount = ref(pageSize)
const visibleRepositories = computed(() => props.results.repositories.slice(0, visibleCount.value))

watch(
  () => props.results.repositories,
  () => {
    visibleCount.value = pageSize
    if (resultList.value) resultList.value.scrollTop = 0
  },
)

function toggleChoice<Key extends 'categoryIds' | 'provenance' | 'tags'>(
  key: Key,
  value: DiscoveryFilters[Key][number],
  event: Event,
) {
  const { checked } = event.currentTarget as HTMLInputElement
  const current: readonly string[] = filters.value[key]
  filters.value = {
    ...filters.value,
    [key]: checked ? [...current, value] : current.filter((entry) => entry !== value),
  }
}

function toggleArchived(event: Event) {
  const { checked } = event.currentTarget as HTMLInputElement
  filters.value = { ...filters.value, includeArchived: checked }
}

function clearSearch() {
  query.value = ''
  searchInput.value?.focus()
}

function clearFilters() {
  filters.value = defaultDiscoveryFilters
  filtersDisclosure.value?.focus()
}

function focusResult(id?: string) {
  const buttons = resultList.value?.querySelectorAll<HTMLButtonElement>('[data-repository-id]')
  const button = buttons && Array.from(buttons).find((result) => result.dataset.repositoryId === id)
  const target = button ?? searchInput.value
  target?.focus()
}

async function showMore() {
  const nextId = props.results.repositories[visibleCount.value]?.id
  visibleCount.value += pageSize
  await nextTick()
  if (nextId) focusResult(nextId)
}

defineExpose({ focusResult })
</script>

<template>
  <section class="discovery" aria-label="Repository discovery">
    <div class="discovery-search">
      <label for="atlas-search">Search repositories</label>
      <input
        id="atlas-search"
        ref="searchInput"
        v-model="query"
        type="search"
        placeholder="Name, purpose, or GitHub URL"
        autocomplete="off"
        spellcheck="false"
        aria-controls="atlas-results"
      />
      <button v-if="query" type="button" class="discovery-action" @click="clearSearch">
        Clear search
      </button>
    </div>

    <details class="discovery-filters">
      <summary ref="filtersDisclosure">Filters</summary>
      <button v-if="hasFilters" type="button" class="discovery-action" @click="clearFilters">
        Clear filters
      </button>
      <fieldset v-if="categories.length">
        <legend>Categories</legend>
        <div v-for="category in categories" :key="category.id" class="discovery-checkbox">
          <label>
            <input
              type="checkbox"
              :checked="filters.categoryIds.includes(category.id)"
              :aria-describedby="`atlas-category-count-${category.id}`"
              @change="toggleChoice('categoryIds', category.id, $event)"
            />
            {{ category.name }}
          </label>
          <div class="discovery-category-actions">
            <span :id="`atlas-category-count-${category.id}`" class="discovery-category-count">
              {{ results.categoryCounts.get(category.id)?.matched ?? 0 }} /
              {{ results.categoryCounts.get(category.id)?.total ?? 0 }}
            </span>
            <button
              v-if="categoryFocusAvailability?.has(category.id)"
              type="button"
              class="discovery-category-focus"
              :aria-label="`Focus ${category.name} on map`"
              :disabled="!categoryFocusAvailability.get(category.id)"
              @click="emit('focusCategory', category.id)"
            >
              Focus
            </button>
          </div>
        </div>
      </fieldset>
      <fieldset>
        <legend>Provenance</legend>
        <label v-for="option in provenanceOptions" :key="option.id" class="discovery-checkbox">
          <input
            type="checkbox"
            :checked="filters.provenance.includes(option.id)"
            @change="toggleChoice('provenance', option.id, $event)"
          />
          {{ option.label }}
        </label>
      </fieldset>
      <details v-if="tags.length" class="discovery-tags">
        <summary>
          Tags<span v-if="filters.tags.length"> ({{ filters.tags.length }} selected)</span>
        </summary>
        <p>Match every selected tag.</p>
        <div class="discovery-tag-choices">
          <label v-for="tag in tags" :key="tag" class="discovery-checkbox">
            <input
              type="checkbox"
              :checked="filters.tags.includes(discoveryTagKey(tag))"
              @change="toggleChoice('tags', discoveryTagKey(tag), $event)"
            />
            {{ tag }}
          </label>
        </div>
      </details>
      <label class="discovery-checkbox">
        <input type="checkbox" :checked="filters.includeArchived" @change="toggleArchived" />
        Include archived
      </label>
    </details>

    <p id="atlas-result-count" class="discovery-count" role="status">
      {{ results.matched }} of {{ results.total }} repositories
    </p>
    <div id="atlas-results">
      <p v-if="!results.matched" class="discovery-empty">
        No repositories match. Try a different search or adjust the filters.
      </p>
      <template v-else>
        <ol
          ref="resultList"
          class="discovery-results"
          role="list"
          aria-label="Matching repositories"
        >
          <li v-for="repository in visibleRepositories" :key="repository.id">
            <button
              type="button"
              :data-repository-id="repository.id"
              :aria-pressed="selectedId === repository.id"
              aria-haspopup="dialog"
              @click="emit('select', repository.id, $event.currentTarget as HTMLButtonElement)"
            >
              {{ repository.owner }}/{{ repository.name }}
            </button>
          </li>
        </ol>
        <button
          v-if="visibleCount < results.matched"
          type="button"
          class="discovery-action"
          @click="showMore"
        >
          Show more repositories
        </button>
      </template>
    </div>
  </section>
</template>

<style scoped>
.discovery {
  display: grid;
  gap: 0.75rem;
  min-inline-size: 0;
}

.discovery :is(input, button) {
  font: inherit;
  color: inherit;
}

.discovery :is(input[type='search'], button) {
  box-sizing: border-box;
  min-block-size: 2.75rem;
  border: 1px solid var(--atlas-control-border);
  border-radius: 0.375rem;
  background: var(--atlas-surface);
}

.discovery button,
.discovery summary,
.discovery-checkbox label,
label.discovery-checkbox {
  cursor: pointer;
}

.discovery button:hover {
  border-color: var(--atlas-focus);
}

.discovery :is(button, input, summary):focus-visible {
  outline: 2px solid var(--atlas-focus);
  outline-offset: 2px;
}

.discovery-search {
  display: grid;
  gap: 0.375rem;
}

.discovery-search label,
.discovery legend {
  font-weight: 600;
}

.discovery-search input {
  inline-size: 100%;
  min-inline-size: 0;
  padding-inline: 0.625rem;
  color-scheme: dark;
}

.discovery-search input::placeholder {
  color: var(--atlas-muted);
}

.discovery-action {
  margin-block: 0.25rem;
  padding-inline: 0.625rem;
  justify-self: start;
  text-align: start;
}

.discovery summary {
  box-sizing: border-box;
  min-block-size: 2.75rem;
  padding-block: 0.625rem;
  font-weight: 600;
}

.discovery-filters {
  border-block: 1px solid var(--atlas-border);
}

.discovery-filters fieldset {
  min-inline-size: 0;
  margin: 0;
  padding: 0;
  border: 0;
}

.discovery-filters fieldset + fieldset,
.discovery-tags {
  padding-block-start: 0.5rem;
  border-block-start: 1px solid var(--atlas-border);
}

.discovery legend {
  padding: 0;
}

.discovery-checkbox {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 0.5rem;
}

.discovery-checkbox label,
label.discovery-checkbox {
  display: flex;
  justify-content: flex-start;
  align-items: center;
  min-block-size: 2.75rem;
  gap: 0.5rem;
}

.discovery-checkbox input {
  flex: none;
  inline-size: 1rem;
  block-size: 1rem;
  margin: 0;
  accent-color: var(--atlas-focus);
  color-scheme: dark;
}

.discovery-category-actions {
  display: flex;
  flex: none;
  align-items: center;
  gap: 0.5rem;
}

.discovery-category-focus {
  padding-inline: 0.5rem;
}

.discovery-category-focus:disabled {
  opacity: 0.55;
  cursor: default;
}

.discovery-category-focus:disabled:hover {
  border-color: var(--atlas-control-border);
}

.discovery-category-count {
  flex: none;
  color: var(--atlas-muted);
  font-size: 0.875rem;
  font-variant-numeric: tabular-nums;
}

.discovery-tags p,
.discovery-count,
.discovery-empty {
  margin: 0;
  color: var(--atlas-muted);
}

.discovery-tag-choices,
.discovery-results {
  max-block-size: 16rem;
  overflow: auto;
  scrollbar-color: var(--atlas-border) var(--atlas-surface);
}

.discovery-tag-choices {
  padding-inline: 0.25rem;
}

.discovery-results {
  display: grid;
  gap: 0.375rem;
  margin: 0;
  padding: 0.25rem;
  list-style: none;
}

.discovery-results button {
  inline-size: 100%;
  padding: 0.375rem 0.625rem;
  text-align: start;
  overflow-wrap: anywhere;
}

.discovery-results button[aria-pressed='true'] {
  border-color: var(--atlas-focus);
  background: var(--atlas-selected);
  font-weight: 600;
}
</style>
