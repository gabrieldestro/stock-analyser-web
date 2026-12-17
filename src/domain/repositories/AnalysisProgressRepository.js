/**
 * AnalysisProgressRepository — Abstract base class / contract
 * Persists which periods (quarters / monthly reports) of each asset
 * have been marked as analyzed, plus a cache of extracted periods per file SHA.
 */
export class AnalysisProgressRepository {
  /**
   * Returns a map of `{ [assetId]: { [periodId]: isoTimestamp } }`.
   * @returns {Record<string, Record<string, string>>}
   */
  getAnalyzedMap() {
    throw new Error('Não implementado: getAnalyzedMap()');
  }

  /**
   * Checks whether a specific period of an asset is marked as analyzed.
   * @param {string} assetId
   * @param {string} periodId
   * @returns {boolean}
   */
  isAnalyzed(assetId, periodId) {
    throw new Error('Não implementado: isAnalyzed()');
  }

  /**
   * Marks or unmarks a single period of an asset.
   * @param {string} assetId
   * @param {string} periodId
   * @param {boolean} analyzed
   */
  setAnalyzed(assetId, periodId, analyzed) {
    throw new Error('Não implementado: setAnalyzed()');
  }

  /**
   * Marks or unmarks multiple periods of an asset at once.
   * @param {string} assetId
   * @param {string[]} periodIds
   * @param {boolean} analyzed
   */
  setManyAnalyzed(assetId, periodIds, analyzed) {
    throw new Error('Não implementado: setManyAnalyzed()');
  }

  /**
   * Returns cached periods for an asset if the SHA matches, or null.
   * @param {string} assetId
   * @param {string|null} sha
   * @returns {Array<{ id: string, label: string, heading: string }> | null}
   */
  getCachedPeriods(assetId, sha) {
    throw new Error('Não implementado: getCachedPeriods()');
  }

  /**
   * Saves extracted periods for an asset keyed by its history file SHA.
   * @param {string} assetId
   * @param {string|null} sha
   * @param {Array<{ id: string, label: string, heading: string }>} periods
   */
  saveCachedPeriods(assetId, sha, periods) {
    throw new Error('Não implementado: saveCachedPeriods()');
  }
}
