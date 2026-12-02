import { readFileSync } from 'node:fs'
import { relative } from 'node:path'
import { stripVTControlCharacters } from 'node:util'

const report = JSON.parse(readFileSync(process.argv[2], 'utf8'))
const failures = []

for (const suite of report.testResults) {
  const file = relative(process.cwd(), suite.name).replaceAll('\\', '/')
  const failedTests = suite.assertionResults.filter((test) => test.status === 'failed')
  for (const test of failedTests) {
    failures.push({
      file,
      title: test.fullName,
      messages: test.failureMessages,
    })
  }
  if (suite.status === 'failed' && failedTests.length === 0) {
    failures.push({ file, title: 'Test suite', messages: [suite.message] })
  }
}

function markdownCell(value) {
  const text = stripVTControlCharacters(value).trim().replace(/\s+/g, ' ')
  return text
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('|', '&#124;')
}

console.log('## Failed unit tests\n')
if (failures.length) {
  console.log('| Test | Error |\n| --- | --- |')
  for (const { file, title, messages } of failures) {
    const firstLines = messages
      .map((message) => message?.trim().split(/\r?\n/, 1)[0])
      .filter(Boolean)
    const details = [...new Set(firstLines)].join(' · ')
    const error = markdownCell(details.slice(0, 360) || 'See tests.log for details.')
    console.log(`| <code>${markdownCell(file)} > ${markdownCell(title)}</code> | ${error} |`)
  }
  console.log('\nSee the verification artifact for full logs and stack traces.')
} else {
  console.log('Vitest did not report individual failures. See tests.log for runner errors.')
}
