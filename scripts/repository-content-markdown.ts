import { posix } from 'node:path'
import GithubSlugger from 'github-slugger'
import { toString } from 'mdast-util-to-string'
import rehypeRaw from 'rehype-raw'
import rehypeSanitize, { defaultSchema } from 'rehype-sanitize'
import rehypeStringify from 'rehype-stringify'
import remarkGfm from 'remark-gfm'
import remarkParse from 'remark-parse'
import remarkRehype from 'remark-rehype'
import type { Root as HtmlRoot, Element, ElementContent } from 'hast'
import type { Root as MarkdownRoot } from 'mdast'
import { unified } from 'unified'
import { visit } from 'unist-util-visit'
import { encodeRepositoryPath, githubBlobUrl } from './repository-content-model.ts'

type MarkdownSource = {
  url: string
  path: string
  commit: string
  description: string | null
  defaultBranch?: string
}
const anchorPrefix = 'readme-'
const headings = /^h[1-6]$/
const maxExcerpt = 420
const sourceOnlyTags = new Set([
  'audio',
  'canvas',
  'embed',
  'form',
  'iframe',
  'math',
  'object',
  'svg',
  'video',
])

function hrefForReadme(value: string, source: MarkdownSource, anchors: Map<string, string>) {
  if (!value || /[\\\u0000-\u0020\u007f]/.test(value.trim())) return undefined
  const href = value.trim()
  const permalink = githubBlobUrl(source.url, source.commit, source.path)

  if (href.startsWith('#')) {
    try {
      const fragment = decodeURIComponent(href.slice(1))
      const anchor = anchors.get(fragment)
      return anchor ? `#${anchor}` : `${permalink}#${encodeURIComponent(fragment)}`
    } catch {
      return undefined
    }
  }
  if (/^[a-z][a-z0-9+.-]*:/i.test(href)) {
    try {
      const url = new URL(href)
      if (
        !url.username &&
        !url.password &&
        (url.protocol === 'https:' || url.protocol === 'mailto:')
      ) {
        return url.href
      }
    } catch {
      return undefined
    }
    return undefined
  }
  if (href.startsWith('//')) return undefined

  try {
    const parts = /^(?<path>[^?#]*)(?<query>\?[^#]*)?(?<fragment>#.*)?$/.exec(href)?.groups
    if (!parts) return undefined
    const rawPath = parts.path ?? ''
    const segments = rawPath.split('/').map(decodeURIComponent)
    if (segments.some((part) => /[\/\\\u0000-\u001f]/.test(part))) return undefined
    const requested = rawPath
      ? posix.resolve('/', '/' + posix.dirname(source.path), segments.join('/')).slice(1)
      : source.path
    if (requested === source.path && parts.fragment && !parts.query) {
      return hrefForReadme(parts.fragment, source, anchors)
    }
    const base =
      !requested || rawPath.endsWith('/')
        ? `${source.url}/tree/${source.commit}${requested ? '/' + encodeRepositoryPath(requested) : ''}`
        : githubBlobUrl(source.url, source.commit, requested)
    return new URL(base + (parts.query ?? '') + (parts.fragment ?? '')).href
  } catch {
    return undefined
  }
}

function pinnedImageUrl(href: string, source: MarkdownSource) {
  const repository = new URL(source.url).pathname.slice(1)
  const rawRoot = `https://raw.githubusercontent.com/${repository}/`
  const prefixes = [`${source.url}/blob/${source.commit}/`, rawRoot + source.commit + '/']
  if (source.defaultBranch)
    prefixes.push(rawRoot + encodeRepositoryPath(source.defaultBranch) + '/')
  const prefix = prefixes.find((candidate) => href.startsWith(candidate))
  if (!prefix) return undefined

  try {
    const asset = new URL(href)
    if (asset.search || asset.hash) return undefined
    const path = href.slice(prefix.length).split('/').map(decodeURIComponent)
    if (
      path.some(
        (part) => !part || part === '.' || part === '..' || /[\/\\\u0000-\u001f\u007f]/.test(part),
      )
    ) {
      return undefined
    }
    const filename = path[path.length - 1]
    if (!filename || !/\.(?:png|jpe?g|webp)$/i.test(filename)) return undefined
    return rawRoot + source.commit + '/' + encodeRepositoryPath(path.join('/'))
  } catch {
    return undefined
  }
}

function isDecorativeImage(href: string | undefined, alt: string) {
  if (/\b(?:diagram|chart|benchmark|screenshot|terminal|example image|illustration)\b/i.test(alt)) {
    return false
  }
  if (
    /\b(?:badge|logo|wordmark|banner|sponsor|avatar|coverage|build status|build size|npm (?:package|downloads?|version)|jsdelivr downloads?)\b/i.test(
      alt,
    )
  ) {
    return true
  }
  if (!href?.startsWith('https://')) return false
  const { hostname, pathname } = new URL(href)
  return (
    /(^|\.)(?:shields\.io|badgesize\.io|badge\.fury\.io|coveralls\.io|codecov\.io|opencollective\.com|contrib\.rocks|packagephobia\.com|bundlephobia\.com|securityscorecards\.dev|dependabot\.com)$/i.test(
      hostname,
    ) ||
    /^avatars\d*\.githubusercontent\.com$/i.test(hostname) ||
    (hostname === 'github.com' && /^\/[^/]+\.png$/i.test(pathname)) ||
    /(?:^|[\/_.-])(?:badge|badges|logo|logos|wordmark|banner|sponsor|sponsors|techsponsors|backers|contributors|icon|icons)(?:$|[\/_.-])/i.test(
      pathname,
    )
  )
}

function headingText(node: ElementContent): string {
  if (node.type === 'text') return node.value
  if (node.type !== 'element') return ''
  return node.tagName === 'img'
    ? String(node.properties.alt ?? '')
    : node.children.map(headingText).join('')
}

function rewriteReadme(source: MarkdownSource) {
  return (tree: HtmlRoot) => {
    visit(tree, 'element', (node) => {
      if (
        sourceOnlyTags.has(node.tagName) ||
        (node.tagName === 'input' && node.properties.type !== 'checkbox')
      ) {
        throw new UnsupportedReadmeMarkup()
      }
    })

    const anchors = new Map<string, string>()
    const slugger = new GithubSlugger()
    visit(tree, 'element', (node) => {
      const originalId = typeof node.properties.id === 'string' ? node.properties.id : undefined
      if (headings.test(node.tagName)) {
        const slug = slugger.slug(node.children.map(headingText).join(''))
        if (slug) {
          const id = anchorPrefix + slug
          anchors.set(slug, id)
          if (originalId) anchors.set(originalId, id)
          node.properties.id = id
          return
        }
      }
      if (originalId) {
        const id = anchorPrefix + slugger.slug('generated-' + originalId)
        anchors.set(originalId, id)
        node.properties.id = id
      }
    })

    visit(tree, 'element', (node, _index, parent) => {
      if (node.tagName === 'a') {
        const href = node.properties.href
        node.properties.href =
          typeof href === 'string' ? hrefForReadme(href, source, anchors) : undefined
        for (const property of ['ariaDescribedBy', 'ariaLabelledBy'] as const) {
          const ids = node.properties[property]
          if (Array.isArray(ids)) {
            node.properties[property] = ids.flatMap((id) => anchors.get(String(id)) ?? [])
          }
        }
      }
      if (node.tagName === 'img') {
        const src = node.properties.src
        const alt = typeof node.properties.alt === 'string' ? node.properties.alt.trim() : ''
        const href = typeof src === 'string' ? hrefForReadme(src, source, anchors) : undefined
        const image = href ? pinnedImageUrl(href, source) : undefined
        if (image) {
          node.properties = {
            src: image,
            alt,
            loading: 'lazy',
            decoding: 'async',
            referrerPolicy: 'no-referrer',
          }
          return
        }
        if (!isDecorativeImage(href, alt)) throw new UnsupportedReadmeMarkup()
        const inLink = parent?.type === 'element' && parent.tagName === 'a'
        node.tagName = href && !inLink ? 'a' : 'span'
        node.properties = href && !inLink ? { href } : {}
        node.children = [{ type: 'text', value: alt || 'Image on GitHub' }]
      }
    })
  }
}

const sanitation = {
  ...defaultSchema,
  // All retained IDs have already been scoped to the article by rewriteReadme.
  clobberPrefix: '',
  tagNames: [
    ...(defaultSchema.tagNames ?? []).filter((name) => name !== 'source'),
    'abbr',
    'caption',
    'figcaption',
    'figure',
    'small',
  ],
  strip: [...(defaultSchema.strip ?? []), 'source', 'style', 'template', 'noscript'],
  attributes: {
    ...defaultSchema.attributes,
    img: [
      'alt',
      'src',
      ['loading', 'lazy'],
      ['decoding', 'async'],
      ['referrerPolicy', 'no-referrer'],
    ],
    '*': [
      'abbr',
      'colSpan',
      'dateTime',
      'dir',
      'lang',
      'rowSpan',
      'scope',
      'start',
      'title',
      ['id', /^readme-[^\s]+$/],
    ],
  },
  protocols: { ...defaultSchema.protocols, href: ['https', 'mailto'], src: ['https'] },
} satisfies typeof defaultSchema

function excerpt(tree: MarkdownRoot, description: string | null) {
  const paragraphs: string[] = []
  const descriptionKey = description?.replace(/[\p{P}\s]/gu, '').toLowerCase()
  for (const node of tree.children) {
    if (
      node.type !== 'paragraph' ||
      !node.children.some((child) => child.type === 'text' && /\p{L}/u.test(child.value))
    )
      continue
    const text = toString(node, { includeImageAlt: false, includeHtml: false })
      .replace(/\s+/gu, ' ')
      .trim()
    const key = text.replace(/[\p{P}\s]/gu, '').toLowerCase()
    if (text.length >= 32 && key !== descriptionKey) paragraphs.push(text)
    if (paragraphs.join(' ').length >= maxExcerpt || paragraphs.length === 2) break
  }
  const combined = paragraphs.join(' ')
  if (combined.length <= maxExcerpt) return combined || undefined
  const candidate = combined.slice(0, maxExcerpt)
  const boundary = candidate.lastIndexOf(' ')
  return candidate.slice(0, boundary > maxExcerpt * 0.8 ? boundary : maxExcerpt).trimEnd() + '…'
}

export class UnsupportedReadmeMarkup extends Error {}

export function compileReadme(markdown: string, source: MarkdownSource) {
  const processor = unified()
    .use(remarkParse)
    .use(remarkGfm)
    .use(remarkRehype, { allowDangerousHtml: true })
    .use(rehypeRaw)
    .use(() => rewriteReadme(source))
    .use(rehypeSanitize, sanitation)
    .use(rehypeStringify)
  const tree = processor.parse(markdown)
  const rendered = processor.runSync(tree)
  return { html: processor.stringify(rendered), excerpt: excerpt(tree, source.description) }
}
