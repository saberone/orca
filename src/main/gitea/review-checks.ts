import type {
  PRCheckDetail,
  PRCheckJob,
  PRCheckRunDetails
} from '../../shared/github/checks/check-types'
import { gitLabJobTraceToLogExcerpt } from '../../shared/source-control/checks/gitlab/gitlab-job-log-excerpt'
import { HostedReviewApiRequestError } from '../source-control/hosted-review-api-request'
import { requestGiteaJson, requestGiteaText } from './gitea-api-request'
import { classifyGiteaStatus } from './pull-request-mappers'
import type { GiteaRepoRef } from './repository-ref'
import type { HostedReviewRerunFailedChecksResult } from '../../shared/source-control/hosted-review/hosted-review-checks'

const READ_TIMEOUT_MS = 15_000
const LOG_TIMEOUT_MS = 30_000
const RERUN_TIMEOUT_MS = 60_000
const STATUS_PAGE_LIMIT = 50
const MAX_STATUS_PAGES = 5
// Bound the raw log before per-line work; only a short tail is shown.
const MAX_RAW_LOG_CHARS = 512 * 1024
const ACTIONS_JOB_LINK = /\/actions\/runs\/(\d+)\/jobs\/(\d+)\/?$/
// Gitea Actions prefixes every log line with an RFC3339 timestamp.
const LOG_LINE_TIMESTAMP = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?Z ?/gm

type RawGiteaStatus = {
  context?: string | null
  status?: string | null
  state?: string | null
  target_url?: string | null
  created_at?: string | null
  updated_at?: string | null
}

type RawGiteaJobStep = {
  name?: string | null
  status?: string | null
  conclusion?: string | null
  started_at?: string | null
  completed_at?: string | null
}

type RawGiteaJob = {
  id?: number
  run_id?: number
  name?: string | null
  status?: string | null
  conclusion?: string | null
  started_at?: string | null
  completed_at?: string | null
  html_url?: string | null
  steps?: RawGiteaJobStep[] | null
}

function repoPath(repo: GiteaRepoRef): string {
  return `/repos/${encodeURIComponent(repo.owner)}/${encodeURIComponent(repo.repo)}`
}

function absoluteUrl(target: string | null | undefined, reviewUrl: string): string | null {
  if (!target) {
    return null
  }
  try {
    // Status links are server-relative; the PR's html_url carries the real web origin and port.
    return new URL(target, reviewUrl).toString()
  } catch {
    return null
  }
}

function checkState(raw: string | null | undefined): Pick<PRCheckDetail, 'status' | 'conclusion'> {
  if (raw?.trim().toLowerCase() === 'skipped') {
    return { status: 'completed', conclusion: 'skipped' }
  }
  switch (classifyGiteaStatus(raw)) {
    case 'success':
      return { status: 'completed', conclusion: 'success' }
    case 'failure':
      return { status: 'completed', conclusion: 'failure' }
    case 'pending':
      return { status: 'in_progress', conclusion: null }
    case 'neutral':
      return { status: 'completed', conclusion: 'neutral' }
  }
}

function toCheck(raw: RawGiteaStatus, reviewUrl: string): PRCheckDetail | null {
  const name = raw.context?.trim()
  if (!name) {
    return null
  }
  const url = absoluteUrl(raw.target_url, reviewUrl)
  const ids = url ? new URL(url).pathname.match(ACTIONS_JOB_LINK) : null
  const state = checkState(raw.status ?? raw.state)
  return {
    name,
    ...state,
    url,
    ...(raw.created_at ? { startedAt: raw.created_at } : {}),
    ...(state.status === 'completed' && raw.updated_at ? { completedAt: raw.updated_at } : {}),
    ...(ids ? { giteaRunId: Number(ids[1]), giteaJobId: Number(ids[2]) } : {})
  }
}

/** One row per status context on the review head: Gitea Actions jobs and external CI alike. */
export async function getGiteaReviewChecks(
  repo: GiteaRepoRef,
  headSha: string,
  reviewUrl: string
): Promise<PRCheckDetail[]> {
  const checks: PRCheckDetail[] = []
  for (let page = 1; page <= MAX_STATUS_PAGES; page++) {
    const combined = await requestGiteaJson<{ statuses?: RawGiteaStatus[] | null }>(
      repo,
      `${repoPath(repo)}/commits/${encodeURIComponent(headSha)}/status`,
      { searchParams: { page, limit: STATUS_PAGE_LIMIT }, timeoutMs: READ_TIMEOUT_MS }
    )
    const statuses = combined?.statuses ?? []
    checks.push(...statuses.flatMap((raw) => toCheck(raw, reviewUrl) ?? []))
    if (statuses.length < STATUS_PAGE_LIMIT) {
      break
    }
  }
  return checks
}

