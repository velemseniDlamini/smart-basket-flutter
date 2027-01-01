export type Size = { width: number; height: number };
export type Rect = Size & { x: number; y: number };

/** Signs are often a little wider than the frame, so some of the edge is kept. */
const MARGIN = 0.2;

/**
 * The part of a photo that was inside the on-screen frame, plus a margin.
 *
 * The preview fills the screen, so the photo holds more than the shopper sees:
 * it is scaled up until it covers the view and the overflow is cut off evenly.
 * Returns null, meaning use the whole photo, when the two can't be matched.
 */
export function cropToFrame(photo: Size, view: Size, frame: Rect | null) {
  if (!frame || !(frame.width > 0) || !(frame.height > 0)) return null;
  if (!(photo.width > 0) || !(photo.height > 0) || !(view.width > 0) || !(view.height > 0)) return null;
  // A sideways photo: its size was reported before it was turned upright.
  if (photo.width > photo.height !== view.width > view.height) return null;

  const scale = Math.max(view.width / photo.width, view.height / photo.height);
  const hiddenX = (photo.width * scale - view.width) / 2;
  const hiddenY = (photo.height * scale - view.height) / 2;
  const clamp = (value: number, max: number) => Math.round(Math.min(Math.max(value, 0), max));
  const left = clamp((frame.x - frame.width * MARGIN + hiddenX) / scale, photo.width);
  const top = clamp((frame.y - frame.height * MARGIN + hiddenY) / scale, photo.height);
  const right = clamp((frame.x + frame.width * (1 + MARGIN) + hiddenX) / scale, photo.width);
  const bottom = clamp((frame.y + frame.height * (1 + MARGIN) + hiddenY) / scale, photo.height);
  if (right - left < 1 || bottom - top < 1) return null;
  return { originX: left, originY: top, width: right - left, height: bottom - top };
}
