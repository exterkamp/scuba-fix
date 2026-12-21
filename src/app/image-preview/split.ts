/** Before/after split position helpers. Positions are percentages (0–100) from the left edge. */

export const SPLIT_MIN = 0;
export const SPLIT_MAX = 100;

export function clampSplit(value: number): number {
  return Math.min(SPLIT_MAX, Math.max(SPLIT_MIN, value));
}

/** Split position for a pointer at `clientX` over an element spanning `left`..`left + width`. */
export function splitFromPointer(clientX: number, left: number, width: number): number {
  if (!(width > 0)) return 50;
  return clampSplit(((clientX - left) / width) * 100);
}

/**
 * Split position while dragging a handle grabbed at pointer position `grabPointer` (0–100) when the
 * split was `grabSplit`. The handle is drawn inset from the image edges, so the two can differ; each
 * side of the grab point is mapped linearly onto the matching side of the split, so grabbing never
 * jumps and both edges stay reachable in one drag.
 */
export function splitFromDrag(pointer: number, grabPointer: number, grabSplit: number): number {
  const p = clampSplit(pointer);
  if (p < grabPointer) return (grabSplit * p) / grabPointer;
  if (p > grabPointer) return grabSplit + ((SPLIT_MAX - grabSplit) * (p - grabPointer)) / (SPLIT_MAX - grabPointer);
  return grabSplit;
}

/**
 * New split position for a key press on the slider handle, or null if the key isn't handled.
 * Arrows move 1% (10% with Shift), Page Up/Down 10%, Home/End jump to the edges.
 */
export function splitFromKey(key: string, shiftKey: boolean, current: number): number | null {
  const step = shiftKey ? 10 : 1;
  switch (key) {
    case 'ArrowLeft':
    case 'ArrowDown':
      return clampSplit(current - step);
    case 'ArrowRight':
    case 'ArrowUp':
      return clampSplit(current + step);
    case 'PageDown':
      return clampSplit(current - 10);
    case 'PageUp':
      return clampSplit(current + 10);
    case 'Home':
      return SPLIT_MIN;
    case 'End':
      return SPLIT_MAX;
    default:
      return null;
  }
}
