// @vitest-environment node

import { spawnSync } from 'node:child_process'
import {
  mkdirSync,
  mkdtempSync,
  readFileSync,
  readdirSync,
  rmdirSync,
  rmSync,
  writeFileSync,
} from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'

import { baselineSchema } from '../../../scripts/atlas-baseline.ts'
import { parseGeneratedAtlas } from '../generatedAtlas.ts'
import type { AtlasConfig, Category, Relationship, Repository } from '../types.ts'
import { catalogFiles } from '../validateCatalog.ts'

const script = fileURLToPath(new URL('../../../scripts/generate-atlas.ts', import.meta.url))
const baselineName = 'baseline.json'
const bundleName = 'atlas.json'

const config: AtlasConfig = {
  schemaVersion: 1,
  title: 'Generation fixture',
  subtitle: '',
  theme: 'dark',
  layout: { algorithmVersion: 1, seed: 724, nodeSpacing: 40, clusterSpacing: 75, ticks: 80 },
}
const categories: Category[] = [
  { id: 'tooling', name: 'Tooling', color: '#1177BB', order: 0 },
  { id: 'frameworks', name: 'Frameworks', color: '#33AA77', order: 1 },
]

function repository(id: string, primaryCategoryId = 'frameworks'): Repository {
  return {
    id,
    owner: 'fixture',
    name: id,
    url: `https://github.com/fixture/${id}`,
    primaryCategoryId,
    secondaryCategoryIds: [],
    description: id,
    purpose: 'Distinguish metadata from layout inputs',
    tags: [],
    aliases: [],
    origin: 'external',
    starred: false,
    featured: false,
    archived: false,
  }
}

const repositories = [repository('alpha'), repository('beta', 'tooling')]
const relationships: Relationship[] = [
  { id: 'alpha-beta', source: 'alpha', target: 'beta', type: 'related-to' },
]
let directory: string

function writeJson(file: string, value: unknown) {
  writeFileSync(join(directory, file), `${JSON.stringify(value, null, 2)}\n`)
}

function bytes(file: string): string {
  return readFileSync(join(directory, file), 'utf8')
}

function run(...args: string[]) {
  return spawnSync(
    process.execPath,
    [script, '--data-dir', '.', '--baseline', baselineName, '--output', bundleName, ...args],
    { cwd: directory, encoding: 'utf8' },
  )
}

function runWithOutput(output: string, ...args: string[]) {
  return spawnSync(
    process.execPath,
    [script, '--data-dir', '.', '--baseline', baselineName, '--output', output, ...args],
    { cwd: directory, encoding: 'utf8' },
  )
}

function refresh() {
  const result = run('--refresh-baseline')
  expect(result.stderr).toBe('')
  expect(result.status).toBe(0)
  return result
}

function outputs() {
  return [bytes(baselineName), bytes(bundleName)]
}

function bundle() {
  return parseGeneratedAtlas(JSON.parse(bytes(bundleName)))
}

beforeEach(() => {
  directory = mkdtempSync(join(tmpdir(), 'repoatlas-generator-'))
  writeJson('atlas.config.json', config)
  writeJson('categories.json', categories)
  writeJson('repositories.json', repositories)
  writeJson('relationships.json', relationships)
})

afterEach(() => {
  for (const file of [...catalogFiles, baselineName, bundleName]) {
    rmSync(join(directory, file), { force: true })
  }
  rmdirSync(directory)
})

