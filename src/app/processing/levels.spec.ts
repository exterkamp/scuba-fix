import {
  applyLevels,
  gammaFromPosition,
  grayPosition,
  histogram,
  isNeutral,
  LevelPoints,
  levelsCurve,
  levelsTables,
  MAX_GAMMA,
  MIN_GAMMA,
  NEUTRAL_POINTS,
  neutralLevels,
  withBlack,
  withGamma,
  withWhite,
} from './levels';
import { Method, PreviewSession, renderFull } from './pipeline';

const pts = (black: number, gamma: number, white: number): LevelPoints => ({ black, gamma, white });

describe('levels curve', () => {
  it('is the identity when neutral', () => {
    const lut = levelsCurve(NEUTRAL_POINTS);
    for (let v = 0; v < 256; v++) expect(lut[v]).toBe(v);
  });

  it('maps the black point to 0 and the white point to 255, linearly between', () => {
    const lut = levelsCurve(pts(50, 1, 150));
    expect(lut[0]).toBe(0);
    expect(lut[50]).toBe(0);
    expect(lut[100]).toBe(128); // 255 * 0.5, rounded
    expect(lut[150]).toBe(255);
    expect(lut[255]).toBe(255);
  });

  it('applies gamma to the midtones only', () => {
    const bright = levelsCurve(pts(0, 2, 255));
    expect(bright[0]).toBe(0);
    expect(bright[255]).toBe(255);
    expect(bright[64]).toBe(Math.round(255 * Math.sqrt(64 / 255)));
    expect(bright[128]).toBeGreaterThan(128);
    expect(levelsCurve(pts(0, 0.5, 255))[128]).toBeLessThan(128);
  });

  it('puts the gray handle at the input that maps to middle gray', () => {
    for (const g of [0.5, 1, 1.7, 3]) {
      const t = grayPosition(g);
      expect(Math.pow(t, 1 / g)).toBeCloseTo(0.5, 6);
      expect(gammaFromPosition(t)).toBeCloseTo(g, 6);
    }
    expect(grayPosition(1)).toBe(0.5);
    // Past either end the gamma clamps to its range.
    expect(gammaFromPosition(0)).toBeCloseTo(MAX_GAMMA, 6);
    expect(gammaFromPosition(1.5)).toBeCloseTo(MIN_GAMMA, 6);
  });
});

describe('levels clamping', () => {
  it('keeps black below white and white above black', () => {
    const p = pts(0, 1, 100);
    expect(withBlack(p, 120).black).toBe(98);
    expect(withBlack(p, -5).black).toBe(0);
    expect(withWhite(pts(80, 1, 255), 10).white).toBe(82);
    expect(withWhite(pts(80, 1, 255), 300).white).toBe(255);
    expect(withBlack(p, 12.6).black).toBe(13);
  });

  it('keeps gamma in range, rounded to two decimals', () => {
    expect(withGamma(NEUTRAL_POINTS, 50).gamma).toBe(MAX_GAMMA);
    expect(withGamma(NEUTRAL_POINTS, -1).gamma).toBe(MIN_GAMMA);
    expect(withGamma(NEUTRAL_POINTS, 1.234).gamma).toBe(1.23);
  });
});

describe('levels per channel and master', () => {
  it('applies the channel curve, then the master curve', () => {
    const levels = neutralLevels();
    levels.red = pts(100, 1, 200);
    levels.master = pts(0, 1, 128);
    const [r, g, b] = levelsTables(levels);
    // Red 150 -> channel 128 -> master 255.
    expect(r[150]).toBe(levelsCurve(levels.master)[levelsCurve(levels.red)[150]]);
    expect(r[150]).toBe(255);
    expect(r[100]).toBe(0);
    // Green and blue only get the master curve.
    expect(g[64]).toBe(levelsCurve(levels.master)[64]);
    expect(b[64]).toBe(g[64]);
  });

  it('changes only the adjusted channel and keeps alpha', () => {
    const src = new Uint8ClampedArray([10, 100, 200, 77, 200, 50, 0, 255]);
    const levels = neutralLevels();
    levels.green = pts(50, 1, 100);
    const dst = new Uint8ClampedArray(src.length);
    applyLevels(src, dst, levels);
    expect(Array.from(dst)).toEqual([10, 255, 200, 77, 200, 0, 0, 255]);
  });

  it('copies the input unchanged when neutral, in place or not', () => {
    const src = new Uint8ClampedArray([1, 2, 3, 4, 250, 251, 252, 253]);
    const dst = new Uint8ClampedArray(src.length);
    expect(isNeutral(neutralLevels())).toBeTrue();
    applyLevels(src, dst, neutralLevels());
    expect(Array.from(dst)).toEqual(Array.from(src));
  });
});

