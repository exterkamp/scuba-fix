import { CHART_HEIGHT, histogramPath } from './histogram-path';

/** The bar heights (top y) a path draws, one per bin. */
function tops(d: string): number[] {
  return [...d.matchAll(/V([\d.]+)H/g)].map((m) => Number(m[1]));
}

describe('histogramPath', () => {
  it('draws one closed step per bin, scaled to the tallest inner bin', () => {
    const bins = new Uint32Array(256);
    bins[10] = 50;
    bins[20] = 100;
    const y = tops(histogramPath(bins));
    expect(y.length).toBe(256);
    expect(y[20]).toBe(0);
    expect(y[10]).toBe(CHART_HEIGHT / 2);
    expect(y[0]).toBe(CHART_HEIGHT);
  });

  it('clips spikes in the end bins instead of scaling to them', () => {
    const bins = new Uint32Array(256);
    bins[0] = 10_000;
    bins[128] = 10;
    const y = tops(histogramPath(bins));
    expect(y[0]).toBe(0);
    expect(y[128]).toBe(0);
  });

  it('shares one scale across overlaid channels', () => {
    const red = new Uint32Array(256), green = new Uint32Array(256);
    red[50] = 10;
    green[60] = 40;
    expect(tops(histogramPath(red, [red, green]))[50]).toBe(CHART_HEIGHT * 0.75);
  });

  it('draws a flat line for an empty histogram', () => {
    expect(tops(histogramPath(new Uint32Array(256))).every((v) => v === CHART_HEIGHT)).toBeTrue();
  });
});
