export interface ParsedCsvData {
  headers: string[];
  rows: string[][];
  delimiter: string;
  totalRows: number;
  totalCols: number;
}

/**
 * Auto-detects the most likely delimiter (comma, tab, or semicolon) from the first few lines.
 */
export function detectCsvDelimiter(text: string, filename?: string): string {
  if (filename && filename.toLowerCase().endsWith('.tsv')) return '\t';
  const sample = text.split(/\r?\n/).slice(0, 5).filter((l) => l.trim().length > 0);
  if (sample.length === 0) return ',';

  const candidates = [',', '\t', ';'];
  let best = ',';
  let bestScore = -1;

  for (const delim of candidates) {
    let total = 0;
    let inQuotes = false;
    const counts: number[] = [];
    for (const line of sample) {
      let c = 0;
      for (let i = 0; i < line.length; i++) {
        const ch = line[i];
        if (ch === '"') {
          inQuotes = !inQuotes;
        } else if (!inQuotes && ch === delim) {
          c++;
        }
      }
      counts.push(c);
      total += c;
    }
    if (total === 0) continue;
    const first = counts[0];
    const consistent = counts.every((n) => n === first);
    const score = total + (consistent ? 100 : 0);
    if (score > bestScore) {
      bestScore = score;
      best = delim;
    }
  }
  return best;
}

/**
 * RFC-4180 compliant zero-dependency CSV/TSV parser supporting quoted fields,
 * escaped quotes (""), embedded delimiters, and multiline cells.
 */
export function parseCsv(text: string, delimiter?: string, filename?: string): ParsedCsvData {
  const clean = text.replace(/^\uFEFF/, '');
  const delim = delimiter || detectCsvDelimiter(clean, filename);
  if (!clean.trim()) {
    return { headers: [], rows: [], delimiter: delim, totalRows: 0, totalCols: 0 };
  }

  const records: string[][] = [];
  let row: string[] = [];
  let field = '';
  let inQuotes = false;

  for (let i = 0; i < clean.length; i++) {
    const ch = clean[i];
    const next = clean[i + 1];

    if (inQuotes) {
      if (ch === '"') {
        if (next === '"') {
          field += '"';
          i++;
        } else {
          inQuotes = false;
        }
      } else {
        field += ch;
      }
      continue;
    }

    if (ch === '"') {
      inQuotes = true;
    } else if (ch === delim) {
      row.push(field);
      field = '';
    } else if (ch === '\r' && next === '\n') {
      row.push(field);
      records.push(row);
      row = [];
      field = '';
      i++;
    } else if (ch === '\n' || ch === '\r') {
      row.push(field);
      records.push(row);
      row = [];
      field = '';
    } else {
      field += ch;
    }
  }

  if (field.length > 0 || row.length > 0) {
    row.push(field);
    records.push(row);
  }

  // Drop trailing completely empty lines
  const nonEmpty = records.filter((r) => !(r.length === 1 && r[0].trim() === ''));
  if (nonEmpty.length === 0) {
    return { headers: [], rows: [], delimiter: delim, totalRows: 0, totalCols: 0 };
  }

  const maxCols = nonEmpty.reduce((m, r) => Math.max(m, r.length), 0);
  const rawHeaders = nonEmpty[0];
  const headers = Array.from({ length: maxCols }, (_, idx) => {
    const h = rawHeaders[idx]?.trim();
    return h || `Col ${idx + 1}`;
  });

  const rows = nonEmpty.slice(1).map((r) =>
    Array.from({ length: maxCols }, (_, idx) => r[idx] ?? '')
  );

  return {
    headers,
    rows,
    delimiter: delim,
    totalRows: rows.length,
    totalCols: maxCols,
  };
}

export function csvToMarkdownTable(data: ParsedCsvData, maxRows = 100): string {
  if (data.headers.length === 0) return '';
  const esc = (v: string) => v.replace(/\|/g, '\\|').replace(/\r?\n/g, ' ');
  const headerLine = `| ${data.headers.map(esc).join(' | ')} |`;
  const sepLine = `| ${data.headers.map(() => '---').join(' | ')} |`;
  const bodyLines = data.rows
    .slice(0, maxRows)
    .map((r) => `| ${r.map(esc).join(' | ')} |`);
  return [headerLine, sepLine, ...bodyLines].join('\n');
}

export function csvToJson(data: ParsedCsvData): string {
  const objects = data.rows.map((r) => {
    const obj: Record<string, string> = {};
    data.headers.forEach((h, i) => {
      obj[h] = r[i] ?? '';
    });
    return obj;
  });
  return JSON.stringify(objects, null, 2);
}
