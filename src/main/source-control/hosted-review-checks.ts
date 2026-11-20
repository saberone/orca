import type { ExecutionHostId } from '../../shared/execution-host/execution-host'
import type { PRCheckRunDetails } from '../../shared/github/checks/check-types'
import {
  supportsHostedReviewChecks,
  type HostedReviewCheckDetailsInput,
  type HostedReviewChecksInput,
  type HostedReviewChecksResult,
  type HostedReviewRerunFailedChecksResult
} from '../../shared/source-control/hosted-review/hosted-review-checks'
import type { HostedReviewProvider } from '../../shared/source-control/hosted-review/hosted-review-contracts'
import { getForgeProviderById, type ForgeProvider } from './forge-provider'
import type { HostedReviewExecutionOptions } from './hosted-review-git-options'

const UNSUPPORTED_CHECKS_PROVIDER = 'Orca does not load checks for this code host yet.'

function checksProvider(provider: HostedReviewProvider): ForgeProvider | null {
  return supportsHostedReviewChecks(provider) ? getForgeProviderById(provider) : null
}

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error)
}

export async function getHostedReviewChecks(
  repoPath: string,
  input: HostedReviewChecksInput,
  executionHostId: ExecutionHostId,
  options: HostedReviewExecutionOptions = {}
): Promise<HostedReviewChecksResult> {
  const provider = checksProvider(input.provider)
  if (!provider?.getReviewChecks) {
    return { ok: false, error: UNSUPPORTED_CHECKS_PROVIDER }
  }
  try {
    const checks = await provider.getReviewChecks({
      ...options,
      repoPath,
      executionHostId,
      number: input.number,
      headSha: input.headSha,
      reviewUrl: input.reviewUrl
    })
    return { ok: true, checks }
  } catch (error) {
    return { ok: false, error: errorMessage(error) }
  }
}

export async function getHostedReviewCheckDetails(
  repoPath: string,
  input: HostedReviewCheckDetailsInput,
  executionHostId: ExecutionHostId,
  options: HostedReviewExecutionOptions = {}
): Promise<PRCheckRunDetails | null> {
  const provider = checksProvider(input.provider)
  if (!provider?.getReviewCheckDetails) {
    return null
  }
  return provider.getReviewCheckDetails({
    ...options,
    repoPath,
    executionHostId,
    check: input.check
  })
}

export async function rerunFailedHostedReviewChecks(
  repoPath: string,
  input: HostedReviewChecksInput,
  executionHostId: ExecutionHostId,
  options: HostedReviewExecutionOptions = {}
): Promise<HostedReviewRerunFailedChecksResult> {
  const provider = checksProvider(input.provider)
  if (!provider?.rerunFailedReviewChecks) {
    return { ok: false, error: 'Orca does not re-run checks for this code host yet.' }
  }
  try {
    return await provider.rerunFailedReviewChecks({
      ...options,
      repoPath,
      executionHostId,
      number: input.number,
      headSha: input.headSha,
      reviewUrl: input.reviewUrl
    })
  } catch (error) {
    return { ok: false, error: errorMessage(error) }
  }
}
