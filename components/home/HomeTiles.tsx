'use client'

import Link from 'next/link'
import { motion, useReducedMotion } from 'framer-motion'
import { ArrowUpRight, Puzzle } from 'lucide-react'
import { AddJobs } from '@/components/scout/AddJobs'
import { ScoutDeck } from '@/components/scout/ScoutDeck'
import type { ScoutLead } from '@/components/scout/types'
import { TodayDrafts } from '@/components/home/TodayDrafts'
import { ExtensionConnectPanel } from '@/components/home/ExtensionConnectPanel'
import { FollowUpsPanel, type FollowUpItemView } from '@/components/tracker/FollowUpsPanel'
import { BoardDiscoveryCard } from '@/components/jobs/BoardDiscoveryCard'
import { AutoApplyWithHireIQ } from '@/components/jobs/detail/AutoApplyWithHireIQ'
import type { TodayDraft, WhatWorked } from '@/lib/home/today'
import type { AiKeySource } from '@/lib/ai/usage'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'

export interface TodayApplyJob {
  id: string
  title: string
  company: string
}

interface HomeTilesProps {
  firstName?: string | null
  keySource: AiKeySource
  leads: ScoutLead[]
  drafts: TodayDraft[]
  followUps: FollowUpItemView[]
  worked: WhatWorked
  applyJobs: TodayApplyJob[]
  workerReady: boolean
  needsResume?: boolean
}

