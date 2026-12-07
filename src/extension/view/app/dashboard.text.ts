/**
 * The texts and command ids of the Dashboard page in the display language, shared by the page's renderer and the
 * renderers of its tabs.
 *
 * @module
 */
import type { Message, Remedy } from '@/domain/model/shared/message.model'

/** The button of a remedy on the page. */
export interface RemedyButton {
  /** The button's text. */
  readonly label: string
  /** The id of the command it runs. */
  readonly command: string
}

/** The texts and command ids the page needs, in the display language. */
export interface DashboardText {
  /**
   * Translates an English text with `{0}` placeholders.
   *
   * @param text - The text.
   * @param args - The placeholder values.
   * @returns The translation.
   */
  readonly t: (text: string, ...args: (string | number)[]) => string
  /**
   * Translates a domain message.
   *
   * @param message - The message.
   * @returns The translation.
   */
  readonly message: (message: Message) => string
  /**
   * Gives the button of a remedy.
   *
   * @param remedy - The remedy.
   * @returns Its label and the command id that performs it.
   */
  readonly remedy: (remedy: Remedy) => RemedyButton
  /**
   * Formats an ISO 8601 time for the reader.
   *
   * @param value - The time, or `null`.
   * @returns The local date and time, or an empty text.
   */
  readonly time: (value: string | null) => string
  /**
   * Formats an ISO 8601 time relative to now, such as *3 hours ago*.
   *
   * @param value - The time, or `null`.
   * @returns The relative time, or an empty text.
   */
  readonly ago: (value: string | null) => string
}
