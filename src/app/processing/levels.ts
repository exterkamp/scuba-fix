/*
 * Photoshop-style Levels: input black point, midtone gamma and input white
 * point, for a master curve and for each of R, G and B.
 *
 * Each curve maps v to 255 * t^(1/gamma), where t = (v - black) / (white - black)
 * clamped to 0..1. A gamma above 1 brightens the midtones. The channel curve is
 * applied first and the master curve after it, so the per-channel handles act on
 * the values the channel histogram shows.
 */

export interface LevelPoints {
  /** Input black point, 0..253. Always at least MIN_RANGE below white. */
  black: number;
  /** Midtone gamma, MIN_GAMMA..MAX_GAMMA. 1 is neutral. */
  gamma: number;
  /** Input white point, 2..255. */
  white: number;
}

export type LevelsChannel = 'master' | 'red' | 'green' | 'blue';

export type Levels = Record<LevelsChannel, LevelPoints>;

export const MIN_GAMMA = 0.1;
export const MAX_GAMMA = 9.99;
/** Smallest white - black gap, so the gray handle always has room between them. */
export const MIN_RANGE = 2;

export const NEUTRAL_POINTS: Readonly<LevelPoints> = Object.freeze({ black: 0, gamma: 1, white: 255 });

export function neutralLevels(): Levels {
  return { master: { ...NEUTRAL_POINTS }, red: { ...NEUTRAL_POINTS }, green: { ...NEUTRAL_POINTS }, blue: { ...NEUTRAL_POINTS } };
}

export function isNeutralPoints(p: LevelPoints): boolean {
  return p.black === 0 && p.white === 255 && p.gamma === 1;
}

export function isNeutral(levels: Levels): boolean {
  return isNeutralPoints(levels.master) && isNeutralPoints(levels.red) && isNeutralPoints(levels.green) && isNeutralPoints(levels.blue);
}

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

/** Sets the black point, keeping it at least MIN_RANGE below white. */
export function withBlack(p: LevelPoints, black: number): LevelPoints {
  return { ...p, black: clamp(Math.round(black), 0, p.white - MIN_RANGE) };
}

/** Sets the white point, keeping it at least MIN_RANGE above black. */
export function withWhite(p: LevelPoints, white: number): LevelPoints {
  return { ...p, white: clamp(Math.round(white), p.black + MIN_RANGE, 255) };
}

/** Sets the gamma, rounded to two decimals as shown. */
export function withGamma(p: LevelPoints, gamma: number): LevelPoints {
  return { ...p, gamma: clamp(Math.round(gamma * 100) / 100, MIN_GAMMA, MAX_GAMMA) };
}

/**
 * Where the gray handle sits, as a fraction 0..1 of the way from black to white:
 * the input that maps to middle gray, t = 0.5^gamma.
 */
export function grayPosition(gamma: number): number {
  return Math.pow(0.5, gamma);
}

/** Inverse of grayPosition: the gamma for a gray handle at fraction `t`. */
export function gammaFromPosition(t: number): number {
  const lo = grayPosition(MAX_GAMMA), hi = grayPosition(MIN_GAMMA);
  return Math.log(clamp(t, lo, hi)) / Math.log(0.5);
}

/** The 256-entry lookup table for one set of points. */
export function levelsCurve(p: LevelPoints): Uint8Array {
  const lut = new Uint8Array(256);
  const range = Math.max(1, p.white - p.black);
  const inv = 1 / clamp(p.gamma, MIN_GAMMA, MAX_GAMMA);
  for (let v = 0; v < 256; v++) {
    const t = clamp((v - p.black) / range, 0, 1);
    lut[v] = Math.round(255 * Math.pow(t, inv));
  }
  return lut;
}

/** Per-channel tables [R, G, B] combining each channel's curve with the master curve. */
export function levelsTables(levels: Levels): [Uint8Array, Uint8Array, Uint8Array] {
  const master = levelsCurve(levels.master);
  const combine = (p: LevelPoints) => {
    const channel = levelsCurve(p);
    for (let v = 0; v < 256; v++) channel[v] = master[channel[v]];
    return channel;
  };
  return [combine(levels.red), combine(levels.green), combine(levels.blue)];
}

/** Applies `levels` to RGBA `src`, writing into `dst` (may be the same buffer). Alpha is kept. */
export function applyLevels(src: Uint8ClampedArray, dst: Uint8ClampedArray, levels: Levels) {
  if (isNeutral(levels)) {
    if (dst !== src) dst.set(src);
    return;
  }
  const [r, g, b] = levelsTables(levels);
  for (let i = 0; i < src.length; i += 4) {
    dst[i] = r[src[i]];
    dst[i + 1] = g[src[i + 1]];
    dst[i + 2] = b[src[i + 2]];
    dst[i + 3] = src[i + 3];
  }
}

export interface Histogram {
  luminance: Uint32Array;
  red: Uint32Array;
  green: Uint32Array;
  blue: Uint32Array;
}

/** 256-bin histograms of RGBA pixels. Luminance uses the same Rec. 601 weights as Clarity. */
export function histogram(pixels: Uint8ClampedArray): Histogram {
  const luminance = new Uint32Array(256), red = new Uint32Array(256), green = new Uint32Array(256), blue = new Uint32Array(256);
  for (let i = 0; i < pixels.length; i += 4) {
    const r = pixels[i], g = pixels[i + 1], b = pixels[i + 2];
    red[r]++;
    green[g]++;
    blue[b]++;
    luminance[Math.round(0.299 * r + 0.587 * g + 0.114 * b)]++;
  }
  return { luminance, red, green, blue };
}

