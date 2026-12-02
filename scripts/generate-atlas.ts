import { randomUUID } from 'node:crypto'
import {
  closeSync,
  lstatSync,
  mkdirSync,
  openSync,
  readFileSync,
  realpathSync,
  renameSync,
  rmSync,
  writeFileSync,
} from 'node:fs'
import { basename, dirname, join, relative, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { parseArgs } from 'node:util'
import { parseGeneratedAtlas } from '../src/domain/generatedAtlas.ts'
import { mapNavigationFile } from '../src/domain/mapNavigation.ts'
import { catalogFiles } from '../src/domain/validateCatalog.ts'
import { createAtlasLayout } from '../src/layout/createAtlasLayout.ts'
import {
  baselineSchema,
  canonicalJson,
  catalogFingerprint,
  describeLayoutRefresh,
  layoutFingerprint,
} from './atlas-baseline.ts'
import {
  defaultCatalogDirectory,
  formatCatalogDiagnostic,
  readCatalog,
  readMapNavigation,
} from './catalog-files.ts'

const defaultBaseline = fileURLToPath(new URL('../layout/baseline.json', import.meta.url))
const defaultOutput = fileURLToPath(new URL('../src/generated/atlas.json', import.meta.url))

function errorText(error: unknown): string {
  return error instanceof Error ? error.message : String(error)
}

function isMissing(error: unknown): boolean {
  return error instanceof Error && 'code' in error && error.code === 'ENOENT'
}

function readBaseline(path: string) {
  let source: string
  try {
    source = readFileSync(path, 'utf8')
  } catch (error) {
    if (isMissing(error)) return undefined
    throw new Error(`Could not read layout baseline ${path}: ${errorText(error)}`)
  }
  try {
    return baselineSchema.parse(JSON.parse(source))
  } catch (error) {
    throw new Error(`Invalid layout baseline ${path}: ${errorText(error)}`)
  }
}

// Compare final names under their real parents, including paths through directory symlinks.
function destinationKey(path: string): string {
  const directory = dirname(path)
  let ancestor = directory
  while (true) {
    try {
      const resolved = join(realpathSync(ancestor), relative(ancestor, directory), basename(path))
      return process.platform === 'win32' ? resolved.toLowerCase() : resolved
    } catch (error) {
      const parent = dirname(ancestor)
      if (!isMissing(error) || parent === ancestor) throw error
      ancestor = parent
    }
  }
}

function ensureDistinctPaths(dataDirectory: string, baselinePath: string, outputPath: string) {
  const inputNames = new Set(
    [...catalogFiles, mapNavigationFile].map((name) => destinationKey(join(dataDirectory, name))),
  )
  const baseline = destinationKey(baselinePath)
  const output = destinationKey(outputPath)
  if (baseline === output || inputNames.has(baseline) || inputNames.has(output)) {
    throw new Error(
      'The atlas output and layout baseline must be separate from each other and the authoring files',
    )
  }
}

function ensureFileDestination(path: string) {
  try {
    if (!lstatSync(path).isFile()) throw new Error(`Destination must be a regular file: ${path}`)
  } catch (error) {
    if (!isMissing(error)) throw error
  }
}

function stageFile(path: string, value: string | Buffer, staged: Set<string>) {
  const directory = dirname(path)
  mkdirSync(directory, { recursive: true })
  const temporary = join(directory, `.${basename(path)}.${randomUUID()}.tmp`)
  const file = openSync(temporary, 'wx')
  staged.add(temporary)
  try {
    writeFileSync(file, value)
  } finally {
    closeSync(file)
  }
  return temporary
}

type Destination = { path: string; value: unknown }

function publish(output: Destination, baseline?: Destination) {
  const staged = new Set<string>()
  try {
    const bundleTemp = stageFile(output.path, `${canonicalJson(output.value, 2)}\n`, staged)
    if (!baseline) {
      renameSync(bundleTemp, output.path)
      return
    }

    const baselineTemp = stageFile(baseline.path, `${canonicalJson(baseline.value, 2)}\n`, staged)
    let previous: Buffer | undefined
    try {
      previous = readFileSync(baseline.path)
    } catch (error) {
      if (!isMissing(error)) throw error
    }
    const backup = previous && stageFile(baseline.path, previous, staged)
    renameSync(baselineTemp, baseline.path)

    try {
      renameSync(bundleTemp, output.path)
    } catch (error) {
      try {
        if (backup) renameSync(backup, baseline.path)
        else rmSync(baseline.path, { force: true })
      } catch (rollbackError) {
        if (backup) staged.delete(backup)
        const recovery = backup ? ` Previous baseline saved at ${backup}.` : ''
        throw new Error(
          `Could not publish bundle: ${errorText(error)}. Baseline rollback failed: ${errorText(rollbackError)}.${recovery}`,
        )
      }
      throw error
    }
  } finally {
    for (const temporary of staged) rmSync(temporary, { force: true })
  }
}

function main(): number {
  const { values } = parseArgs({
    options: {
      'refresh-baseline': { type: 'boolean', default: false },
      'data-dir': { type: 'string', default: defaultCatalogDirectory },
      baseline: { type: 'string', default: defaultBaseline },
      output: { type: 'string', default: defaultOutput },
    },
  })
  const dataDirectory = resolve(values['data-dir'])
  const baselinePath = resolve(values.baseline)
  const outputPath = resolve(values.output)
  const refresh = values['refresh-baseline']
  ensureDistinctPaths(dataDirectory, baselinePath, outputPath)
  ensureFileDestination(baselinePath)
  ensureFileDestination(outputPath)

  const result = readCatalog(dataDirectory)
  if (!result.ok) {
    for (const diagnostic of result.diagnostics) {
      console.error(formatCatalogDiagnostic(dataDirectory, diagnostic))
    }
    return 1
  }

  const catalog = result.catalog
  const layoutAlgorithmVersion = catalog.config.layout.algorithmVersion
  const fingerprint = layoutFingerprint(catalog)
  const previous = readBaseline(baselinePath)
  if (!refresh && !previous) {
    throw new Error(`Layout baseline is missing at ${baselinePath}. Run npm run layout:refresh.`)
  }
  if (
    !refresh &&
    previous &&
    (previous.layoutAlgorithmVersion !== layoutAlgorithmVersion ||
      previous.layoutFingerprint !== fingerprint)
  ) {
    throw new Error(
      'Layout baseline is stale. Run npm run layout:refresh and review the movement report.',
    )
  }

  const layout = refresh ? createAtlasLayout(catalog) : previous?.layout
  if (!layout) throw new Error('Expected a layout for the validated catalog')
  const navigation = readMapNavigation(
    dataDirectory,
    new Set(layout.clusters.map(({ categoryId }) => categoryId)),
  )
  const bundle = parseGeneratedAtlas({
    schemaVersion: 1,
    catalogHash: catalogFingerprint(catalog),
    layoutAlgorithmVersion,
    ...catalog,
    layout,
    ...(navigation && { navigation }),
  })
  if (refresh) {
    const baseline = baselineSchema.parse({
      schemaVersion: 1,
      layoutAlgorithmVersion,
      layoutFingerprint: fingerprint,
      layout: bundle.layout,
    })
    publish({ path: outputPath, value: bundle }, { path: baselinePath, value: baseline })
    console.log(describeLayoutRefresh(previous?.layout, bundle.layout))
  } else {
    publish({ path: outputPath, value: bundle })
  }

  console.log(
    `Generated atlas (${bundle.layout.nodes.length} nodes, ${bundle.layout.clusters.length} clusters).`,
  )
  return 0
}

try {
  process.exitCode = main()
} catch (error) {
  console.error(errorText(error))
  process.exitCode = 1
}
