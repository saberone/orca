import type { PRCheckDetail, PRCheckRunDetails } from '../../github/checks/check-types'
import type { HostedReviewProvider } from './hosted-review-contracts'

export type HostedReviewChecksInput = {
  provider: HostedReviewProvider
  number: number
  headSha: string
  /** The review's web URL; resolves server-relative check links. */
  reviewUrl: string
}

export type HostedReviewCheckDetailsInput = {
  provider: HostedReviewProvider
  check: PRCheckDetail
}

export type HostedReviewChecksArgs = HostedReviewChecksInput & { repoPath: string; repoId?: string }

export type HostedReviewCheckDetailsArgs = HostedReviewCheckDetailsInput & {
  repoPath: string
  repoId?: string
}

export type HostedReviewChecksResult =
  | { ok: true; checks: PRCheckDetail[] }
  | { ok: false; error: string }

export type HostedReviewRerunFailedChecksResult = { ok: true } | { ok: false; error: string }

export type HostedReviewChecksHandler<Context> = (
  input: Context & Omit<HostedReviewChecksInput, 'provider'>
) => Promise<PRCheckDetail[]>

export type HostedReviewCheckDetailsHandler<Context> = (
  input: Context & { check: PRCheckDetail }
) => Promise<PRCheckRunDetails | null>

export type HostedReviewRerunFailedChecksHandler<Context> = (
  input: Context & Omit<HostedReviewChecksInput, 'provider'>
) => Promise<HostedReviewRerunFailedChecksResult>

export type HostedReviewChecksProvider = 'gitea'

// Accept wire strings so a newer host's unknown provider token is refused instead of failing schema parsing.
export function supportsHostedReviewChecks(
  provider: string | null | undefined
): provider is HostedReviewChecksProvider {
  return provider === 'gitea'
}

/** The panel's merge and comments run through GitHub/GitLab paths, which checks-endpoint providers lack. */
export function supportsChecksPanelMergeAndComments(provider: HostedReviewProvider): boolean {
  return !supportsHostedReviewChecks(provider)
}
