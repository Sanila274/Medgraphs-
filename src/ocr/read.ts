// Reads lab reports on the device, free and without any account:
// - PDF files with real text (most lab PDFs): the text is taken out exactly
//   with pdf.js, no guessing at letters at all.
// - Screenshots, photos and scanned PDF pages: read with Tesseract.js.
//   Images are cleaned up first (scaled, contrast stretched, dark mode
//   inverted, table lines removed), then the table is rebuilt cell by cell
//   from where each piece of text sits, and numbers read with low confidence
//   are read again on their own.
// - Plain text files.
import { boxesToLines, type Box } from './layout';

/** Width the page is scaled to before reading: letters end up about 30 px tall. */
const TARGET_W = 2400;
/** Tall images (long phone screenshots) are read in strips of this height. */
const STRIP_H = 3200;
const OVERLAP = 160;

export type ReadStage = 'pdf' | 'loading' | 'reading' | 'checking';

export interface ReadResult {
  text: string;
  /** How the text was got: exact (PDF text, text file) or read from images. */
  exact: boolean;
  /** True when part of it was read from images. */
  ocr: boolean;
  /** True when an image had very small text: a bigger screenshot would read better. */
  lowRes: boolean;
}

type Status = (stage: ReadStage, progress: number) => void;

// ---------------------------------------------------------------------------
// Image clean-up
// ---------------------------------------------------------------------------

export interface PreparedPage {
  strips: HTMLCanvasElement[];
  /** Height of a line of text in the original image, if it could be measured. */
  line?: number | null;
}

/** Opens an image file; null if the browser cannot decode it. */
async function decode(file: Blob): Promise<ImageBitmap | null> {
  try {
    return await createImageBitmap(file, { imageOrientation: 'from-image' });
  } catch {
    return null;
  }
}

/**
 * Scales by width, never by height: a long phone screenshot squeezed to fit a
 * maximum height has letters too small to read. Small screenshots are enlarged
 * (lost decimal points are the usual result of reading them at 1×), dark-mode
 * images are inverted to dark text on light, contrast is stretched, table
 * lines are removed, and very tall images are cut into overlapping strips.
 */
export function preparePage(src: CanvasImageSource & { width: number; height: number }): PreparedPage | null {
  const lh = lineHeight(src);
  // Scale so a line of text is about TARGET_LINE px tall; without a measure, by width.
  let s = lh ? TARGET_LINE / lh : TARGET_W / src.width;
  s = Math.max(0.4, Math.min(4, s, MAX_W / src.width, Math.sqrt(MAX_PX / (src.width * src.height))));
  const w = Math.round(src.width * s);
  const h = Math.round(src.height * s);
  const full = document.createElement('canvas');
  full.width = w;
  full.height = h;
  const g = full.getContext('2d', { willReadFrequently: true });
  if (!g) return null;
  g.imageSmoothingQuality = 'high';
  g.fillStyle = '#fff';
  g.fillRect(0, 0, w, h);
  g.drawImage(src, 0, 0, w, h);
  const img = g.getImageData(0, 0, w, h);
  cleanUp(img.data, w, h);
  g.putImageData(img, 0, 0);
  if (h <= STRIP_H + OVERLAP) return { strips: [full], line: lh };
  const strips: HTMLCanvasElement[] = [];
  for (let y = 0; y < h; y += STRIP_H) {
    const sh = Math.min(h - y, STRIP_H + OVERLAP);
    const c = document.createElement('canvas');
    c.width = w;
    c.height = sh;
    c.getContext('2d')?.drawImage(full, 0, y, w, sh, 0, 0, w, sh);
    strips.push(c);
    if (y + sh >= h) break;
  }
  return { strips, line: lh };
}

/** Height of a line of text after scaling (letters and descenders): Tesseract reads best near this. */
const TARGET_LINE = 40;
const MAX_W = 4200;
const MAX_PX = 30e6;

/**
 * Typical height of a line of text in the image, in its own pixels. Measured
 * in narrow vertical bands (so a slightly tilted photo does not blur lines
 * together): runs of rows that hold ink are lines; their median is the answer.
 * Screenshots differ a lot (a 1× desktop table has 12 px letters, a 3× phone
 * app has 70 px numbers), so scaling by this beats scaling by width.
 */
