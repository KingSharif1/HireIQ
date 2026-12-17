import { summariseOutreach } from '@/lib/referrals/outreach'
import { REFERRAL_STAGES } from '@/lib/referrals/stages'
import type { ReferralStage } from '@/types'

const REFERRAL_STAGE_SET = new Set<string>(REFERRAL_STAGES)

export interface ReferralDraftInput {
  id: string
  stage: string
  messageDraft: string | null
  person: string | null
  company: string | null
}

export interface TodayDraft {
  id: string
  title: string
  subtitle: string
  body: string
}

/** Referral messages still in `drafting` with text the user can copy. Nothing is sent. */
export function referralDraftsForToday(rows: readonly ReferralDraftInput[]): TodayDraft[] {
  const drafts: TodayDraft[] = []
  for (const row of rows) {
    const body = row.messageDraft?.trim() ?? ''
    if (row.stage !== 'drafting' || !body) continue
    const person = row.person?.trim() ?? ''
    const company = row.company?.trim() ?? ''
    drafts.push({
      id: row.id,
      title: person || 'Referral draft',
      subtitle: company ? `Ask at ${company}` : 'You send this yourself',
      body,
    })
    if (drafts.length >= 8) break
  }
  return drafts
}

export interface WhatWorked {
  /** Outreach rows that left the drafting stage. */
  asked: number
  /** Outreach rows logged as referred. */
  referred: number
  /** Applications whose tracker status is screening or interviewing. Not a strategy score. */
  inConversation: number
}

/**
 * Counts already stored on referral_outreach and applications.
 * No strategy tag is written. Interview outcomes are not inferred.
 */
export function whatWorkedCounts(input: {
  outreachStages: readonly string[]
  applicationStatuses: readonly string[]
}): WhatWorked {
  const stages = input.outreachStages.filter((stage): stage is ReferralStage =>
    REFERRAL_STAGE_SET.has(stage),
  )
  const summary = summariseOutreach(stages.map((stage) => ({ stage })))
  const inConversation = input.applicationStatuses.filter(
    (status) => status === 'screening' || status === 'interviewing',
  ).length
  return {
    asked: summary.asked,
    referred: summary.referred,
    inConversation,
  }
}
