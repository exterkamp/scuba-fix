import { Component, signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { grayPosition, histogram, Levels, neutralLevels } from '../processing/levels';
import { LevelsPanelComponent } from './levels-panel.component';

@Component({
  imports: [LevelsPanelComponent],
  template: `<app-levels-panel [histogram]="hist" [busy]="busy()" [disabled]="disabled()" [(levels)]="levels" />`,
})
class HostComponent {
  readonly levels = signal<Levels>(neutralLevels());
  readonly busy = signal(false);
  readonly disabled = signal(false);
  readonly hist = histogram(new Uint8ClampedArray([10, 20, 30, 255, 200, 100, 50, 255]));
}

describe('LevelsPanelComponent', () => {
  let fixture: ComponentFixture<HostComponent>;
  let host: HostComponent;
  let el: HTMLElement;

  beforeEach(() => {
    fixture = TestBed.createComponent(HostComponent);
    host = fixture.componentInstance;
    el = fixture.nativeElement;
    fixture.detectChanges();
  });

  const slider = (name: string) =>
    [...el.querySelectorAll<HTMLElement>('[role=slider]')].find((s) => s.getAttribute('aria-label')!.startsWith(name))!;

  function key(target: HTMLElement, k: string, shiftKey = false) {
    target.dispatchEvent(new KeyboardEvent('keydown', { key: k, shiftKey, bubbles: true }));
    fixture.detectChanges();
  }

  function view(value: string) {
    el.querySelector<HTMLInputElement>(`input[name=levels-view][value=${value}]`)!.click();
    fixture.detectChanges();
  }

  it('defaults to the Luminance view editing the master curve', () => {
    expect(el.querySelector<HTMLInputElement>('input[value=luminance]')!.checked).toBeTrue();
    expect(el.querySelector('svg.chart')!.getAttribute('aria-label')).toBe('Luminance histogram of the corrected image');
    expect(slider('Master black point')).toBeTruthy();
    expect(slider('Master gray point')).toBeTruthy();
    expect(slider('Master white point')).toBeTruthy();
  });

  it('draws three overlaid areas in the RGB view', () => {
    view('rgb');
    expect(el.querySelectorAll('svg.chart path').length).toBe(3);
  });

  it('adjusts only the selected channel in a channel view', () => {
    view('red');
    const black = slider('Red black point');
    key(black, 'ArrowRight', true);
    key(black, 'ArrowRight');
    expect(host.levels().red.black).toBe(11);
    expect(host.levels().master.black).toBe(0);
    expect(black.getAttribute('aria-valuenow')).toBe('11');
  });

  it('keeps black below white from the keyboard', () => {
    const white = slider('Master white point');
    key(white, 'Home');
    expect(host.levels().master.white).toBe(2);
    key(slider('Master black point'), 'End');
    expect(host.levels().master.black).toBe(0);
    key(white, 'End');
    key(slider('Master black point'), 'End');
    expect(host.levels().master.black).toBe(253);
  });

  it('raises gamma with Up and Left, lowers it with Down and Right', () => {
    const gray = slider('Master gray point');
    key(gray, 'ArrowUp');
    key(gray, 'ArrowLeft');
    expect(host.levels().master.gamma).toBe(1.1);
    key(gray, 'ArrowRight', true);
    expect(host.levels().master.gamma).toBe(0.6);
    expect(gray.getAttribute('aria-valuetext')).toBe('gamma 0.60');
  });

  it('resets everything with Reset levels', () => {
    const gray = slider('Master gray point');
    key(gray, 'ArrowUp');
    view('blue');
    key(slider('Blue black point'), 'ArrowRight');
    const reset = el.querySelector<HTMLButtonElement>('button.reset')!;
    expect(reset.disabled).toBeFalse();
    reset.click();
    fixture.detectChanges();
    expect(host.levels()).toEqual(neutralLevels());
    expect(reset.getAttribute('aria-disabled')).toBe('true');
  });

  it('keeps focus on Reset levels after resetting', () => {
    key(slider('Master black point'), 'ArrowRight');
    const reset = el.querySelector<HTMLButtonElement>('button.reset')!;
    reset.focus();
    reset.click();
    fixture.detectChanges();
    expect(host.levels()).toEqual(neutralLevels());
    expect(reset.disabled).toBeFalse();
    expect(document.activeElement).toBe(reset);
  });

  it('ignores keys while disabled', () => {
    host.disabled.set(true);
    fixture.detectChanges();
    key(slider('Master black point'), 'ArrowRight');
    key(slider('Master gray point'), 'ArrowUp');
    expect(host.levels()).toEqual(neutralLevels());
  });

  it('marks the chart busy only while a histogram is on its way', () => {
    const chart = el.querySelector('svg.chart')!;
    expect(chart.hasAttribute('aria-busy')).toBeFalse();
    host.busy.set(true);
    fixture.detectChanges();
    expect(chart.getAttribute('aria-busy')).toBe('true');
  });

  describe('pointer', () => {
    /** A 255px track, so one level is one pixel. */
    let track: HTMLElement;
    beforeEach(() => {
      track = el.querySelector<HTMLElement>('.track')!;
      track.getBoundingClientRect = () => ({ left: 0, top: 0, width: 255, height: 20, right: 255, bottom: 20, x: 0, y: 0 }) as DOMRect;
      track.setPointerCapture = () => undefined;
    });

    function pointer(target: HTMLElement, type: string, clientX: number) {
      target.dispatchEvent(new PointerEvent(type, { pointerId: 1, clientX, button: 0, bubbles: true }));
      fixture.detectChanges();
    }

    it('places the gray handle by its gamma', () => {
      host.levels.set({ ...neutralLevels(), master: { black: 0, gamma: 2, white: 255 } });
      fixture.detectChanges();
      expect(track.style.getPropertyValue('--gray')).toBe('25%');
    });

    it('drags the gray handle between the black and white points', () => {
      host.levels.set({ ...neutralLevels(), master: { black: 51, gamma: 1, white: 255 } });
      fixture.detectChanges();
      const gray = slider('Master gray point');
      pointer(gray, 'pointerdown', 153); // 51 + 204 * 0.5
      pointer(track, 'pointermove', 51 + 204 * grayPosition(2));
      pointer(track, 'pointerup', 51 + 204 * grayPosition(2));
      expect(host.levels().master.gamma).toBe(2);
      expect(document.activeElement).toBe(gray);
    });

    it('drags black back left when white covers it', () => {
      key(slider('Master black point'), 'End');
      expect(host.levels().master.black).toBe(253);
      // White is on top here, so this is where the press lands.
      pointer(slider('Master white point'), 'pointerdown', 253.5);
      pointer(track, 'pointermove', 240);
      pointer(track, 'pointerup', 240);
      expect(host.levels().master.black).toBe(240);
      expect(host.levels().master.white).toBe(255);
      expect(document.activeElement).toBe(slider('Master black point'));
    });

    it('takes the nearest handle and keeps its grab offset', () => {
      pointer(track, 'pointerdown', 250); // 5px from white, out of reach of the others
      pointer(track, 'pointermove', 200);
      expect(host.levels().master.white).toBe(205);
      expect(host.levels().master.black).toBe(0);
    });

    /** A real double-click: two presses with capture on the track, so dblclick lands on the track. */
    function dblclick(clientX: number) {
      for (let i = 0; i < 2; i++) {
        pointer(track, 'pointerdown', clientX);
        pointer(track, 'pointerup', clientX);
      }
      track.dispatchEvent(new MouseEvent('dblclick', { clientX, bubbles: true }));
      fixture.detectChanges();
    }

    it('resets the handle under a double-click', () => {
      host.levels.set({ ...neutralLevels(), master: { black: 10, gamma: 1.05, white: 245 } });
      fixture.detectChanges();
      dblclick(10);
      expect(host.levels().master).toEqual({ black: 0, gamma: 1.05, white: 245 });
      dblclick(245);
      expect(host.levels().master).toEqual({ black: 0, gamma: 1.05, white: 255 });
      dblclick(255 * grayPosition(1.05));
      expect(host.levels().master).toEqual({ black: 0, gamma: 1, white: 255 });
    });

    it('resets the moved handle when a double-click lands on overlapping ones', () => {
      key(slider('Master black point'), 'End');
      dblclick(254); // between black (253) and white (255)
      expect(host.levels().master.black).toBe(0);
      expect(host.levels().master.white).toBe(255);
    });

    it('ignores drags and double-clicks while disabled', () => {
      host.levels.set({ ...neutralLevels(), master: { black: 10, gamma: 1, white: 255 } });
      fixture.detectChanges();
      pointer(track, 'pointerdown', 255);
      host.disabled.set(true);
      fixture.detectChanges();
      pointer(track, 'pointermove', 200);
      expect(host.levels().master.white).toBe(255);
      dblclick(10);
      expect(host.levels().master.black).toBe(10);
    });

    it('ignores presses away from every handle', () => {
      pointer(track, 'pointerdown', 60);
      pointer(track, 'pointermove', 90);
      expect(host.levels()).toEqual(neutralLevels());
    });
  });
});
