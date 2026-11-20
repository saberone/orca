import React, { useState } from 'react'
import { LoaderCircle, RotateCcw } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { useTranslate } from '@/i18n/use-translate'
import type { Repo } from '../../../../../../shared/repository/repo-types'
import type { HostedReviewInfo } from '../../../../../../shared/source-control/hosted-review/hosted-review-contracts'
import { useHostedReviewChecks } from '../review-data/use-hosted-review-checks'
import { rerunHostedReviewFailedChecks } from '../review-data/hosted-review-checks-client'
import { ChecksList } from './checks-list'
import { isFailedCheck } from './check-details-model'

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
  const t = useTranslate()
  const { checks, loading, error, contextKey, loadDetails, reload } = useHostedReviewChecks({
    repo,
    review,
    hostedReviewCacheKey,
    enabled: isPanelVisible
  })
  const [rerunning, setRerunning] = useState(false)
  const canRerun =
    repo && review.headSha && checks.some((check) => check.giteaRunId && isFailedCheck(check))

  const handleRerun = async (): Promise<void> => {
    if (!repo || !review.headSha || rerunning) {
      return
    }
    setRerunning(true)
    const result = await rerunHostedReviewFailedChecks(repo, {
      provider: review.provider,
      number: review.number,
      headSha: review.headSha,
      reviewUrl: review.url
    }).catch((error: unknown) => ({
      ok: false as const,
      error: error instanceof Error ? error.message : String(error)
    }))
    setRerunning(false)
    reload()
    if (result.ok) {
      toast.success(
        t(
          'auto.components.right.sidebar.ChecksPanel.rerunFailedJobsStarted',
          'Failed jobs are running again'
        )
      )
    } else {
      toast.error(result.error)
    }
  }

  return (
    <>
      {canRerun && (
        <div className="flex justify-end border-b border-border px-3 py-1.5">
          <Button
            type="button"
            variant="ghost"
            size="xs"
            onClick={() => void handleRerun()}
            disabled={rerunning}
          >
            {rerunning ? (
              <LoaderCircle className="size-3.5 animate-spin" />
            ) : (
              <RotateCcw className="size-3.5" />
            )}
            {rerunning
              ? t('auto.components.right.sidebar.ChecksPanel.rerunningFailedJobs', 'Re-running...')
              : t(
                  'auto.components.right.sidebar.ChecksPanel.rerunFailedJobs',
                  'Re-run failed jobs'
                )}
          </Button>
        </div>
      )}
      <ChecksList
        checks={checks}
        checksError={error}
        checksLoading={loading}
        checkDetailsContextKey={contextKey}
        onLoadCheckDetails={loadDetails}
      />
    </>
  )
}
