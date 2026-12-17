import { AnalysisProgressRepository } from '../domain/repositories/AnalysisProgressRepository.js';

/**
 * LocalStorageAnalysisProgress
 * Persists analyzed periods and period-list cache in the browser's localStorage.
 *
 * Storage shapes:
 * - sea_analyzed_periods: { [assetId]: { [periodId]: isoTimestamp } }
 * - sea_periods_cache:    { [assetId]: { sha: string, periods: Array<{ id, label, heading }> } }
 */
export class LocalStorageAnalysisProgress extends AnalysisProgressRepository {
  static ANALYZED_KEY = 'sea_analyzed_periods';
  static CACHE_KEY = 'sea_periods_cache';

  getAnalyzedMap() {
    try {
      const raw = localStorage.getItem(LocalStorageAnalysisProgress.ANALYZED_KEY);
      const parsed = raw ? JSON.parse(raw) : {};
      return parsed && typeof parsed === 'object' ? parsed : {};
    } catch {
      return {};
    }
  }

  isAnalyzed(assetId, periodId) {
    const map = this.getAnalyzedMap();
    return Boolean(map[assetId]?.[periodId]);
  }

  setAnalyzed(assetId, periodId, analyzed) {
    if (!assetId || !periodId) return;
    const map = this.getAnalyzedMap();

    if (analyzed) {
      if (!map[assetId] || typeof map[assetId] !== 'object') {
        map[assetId] = {};
      }
      map[assetId][periodId] = new Date().toISOString();
    } else if (map[assetId]) {
      delete map[assetId][periodId];
      if (!Object.keys(map[assetId]).length) {
        delete map[assetId];
      }
    }

    this._saveAnalyzedMap(map);
  }

  setManyAnalyzed(assetId, periodIds, analyzed) {
    if (!assetId || !Array.isArray(periodIds) || !periodIds.length) return;
    const map = this.getAnalyzedMap();

    if (analyzed) {
      if (!map[assetId] || typeof map[assetId] !== 'object') {
        map[assetId] = {};
      }
      const now = new Date().toISOString();
      for (const periodId of periodIds) {
        if (periodId) map[assetId][periodId] = now;
      }
    } else if (map[assetId]) {
      for (const periodId of periodIds) {
        delete map[assetId][periodId];
      }
      if (!Object.keys(map[assetId]).length) {
        delete map[assetId];
      }
    }

    this._saveAnalyzedMap(map);
  }

  getCachedPeriods(assetId, sha) {
    if (!assetId || !sha) return null;
    try {
      const raw = localStorage.getItem(LocalStorageAnalysisProgress.CACHE_KEY);
      const cache = raw ? JSON.parse(raw) : {};
      const entry = cache?.[assetId];
      if (entry && entry.sha === sha && Array.isArray(entry.periods)) {
        return entry.periods;
      }
      return null;
    } catch {
      return null;
    }
  }

  saveCachedPeriods(assetId, sha, periods) {
    if (!assetId || !sha || !Array.isArray(periods)) return;
    try {
      const raw = localStorage.getItem(LocalStorageAnalysisProgress.CACHE_KEY);
      const cache = raw ? JSON.parse(raw) : {};
      cache[assetId] = { sha, periods };
      localStorage.setItem(LocalStorageAnalysisProgress.CACHE_KEY, JSON.stringify(cache));
    } catch (err) {
      console.error('[LocalStorageAnalysisProgress] Erro ao salvar cache de períodos:', err);
    }
  }

  /** @private */
  _saveAnalyzedMap(map) {
    try {
      localStorage.setItem(LocalStorageAnalysisProgress.ANALYZED_KEY, JSON.stringify(map));
    } catch (err) {
      console.error('[LocalStorageAnalysisProgress] Erro ao salvar progresso:', err);
    }
  }
}