export function lineHeight(src: CanvasImageSource & { width: number; height: number }): number | null {
  const k = Math.min(1, 2400 / src.width);
  const w = Math.max(1, Math.round(src.width * k));
  const h = Math.max(1, Math.round(src.height * k));
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const g = c.getContext('2d', { willReadFrequently: true });
  if (!g) return null;
  g.drawImage(src, 0, 0, w, h);
  const d = g.getImageData(0, 0, w, h).data;
  const lum = new Uint8Array(w * h);
  const hist = new Uint32Array(256);
  for (let i = 0, p = 0; p < w * h; i += 4, p++) {
    const v = (d[i] * 3 + d[i + 1] * 6 + d[i + 2]) / 10;
    lum[p] = v;
    hist[lum[p]]++;
  }
  let bg = 0;
  for (let v = 1; v < 256; v++) if (hist[v] > hist[bg]) bg = v;
  const band = Math.max(60, Math.round(w / 12));
  const runs: number[] = [];
  for (let x0 = 0; x0 + band / 2 < w; x0 += band) {
    const x1 = Math.min(w, x0 + band);
    let run = 0;
    for (let y = 0; y <= h; y++) {
      let ink = false;
      if (y < h) for (let x = x0; x < x1; x += 1) if (Math.abs(lum[y * w + x] - bg) > 70) {
        ink = true;
        break;
      }
      if (ink) run++;
      else {
        if (run >= 5 && run < h / 8) runs.push(run);
        run = 0;
      }
    }
  }
  if (runs.length < 5) return null;
  runs.sort((a, b) => a - b);
  return runs[Math.floor(runs.length / 2)] / k;
}

/**
 * Works on grey pixels (r = g = b): inverts dark mode, stretches contrast so
 * faint grey text gets dark and light row shading turns white, and whites out
 * long straight lines (table borders), which are otherwise read as | or l and
 * glue cells together.
 */
export function cleanUp(d: Uint8ClampedArray, w: number, h: number): void {
  const step = Math.max(1, Math.floor(Math.sqrt((w * h) / 60000)));
  let n = 0;
  let darkCount = 0;
  for (let y = 0; y < h; y += step)
    for (let x = 0; x < w; x += step) {
      const i = (y * w + x) * 4;
      if (d[i] * 0.3 + d[i + 1] * 0.59 + d[i + 2] * 0.11 < 110) darkCount++;
      n++;
    }
  const invert = darkCount / n > 0.5;
  // Coloured text (red "H" values, blue links) must stay dark: on a light page
  // take the darkest channel, on a dark page the brightest one, inverted.
  for (let i = 0; i < d.length; i += 4) {
    const v = invert ? 255 - Math.max(d[i], d[i + 1], d[i + 2]) : Math.min(d[i], d[i + 1], d[i + 2]);
    d[i] = d[i + 1] = d[i + 2] = v;
  }
  const hist = new Uint32Array(256);
  for (let y = 0; y < h; y += step) for (let x = 0; x < w; x += step) hist[d[(y * w + x) * 4]]++;
  // Background = the most common shade; text = darkest one per cent.
  let ink = 0;
  for (let v = 0, c = 0; v < 256; v++) {
    c += hist[v];
    if (c >= 0.01 * n) {
      ink = v;
      break;
    }
  }
  let bg = 0;
  for (let v = 1; v < 256; v++) if (hist[v] > hist[bg]) bg = v;
  // Light shading (zebra rows, coloured cells) between ink and background goes white.
  const white = Math.max(ink + 40, Math.min(bg - 25, 235));
  const lut = new Uint8ClampedArray(256);
  for (let v = 0; v < 256; v++) lut[v] = v >= white ? 255 : v <= ink ? 0 : Math.round(((v - ink) / (white - ink)) * 255);
  for (let i = 0; i < d.length; i += 4) d[i] = d[i + 1] = d[i + 2] = lut[d[i]];
  removeLines(d, w, h);
}

