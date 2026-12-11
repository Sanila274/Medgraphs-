// Rebuilds the rows of a results table from pieces of text and where they sit
// on the page. Used for PDF text (exact positions) and for text read from an
// image, so every test name stays on the same line as its own value, unit and
// range: also when a long name wraps onto two lines inside its cell and the
// value sits between them, which line-by-line reading turns into nonsense.

export interface Box {
  text: string;
  x0: number;
  y0: number;
  x1: number;
  y1: number;
}

/** Gap between cells in the rebuilt text. The parser treats any run of spaces alike. */
export const CELL_GAP = '   ';

const median = (xs: number[]) => {
  if (!xs.length) return 0;
  const s = [...xs].sort((a, b) => a - b);
  return s[Math.floor(s.length / 2)];
};

const vOverlap = (a: Box, b: Box) => Math.min(a.y1, b.y1) - Math.max(a.y0, b.y0);
const hOverlap = (a: Box, b: Box) => Math.min(a.x1, b.x1) - Math.max(a.x0, b.x0);

/**
 * Joins pieces of text that sit side by side into rows of cells. Two pieces
 * are on the same row when they overlap in height; pieces stacked in the same
 * column (the two lines of a wrapped name) join a row only through a cell
 * beside them that overlaps both. Each row is then read cell by cell, left to
 * right (right to left for Arabic), each cell top to bottom.
 */
export function boxesToLines(input: Box[]): string[] {
  const boxes = input.filter((b) => b.text.trim() && b.y1 > b.y0 && b.x1 > b.x0).sort((a, b) => a.y0 - b.y0 || a.x0 - b.x0);
  const n = boxes.length;
  if (!n) return [];
  const hMed = median(boxes.map((b) => b.y1 - b.y0)) || 1;
  const parent = boxes.map((_, i) => i);
  const find = (i: number): number => (parent[i] === i ? i : (parent[i] = find(parent[i])));
  for (let i = 0; i < n; i++) {
    const a = boxes[i];
    for (let j = i + 1; j < n && boxes[j].y0 < a.y1; j++) {
      const b = boxes[j];
      const ha = Math.min(a.y1 - a.y0, hMed * 1.6);
      const hb = Math.min(b.y1 - b.y0, hMed * 1.6);
      // Side by side (not stacked) and sharing at least a third of a line's height.
      if (hOverlap(a, b) > 0.15 * Math.min(a.x1 - a.x0, b.x1 - b.x0)) continue;
      if (vOverlap(a, b) < 0.34 * Math.min(ha, hb)) continue;
      parent[find(j)] = find(i);
    }
  }
  // A value centred beside a name that wraps onto two lines touches each line
  // only a little: join it with both.
  for (let k = 0; k < n; k++) {
    const v = boxes[k];
    const vm = (v.y0 + v.y1) / 2;
    const side = boxes.filter((b) => b !== v && vOverlap(b, v) > 0 && hOverlap(b, v) <= 0);
    for (const a of side) {
      if ((a.y0 + a.y1) / 2 >= vm || v.y0 >= a.y1) continue;
      const b = side.find((x) => x !== a && (x.y0 + x.y1) / 2 > vm && v.y1 > x.y0 && x.y0 >= a.y0 && x.y0 - a.y1 < 0.8 * hMed && hOverlap(a, x) > 0);
      if (!b) continue;
      parent[find(k)] = find(boxes.indexOf(a));
      parent[find(boxes.indexOf(b))] = find(k);
    }
  }
  const groups = new Map<number, Box[]>();
  for (let i = 0; i < n; i++) {
    const r = find(i);
    const g = groups.get(r);
    if (g) g.push(boxes[i]);
    else groups.set(r, [boxes[i]]);
  }
  const rows = [...groups.values()].map((g) => ({ g, y: Math.min(...g.map((b) => (b.y0 + b.y1) / 2)) }));
  rows.sort((a, b) => a.y - b.y);
  return rows.map(({ g }) => rowText(g));
}

/** Text of one row: cells (pieces that overlap left to right) in reading order. */
function rowText(g: Box[]): string {
  // Rows mostly in Arabic script read right to left.
  const all = g.map((b) => b.text).join('');
  const rtl = (all.match(/[\u0590-\u08ff]/g)?.length ?? 0) > (all.match(/[A-Za-z]/g)?.length ?? 0);
  const cells: { x0: number; x1: number; parts: Box[] }[] = [];
  for (const b of [...g].sort((a, c) => a.x0 - c.x0)) {
    const c = cells.find((x) => Math.min(x.x1, b.x1) - Math.max(x.x0, b.x0) > 0.15 * Math.min(x.x1 - x.x0, b.x1 - b.x0));
    if (c) {
      c.parts.push(b);
      c.x0 = Math.min(c.x0, b.x0);
      c.x1 = Math.max(c.x1, b.x1);
    } else cells.push({ x0: b.x0, x1: b.x1, parts: [b] });
  }
  cells.sort((a, b) => (rtl ? b.x1 - a.x1 : a.x0 - b.x0));
  // Average letter width on the row tells a space from a gap between cells.
  const chars = g.reduce((n, b) => n + Math.max(1, [...b.text].length), 0);
  const cw = Math.max(1, g.reduce((n, b) => n + (b.x1 - b.x0), 0) / chars);
  const h = median(g.map((b) => b.y1 - b.y0));
  let out = '';
  let prev: { x0: number; x1: number } | null = null;
  for (const c of cells) {
    const text = c.parts
      .sort((a, b) => (vOverlap(a, b) > 0.5 * Math.min(a.y1 - a.y0, b.y1 - b.y0) ? a.x0 - b.x0 : a.y0 - b.y0))
      .map((p) => p.text.trim())
      .join(' ');
    if (prev) {
      const gap = rtl ? prev.x0 - c.x1 : c.x0 - prev.x1;
      // PDF text often comes in pieces of a word or single letters: join those.
      out += gap > Math.max(2.2 * cw, 0.9 * h) ? CELL_GAP : gap > 0.2 * cw ? ' ' : '';
    }
    out += text;
    prev = c;
  }
  return out.replace(/\s+$/, '');
}
