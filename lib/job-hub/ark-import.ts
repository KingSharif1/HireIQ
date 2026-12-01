/**
 * ARK → HireIQ job-hub import (Slice 1: parse + classify, dry-run only).
 *
 * Pure functions — no Supabase, no filesystem, no network. Callers pass in
 * file contents / directory listings; this module turns them into canonical
 * JobHubRecords shaped like HireIQ's Job + Application rows, plus a summary
 * report. Nothing here writes to a database.
 *
 * Sources:
 * - ARK tracker: ~/workspace/ARK/life/job-hunt/JOB_HUNT_TRACKER.md
 *   (markdown tables under `## YYYY-MM-DD` section headers)
 * - ARK application records: ~/workspace/ARK/life/job-hunt/applications/<slug>/APPLICATION.md
 *   (`- **Key:** value` bullets: Date, Company, Role, Source channel, Status,
 *   Portal, Compensation, Day-7 follow-up due)
 * - Local packages: ~/workspace/job-hunt/applications/<YYYY-MM-DD>-<slug>/
 *   (resume.md / cover-letter.md / PDFs / build_docs.py)
 */

export type HireIQStatus =
  | 'bookmarked'
  | 'applying'
  | 'applied'
  | 'interviewing'
  | 'negotiating'
  | 'offer'
  | 'rejected'
  | 'accepted'

export interface StatusClassification {
  status: HireIQStatus
  /** Why this mapping was chosen (keyword or rule name). */
  reason: string
  /** True when a human should confirm before import. */
  needsReview: boolean
  /** ARK-side facts HireIQ has no status for (e.g. ghosted, outreach). */
  hubFlags: string[]
}

export interface TrackerRow {
  company: string
  role: string
  /** Raw ARK status cell text. */
  statusText: string
  /** Section header date (YYYY-MM-DD) or null for undated tables. */
  sectionDate: string | null
  /** Raw row text, kept for debugging. */
  raw: string
}

export interface ApplicationRecord {
  company: string
  role: string
  date: string | null
  channel: string | null
  statusText: string
  portal: string | null
  compensation: string | null
  followUpDue: string | null
}

export interface PackageInfo {
  dir: string
  date: string | null
  slug: string
  hasResumeMd: boolean
  hasCoverLetterMd: boolean
  hasResumePdf: boolean
  hasCoverLetterPdf: boolean
}

export interface JobHubRecord {
  company: string
  role: string
  /** HireIQ status after mapping. */
  status: HireIQStatus
  /** ARK status text the mapping came from. */
  arkStatus: string
  /** Channel: referral | direct | startup-board | staffing | aggregator | x-signal | outreach. */
  channel: string | null
  applyUrl: string | null
  appliedAt: string | null
  followUpAt: string | null
  compensation: string | null
  /** True when the record is blocked on Sharif (answer, sign-in, code, upload tap). */
  needsHuman: boolean
  needsReview: boolean
  hubFlags: string[]
  materials: {
    resumeMd: boolean
    coverLetterMd: boolean
    resumePdf: boolean
    coverLetterPdf: boolean
    packageDir: string | null
  }
  source: 'tracker' | 'application-record' | 'both'
}

export interface ImportSummary {
  totalRecords: number
  byStatus: Record<string, number>
  /** Built + tailored but never confirmed submitted. */
  unconfirmed: number
  /** Blocked on Sharif. */
  needsHuman: number
  /** Mapping needs a human look. */
  needsReview: number
  /** Follow-ups with a due date. */
  followUpsDue: { company: string; role: string; due: string }[]
  /** Records with no package dir found. */
  missingPackages: { company: string; role: string }[]
  /** Rows that could not be classified cleanly. */
  unmapped: { company: string; role: string; statusText: string }[]
}

const DATE_RE = /\b(20\d{2}-\d{2}-\d{2})\b/