/** Whites out horizontal and vertical lines much longer than any letter. */
function removeLines(d: Uint8ClampedArray, w: number, h: number): void {
  const DARK = 150;
  const minH = Math.max(120, Math.round(w * 0.08));
  const minV = Math.max(90, Math.round(TARGET_W * 0.035));
  const dark = new Uint8Array(w * h);
  for (let i = 0, p = 0; p < w * h; i += 4, p++) dark[p] = d[i] < DARK ? 1 : 0;
  const clear = (p: number) => {
    const i = p * 4;
    d[i] = d[i + 1] = d[i + 2] = 255;
  };
  for (let y = 0; y < h; y++) {
    let run = 0;
    for (let x = 0; x <= w; x++) {
      if (x < w && dark[y * w + x]) run++;
      else {
        if (run >= minH) for (let k = x - run; k < x; k++) clear(y * w + k);
        run = 0;
      }
    }
  }
  for (let x = 0; x < w; x++) {
    let run = 0;
    for (let y = 0; y <= h; y++) {
      if (y < h && dark[y * w + x]) run++;
      else {
        if (run >= minV) for (let k = y - run; k < y; k++) clear(k * w + x);
        run = 0;
      }
    }
  }
}

// ---------------------------------------------------------------------------
// Reading images
// ---------------------------------------------------------------------------

type TWorker = Awaited<ReturnType<typeof import('tesseract.js')['createWorker']>>;

interface TWord {
  text: string;
  confidence: number;
  bbox: { x0: number; y0: number; x1: number; y1: number };
}

/** Looks like a number (possibly misread: O for 0, l for 1) and nothing else. */
const NUMBERISH = /^[<>≤≥(]?[\dOoIl|SB.,:]*\d[\dOoIl|SB.,:\-–]*[)%]?$/;
/** A number, or a range such as 3.5-5.1, as the second look must read it. */
const NUMBER = /^[<>]?\d+(?:[.,]\d+)?(?:-\d+(?:[.,]\d+)?)?%?$/;
/** Numbers read with less confidence than this are read again on their own. */
const RECHECK_BELOW = 80;
const MAX_RECHECKS = 60;

const MAIN_PARAMS = { tessedit_pageseg_mode: '11', preserve_interword_spaces: '1', user_defined_dpi: '300', tessedit_char_whitelist: '' };
const CELL_PARAMS = { tessedit_pageseg_mode: '7', tessedit_char_whitelist: '0123456789.,<>%-' };

/**
 * Reads one prepared image: every piece of text with where it sits. A line
 * Tesseract found is split where the gap between words is wide (a new cell).
 * Numbers read with low confidence are read again, alone and with only digits
 * allowed, and the surer reading is kept.
 */
