export interface InlineSegment {
  text: string;
  changed: boolean;
}

export interface DiffLine {
  type: 'equal' | 'add' | 'del' | 'hunk';
  oldLine: number | null;
  newLine: number | null;
  text: string;
  segments?: InlineSegment[];
}

export interface DiffBlock {
  type: 'lines' | 'collapsed';
  lines?: DiffLine[];
  startIdx: number;
  endIdx: number;
  count: number;
}

export interface SplitDiffRow {
  left: DiffLine | null;
  right: DiffLine | null;
  isHunkHeader?: boolean;
  hunkText?: string;
}

export interface DiffStats {
  added: number;
  removed: number;
  changed: boolean;
}

/** Tokenize a line into words & whitespace for crisp intra-line highlighting */
function tokenizeInlineWords(text: string): string[] {
  return text.match(/[A-Za-z0-9_]+|\s+|[^\sA-Za-z0-9_]+/g) || [];
}

/** Compute intra-line word diff for a paired del/add line */
function computeInlineSegments(
  before: string,
  after: string
): { delSegments: InlineSegment[]; addSegments: InlineSegment[] } {
  const a = tokenizeInlineWords(before);
  const b = tokenizeInlineWords(after);
  if (a.length * b.length > 25000) {
    return {
      delSegments: [{ text: before, changed: true }],
      addSegments: [{ text: after, changed: true }],
    };
  }

  const m = a.length;
  const n = b.length;
  const dp: Uint16Array[] = Array.from({ length: m + 1 }, () => new Uint16Array(n + 1));

  for (let i = m - 1; i >= 0; i--) {
    for (let j = n - 1; j >= 0; j--) {
      if (a[i] === b[j]) dp[i][j] = dp[i + 1][j + 1] + 1;
      else dp[i][j] = dp[i + 1][j] >= dp[i][j + 1] ? dp[i + 1][j] : dp[i][j + 1];
    }
  }

  const delSegs: InlineSegment[] = [];
  const addSegs: InlineSegment[] = [];

  const pushSeg = (arr: InlineSegment[], text: string, changed: boolean) => {
    const last = arr[arr.length - 1];
    if (last && last.changed === changed) last.text += text;
    else arr.push({ text, changed });
  };

  let i = 0;
  let j = 0;
  while (i < m && j < n) {
    if (a[i] === b[j]) {
      pushSeg(delSegs, a[i], false);
      pushSeg(addSegs, b[j], false);
      i++;
      j++;
    } else if (dp[i + 1][j] >= dp[i][j + 1]) {
      pushSeg(delSegs, a[i], true);
      i++;
    } else {
      pushSeg(addSegs, b[j], true);
      j++;
    }
  }
  while (i < m) pushSeg(delSegs, a[i++], true);
  while (j < n) pushSeg(addSegs, b[j++], true);

  return { delSegments: delSegs, addSegments: addSegs };
}

/** Attach intra-line segments to adjacent del/add blocks */
function enrichIntraLineDiffs(lines: DiffLine[]): DiffLine[] {
  const result = lines.map((l) => ({ ...l }));
  let i = 0;
  while (i < result.length) {
    if (result[i].type !== 'del') {
      i++;
      continue;
    }
    const delStart = i;
    while (i < result.length && result[i].type === 'del') i++;
    const delEnd = i;
    const addStart = i;
    while (i < result.length && result[i].type === 'add') i++;
    const addEnd = i;

    const pairCount = Math.min(delEnd - delStart, addEnd - addStart);
    for (let k = 0; k < pairCount; k++) {
      const delLine = result[delStart + k];
      const addLine = result[addStart + k];
      const { delSegments, addSegments } = computeInlineSegments(delLine.text, addLine.text);
      delLine.segments = delSegments;
      addLine.segments = addSegments;
    }
  }
  return result;
}

