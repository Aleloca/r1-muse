// Reading the image archive in the browser: its file list, and a checksum of the whole file.

/** The files of a zip: for each name, a function that gives its content. */
export async function entries(file) {
  const tail = new DataView(await file.slice(Math.max(0, file.size - 65557)).arrayBuffer());
  let end = -1;
  for (let i = tail.byteLength - 22; i >= 0; i--) if (tail.getUint32(i, true) === 0x06054b50) { end = i; break; }
  if (end < 0) throw new Error('This is not a zip archive.');
  const count = tail.getUint16(end + 10, true), size = tail.getUint32(end + 12, true), at = tail.getUint32(end + 16, true);
  const list = new DataView(await file.slice(at, at + size).arrayBuffer());
  const name = new TextDecoder();
  const found = {};
  let p = 0;
  for (let i = 0; i < count; i++) {
    if (list.getUint32(p, true) !== 0x02014b50) throw new Error('The archive list is damaged.');
    const method = list.getUint16(p + 10, true), packed = list.getUint32(p + 20, true);
    const nameSize = list.getUint16(p + 28, true), extra = list.getUint16(p + 30, true), note = list.getUint16(p + 32, true);
    const local = list.getUint32(p + 42, true);
    const path = name.decode(new Uint8Array(list.buffer, p + 46, nameSize));
    if (method !== 0 && method !== 8) throw new Error(path + ' is packed in a way this installer cannot read.');
    const head = new DataView(await file.slice(local, local + 30).arrayBuffer());
    const start = local + 30 + head.getUint16(26, true) + head.getUint16(28, true);
    const body = file.slice(start, start + packed);
    found[path] = method === 0 ? async () => body
      : async () => new Response(body.stream().pipeThrough(new DecompressionStream('deflate-raw'))).blob();
    p += 46 + nameSize + extra + note;
  }
  return found;
}

const K = new Uint32Array([
  0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5, 0xd807aa98, 0x12835b01,
  0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174, 0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc,
  0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da, 0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147,
  0x06ca6351, 0x14292967, 0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85,
  0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070, 0x19a4c116, 0x1e376c08,
  0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3, 0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208,
  0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2]);

/** SHA-256 of a file of any size, read in pieces. The browser's own digest needs the whole file in memory. */
export async function sha256(file, progress = () => {}) {
  const h = new Uint32Array([0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a, 0x510e527f, 0x9b05688c, 0x1f83d9ab, 0x5be0cd19]);
  const w = new Uint32Array(64);
  const round = (view, at) => {
    for (let i = 0; i < 16; i++) w[i] = view.getUint32(at + i * 4);
    for (let i = 16; i < 64; i++) {
      const a = w[i - 15], b = w[i - 2];
      w[i] = (w[i - 16] + ((a >>> 7 | a << 25) ^ (a >>> 18 | a << 14) ^ (a >>> 3)) + w[i - 7] +
        ((b >>> 17 | b << 15) ^ (b >>> 19 | b << 13) ^ (b >>> 10))) | 0;
    }
    let [a, b, c, d, e, f, g, k] = h;
    for (let i = 0; i < 64; i++) {
      const t1 = (k + ((e >>> 6 | e << 26) ^ (e >>> 11 | e << 21) ^ (e >>> 25 | e << 7)) + ((e & f) ^ (~e & g)) + K[i] + w[i]) | 0;
      const t2 = (((a >>> 2 | a << 30) ^ (a >>> 13 | a << 19) ^ (a >>> 22 | a << 10)) + ((a & b) ^ (a & c) ^ (b & c))) | 0;
      k = g; g = f; f = e; e = (d + t1) | 0; d = c; c = b; b = a; a = (t1 + t2) | 0;
    }
    h[0] += a; h[1] += b; h[2] += c; h[3] += d; h[4] += e; h[5] += f; h[6] += g; h[7] += k;
  };
  const step = 16 << 20; // a multiple of 64
  for (let at = 0; at < file.size; at += step) {
    const piece = await file.slice(at, at + step).arrayBuffer();
    const whole = piece.byteLength - piece.byteLength % 64;
    const view = new DataView(piece);
    for (let i = 0; i < whole; i += 64) round(view, i);
    if (at + step >= file.size) {
      const rest = new Uint8Array(piece, whole);
      const last = new Uint8Array(rest.length + 9 <= 64 ? 64 : 128);
      last.set(rest); last[rest.length] = 0x80;
      const bits = new DataView(last.buffer);
      bits.setUint32(last.length - 8, Math.floor(file.size / 0x20000000));
      bits.setUint32(last.length - 4, (file.size * 8) >>> 0);
      for (let i = 0; i < last.length; i += 64) round(bits, i);
    }
    progress(Math.min(1, (at + step) / file.size));
    await new Promise(next => setTimeout(next)); // lets the page draw
  }
  return [...h].map(x => x.toString(16).padStart(8, '0')).join('');
}