/**
 * Map free-text ARK status to a HireIQ status. Order matters: a row can say
 * "submitted … then rejected", so rejection wins; "prepared" beats "submitted"
 * when the text says NOT submitted.
 */
export function classifyArkStatus(statusText: string): StatusClassification {
  const t = statusText.toLowerCase()
  const flags: string[] = []

  if (/\bghosted\b/.test(t)) flags.push('ghosted')
  if (/\boutreach\b/.test(t)) flags.push('outreach')

  if (/\brejected\b/.test(t)) {
    return { status: 'rejected', reason: 'keyword: rejected', needsReview: false, hubFlags: flags }
  }
  if (/\boffer\b/.test(t) && !/\bno offer\b/.test(t)) {
    return { status: 'offer', reason: 'keyword: offer', needsReview: false, hubFlags: flags }
  }
  if (/\binterview\b/.test(t) || /\brecruiter_screen\b/.test(t)) {
    return { status: 'interviewing', reason: 'keyword: interview/recruiter_screen', needsReview: false, hubFlags: flags }
  }
  // "NOT yet submitted" / "NOT submitted" must beat a bare "submitted".
  // So must "NOT confirmed submitted" / "unconfirmed" — the record says the
  // browser task is still in flight and no on-screen confirmation exists.
  if (
    /\bnot (yet )?submitted\b/.test(t) ||
    /\bnot submitted\b/.test(t) ||
    /\bnot confirmed submitted\b/.test(t) ||
    /\bunconfirmed\b/.test(t) ||
    /\bin flight\b/.test(t)
  ) {
    return {
      status: 'applying',
      reason: 'keyword: not (yet) submitted / not confirmed / in flight',
      needsReview: false,
      hubFlags: flags,
    }
  }
  if (/\bsubmitted\b/.test(t)) {
    return { status: 'applied', reason: 'keyword: submitted', needsReview: false, hubFlags: flags }
  }
  // Seed-table rows say plain "applied" with no "submitted" keyword.
  if (/\bnot applied\b/.test(t)) {
    return { status: 'applying', reason: 'keyword: not applied', needsReview: false, hubFlags: flags }
  }
  if (/\bapplied\b/.test(t)) {
    return { status: 'applied', reason: 'keyword: applied', needsReview: false, hubFlags: flags }
  }
  if (
    /\bprepared\b/.test(t) ||
    /\bblocked\b/.test(t) ||
    /\bparked\b/.test(t) ||
    /\bneeds (him|his|human)\b/.test(t) ||
    /\bawaiting\b/.test(t)
  ) {
    return { status: 'applying', reason: 'keyword: prepared/blocked/parked/awaiting', needsReview: false, hubFlags: flags }
  }
  if (/\bskipped\b/.test(t)) {
    return { status: 'bookmarked', reason: 'keyword: skipped → bookmarked (not imported as application)', needsReview: true, hubFlags: [...flags, 'skipped'] }
  }
  // Role cancelled by the employer (e.g. Veolia 2026-11-09): the application
  // is dead but it is not a rejection of him. Keep the fact, don't call it applied.
  if (/\brole cancelled\b/.test(t) || /\bposting (closed|filled)\b/.test(t)) {
    return { status: 'bookmarked', reason: 'keyword: role cancelled / posting closed', needsReview: false, hubFlags: [...flags, 'closed'] }
  }
  if (/\bqueued\b/.test(t) || /\bbackup\b/.test(t) || /\bwatch\b/.test(t)) {
    return { status: 'bookmarked', reason: 'keyword: queued/backup/watch', needsReview: false, hubFlags: flags }
  }
  return {
    status: 'applying',
    reason: 'no keyword matched',
    needsReview: true,
    hubFlags: flags,
  }
}

