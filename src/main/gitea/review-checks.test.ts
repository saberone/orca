import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { PRCheckDetail } from '../../shared/github/checks/check-types'
import type { GiteaRepoRef } from './repository-ref'
import { getGiteaCheckRunDetails } from './review-checks'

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