async function readCanvas(worker: TWorker, c: HTMLCanvasElement, dy: number, keep: (yMid: number) => boolean): Promise<Box[]> {
  await worker.setParameters(MAIN_PARAMS as never);
  const { data } = await worker.recognize(c, {}, { blocks: true, text: true });
  const words: TWord[][] = [];
  for (const b of data.blocks ?? []) for (const p of b.paragraphs) for (const l of p.lines) words.push(l.words.filter((w) => w.text.trim()));
  // Second look at unsure numbers.
  // Also short garbage ("et" for 44): a number the reader took for letters.
  const garbled = (w: TWord) => w.text.length <= 4 && !/^[HLhl*]$/.test(w.text) && (w.confidence < 45 || (w.confidence < 60 && !/^\p{Lu}?\p{Ll}+$/u.test(w.text)));
  const unsure = words.flat().filter((w) => (w.confidence < RECHECK_BELOW && NUMBERISH.test(w.text)) || garbled(w)).slice(0, MAX_RECHECKS);
  if (unsure.length) {
    await worker.setParameters(CELL_PARAMS as never);
    for (const w of unsure) {
      const bh = w.bbox.y1 - w.bbox.y0;
      const pad = Math.round(bh * 0.35);
      const left = Math.max(0, w.bbox.x0 - pad);
      const top = Math.max(0, w.bbox.y0 - pad);
      const rect = { left, top, width: Math.min(c.width - left, w.bbox.x1 - w.bbox.x0 + 2 * pad), height: Math.min(c.height - top, bh + 2 * pad) };
      try {
        const r = await worker.recognize(crop(c, rect));
        const t = r.data.text.trim().replace(/\s+/g, '');
        if (NUMBER.test(t) && r.data.confidence > w.confidence && (NUMBERISH.test(w.text) || r.data.confidence >= 75)) w.text = t;
      } catch {
        // Keep the first reading.
      }
    }
  }
  // Photos are often a little tilted: rows then drift downwards across the
  // page, and a value no longer lines up with its name. Measure the tilt from
  // the baselines Tesseract found and straighten the positions.
  const slopes: number[] = [];
  for (const b of data.blocks ?? [])
    for (const p of b.paragraphs)
      for (const l of p.lines) {
        const dx = l.baseline.x1 - l.baseline.x0;
        if (dx > c.width * 0.08 && l.words.length >= 2) slopes.push((l.baseline.y1 - l.baseline.y0) / dx);
      }
  slopes.sort((a, b) => a - b);
  const slope = slopes.length >= 3 ? slopes[Math.floor(slopes.length / 2)] : 0;
  const tilt = Math.abs(slope) > 0.004 && Math.abs(slope) < 0.2 ? slope : 0;
  const out: Box[] = [];
  for (const line of words) {
    let cur: TWord[] = [];
    const flush = () => {
      if (!cur.length) return;
      const box = {
        text: cur.map((w) => w.text).join(' '),
        x0: Math.min(...cur.map((w) => w.bbox.x0)),
        x1: Math.max(...cur.map((w) => w.bbox.x1)),
        y0: Math.min(...cur.map((w) => w.bbox.y0)) + dy,
        y1: Math.max(...cur.map((w) => w.bbox.y1)) + dy,
      };
      const shift = tilt * ((box.x0 + box.x1) / 2);
      box.y0 -= shift;
      box.y1 -= shift;
      if (keep((box.y0 + box.y1) / 2)) out.push(box);
      cur = [];
    };
    const lh = Math.max(1, ...line.map((w) => w.bbox.y1 - w.bbox.y0));
    for (const w of line) {
      const prev = cur[cur.length - 1];
      if (prev && w.bbox.x0 - prev.bbox.x1 > 1.4 * lh) flush();
      cur.push(w);
    }
    flush();
  }
  // Positions in `out` are straightened; tilt * x gives back the place on the image.
  await fillColumn(worker, c, dy, tilt, out, SINGLE_NUMBER, CELL_PARAMS);
  await fillColumn(worker, c, dy, tilt, out, UNIT_CELL, UNIT_PARAMS);
  await recheckRanges(worker, c, dy, tilt, out);
  return out;
}

/**
 * Copies one cell onto a small white canvas with a margin. Reading a small
 * canvas is much faster than pointing the reader at part of the whole page,
 * which makes it prepare the whole page again for every cell.
 */
function crop(c: HTMLCanvasElement, r: { left: number; top: number; width: number; height: number }): HTMLCanvasElement {
  const m = Math.round(r.height * 0.5);
  const out = document.createElement('canvas');
  out.width = r.width + 2 * m;
  out.height = r.height + 2 * m;
  const g = out.getContext('2d', { willReadFrequently: true });
  if (g) {
    g.fillStyle = '#fff';
    g.fillRect(0, 0, out.width, out.height);
    g.drawImage(c, r.left, r.top, r.width, r.height, m, m, r.width, r.height);
    // Pure black on white: a lone enlarged cell with soft grey edges is
    // otherwise often read as nothing at all.
    const img = g.getImageData(0, 0, out.width, out.height);
    const d = img.data;
    for (let i = 0; i < d.length; i += 4) d[i] = d[i + 1] = d[i + 2] = d[i] < 170 ? 0 : 255;
    g.putImageData(img, 0, 0);
  }
  return out;
}

const RANGE_CELL = /^(\d+(?:\.\d+)?)\s*[-–]\s*(\d+(?:\.\d+)?)$/;

/**
 * A range whose top is not above its bottom ("81 - 11" for 81 - 101, a
 * digit lost) is read again on its own; the new reading is kept if it makes sense.
 */