/** True when the ARK status text says the application is waiting on Sharif. */
export function needsHuman(statusText: string): boolean {
  const t = statusText.toLowerCase()
  return (
    /\bneeds (him|his|human)\b/.test(t) ||
    /\bblocked\b/.test(t) ||
    /\bparked\b/.test(t) ||
    /\bawaiting\b/.test(t) ||
    /\bonly he can\b/.test(t) ||
    /\bhis (sign-in|attach|tap|click|answers?|code)\b/.test(t)
  )
}

function splitRow(line: string): string[] {
  return line
    .trim()
    .replace(/^\||\|$/g, '')
    .split('|')
    .map((c) => c.trim())
}

/**
 * Parse every markdown table row in the ARK tracker. The header row of each
 * table decides which column is Company / Role / Status (tables vary).
 * `## YYYY-MM-DD` section headers become the row's section date.
 */
export function parseTrackerMarkdown(md: string): TrackerRow[] {
  const rows: TrackerRow[] = []
  let sectionDate: string | null = null
  let header: string[] | null = null

  for (const line of md.split('\n')) {
    const headerMatch = line.match(/^##\s+(20\d{2}-\d{2}-\d{2})\b/)
    if (headerMatch) {
      sectionDate = headerMatch[1]
      header = null
      continue
    }
    if (!line.trim().startsWith('|')) {
      // A non-table line ends the current table's header context.
      if (line.trim() !== '') header = null
      continue
    }
    const cells = splitRow(line)
    if (cells.length < 2) continue
    if (cells.every((c) => /^:?-+:?$/.test(c))) continue // separator row
    const lower = cells.map((c) => c.toLowerCase())
    if (lower.includes('company') && lower.some((c) => c.includes('status'))) {
      header = lower
      continue
    }
    if (!header) continue // data row without a header we understand
    const companyIdx = header.findIndex((h) => h === 'company')
    const roleIdx = header.findIndex((h) => h === 'role')
    const statusIdx = header.findIndex((h) => h === 'status')
    if (companyIdx < 0 || statusIdx < 0) continue
    const company = cells[companyIdx] ?? ''
    const role = roleIdx >= 0 ? (cells[roleIdx] ?? '') : ''
    const statusText = cells[statusIdx] ?? ''
    if (!company || company.toLowerCase() === 'company') continue
    rows.push({ company, role, statusText, sectionDate, raw: line.trim() })
  }
  return rows
}

function bulletValue(md: string, key: string): string | null {
  const re = new RegExp(`^- \\*\\*${key}:\\*\\*\\s*(.+)$`, 'im')
  const m = md.match(re)
  return m ? m[1].trim() : null
}

/** Parse one ARK `APPLICATION.md` record (the `- **Key:** value` bullets). */
export function parseApplicationRecord(md: string): ApplicationRecord | null {
  const company = bulletValue(md, 'Company')
  const role = bulletValue(md, 'Role')
  if (!company || !role) return null
  const dateRaw = bulletValue(md, 'Date')
  const statusText = bulletValue(md, 'Status') ?? ''
  const followUpRaw = bulletValue(md, 'Day-7 follow-up due')
  return {
    company,
    role,
    date: dateRaw ? (dateRaw.match(DATE_RE)?.[1] ?? null) : null,
    channel: bulletValue(md, 'Source channel'),
    statusText,
    portal: bulletValue(md, 'Portal'),
    compensation: bulletValue(md, 'Compensation'),
    followUpDue: followUpRaw ? (followUpRaw.match(DATE_RE)?.[1] ?? null) : null,
  }
}

/** Describe one local package dir (`<YYYY-MM-DD>-<slug>`) from its file list. */
export function scanPackageDir(dir: string, files: string[]): PackageInfo {
  const m = dir.match(/^(20\d{2}-\d{2}-\d{2})-(.+)$/)
  const lower = files.map((f) => f.toLowerCase())
  return {
    dir,
    date: m ? m[1] : null,
    slug: m ? m[2] : dir,
    hasResumeMd: lower.includes('resume.md'),
    hasCoverLetterMd: lower.includes('cover-letter.md'),
    hasResumePdf: lower.some((f) => f.startsWith('sharif_ahmed_resume') && f.endsWith('.pdf')),
    hasCoverLetterPdf: lower.some((f) => f.startsWith('sharif_ahmed_coverletter') && f.endsWith('.pdf')),
  }
}

/** Display name: strip ARK record descriptions, parentheticals, and markdown. */
export function displayCompany(name: string): string {
  return name
    .replace(/\*\*/g, '')
    .split(' — ')[0]
    .split(' - ')[0]
    .split('→')[0]
    .split(' (')[0]
    .replace(/\s*\(.*\)\s*$/, '')
    .trim()
}

function normalizeCompany(name: string): string {
  // ARK records carry parentheticals ("Prelim (YC S17, …)") and em-dash
  // descriptions ("Recidiviz — nonprofit building…") that tracker rows don't.
  // Legal suffixes differ between sources ("Black Canyon Consulting" vs
  // "Black Canyon Consulting, LLC") — strip them for matching.
  return displayCompany(name)
    .replace(/,?\s+(llc|inc\.?|corp\.?|ltd\.?)$/, '')
    .trim()
    .toLowerCase()
}

function slugMatches(company: string, slug: string): boolean {
  const c = company.toLowerCase().replace(/[^a-z0-9]+/g, '')
  const s = slug.toLowerCase().replace(/[^a-z0-9]+/g, '')
  if (!c || !s) return false
  // "prelim" vs "prelim", "recidiviz" vs "recidiviz", "southernscripts" vs "southernscripts"
  return s.includes(c) || c.includes(s) || s.startsWith(c.slice(0, 6))
}

/**
 * Merge tracker rows + application records + package dirs into canonical records.
 * Matching: application records by company (case-insensitive); package dirs by
 * section/record date + slug similarity. Tracker rows are the spine — a record
 * with no tracker row is still emitted (source: 'application-record').
 */
export function buildJobHubRecords(input: {
  trackerRows: TrackerRow[]
  records: ApplicationRecord[]
  packages: PackageInfo[]
}): JobHubRecord[] {
  const { records, packages } = input
  // The tracker mentions the same company in several dated sections (status
  // recaps, parked piles). Keep only the latest row per company+role.
  const seen = new Map<string, TrackerRow>()
  for (const row of input.trackerRows) {
    seen.set(`${normalizeCompany(row.company)}|${row.role.trim().toLowerCase()}`, row)
  }
  const trackerRows = [...seen.values()]
  const usedRecords = new Set<number>()
  const usedPackages = new Set<number>()

  const findRecord = (company: string): { rec: ApplicationRecord; idx: number } | null => {
    const idx = records.findIndex(
      (r, i) => !usedRecords.has(i) && normalizeCompany(r.company) === normalizeCompany(company),
    )
    return idx >= 0 ? { rec: records[idx], idx } : null
  }
  const findPackage = (company: string, date: string | null): { pkg: PackageInfo; idx: number } | null => {
    const idx = packages.findIndex((p, i) => {
      if (usedPackages.has(i)) return false
      if (date && p.date === date && slugMatches(company, p.slug)) return true
      if (!date && slugMatches(company, p.slug)) return true
      return false
    })
    return idx >= 0 ? { pkg: packages[idx], idx } : null
  }

  const toRecord = (
    company: string,
    role: string,
    statusText: string,
    source: JobHubRecord['source'],
    rec: ApplicationRecord | null,
    pkg: PackageInfo | null,
    sectionDate: string | null,
  ): JobHubRecord => {
    const cls = classifyArkStatus(statusText)
    const clean = statusText.replace(/\*/g, '')
    const appliedAt =
      clean.match(/submitted\s+(20\d{2}-\d{2}-\d{2})/i)?.[1] ??
      rec?.date ??
      sectionDate
    const channelRaw = rec?.channel ?? null
    const channel = channelRaw
      ? (channelRaw.match(/`(referral|direct|startup-board|staffing|aggregator|x-signal|outreach)`/)?.[1] ?? null)
      : null
    return {
      company: displayCompany(company),
      role,
      status: cls.status,
      arkStatus: statusText,
      channel,
      applyUrl: rec?.portal ?? null,
      appliedAt: cls.status === 'applied' ? (appliedAt ?? null) : null,
      followUpAt: rec?.followUpDue ?? null,
      compensation: rec?.compensation ?? null,
      needsHuman: needsHuman(statusText),
      needsReview: cls.needsReview,
      hubFlags: cls.hubFlags,
      materials: {
        resumeMd: pkg?.hasResumeMd ?? false,
        coverLetterMd: pkg?.hasCoverLetterMd ?? false,
        resumePdf: pkg?.hasResumePdf ?? false,
        coverLetterPdf: pkg?.hasCoverLetterPdf ?? false,
        packageDir: pkg?.dir ?? null,
      },
      source,
    }
  }

  // Status text comes from the freshest source: the later-dated of the tracker
  // row vs the application record wins; on a tie the record wins (richer —
  // it carries the confirmation evidence). needsHuman is evaluated on the
  // winning text only, so a later "BLOCKED" row is never masked by an older
  // "prepared" record.
  const pickStatusText = (
    rowText: string,
    rowDate: string | null,
    recText: string | null,
    recDate: string | null,
  ): string => {
    if (!recText) return rowText
    if (rowDate && recDate) return rowDate >= recDate ? rowText : recText
    if (rowDate && !recDate) return rowText
    return recText
  }

  const out: JobHubRecord[] = []
  for (const row of trackerRows) {
    const foundRec = findRecord(row.company)
    const foundPkg = findPackage(row.company, foundRec?.rec.date ?? row.sectionDate)
    if (foundRec) usedRecords.add(foundRec.idx)
    if (foundPkg) usedPackages.add(foundPkg.idx)
    out.push(
      toRecord(
        row.company,
        row.role,
        pickStatusText(
          row.statusText,
          row.sectionDate,
          foundRec?.rec.statusText ?? null,
          foundRec?.rec.date ?? null,
        ),
        foundRec ? 'both' : 'tracker',
        foundRec?.rec ?? null,
        foundPkg?.pkg ?? null,
        row.sectionDate,
      ),
    )
  }
  // Application records with no tracker row (e.g. newer than the last tracker edit).
  records.forEach((rec, i) => {
    if (usedRecords.has(i)) return
    const foundPkg = findPackage(rec.company, rec.date)
    if (foundPkg) usedPackages.add(foundPkg.idx)
    out.push(
      toRecord(rec.company, rec.role, rec.statusText, 'application-record', rec, foundPkg?.pkg ?? null, rec.date),
    )
  })
  return out
}

export function summarizeImport(records: JobHubRecord[]): ImportSummary {
  const byStatus: Record<string, number> = {}
  for (const r of records) byStatus[r.status] = (byStatus[r.status] ?? 0) + 1
  return {
    totalRecords: records.length,
    byStatus,
    unconfirmed: records.filter((r) => r.status === 'applying' && !r.needsHuman).length,
    needsHuman: records.filter((r) => r.needsHuman).length,
    needsReview: records.filter((r) => r.needsReview).length,
    followUpsDue: records
      .filter((r) => r.followUpAt)
      .map((r) => ({ company: r.company, role: r.role, due: r.followUpAt as string }))
      .sort((a, b) => a.due.localeCompare(b.due)),
    missingPackages: records
      .filter((r) => !r.materials.packageDir)
      .map((r) => ({ company: r.company, role: r.role })),
    unmapped: records
      .filter((r) => r.needsReview)
      .map((r) => ({ company: r.company, role: r.role, statusText: r.arkStatus })),
  }
}
