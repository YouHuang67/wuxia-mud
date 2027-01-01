/**
 * Pure ES2022 UTF-8, Base64URL, CRC32, and SHA-256 utilities.
 * Zero reliance on Node crypto/Buffer or DOM TextEncoder/atob/btoa.
 */

export function stringToUtf8Bytes(input: string): Uint8Array {
  const bytes: number[] = [];
  for (let i = 0; i < input.length; i += 1) {
    let cp = input.charCodeAt(i);
    if (cp >= 0xd800 && cp <= 0xdbff && i + 1 < input.length) {
      const low = input.charCodeAt(i + 1);
      if (low >= 0xdc00 && low <= 0xdfff) {
        cp = 0x10000 + ((cp - 0xd800) << 10) + (low - 0xdc00);
        i += 1;
      }
    }
    if (cp < 0x80) bytes.push(cp);
    else if (cp < 0x800) bytes.push(0xc0 | (cp >> 6), 0x80 | (cp & 0x3f));
    else if (cp < 0x10000) bytes.push(0xe0 | (cp >> 12), 0x80 | ((cp >> 6) & 0x3f), 0x80 | (cp & 0x3f));
    else bytes.push(0xf0 | (cp >> 18), 0x80 | ((cp >> 12) & 0x3f), 0x80 | ((cp >> 6) & 0x3f), 0x80 | (cp & 0x3f));
  }
  return new Uint8Array(bytes);
}

export function utf8BytesToString(bytes: Uint8Array): string {
  const chars: string[] = [];
  const bad = () => {
    throw new Error('Invalid UTF-8');
  };
  for (let i = 0; i < bytes.length; ) {
    const b0 = bytes[i]!;
    if (b0 < 0x80) {
      chars.push(String.fromCharCode(b0));
      i += 1;
      continue;
    }
    const len = (b0 & 0xe0) === 0xc0 ? 2 : (b0 & 0xf0) === 0xe0 ? 3 : (b0 & 0xf8) === 0xf0 ? 4 : 0;
    if (!len || i + len > bytes.length) bad();
    let cp = b0 & (0x7f >> len);
    for (let j = 1; j < len; j += 1) {
      const bj = bytes[i + j]!;
      if ((bj & 0xc0) !== 0x80) bad();
      cp = (cp << 6) | (bj & 0x3f);
    }
    const minCp = len === 2 ? 0x80 : len === 3 ? 0x800 : 0x10000;
    if (cp < minCp || cp > 0x10ffff || (cp >= 0xd800 && cp <= 0xdfff)) bad();
    chars.push(
      cp < 0x10000
        ? String.fromCharCode(cp)
        : String.fromCharCode(0xd800 + ((cp - 0x10000) >> 10), 0xdc00 + ((cp - 0x10000) & 0x3ff)),
    );
    i += len;
  }
  return chars.join('');
}

const B64URL_ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';

export function bytesToBase64Url(bytes: Uint8Array): string {
  let out = '';
  for (let i = 0; i < bytes.length; i += 3) {
    const h1 = i + 1 < bytes.length;
    const h2 = i + 2 < bytes.length;
    const t = ((bytes[i] ?? 0) << 16) | ((h1 ? bytes[i + 1]! : 0) << 8) | (h2 ? bytes[i + 2]! : 0);
    out +=
      B64URL_ALPHABET[(t >> 18) & 63]! +
      B64URL_ALPHABET[(t >> 12) & 63]! +
      (h1 ? B64URL_ALPHABET[(t >> 6) & 63]! : '') +
      (h2 ? B64URL_ALPHABET[t & 63]! : '');
  }
  return out;
}

