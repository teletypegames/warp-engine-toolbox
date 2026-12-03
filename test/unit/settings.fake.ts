import type { SettingChange, SettingsRepository, SettingsSubscription } from '@/domain/repository/shared/settings.repository'

export class MemorySettings implements SettingsRepository {
  public readonly values: Map<string, unknown> = new Map<string, unknown>()
  private readonly listeners: ((change: SettingChange) => void)[] = []

  public constructor(values: Record<string, unknown> = {}) {
    for (const [key, value] of Object.entries(values)) this.values.set(key, value)
  }

  public read(key: string): unknown { return this.values.get(key) }

  public async write(key: string, value: unknown): Promise<void> {
    this.values.set(key, value)
    this.listeners.forEach((listener) => { listener({ affects: (changed: string) => key === changed || key.startsWith(`${changed}.`) }) })
    return Promise.resolve()
  }

  public watch(listener: (change: SettingChange) => void): SettingsSubscription {
    this.listeners.push(listener)
    return { dispose: (): void => { this.listeners.splice(this.listeners.indexOf(listener), 1) } }
  }

  public countSet(keys: readonly string[]): number { return keys.filter((key: string) => this.values.has(key)).length }

  public async clear(keys: readonly string[]): Promise<void> {
    for (const key of keys) this.values.delete(key)
    return Promise.resolve()
  }
}
