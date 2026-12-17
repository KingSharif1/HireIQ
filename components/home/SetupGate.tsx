'use client'

import { useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { KeyRound, Loader2 } from 'lucide-react'
import type { AiKeySource } from '@/lib/ai/usage'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'

/**
 * First run for a signed-in account that still needs its own Anthropic key
 * and/or a resume. Uses the existing settings API and the existing upload page.
 */
export function SetupGate({
  firstName,
  needsKey,
  needsResume,
  keySource,
}: {
  firstName?: string | null
  needsKey: boolean
  needsResume: boolean
  keySource: AiKeySource
}) {
  const router = useRouter()
  const [apiKey, setApiKey] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const name = firstName?.trim()

  async function saveKey() {
    setBusy(true)
    setError(null)
    try {
      const res = await fetch('/api/ai/settings', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ keySource: 'byok', apiKey: apiKey.trim() }),
      })
      const json = (await res.json().catch(() => null)) as { error?: string } | null
      if (!res.ok) {
        setError(json?.error || 'Could not save that key')
        return
      }
      setApiKey('')
      router.refresh()
    } catch {
      setError('Network problem. Try again.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="mx-auto w-full max-w-xl px-4 py-8 sm:px-6 lg:py-12">
      <p className="font-display text-xs font-semibold uppercase tracking-[0.2em] text-teal-700 dark:text-teal-300">
        Setup
      </p>
      <h1 className="font-display mt-2 text-3xl font-semibold tracking-tight text-foreground">
        {name ? `${name}, set up your account` : 'Set up your account'}
      </h1>
      <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
        Your Anthropic key and your resume stay on your account. A friend who signs up later uses
        their own key, not this one.
      </p>

      <ol className="mt-8 space-y-4">
        <li className="rounded-2xl border border-border/80 bg-card p-5 shadow-sm">
          <div className="flex items-start gap-3">
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-teal-600/10 text-teal-800 dark:text-teal-200">
              <KeyRound className="h-4 w-4" />
            </span>
            <div className="min-w-0 flex-1">
              <h2 className="font-display text-base font-semibold text-foreground">
                1. Your Anthropic key
              </h2>
              {needsKey ? (
                <>
                  <p className="mt-1 text-sm text-muted-foreground">
                    Paste a key that starts with sk-ant-. It is stored encrypted and bills your
                    Anthropic account for tailoring, parsing, and drafts.
                  </p>
                  <label className="mt-3 block text-xs font-medium text-foreground" htmlFor="setup-anthropic-key">
                    API key
                  </label>
                  <Input
                    id="setup-anthropic-key"
                    type="password"
                    autoComplete="off"
                    placeholder="sk-ant-…"
                    value={apiKey}
                    onChange={(event) => setApiKey(event.target.value)}
                    className="mt-1"
                    disabled={busy}
                  />
                  {error ? <p className="mt-2 text-sm text-destructive">{error}</p> : null}
                  <Button
                    className="mt-3"
                    onClick={() => void saveKey()}
                    disabled={busy || !apiKey.trim()}
                  >
                    {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
                    Save key
                  </Button>
                  <p className="mt-2 text-xs text-muted-foreground">
                    Get one at{' '}
                    <a
                      href="https://console.anthropic.com/settings/keys"
                      className="underline"
                      target="_blank"
                      rel="noreferrer"
                    >
                      console.anthropic.com
                    </a>
                    . You can still switch an existing account to HireIQ’s key in Settings → AI.
                  </p>
                </>
              ) : keySource === 'byok' ? (
                <p className="mt-1 text-sm text-muted-foreground">Saved. Claude bills your key.</p>
              ) : (
                <p className="mt-1 text-sm text-muted-foreground">
                  This account already uses HireIQ’s Claude key. That choice stays until you change
                  it in Settings → AI.
                </p>
              )}
            </div>
          </div>
        </li>

        <li className="rounded-2xl border border-border/80 bg-card p-5 shadow-sm">
          <h2 className="font-display text-base font-semibold text-foreground">2. Upload a resume</h2>
          {needsKey ? (
            <p className="mt-1 text-sm text-muted-foreground">
              Save your key first. Reading the file uses Claude.
            </p>
          ) : needsResume ? (
            <>
              <p className="mt-1 text-sm text-muted-foreground">
                One PDF or DOCX. This is the source resume Today tailors from.
              </p>
              <div className="mt-3">
                <Button asChild>
                  <Link href="/dashboard/resume/upload?from=today">Upload resume</Link>
                </Button>
              </div>
            </>
          ) : (
            <p className="mt-1 text-sm text-muted-foreground">A resume is already on this account.</p>
          )}
        </li>
      </ol>
    </div>
  )
}
