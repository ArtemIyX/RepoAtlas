<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import type { NodeAnchor } from '../atlas/mountAtlasScene'
import type { CatalogRepository } from '../domain/catalog'
import type { RepositoryContent } from '../domain/repositoryContentTypes'
import { repositoryProfile } from '../domain/repositoryProfile'
import RepositoryDetailsDialog from './RepositoryDetailsDialog.vue'

const props = defineProps<{
  repository?: CatalogRepository
  profile?: RepositoryContent
  anchor: NodeAnchor | null
  accent?: string
  pinned?: boolean
  outsideResults?: boolean
}>()
const emit = defineEmits<{ enter: []; leave: []; close: []; reveal: [] }>()

const card = ref<HTMLElement | null>(null)
const cardSize = ref({ width: 336, height: 156 })
const cardMode = computed(() => (props.pinned ? (props.anchor ? 'anchored' : 'docked') : 'preview'))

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

const display = computed(() =>
  props.repository ? repositoryProfile(props.repository, props.profile) : undefined,
)

function clamp(value: number, lower: number, upper: number) {
  return Math.min(Math.max(value, lower), Math.max(lower, upper))
}

const placement = computed(() => {
  const accent = { '--preview-accent': props.accent ?? '#00ffff' }
  const anchor = props.anchor
  if (!anchor) return accent

  const { x, y, width, height } = anchor
  const sideInset = Math.min(20, width / 8)
  const topInset = Math.min(92, height / 5)
  const bottomInset = Math.min(80, height / 5)
  const cardWidth = Math.min(
    props.pinned ? Math.min(640, width * 0.53) : cardSize.value.width,
    width - sideInset * 2,
  )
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
    '--preview-pinned-width': `${cardWidth}px`,
    ...accent,
  }
})
</script>

<template>
  <Transition name="star-preview">
    <div
      v-if="repository && display && (anchor || pinned)"
      class="repository-preview"
      :data-card-mode="cardMode"
      :style="placement"
    >
      <span v-if="anchor" class="repository-preview__tether" aria-hidden="true"></span>
      <article
        ref="card"
        class="repository-hover-card"
        @pointerenter="!pinned && $event.pointerType === 'mouse' && emit('enter')"
        @pointerleave="!pinned && $event.pointerType === 'mouse' && emit('leave')"
      >
        <RepositoryDetailsDialog
          v-if="pinned"
          :key="repository.id"
          :repository="repository"
          :profile="profile"
          :outside-results="outsideResults"
          @close="emit('close')"
          @reveal="emit('reveal')"
        />
        <div v-else role="tooltip">
          <header class="repository-hover-card__header">
            <span class="repository-hover-card__star" aria-hidden="true"></span>
            <div class="repository-hover-card__identity">
              <p class="repository-hover-card__title">{{ display.slug }}</p>
            </div>
          </header>
          <p v-if="display.description" class="repository-hover-card__copy">
            {{ display.description }}
          </p>
          <ul v-if="display.topics.length" class="repository-hover-card__tags" aria-label="Topics">
            <li v-for="topic in display.topics" :key="topic">{{ topic }}</li>
          </ul>
        </div>
      </article>
    </div>
  </Transition>
</template>

<style scoped>
.repository-preview {
  position: absolute;
  inset: 0;
  z-index: 5;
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
  transform-origin: var(--preview-origin, center);
  transition:
    top 180ms ease-out,
    left 180ms ease-out,
    width 200ms ease-out,
    max-height 200ms ease-out,
    transform 200ms ease-out;
}

.repository-preview:not([data-card-mode='preview']) .repository-hover-card {
  --pinned-card-height: var(
    --preview-max-height,
    calc(100dvh - min(92px, 20dvh) - min(80px, 20dvh))
  );
  width: var(--preview-pinned-width, min(40rem, 53dvw));
  max-height: var(--pinned-card-height);
  padding: 0;
}

.repository-preview[data-card-mode='docked'] .repository-hover-card {
  top: 50%;
  left: max(1rem, calc(100% - min(40rem, 53dvw) - 1rem));
  transform: translateY(-50%);
}

@media (max-width: 600px) {
  .repository-preview:not([data-card-mode='preview']) .repository-hover-card {
    --pinned-card-height: min(74dvh, calc(100dvh - 1rem));
    top: 100%;
    left: 0;
    width: 100%;
    border-radius: 0.875rem 0.875rem 0 0;
    transform: translateY(-100%);
  }

  .repository-preview:not([data-card-mode='preview']) .repository-preview__tether {
    display: none;
  }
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

.repository-hover-card
  :is(.repository-hover-card__title, .repository-hover-card__copy, .repository-hover-card__tags) {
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
  flex-wrap: wrap;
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

.star-preview-enter-from[data-card-mode='preview'] .repository-hover-card,
.star-preview-leave-to[data-card-mode='preview'] .repository-hover-card {
  transform: scale(0.58);
}

@media (prefers-reduced-motion: reduce) {
  .repository-hover-card,
  .star-preview-enter-active,
  .star-preview-leave-active,
  .star-preview-enter-active .repository-hover-card,
  .star-preview-leave-active .repository-hover-card {
    transition: none;
  }

  .star-preview-enter-from[data-card-mode='preview'] .repository-hover-card,
  .star-preview-leave-to[data-card-mode='preview'] .repository-hover-card {
    transform: none;
  }
}
</style>
