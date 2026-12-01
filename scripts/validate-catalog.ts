import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { catalogFiles, validateCatalog } from '../src/domain/validateCatalog.ts'
import type { CatalogDiagnostic, CatalogInput } from '../src/domain/validateCatalog.ts'

function validateDirectory(directory: string): number {
  const input: CatalogInput = {}
  const loadDiagnostics: CatalogDiagnostic[] = []

  for (const file of catalogFiles) {
    let source: string
    try {
      source = readFileSync(join(directory, file), 'utf8')
    } catch (error) {
      const missing = error instanceof Error && 'code' in error && error.code === 'ENOENT'
      loadDiagnostics.push({
        file,
        path: [],
        message: missing ? 'Required catalog file is missing' : 'Could not read catalog file',
      })
      continue
    }

    try {
      input[file] = JSON.parse(source)
    } catch {
      loadDiagnostics.push({ file, path: [], message: 'Invalid JSON' })
    }
  }

  const result = validateCatalog(input, loadDiagnostics)
  if (!result.ok) {
    for (const diagnostic of result.diagnostics)
      console.error(formatDiagnostic(directory, diagnostic))
    return 1
  }

  const { categories, repositories, relationships } = result.catalog
  console.log(
    `Catalog valid (categories: ${categories.length}, repositories: ${repositories.length}, relationships: ${relationships.length}).`,
  )
  return 0
}

function formatDiagnostic(directory: string, diagnostic: CatalogDiagnostic): string {
  const { file, recordId, path, message } = diagnostic
  const field =
    path.reduce<string>((label, part) => {
      if (typeof part === 'number') return `${label}[${part}]`
      return label ? `${label}.${part}` : part
    }, '') || '<file>'
  const record =
    recordId === undefined
      ? ''
      : ` [${/^[a-z0-9][a-z0-9-]*$/.test(recordId) ? recordId : JSON.stringify(recordId)}]`
  return `${join(directory, file)}${record} ${field}: ${message}`
}

const [, , directory, ...extra] = process.argv
if (extra.length) {
  console.error('Usage: npm run validate:data -- [data-directory]')
  process.exitCode = 1
} else {
  process.exitCode = validateDirectory(
    directory ?? fileURLToPath(new URL('../data/', import.meta.url)),
  )
}
