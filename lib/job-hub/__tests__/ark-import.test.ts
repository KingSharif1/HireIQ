import { describe, it, expect } from 'vitest'
import { existsSync, readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import {
  classifyArkStatus,
  needsHuman,
  parseTrackerMarkdown,
  parseApplicationRecord,
  scanPackageDir,
  buildJobHubRecords,
  summarizeImport,
} from '../ark-import'

const ARK = join(process.env.HOME ?? '', 'workspace/ARK/life/job-hunt')
const PACKAGES = join(process.env.HOME ?? '', 'workspace/job-hunt/applications')
const hasRealFiles = existsSync(join(ARK, 'JOB_HUNT_TRACKER.md')) && existsSync(PACKAGES)

describe('classifyArkStatus', () => {
  it('maps submitted to applied', () => {
    expect(classifyArkStatus('**submitted** 2026-10-06 (Wellfound)').status).toBe('applied')
  })
  it('NOT submitted beats submitted', () => {
    expect(classifyArkStatus('prepared, resume attached, NOT yet submitted').status).toBe('applying')
    expect(classifyArkStatus('prepared & verified live, NOT yet submitted').status).toBe('applying')
  })
  it('rejected beats submitted', () => {
    expect(classifyArkStatus('submitted 2026-10-04; rejected 2026-11-06').status).toBe('rejected')
  })
  it('maps blocked/parked to applying + needsHuman', () => {
    const s = classifyArkStatus('prepared, BLOCKED on his answers — needs him')
    expect(s.status).toBe('applying')
    expect(needsHuman('prepared, BLOCKED on his answers — needs him')).toBe(true)
  })
  it('maps queued/backup to bookmarked', () => {
    expect(classifyArkStatus('backup candidate, liveness not verified').status).toBe('bookmarked')
  })
  it('NOT confirmed submitted beats submitted', () => {
    expect(
      classifyArkStatus('PREPARED, browser submission task in flight — NOT confirmed submitted until on-screen confirmation').status,
    ).toBe('applying')
    expect(classifyArkStatus('submitted, unconfirmed — no confirmation email').status).toBe('applying')
  })
  it('role cancelled is bookmarked with a closed flag, not applied or rejected', () => {
    const s = classifyArkStatus('CLOSED 11-09 — role cancelled (employer email)')
    expect(s.status).toBe('bookmarked')
    expect(s.hubFlags).toContain('closed')
  })
  it('flags ghosted without dropping it', () => {
    const s = classifyArkStatus('submitted 2026-09-19, ghosted')
    expect(s.status).toBe('applied')
    expect(s.hubFlags).toContain('ghosted')
  })
  it('flags unknown text for review instead of guessing', () => {
    const s = classifyArkStatus('waiting on recruiter ping')
    expect(s.needsReview).toBe(true)
  })
})

describe('parseTrackerMarkdown', () => {
  it('parses header-driven tables with section dates', () => {
    const md = [
      '## 2026-10-06 — Tuesday application (submitted)',
      '',
      '| Company | Role | Status | Email |',
      '|---------|------|--------|-------|',
      '| SitScape | Junior Software Engineer | **submitted** 2026-10-06 | Wellfound |',
      '| Astraea | QA Engineer | **prepared** — needs sign-in | YC |',
      '',
      '## 2026-10-05 — Monday',
      '',
      '| Company | Role | Remote | Status | Materials |',
      '|---------|------|--------|--------|-----------|',
      '| Mitratech | Software Engineer I | Yes | **submitted** 2026-10-05 | resume |',
    ].join('\n')
    const rows = parseTrackerMarkdown(md)
    expect(rows).toHaveLength(3)
    expect(rows[0]).toMatchObject({ company: 'SitScape', sectionDate: '2026-10-06' })
    expect(rows[2]).toMatchObject({ company: 'Mitratech', sectionDate: '2026-10-05' })
  })
})

describe('parseApplicationRecord', () => {
  it('parses the Prelim-style record bullets', () => {
    const md = [
      '# Application — Prelim, Software Engineer, Product',
      '',
      '- **Date:** 2026-11-08 (Sunday, ~08:28 AM CT)',
      '- **Company:** Prelim (YC S17, digital onboarding)',
      '- **Role:** Software Engineer, Product',
      '- **Source channel:** `startup-board` (YC Jobs)',
      '- **Status:** **SUBMITTED 2026-11-08 ~08:28 AM CT, exactly once**',
      '- **Portal:** https://www.ycombinator.com/companies/prelim/jobs/abc',
      '- **Compensation:** $140K–$160K posted → $150,000 midpoint',
      '- **Day-7 follow-up due:** 2026-11-15 if no response',
    ].join('\n')
    const rec = parseApplicationRecord(md)
    expect(rec).toMatchObject({
      company: 'Prelim (YC S17, digital onboarding)',
      role: 'Software Engineer, Product',
      date: '2026-11-08',
      followUpDue: '2026-11-15',
    })
    expect(rec?.statusText).toContain('SUBMITTED')
  })
  it('returns null without company/role', () => {
    expect(parseApplicationRecord('# nothing here\n')).toBeNull()
  })
})

describe('scanPackageDir', () => {
  it('detects materials in a package dir', () => {
    const pkg = scanPackageDir('2026-11-08-prelim', [
      'Sharif_Ahmed_Resume_Prelim.pdf',
      'Sharif_Ahmed_CoverLetter_Prelim.pdf',
      'build_docs.py',
      'cover-letter.md',
      'resume.md',
    ])
    expect(pkg).toMatchObject({
      date: '2026-11-08',
      slug: 'prelim',
      hasResumeMd: true,
      hasCoverLetterMd: true,
      hasResumePdf: true,
      hasCoverLetterPdf: true,
    })
  })
})

describe('buildJobHubRecords', () => {
  it('merges tracker row + record + package, with applied date', () => {
    const records = buildJobHubRecords({
      trackerRows: [
        {
          company: 'Prelim',
          role: 'Software Engineer, Product',
          statusText: 'submitted',
          sectionDate: '2026-11-08',
          raw: '| Prelim | Software Engineer, Product | submitted |',
        },
      ],
      records: [
        {
          company: 'Prelim',
          role: 'Software Engineer, Product',
          date: '2026-11-08',
          channel: '`startup-board` (YC Jobs)',
          statusText: 'SUBMITTED 2026-11-08 ~08:28 AM CT',
          portal: 'https://www.ycombinator.com/companies/prelim/jobs/abc',
          compensation: '$140K–$160K',
          followUpDue: '2026-11-15',
        },
      ],
      packages: [scanPackageDir('2026-11-08-prelim', ['resume.md', 'cover-letter.md'])],
    })
    expect(records).toHaveLength(1)
    expect(records[0]).toMatchObject({
      company: 'Prelim',
      status: 'applied',
      channel: 'startup-board',
      appliedAt: '2026-11-08',
      followUpAt: '2026-11-15',
      source: 'both',
    })
    expect(records[0].materials.resumeMd).toBe(true)
  })

  it('dedupes repeat tracker rows, keeping the latest, and cleans display names', () => {
    const records = buildJobHubRecords({
      trackerRows: [
        {
          company: 'Mashura LLC',
          role: 'Software Engineer',
          statusText: 'prepared, NOT yet submitted',
          sectionDate: '2026-10-30',
          raw: '| Mashura LLC | Software Engineer | prepared |',
        },
        {
          company: 'Mashura LLC',
          role: 'Software Engineer',
          statusText: 'prepared, BLOCKED — needs him',
          sectionDate: '2026-11-02',
          raw: '| Mashura LLC | Software Engineer | blocked |',
        },
      ],
      records: [
        {
          company: 'Mashura LLC — Inventory Intelligence for healthcare',
          role: 'Software Engineer',
          date: '2026-10-30',
          channel: null,
          statusText: 'prepared, verified live, NOT yet submitted',
          portal: null,
          compensation: null,
          followUpDue: null,
        },
      ],
      packages: [scanPackageDir('2026-10-30-mashura', ['resume.md'])],
    })
    expect(records).toHaveLength(1)
    expect(records[0]).toMatchObject({ company: 'Mashura LLC', status: 'applying', source: 'both' })
    expect(records[0].needsHuman).toBe(true)
    expect(records[0].materials.packageDir).toBe('2026-10-30-mashura')
  })
})

// Integration: runs against the real ARK files when they exist (this machine).
// Skipped elsewhere so the suite stays green in CI without Sharif's workspace.
describe.skipIf(!hasRealFiles)('real ARK import (dry-run)', () => {
  it('parses the tracker and produces a sane hub', () => {
    const trackerMd = readFileSync(join(ARK, 'JOB_HUNT_TRACKER.md'), 'utf8')
    const trackerRows = parseTrackerMarkdown(trackerMd)
    expect(trackerRows.length).toBeGreaterThan(30)

    const recordsDir = join(ARK, 'applications')
    const records = readdirSync(recordsDir)
      .filter((d) => existsSync(join(recordsDir, d, 'APPLICATION.md')))
      .map((d) => parseApplicationRecord(readFileSync(join(recordsDir, d, 'APPLICATION.md'), 'utf8')))
      .filter((r): r is NonNullable<typeof r> => r !== null)
    expect(records.length).toBeGreaterThan(30)

    const packages = readdirSync(PACKAGES)
      .filter((d) => /^\d{4}-\d{2}-\d{2}-/.test(d))
      .map((d) => scanPackageDir(d, readdirSync(join(PACKAGES, d))))
    expect(packages.length).toBeGreaterThan(40)

    const hub = buildJobHubRecords({ trackerRows, records, packages })
    const summary = summarizeImport(hub)

    // Every record has a company and a role, and a mapped status.
    for (const r of hub) {
      expect(r.company.length).toBeGreaterThan(0)
      expect(r.role.length).toBeGreaterThan(0)
      expect(r.status).toMatch(/bookmarked|applying|applied|interviewing|negotiating|offer|rejected|accepted/)
    }
    // The two confirmed November submissions are applied with follow-ups.
    const prelim = hub.find((r) => r.company.startsWith('Prelim'))
    expect(prelim?.status).toBe('applied')
    expect(prelim?.followUpAt).toBe('2026-11-15')
    const recidiviz = hub.find((r) => r.company.startsWith('Recidiviz'))
    expect(recidiviz?.status).toBe('applied')
    expect(recidiviz?.followUpAt).toBe('2026-11-12')
    // Known rejections land rejected.
    expect(hub.find((r) => r.company === 'Ontic')?.status).toBe('rejected')
    // Nothing is silently dropped: every tracker row yields a record.
    expect(hub.length).toBeGreaterThanOrEqual(trackerRows.length)
    // The known bottleneck is visible: several built-but-unconfirmed applications.
    expect(summary.unconfirmed).toBeGreaterThan(0)
  })
})