export function HomeTiles({
  firstName,
  keySource,
  leads,
  drafts,
  followUps,
  worked,
  applyJobs,
  workerReady,
  needsResume = false,
}: HomeTilesProps) {
  const reduce = useReducedMotion()
  const greeting = firstName?.trim() ? `Today, ${firstName.trim()}` : 'Today'
  const billing =
    keySource === 'byok'
      ? 'Claude bills your Anthropic key.'
      : 'This account uses HireIQ’s Claude key. Switch it in Settings → AI if you want your own.'

  const stats = [
    {
      href: '#jobs-to-approve',
      value: String(leads.length),
      label: 'Jobs to approve',
      hint: 'Ranked leads waiting for a yes or no',
    },
    {
      href: '#drafts-to-send',
      value: String(drafts.length),
      label: 'Drafts to send',
      hint: 'Referral asks you copy and send',
    },
    {
      href: '#follow-ups-due',
      value: String(followUps.length),
      label: 'Follow-ups due',
      hint: 'Quiet applications, one nudge',
    },
    {
      href: '#what-worked',
      value: String(worked.referred),
      label: 'Referred',
      hint: `${worked.asked} asked · you logged these`,
    },
  ]

  return (
    <div className="mx-auto w-full max-w-5xl px-4 py-8 sm:px-6 lg:px-8 lg:py-10">
      <motion.header
        initial={reduce ? false : { opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.45, ease: [0.22, 1, 0.36, 1] }}
        className="mb-6"
      >
        <p className="font-display text-xs font-semibold uppercase tracking-[0.2em] text-teal-700 dark:text-teal-300">
          HireIQ
        </p>
        <h1 className="font-display mt-2 text-3xl font-semibold tracking-tight text-foreground md:text-4xl">
          {greeting}
        </h1>
        <p className="mt-2 max-w-2xl text-sm text-muted-foreground md:text-base">
          Approve jobs, copy drafts, and nudge quiet applications. You send every message.
        </p>
        <p className="mt-1 text-xs text-muted-foreground">{billing}</p>
      </motion.header>

      {needsResume ? (
        <div className="mb-6 rounded-2xl border border-teal-500/30 bg-teal-500/[0.06] px-5 py-4">
          <h2 className="font-display text-base font-semibold text-foreground">Upload a resume</h2>
          <p className="mt-1 text-sm text-muted-foreground">
            Today can tailor once there is a source PDF or DOCX on this account.
          </p>
          <Button asChild className="mt-3" size="sm">
            <Link href="/dashboard/resume/upload?from=today">Upload resume</Link>
          </Button>
        </div>
      ) : null}

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {stats.map((stat) => (
          <a
            key={stat.href}
            href={stat.href}
            className={cn(
              'rounded-2xl border border-border/80 bg-card p-4 shadow-sm transition',
              'hover:border-teal-500/35 hover:shadow-md hover:shadow-teal-900/5',
            )}
          >
            <p className="font-display text-3xl font-semibold tabular-nums text-foreground">{stat.value}</p>
            <p className="mt-1 text-sm font-medium text-foreground">{stat.label}</p>
            <p className="mt-1 text-xs leading-relaxed text-muted-foreground">{stat.hint}</p>
          </a>
        ))}
      </div>

      <section id="jobs-to-approve" className="mt-10 scroll-mt-6">
        <div className="mb-3 flex flex-wrap items-end justify-between gap-3">
          <div>
            <h2 className="font-display text-lg font-semibold text-foreground">Jobs to approve</h2>
            <p className="text-sm text-muted-foreground">
              Approve starts tailoring. Skip drops the lead. Nothing is submitted from here.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <AddJobs />
            <Link
              href="/dashboard/scout"
              className="text-sm font-medium text-teal-800 underline-offset-2 hover:underline dark:text-teal-200"
            >
              Full scout deck
            </Link>
          </div>
        </div>
        <ScoutDeck initialLeads={leads} presentation="queue" />
      </section>

      <section id="drafts-to-send" className="mt-10 scroll-mt-6">
        <h2 className="font-display text-lg font-semibold text-foreground">Drafts to send</h2>
        <p className="mb-3 text-sm text-muted-foreground">
          Referral asks stay drafts. Recruiter nudges for quiet applications are under follow-ups.
        </p>
        <TodayDrafts drafts={drafts} />
      </section>

      <section id="follow-ups-due" className="mt-10 scroll-mt-6">
        <h2 className="font-display text-lg font-semibold text-foreground">Follow-ups due</h2>
        <p className="mb-3 text-sm text-muted-foreground">
          A draft nudge you can copy. Snooze or mark sent after you send it yourself.
        </p>
        {followUps.length > 0 ? (
          <FollowUpsPanel initialDue={followUps} embedded />
        ) : (
          <p className="rounded-2xl border border-dashed border-border px-4 py-5 text-sm text-muted-foreground">
            Nothing due. Applied roles with no reply show up here after the usual wait.
          </p>
        )}
      </section>

      <section id="what-worked" className="mt-10 scroll-mt-6">
        <h2 className="font-display text-lg font-semibold text-foreground">What worked</h2>
        <p className="mb-3 text-sm text-muted-foreground">
          Counts you already logged. This is not a learned strategy, and interview outcomes are not guessed.
        </p>
        <dl className="grid gap-3 sm:grid-cols-3">
          <Count label="Referral asks" value={worked.asked} detail="Left the draft stage" />
          <Count label="Referred" value={worked.referred} detail="You marked referred" />
          <Count
            label="In conversation"
            value={worked.inConversation}
            detail="Tracker status: screening or interviewing"
          />
        </dl>
        <p className="mt-3 text-xs text-muted-foreground">
          Stored as referral outreach stages and application status. No strategy tag is saved.
        </p>
      </section>

      <section id="pull-jobs" className="mt-10 scroll-mt-6">
        <h2 className="font-display text-lg font-semibold text-foreground">Pull jobs</h2>
        <p className="mb-3 text-sm text-muted-foreground">
          Company boards land in Applications. Pasted links land in Jobs to approve. The morning
          agent route exists and is not on a schedule, so nothing runs until you pull or approve.
        </p>
        <BoardDiscoveryCard />
      </section>

      <section id="apply" className="mt-10 scroll-mt-6">
        <h2 className="font-display text-lg font-semibold text-foreground">Apply</h2>
        <p className="mb-3 text-sm text-muted-foreground">
          Hosted auto-apply fills an easy form and pauses for a login or captcha. You start each one.
          {workerReady ? '' : ' The worker is not configured, so the button explains setup instead of submitting.'}
        </p>
        {applyJobs.length > 0 ? (
          <ul className="space-y-3">
            {applyJobs.map((job) => (
              <li key={job.id} className="rounded-2xl border border-border/80 bg-card p-4">
                <p className="text-sm font-medium text-foreground">
                  {job.title}
                  {job.company ? <span className="text-muted-foreground"> · {job.company}</span> : null}
                </p>
                <div className="mt-2">
                  <AutoApplyWithHireIQ jobId={job.id} hasApplyUrl workerReady={workerReady} />
                </div>
              </li>
            ))}
          </ul>
        ) : (
          <p className="rounded-2xl border border-dashed border-border px-4 py-5 text-sm text-muted-foreground">
            No easy public forms are waiting. Approve a Greenhouse, Lever, or Ashby role first.
          </p>
        )}
      </section>

      <div className="mt-10">
        <Link
          href="#chrome-extension"
          className="group flex items-center gap-4 rounded-2xl border border-dashed border-teal-500/30 bg-teal-500/[0.06] px-5 py-4 transition hover:border-teal-500/50 hover:bg-teal-500/10"
        >
          <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-teal-600 text-white shadow-lg shadow-teal-900/20">
            <Puzzle className="h-5 w-5" />
          </span>
          <div className="min-w-0 flex-1">
            <p className="font-display text-base font-semibold text-foreground">Chrome extension</p>
            <p className="text-sm text-muted-foreground">
              Connect once, then autofill job forms from your profile.
            </p>
          </div>
          <ArrowUpRight className="h-4 w-4 shrink-0 text-teal-700 transition group-hover:translate-x-0.5 group-hover:-translate-y-0.5 dark:text-teal-300" />
        </Link>
        <ExtensionConnectPanel />
      </div>
    </div>
  )
}

function Count({ label, value, detail }: { label: string; value: number; detail: string }) {
  return (
    <div className="rounded-2xl border border-border/80 bg-card p-4">
      <dt className="text-xs font-medium uppercase tracking-wide text-muted-foreground">{label}</dt>
      <dd className="font-display mt-1 text-2xl font-semibold tabular-nums text-foreground">{value}</dd>
      <p className="mt-1 text-xs text-muted-foreground">{detail}</p>
    </div>
  )
}
