/**
 * The catalog view: the host's softwares, their releases, images and links, and the CI repositories.
 *
 * @packageDocumentation
 */

import type { SoftwareLink, Release, Software, SoftwareField } from '@/domain/model/host/catalog.model'
import type { Host } from '@/domain/model/host/host.model'
import type { SoftwareImage } from '@/domain/model/host/image.model'
import type { CiRepository } from '@/domain/model/host/pipeline.model'
import type { Platform } from '@/domain/model/host/platform.model'
import type { PublicSoftware } from '@/domain/model/host/fork.model'
import type { CatalogOverview, CatalogService } from '@/domain/service/catalog/catalog.service'
import type { CloneService } from '@/domain/service/catalog/clone.service'
import type { HostService } from '@/domain/service/host/host.service'
import type { ImageService } from '@/domain/service/catalog/image.service'
import type { PlatformService } from '@/domain/service/host/platform.service'
import type { PlayService } from '@/domain/service/play/play.service'
import { Dialogs } from '@/extension/ui/shared/dialogs'
import type { ProjectRegistry } from '@/extension/workspace/project/project.registry'
import { t } from '@/extension/ui/shared/l10n'
import { ForkNode } from '@/extension/view/catalog/fork.node'
import { ReleaseNode } from '@/extension/view/catalog/release.node'
import { TreeNode } from '@/extension/view/shared/tree.node'
import type { TreeView } from '@/extension/view/shared/tree.provider'
import type { AppearanceSettingsService } from '@/domain/service/shared/appearance-settings.service'
import type { CatalogGrouping } from '@/domain/model/shared/toolbox-settings.model'
import { CatalogGroups, type CatalogGroup } from '@/domain/model/catalog/catalog-groups.model'

/** The data of a software field node, for `warpengine.editSoftwareField`. */
export interface FieldData {
  /** The software. */
  readonly software: Software
  /** The field to change. */
  readonly field: SoftwareField
}

/** The data of an image node, for the gallery commands. */
export interface ImageData {
  /** The software the image belongs to. */
  readonly software: Software
  /** The image. */
  readonly image: SoftwareImage
}

/** What {@link CatalogTreeView} reads. */
export interface CatalogTreeDependencies {
  /** The current host. */
  readonly hosts: HostService
  /** The host's catalog. */
  readonly catalog: CatalogService
  /** The platform labels. */
  readonly platforms: PlatformService
  /** The play links of the releases. */
  readonly play: PlayService
  /** The image galleries. */
  readonly images: ImageService
  /** The current project, whose software is shown first. */
  readonly projects: ProjectRegistry
  /** The public catalog: sources, whether forking is allowed, the forks. */
  readonly sources: CloneService
  /** How the softwares are grouped. */
  readonly appearance: AppearanceSettingsService
}

/**
 * The content of the catalog view (`warpengine.catalog`): the host and the signed-in principal, the current project's
 * software (expanded), the softwares by platform with their fields, releases (with the asset checklist), images and links,
 * and the CI repositories.
 */
export class CatalogTreeView implements TreeView {
  private readonly hosts: HostService
  private readonly catalog: CatalogService
  private readonly platforms: PlatformService
  private readonly play: PlayService
  private readonly images: ImageService
  private readonly projects: ProjectRegistry
  private readonly sources: CloneService
  private readonly appearance: AppearanceSettingsService
  private published: ReadonlyMap<string, PublicSoftware> = new Map<string, PublicSoftware>()

  /**
   * Creates the view.
   *
   * @param deps - What it reads.
   */
  public constructor(deps: CatalogTreeDependencies) {
    this.hosts = deps.hosts
    this.catalog = deps.catalog
    this.platforms = deps.platforms
    this.play = deps.play
    this.images = deps.images
    this.projects = deps.projects
    this.sources = deps.sources
    this.appearance = deps.appearance
  }

  /**
   * Returns the host, the current project's software (when it is in the catalog), the softwares and the CI repositories nodes;
   * sets the `warpengine.signedIn` context key. Reads the public catalog too, for the Clone… and Fork… entries and the
   * *Forks* nodes.
   *
   * @returns The root nodes; none without a host or a sign-in.
   */
  public async roots(): Promise<TreeNode[]> {
    const host: Host | null = this.hosts.current()
    if (!host) return []
    const signedIn: boolean = await this.catalog.isSignedIn()
    await Dialogs.setContext('warpengine.signedIn', signedIn)
    const overview: CatalogOverview | null = signedIn ? await this.catalog.overview() : null
    if (!overview) return []
    this.published = await this.sources.softwares()
    const described: Platform[] = await this.platforms.all().catch((): Platform[] => [])
    return [this.hostNode(host, overview), ...this.projectNode(overview, described), this.softwaresNode(overview, described), this.ciRepositoriesNode()]
  }

  private projectNode(overview: CatalogOverview, described: readonly Platform[]): TreeNode[] {
    const name: string | undefined = this.projects.current()?.name
    const software: Software | undefined = overview.softwares.find((item: Software) => item.name === name)
    if (!software) return []
    const platform: Platform | null = described.find((item: Platform) => item.name === software.platform) ?? null
    return [this.softwareNode(software, platform, true)]
  }