async function recheckRanges(worker: TWorker, c: HTMLCanvasElement, dy: number, tilt: number, out: Box[]): Promise<void> {
  const bad = out.filter((b) => {
    const m = b.text.trim().match(RANGE_CELL);
    return m && !(Number(m[2]) > Number(m[1]));
  });
  if (!bad.length) return;
  await worker.setParameters(CELL_PARAMS as never);
  for (const b of bad.slice(0, MAX_FILLS)) {
    const h = b.y1 - b.y0;
    const pad = Math.round(h * 0.3);
    const left = Math.max(0, Math.round(b.x0 - pad));
    const top = Math.max(0, Math.round(b.y0 + tilt * ((b.x0 + b.x1) / 2) - dy - pad));
    const rect = { left, top, width: Math.min(c.width - left, Math.round(b.x1 - b.x0 + 2 * pad)), height: Math.min(c.height - top, Math.round(h + 2 * pad)) };
    if (rect.width < 4 || rect.height < 4) continue;
    try {
      const r = await worker.recognize(crop(c, rect));
      const m = r.data.text.trim().replace(/\s+/g, '').match(RANGE_CELL);
      if (m && Number(m[2]) > Number(m[1]) && r.data.confidence >= 50) b.text = `${m[1]} - ${m[2]}`;
    } catch {
      // Keep the first reading.
    }
  }
}

/** A lone number such as "15" or "0.00": a result cell. */
const SINGLE_NUMBER = /^[<>]?\d+(?:[.,]\d+)?$/;
/** A unit cell: "%", "g/dL", "/cumm", "fL", "pg". */
const UNIT_CELL = /^(%|[a-zµμ]*\/[a-z0-9µμ.²³]+|fl|pg)$/i;
const UNIT_PARAMS = { tessedit_pageseg_mode: '7', tessedit_char_whitelist: '' };
const MAX_FILLS = 30;

/**
 * Finds a column (the results: where most single numbers start; or the
 * units) and, for every row with a test name but nothing in that column,
 * reads just that cell again. The page reader often skips a lone short cell
 * ("5", "8", "%") next to a long name; read on its own it comes through.
 */
async function fillColumn(worker: TWorker, c: HTMLCanvasElement, dy: number, tilt: number, out: Box[], cell: RegExp, params: object): Promise<void> {
  const cells = out.filter((b) => cell.test(b.text.trim())).sort((a, b) => a.x0 - b.x0);
  if (cells.length < 3) return;
  // Columns: cells starting at about the same x. A report can have sections
  // with the column in different places, so each column covers only the rows
  // from its first to its last cell (and a little beyond).
  const tol = c.width * 0.04;
  const groups: Box[][] = [];
  for (const b of cells) {
    const g = groups.find((x) => Math.abs(x[0].x0 - b.x0) <= tol);
    if (g) g.push(b);
    else groups.push([b]);
  }
  const hs = cells.map((b) => b.y1 - b.y0).sort((a, b) => a - b);
  const lineH = hs[Math.floor(hs.length / 2)];
  const cols = groups
    .filter((g) => g.length >= 3)
    .map((g) => ({
      x0: Math.min(...g.map((b) => b.x0)),
      x1: Math.max(...g.map((b) => b.x1)),
      top: Math.min(...g.map((b) => b.y0)) - 3 * lineH,
      bottom: Math.max(...g.map((b) => b.y1)) + 3 * lineH,
      n: g.length,
    }))
    .sort((a, b) => b.n - a.n);
  if (!cols.length) return;
  const sameRow = (a: Box, b: Box) => Math.min(a.y1, b.y1) - Math.max(a.y0, b.y0) > 0.34 * Math.min(a.y1 - a.y0, b.y1 - b.y0);
  type Col = (typeof cols)[number];
  const inCol = (b: Box, col: Col) => out.filter((o) => o !== b && sameRow(o, b) && o.x1 > col.x0 && o.x0 < col.x1);
  // Missing, or only a short scrap that is not what the column holds ("et" for 44).
  const needs = (b: Box, col: Col) => inCol(b, col).every((o) => !cell.test(o.text.trim()) && o.text.trim().length <= 4 && !/^[HLhl*]$/.test(o.text.trim()));
  const todo: { n: Box; col: Col }[] = [];
  for (const b of out) {
    // One cell per row: the left-most piece (the test name).
    if (!/\p{L}{2}/u.test(b.text) || out.some((o) => o !== b && sameRow(o, b) && o.x1 <= b.x0)) continue;
    const mid = (b.y0 + b.y1) / 2;
    const col = cols.find((k) => b.x1 < k.x0 && mid >= k.top && mid <= k.bottom);
    if (col && needs(b, col)) todo.push({ n: b, col });
  }
  if (!todo.length) return;
  await worker.setParameters(params as never);
  const pad = Math.round(lineH * 0.4);
  for (const { n, col } of todo.slice(0, MAX_FILLS)) {
    const mid = (n.y0 + n.y1) / 2 + tilt * ((col.x0 + col.x1) / 2) - dy;
    const top = Math.max(0, Math.round(mid - lineH / 2 - pad));
    const left = Math.max(0, Math.round(col.x0 - pad));
    const rect = { left, top, width: Math.min(c.width - left, Math.round(col.x1 - col.x0 + 2 * pad + lineH)), height: Math.min(c.height - top, Math.round(lineH + 2 * pad)) };
    if (rect.width < 4 || rect.height < 4) continue;
    try {
      const r = await worker.recognize(crop(c, rect));
      const t = r.data.text.trim().replace(/\s+/g, '');
      if (cell.test(t) && r.data.confidence >= 50) {
        for (const o of inCol(n, col)) out.splice(out.indexOf(o), 1);
        out.push({ text: t, x0: col.x0, x1: col.x1, y0: n.y0, y1: n.y1 });
      }
    } catch {
      // Leave the cell empty.
    }
  }
}

