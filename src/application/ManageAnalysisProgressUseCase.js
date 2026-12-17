import { extractPeriodsFromMarkdown } from '../domain/utils/periodParser.js';

/**
 * ManageAnalysisProgressUseCase
 * Orchestrates tracking which quarterly/monthly analyses have been reviewed
 * by the user, plus SHA-keyed caching of each asset's period list.
 */
export class ManageAnalysisProgressUseCase {
  /**
   * @param {import('../domain/repositories/AnalysisProgressRepository.js').AnalysisProgressRepository} progressRepository
   */
  constructor(progressRepository) {
    this.progressRepository = progressRepository;
  }

  /**
   * Extracts period entries from a historical analysis markdown string.
   * @param {string} markdown
   * @returns {Array<{ id: string, label: string, heading: string }>}
   */
  extractPeriods(markdown) {
    return extractPeriodsFromMarkdown(markdown);
  }

  /**
   * Builds the full progress status for an asset given its list of periods.
   * @param {string} assetId
   * @param {Array<{ id: string, label: string, heading: string }>} periods
   */
  getAssetStatus(assetId, periods = []) {
    const analyzedMap = this.progressRepository.getAnalyzedMap()[assetId] || {};
    const enriched = periods.map(p => ({
      ...p,
      analyzed: Boolean(analyzedMap[p.id]),
    }));

    const total = enriched.length;
    const analyzedCount = enriched.filter(p => p.analyzed).length;
    const pendingCount = total - analyzedCount;

    return {
      periods: enriched,
      total,
      analyzedCount,
      pendingCount,
      allAnalyzed: total > 0 && pendingCount === 0,
    };
  }

  /**
   * Returns cached status for a report if its history SHA matches the cache.
   * Returns null if the asset has no history file or needs to be fetched.
   * @param {import('../domain/entities/Report.js').Report} report
   */
  getCachedAssetStatus(report) {
    if (!report?.id) return null;
    if (!report.files?.history) {
      return this.getAssetStatus(report.id, []);
    }
    const cached = this.progressRepository.getCachedPeriods(report.id, report.historySha);
    if (!cached) return null;
    return this.getAssetStatus(report.id, cached);
  }

  /**
   * Parses a report's historical markdown, updates the SHA cache, and returns its status.
   * @param {import('../domain/entities/Report.js').Report} report
   * @param {string} markdown
   */
  syncAssetFromMarkdown(report, markdown) {
    const periods = this.extractPeriods(markdown);
    if (report?.id && report?.historySha) {
      this.progressRepository.saveCachedPeriods(report.id, report.historySha, periods);
    }
    return this.getAssetStatus(report.id, periods);
  }

  /**
   * Marks or unmarks a single period for an asset.
   * @param {string} assetId
   * @param {string} periodId
   * @param {boolean} analyzed
   * @param {Array<{ id: string, label: string, heading: string }>} [periods]
   */
  togglePeriod(assetId, periodId, analyzed, periods = null) {
    this.progressRepository.setAnalyzed(assetId, periodId, analyzed);
    if (Array.isArray(periods)) {
      return this.getAssetStatus(assetId, periods);
    }
    return null;
  }

  /**
   * Marks or unmarks all periods of an asset at once.
   * @param {string} assetId
   * @param {Array<{ id: string, label: string, heading: string }>} periods
   * @param {boolean} [analyzed=true]
   */
  markAll(assetId, periods, analyzed = true) {
    const ids = (periods || []).map(p => p.id);
    this.progressRepository.setManyAnalyzed(assetId, ids, analyzed);
    return this.getAssetStatus(assetId, periods);
  }

  /**
   * Background-scans reports that don't yet have a fresh SHA cache entry,
   * fetching only their `analise_historica_*.md` file with bounded concurrency.
   *
   * @param {import('../domain/entities/Report.js').Report[]} reports
   * @param {import('../domain/repositories/ReportRepository.js').ReportRepository} reportRepository
   * @param {object} [options]
   * @param {number} [options.concurrency=5]
   * @param {function(string, object): void} [options.onAssetStatus]
   * @param {function(): boolean} [options.isCancelled]
   */
  async scanReports(reports, reportRepository, options = {}) {
    const {
      concurrency = 5,
      onAssetStatus = null,
      isCancelled = () => false,
    } = options;

    const toFetch = [];

    for (const report of reports || []) {
      const cachedStatus = this.getCachedAssetStatus(report);
      if (cachedStatus) {
        onAssetStatus?.(report.id, cachedStatus);
      } else if (report.files?.history) {
        toFetch.push(report);
      }
    }

    if (!toFetch.length) return;

    let cursor = 0;
    const worker = async () => {
      while (cursor < toFetch.length && !isCancelled()) {
        const report = toFetch[cursor++];
        try {
          const markdown = await reportRepository.getReportHistory(report);
          if (isCancelled()) return;
          const status = this.syncAssetFromMarkdown(report, markdown);
          onAssetStatus?.(report.id, status);
        } catch (err) {
          console.warn(`[ManageAnalysisProgressUseCase] Falha ao verificar períodos de ${report.id}:`, err);
        }
      }
    };

    const workers = Array.from(
      { length: Math.min(concurrency, toFetch.length) },
      () => worker(),
    );
    await Promise.all(workers);
  }
}
