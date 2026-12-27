// Coordinates are fractions of the input image or of the captured viewport.
export interface Hit {
  url: string;
  x: number;
  y: number;
  width: number;
  height: number;
}

export function asLink(raw: string): string | null {
  const value = raw.trim();
  if (!/^https?:\/\/[^/\\\s]/i.test(value) || /[\u0000-\u001f\u007f\\]/.test(value)) return null;
  try {
    const url = new URL(value);
    if (url.username || url.password) return null;
    return url.href;
  } catch {
    return null;
  }
}

export function boxFor(hit: Hit, rect: DOMRectReadOnly) {
  return new DOMRect(
    rect.left + hit.x * rect.width, rect.top + hit.y * rect.height,
    hit.width * rect.width, hit.height * rect.height,
  );
}
