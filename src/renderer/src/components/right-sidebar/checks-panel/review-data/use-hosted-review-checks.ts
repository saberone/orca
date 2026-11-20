import { useCallback, useEffect, useRef, useState } from 'react'
import {
  ChecksDetailPollingPolicy,
  nextChecksPollBackoffMs
} from '../../../../../../shared/github/checks/checks-detail-polling-policy'
import type { PRCheckDetail } from '../../../../../../shared/github/checks/check-types'
import type { Repo } from '../../../../../../shared/repository/repo-types'
import type { HostedReviewInfo } from '../../../../../../shared/source-control/hosted-review/hosted-review-contracts'
import { getPRRefreshOwnerRuntimeEnvironmentId } from '@/store/github/repositories/repository-routing'
import { hostPRAutoRefreshCadence } from '@/store/github/refresh/remote-host-pr-auto-refresh-cadence'
import { useAppStore } from '@/store/index'
import { installWindowVisibilityTimeoutPoller } from '@/lib/window-activity/window-visibility-timeout-poller'
import { loadHostedReviewCheckDetails, loadHostedReviewChecks } from './hosted-review-checks-client'

type HostedReviewChecksState = {
  contextKey: string
  checks: PRCheckDetail[]
  loading: boolean
  error: string | null
  loaded: boolean
}

/** Checks for providers read through the provider-neutral endpoint (Gitea). */
export function useHostedReviewChecks({
  repo,
  review,
  hostedReviewCacheKey,
  enabled
}: {
  repo: Repo | null | undefined
  review: HostedReviewInfo | null
  hostedReviewCacheKey: string
  enabled: boolean
}) {
  const headSha = review?.headSha ?? null
  const contextKey =
    enabled && repo && review && headSha
      ? `${review.provider}:${repo.id}:${review.number}:${headSha}`
      : ''
  // The panel's Refresh and post-action rereads bump this; checks follow them.
  const providerReadGeneration = useAppStore((s) =>
    hostedReviewCacheKey
      ? (s.hostedReviewCache[hostedReviewCacheKey]?.providerReadGeneration ?? 0)
      : 0
  )
  const [state, setState] = useState<HostedReviewChecksState>({
    contextKey,
    checks: [],
    loading: false,
    error: null,
    loaded: false
  })
  if (state.contextKey !== contextKey) {
    setState({ contextKey, checks: [], loading: Boolean(contextKey), error: null, loaded: false })
  }
  const [reloadNonce, setReloadNonce] = useState(0)
  const reviewRef = useRef(review)
  const targetRef = useRef({ repo, hostedReviewCacheKey })
  // Fields beyond the context key are read through refs so polls do not restart; this runs before the poll effect.
  useEffect(() => {
    reviewRef.current = review
    targetRef.current = { repo, hostedReviewCacheKey }
  })

  useEffect(() => {
    const { repo: pollRepo, hostedReviewCacheKey: cacheKey } = targetRef.current
    const pollReview = reviewRef.current
    const pollHeadSha = pollReview?.headSha ?? null
    if (!contextKey || !pollRepo || !pollReview || !pollHeadSha) {
      return
    }
    const policy = new ChecksDetailPollingPolicy()
    let backoffMs = 60_000
    let previousSignature = ''
    let cancelled = false
    const provider = pollReview.provider
    const ownerCadence = () =>
      hostPRAutoRefreshCadence(
        getPRRefreshOwnerRuntimeEnvironmentId({
          cacheKey,
          executionHostId: pollRepo.executionHostId ?? null
        })
      )
    const read = async () => {
      setState((current) =>
        current.contextKey === contextKey ? { ...current, loading: true } : current
      )
      const result = await loadHostedReviewChecks(pollRepo, {
        provider,
        number: pollReview.number,
        headSha: pollHeadSha,
        reviewUrl: pollReview.url
      }).catch((error: unknown) => ({
        ok: false as const,
        error: error instanceof Error ? error.message : String(error)
      }))
      if (cancelled) {
        return
      }
      if (result.ok) {
        const signature = policy.accept(result.checks)
        backoffMs = nextChecksPollBackoffMs(
          backoffMs,
          signature === previousSignature ? 'unchanged' : 'changed'
        )
        previousSignature = signature
        setState({ contextKey, checks: result.checks, loading: false, error: null, loaded: true })
      } else {
        policy.fail()
        backoffMs = nextChecksPollBackoffMs(backoffMs, 'failed')
        setState((current) => ({ ...current, contextKey, loading: false, error: result.error }))
      }
    }
    // Pauses while the window is hidden and honors the owning host's PR auto-refresh cadence.
    const stopPolling = installWindowVisibilityTimeoutPoller({
      run: read,
      getDelayMs: () =>
        policy.delayMs(
          reviewRef.current?.state,
          reviewRef.current?.status,
          backoffMs,
          ownerCadence()
        )
    })
    return () => {
      cancelled = true
      stopPolling()
    }
  }, [contextKey, providerReadGeneration, reloadNonce])

  const provider = review?.provider ?? null
  const loadDetails = useCallback(
    (check: PRCheckDetail) =>
      repo && provider
        ? loadHostedReviewCheckDetails(repo, provider, check)
        : Promise.resolve(null),
    [provider, repo]
  )

  return {
    checks: state.checks,
    loading: state.loading,
    error: state.error,
    // The list auto-expands the first failure when its context key changes, so key it to the first result.
    contextKey: state.loaded ? contextKey : `${contextKey}#loading`,
    loadDetails,
    reload: useCallback(() => setReloadNonce((value) => value + 1), [])
  }
}
