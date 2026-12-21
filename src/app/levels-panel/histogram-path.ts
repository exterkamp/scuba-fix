/** Height of the chart's SVG viewBox (it is 256 wide, one unit per bin). */
export const CHART_HEIGHT = 100;

/**
 * SVG path for a 256-bin histogram drawn as a filled step area in a
 * 256 x CHART_HEIGHT box. `scaleWith` are all the histograms shown together, so
 * overlaid channels share one scale. The scale ignores the end bins (0 and 255),
 * where clipped pixels pile up, so one spike doesn't flatten everything else;
 * bars taller than the scale are clipped.
 */
export function histogramPath(bins: ArrayLike<number>, scaleWith: readonly ArrayLike<number>[] = [bins]): string {
  let max = 0;
  for (const h of scaleWith) for (let i = 1; i < 255; i++) max = Math.max(max, h[i]);
  if (max === 0) for (const h of scaleWith) max = Math.max(max, h[0], h[255]);
  let d = `M0 ${CHART_HEIGHT}`;
  for (let i = 0; i < 256; i++) {
    const y = max > 0 ? CHART_HEIGHT - Math.min(1, bins[i] / max) * CHART_HEIGHT : CHART_HEIGHT;
    d += `V${round(y)}H${i + 1}`;
  }
  return d + `V${CHART_HEIGHT}Z`;
}

const round = (v: number) => Math.round(v * 10) / 10;
