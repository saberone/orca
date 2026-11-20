import { cancelUnreadResponseBody } from '../lib/unread-response-body'
import { HostedReviewApiRequestError } from '../source-control/hosted-review-api-request'
import { giteaAuthHeadersForBaseUrl } from './auth-config'
import { configuredApiBaseUrl, giteaApiUrl } from './client'
import type { GiteaRepoRef } from './repository-ref'

export type GiteaApiRequestOptions = {
  method?: 'GET' | 'POST'
  searchParams?: Record<string, string | number>
  timeoutMs: number
}

/** Unlike client.ts reads, failures throw with the HTTP status so callers can tell a missing API from an outage. */
async function requestGitea(
  repo: GiteaRepoRef,
  path: string,
  options: GiteaApiRequestOptions
): Promise<string> {
  const baseUrl = configuredApiBaseUrl(repo)
  try {
    const response = await fetch(giteaApiUrl(baseUrl, path, options.searchParams), {
      method: options.method ?? 'GET',
      headers: { Accept: 'application/json', ...giteaAuthHeadersForBaseUrl(baseUrl) },
      signal: AbortSignal.timeout(options.timeoutMs)
    })
    if (!response.ok) {
      await cancelUnreadResponseBody(response)
      throw new HostedReviewApiRequestError(`Gitea request failed: HTTP ${response.status}`, {
        status: response.status
      })
    }
    return await response.text()
  } catch (error) {
    // AbortSignal.timeout() rejects with a TimeoutError, not an AbortError.
    if (error instanceof Error && error.name === 'TimeoutError') {
      throw new HostedReviewApiRequestError('Gitea request timed out', { unconfirmed: true })
    }
    throw error
  }
}

export async function requestGiteaJson<T>(
  repo: GiteaRepoRef,
  path: string,
  options: GiteaApiRequestOptions
): Promise<T | null> {
  const text = await requestGitea(repo, path, options)
  // Some Gitea mutations answer with an empty body.
  const data: T | null = text.trim() ? JSON.parse(text) : null
  return data
}

/** Plain-text endpoints such as Actions job logs. */
export function requestGiteaText(
  repo: GiteaRepoRef,
  path: string,
  options: GiteaApiRequestOptions
): Promise<string> {
  return requestGitea(repo, path, options)
}
