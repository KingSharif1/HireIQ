import { redirect } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'
import { HomeTiles, type TodayApplyJob } from '@/components/home/HomeTiles'
import { SetupGate } from '@/components/home/SetupGate'
import { readAiKeySource, setupGate } from '@/lib/ai/key-default'
import { referralDraftsForToday, whatWorkedCounts, type ReferralDraftInput } from '@/lib/home/today'
import { canHostedAutoApply } from '@/lib/apply/ease'
import { computeFollowUps, followUpDraft } from '@/lib/applications/follow-ups'
import { displayCompanyName } from '@/lib/jobs/company'
import type { ScoutLead } from '@/components/scout/types'
import type { ApplicationStatus, JobExtractedData } from '@/types'

export const dynamic = 'force-dynamic'

type LeadRow = ScoutLead

type OutreachRow = {
  id: string
  stage: string
  message_draft: string | null
  connection_id: string | null
}

type ConnectionRow = {
  id: string
  first_name: string | null
  last_name: string | null
  company: string | null
}

type AppRow = {
  id: string
  status: ApplicationStatus
  applied_at: string | null
  follow_up_at: string | null
  job:
    | {
        id: string
        company: string | null
        title: string | null
        apply_url: string | null
        extracted_data: Pick<JobExtractedData, 'apply_ease'> | null
      }
    | Array<{
        id: string
        company: string | null
        title: string | null
        apply_url: string | null
        extracted_data: Pick<JobExtractedData, 'apply_ease'> | null
      }>
    | null
}

function oneJob(job: AppRow['job']): NonNullable<Exclude<AppRow['job'], unknown[]>> | null {
  if (!job) return null
  return Array.isArray(job) ? (job[0] ?? null) : job
}

export default async function DashboardHome() {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) redirect('/login')

  const [profileRes, resumeRes] = await Promise.all([
    supabase
      .from('profiles')
      .select('first_name, ai_key_source, anthropic_key_last4')
      .eq('id', user.id)
      .maybeSingle(),
    supabase.from('resumes').select('id', { count: 'exact', head: true }).eq('user_id', user.id),
  ])

  const profile = profileRes.data
  const keySource = readAiKeySource(profile?.ai_key_source)
  const hasOwnKey = Boolean(profile?.anthropic_key_last4)
  const resumeCount = resumeRes.error ? 1 : (resumeRes.count ?? 0)
  const gate = setupGate({
    keySource,
    hasOwnKey,
    resumeCount,
  })

  if (gate.showSetup) {
    return (
      <SetupGate
        firstName={profile?.first_name ?? null}
        needsKey={gate.needsKey}
        needsResume={gate.needsResume}
        keySource={keySource}
      />
    )
  }

  const [leadsRes, outreachRes, appsRes, repliesRes] = await Promise.all([
    supabase
      .from('job_leads')
      .select(
        'id, source, source_url, apply_url, title, company, location, remote, fit_score, fit_reasons, deal_breakers, status, liveness, liveness_reason, apply_vendor, apply_verdict, apply_notes, safety_blocked, checked_at, job_id, created_at',
      )
      .eq('user_id', user.id)
      .eq('status', 'new')
      .order('fit_score', { ascending: false, nullsFirst: false })
      .order('created_at', { ascending: false })
      .limit(12),
    supabase
      .from('referral_outreach')
      .select('id, stage, message_draft, connection_id')
      .eq('user_id', user.id)
      .order('updated_at', { ascending: false })
      .limit(200),
    supabase
      .from('applications')
      .select(
        'id, status, applied_at, follow_up_at, job:jobs!job_id (id, company, title, apply_url, extracted_data)',
      )
      .eq('user_id', user.id)
      .order('updated_at', { ascending: false })
      .limit(200),
    supabase
      .from('inbound_email_events')
      .select('application_id')
      .eq('user_id', user.id)
      .not('application_id', 'is', null),
  ])

  const leads = (leadsRes.error ? [] : (leadsRes.data ?? [])) as LeadRow[]
  const outreach = (outreachRes.error ? [] : (outreachRes.data ?? [])) as OutreachRow[]
  const apps = (appsRes.error ? [] : (appsRes.data ?? [])) as AppRow[]

  const connectionIds = [
    ...new Set(outreach.map((row) => row.connection_id).filter((id): id is string => Boolean(id))),
  ]
  let connections: ConnectionRow[] = []
  if (connectionIds.length > 0) {
    const { data, error } = await supabase
      .from('linkedin_connections')
      .select('id, first_name, last_name, company')
      .eq('user_id', user.id)
      .in('id', connectionIds)
    if (!error) connections = (data ?? []) as ConnectionRow[]
  }
  const connectionById = new Map(connections.map((row) => [row.id, row]))

  const draftInputs: ReferralDraftInput[] = outreach.map((row) => {
    const person = row.connection_id ? connectionById.get(row.connection_id) : undefined
    const name = person ? `${person.first_name ?? ''} ${person.last_name ?? ''}`.trim() : ''
    return {
      id: row.id,
      stage: row.stage,
      messageDraft: row.message_draft,
      person: name || null,
      company: person?.company ?? null,
    }
  })

  const repliedIds = new Set(
    ((repliesRes.error ? [] : repliesRes.data ?? []) as Array<{ application_id: string | null }>)
      .map((row) => row.application_id)
      .filter((id): id is string => Boolean(id)),
  )

  const followUpPlan = computeFollowUps(
    apps.map((app) => {
      const job = oneJob(app.job)
      return {
        applicationId: app.id,
        company: displayCompanyName(job?.company, job?.apply_url) || job?.company || '',
        title: job?.title ?? '',
        status: app.status,
        appliedAt: app.applied_at,
        followUpAt: app.follow_up_at,
        hasReply: repliedIds.has(app.id),
      }
    }),
  )
  const followUps = followUpPlan.due.map((entry) => ({
    applicationId: entry.candidate.applicationId,
    company: entry.candidate.company,
    title: entry.candidate.title,
    dueAt: entry.dueAt,
    daysUntilDue: entry.daysUntilDue,
    draft: followUpDraft(entry),
  }))

  const applyJobs: TodayApplyJob[] = []
  for (const app of apps) {
    if (applyJobs.length >= 3) break
    if (app.status !== 'bookmarked' && app.status !== 'applying' && app.status !== 'not_applied') continue
    const job = oneJob(app.job)
    if (!job?.apply_url) continue
    if (!canHostedAutoApply(job.apply_url, job.extracted_data)) continue
    applyJobs.push({
      id: job.id,
      title: job.title?.trim() || 'Untitled role',
      company: displayCompanyName(job.company, job.apply_url) || job.company || '',
    })
  }

  const worked = whatWorkedCounts({
    outreachStages: outreach.map((row) => row.stage),
    applicationStatuses: apps.map((app) => app.status),
  })

  const workerReady =
    Boolean(process.env.APPLY_WORKER_URL?.trim() && process.env.APPLY_WORKER_SECRET?.trim()) ||
    process.env.APPLY_WORKER_INLINE === '1'

  return (
    <HomeTiles
      firstName={profile?.first_name ?? null}
      keySource={keySource}
      leads={leads}
      drafts={referralDraftsForToday(draftInputs)}
      followUps={followUps}
      worked={worked}
      applyJobs={applyJobs}
      workerReady={workerReady}
      needsResume={gate.needsResume}
    />
  )
}
