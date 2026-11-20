import { describe, expect, it } from 'vitest'
import { supportsChecksPanelMergeAndComments } from './hosted-review-checks'

describe('supportsChecksPanelMergeAndComments', () => {
  it('hides the GitHub-backed merge and comments for Gitea reviews only', () => {
    expect(supportsChecksPanelMergeAndComments('gitea')).toBe(false)
    expect(supportsChecksPanelMergeAndComments('github')).toBe(true)
    expect(supportsChecksPanelMergeAndComments('gitlab')).toBe(true)
  })
})
