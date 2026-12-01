<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import type { NodeAnchor } from '../atlas/mountAtlasScene'
import type { CatalogRepository } from '../domain/catalog'

const props = defineProps<{
  repository?: CatalogRepository
  anchor: NodeAnchor | null
  accent?: string
}>()
const emit = defineEmits<{ enter: []; leave: [] }>()

const card = ref<HTMLElement | null>(null)
const cardSize = ref({ width: 336, height: 156 })
const provenance = {
  owned: 'Owned project',
  fork: 'Fork',
  external: 'External repository',
} as const

watch(card, (element, _, onCleanup) => {
  if (!element) return
  const measure = () => {
    const { offsetWidth: width, offsetHeight: height } = element
    if (width && height && (width !== cardSize.value.width || height !== cardSize.value.height)) {
      cardSize.value = { width, height }
    }
  }
  measure()
  if (typeof ResizeObserver === 'undefined') return
  const observer = new ResizeObserver(measure)
  observer.observe(element)
  onCleanup(() => observer.disconnect())
})

const copy = computed(
  () => props.repository?.purpose?.trim() || props.repository?.description.trim(),
)

function clamp(value: number, lower: number, upper: number) {
  return Math.min(Math.max(value, lower), Math.max(lower, upper))
}

const placement = computed(() => {
  const anchor = props.anchor
  if (!anchor) return undefined

  const { x, y, width, height } = anchor
  const sideInset = Math.min(20, width / 8)
  const topInset = Math.min(92, height / 5)
  const bottomInset = Math.min(80, height / 5)
  const cardWidth = Math.min(cardSize.value.width, width - sideInset * 2)
  const cardHeight = Math.min(cardSize.value.height, height - topInset - bottomInset)
  const gap = 16
  const rightSpace = width - sideInset - x
  const leftSpace = x - sideInset
  let left: number
  let top: number

  if (Math.max(rightSpace, leftSpace) >= cardWidth + gap) {
    left = rightSpace >= cardWidth + gap ? x + gap : x - gap - cardWidth
    top = y - Math.min(38, cardHeight / 3)
  } else {
    left = x - cardWidth / 2
    const above = y - topInset
    const below = height - bottomInset - y
    top = below >= cardHeight + gap || below >= above ? y + gap : y - gap - cardHeight
  }

  left = clamp(left, sideInset, width - sideInset - cardWidth)
  top = clamp(top, topInset, height - bottomInset - cardHeight)
  const attachX = clamp(x - left, 0, cardWidth)
  const attachY = clamp(y - top, 0, cardHeight)
  const dx = left + attachX - x
  const dy = top + attachY - y

  return {
    '--preview-left': `${left}px`,
    '--preview-top': `${top}px`,
    '--preview-max-width': `${width - sideInset * 2}px`,
    '--preview-max-height': `${height - topInset - bottomInset}px`,
    '--preview-origin': `${attachX}px ${attachY}px`,
    '--preview-star-x': `${x}px`,
    '--preview-star-y': `${y}px`,
    '--preview-line-angle': `${Math.atan2(dy, dx)}rad`,
    '--preview-line-length': `${Math.hypot(dx, dy)}px`,
    '--preview-accent': props.accent ?? '#00ffff',
  }
})
</script>

<template>
  <Transition name="star-preview">
    <div v-if="repository && placement" class="repository-preview" :style="placement">
      <span class="repository-preview__tether" aria-hidden="true"></span>
      <article
        ref="card"
        class="repository-hover-card"
        role="tooltip"
        @pointerenter="$event.pointerType === 'mouse' && emit('enter')"
        @pointerleave="$event.pointerType === 'mouse' && emit('leave')"
      >
        <header class="repository-hover-card__header">
          <span class="repository-hover-card__star" aria-hidden="true"></span>
          <div class="repository-hover-card__identity">
            <p class="repository-hover-card__title">{{ repository.owner }}/{{ repository.name }}</p>
            <p class="repository-hover-card__provenance">
              {{ provenance[repository.origin]
              }}<template v-if="repository.starred"> · Starred</template>
            </p>
          </div>
        </header>
        <p v-if="copy" class="repository-hover-card__copy">{{ copy }}</p>
        <ul v-if="repository.tags.length" class="repository-hover-card__tags" aria-label="Tags">
          <li v-for="(tag, index) in repository.tags.slice(0, 3)" :key="index">{{ tag }}</li>
        </ul>
      </article>
    </div>
  </Transition>
</template>

<style scoped>
.repository-preview {
  position: absolute;
  inset: 0;
  z-index: 4;
  pointer-events: none;
}