/** Reads all strips of one page and rebuilds its rows. */
async function readPage(worker: TWorker, page: PreparedPage, onStrip: () => void): Promise<string> {
  const boxes: Box[] = [];
  const n = page.strips.length;
  for (let i = 0; i < n; i++) {
    const y = i * STRIP_H;
    // Strips overlap: each piece of text is kept from exactly one strip.
    const lo = i ? y + OVERLAP / 2 : -Infinity;
    const hi = i < n - 1 ? y + STRIP_H + OVERLAP / 2 : Infinity;
    boxes.push(...(await readCanvas(worker, page.strips[i], y, (m) => m >= lo && m < hi)));
    onStrip();
  }
  return boxesToLines(boxes).join('\n');
}

// ---------------------------------------------------------------------------
// PDF
// ---------------------------------------------------------------------------

/** A PDF page with fewer letters than this is a scanned image: it is read like a photo. */
const MIN_PDF_CHARS = 25;

type PdfJs = typeof import('pdfjs-dist');

let pdfjs: Promise<PdfJs> | null = null;
function loadPdfJs(base: string): Promise<PdfJs> {
  pdfjs ??= import('pdfjs-dist/legacy/build/pdf.mjs').then((m) => {
    const lib = m as unknown as PdfJs;
    lib.GlobalWorkerOptions.workerSrc = `${base}pdf.worker.min.mjs`;
    return lib;
  });
  return pdfjs;
}

export class PdfPasswordError extends Error {}

interface PdfPage {
  /** Rebuilt rows when the page has real text, else null. */
  lines: string[] | null;
  /** Draws the page as an image, for scanned pages. */
  render: () => Promise<HTMLCanvasElement>;
}

