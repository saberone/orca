import type { giteaForgeReviewHooks } from './forge-review-hooks'

type GiteaForgeReviewHooks = typeof giteaForgeReviewHooks

const load = async (): Promise<GiteaForgeReviewHooks> =>
  (await import('./forge-review-hooks')).giteaForgeReviewHooks

/** Gitea's review hooks, loaded on first use so the forge registry stays light at startup. */
export const lazyGiteaForgeReviewHooks: GiteaForgeReviewHooks = {
  getReviewChecks: async (input) => (await load()).getReviewChecks(input),
  getReviewCheckDetails: async (input) => (await load()).getReviewCheckDetails(input),
  rerunFailedReviewChecks: async (input) => (await load()).rerunFailedReviewChecks(input)
}
