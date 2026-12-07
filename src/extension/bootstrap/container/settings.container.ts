/**
 * The settings services, on the one repository that reads VS Code's configuration.
 *
 * @module
 */
import { SettingsService } from '@/domain/service/shared/settings.service'
import { AppearanceSettingsService } from '@/domain/service/shared/appearance-settings.service'
import { PaintPreferencesService } from '@/domain/service/paint/editor/paint-preferences.service'
import { VsCodeSettingsRepository } from '@/infrastructure/vscode/shared/settings.vscode-repository'
import type { Services } from '@/extension/bootstrap/services'

/**
 * Creates the behaviour, appearance and Paint settings services.
 *
 * @returns The three services.
 */
export function settingsServices(): Pick<Services, 'settings' | 'appearance' | 'paintPreferences'> {
  const repository: VsCodeSettingsRepository = new VsCodeSettingsRepository()
  return { settings: new SettingsService(repository), appearance: new AppearanceSettingsService(repository), paintPreferences: new PaintPreferencesService(repository) }
}
