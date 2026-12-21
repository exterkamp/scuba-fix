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

/** Handles whose distance from the pointer is within this many px of the nearest one count as a tie. */
const TIE_PX = 3;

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
  /** True while a histogram is on its way (not when processing failed). */
  readonly busy = input(false);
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

  /**
   * The active pointer. `handle` is null while the press was on overlapping
   * handles and the first move hasn't said which one to take yet.
   */
  private dragging: {
    pointer: number;
    handle: Handle | null;
    candidates: Handle[];
    startX: number;
    /** Pointer x minus the grabbed handle's centre, so the handle doesn't jump. */
    offset: number;
  } | null = null;

  protected setView(view: LevelsView) {
    this.view.set(view);
  }

  /** Stays enabled (aria-disabled) when there is nothing to reset, so focus isn't lost to the page. */
  reset() {
    if (this.disabled() || this.neutral()) return;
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

  private resetHandle(handle: Handle) {
    this.update((p) =>
      handle === 'black' ? withBlack(p, NEUTRAL_POINTS.black) : handle === 'white' ? withWhite(p, NEUTRAL_POINTS.white) : withGamma(p, 1),
    );
  }

  // --- Pointer ---

  /** Handle centres in px from the track's left edge, in left-to-right order. */
  private handleCentres(width: number): [Handle, number][] {
    return [
      ['black', (this.blackPct() / 100) * width],
      ['gray', (this.grayPct() / 100) * width],
      ['white', (this.whitePct() / 100) * width],
    ];
  }

  /**
   * Presses are handled on the track, not on each handle, because handles
   * overlap when black and white are close and the topmost one would always
   * win. The nearest handle under the pointer is taken. When several are about
   * as near (within TIE_PX), the first move decides: left takes the leftmost
   * of them, right the rightmost, so the pair can always be pulled apart.
   */
  protected startDrag(event: PointerEvent, track: HTMLElement) {
    if (this.disabled() || event.button !== 0 || this.dragging) return;
    const hit = this.handlesAt(event.clientX, track);
    if (!hit) return;
    event.preventDefault();
    track.setPointerCapture?.(event.pointerId);
    this.dragging = { pointer: event.pointerId, handle: null, candidates: hit.map((h) => h.handle), startX: event.clientX, offset: 0 };
    if (hit.length === 1) this.grab(hit[0].handle, track, hit[0].offset);
  }

  /**
   * Double-click resets the handle under the pointer. It's handled on the
   * track because pointer capture sends the click events there. Among
   * overlapping handles, the nearest one that isn't already neutral is reset.
   */
  protected dblclick(event: MouseEvent, track: HTMLElement) {
    if (this.disabled()) return;
    const hit = this.handlesAt(event.clientX, track);
    if (!hit) return;
    const p = this.points();
    const moved = (h: Handle) =>
      h === 'black' ? p.black !== NEUTRAL_POINTS.black : h === 'white' ? p.white !== NEUTRAL_POINTS.white : p.gamma !== 1;
    const nearest = [...hit].sort((a, b) => Math.abs(a.offset) - Math.abs(b.offset));
    this.resetHandle((nearest.find((h) => moved(h.handle)) ?? nearest[0]).handle);
  }

  /**
   * The handles a press at `clientX` lands on, left to right: those within
   * half a handle's width, and about as near as the nearest (within TIE_PX).
   * Null when the press is away from every handle.
   */
  private handlesAt(clientX: number, track: HTMLElement): { handle: Handle; offset: number }[] | null {
    const rect = track.getBoundingClientRect();
    if (rect.width <= 0) return null;
    const x = clientX - rect.left;
    const reach = this.handleReach(track);
    const near = this.handleCentres(rect.width)
      .map(([handle, cx]) => ({ handle, offset: x - cx, d: Math.abs(x - cx) }))
      .filter((h) => h.d <= reach);
    if (!near.length) return null;
    const best = Math.min(...near.map((h) => h.d));
    return near.filter((h) => h.d - best <= TIE_PX);
  }

  /** Half a handle's width: how far from its centre a press still lands on it. */
  private handleReach(track: HTMLElement): number {
    const handle = track.querySelector<HTMLElement>('.point');
    return (handle?.getBoundingClientRect().width ?? 24) / 2;
  }

  private grab(handle: Handle, track: HTMLElement, offset: number) {
    this.dragging = { ...this.dragging!, handle, offset };
    track.querySelector<HTMLElement>(`.point.${handle}`)?.focus();
  }

  protected drag(event: PointerEvent, track: HTMLElement) {
    const d = this.dragging;
    if (!d || event.pointerId !== d.pointer) return;
    if (this.disabled()) return;
    const rect = track.getBoundingClientRect();
    if (rect.width <= 0) return;
    if (!d.handle) {
      const dx = event.clientX - d.startX;
      if (dx === 0) return;
      const handle = dx < 0 ? d.candidates[0] : d.candidates[d.candidates.length - 1];
      const cx = this.handleCentres(rect.width).find(([h]) => h === handle)![1];
      this.grab(handle, track, d.startX - rect.left - cx);
    }
    const handle = this.dragging!.handle!;
    const value = ((event.clientX - this.dragging!.offset - rect.left) / rect.width) * 255;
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
    if (this.disabled()) return;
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
    if (this.disabled()) return;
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
