// Reads text from report images on the device with Tesseract.js (free,
// open source). Screenshots and photos are prepared first, because the engine
// reads best when letters are about 30 px tall, dark on light.

/** Width the page is scaled to before reading. */
const TARGET_W = 2400;
/** Tall images (long phone screenshots) are read in strips of this height. */
const STRIP_H = 3200;
const OVERLAP = 160;

export interface PreparedPage {
  strips: HTMLCanvasElement[];
}

/**
 * Scales by width, never by height: a long phone screenshot squeezed to fit a
 * maximum height has letters too small to read. Small screenshots are enlarged
 * (lost decimal points are the usual result of reading them at 1×), dark-mode
 * images are inverted to dark text on light, and very tall images are cut into
 * overlapping strips.
 */
export async function prepareImage(file: Blob): Promise<PreparedPage | null> {
  let bmp: ImageBitmap;
  try {
    bmp = await createImageBitmap(file, { imageOrientation: 'from-image' });
  } catch {
    return null;
  }
  const s = Math.max(0.5, Math.min(3, TARGET_W / bmp.width));
  const w = Math.round(bmp.width * s);
  const h = Math.round(bmp.height * s);
  const full = document.createElement('canvas');
  full.width = w;
  full.height = h;
  const g = full.getContext('2d', { willReadFrequently: true });
  if (!g) return null;
  g.imageSmoothingQuality = 'high';
  g.filter = 'grayscale(1)';
  g.drawImage(bmp, 0, 0, w, h);
  g.filter = 'none';
  if (isDark(g, w, h)) {
    g.globalCompositeOperation = 'difference';
    g.fillStyle = '#fff';
    g.fillRect(0, 0, w, h);
    g.globalCompositeOperation = 'source-over';
  }
  bmp.close?.();
  if (h <= STRIP_H + OVERLAP) return { strips: [full] };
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
  return { strips };
}

/** True when most of the image is dark (a dark-mode screenshot). */
function isDark(g: CanvasRenderingContext2D, w: number, h: number): boolean {
  const step = Math.max(1, Math.floor(Math.sqrt((w * h) / 40000)));
  const d = g.getImageData(0, 0, w, h).data;
  let dark = 0;
  let n = 0;
  for (let y = 0; y < h; y += step)
    for (let x = 0; x < w; x += step) {
      if (d[(y * w + x) * 4] < 110) dark++;
      n++;
    }
  return dark / n > 0.5;
}

/**
 * Reads every image and returns the text, page after page. Strips of one
 * image overlap a little, so a line cut at a strip edge is read whole in the
 * next strip; repeated lines are dropped.
 */
export async function readImages(files: Blob[], langs: string[], onStatus: (status: string, progress: number) => void = () => {}): Promise<string> {
  const { createWorker } = await import('tesseract.js');
  const base = new URL(`${import.meta.env.BASE_URL}ocr/`, window.location.href).href;
  let done = 0;
  let total = files.length;
  const worker = await createWorker(langs, 1, {
    workerPath: `${base}worker.min.js`,
    corePath: base,
    langPath: `${base}lang`,
    logger: (m) => onStatus(m.status, m.status === 'recognizing text' ? Math.min(1, (done + m.progress) / total) : 0),
  });
  try {
    await worker.setParameters({
      tessedit_pageseg_mode: '6' as never,
      preserve_interword_spaces: '1',
      user_defined_dpi: '300',
    });
    const pages: string[] = [];
    const prepared: (PreparedPage | Blob)[] = [];
    for (const f of files) prepared.push((await prepareImage(f)) ?? f);
    total = prepared.reduce((n, p) => n + ('strips' in p ? p.strips.length : 1), 0);
    for (const p of prepared) {
      const parts = 'strips' in p ? p.strips : [p];
      const lines: string[] = [];
      for (const img of parts) {
        const { data } = await worker.recognize(img);
        for (const l of data.text.split('\n')) {
          const k = l.replace(/\s+/g, ' ').trim();
          // Skip a line the previous strip already gave (overlap).
          if (k && lines.slice(-12).some((x) => x.replace(/\s+/g, ' ').trim() === k)) continue;
          lines.push(l);
        }
        done++;
      }
      pages.push(lines.join('\n'));
    }
    return pages.join('\n');
  } finally {
    await worker.terminate();
  }
}
