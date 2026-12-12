// A small ZIP reader for the browser: lists entries from the central directory
// and streams one entry at a time (stored or deflate), so even a large
// Apple Health export.zip can be read without loading it all into memory.
// Supports ZIP64 sizes and offsets.

export interface ZipEntry {
  name: string;
  method: number;
  compSize: number;
  size: number;
  offset: number;
}

const u16 = (v: DataView, o: number) => v.getUint16(o, true);
const u32 = (v: DataView, o: number) => v.getUint32(o, true);
const u64 = (v: DataView, o: number) => Number(v.getBigUint64(o, true));

async function bytes(f: Blob, start: number, end: number): Promise<DataView> {
  return new DataView(await f.slice(start, end).arrayBuffer());
}

export async function isZip(f: Blob): Promise<boolean> {
  if (f.size < 4) return false;
  const v = await bytes(f, 0, 4);
  return u32(v, 0) === 0x04034b50;
}

export async function listZip(f: Blob): Promise<ZipEntry[]> {
  // End of central directory: in the last 64 KB + 22 bytes.
  const tailStart = Math.max(0, f.size - 65558);
  const tail = await bytes(f, tailStart, f.size);
  let eocd = -1;
  for (let i = tail.byteLength - 22; i >= 0; i--) {
    if (u32(tail, i) === 0x06054b50) {
      eocd = i;
      break;
    }
  }
  if (eocd < 0) throw new Error('not-zip');
  let count = u16(tail, eocd + 10);
  let cdSize = u32(tail, eocd + 12);
  let cdOffset = u32(tail, eocd + 16);
  // ZIP64 end of central directory locator sits just before.
  if ((cdOffset === 0xffffffff || count === 0xffff) && eocd >= 20 && u32(tail, eocd - 20) === 0x07064b50) {
    const recOff = u64(tail, eocd - 20 + 8);
    const rec = await bytes(f, recOff, recOff + 56);
    if (u32(rec, 0) === 0x06064b50) {
      count = u64(rec, 32);
      cdSize = u64(rec, 40);
      cdOffset = u64(rec, 48);
    }
  }
  const cd = await bytes(f, cdOffset, cdOffset + cdSize);
  const out: ZipEntry[] = [];
  const dec = new TextDecoder();
  let p = 0;
  for (let i = 0; i < count && p + 46 <= cd.byteLength; i++) {
    if (u32(cd, p) !== 0x02014b50) break;
    const method = u16(cd, p + 10);
    let compSize = u32(cd, p + 20);
    let size = u32(cd, p + 24);
    const nameLen = u16(cd, p + 28);
    const extraLen = u16(cd, p + 30);
    const commentLen = u16(cd, p + 32);
    let offset = u32(cd, p + 42);
    const name = dec.decode(new Uint8Array(cd.buffer, cd.byteOffset + p + 46, nameLen));
    // ZIP64 extra field holds the real values for any field set to 0xffffffff.
    let e = p + 46 + nameLen;
    const end = e + extraLen;
    while (e + 4 <= end) {
      const id = u16(cd, e);
      const len = u16(cd, e + 2);
      if (id === 0x0001) {
        let q = e + 4;
        if (size === 0xffffffff) (size = u64(cd, q)), (q += 8);
        if (compSize === 0xffffffff) (compSize = u64(cd, q)), (q += 8);
        if (offset === 0xffffffff) offset = u64(cd, q);
      }
      e += 4 + len;
    }
    out.push({ name, method, compSize, size, offset });
    p += 46 + nameLen + extraLen + commentLen;
  }
  return out;
}

/** A stream of the entry's uncompressed bytes. */
export async function entryStream(f: Blob, e: ZipEntry): Promise<ReadableStream<Uint8Array>> {
  const h = await bytes(f, e.offset, e.offset + 30);
  if (u32(h, 0) !== 0x04034b50) throw new Error('bad-entry');
  const start = e.offset + 30 + u16(h, 26) + u16(h, 28);
  const raw = f.slice(start, start + e.compSize).stream();
  if (e.method === 0) return raw;
  if (e.method === 8) return raw.pipeThrough(new DecompressionStream('deflate-raw')) as ReadableStream<Uint8Array>;
  throw new Error('unsupported-method');
}

export async function entryText(f: Blob, e: ZipEntry): Promise<string> {
  return new Response(await entryStream(f, e)).text();
}