describe('histogram', () => {
  it('counts each channel and luminance into 256 bins', () => {
    const px = new Uint8ClampedArray([
      255, 0, 0, 255,
      0, 255, 0, 255,
      0, 0, 255, 0,
      128, 128, 128, 255,
      255, 255, 255, 255,
    ]);
    const h = histogram(px);
    for (const bins of [h.luminance, h.red, h.green, h.blue]) {
      expect(bins.length).toBe(256);
      expect(bins.reduce((s, v) => s + v, 0)).toBe(5);
    }
    expect(h.red[255]).toBe(2);
    expect(h.red[0]).toBe(2);
    expect(h.red[128]).toBe(1);
    // Rec. 601 luma: red 76, green 150, blue 29, gray 128, white 255.
    expect(h.luminance[76]).toBe(1);
    expect(h.luminance[150]).toBe(1);
    expect(h.luminance[29]).toBe(1);
    expect(h.luminance[128]).toBe(1);
    expect(h.luminance[255]).toBe(1);
  });
});

describe('PreviewSession levels', () => {
  function image(): PreviewSession {
    const px = new Uint8ClampedArray(32 * 24 * 4);
    for (let i = 0; i < px.length; i += 4) {
      px[i] = 20 + (i % 40);
      px[i + 1] = 90 + (i % 60);
      px[i + 2] = 140 + (i % 50);
      px[i + 3] = 255;
    }
    return new PreviewSession(px, 32, 24);
  }

  it('returns the histogram of the image going into levels', () => {
    const session = image();
    const base = { method: 'classic' as const, strength: 1, clarity: 0.3 };
    const neutral = session.render({ ...base, levels: neutralLevels() });
    const levels = neutralLevels();
    levels.master = pts(40, 1.5, 200);
    const adjusted = session.render({ ...base, levels });
    expect(adjusted.histogram).toEqual(neutral.histogram);
    expect(neutral.histogram).toEqual(histogram(neutral.pixels));
    expect(adjusted.pixels).not.toEqual(neutral.pixels);
    const expected = new Uint8ClampedArray(neutral.pixels.length);
    applyLevels(neutral.pixels, expected, levels);
    expect(adjusted.pixels).toEqual(expected);
  });

  it('recomputes the histogram when strength changes', () => {
    const session = image();
    const a = session.render({ method: 'classic', strength: 1, clarity: 0, levels: neutralLevels() });
    const b = session.render({ method: 'classic', strength: 0, clarity: 0, levels: neutralLevels() });
    expect(b.histogram).not.toEqual(a.histogram);
    expect(b.histogram).toEqual(histogram(b.pixels));
  });

  it('recomputes the histogram when clarity changes', () => {
    const session = image();
    const levels = neutralLevels();
    levels.master = pts(30, 1.2, 220);
    const a = session.render({ method: 'classic', strength: 1, clarity: 0, levels });
    const b = session.render({ method: 'classic', strength: 1, clarity: 0.5, levels });
    expect(b.histogram).not.toEqual(a.histogram);
    const preLevels = session.render({ method: 'classic', strength: 1, clarity: 0.5, levels: neutralLevels() });
    expect(b.histogram).toEqual(histogram(preLevels.pixels));
  });

  it('recomputes the histogram when the method changes', () => {
    const session = image();
    const levels = neutralLevels();
    levels.master = pts(30, 1.2, 220);
    const a = session.render({ method: 'classic', strength: 1, clarity: 0, levels });
    const b = session.render({ method: 'fusion', strength: 1, clarity: 0, levels });
    expect(b.histogram).not.toEqual(a.histogram);
    const preLevels = session.render({ method: 'fusion', strength: 1, clarity: 0, levels: neutralLevels() });
    expect(b.histogram).toEqual(histogram(preLevels.pixels));
  });
});

describe('renderFull (export)', () => {
  for (const method of ['classic', 'fusion'] as Method[]) {
    it(`matches the preview at the same size, levels included (${method})`, () => {
      const w = 32;
      const h = 24;
      const px = new Uint8ClampedArray(w * h * 4);
      for (let i = 0; i < px.length; i += 4) {
        px[i] = 20 + (i % 40);
        px[i + 1] = 90 + (i % 60);
        px[i + 2] = 140 + (i % 50);
        px[i + 3] = 255;
      }
      const session = new PreviewSession(px.slice(), w, h);
      const levels = neutralLevels();
      levels.master = pts(25, 1.4, 230);
      levels.red = pts(10, 0.8, 240);
      const adj = { method, strength: 0.8, clarity: 0.3, levels };
      const preview = session.render(adj).pixels;
      expect(preview).not.toEqual(session.render({ ...adj, levels: neutralLevels() }).pixels);
      const full = px.slice();
      renderFull(full, w, h, adj, session.classicMatrix());
      expect(full).toEqual(preview);
    });
  }
});