  private hostNode(host: Host, overview: CatalogOverview): TreeNode {
    return new TreeNode(host.name, {
      description: overview.principal?.label ?? '', icon: 'server',
      tooltip: `${host.url}\n${(overview.principal?.scopes ?? []).join(', ')}`, command: TreeNode.openUrl(host.url), context: 'link'
    })
  }

  private softwaresNode(overview: CatalogOverview, described: readonly Platform[]): TreeNode {
    const grouping: CatalogGrouping = this.appearance.catalogGrouping()
    const groups: CatalogGroup[] | null = CatalogGroups.of(overview.softwares, grouping)
    const platformOf = (name: string): Platform | null => described.find((item: Platform) => item.name === name) ?? null
    const node = (software: Software): TreeNode => this.softwareNode(software, platformOf(software.platform))
    return new TreeNode(t('Softwares'), {
      description: String(overview.softwares.length), icon: 'library', expanded: true,
      load: (): TreeNode[] => groups === null ? CatalogGroups.byTitle(overview.softwares).map(node) : groups.map((group: CatalogGroup) => new TreeNode(
        CatalogTreeView.groupLabel(group.key, grouping, platformOf), { description: String(group.softwares.length), icon: grouping === 'platform' ? 'circuit-board' : 'folder', load: (): TreeNode[] => group.softwares.map(node) }))
    })
  }

  private static groupLabel(key: string, grouping: CatalogGrouping, platformOf: (name: string) => Platform | null): string {
    if (key === '') return grouping === 'status' ? t('No status') : t('No category')
    return grouping === 'platform' ? platformOf(key)?.label ?? key : key
  }

  private ciRepositoriesNode(): TreeNode {
    return new TreeNode(t('CI repositories'), {
      icon: 'server-process',
      load: async (): Promise<TreeNode[]> => (await this.catalog.ciRepositories()).map((ciRepository: CiRepository) => new TreeNode(`${ciRepository.repoOwner}/${ciRepository.repoName}`, {
        description: `${ciRepository.platform}${ciRepository.active ? '' : ` · ${t('inactive')}`}`, icon: ciRepository.active ? 'server-process' : 'circle-slash',
        context: 'ciRepository', data: ciRepository
      }))
    })
  }

  private softwareNode(software: Software, platform: Platform | null, current: boolean = false): TreeNode {
    const description = `${software.name} · ${software.status ?? t('no status')}`
    const published: PublicSoftware | undefined = this.published.get(software.name)
    return new TreeNode(software.title, {
      description: current ? `${description} · ${t('this project')}` : description, icon: current ? 'star-full' : 'game',
      context: `software${ForkNode.context(published)}`, data: software, expanded: current,
      load: (): TreeNode[] => [
        ...CatalogTreeView.fields(software), this.releasesNode(software, platform), this.imagesNode(software), this.linksNode(software),
        ...ForkNode.forks(published, async (name: string) => this.sources.forks(name))
      ]
    })
  }

  private releasesNode(software: Software, platform: Platform | null): TreeNode {
    return new TreeNode(t('Releases'), {
      icon: 'versions',
      load: async (): Promise<TreeNode[]> => (await this.catalog.releases(software)).map((release: Release) =>
        ReleaseNode.create({ release, name: software.name, platform }, this.play.playUrl(software.name, release.version)))
    })
  }

  private imagesNode(software: Software): TreeNode {
    return new TreeNode(t('Images'), {
      icon: 'file-media', context: 'images', data: software,
      load: async (): Promise<TreeNode[]> => {
        const base: string = this.hosts.current()?.url ?? ''
        return (await this.images.images(software)).map((image: SoftwareImage, index: number) => new TreeNode(`#${String(index + 1)}`, {
          description: [image.isDefault ? t('default') : '', image.origin === 'sync' ? t('by sync') : ''].filter(Boolean).join(' · '),
          icon: image.isDefault ? 'star-full' : 'file-media', context: 'image link', data: { software, image } satisfies ImageData,
          command: image.url ? TreeNode.openUrl(`${base}${image.url}`) : undefined
        }))
      }
    })
  }

  private linksNode(software: Software): TreeNode {
    return new TreeNode(t('Links'), {
      icon: 'link',
      load: async (): Promise<TreeNode[]> => (await this.catalog.links(software)).map((link: SoftwareLink) =>
        new TreeNode(link.label, { description: link.url, icon: 'link-external', command: TreeNode.openUrl(link.url), context: 'link' }))
    })
  }

  private static fields(software: Software): TreeNode[] {
    const values: [SoftwareField, string][] = [
      ['title', software.title], ['status', software.status ?? '—'], ['category', software.category ?? '—'],
      ['highlighted', software.highlighted ? t('yes') : t('no')]
    ]
    return values.map(([field, value]) => new TreeNode(field, { description: value, icon: 'symbol-field', context: 'field', data: { software, field } satisfies FieldData }))
  }
}
