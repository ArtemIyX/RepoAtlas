// @vitest-environment node

import { spawnSync } from 'node:child_process'
import { mkdtempSync, readFileSync, rmdirSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'

import categories from '../../../data/categories.json'
import relationships from '../../../data/relationships.json'
import repositories from '../../../data/repositories.json'
import { createCatalogFixture } from '../../../scripts/catalog-fixtures.ts'
import { catalogFiles } from '../validateCatalog'

const dataDirectory = fileURLToPath(new URL('../../../data/', import.meta.url))
const script = fileURLToPath(new URL('../../../scripts/validate-catalog.ts', import.meta.url))
const fixture = createCatalogFixture({ profile: 'small' })
const [relationship] = fixture['relationships.json']
const [firstRepository, secondRepository, ...otherRepositories] = fixture['repositories.json']

if (!relationship || !firstRepository || !secondRepository) {
  throw new Error('Expected catalog fixture records')
}

let directory: string

beforeEach(() => {
  directory = mkdtempSync(join(tmpdir(), 'repoatlas-validate-'))
  for (const file of catalogFiles)
    writeFileSync(join(directory, file), JSON.stringify(fixture[file]))
})

afterEach(() => {
  for (const file of catalogFiles) rmSync(join(directory, file), { force: true })
  rmdirSync(directory)
})

function runCli(...args: string[]) {
  return spawnSync(process.execPath, [script, ...args], { cwd: directory, encoding: 'utf8' })
}

function snapshot(location: string) {
  return catalogFiles.map((file) => readFileSync(join(location, file)))
}

describe('validate:data CLI', () => {
  it('validates the committed data by default from another working directory', () => {
    const before = snapshot(dataDirectory)
    const result = runCli()

    expect(result.status).toBe(0)
    expect(result.stdout).toContain(
      `categories: ${categories.length}, repositories: ${repositories.length}, relationships: ${relationships.length}`,
    )
    expect(result.stderr).toBe('')
    expect(snapshot(dataDirectory)).toEqual(before)
  })

  it('validates a supplied data directory and keeps its noncanonical JSON byte-for-byte intact', () => {
    writeFileSync(
      join(directory, 'repositories.json'),
      JSON.stringify([
        { ...firstRepository, url: `${firstRepository.url}/`, tags: [' C++ ', 'c++'] },
        secondRepository,
        ...otherRepositories,
      ]),
    )
    const before = snapshot(directory)
    const result = runCli('.')

    expect(result.status).toBe(0)
    expect(snapshot(directory)).toEqual(before)
  })

  it('reports missing files, malformed JSON, and a schema error in one run', () => {
    rmSync(join(directory, 'atlas.config.json'))
    writeFileSync(join(directory, 'categories.json'), 'invalid { JSON')
    writeFileSync(
      join(directory, 'relationships.json'),
      JSON.stringify([{ ...relationship, weight: -1, unexpected: true }]),
    )
    const result = runCli(directory)

    expect(result.status).toBe(1)
    expect(result.stdout).toBe('')
    expect(result.stderr).toContain('atlas.config.json <file>: Required catalog file is missing')
    expect(result.stderr).toContain('categories.json <file>: Invalid JSON')
    expect(result.stderr).toContain(`relationships.json [${relationship.id}] [0].weight:`)
    expect(result.stderr).toContain(`relationships.json [${relationship.id}] [0]:`)
    expect(result.stderr).toContain('unexpected')
  })

  it('fails with record and field diagnostics for semantic errors and preserves source bytes', () => {
    writeFileSync(
      join(directory, 'repositories.json'),
      JSON.stringify([
        firstRepository,
        { ...secondRepository, id: firstRepository.id, url: 'https://example.org/owner/repo' },
      ]),
    )
    writeFileSync(
      join(directory, 'relationships.json'),
      JSON.stringify([
        { ...relationship, source: firstRepository.id, target: 'missing-repository' },
      ]),
    )
    const before = snapshot(directory)
    const result = runCli(directory)

    expect(result.status).toBe(1)
    expect(result.stdout).toBe('')
    expect(result.stderr).toContain(
      `repositories.json [${firstRepository.id}] [1].id: Duplicate ID`,
    )
    expect(result.stderr).toContain(`repositories.json [${firstRepository.id}] [1].url:`)
    expect(result.stderr).toContain(`relationships.json [${relationship.id}] [0].target:`)
    expect(snapshot(directory)).toEqual(before)
  })
})