/** Compute real LCS line diff between two file snapshots */
export function computeLineDiff(before: string, after: string): DiffLine[] {
  const normBefore = before.replace(/\r\n/g, '\n');
  const normAfter = after.replace(/\r\n/g, '\n');

  if (normBefore === normAfter) {
    if (!normBefore) return [];
    return normBefore.split('\n').map((text, idx) => ({
      type: 'equal',
      oldLine: idx + 1,
      newLine: idx + 1,
      text,
    }));
  }

  const a = normBefore === '' ? [] : normBefore.split('\n');
  const b = normAfter === '' ? [] : normAfter.split('\n');

  // Trim common prefix and suffix to keep DP matrix tiny even on large files
  let prefix = 0;
  while (prefix < a.length && prefix < b.length && a[prefix] === b[prefix]) {
    prefix++;
  }

  let suffix = 0;
  while (
    suffix < a.length - prefix &&
    suffix < b.length - prefix &&
    a[a.length - 1 - suffix] === b[b.length - 1 - suffix]
  ) {
    suffix++;
  }

  const midA = a.slice(prefix, a.length - suffix);
  const midB = b.slice(prefix, b.length - suffix);

  const raw: DiffLine[] = [];

  for (let idx = 0; idx < prefix; idx++) {
    raw.push({ type: 'equal', oldLine: idx + 1, newLine: idx + 1, text: a[idx] });
  }

  // Fallback for huge unrelated diffs (>1.6M cells) to prevent UI stall
  if (midA.length * midB.length > 1_600_000) {
    midA.forEach((text, k) => {
      raw.push({ type: 'del', oldLine: prefix + k + 1, newLine: null, text });
    });
    midB.forEach((text, k) => {
      raw.push({ type: 'add', oldLine: null, newLine: prefix + k + 1, text });
    });
  } else {
    const m = midA.length;
    const n = midB.length;
    const dp: Int32Array[] = Array.from({ length: m + 1 }, () => new Int32Array(n + 1));

    for (let i = m - 1; i >= 0; i--) {
      for (let j = n - 1; j >= 0; j--) {
        if (midA[i] === midB[j]) dp[i][j] = dp[i + 1][j + 1] + 1;
        else dp[i][j] = dp[i + 1][j] >= dp[i][j + 1] ? dp[i + 1][j] : dp[i][j + 1];
      }
    }

    let i = 0;
    let j = 0;
    while (i < m && j < n) {
      if (midA[i] === midB[j]) {
        raw.push({
          type: 'equal',
          oldLine: prefix + i + 1,
          newLine: prefix + j + 1,
          text: midA[i],
        });
        i++;
        j++;
      } else if (dp[i + 1][j] >= dp[i][j + 1]) {
        raw.push({ type: 'del', oldLine: prefix + i + 1, newLine: null, text: midA[i] });
        i++;
      } else {
        raw.push({ type: 'add', oldLine: null, newLine: prefix + j + 1, text: midB[j] });
        j++;
      }
    }
    while (i < m) {
      raw.push({ type: 'del', oldLine: prefix + i + 1, newLine: null, text: midA[i] });
      i++;
    }
    while (j < n) {
      raw.push({ type: 'add', oldLine: null, newLine: prefix + j + 1, text: midB[j] });
      j++;
    }
  }

  for (let k = 0; k < suffix; k++) {
    const oldIdx = a.length - suffix + k;
    const newIdx = b.length - suffix + k;
    raw.push({ type: 'equal', oldLine: oldIdx + 1, newLine: newIdx + 1, text: a[oldIdx] });
  }

  return enrichIntraLineDiffs(raw);
}

/** Parse a unified git diff patch string into DiffLine[] */
export function parseUnifiedDiff(patch: string): DiffLine[] {
  const lines = patch.replace(/\r\n/g, '\n').split('\n');
  const result: DiffLine[] = [];
  let oldCursor = 1;
  let newCursor = 1;

  for (const line of lines) {
    if (
      line.startsWith('diff --git ') ||
      line.startsWith('index ') ||
      line.startsWith('--- ') ||
      line.startsWith('+++ ') ||
      line.startsWith('\\ No newline')
    ) {
      continue;
    }
    const hunkMatch = line.match(/^@@\s+-(\d+)(?:,\d+)?\s+\+(\d+)(?:,\d+)?\s+@@(.*)$/);
    if (hunkMatch) {
      oldCursor = parseInt(hunkMatch[1], 10);
      newCursor = parseInt(hunkMatch[2], 10);
      result.push({
        type: 'hunk',
        oldLine: null,
        newLine: null,
        text: line,
      });
      continue;
    }
    if (line.startsWith('+')) {
      result.push({ type: 'add', oldLine: null, newLine: newCursor++, text: line.slice(1) });
    } else if (line.startsWith('-')) {
      result.push({ type: 'del', oldLine: oldCursor++, newLine: null, text: line.slice(1) });
    } else if (line.startsWith(' ')) {
      result.push({
        type: 'equal',
        oldLine: oldCursor++,
        newLine: newCursor++,
        text: line.slice(1),
      });
    }
  }

  return enrichIntraLineDiffs(result);
}