export function base64UrlToBytes(input: string): Uint8Array {
  const n = input.length;
  if (!n) return new Uint8Array(0);
  if (n % 4 === 1) throw new Error('Malformed base64url length');
  const outLen = Math.floor((n * 3) / 4);
  const out = new Uint8Array(outLen);
  const ch = (idx: number): number => {
    const val = B64URL_ALPHABET.indexOf(input[idx]!);
    if (val < 0) throw new Error('Invalid base64url character');
    return val;
  };
  for (let i = 0, o = 0; i < n; i += 4) {
    const h2 = i + 2 < n;
    const h3 = i + 3 < n;
    const t = (ch(i) << 18) | (ch(i + 1) << 12) | ((h2 ? ch(i + 2) : 0) << 6) | (h3 ? ch(i + 3) : 0);
    out[o++] = (t >> 16) & 255;
    if (h2 && o < outLen) out[o++] = (t >> 8) & 255;
    if (h3 && o < outLen) out[o++] = t & 255;
  }
  return out;
}

const hex8 = (v: number): string => (v >>> 0).toString(16).padStart(8, '0');

export function crc32Hex(bytes: Uint8Array): string {
  let crc = -1;
  for (let i = 0; i < bytes.length; i += 1) {
    crc ^= bytes[i]!;
    for (let j = 0; j < 8; j += 1) crc = crc & 1 ? 0xedb88320 ^ (crc >>> 1) : crc >>> 1;
  }
  return hex8(~crc);
}

// FIPS 180-4 SHA-256 initial hash values H[0..7] and round constants K[0..63] derived from first 64 primes
const SHA256_H = new Uint32Array(8);
const SHA256_K = new Uint32Array(64);
for (let p = 2, k = 0; k < 64; p += 1) {
  let prime = true;
  for (let d = 2; d * d <= p; d += 1) {
    if (p % d === 0) {
      prime = false;
      break;
    }
  }
  if (prime) {
    if (k < 8) SHA256_H[k] = ((Math.sqrt(p) % 1) * 4294967296) >>> 0;
    SHA256_K[k++] = ((Math.cbrt(p) % 1) * 4294967296) >>> 0;
  }
}

const rotr32 = (x: number, n: number): number => (x >>> n) | (x << (32 - n));

export function sha256Hex(input: string): string {
  const data = stringToUtf8Bytes(input);
  const bitLen = data.length * 8;
  const paddedLen = Math.ceil((data.length + 9) / 64) * 64;
  const buf = new Uint8Array(paddedLen);
  buf.set(data);
  buf[data.length] = 0x80;

  const view = new DataView(buf.buffer);
  view.setUint32(paddedLen - 8, Math.floor(bitLen / 4294967296), false);
  view.setUint32(paddedLen - 4, bitLen >>> 0, false);

  const h = Uint32Array.from(SHA256_H);
  const w = new Uint32Array(64);

  for (let off = 0; off < paddedLen; off += 64) {
    for (let i = 0; i < 16; i += 1) w[i] = view.getUint32(off + i * 4, false);
    for (let i = 16; i < 64; i += 1) {
      const w15 = w[i - 15]!;
      const w2 = w[i - 2]!;
      const s0 = rotr32(w15, 7) ^ rotr32(w15, 18) ^ (w15 >>> 3);
      const s1 = rotr32(w2, 17) ^ rotr32(w2, 19) ^ (w2 >>> 10);
      w[i] = (w[i - 16]! + s0 + w[i - 7]! + s1) >>> 0;
    }

    let [a, b, c, d, e, f, g, hh] = h as unknown as [number, number, number, number, number, number, number, number];
    for (let i = 0; i < 64; i += 1) {
      const t1 = (hh + (rotr32(e, 6) ^ rotr32(e, 11) ^ rotr32(e, 25)) + ((e & f) ^ (~e & g)) + SHA256_K[i]! + w[i]!) >>> 0;
      const t2 = ((rotr32(a, 2) ^ rotr32(a, 13) ^ rotr32(a, 22)) + ((a & b) ^ (a & c) ^ (b & c))) >>> 0;
      hh = g;
      g = f;
      f = e;
      e = (d + t1) >>> 0;
      d = c;
      c = b;
      b = a;
      a = (t1 + t2) >>> 0;
    }
    const delta = [a, b, c, d, e, f, g, hh];
    for (let i = 0; i < 8; i += 1) h[i] = (h[i]! + delta[i]!) >>> 0;
  }

  let out = '';
  for (let i = 0; i < 8; i += 1) out += hex8(h[i]!);
  return out;
}
