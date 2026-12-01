/**
 * Dry-run the ARK → HireIQ job-hub import and write a JSON snapshot.
 *
 * Reads (never writes to) the ARK tracker, ARK application records, and the
 * local package dirs, then writes docs/job-hub-import-report.json.
 *
 * Usage: npx tsx scripts/job-hub-import-report.ts
 */
import { readdirSync, readFileSync, existsSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import {
  parseTrackerMarkdown,
  parseApplicationRecord,
  scanPackageDir,
  buildJobHubRecords,
  summarizeImport,
  type JobHubRecord,
} from '../lib/job-hub/ark-import'

const ARK = join(process.env.HOME ?? '', 'workspace/ARK/life/job-hunt')
const PACKAGES = join(process.env.HOME ?? '', 'workspace/job-hunt/applications')
const OUT = join(import.meta.dirname, '..', 'docs/job-hub-import-report.json')

function main(): void {
  const trackerMd = readFileSync(join(ARK, 'JOB_HUNT_TRACKER.md'), 'utf8')
  const trackerRows = parseTrackerMarkdown(trackerMd)

  const recordsDir = join(ARK, 'applications')
  const records = readdirSync(recordsDir)
    .filter((d) => existsSync(join(recordsDir, d, 'APPLICATION.md')))
    .map((d) => parseApplicationRecord(readFileSync(join(recordsDir, d, 'APPLICATION.md'), 'utf8')))
    .filter((r): r is NonNullable<typeof r> => r !== null)

  const packages = readdirSync(PACKAGES)
    .filter((d) => /^\d{4}-\d{2}-\d{2}-/.test(d))
    .map((d) => scanPackageDir(d, readdirSync(join(PACKAGES, d))))

  const hubRecords: JobHubRecord[] = buildJobHubRecords({ trackerRows, records, packages })
  const summary = summarizeImport(hubRecords)

  const report = {
    generatedAt: new Date().toISOString(),
    sources: {
      trackerRows: trackerRows.length,
      applicationRecords: records.length,
      packageDirs: packages.length,
    },
    summary,
    records: hubRecords,
  }
  writeFileSync(OUT, JSON.stringify(report, null, 2) + '\n')

  console.log(`tracker rows: ${trackerRows.length}`)
  console.log(`application records: ${records.length}`)
  console.log(`package dirs: ${packages.length}`)
  console.log(`hub records: ${hubRecords.length}`)
  console.log(`by status: ${JSON.stringify(summary.byStatus)}`)
  console.log(`unconfirmed (built, never confirmed submitted): ${summary.unconfirmed}`)
  console.log(`needs human: ${summary.needsHuman}, needs review: ${summary.needsReview}`)
  console.log(`follow-ups due: ${summary.followUpsDue.length}`)
  console.log(`missing packages: ${summary.missingPackages.length}`)
  console.log(`report: docs/job-hub-import-report.json`)
}

main()
