/**
 * What a flow calls to refresh everything the toolbox shows, without depending on the app level that does it.
 *
 * @module
 */

/** Refreshes everything the toolbox shows; {@link extension/controller/app/refresh.controller!RefreshController} implements it. */
export interface Refresher {
  /**
   * Looks for the local engine, fetches the platforms again, re-reads the projects, refreshes the remote state and
   * redraws every view and the open Dashboard.
   */
  refresh(): Promise<void>
}
