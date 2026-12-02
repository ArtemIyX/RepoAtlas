<script setup lang="ts">
import { onMounted, ref } from 'vue'
import type { RepositoryReadmeAsset } from '../domain/repositoryContent'

defineProps<{ asset: RepositoryReadmeAsset; license?: string }>()
const emit = defineEmits<{ followAnchor: [target: HTMLElement] }>()
const content = ref<HTMLElement | null>(null)

onMounted(() => {
  const article = content.value
  if (!article) return

  for (const table of article.querySelectorAll('table')) {
    const scroller = article.ownerDocument.createElement('div')
    scroller.className = 'repository-readme__table-scroll'
    scroller.tabIndex = 0
    scroller.setAttribute('role', 'region')
    scroller.setAttribute('aria-label', 'README table')
    table.before(scroller)
    scroller.append(table)
  }
  for (const block of article.querySelectorAll('pre')) {
    block.tabIndex = 0
    block.setAttribute('aria-label', 'Code block')
  }
  for (const link of article.querySelectorAll<HTMLAnchorElement>(
    'a[href^="https://"], a[href^="http://"]',
  )) {
    link.target = '_blank'
    link.rel = 'noopener noreferrer'
  }
})

function followAnchor(event: MouseEvent) {
  const article = content.value
  if (!article || !(event.target instanceof Element)) return
  const link = event.target.closest('a[href^="#"]')
  const href = link?.getAttribute('href')
  if (!href || !article.contains(link)) return
  event.preventDefault()
  if (event.button !== 0 || !href.startsWith('#readme-')) return

  let id: string
  try {
    id = decodeURIComponent(href.slice(1))
  } catch {
    return
  }
  const target = article.ownerDocument.getElementById(id)
  if (!target || !article.contains(target)) return
  target.tabIndex = -1
  emit('followAnchor', target)
}
</script>

<template>
  <article class="repository-readme">
    <!-- The static cook sanitizes this fragment after rewriting URLs and namespacing anchors. -->
    <div
      ref="content"
      class="repository-readme__content"
      @click="followAnchor"
      @auxclick="followAnchor"
      v-html="asset.html"
    ></div>
    <footer class="repository-readme__notices">
      <h4>
        License and notices<span v-if="license"> · {{ license }}</span>
      </h4>
      <details v-for="notice in asset.notices" :key="notice.sourceUrl">
        <summary>{{ notice.path }}</summary>
        <a :href="notice.sourceUrl" target="_blank" rel="noopener noreferrer">Read on GitHub</a>
        <pre>{{ notice.text }}</pre>
      </details>
    </footer>
  </article>
</template>

<style scoped>
.repository-readme {
  min-inline-size: 0;
  color: var(--dialog-muted);
  line-height: 1.6;
  overflow-wrap: anywhere;
}

.repository-readme :deep(a) {
  color: var(--dialog-focus);
  text-underline-offset: 3px;
}

.repository-readme :deep(:is([tabindex], a, summary):focus-visible) {
  outline: 2px solid var(--dialog-focus);
  outline-offset: -2px;
}

.repository-readme__content > :deep(:first-child) {
  margin-block-start: 0;
}

.repository-readme__content :deep(:is(h1, h2, h3, h4, h5, h6)) {
  margin-block: 1.4em 0.4em;
  color: var(--dialog-text);
  line-height: 1.25;
}

.repository-readme__content :deep(h1) {
  font-size: 1.5rem;
}

.repository-readme__content :deep(h2) {
  font-size: 1.25rem;
}

.repository-readme__content :deep(:is(h3, h4, h5, h6)) {
  font-size: 1rem;
}

.repository-readme__content :deep(:is(p, ul, ol, blockquote, pre)) {
  margin-block: 0.6em 1em;
}

.repository-readme__content :deep(blockquote) {
  margin-inline: 0;
  padding-inline-start: 12px;
  border-inline-start: 2px solid var(--dialog-border);
  color: var(--dialog-muted);
}

.repository-readme__content :deep(code) {
  font-size: 0.9em;
}

.repository-readme__content :deep(:not(pre) > code) {
  padding: 0.12em 0.27em;
  border-radius: 0.2rem;
  background: var(--dialog-inset);
}

.repository-readme__content :deep(pre),
.repository-readme__notices pre {
  max-inline-size: 100%;
  margin-inline: 0;
  padding: 12px;
  overflow-x: auto;
  border: 1px solid var(--dialog-border);
  border-radius: 0.45rem;
  background: var(--dialog-inset);
  tab-size: 2;
}

.repository-readme__content :deep(.repository-readme__table-scroll) {
  max-inline-size: 100%;
  margin-block: 0.6em 1em;
  overflow-x: auto;
}

.repository-readme__content :deep(table) {
  width: 100%;
  border-collapse: collapse;
}

.repository-readme__content :deep(:is(th, td)) {
  min-inline-size: 6rem;
  padding: 6px 9px;
  border: 1px solid var(--dialog-border);
}

.repository-readme__content :deep(img) {
  max-inline-size: 100%;
  height: auto;
}

.repository-readme__content :deep(hr) {
  border: 0;
  border-block-start: 1px solid var(--dialog-border);
}

.repository-readme__notices {
  margin-block-start: 24px;
  padding-block-start: 12px;
  border-block-start: 1px solid var(--dialog-border);
}

.repository-readme__notices h4 {
  margin: 0 0 6px;
  color: var(--dialog-text);
}

.repository-readme__notices summary {
  padding-block: 8px;
  cursor: pointer;
}

.repository-readme__notices pre {
  white-space: pre-wrap;
}
</style>
