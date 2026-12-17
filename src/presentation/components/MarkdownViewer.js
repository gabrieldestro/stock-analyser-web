import { parsePeriodHeading } from '../../domain/utils/periodParser.js';

/**
 * MarkdownViewer
 * Renders the three tabs of an asset:
 *   summary  -> resumo_institucional
 *   history  -> analise_historica (with per-period "Analisado" checkboxes & bulk actions)
 *   data     -> indicadores (tables); the chart is handled by DataChart
 */
export class MarkdownViewer {
  constructor() {
    this._summaryEl      = document.getElementById('markdown-content');
    this._historyEl      = document.getElementById('markdown-history');
    this._historyToolbar = document.getElementById('history-toolbar');
    this._historyBadge   = document.getElementById('history-tab-badge');
    this._dataEl         = document.getElementById('markdown-data');
    this._reportView     = document.getElementById('report-view');
    this._welcomeScreen  = document.getElementById('welcome-screen');

    this._tabBtns   = document.querySelectorAll('.tab-btn');
    this._tabPanels = document.querySelectorAll('.tab-panel');

    this._onTabChange = null;
    this._onTogglePeriod = null;
    this._onMarkAllPeriods = null;
    this._historyStatus = null;
    this._historyFilter = 'all'; // 'all' | 'pending'

    this._attachTabListeners();
  }

  /** Registers a callback invoked with the active tab id. */
  onTabChange(callback) {
    this._onTabChange = callback;
  }

  /**
   * Registers a callback invoked when the user toggles a period checkbox.
   * @param {function(string, boolean): void} callback - (periodId, analyzed)
   */
  onTogglePeriod(callback) {
    this._onTogglePeriod = callback;
  }

  /**
   * Registers a callback invoked when the user clicks "Marcar todos" / "Desmarcar todos".
   * @param {function(boolean): void} callback - (analyzed)
   */
  onMarkAllPeriods(callback) {
    this._onMarkAllPeriods = callback;
  }

  /**
   * Renders the asset content in its tabs.
   * @param {import('../../domain/entities/Report.js').Report} report
   * @param {object|null} [historyStatus]
   */
  render(report, historyStatus = null) {
    const content = report?.content || {};

    this._welcomeScreen.style.display = 'none';
    this._reportView.style.display = 'flex';
    this._historyFilter = 'all';

    this._renderMarkdown(this._summaryEl, content.summary);
    this._renderMarkdown(this._historyEl, content.history);
    this._renderMarkdown(this._dataEl, content.data);

    if (historyStatus && historyStatus.total > 0) {
      this._enhanceHistoryPeriods(historyStatus);
      this.updateHistoryStatus(historyStatus);
    } else {
      this._clearHistoryProgressUI();
    }

    this._activateTab('summary');
  }

  /**
   * Updates the checkboxes, toolbar, filter visibility, and tab badge
   * without re-rendering the markdown DOM.
   * @param {object|null} historyStatus
   */
  updateHistoryStatus(historyStatus) {
    this._historyStatus = historyStatus;

    if (!historyStatus || historyStatus.total === 0) {
      this._clearHistoryProgressUI();
      return;
    }

    const byId = new Map(historyStatus.periods.map(p => [p.id, p]));

    // Update each period section & checkbox
    this._historyEl.querySelectorAll('.period-section').forEach(section => {
      const periodId = section.dataset.periodId;
      const period = byId.get(periodId);
      const isAnalyzed = Boolean(period?.analyzed);

      section.classList.toggle('analyzed', isAnalyzed);

      const checkbox = section.querySelector('.period-checkbox');
      if (checkbox) checkbox.checked = isAnalyzed;

      const labelText = section.querySelector('.period-check-text');
      if (labelText) labelText.textContent = isAnalyzed ? 'Analisado' : 'Marcar analisado';
    });

    this._renderHistoryToolbar(historyStatus);
    this._applyHistoryFilter();
    this._updateHistoryTabBadge(historyStatus);
  }

  /** Shows a loading indicator in the main area. */
  showLoading() {
    this._welcomeScreen.style.display = 'none';
    this._reportView.style.display = 'flex';
    this._summaryEl.innerHTML = `
      <div class="loading-state">
        <div class="spinner"></div>
        <p>Carregando ativo...</p>
      </div>`;
    this._historyEl.innerHTML = '';
    this._dataEl.innerHTML = '';
    this._clearHistoryProgressUI();
    this._activateTab('summary');
  }

