# HireIQ as the Job Hub — plan

**Date:** 2026-11-10
**Goal (owner's words):** "build hireiq to the point where i can have all of my job stuff there and i can just have y'all just run/do job search every morning and have it apply with hire iq."
**Status:** plan + first slice built (ARK import, dry-run only). Nothing merged, nothing deployed, no prod writes.

## 1. Current state (verified 2026-11-10)

Live site `https://hireiq.kingsharif.com` returns 200. Repo `~/workspace/repos/HireIQ`, branch `main`
at `2f349ff`. Tests: 400+ in repo (run `npm run test`).

### What exists and works (in code)

| Area | State |
|---|---|
| Job URL fetch + extract | Tiered pipeline (ATS → JSON-LD → OG → hydration → HTML → Playwright), ~90% |
| Gap analysis + tailor | Claude Sonnet 5, durable Trigger.dev worker `trigger/tailor-run.ts`, review UI, draft-first |
| Resume/cover export | PDF/DOCX with layout QA (`runResumeLayoutCheck` blocks on critical issues) |
| Tracker | Teal-style list/board, application events, `follow_up_at` field on `Application` |
| Master profile | Builder hub, GitHub sync + intel, resume upload/parse |
| Form answers | Per-application `form_answers` (extension autofill write-back) |
| Masked email | Resend inbound webhook, per-application tracking mode |
| Gmail sync | Code done (History API + 14-day fallback), needs prod OAuth |
| Extension | v0.9.9, GH/Lever/Ashby/Workday autofill + agentic apply v1 |
| Hosted auto-apply | Code done: `apply_runs`, queue/poll/worker APIs, `services/apply-worker` (Playwright) |
| Agent auth primitive | `api_tokens` table + `lib/extension/tokens.ts` (extension-scoped today) |
| Honesty gate | Task 167 — CTAs must not promise what isn't wired up |

### What is missing or broken for the goal

| # | Gap | Why it blocks the goal |
|---|---|---|
| 1 | **No import from ARK** — 6 months of job history (43+ applications, answer bank, follow-ups, outreach drafts) lives in `~/workspace/ARK/life/job-hunt/` + `~/workspace/job-hunt/applications/`, not in HireIQ. The tracker doc itself says "Until a one-click import lands…" — it never landed. | HireIQ can't be "all my job stuff" while its tracker is empty. |
| 2 | **No answer bank in HireIQ** — `ANSWER_BANK.md` (identity, work auth, salary rule, non-compete PENDING DECISION) exists only as ARK markdown. Per-application `form_answers` exist, but no global reusable bank. The non-compete stop-rule lives in prose, not in code. | Agents applying through HireIQ would re-ask or, worse, auto-answer. The non-compete question must be a code-enforced pause, not a memory. |
| 3 | **No daily-run entry point** — no API, no Trigger.dev task, no `daily_runs` concept for the morning run. Today's flow (Gmail scan → pick → tailor → browser submit) lives entirely in agent crons + browser outside HireIQ. | Agents have nothing to call. |
| 4 | **No job discovery inside HireIQ** — jobs enter via pasted URL or extension. No Teal-alert / ATS-board ingestion, no pick/scoring step. | The morning run can't start inside HireIQ. |
| 5 | **No follow-up engine** — `follow_up_at` exists on `Application` but nothing generates day-7 follow-ups or reminds. Outreach drafts live in Gmail drafts + ARK, not HireIQ. | Follow-ups (Recidiviz due Nov 12, Prelim due Nov 15) stay manual. |
| 6 | **Trigger.dev prod broken** — `TRIGGER_SECRET_KEY` in prod unverified, `trigger login` + healthcheck not done, `ANTHROPIC_API_KEY` + Supabase vars not set in Trigger.dev, `npm run trigger:deploy` not run, prod retest failed 2026-09-28. | The durable tailor worker (and any future daily/apply worker) can't run in prod. |
| 7 | **Gmail OAuth human-side** — Google provider not enabled in Supabase; `gmail.readonly` verification not done. App-side Gmail tracking shares this gate. | No inbox signal (confirmations, rejections, interview invites) inside HireIQ. |
| 8 | **Hosted auto-apply not deployed** — `APPLY_WORKER_URL` + secret unset → setup-needed mode. Cloud Run worker code exists but is not wired up; no Trigger.dev `apply-run` task exists yet. | "Apply with HireIQ" currently means the Chrome extension on his laptop only. |
| 9 | **No human-in-the-loop pause/resume protocol for apply runs** — V2 doc lists it as build step 2; not built. | Auto-apply must pause on CAPTCHA, login walls, ambiguous questions — and never silently stall or silently submit. |
| 10 | **Status model mismatch** — ARK uses `queued/applied/recruiter_screen/interview/offer/rejected/ghosted/outreach/skipped`; HireIQ uses `bookmarked/applying/applied/interviewing/negotiating/offer/rejected/accepted`. No `ghosted`, no `outreach` in HireIQ. | Import needs an explicit mapping (see §4). |
| 11 | ~~**No local `supabase/` migrations folder**~~ — **RESOLVED 2026-11-11:** migrations moved to `supabase/migrations/` (23 files, 001–024, no 003) + `supabase/config.toml` (`project_id = "wsbbgznobxhjefaqbniv"`). Files kept their names — all applied remotely. New tables can now land as reviewed migrations. | Schema additions (answer bank, daily runs, outreach) have a place to land. |

## 2. Target shape — the job hub

One user, one hub:

- **Tracker** — every application, imported from ARK + everything after, with status, evidence (confirmation on-screen/email), materials (tailored resume + cover letter), portal URL, salary entered, follow-up due date.
- **Answer bank** — the ARK bank as structured rows, versioned, with `blocked_questions` (non-compete = pause-and-ask, never auto-fill).
- **Master resume** — the canonical resume (ARK `master-resume/`), kept in sync with the HireIQ profile builder; the ATS-format rebuild lands in both.
- **Daily run** — one Trigger.dev `daily-run` task per morning: discover → pick → tailor → apply → log. Agents trigger it via API; humans watch progress rows.
- **Follow-ups + outreach** — day-7 follow-up drafts generated from application state; outreach drafts stored per application, not in Gmail drafts.
- **Apply** — hosted auto-apply with human-in-the-loop pauses; extension assist as fallback.

## 3. Smallest shippable slice (built now)

**Slice 1 — ARK import, dry-run (this change).** `lib/job-hub/ark-import.ts` parses the real
ARK tracker + ARK application records + the 51 local package dirs into canonical `JobHubRecord`s
(mapped onto HireIQ's `Job` + `Application` shapes), with a dry-run report. No DB writes, no
secrets, no prod touch. Verified by vitest against the real files (see `lib/job-hub/__tests__/`).
Run the report any time: `npx tsx scripts/job-hub-import-report.ts`.

This slice unblocks everything else: once the import is reviewed, Slice 2 is a one-click
"Import from ARK" that writes the same records into Supabase (needs the `supabase/` folder
reconciled + a reviewed migration — see §5).

## 4. Import mapping (ARK → HireIQ)

| ARK status text contains | HireIQ status | Notes |
|---|---|---|
| `rejected` | `rejected` | |
| `submitted` (+ confirmation evidence) | `applied` | `applied_at` = section date |
| `interview` / `recruiter_screen` | `interviewing` | No interviews in the record yet except Securitas (his own application, not mission) |
| `offer` | `offer` | |
| `prepared`, `NOT yet submitted`, `BLOCKED`, `parked`, `needs his` | `applying` | Flagged `needs_human: true` with the blocker reason |
| `queued`, `watch`, `backup` | `bookmarked` | |
| `ghosted` | `applied` + `hub_flags: ['ghosted']` | HireIQ has no ghosted state; flag preserves the fact |
| `outreach` (sent/pending) | `applying` + `hub_flags: ['outreach']` | Outreach gets its own table in Slice 3 |
| `skipped` | skipped (not imported as an application) | Reason kept in the report, not as a row |
| no match | `applying` + `needs_review: true` | Surfaced in the report, never silently dropped |

Channel mapping is 1:1 (`referral/direct/startup-board/staffing/aggregator/x-signal/outreach`).
Follow-up due dates parse from `Day-7 follow-up due: YYYY-MM-DD` in ARK records into `follow_up_at`.

## 5. Build order after Slice 1

| Slice | What | Needs |
|---|---|---|
| 2 | One-click ARK import into Supabase (writes `jobs` + `applications` + `application_events`) | Reconcile `supabase/` folder + reviewed migration; his approval of the dry-run report |
| 3 | Answer bank table + `blocked_questions` enforcement in the apply path | Schema (see §6); non-compete rule as code, not prose |
| 4 | `POST /api/agent/daily-run` + `trigger/daily-run.ts` (discover → pick → tailor → log; apply stays manual until Slice 5) | `api_tokens` scope `agent:daily-run`; Trigger.dev prod fixed (§6) |
| 5 | `trigger/apply-run.ts` + pause/resume protocol + hosted browser (Cloud Run first, Browserbase when blocks appear) | Trigger.dev prod; `APPLY_WORKER_URL`/secret or Browserbase key; his call on hosting cost |
| 6 | Gmail connect + sync (confirmations/rejections/interview invites into the tracker) | **Him:** Google provider in Supabase + `gmail.readonly` verification |
| 7 | Follow-up engine (day-7 drafts from `follow_up_at`) + outreach drafts in-app | Slices 2–3 |

## 6. Daily-run endpoint contract (Slice 4, specified now, not built)

```
POST /api/agent/daily-run
Authorization: Bearer <api_token with scope agent:daily-run>
Body: { "date": "2026-11-11", "dryRun": false }
Response: { runId, date, steps: [...] }  // one step per phase
```

- Idempotent by `(user_id, date)` — one run per day; re-calling returns the existing run.
- Steps: `discover` (Teal/Gmail scan) → `pick` (scoring per INTERVIEW_MISSION.md) →
  `tailor` (enqueue `tailor-run`) → `apply` (enqueue `apply-run`, Slice 5) → `log`
  (tracker + dashboard update). Each step writes progress rows; the UI polls them
  (same `process_log` pattern as the tailor worker — a run never looks dead while alive).
- Human-in-the-loop: a step can end `needs_input` with a `question` payload (CAPTCHA,
  login wall, ambiguous question, **any `blocked_questions` match**). The run pauses;
  answering resumes it. A run never silently submits and never silently stalls.
- `dryRun: true` runs discover + pick only and returns the pick with reasons — the safe
  default until apply is proven.

## 7. What needs Sharif vs what agents can build

**Needs him (can't be done by agents):**
- Gmail OAuth approval + Google provider enable in Supabase + `gmail.readonly` verification.
- Trigger.dev: confirm `TRIGGER_SECRET_KEY` in prod, `trigger login` + healthcheck, add
  `ANTHROPIC_API_KEY` + Supabase vars in Trigger.dev, `npm run trigger:deploy`, retest.
- Review the import dry-run report and approve the one-click import (Slice 2).
- Hosting call for auto-apply: Cloud Run (~$1.40/mo at 200 applications, heavier ops) vs
  Browserbase (~$20–30/mo, re-verify pricing) vs self-host — his decision with real numbers.
- Non-compete keep-or-terminate call (Magnifex Sec. 10) — until then it stays blocked in code.
- Landing-copy sign-off: "never applies for you" contradiction vs auto-apply reality.

**Agents can build (no secrets needed):**
- Slices 1–4 (import, answer-bank table + enforcement, daily-run API + Trigger task skeleton,
  follow-up drafts) — code + tests, on a branch, for his review.
- Slice 5 apply-run skeleton + pause/resume protocol — the browser home needs his hosting call first.

## 8. Verification so far

- `npx tsx scripts/job-hub-import-report.ts` — dry-run report at `docs/job-hub-import-report.json`.
  Real data: 47 tracker rows + 36 application records + 51 package dirs → **56 hub records:
  18 applied, 4 rejected, 3 bookmarked, 31 applying**; 14 built-but-unconfirmed, 19 blocked
  on Sharif, 3 follow-ups due (Recidiviz Nov 12, Prelim Nov 15, Tabbed Nov 17), 2 records need
  review. The import caught and fixed real mapping errors during verification: "NOT confirmed
  submitted" was misread as submitted (PrairieLearn/SpotMe/CDI/Careway/Synthesis now correctly
  `applying`); duplicate tracker rows and `, LLC` name variants were double-counting companies.
  **New fact the import surfaced: Tabbed was confirmed submitted 2026-11-10 ~09:27 AM CT**
  (Ashby on-screen confirmation) — the morning run finished it.
- `npx vitest run lib/job-hub` — 16 import parser tests (fixtures + real-file integration).
- `npm run test` — full suite: 86 files, 436 passed, 11 skipped.
- `npx tsc --noEmit` — clean. `npx eslint` on new files — clean.
- Live site checked read-only: `https://hireiq.kingsharif.com` → 200.
- No prod writes, no deploys, no merges, no commits. Changes are uncommitted in the working
  tree for his review. (`bun.lock` untracked was already there before this work — untouched.)