describe('atlas generation CLI', () => {
  it('requires an explicit refresh to initialize the baseline, and writes deterministic output', () => {
    const source = catalogFiles.map(bytes)
    writeFileSync(join(directory, bundleName), 'last good bundle\n')

    const missing = run()
    expect(missing.status).toBe(1)
    expect(missing.stderr).toContain('Layout baseline is missing')
    expect(bytes(bundleName)).toBe('last good bundle\n')

    const first = refresh()
    expect(first.stdout).toContain('2 nodes, 2 clusters')
    expect(first.stdout).toContain('Estimated global translation')
    const accepted = outputs()
    const parsed = bundle()
    expect(parsed.schemaVersion).toBe(1)
    expect(parsed.layoutAlgorithmVersion).toBe(1)
    expect(parsed.layout.nodes.map(({ id }) => id)).toEqual(['alpha', 'beta'])

    expect(run().status).toBe(0)
    expect(outputs()).toEqual(accepted)
    refresh()
    expect(outputs()).toEqual(accepted)
    expect(catalogFiles.map(bytes)).toEqual(source)
    expect(readdirSync(directory).sort()).toEqual(
      [...catalogFiles, baselineName, bundleName].sort(),
    )
  })

  it('publishes metadata edits while reusing baseline bytes and coordinates', () => {
    refresh()
    const baseline = bytes(baselineName)
    const previous = bundle()

    const reordered = repositories
      .map((item) =>
        item.id === 'alpha'
          ? { ...item, description: 'Updated description', notes: 'New notes', tags: [' Updated '] }
          : item,
      )
      .reverse()
    writeJson('repositories.json', reordered)

    expect(run().status).toBe(0)
    expect(bytes(baselineName)).toBe(baseline)
    const current = bundle()
    expect(current.catalogHash).not.toBe(previous.catalogHash)
    expect(current.layout).toEqual(previous.layout)
    expect(current.repositories.map(({ id }) => id)).toEqual(['beta', 'alpha'])
    expect(current.repositories[1]).toMatchObject({
      description: 'Updated description',
      tags: ['Updated'],
    })
  })

  it('requires structural reflow, reports movement, and preserves files on stale generation', () => {
    refresh()
    const previous = outputs()
    writeJson('repositories.json', [...repositories, repository('gamma')])

    const stale = run()
    expect(stale.status).toBe(1)
    expect(stale.stderr).toContain('Layout baseline is stale')
    expect(stale.stderr).toContain('layout:refresh')
    expect(outputs()).toEqual(previous)

    const result = refresh()
    expect(result.stdout).toContain('Estimated global translation')
    expect(result.stdout).toMatch(/Nodes: \d+ moved, 1 added, 0 removed; median [\d.]+, max [\d.]+/)
    expect(result.stdout).toContain('Clusters:')
    expect(bundle().layout.nodes.map(({ id }) => id)).toEqual(['alpha', 'beta', 'gamma'])
    expect(outputs()).not.toEqual(previous)
  })

  it('preserves the accepted baseline and bundle for invalid authoring data, even on refresh', () => {
    refresh()
    const accepted = outputs()
    writeJson('repositories.json', [{ ...repositories[0], url: 'https://other.invalid/example' }])
    const invalid = run('--refresh-baseline')
    expect(invalid.status).toBe(1)
    expect(invalid.stderr).toContain('repositories.json [alpha] [0].url:')
    expect(outputs()).toEqual(accepted)
  })

  it('rejects invalid baseline JSON and invalid layout semantics without replacing a valid bundle', () => {
    refresh()
    const accepted = bytes(bundleName)
    writeFileSync(join(directory, baselineName), '{invalid')
    const invalid = run()
    expect(invalid.status).toBe(1)
    expect(invalid.stderr).toContain('Invalid layout baseline')
    expect(bytes(baselineName)).toBe('{invalid')
    expect(bytes(bundleName)).toBe(accepted)

    refreshAfterRemovingInvalidBaseline()
    const layout = baselineSchema.parse(JSON.parse(bytes(baselineName)))
    layout.layout.nodes.pop()
    writeJson(baselineName, layout)
    const missingNode = run()
    expect(missingNode.status).toBe(1)
    expect(missingNode.stderr).toMatch(/layout|node|repository/i)
    expect(baselineSchema.parse(JSON.parse(bytes(baselineName))).layout.nodes).toHaveLength(1)
    expect(bytes(bundleName)).toBe(accepted)
  })

  it('protects authoring files and the baseline from bad output destinations', () => {
    refresh()
    const accepted = outputs()
    const original = bytes('repositories.json')
    for (const output of ['repositories.json', baselineName]) {
      const badName = runWithOutput(output, '--refresh-baseline')
      expect(badName.status).toBe(1)
      expect(badName.stderr).toContain('must be separate')
    }
    expect(bytes('repositories.json')).toBe(original)
    expect(outputs()).toEqual(accepted)
  })

  it('checks both destinations before advancing a baseline', () => {
    refresh()
    const previous = outputs()
    writeJson('repositories.json', [...repositories, repository('gamma')])
    const blocked = join(directory, 'directory-output')
    mkdirSync(blocked)
    try {
      const result = runWithOutput('directory-output', '--refresh-baseline')
      expect(result.status).toBe(1)
      expect(result.stderr).toContain('Destination must be a regular file')
      expect(outputs()).toEqual(previous)
    } finally {
      rmdirSync(blocked)
    }
  })

  it('rejects malformed or unsafe embedded data at the generated-bundle boundary', () => {
    refresh()
    const generated = bundle()
    const example = generated.repositories[0]!
    expect(() =>
      parseGeneratedAtlas({
        ...generated,
        layoutAlgorithmVersion: generated.layoutAlgorithmVersion + 1,
      }),
    ).toThrow(/algorithm version/i)
    expect(() =>
      parseGeneratedAtlas({
        ...generated,
        repositories: [{ ...example, url: `${example.url}\n` }, ...generated.repositories.slice(1)],
      }),
    ).toThrow(/url/i)
  })
})

function refreshAfterRemovingInvalidBaseline() {
  rmSync(join(directory, baselineName))
  refresh()
}
