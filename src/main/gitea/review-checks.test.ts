import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { PRCheckDetail } from '../../shared/github/checks/check-types'
import type { GiteaRepoRef } from './repository-ref'
import { getGiteaCheckRunDetails, rerunGiteaFailedChecks } from './review-checks'

const repo: GiteaRepoRef = {
  host: 'git.example.com',
  owner: 'team',
  repo: 'repo',
  apiBaseUrl: 'https://git.example.com/api/v1',
  webBaseUrl: 'https://git.example.com'
}

const check: PRCheckDetail = {
  name: 'ci / build',
  status: 'completed',
  conclusion: 'failure',
  url: 'https://git.example.com/team/repo/actions/runs/12/jobs/34',
  giteaRunId: 12,
  giteaJobId: 34
}

function stubJob(job: Record<string, unknown>): void {
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: URL) =>
      url.pathname === '/api/v1/repos/team/repo/actions/jobs/34'
        ? new Response(JSON.stringify(job), { status: 200 })
        : new Response('', { status: 404 })
    )
  )
}

describe('getGiteaCheckRunDetails', () => {
  beforeEach(() => {
    vi.stubEnv('ORCA_GITEA_API_BASE_URL', '')
    vi.stubEnv('ORCA_GITEA_TOKEN', '')
  })

  afterEach(() => {
    vi.unstubAllGlobals()
    vi.unstubAllEnvs()
  })

  it('maps the Actions job steps', async () => {
    stubJob({
      id: 34,
      run_id: 12,
      name: 'build',
      status: 'completed',
      conclusion: 'failure',
      steps: [
        {
          name: 'Set up job',
          status: 'completed',
          conclusion: 'success',
          started_at: '2026-11-18T10:00:00Z',
          completed_at: '2026-11-18T10:00:05Z'
        },
        { name: 'Run tests', status: 'completed', conclusion: 'failure' }
      ]
    })

    const details = await getGiteaCheckRunDetails(repo, check)

    expect(details?.jobs[0]?.steps).toEqual([
      {
        name: 'Set up job',
        status: 'completed',
        conclusion: 'success',
        startedAt: '2026-11-18T10:00:00Z',
        completedAt: '2026-11-18T10:00:05Z'
      },
      {
        name: 'Run tests',
        status: 'completed',
        conclusion: 'failure',
        startedAt: null,
        completedAt: null
      }
    ])
  })

  it('returns null when the job belongs to a different run', async () => {
    stubJob({ id: 34, run_id: 99, name: 'build', steps: [] })

    expect(await getGiteaCheckRunDetails(repo, check)).toBeNull()
  })
})

describe('rerunGiteaFailedChecks', () => {
  beforeEach(() => {
    vi.stubEnv('ORCA_GITEA_API_BASE_URL', '')
    vi.stubEnv('ORCA_GITEA_TOKEN', '')
  })

  afterEach(() => {
    vi.unstubAllGlobals()
    vi.unstubAllEnvs()
  })

  it('posts one rerun per failed Actions run and none for passing ones', async () => {
    const job = (run: number, id: number) => `/team/repo/actions/runs/${run}/jobs/${id}`
    const posts: string[] = []
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: URL, init?: RequestInit) => {
        if (init?.method === 'POST') {
          posts.push(url.pathname)
          return new Response('', { status: 200 })
        }
        return new Response(
          JSON.stringify({
            statuses: [
              { context: 'ci / build', status: 'failure', target_url: job(12, 34) },
              { context: 'ci / lint', status: 'failure', target_url: job(12, 35) },
              { context: 'ci / e2e', status: 'error', target_url: job(13, 36) },
              { context: 'ci / docs', status: 'success', target_url: job(14, 37) },
              { context: 'ci / slow', status: 'pending', target_url: job(15, 38) },
              { context: 'ci / skip', status: 'skipped', target_url: job(16, 39) }
            ]
          }),
          { status: 200 }
        )
      })
    )

    const result = await rerunGiteaFailedChecks(
      repo,
      'abc123',
      'https://git.example.com/team/repo/pulls/4'
    )

    expect(result).toEqual({ ok: true })
    expect(posts).toEqual([
      '/api/v1/repos/team/repo/actions/runs/12/rerun-failed-jobs',
      '/api/v1/repos/team/repo/actions/runs/13/rerun-failed-jobs'
    ])
  })
})