/** Opens a PDF and takes the text out of each page, keeping where each piece sits. */
async function readPdf(file: Blob): Promise<PdfPage[]> {
  const base = new URL(`${import.meta.env.BASE_URL}pdf/`, window.location.href).href;
  const lib = await loadPdfJs(base);
  let doc;
  try {
    doc = await lib.getDocument({
      data: new Uint8Array(await file.arrayBuffer()),
      cMapUrl: `${base}cmaps/`,
      cMapPacked: true,
      standardFontDataUrl: `${base}standard_fonts/`,
      wasmUrl: `${base}wasm/`,
    }).promise;
  } catch (e) {
    if ((e as { name?: string })?.name === 'PasswordException') throw new PdfPasswordError('password');
    throw e;
  }
  const pages: PdfPage[] = [];
  for (let i = 1; i <= doc.numPages; i++) {
    const page = await doc.getPage(i);
    const vp = page.getViewport({ scale: 1 });
    const content = await page.getTextContent();
    const boxes: Box[] = [];
    let chars = 0;
    for (const it of content.items) {
      if (!('str' in it) || !it.str.trim()) continue;
      chars += it.str.replace(/\s/g, '').length;
      const tx = lib.Util.transform(vp.transform, it.transform);
      const fh = Math.hypot(tx[2], tx[3]) || it.height || 10;
      const x = tx[4];
      const base = tx[5];
      const width = it.width * vp.scale || fh * it.str.length * 0.5;
      boxes.push({ text: it.str, x0: x, x1: x + width, y0: base - fh * 0.8, y1: base + fh * 0.2 });
    }
    pages.push({
      lines: chars >= MIN_PDF_CHARS ? boxesToLines(boxes) : null,
      render: async () => {
        const scale = Math.min(4, TARGET_W / vp.width);
        const v = page.getViewport({ scale });
        const c = document.createElement('canvas');
        c.width = Math.round(v.width);
        c.height = Math.round(v.height);
        await page.render({ canvas: c, viewport: v, background: '#ffffff' }).promise;
        return c;
      },
    });
  }
  return pages;
}

const isPdf = (f: File) => f.type === 'application/pdf' || /\.pdf$/i.test(f.name);
const isText = (f: File) => f.type.startsWith('text/') || /\.(txt|csv|tsv)$/i.test(f.name);

// ---------------------------------------------------------------------------
// All files
// ---------------------------------------------------------------------------

/**
 * Reads every file and returns the text, page after page, rows rebuilt so each
 * test name sits with its own value. PDF text is used as it is; only images
 * and scanned PDF pages start the reader (and download its model).
 */
export async function readFiles(files: File[], langs: string[], onStatus: Status = () => {}): Promise<ReadResult> {
  const parts: string[] = [];
  const images: (() => Promise<PreparedPage | null>)[] = [];
  const slots: number[] = [];
  let exact = false;
  let lowRes = false;
  for (const f of files) {
    if (isText(f)) {
      parts.push(await f.text());
      exact = true;
    } else if (isPdf(f)) {
      onStatus('pdf', 0);
      for (const p of await readPdf(f)) {
        if (p.lines) {
          parts.push(p.lines.join('\n'));
          exact = true;
        } else {
          slots.push(parts.push('') - 1);
          images.push(async () => preparePage(await p.render()));
        }
      }
    } else {
      slots.push(parts.push('') - 1);
      images.push(async () => {
        const bmp = await decode(f);
        if (!bmp) return null;
        const page = preparePage(bmp);
        bmp.close?.();
        return page;
      });
    }
  }
  if (images.length) {
    onStatus('loading', 0);
    const worker = await startOcr(langs);
    try {
      const prepared: PreparedPage[] = [];
      for (const make of images) {
        const p = await make();
        if (!p) throw new Error('unreadable image');
        prepared.push(p);
      }
      // Lines under 8 px tall (the 1× desktop screenshots that read well measure 9) lose details no clean-up can bring back.
      lowRes = prepared.some((p) => p.line != null && p.line < 8);
      const total = prepared.reduce((n, p) => n + p.strips.length, 0);
      let done = 0;
      onStatus('reading', 0);
      for (let i = 0; i < prepared.length; i++) parts[slots[i]] = await readPage(worker, prepared[i], () => onStatus('reading', ++done / total));
    } finally {
      await worker.terminate();
    }
  }
  return { text: parts.join('\n'), exact, ocr: images.length > 0, lowRes };
}

async function startOcr(langs: string[]): Promise<TWorker> {
  const { createWorker } = await import('tesseract.js');
  const base = new URL(`${import.meta.env.BASE_URL}ocr/`, window.location.href).href;
  return createWorker(langs, 1, {
    workerPath: `${base}worker.min.js`,
    corePath: base,
    langPath: `${base}lang`,
  });
}
