/**
 * The Sync view: the local engine's sync partners and what went over.
 *
 * @packageDocumentation
 */

import type { SyncEvent } from '@/domain/model/host/sync.model'
import type { SyncLink } from '@/domain/model/host/sync.model'
import type { LocalEngineService } from '@/domain/service/host/local-engine.service'
import type { SyncService } from '@/domain/service/local/sync.service'
import { Dialogs } from '@/extension/ui/shared/dialogs'
import { t } from '@/extension/ui/shared/l10n'
import { TreeNode } from '@/extension/view/shared/tree.node'
import type { TreeView } from '@/extension/view/shared/tree.provider'

const STATUS_ICONS: Readonly<Record<SyncEvent['status'], string>> = {
  queued: 'clock', running: 'sync', succeeded: 'pass', failed: 'error', skipped: 'circle-slash'
}

/** The content of the Sync view (`warpengine.sync`): each partner with its channels and last sync, and under it the recent push events. */
export class SyncTreeView implements TreeView {
  /**
   * Creates the view.
   *
   * @param local - Whether a local engine runs.
   * @param sync - The sync links and their events.
   */
  public constructor(private readonly local: LocalEngineService, private readonly sync: SyncService) {}

  /**
   * Returns one node per sync link; sets the `warpengine.localEngine` and `warpengine.syncing` context keys.
   *
   * @returns The partner nodes; none without a local engine.
   */
  public async roots(): Promise<TreeNode[]> {
    const local: boolean = this.local.current() !== null
    await Dialogs.setContext('warpengine.localEngine', local)
    if (!local) return []
    const links: SyncLink[] = await this.sync.links()
    await Dialogs.setContext('warpengine.syncing', links.length > 0)
    return links.map((link: SyncLink) => this.linkNode(link))
  }

  private linkNode(link: SyncLink): TreeNode {
    const peer = link.peer
    const state: string = peer.lastError ? t('error') : peer.lastSyncedAt ? t('last sync {0}', SyncTreeView.time(peer.lastSyncedAt)) : t('nothing sent yet')
    return new TreeNode(peer.label, {
      description: `${link.channels.join(' + ')} · ${state}`, icon: peer.lastError ? 'warning' : 'cloud-upload', context: 'syncPeer', data: link,
      tooltip: [link.remoteUrl, peer.lastError ?? ''].filter(Boolean).join('\n'), expanded: true,
      load: async (): Promise<TreeNode[]> => {
        const events: SyncEvent[] = await this.sync.events(link)
        return events.length > 0 ? events.map((event: SyncEvent) => SyncTreeView.eventNode(event)) : [new TreeNode(t('No pushes yet.'), { icon: 'info' })]
      }
    })
  }

  private static eventNode(event: SyncEvent): TreeNode {
    const what: string = event.step === 'images' || event.step?.startsWith('image:') ? t('images') : (event.version ?? '')
    return new TreeNode(`${event.softwareName ?? '?'} ${what}`.trim(), {
      description: `${SyncTreeView.status(event.status)} · ${SyncTreeView.time(event.createdAt)}`, icon: STATUS_ICONS[event.status],
      tooltip: [event.step ?? '', event.message ?? ''].filter(Boolean).join('\n')
    })
  }

  private static status(status: SyncEvent['status']): string {
    const texts: Record<SyncEvent['status'], string> = {
      queued: t('queued'), running: t('running'), succeeded: t('sent'), failed: t('failed'), skipped: t('skipped')
    }
    return texts[status]
  }

  private static time(value: string | null): string {
    if (!value) return ''
    const date: Date = new Date(value)
    return Number.isNaN(date.getTime()) ? value : date.toLocaleString()
  }
}
