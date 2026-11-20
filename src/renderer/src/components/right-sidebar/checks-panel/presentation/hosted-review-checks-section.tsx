import React from 'react'
import type { Repo } from '../../../../../../shared/repository/repo-types'
import type { HostedReviewInfo } from '../../../../../../shared/source-control/hosted-review/hosted-review-contracts'
import { useHostedReviewChecks } from '../review-data/use-hosted-review-checks'
import { ChecksList } from './checks-list'

/** Checks for providers loaded through the provider-neutral endpoint; GitHub and GitLab keep their own pipelines. */
export function HostedReviewChecksSection({
  repo,
  review,
  hostedReviewCacheKey,
  isPanelVisible
}: {
  repo: Repo | null | undefined
  review: HostedReviewInfo
  hostedReviewCacheKey: string
  isPanelVisible: boolean
}): React.JSX.Element {
  const { checks, loading, error, contextKey, loadDetails } = useHostedReviewChecks({
    repo,
    review,
    hostedReviewCacheKey,
    enabled: isPanelVisible
  })

  return (
    <ChecksList
      checks={checks}
      checksError={error}
      checksLoading={loading}
      checkDetailsContextKey={contextKey}
      onLoadCheckDetails={loadDetails}
    />
  )
}
