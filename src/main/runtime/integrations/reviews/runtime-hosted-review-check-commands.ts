import type { PRCheckRunDetails } from '../../../../shared/github/checks/check-types'
import type {
  HostedReviewCheckDetailsInput,
  HostedReviewChecksInput,
  HostedReviewChecksResult,
  HostedReviewRerunFailedChecksResult
} from '../../../../shared/source-control/hosted-review/hosted-review-checks'
import {
  getHostedReviewCheckDetails,
  getHostedReviewChecks,
  rerunFailedHostedReviewChecks
} from '../../../source-control/hosted-review-checks'
import { getStoredRepoExecutionHostId } from '../../../workspaces/execution-host/repo-execution-host'
import type {
  HostedReviewTargetArgs,
  RuntimeHostedReviewCommandsDeps
} from './runtime-hosted-review-commands'

type Deps = Pick<RuntimeHostedReviewCommandsDeps, 'resolveTarget' | 'getExecutionOptions'>

export type ChecksArgs = HostedReviewChecksInput & HostedReviewTargetArgs
export type CheckDetailsArgs = HostedReviewCheckDetailsInput & HostedReviewTargetArgs

export async function checks(deps: Deps, args: ChecksArgs): Promise<HostedReviewChecksResult> {
  const { repo, repoPath } = await deps.resolveTarget(args)
  return getHostedReviewChecks(
    repoPath,
    {
      provider: args.provider,
      number: args.number,
      headSha: args.headSha,
      reviewUrl: args.reviewUrl
    },
    getStoredRepoExecutionHostId(repo),
    deps.getExecutionOptions(repo) ?? {}
  )
}

export async function checkDetails(
  deps: Deps,
  args: CheckDetailsArgs
): Promise<PRCheckRunDetails | null> {
  const { repo, repoPath } = await deps.resolveTarget(args)
  return getHostedReviewCheckDetails(
    repoPath,
    { provider: args.provider, check: args.check },
    getStoredRepoExecutionHostId(repo),
    deps.getExecutionOptions(repo) ?? {}
  )
}

export async function rerunFailedChecks(
  deps: Deps,
  args: ChecksArgs
): Promise<HostedReviewRerunFailedChecksResult> {
  const { repo, repoPath } = await deps.resolveTarget(args)
  return rerunFailedHostedReviewChecks(
    repoPath,
    {
      provider: args.provider,
      number: args.number,
      headSha: args.headSha,
      reviewUrl: args.reviewUrl
    },
    getStoredRepoExecutionHostId(repo),
    deps.getExecutionOptions(repo, 'interactive') ?? {}
  )
}