  /** Shows an error message. */
  showError(message) {
    this._welcomeScreen.style.display = 'none';
    this._reportView.style.display = 'flex';
    this._summaryEl.innerHTML = `
      <div class="error-state">
        <span class="error-icon">⚠️</span>
        <strong>Erro ao carregar ativo</strong>
        <p style="color: var(--text-muted); font-size: 14px;">${this._esc(message)}</p>
      </div>`;
    this._historyEl.innerHTML = '';
    this._dataEl.innerHTML = '';
    this._clearHistoryProgressUI();
    this._activateTab('summary');
  }

  /** Resets to the welcome screen. */
  reset() {
    this._welcomeScreen.style.display = '';
    this._reportView.style.display = 'none';
    this._summaryEl.innerHTML = '';
    this._historyEl.innerHTML = '';
    this._dataEl.innerHTML = '';
    this._clearHistoryProgressUI();
  }

  /** Activates a tab programmatically. */
  activateTab(tabId) {
    this._activateTab(tabId);
  }

  /** @private */
  _clearHistoryProgressUI() {
    this._historyStatus = null;
    if (this._historyToolbar) {
      this._historyToolbar.style.display = 'none';
      this._historyToolbar.innerHTML = '';
    }
    if (this._historyBadge) {
      this._historyBadge.style.display = 'none';
      this._historyBadge.textContent = '';
      this._historyBadge.className = 'tab-badge';
    }
  }

  /**
   * Groups each recognized period H2 and its following content into a
   * `.period-section` with an interactive "Analisado" checkbox.
   * @private
   */
  _enhanceHistoryPeriods(historyStatus) {
    const validIds = new Set(historyStatus.periods.map(p => p.id));
    const nodes = Array.from(this._historyEl.childNodes);
    const fragment = document.createDocumentFragment();

    let currentBody = null;
    const seenIds = new Set();

    for (const node of nodes) {
      if (node.nodeType === Node.ELEMENT_NODE && node.tagName === 'H2') {
        const parsed = parsePeriodHeading(node.textContent);
        if (parsed && validIds.has(parsed.id) && !seenIds.has(parsed.id)) {
          seenIds.add(parsed.id);

          const section = document.createElement('section');
          section.className = 'period-section';
          section.dataset.periodId = parsed.id;

          const header = document.createElement('div');
          header.className = 'period-section-header';

          node.classList.add('period-section-title');
          header.appendChild(node);

          const label = document.createElement('label');
          label.className = 'period-check-label';
          label.innerHTML = `
            <input type="checkbox" class="period-checkbox" data-period-id="${this._esc(parsed.id)}" />
            <span class="period-check-box" aria-hidden="true"></span>
            <span class="period-check-text">Marcar analisado</span>
          `;

          const checkbox = label.querySelector('.period-checkbox');
          checkbox.addEventListener('change', (e) => {
            this._onTogglePeriod?.(parsed.id, e.target.checked);
          });

          header.appendChild(label);
          section.appendChild(header);

          currentBody = document.createElement('div');
          currentBody.className = 'period-section-body';
          section.appendChild(currentBody);

          fragment.appendChild(section);
          continue;
        }
      }

      if (currentBody) {
        currentBody.appendChild(node);
      } else {
        fragment.appendChild(node);
      }
    }

    const emptyFilterEl = document.createElement('div');
    emptyFilterEl.className = 'history-empty-filter';
    emptyFilterEl.style.display = 'none';
    emptyFilterEl.innerHTML = `
      <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="var(--success)" stroke-width="2">
        <path d="M22 11.08V12a10 10 0 1 1-5.93-9.14"/><polyline points="22 4 12 14.01 9 11.01"/>
      </svg>
      <p>Todos os períodos deste ativo já foram analisados!</p>
      <button type="button" class="btn-show-all-periods">Mostrar todos os períodos</button>
    `;
    emptyFilterEl.querySelector('.btn-show-all-periods').addEventListener('click', () => {
      this._historyFilter = 'all';
      if (this._historyStatus) this._renderHistoryToolbar(this._historyStatus);
      this._applyHistoryFilter();
    });

    fragment.appendChild(emptyFilterEl);
    this._historyEl.innerHTML = '';
    this._historyEl.appendChild(fragment);
  }

