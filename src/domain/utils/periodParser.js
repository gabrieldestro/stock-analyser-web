/**
 * periodParser.js
 * Pure domain utilities to extract quarterly/monthly period identifiers
 * from `analise_historica_*.md` H2 headings.
 *
 * Supported heading patterns:
 * - Quarters: "Análise do 3T26 e 9M26", "Análise do 3T2026", "Análise 4T25 / 2025"
 *   -> { id: "3T2026", label: "3T26" }
 * - Semesters (when no quarter present): "Análise do 1S2026"
 *   -> { id: "1S2026", label: "1S26" }
 * - Months in PT-BR (FIIs): "Data: Setembro/2026 (Relatório Gerencial)", "Data: Abr/26"
 *   -> { id: "2026-09", label: "Set/26" }
 * - Numeric months: "Data: 09/2026"
 *   -> { id: "2026-09", label: "Set/26" }
 */

const MONTHS_PT = {
  janeiro:   { num: '01', short: 'Jan' },
  jan:       { num: '01', short: 'Jan' },
  fevereiro: { num: '02', short: 'Fev' },
  fev:       { num: '02', short: 'Fev' },
  marco:     { num: '03', short: 'Mar' },
  mar:       { num: '03', short: 'Mar' },
  abril:     { num: '04', short: 'Abr' },
  abr:       { num: '04', short: 'Abr' },
  maio:      { num: '05', short: 'Mai' },
  mai:       { num: '05', short: 'Mai' },
  junho:     { num: '06', short: 'Jun' },
  jun:       { num: '06', short: 'Jun' },
  julho:     { num: '07', short: 'Jul' },
  jul:       { num: '07', short: 'Jul' },
  agosto:    { num: '08', short: 'Ago' },
  ago:       { num: '08', short: 'Ago' },
  setembro:  { num: '09', short: 'Set' },
  set:       { num: '09', short: 'Set' },
  outubro:   { num: '10', short: 'Out' },
  out:       { num: '10', short: 'Out' },
  novembro:  { num: '11', short: 'Nov' },
  nov:       { num: '11', short: 'Nov' },
  dezembro:  { num: '12', short: 'Dez' },
  dez:       { num: '12', short: 'Dez' },
};

const MONTH_SHORTS = ['Jan', 'Fev', 'Mar', 'Abr', 'Mai', 'Jun', 'Jul', 'Ago', 'Set', 'Out', 'Nov', 'Dez'];

function toFullYear(rawYear) {
  const num = Number(rawYear);
  return String(rawYear).length <= 2 ? 2000 + num : num;
}

function stripDiacritics(str) {
  return String(str || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '');
}

/**
 * Parses a single H2 heading text into a normalized period object.
 * Returns null if the heading does not represent a recognizable period.
 *
 * @param {string} headingText
 * @returns {{ id: string, label: string, heading: string } | null}
 */
export function parsePeriodHeading(headingText) {
  const heading = String(headingText || '').trim();
  if (!heading) return null;

  // 1. Quarter: e.g. "3T26", "3T2026", "4T25"
  const quarterMatch = /\b([1-4])T(\d{2,4})\b/i.exec(heading);
  if (quarterMatch) {
    const q = quarterMatch[1];
    const year = toFullYear(quarterMatch[2]);
    return {
      id: `${q}T${year}`,
      label: `${q}T${String(year).slice(-2)}`,
      heading,
    };
  }

  // 2. Month in PT-BR: e.g. "Setembro/2026", "Abril/26", "Março/2026"
  const normalized = stripDiacritics(heading).toLowerCase();
  const monthMatch = /\b(janeiro|fevereiro|marco|abril|maio|junho|julho|agosto|setembro|outubro|novembro|dezembro|jan|fev|mar|abr|mai|jun|jul|ago|set|out|nov|dez)\s*[/\-]\s*(\d{2,4})\b/i.exec(normalized);
  if (monthMatch) {
    const info = MONTHS_PT[monthMatch[1].toLowerCase()];
    if (info) {
      const year = toFullYear(monthMatch[2]);
      return {
        id: `${year}-${info.num}`,
        label: `${info.short}/${String(year).slice(-2)}`,
        heading,
      };
    }
  }

  // 3. Numeric month: e.g. "09/2026"
  const numMonthMatch = /\b(0?[1-9]|1[0-2])\/(\d{4})\b/.exec(heading);
  if (numMonthMatch) {
    const m = Number(numMonthMatch[1]);
    const year = Number(numMonthMatch[2]);
    return {
      id: `${year}-${String(m).padStart(2, '0')}`,
      label: `${MONTH_SHORTS[m - 1]}/${String(year).slice(-2)}`,
      heading,
    };
  }

  // 4. Semester fallback: e.g. "1S2026", "2S25"
  const semMatch = /\b([1-2])S(\d{2,4})\b/i.exec(heading);
  if (semMatch) {
    const s = semMatch[1];
    const year = toFullYear(semMatch[2]);
    return {
      id: `${s}S${year}`,
      label: `${s}S${String(year).slice(-2)}`,
      heading,
    };
  }

  return null;
}

/**
 * Extracts all period entries from an `analise_historica_*.md` markdown document.
 *
 * @param {string} markdown
 * @returns {Array<{ id: string, label: string, heading: string }>}
 */
export function extractPeriodsFromMarkdown(markdown) {
  if (!markdown || typeof markdown !== 'string') return [];

  const periods = [];
  const seen = new Set();
  const lines = markdown.split(/\r?\n/);
  let inCodeBlock = false;

  for (const line of lines) {
    if (/^\s*```/.test(line)) {
      inCodeBlock = !inCodeBlock;
      continue;
    }
    if (inCodeBlock) continue;

    const match = /^##\s+(.+?)\s*#*$/.exec(line);
    if (!match) continue;

    const parsed = parsePeriodHeading(match[1]);
    if (parsed && !seen.has(parsed.id)) {
      seen.add(parsed.id);
      periods.push(parsed);
    }
  }

  return periods;
}
