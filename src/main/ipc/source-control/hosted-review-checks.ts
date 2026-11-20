import { ipcMain } from 'electron'
import type { IpcHandleRegistrar } from '../lazy-ipc-handle-group'

import type { Store } from '../../persistence/loading-store/store'
import {
  getHostedReviewCheckDetails,
  getHostedReviewChecks,
  rerunFailedHostedReviewChecks
} from '../../source-control/hosted-review-checks'
import type {
  HostedReviewCheckDetailsArgs,
  HostedReviewChecksArgs
} from '../../../shared/source-control/hosted-review/hosted-review-checks'
import { getLocalProjectGhExecOptions } from '../../workspaces/execution-host/project-runtime-git-options'
import { getStoredRepoExecutionHostId } from '../../workspaces/execution-host/repo-execution-host'
import { assertRegisteredRepo } from './hosted-review'

export function registerHostedReviewCheckHandlers(
  store: Store,
  ipc: IpcHandleRegistrar = ipcMain
): void {
  ipc.handle('hostedReview:checks', async (_event, args: HostedReviewChecksArgs) => {
    const repo = assertRegisteredRepo(args.repoPath, store, args.repoId)
    return getHostedReviewChecks(
      repo.path,
      {
        provider: args.provider,
        number: args.number,
        headSha: args.headSha,
        reviewUrl: args.reviewUrl
      },
      getStoredRepoExecutionHostId(repo),
      { localGitExecOptions: getLocalProjectGhExecOptions(store, repo) }
    )
  })

  ipc.handle('hostedReview:checkDetails', async (_event, args: HostedReviewCheckDetailsArgs) => {
    const repo = assertRegisteredRepo(args.repoPath, store, args.repoId)
    return getHostedReviewCheckDetails(
      repo.path,
      { provider: args.provider, check: args.check },
      getStoredRepoExecutionHostId(repo),
      { localGitExecOptions: getLocalProjectGhExecOptions(store, repo) }
    )
  })

  ipc.handle('hostedReview:rerunFailedChecks', async (_event, args: HostedReviewChecksArgs) => {
    const repo = assertRegisteredRepo(args.repoPath, store, args.repoId)
    return rerunFailedHostedReviewChecks(
      repo.path,
      {
        provider: args.provider,
        number: args.number,
        headSha: args.headSha,
        reviewUrl: args.reviewUrl
      },
      getStoredRepoExecutionHostId(repo),
      {
        localGitExecOptions: {
          ...getLocalProjectGhExecOptions(store, repo),
          admissionTier: 'interactive' as const
        }
      }
    )
  })
}
