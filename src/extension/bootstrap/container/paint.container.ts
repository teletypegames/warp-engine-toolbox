/**
 * The services of WarpEngine Paint: the sprite files, the project's Paint settings, the export, the import and the
 * Dashboard's integrity check, on the workspace files and `node:zlib`.
 *
 * @module
 */
import { SpriteFileService } from '@/domain/service/paint/file/sprite-file.service'
import { PaintExportService } from '@/domain/service/paint/export/paint-export.service'
import { PaintIntegrityService } from '@/domain/service/paint/export/paint-integrity.service'
import { PaintImportService } from '@/domain/service/paint/import/paint-import.service'
import { PaintProjectService } from '@/domain/service/paint/format/paint-project.service'
import { ZlibCompressionRepository } from '@/infrastructure/zlib/paint/compression.zlib-repository'
import { OverlayFileSystemRepository } from '@/infrastructure/node/project/overlay.file-system-repository'
import type { FileSystemRepository } from '@/domain/repository/project/file-system.repository'
import type { Services } from '@/extension/bootstrap/services'

/**
 * Creates the Paint services.
 *
 * @param files - The workspace file system.
 * @returns The services.
 */
export function paintServices(files: FileSystemRepository): Pick<Services, 'spriteFiles' | 'paintProject' | 'paintExport' | 'paintImport' | 'paintIntegrity'> {
  const compression: ZlibCompressionRepository = new ZlibCompressionRepository()
  const [paintProject, spriteFiles] = [new PaintProjectService(files), new SpriteFileService(files, compression)]
  const paintIntegrity: PaintIntegrityService = new PaintIntegrityService({ files, compression, dryRun: () => new OverlayFileSystemRepository(files) })
  return { spriteFiles, paintProject, paintIntegrity, paintExport: new PaintExportService(files, compression), paintImport: new PaintImportService({ files, sprites: spriteFiles, paintProject }) }
}