  /** @private */
  _renderHistoryToolbar(status) {
    if (!this._historyToolbar) return;

    const progressText = status.allAnalyzed
      ? `<span class="history-progress-done">✓ Todos os ${status.total} períodos analisados</span>`
      : `<span class="history-progress-text"><strong>${status.analyzedCount}</strong> de <strong>${status.total}</strong> analisados · <span class="history-pending-highlight">${status.pendingCount} pendente${status.pendingCount === 1 ? '' : 's'}</span></span>`;

    const bulkBtn = status.allAnalyzed
      ? `<button type="button" class="btn-mark-all btn-mark-all-undo" data-action="unmark-all">Desmarcar todos</button>`
      : `<button type="button" class="btn-mark-all" data-action="mark-all">✓ Marcar todos como analisados</button>`;

    this._historyToolbar.style.display = 'flex';
    this._historyToolbar.innerHTML = `
      <div class="history-toolbar-info">
        ${progressText}
      </div>
      <div class="history-toolbar-actions">
        <div class="history-filter-group">
          <button type="button" class="history-filter-btn${this._historyFilter === 'all' ? ' active' : ''}" data-filter="all">Todos (${status.total})</button>
          <button type="button" class="history-filter-btn${this._historyFilter === 'pending' ? ' active' : ''}" data-filter="pending">Pendentes (${status.pendingCount})</button>
        </div>
        ${bulkBtn}
      </div>
    `;

    this._historyToolbar.querySelectorAll('.history-filter-btn').forEach(btn => {
      btn.addEventListener('click', () => {
        this._historyFilter = btn.dataset.filter || 'all';
        this._renderHistoryToolbar(status);
        this._applyHistoryFilter();
      });
    });

    const markAllBtn = this._historyToolbar.querySelector('.btn-mark-all');
    markAllBtn?.addEventListener('click', () => {
      const shouldAnalyze = markAllBtn.dataset.action === 'mark-all';
      this._onMarkAllPeriods?.(shouldAnalyze);
    });
  }

  /** @private */
  _applyHistoryFilter() {
    const sections = this._historyEl.querySelectorAll('.period-section');
    let visibleCount = 0;

    sections.forEach(section => {
      const hide = this._historyFilter === 'pending' && section.classList.contains('analyzed');
      section.style.display = hide ? 'none' : '';
      if (!hide) visibleCount++;
    });

    const emptyEl = this._historyEl.querySelector('.history-empty-filter');
    if (emptyEl) {
      emptyEl.style.display = (this._historyFilter === 'pending' && visibleCount === 0 && sections.length > 0)
        ? 'flex'
        : 'none';
    }
  }

  /** @private */
  _updateHistoryTabBadge(status) {
    if (!this._historyBadge) return;

    if (status.pendingCount > 0) {
      this._historyBadge.textContent = String(status.pendingCount);
      this._historyBadge.className = 'tab-badge tab-badge-pending';
      this._historyBadge.style.display = '';
    } else if (status.allAnalyzed) {
      this._historyBadge.textContent = '✓';
      this._historyBadge.className = 'tab-badge tab-badge-done';
      this._historyBadge.style.display = '';
    } else {
      this._historyBadge.style.display = 'none';
    }
  }

  /** @private */
  _renderMarkdown(container, md) {
    if (!md || !md.trim()) {
      container.innerHTML = `
        <div class="empty-section">
          Nenhum conteúdo disponível nesta aba.
        </div>`;
      return;
    }

    let html;
    try {
      if (window.marked) {
        html = (window.marked.parse || window.marked)(md);
      } else {
        html = `<pre style="white-space:pre-wrap;">${this._esc(md)}</pre>`;
      }
    } catch {
      html = `<pre style="white-space:pre-wrap;">${this._esc(md)}</pre>`;
    }

    container.innerHTML = html;

    // Wrap tables for horizontal touch scroll
    container.querySelectorAll('table').forEach(table => {
      if (!table.parentElement.classList.contains('table-wrapper')) {
        const wrapper = document.createElement('div');
        wrapper.className = 'table-wrapper';
        table.parentNode.insertBefore(wrapper, table);
        wrapper.appendChild(table);
      }
    });

    // Open external links in a new tab
    container.querySelectorAll('a[href]').forEach(a => {
      if (a.href.startsWith('http')) {
        a.setAttribute('target', '_blank');
        a.setAttribute('rel', 'noopener noreferrer');
      }
    });
  }

  /** @private */
  _attachTabListeners() {
    this._tabBtns.forEach(btn => {
      btn.addEventListener('click', () => {
        this._activateTab(btn.dataset.tab);
      });
    });
  }

  /** @private */
  _activateTab(tabId) {
    this._tabBtns.forEach(b => b.classList.toggle('active', b.dataset.tab === tabId));
    this._tabPanels.forEach(p => p.classList.toggle('active', p.id === `tab-${tabId}`));
    this._onTabChange?.(tabId);
  }

  /** @private */
  _esc(str) {
    return String(str || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }
}
