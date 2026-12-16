import { SNAP_DIST, type EditorSettings } from './settings';

export function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

export function parseSizePreset(value: string): { width: number; height: number } | null {
  if (value === 'custom') return null;
  const [width, height] = value.split('x').map(Number);
  if (!width || !height) return null;
  return { width, height };
}

export function snapSliderValue(value: number, snap: number, min: number, max: number): number {
  const threshold = (max - min) * 0.025;
  if (Math.abs(value - snap) <= threshold) return snap;
  return value;
}

export function touchDistance(touches: ArrayLike<{ clientX: number; clientY: number }>): number {
  const dx = touches[0].clientX - touches[1].clientX;
  const dy = touches[0].clientY - touches[1].clientY;
  return Math.hypot(dx, dy);
}

export function getResizeAnchor(handle: string, x: number, y: number, w: number, h: number): { x: number; y: number } {
  const anchors: Record<string, { x: number; y: number }> = {
    nw: { x: x + w, y: y + h },
    ne: { x, y: y + h },
    sw: { x: x + w, y },
    se: { x, y },
    n: { x, y: y + h },
    s: { x, y },
    w: { x: x + w, y },
    e: { x, y },
  };
  return anchors[handle] ?? { x, y };
}

function getCoverSize(settings: EditorSettings, sourceWidth: number, sourceHeight: number) {
  const scale = Math.max(settings.outputWidth / sourceWidth, settings.outputHeight / sourceHeight);
  return { w: sourceWidth * scale, h: sourceHeight * scale };
}

function getContainSize(settings: EditorSettings, sourceWidth: number, sourceHeight: number) {
  const scale = Math.min(settings.outputWidth / sourceWidth, settings.outputHeight / sourceHeight);
  return { w: sourceWidth * scale, h: sourceHeight * scale };
}

/** Snap image transform to frame edges, center, and common fill sizes. */
export function snapTransform(settings: EditorSettings, sourceWidth: number, sourceHeight: number): void {
  if (!sourceWidth || !sourceHeight) return;

  const fw = settings.outputWidth;
  const fh = settings.outputHeight;
  const aspect = sourceWidth / sourceHeight;
  const cover = getCoverSize(settings, sourceWidth, sourceHeight);
  const contain = getContainSize(settings, sourceWidth, sourceHeight);

  if (Math.abs(settings.imgX) < SNAP_DIST) settings.imgX = 0;
  if (Math.abs(settings.imgY) < SNAP_DIST) settings.imgY = 0;
  if (Math.abs(settings.imgX + settings.imgW - fw) < SNAP_DIST) settings.imgX = fw - settings.imgW;
  if (Math.abs(settings.imgY + settings.imgH - fh) < SNAP_DIST) settings.imgY = fh - settings.imgH;

  if (Math.abs(settings.imgX + settings.imgW / 2 - fw / 2) < SNAP_DIST) settings.imgX = (fw - settings.imgW) / 2;
  if (Math.abs(settings.imgY + settings.imgH / 2 - fh / 2) < SNAP_DIST) settings.imgY = (fh - settings.imgH) / 2;

  if (Math.abs(settings.imgW - cover.w) < SNAP_DIST) {
    settings.imgW = cover.w;
    settings.imgH = cover.h;
  } else if (Math.abs(settings.imgW - contain.w) < SNAP_DIST) {
    settings.imgW = contain.w;
    settings.imgH = contain.h;
  }

  if (Math.abs(settings.imgX) < SNAP_DIST && Math.abs(settings.imgW - fw) < SNAP_DIST) {
    settings.imgX = 0;
    settings.imgW = fw;
    settings.imgH = fw / aspect;
  }
  if (Math.abs(settings.imgY) < SNAP_DIST && Math.abs(settings.imgH - fh) < SNAP_DIST) {
    settings.imgY = 0;
    settings.imgH = fh;
    settings.imgW = fh * aspect;
  }
  if (Math.abs(settings.imgX + settings.imgW - fw) < SNAP_DIST && Math.abs(settings.imgW - fw) < SNAP_DIST) {
    settings.imgW = fw;
    settings.imgH = fw / aspect;
    settings.imgX = 0;
  }
  if (Math.abs(settings.imgY + settings.imgH - fh) < SNAP_DIST && Math.abs(settings.imgH - fh) < SNAP_DIST) {
    settings.imgH = fh;
    settings.imgW = fh * aspect;
    settings.imgY = 0;
  }

  if (Math.abs(settings.imgX) < SNAP_DIST) settings.imgX = 0;
  if (Math.abs(settings.imgY) < SNAP_DIST) settings.imgY = 0;
  if (Math.abs(settings.imgX + settings.imgW - fw) < SNAP_DIST) settings.imgX = fw - settings.imgW;
  if (Math.abs(settings.imgY + settings.imgH - fh) < SNAP_DIST) settings.imgY = fh - settings.imgH;
}
