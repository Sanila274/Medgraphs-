// Copies the free, open-source OCR engine (Tesseract.js, Apache-2.0) and its
// language models into public/ocr so report photos are read on the device,
// from this site, without any third-party server or account.
import { cpSync, existsSync, mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const nm = join(root, 'node_modules');
const out = join(root, 'public', 'ocr');
mkdirSync(join(out, 'lang'), { recursive: true });

const copy = (from, to) => {
  if (!existsSync(to)) cpSync(from, to);
};
copy(join(nm, 'tesseract.js/dist/worker.min.js'), join(out, 'worker.min.js'));
for (const v of ['lstm', 'simd-lstm', 'relaxedsimd-lstm']) {
  const f = `tesseract-core-${v}.wasm.js`;
  copy(join(nm, 'tesseract.js-core', f), join(out, f));
}
const LANGS = ['eng', 'chi_sim', 'spa', 'ita', 'fra', 'deu', 'por', 'jpn', 'hin', 'ara'];
for (const l of LANGS) {
  copy(join(nm, `@tesseract.js-data/${l}/4.0.0_best_int/${l}.traineddata.gz`), join(out, 'lang', `${l}.traineddata.gz`));
}
console.log('OCR assets ready in public/ocr');
