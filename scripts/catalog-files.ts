import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import {
  assertMapNavigation,
  mapNavigationFile,
  mapNavigationSchema,
} from '../src/domain/mapNavigation.ts'
import { catalogFiles, validateCatalog } from '../src/domain/validateCatalog.ts'
import type { CatalogDiagnostic, CatalogInput } from '../src/domain/validateCatalog.ts'

export const defaultCatalogDirectory = fileURLToPath(new URL('../data/', import.meta.url))

export function readCatalog(directory: string) {
  const input: CatalogInput = {}
  const diagnostics: CatalogDiagnostic[] = []

  for (const file of catalogFiles) {
    let source: string
    try {
      source = readFileSync(join(directory, file), 'utf8')
    } catch (error) {
      const missing = error instanceof Error && 'code' in error && error.code === 'ENOENT'
      diagnostics.push({
        file,
        path: [],
        message: missing ? 'Required catalog file is missing' : 'Could not read catalog file',
      })
      continue
    }

    try {
      input[file] = JSON.parse(source)
    } catch {
      diagnostics.push({ file, path: [], message: 'Invalid JSON' })
    }
  }

  return validateCatalog(input, diagnostics)
}

export function readMapNavigation(directory: string, regionIds: ReadonlySet<string>) {
  const path = join(directory, mapNavigationFile)
  let source: string
  try {
    source = readFileSync(path, 'utf8')
  } catch (error) {
    if (error instanceof Error && 'code' in error && error.code === 'ENOENT') return undefined
    throw new Error(`${path}: Could not read map navigation`)
  }

  try {
    const navigation = mapNavigationSchema.parse(JSON.parse(source))
    assertMapNavigation(navigation, regionIds)
    return navigation
  } catch (error) {
    throw new Error(`${path}: ${error instanceof Error ? error.message : String(error)}`)
  }
}

export function formatCatalogDiagnostic(directory: string, diagnostic: CatalogDiagnostic): string {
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
