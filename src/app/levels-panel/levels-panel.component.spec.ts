import { Component, signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { histogram, Levels, neutralLevels } from '../processing/levels';
import { LevelsPanelComponent } from './levels-panel.component';

@Component({
  imports: [LevelsPanelComponent],
  template: `<app-levels-panel [histogram]="hist" [(levels)]="levels" />`,
})
class HostComponent {
  readonly levels = signal<Levels>(neutralLevels());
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

  it('resets a handle on double-click and everything with Reset levels', () => {
    const gray = slider('Master gray point');
    key(gray, 'ArrowUp');
    view('blue');
    key(slider('Blue white point'), 'ArrowLeft');
    slider('Blue white point').dispatchEvent(new MouseEvent('dblclick', { bubbles: true }));
    fixture.detectChanges();
    expect(host.levels().blue.white).toBe(255);
    key(slider('Blue black point'), 'ArrowRight');
    const reset = el.querySelector<HTMLButtonElement>('button.reset')!;
    expect(reset.disabled).toBeFalse();
    reset.click();
    fixture.detectChanges();
    expect(host.levels()).toEqual(neutralLevels());
    expect(reset.disabled).toBeTrue();
  });
});
