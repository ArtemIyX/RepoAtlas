import {
  defaultCatalogDirectory,
  formatCatalogDiagnostic,
  readCatalog,
  readMapNavigation,
} from './catalog-files.ts'

function validateDirectory(directory: string): number {
  const result = readCatalog(directory)
  if (!result.ok) {
    for (const diagnostic of result.diagnostics)
      console.error(formatCatalogDiagnostic(directory, diagnostic))
    return 1
  }

  const { categories, repositories, relationships } = result.catalog
  try {
    readMapNavigation(
      directory,
      new Set(repositories.map(({ primaryCategoryId }) => primaryCategoryId)),
    )
  } catch (error) {
    console.error(error instanceof Error ? error.message : String(error))
    return 1
  }
  console.log(
    `Catalog valid (categories: ${categories.length}, repositories: ${repositories.length}, relationships: ${relationships.length}).`,
  )
  return 0
}

const [, , directory, ...extra] = process.argv
if (extra.length) {
  console.error('Usage: npm run validate:data -- [data-directory]')
  process.exitCode = 1
} else {
  process.exitCode = validateDirectory(directory ?? defaultCatalogDirectory)
}
