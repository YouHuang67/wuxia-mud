/**
 * Pure deterministic Xoshiro128** PRNG (zero Math.random, 100% JSON serializable).
 */

export type RngState = readonly [number, number, number, number];

function rotl32(x: number, k: number): number {
  return ((x << k) | (x >>> (32 - k))) >>> 0;
}

function splitMix32Step(seed: number): { value: number; nextSeed: number } {
  const nextSeed = (seed + 0x9e3779b9) >>> 0;
  let z = nextSeed;
  z = Math.imul(z ^ (z >>> 16), 0x85ebca6b) >>> 0;
  z = Math.imul(z ^ (z >>> 13), 0xc2b2ae35) >>> 0;
  const value = (z ^ (z >>> 16)) >>> 0;
  return { value, nextSeed };
}

/**
 * Derive a valid non-zero 128-bit Xoshiro128** state from any 32-bit integer seed.
 */
export function createRngState(seed: number): RngState {
  let s = seed >>> 0;
  const a = splitMix32Step(s);
  s = a.nextSeed;
  const b = splitMix32Step(s);
  s = b.nextSeed;
  const c = splitMix32Step(s);
  s = c.nextSeed;
  const d = splitMix32Step(s);

  const state: [number, number, number, number] = [a.value, b.value, c.value, d.value];
  if (state[0] === 0 && state[1] === 0 && state[2] === 0 && state[3] === 0) {
    state[0] = 0x9e3779b9;
  }
  return state;
}

/**
 * Zero-allocation in-place Xoshiro128** step for hot loops (bit-identical to nextUint32).
 */
export function nextUint32InPlace(state: [number, number, number, number]): number {
  let s0 = state[0] >>> 0;
  let s1 = state[1] >>> 0;
  let s2 = state[2] >>> 0;
  let s3 = state[3] >>> 0;

  if (s0 === 0 && s1 === 0 && s2 === 0 && s3 === 0) {
    s0 = 0x9e3779b9;
  }

  const value = Math.imul(rotl32(Math.imul(s1, 5) >>> 0, 7), 9) >>> 0;
  const t = (s1 << 9) >>> 0;

  s2 = (s2 ^ s0) >>> 0;
  s3 = (s3 ^ s1) >>> 0;
  s1 = (s1 ^ s2) >>> 0;
  s0 = (s0 ^ s3) >>> 0;

  s2 = (s2 ^ t) >>> 0;
  s3 = rotl32(s3, 11);

  state[0] = s0;
  state[1] = s1;
  state[2] = s2;
  state[3] = s3;
  return value;
}

export function nextIntInPlace(
  state: [number, number, number, number],
  maxExclusive: number,
): number {
  const bound = Math.floor(maxExclusive);
  if (!Number.isFinite(bound) || bound <= 1) {
    return 0;
  }
  return nextUint32InPlace(state) % bound;
}

export function nextUint32(state: RngState): { value: number; next: RngState } {
  const next: [number, number, number, number] = [state[0], state[1], state[2], state[3]];
  const value = nextUint32InPlace(next);
  return { value, next };
}

export function nextFloat(state: RngState): { value: number; next: RngState } {
  const { value, next } = nextUint32(state);
  return { value: value / 0x100000000, next };
}

/**
 * Deterministic integer in [0, maxExclusive). Safely returns 0 when maxExclusive <= 1.
 */
export function nextInt(
  state: RngState,
  maxExclusive: number,
): { value: number; next: RngState } {
  const bound = Math.floor(maxExclusive);
  if (!Number.isFinite(bound) || bound <= 1) {
    return { value: 0, next: state };
  }
  const { value, next } = nextUint32(state);
  return { value: value % bound, next };
}

export function pickOne<T>(
  state: RngState,
  items: readonly T[],
): { item: T | undefined; next: RngState } {
  if (items.length === 0) {
    return { item: undefined, next: state };
  }
  const { value, next } = nextInt(state, items.length);
  return { item: items[value], next };
}
