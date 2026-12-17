'use client'

import { useState } from 'react'
import Link from 'next/link'
import { Button } from '@/components/ui/button'
import type { TodayDraft } from '@/lib/home/today'

/**
 * Referral drafts waiting on the user. Copy, then send it yourself.
 * "I sent this" only logs the ask. HireIQ never messages anyone.
 */
export function TodayDrafts({ drafts }: { drafts: TodayDraft[] }) {
  const [items, setItems] = useState(drafts)
  const [copiedId, setCopiedId] = useState<string | null>(null)
  const [busyId, setBusyId] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)

  async function copy(draft: TodayDraft) {
    setError(null)
    try {
      await navigator.clipboard.writeText(draft.body)
      setCopiedId(draft.id)
    } catch {
      setError('Could not copy. Select the text and copy it yourself.')
    }
  }

  async function markSent(id: string) {
    setBusyId(id)
    setError(null)
    try {
      const res = await fetch('/api/referrals/outreach', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id, stage: 'intro_asked' }),
      })
      const json = (await res.json().catch(() => null)) as { error?: string } | null
      if (!res.ok) {
        setError(json?.error || 'Could not log that ask')
        return
      }
      setItems((current) => current.filter((item) => item.id !== id))
    } catch {
      setError('Network problem. The message was not logged.')
    } finally {
      setBusyId(null)
    }
  }

  if (items.length === 0) {
    return (
      <div className="rounded-2xl border border-dashed border-border px-4 py-5 text-sm text-muted-foreground">
        <p>No referral drafts waiting.</p>
        <p className="mt-1">
          Draft an intro on{' '}
          <Link href="/dashboard/referrals" className="font-medium text-foreground underline-offset-2 hover:underline">
            Referrals
          </Link>
          , then copy it here. HireIQ does not send it.
        </p>
      </div>
    )
  }

  return (
    <div className="space-y-2">
      <ul className="space-y-2">
        {items.map((draft) => {
          const busy = busyId === draft.id
          return (
            <li key={draft.id} className="rounded-xl border border-border bg-card p-3">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div className="min-w-0">
                  <p className="truncate text-sm font-medium text-foreground">{draft.title}</p>
                  <p className="text-xs text-muted-foreground">{draft.subtitle}</p>
                </div>
                <div className="flex shrink-0 gap-2">
                  <Button size="sm" variant="outline" onClick={() => void copy(draft)}>
                    {copiedId === draft.id ? 'Copied' : 'Copy'}
                  </Button>
                  <Button size="sm" disabled={busy} onClick={() => void markSent(draft.id)}>
                    I sent this
                  </Button>
                </div>
              </div>
              <pre className="mt-2 whitespace-pre-wrap rounded-md bg-secondary/40 p-2 text-xs text-foreground">
                {draft.body}
              </pre>
            </li>
          )
        })}
      </ul>
      {error ? <p className="text-sm text-destructive">{error}</p> : null}
      <p className="text-xs text-muted-foreground">
        Copy the draft and send it yourself. “I sent this” only records that you asked.
      </p>
    </div>
  )
}