.repository-preview__tether {
  position: absolute;
  top: var(--preview-star-y);
  left: var(--preview-star-x);
  width: var(--preview-line-length);
  height: 1px;
  background: color-mix(in srgb, var(--preview-accent) 70%, transparent);
  box-shadow: 0 0 8px color-mix(in srgb, var(--preview-accent) 55%, transparent);
  transform: rotate(var(--preview-line-angle));
  transform-origin: left center;
}

.repository-hover-card {
  position: absolute;
  top: var(--preview-top);
  left: var(--preview-left);
  box-sizing: border-box;
  width: min(21rem, var(--preview-max-width));
  max-height: var(--preview-max-height);
  overflow: hidden;
  padding: clamp(0.75rem, 3vw, 1rem);
  border: 1px solid color-mix(in srgb, var(--preview-accent) 56%, #16243c);
  border-radius: 0.875rem;
  color: #eaf3ff;
  background: linear-gradient(140deg, #162139f5, #080f1ef5);
  box-shadow:
    0 0 24px color-mix(in srgb, var(--preview-accent) 12%, transparent),
    0 12px 30px #030510bf;
  pointer-events: auto;
  transform-origin: var(--preview-origin);
}

.repository-hover-card__header {
  display: flex;
  align-items: flex-start;
  gap: 0.75rem;
}

.repository-hover-card__identity {
  min-width: 0;
}

.repository-hover-card__star {
  display: grid;
  flex: 0 0 2.25rem;
  place-items: center;
  aspect-ratio: 1;
  isolation: isolate;
  border: 1px solid color-mix(in srgb, var(--preview-accent) 44%, transparent);
  border-radius: 0.6rem;
  background: radial-gradient(
    circle,
    color-mix(in srgb, var(--preview-accent) 26%, transparent),
    transparent 70%
  );
}

.repository-hover-card__star::before {
  width: 0.55rem;
  aspect-ratio: 1;
  border-radius: 100%;
  background: radial-gradient(circle at 40% 40%, white 0%, var(--preview-accent) 76%);
  box-shadow: 0 0 12px var(--preview-accent);
  content: '';
}

.repository-hover-card :is(p, ul) {
  margin: 0;
}

.repository-hover-card__title {
  overflow: hidden;
  font-size: 1rem;
  font-weight: 700;
  letter-spacing: -0.015em;
  line-height: 1.25;
  overflow-wrap: anywhere;
}

.repository-hover-card__title,
.repository-hover-card__copy {
  display: -webkit-box;
  -webkit-box-orient: vertical;
}

.repository-hover-card__title {
  -webkit-line-clamp: 2;
}

.repository-hover-card__provenance {
  padding-block-start: 0.2rem;
  color: color-mix(in srgb, var(--preview-accent) 55%, #c0d0e7);
  font-family: var(--atlas-mono, ui-monospace, monospace);
  font-size: 0.68rem;
  line-height: 1.35;
}

.repository-hover-card__copy {
  overflow: hidden;
  padding-block-start: 0.6875rem;
  color: #c3d3ea;
  font-size: 0.875rem;
  line-height: 1.45;
  overflow-wrap: anywhere;
  -webkit-line-clamp: 3;
}

.repository-hover-card__tags {
  display: flex;
  gap: 0.35rem;
  padding: 0.6875rem 0 0;
  list-style: none;
}

.repository-hover-card__tags li {
  min-width: 0;
  overflow: hidden;
  padding: 0.2rem 0.45rem;
  border: 1px solid color-mix(in srgb, var(--preview-accent) 22%, transparent);
  border-radius: 0.35rem;
  color: #d3e2f7;
  background: color-mix(in srgb, var(--preview-accent) 9%, #0c1527);
  font-family: var(--atlas-mono, ui-monospace, monospace);
  font-size: 0.67rem;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.star-preview-enter-active,
.star-preview-enter-active .repository-hover-card {
  transition:
    opacity 170ms ease-out,
    transform 200ms cubic-bezier(0.18, 0.7, 0.26, 1);
}

.star-preview-leave-active,
.star-preview-leave-active .repository-hover-card {
  transition:
    opacity 190ms ease-in,
    transform 210ms ease-in;
}

.star-preview-leave-active .repository-hover-card {
  pointer-events: none;
}

.star-preview-enter-from,
.star-preview-leave-to {
  opacity: 0;
}

.star-preview-enter-from .repository-hover-card,
.star-preview-leave-to .repository-hover-card {
  transform: scale(0.58);
}

@media (prefers-reduced-motion: reduce) {
  .star-preview-enter-active,
  .star-preview-leave-active,
  .star-preview-enter-active .repository-hover-card,
  .star-preview-leave-active .repository-hover-card {
    transition: none;
  }

  .star-preview-enter-from .repository-hover-card,
  .star-preview-leave-to .repository-hover-card {
    transform: none;
  }
}
</style>
