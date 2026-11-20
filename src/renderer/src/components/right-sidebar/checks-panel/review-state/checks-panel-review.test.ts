import { describe, expect, it } from 'vitest'
import type { HostedReviewInfo } from '../../../../../../shared/source-control/hosted-review/hosted-review-contracts'
import { selectChecksPanelReview } from './checks-panel-review'

const giteaReview: HostedReviewInfo = {
  provider: 'gitea',
  number: 4,
  title: 'Add checks',
  state: 'open',
  url: 'https://git.example.com/team/repo/pulls/4',
  status: 'failure',
  updatedAt: '2026-11-20T11:07:49Z',
  mergeable: 'MERGEABLE',
  headSha: 'abc123'
}

describe('selectChecksPanelReview', () => {
  it('renders a Gitea review from the hosted lookup', () => {
    expect(
      selectChecksPanelReview({
        hostedReview: giteaReview,
        pr: null,
        linkedPR: null,
        suppressedGitHubPR: null,
        linkedGitLabMR: null,
        linkedBitbucketPR: null,
        linkedAzureDevOpsPR: null,
        linkedGiteaPR: null
      })
    ).toEqual(giteaReview)
  })
})
