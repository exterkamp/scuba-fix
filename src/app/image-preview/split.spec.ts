import { clampSplit, splitFromKey, splitFromPointer } from './split';

describe('split helpers', () => {
  it('clamps to 0–100', () => {
    expect(clampSplit(-5)).toBe(0);
    expect(clampSplit(42.5)).toBe(42.5);
    expect(clampSplit(130)).toBe(100);
  });

  it('maps a pointer position to a percentage of the element width', () => {
    expect(splitFromPointer(150, 100, 200)).toBe(25);
    expect(splitFromPointer(300, 100, 200)).toBe(100);
  });

  it('clamps pointer positions outside the element to the edges', () => {
    expect(splitFromPointer(50, 100, 200)).toBe(0);
    expect(splitFromPointer(500, 100, 200)).toBe(100);
  });

  it('falls back to the middle for a zero-width element', () => {
    expect(splitFromPointer(10, 0, 0)).toBe(50);
  });

  it('moves 1% per arrow key and 10% with Shift', () => {
    expect(splitFromKey('ArrowRight', false, 50)).toBe(51);
    expect(splitFromKey('ArrowLeft', false, 50)).toBe(49);
    expect(splitFromKey('ArrowRight', true, 50)).toBe(60);
    expect(splitFromKey('ArrowLeft', true, 50)).toBe(40);
    expect(splitFromKey('ArrowUp', false, 50)).toBe(51);
    expect(splitFromKey('ArrowDown', false, 50)).toBe(49);
  });

  it('jumps to the edges with Home and End and clamps steps there', () => {
    expect(splitFromKey('Home', false, 37)).toBe(0);
    expect(splitFromKey('End', false, 37)).toBe(100);
    expect(splitFromKey('ArrowLeft', true, 4)).toBe(0);
    expect(splitFromKey('ArrowRight', false, 100)).toBe(100);
  });

  it('ignores other keys', () => {
    expect(splitFromKey('a', false, 50)).toBeNull();
    expect(splitFromKey(' ', false, 50)).toBeNull();
    expect(splitFromKey('Enter', false, 50)).toBeNull();
  });
});
