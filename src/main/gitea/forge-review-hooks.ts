import type { ExecutionHostId } from '../../shared/execution-host/execution-host'
import type {
  HostedReviewCheckDetailsHandler,
  HostedReviewChecksHandler,
  HostedReviewRerunFailedChecksHandler
} from '../../shared/source-control/hosted-review/hosted-review-checks'
import { hostedReviewSshConnectionId } from '../source-control/hosted-review-execution-host'
import type { HostedReviewExecutionOptions } from '../source-control/hosted-review-git-options'
import { getGiteaRepoSlug } from './client'
import type { GiteaRepoRef } from './repository-ref'
import {
  getGiteaCheckRunDetails,
  getGiteaReviewChecks,
  rerunGiteaFailedChecks
} from './review-checks'

type GiteaForgeContext = HostedReviewExecutionOptions & {
  repoPath: string
  executionHostId: ExecutionHostId
}

async function requireRepo(context: GiteaForgeContext): Promise<GiteaRepoRef> {
  // Forge APIs run locally; only the git remote read routes to an SSH host.
  const repo = await getGiteaRepoSlug(
    context.repoPath,
    hostedReviewSshConnectionId(context.executionHostId),
    context
  )
  if (!repo) {
    throw new Error('Orca could not resolve the Gitea repository from the git remote.')
  }
  return repo
}

/** Gitea's optional ForgeProvider hooks, kept here so forge-provider.ts only spreads them. */
export const giteaForgeReviewHooks: {
  getReviewChecks: HostedReviewChecksHandler<GiteaForgeContext>
  getReviewCheckDetails: HostedReviewCheckDetailsHandler<GiteaForgeContext>
  rerunFailedReviewChecks: HostedReviewRerunFailedChecksHandler<GiteaForgeContext>
} = {
  getReviewChecks: async (input) =>
    getGiteaReviewChecks(await requireRepo(input), input.headSha, input.reviewUrl),
  getReviewCheckDetails: async (input) =>
    getGiteaCheckRunDetails(await requireRepo(input), input.check),
  rerunFailedReviewChecks: async (input) =>
    rerunGiteaFailedChecks(await requireRepo(input), input.headSha, input.reviewUrl)
}
