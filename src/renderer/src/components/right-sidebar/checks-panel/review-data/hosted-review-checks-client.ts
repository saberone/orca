import { callRuntimeRpc } from '@/runtime/rpc/calls/runtime-rpc-call'
import { hostedReviewRepoOwnerTarget } from '@/store/slices/hosted-review/hosted-review-cache-state'
import type {
  PRCheckDetail,
  PRCheckRunDetails
} from '../../../../../../shared/github/checks/check-types'
import type { Repo } from '../../../../../../shared/repository/repo-types'
import type {
  HostedReviewChecksInput,
  HostedReviewChecksResult,
  HostedReviewRerunFailedChecksResult
} from '../../../../../../shared/source-control/hosted-review/hosted-review-checks'
import type { HostedReviewProvider } from '../../../../../../shared/source-control/hosted-review/hosted-review-contracts'

const CHECKS_TIMEOUT_MS = 30_000
const CHECK_DETAILS_TIMEOUT_MS = 45_000

/** Checks for a provider without a dedicated client, read on the host that owns the repository. */
export function loadHostedReviewChecks(
  repo: Repo,
  input: HostedReviewChecksInput
): Promise<HostedReviewChecksResult> {
  const target = hostedReviewRepoOwnerTarget(repo)
  if (target.kind === 'environment') {
    return callRuntimeRpc<HostedReviewChecksResult>(
      target,
      'hostedReview.checks',
      { repo: repo.id, ...input },
      { timeoutMs: CHECKS_TIMEOUT_MS }
    )
  }
  return window.api.hostedReview.checks({ repoPath: repo.path, repoId: repo.id, ...input })
}

export function loadHostedReviewCheckDetails(
  repo: Repo,
  provider: HostedReviewProvider,
  check: PRCheckDetail
): Promise<PRCheckRunDetails | null> {
  // Only identity fields cross the wire; the host re-reads the job itself.
  const wireCheck: PRCheckDetail = {
    name: check.name,
    status: check.status,
    conclusion: check.conclusion,
    url: check.url,
    ...(check.giteaRunId ? { giteaRunId: check.giteaRunId } : {}),
    ...(check.giteaJobId ? { giteaJobId: check.giteaJobId } : {})
  }
  const target = hostedReviewRepoOwnerTarget(repo)
  if (target.kind === 'environment') {
    return callRuntimeRpc<PRCheckRunDetails | null>(
      target,
      'hostedReview.checkDetails',
      { repo: repo.id, provider, check: wireCheck },
      { timeoutMs: CHECK_DETAILS_TIMEOUT_MS }
    )
  }
  return window.api.hostedReview.checkDetails({
    repoPath: repo.path,
    repoId: repo.id,
    provider,
    check: wireCheck
  })
}

export function rerunHostedReviewFailedChecks(
  repo: Repo,
  input: HostedReviewChecksInput
): Promise<HostedReviewRerunFailedChecksResult> {
  const target = hostedReviewRepoOwnerTarget(repo)
  if (target.kind === 'environment') {
    return callRuntimeRpc<HostedReviewRerunFailedChecksResult>(
      target,
      'hostedReview.rerunFailedChecks',
      { repo: repo.id, ...input },
      { timeoutMs: CHECK_DETAILS_TIMEOUT_MS }
    )
  }
  return window.api.hostedReview.rerunFailedChecks({
    repoPath: repo.path,
    repoId: repo.id,
    ...input
  })
}
