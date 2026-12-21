import { Component, computed, input, model, signal } from '@angular/core';
import {
  gammaFromPosition,
  grayPosition,
  Histogram,
  isNeutral,
  LevelPoints,
  Levels,
  LevelsChannel,
  MAX_GAMMA,
  MIN_GAMMA,
  MIN_RANGE,
  NEUTRAL_POINTS,
  neutralLevels,
  withBlack,
  withGamma,
  withWhite,
} from '../processing/levels';
import { histogramPath } from './histogram-path';

export type LevelsView = 'luminance' | 'rgb' | 'red' | 'green' | 'blue';
type Handle = 'black' | 'gray' | 'white';

const VIEWS: readonly { value: LevelsView; label: string }[] = [
  { value: 'luminance', label: 'Luminance' },
  { value: 'rgb', label: 'RGB' },
  { value: 'red', label: 'Red' },
  { value: 'green', label: 'Green' },
  { value: 'blue', label: 'Blue' },
];

const CHANNEL_NAMES: Record<LevelsChannel, string> = { master: 'Master', red: 'Red', green: 'Green', blue: 'Blue' };

/**
 * Histogram of the corrected image with Photoshop-style black / gray / white
 * input handles. The Red, Green and Blue views edit that channel; Luminance and
 * RGB edit the master curve.
 */
@Component({
  selector: 'app-levels-panel',
  templateUrl: './levels-panel.component.html',
  styleUrl: './levels-panel.component.css',
})
export class LevelsPanelComponent {
  /** Histogram of the image going into levels; null while it's being computed. */
  readonly histogram = input<Histogram | null>(null);
  readonly disabled = input(false);
  readonly levels = model.required<Levels>();

  protected readonly views = VIEWS;
  readonly view = signal<LevelsView>('luminance');
  readonly channel = computed<LevelsChannel>(() => {
    const v = this.view();
    return v === 'luminance' || v === 'rgb' ? 'master' : v;
  });
  protected readonly channelName = computed(() => CHANNEL_NAMES[this.channel()]);
  protected readonly points = computed(() => this.levels()[this.channel()]);
  protected readonly neutral = computed(() => isNeutral(this.levels()));

  /** Handle positions, 0–100% along the track. */
  protected readonly blackPct = computed(() => (this.points().black / 255) * 100);
  protected readonly whitePct = computed(() => (this.points().white / 255) * 100);
  protected readonly grayPct = computed(() => {
    const p = this.points();
    return ((p.black + (p.white - p.black) * grayPosition(p.gamma)) / 255) * 100;
  });
  protected readonly gammaText = computed(() => this.points().gamma.toFixed(2));

  /** SVG areas to draw: one for a single view, three overlaid for RGB. */
  protected readonly areas = computed(() => {
    const h = this.histogram();
    if (!h) return [];
    const view = this.view();
    const keys: (keyof Histogram)[] = view === 'rgb' ? ['red', 'green', 'blue'] : [view];
    const bins = keys.map((k) => h[k]);
    return keys.map((k, i) => ({ key: k, d: histogramPath(bins[i], bins) }));
  });
  protected readonly chartLabel = computed(() => {
    const view = VIEWS.find((v) => v.value === this.view())!.label;
    return `${view} histogram of the corrected image`;
  });

  private dragging: { pointer: number; handle: Handle } | null = null;

  protected setView(view: LevelsView) {
    this.view.set(view);
  }

  reset() {
    this.levels.set(neutralLevels());
  }

  private update(fn: (p: LevelPoints) => LevelPoints) {
    const channel = this.channel();
    const levels = this.levels();
    const next = fn(levels[channel]);
    const cur = levels[channel];
    if (next.black === cur.black && next.gamma === cur.gamma && next.white === cur.white) return;
    this.levels.set({ ...levels, [channel]: next });
  }

  protected resetHandle(handle: Handle) {
    if (this.disabled()) return;
    this.update((p) =>
      handle === 'black' ? withBlack(p, NEUTRAL_POINTS.black) : handle === 'white' ? withWhite(p, NEUTRAL_POINTS.white) : withGamma(p, 1),
    );
  }

  // --- Pointer ---

  protected startDrag(event: PointerEvent, handle: Handle) {
    if (this.disabled() || event.button !== 0 || this.dragging) return;
    event.preventDefault();
    (event.currentTarget as HTMLElement).focus();
    (event.currentTarget as HTMLElement).setPointerCapture?.(event.pointerId);
    this.dragging = { pointer: event.pointerId, handle };
  }

  protected drag(event: PointerEvent, track: HTMLElement) {
    if (!this.dragging || event.pointerId !== this.dragging.pointer) return;
    const rect = track.getBoundingClientRect();
    if (rect.width <= 0) return;
    const value = ((event.clientX - rect.left) / rect.width) * 255;
    const handle = this.dragging.handle;
    this.update((p) => {
      if (handle === 'black') return withBlack(p, value);
      if (handle === 'white') return withWhite(p, value);
      return withGamma(p, gammaFromPosition((value - p.black) / (p.white - p.black)));
    });
  }

  protected endDrag(event: PointerEvent) {
    if (event.pointerId === this.dragging?.pointer) this.dragging = null;
  }

  // --- Keyboard ---

  /** Black and white: arrows move 1 (Shift or Page keys 10), Home/End go to the limits. */
  protected pointKey(event: KeyboardEvent, handle: 'black' | 'white') {
    const p = this.points();
    const cur = p[handle];
    const step = event.shiftKey ? 10 : 1;
    const [min, max] = handle === 'black' ? [0, p.white - MIN_RANGE] : [p.black + MIN_RANGE, 255];
    let next: number;
    switch (event.key) {
      case 'ArrowRight':
      case 'ArrowUp':
        next = cur + step;
        break;
      case 'ArrowLeft':
      case 'ArrowDown':
        next = cur - step;
        break;
      case 'PageUp':
        next = cur + 10;
        break;
      case 'PageDown':
        next = cur - 10;
        break;
      case 'Home':
        next = min;
        break;
      case 'End':
        next = max;
        break;
      default:
        return;
    }
    event.preventDefault();
    this.update((q) => (handle === 'black' ? withBlack(q, next) : withWhite(q, next)));
  }

  /**
   * Gray: Up raises gamma and Down lowers it (0.05, Shift or Page keys 0.5).
   * Left and Right move the handle the way it looks: a higher gamma sits further left.
   */
  protected gammaKey(event: KeyboardEvent) {
    const cur = this.points().gamma;
    const step = event.shiftKey ? 0.5 : 0.05;
    let next: number;
    switch (event.key) {
      case 'ArrowUp':
      case 'ArrowLeft':
        next = cur + step;
        break;
      case 'ArrowDown':
      case 'ArrowRight':
        next = cur - step;
        break;
      case 'PageUp':
        next = cur + 0.5;
        break;
      case 'PageDown':
        next = cur - 0.5;
        break;
      case 'Home':
        next = MIN_GAMMA;
        break;
      case 'End':
        next = MAX_GAMMA;
        break;
      default:
        return;
    }
    event.preventDefault();
    this.update((q) => withGamma(q, next));
  }

  protected readonly MIN_GAMMA = MIN_GAMMA;
  protected readonly MAX_GAMMA = MAX_GAMMA;
  protected readonly MIN_RANGE = MIN_RANGE;
}
