import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ImageProcessor } from '../processing/image-processor.service';
import { ImagePreviewComponent } from './image-preview.component';

/** The compare box is stubbed to 200px wide starting at x=0, so clientX / 2 is the split in %. */
const WIDTH = 200;

describe('ImagePreviewComponent split drag', () => {
  let fixture: ComponentFixture<ImagePreviewComponent>;
  let compare: HTMLElement;
  let handle: HTMLElement;

  beforeEach(() => {
    // The drag wiring doesn't depend on the image, so decoding never finishes.
    spyOn(window, 'createImageBitmap').and.returnValue(new Promise<ImageBitmap>(() => {}));
    TestBed.configureTestingModule({
      imports: [ImagePreviewComponent],
      providers: [{ provide: ImageProcessor, useValue: {} }],
    });
    fixture = TestBed.createComponent(ImagePreviewComponent);
    fixture.componentRef.setInput('file', new File([], 'photo.png', { type: 'image/png' }));
    fixture.detectChanges();
    compare = fixture.nativeElement.querySelector('.compare');
    handle = fixture.nativeElement.querySelector('.handle');
    spyOn(compare, 'getBoundingClientRect').and.returnValue(new DOMRect(0, 0, WIDTH, 100));
    // Synthetic pointers aren't active, so real capture would throw.
    spyOn(compare, 'setPointerCapture');
  });

  function pointer(target: Element, type: string, clientX: number, init: PointerEventInit = {}) {
    target.dispatchEvent(new PointerEvent(type, { bubbles: true, pointerId: 1, button: 0, clientX, ...init }));
    fixture.detectChanges();
  }

  function value(): number {
    return Number(handle.getAttribute('aria-valuenow'));
  }

  function key(k: string) {
    handle.dispatchEvent(new KeyboardEvent('keydown', { key: k, bubbles: true }));
    fixture.detectChanges();
  }

  it('jumps to the pointer when the press is on the image', () => {
    pointer(compare, 'pointerdown', 50);
    expect(value()).toBe(25);
    expect(compare.setPointerCapture).toHaveBeenCalledWith(1);
    pointer(compare, 'pointermove', 150);
    expect(value()).toBe(75);
  });

  it('does not jump when the handle is grabbed away from the divider', () => {
    key('End');
    expect(value()).toBe(100);
    // The handle is drawn inset at the right edge, so it is grabbed at 97%.
    pointer(handle, 'pointerdown', 194);
    expect(value()).toBe(100);
    pointer(compare, 'pointermove', 0);
    expect(value()).toBe(0);
  });

  it('ignores non-primary buttons', () => {
    pointer(compare, 'pointerdown', 50, { button: 2 });
    expect(value()).toBe(50);
    pointer(compare, 'pointermove', 150, { button: 2 });
    expect(value()).toBe(50);
  });

  it('ignores a second pointer while one is dragging', () => {
    pointer(compare, 'pointerdown', 50);
    pointer(compare, 'pointerdown', 150, { pointerId: 2 });
    pointer(compare, 'pointermove', 180, { pointerId: 2 });
    expect(value()).toBe(25);
    pointer(compare, 'pointermove', 100);
    expect(value()).toBe(50);
  });

  it('ends the drag only for the pointer that is dragging', () => {
    pointer(compare, 'pointerdown', 50);
    pointer(compare, 'pointerup', 150, { pointerId: 2 });
    pointer(compare, 'pointermove', 100);
    expect(value()).toBe(50);
    pointer(compare, 'pointerup', 100);
    pointer(compare, 'pointermove', 180);
    expect(value()).toBe(50);
  });
});