function isMissingActionsApi(error: unknown): boolean {
  const status = error instanceof HostedReviewApiRequestError ? error.status : null
  return status === 403 || status === 404 || status === 405
}

function logTail(log: string): string {
  let tail = log
  if (log.length > MAX_RAW_LOG_CHARS) {
    tail = log.slice(log.length - MAX_RAW_LOG_CHARS)
    // Drop the partial first line so a cut timestamp cannot survive stripping.
    tail = tail.slice(tail.indexOf('\n') + 1)
  }
  return gitLabJobTraceToLogExcerpt(tail.replace(LOG_LINE_TIMESTAMP, ''))
}

/** Job steps and a log tail for one Actions job; null when the instance has no Actions jobs API. */
export async function getGiteaCheckRunDetails(
  repo: GiteaRepoRef,
  check: PRCheckDetail
): Promise<PRCheckRunDetails | null> {
  const { giteaRunId, giteaJobId } = check
  if (!giteaRunId || !giteaJobId) {
    return null
  }
  let job: RawGiteaJob | null
  try {
    job = await requestGiteaJson<RawGiteaJob>(
      repo,
      `${repoPath(repo)}/actions/jobs/${giteaJobId}`,
      { timeoutMs: READ_TIMEOUT_MS }
    )
  } catch (error) {
    if (isMissingActionsApi(error)) {
      return null
    }
    throw error
  }
  // A link that points at another run's job would show the wrong logs.
  if (!job || job.run_id !== giteaRunId) {
    return null
  }
  const canHaveLog = check.status !== 'queued' && check.conclusion !== 'skipped'
  const log = canHaveLog
    ? await requestGiteaText(repo, `${repoPath(repo)}/actions/jobs/${giteaJobId}/logs`, {
        timeoutMs: LOG_TIMEOUT_MS
      }).catch((error: unknown) => {
        if (isMissingActionsApi(error)) {
          return null
        }
        throw error
      })
    : null
  const tail = log ? logTail(log) : ''
  const detailsJob: PRCheckJob = {
    id: giteaJobId,
    name: job.name ?? check.name,
    status: job.status ?? null,
    conclusion: job.conclusion ?? null,
    startedAt: job.started_at ?? null,
    completedAt: job.completed_at ?? null,
    url: job.html_url ?? check.url,
    logTail: tail || null,
    logState: log === null ? 'not_requested' : tail ? 'available' : 'empty',
    steps: (job.steps ?? []).map((step) => ({
      name: step.name ?? '',
      status: step.status ?? null,
      conclusion: step.conclusion ?? null,
      startedAt: step.started_at ?? null,
      completedAt: step.completed_at ?? null
    }))
  }
  return {
    name: check.name,
    // Keep the row's state so a poll that returns the same state reuses these details.
    status: check.status,
    conclusion: check.conclusion,
    url: check.url,
    detailsUrl: check.url,
    startedAt: detailsJob.startedAt,
    completedAt: detailsJob.completedAt,
    title: null,
    summary: null,
    text: null,
    annotations: [],
    jobs: [detailsJob]
  }
}

const RERUNNABLE_CONCLUSIONS = new Set(['failure', 'cancelled', 'timed_out'])

/** Re-runs the failed jobs of every Actions run behind a failed status on the review head. */
export async function rerunGiteaFailedChecks(
  repo: GiteaRepoRef,
  headSha: string,
  reviewUrl: string
): Promise<HostedReviewRerunFailedChecksResult> {
  const checks = await getGiteaReviewChecks(repo, headSha, reviewUrl)
  const runIds = new Set(
    checks.flatMap((check) =>
      check.giteaRunId && RERUNNABLE_CONCLUSIONS.has(check.conclusion ?? '')
        ? [check.giteaRunId]
        : []
    )
  )
  if (runIds.size === 0) {
    return { ok: false, error: 'Re-run failed: no failed Gitea Actions jobs on this commit.' }
  }
  for (const runId of runIds) {
    await requestGiteaJson(repo, `${repoPath(repo)}/actions/runs/${runId}/rerun-failed-jobs`, {
      method: 'POST',
      timeoutMs: RERUN_TIMEOUT_MS
    })
  }
  return { ok: true }
}