export function getDiffStats(lines: DiffLine[]): DiffStats {
  let added = 0;
  let removed = 0;
  for (const l of lines) {
    if (l.type === 'add') added++;
    else if (l.type === 'del') removed++;
  }
  return { added, removed, changed: added > 0 || removed > 0 };
}

/** Collapse long unchanged sections into expandable hunks */
export function buildCollapsedBlocks(
  lines: DiffLine[],
  contextLines = 3,
  expandedRanges: Set<string> = new Set()
): DiffBlock[] {
  if (lines.length === 0) return [];
  const hasHunkMarkers = lines.some((l) => l.type === 'hunk');
  if (hasHunkMarkers) {
    return [{ type: 'lines', lines, startIdx: 0, endIdx: lines.length - 1, count: lines.length }];
  }

  const changedIndices: number[] = [];
  lines.forEach((l, idx) => {
    if (l.type === 'add' || l.type === 'del') changedIndices.push(idx);
  });

  if (changedIndices.length === 0) {
    return [{ type: 'lines', lines, startIdx: 0, endIdx: lines.length - 1, count: lines.length }];
  }

  const visible = new Uint8Array(lines.length);
  for (const idx of changedIndices) {
    const start = Math.max(0, idx - contextLines);
    const end = Math.min(lines.length - 1, idx + contextLines);
    for (let k = start; k <= end; k++) visible[k] = 1;
  }

  const blocks: DiffBlock[] = [];
  let i = 0;
  while (i < lines.length) {
    if (visible[i]) {
      const start = i;
      while (i < lines.length && visible[i]) i++;
      blocks.push({
        type: 'lines',
        lines: lines.slice(start, i),
        startIdx: start,
        endIdx: i - 1,
        count: i - start,
      });
    } else {
      const start = i;
      while (i < lines.length && !visible[i]) i++;
      const count = i - start;
      const rangeKey = `${start}-${i - 1}`;
      if (count <= 2 || expandedRanges.has(rangeKey)) {
        blocks.push({
          type: 'lines',
          lines: lines.slice(start, i),
          startIdx: start,
          endIdx: i - 1,
          count,
        });
      } else {
        blocks.push({
          type: 'collapsed',
          startIdx: start,
          endIdx: i - 1,
          count,
        });
      }
    }
  }

  return blocks;
}

/** Build side-by-side aligned rows from DiffLine[] */
export function buildSplitRows(lines: DiffLine[]): SplitDiffRow[] {
  const rows: SplitDiffRow[] = [];
  let i = 0;

  while (i < lines.length) {
    const cur = lines[i];
    if (cur.type === 'hunk') {
      rows.push({ left: null, right: null, isHunkHeader: true, hunkText: cur.text });
      i++;
      continue;
    }
    if (cur.type === 'equal') {
      rows.push({ left: cur, right: cur });
      i++;
      continue;
    }

    const dels: DiffLine[] = [];
    const adds: DiffLine[] = [];
    while (i < lines.length && lines[i].type === 'del') {
      dels.push(lines[i++]);
    }
    while (i < lines.length && lines[i].type === 'add') {
      adds.push(lines[i++]);
    }

    const maxLen = Math.max(dels.length, adds.length);
    for (let k = 0; k < maxLen; k++) {
      rows.push({
        left: dels[k] || null,
        right: adds[k] || null,
      });
    }
  }

  return rows;
}

/** Format a standard unified diff patch string */
export function formatUnifiedDiff(filePath: string, before: string, after: string): string {
  const diff = computeLineDiff(before, after);
  const blocks = buildCollapsedBlocks(diff, 3);
  const out: string[] = [`--- a/${filePath}`, `+++ b/${filePath}`];

  for (const block of blocks) {
    if (block.type !== 'lines' || !block.lines || block.lines.length === 0) continue;
    const chunk = block.lines;
    const hasChanges = chunk.some((l) => l.type === 'add' || l.type === 'del');
    if (!hasChanges) continue;

    const firstOld = chunk.find((l) => l.oldLine !== null)?.oldLine ?? 1;
    const firstNew = chunk.find((l) => l.newLine !== null)?.newLine ?? 1;
    const oldCount = chunk.filter((l) => l.type === 'equal' || l.type === 'del').length;
    const newCount = chunk.filter((l) => l.type === 'equal' || l.type === 'add').length;

    out.push(`@@ -${firstOld},${oldCount} +${firstNew},${newCount} @@`);
    for (const l of chunk) {
      if (l.type === 'add') out.push(`+${l.text}`);
      else if (l.type === 'del') out.push(`-${l.text}`);
      else if (l.type === 'equal') out.push(` ${l.text}`);
    }
  }

  return out.join('\n');
}
