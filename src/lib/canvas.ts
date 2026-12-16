import { WATERMARK_PRESETS, type EditorSettings } from './settings';
import { clamp } from './geometry';

const filterCanvas = document.createElement('canvas');
let filteredCacheSource: CanvasImageSource | null = null;
let filteredCacheKey = '';

function context2d(canvas: HTMLCanvasElement): CanvasRenderingContext2D {
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas is not available.');
  return ctx;
}

function buildFilterString(settings: EditorSettings): string {
  const exposureFactor = 1 + settings.exposure / 100;
  const brightness = (settings.brightness / 100) * exposureFactor;
  return [
    `brightness(${brightness})`,
    `contrast(${settings.contrast / 100})`,
    `saturate(${settings.saturation / 100})`,
    `hue-rotate(${settings.hue}deg)`,
    `blur(${settings.blur}px)`,
    `grayscale(${settings.grayscale}%)`,
    `sepia(${settings.sepia}%)`,
  ].join(' ');
}

/**
 * Shadows, highlights, and black point are not available via canvas filter().
 * Applied per-pixel after CSS filters (standard levels-style tone mapping).
 */
function applyToneAdjustments(imageData: ImageData, settings: EditorSettings): void {
  const { shadows, highlights, blackPoint } = settings;
  if (!shadows && !highlights && !blackPoint) return;

  const data = imageData.data;
  const bp = blackPoint / 100;
  const shadowAmt = shadows / 100;
  const highlightAmt = highlights / 100;

  for (let i = 0; i < data.length; i += 4) {
    let r = data[i] / 255;
    let g = data[i + 1] / 255;
    let b = data[i + 2] / 255;

    if (blackPoint > 0 && bp < 1) {
      r = clamp((r - bp) / (1 - bp), 0, 1);
      g = clamp((g - bp) / (1 - bp), 0, 1);
      b = clamp((b - bp) / (1 - bp), 0, 1);
    }

    const lum = 0.2126 * r + 0.7152 * g + 0.0722 * b;

    if (shadowAmt !== 0 && lum < 0.5) {
      const weight = 1 - lum * 2;
      const lift = shadowAmt * 0.45 * weight;
      r = clamp(r + lift, 0, 1);
      g = clamp(g + lift, 0, 1);
      b = clamp(b + lift, 0, 1);
    }

    if (highlightAmt !== 0 && lum > 0.5) {
      const weight = (lum - 0.5) * 2;
      const adjust = highlightAmt * 0.45 * weight;
      r = clamp(r + adjust, 0, 1);
      g = clamp(g + adjust, 0, 1);
      b = clamp(b + adjust, 0, 1);
    }

    data[i] = Math.round(r * 255);
    data[i + 1] = Math.round(g * 255);
    data[i + 2] = Math.round(b * 255);
  }
}

function getFilteredImage(sourceImage: CanvasImageSource, settings: EditorSettings): HTMLCanvasElement {
  const key = [
    settings.sourceWidth,
    settings.sourceHeight,
    settings.exposure,
    settings.brightness,
    settings.contrast,
    settings.saturation,
    settings.hue,
    settings.blur,
    settings.grayscale,
    settings.sepia,
    settings.shadows,
    settings.highlights,
    settings.blackPoint,
  ].join('|');

  if (
    filteredCacheSource === sourceImage &&
    filteredCacheKey === key &&
    filterCanvas.width === settings.sourceWidth &&
    filterCanvas.height === settings.sourceHeight
  ) {
    return filterCanvas;
  }

  filterCanvas.width = settings.sourceWidth;
  filterCanvas.height = settings.sourceHeight;
  const ctx = context2d(filterCanvas);
  ctx.clearRect(0, 0, filterCanvas.width, filterCanvas.height);
  ctx.filter = buildFilterString(settings);
  ctx.drawImage(sourceImage, 0, 0);
  ctx.filter = 'none';

  if (settings.shadows || settings.highlights || settings.blackPoint) {
    const imageData = ctx.getImageData(0, 0, filterCanvas.width, filterCanvas.height);
    applyToneAdjustments(imageData, settings);
    ctx.putImageData(imageData, 0, 0);
  }

  filteredCacheSource = sourceImage;
  filteredCacheKey = key;
  return filterCanvas;
}

function drawWatermark(ctx: CanvasRenderingContext2D, settings: EditorSettings, fw: number, fh: number): void {
  if (!settings.watermarkEnabled || !settings.watermarkText.trim()) return;

  ctx.save();
  ctx.font = `${settings.watermarkWeight} ${settings.watermarkSize}px "${settings.watermarkFont}", sans-serif`;
  ctx.fillStyle = settings.watermarkColor;
  ctx.globalAlpha = settings.watermarkOpacity / 100;

  let x: number;
  let y: number;
  if (settings.watermarkPosition === 'custom') {
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    x = (settings.watermarkX / 100) * fw;
    y = (settings.watermarkY / 100) * fh;
  } else {
    const preset = WATERMARK_PRESETS[settings.watermarkPosition];
    ctx.textAlign = preset.align;
    ctx.textBaseline = preset.baseline;
    x = preset.x * fw;
    y = preset.y * fh;
  }

  ctx.fillText(settings.watermarkText, x, y);
  ctx.restore();
}

function drawImageLayer(
  ctx: CanvasRenderingContext2D,
  filtered: HTMLCanvasElement,
  settings: EditorSettings,
  dimmed = false,
): void {
  if (dimmed) {
    ctx.save();
    ctx.globalAlpha = 0.35;
    ctx.drawImage(filtered, settings.imgX, settings.imgY, settings.imgW, settings.imgH);
    ctx.restore();
    return;
  }

  ctx.drawImage(filtered, settings.imgX, settings.imgY, settings.imgW, settings.imgH);
}

function intersectRects(
  a: { x: number; y: number; width: number; height: number },
  b: { x: number; y: number; width: number; height: number },
) {
  const x = Math.max(a.x, b.x);
  const y = Math.max(a.y, b.y);
  const right = Math.min(a.x + a.width, b.x + b.width);
  const bottom = Math.min(a.y + a.height, b.y + b.height);
  return { x, y, width: Math.max(0, right - x), height: Math.max(0, bottom - y) };
}

function buildRoundedRectPath(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  width: number,
  height: number,
  radius: number,
): void {
  const r = Math.min(radius, width / 2, height / 2);
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + width - r, y);
  ctx.quadraticCurveTo(x + width, y, x + width, y + r);
  ctx.lineTo(x + width, y + height - r);
  ctx.quadraticCurveTo(x + width, y + height, x + width - r, y + height);
  ctx.lineTo(x + r, y + height);
  ctx.quadraticCurveTo(x, y + height, x, y + height - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
}

function drawBlurRegions(ctx: CanvasRenderingContext2D, filtered: HTMLCanvasElement, settings: EditorSettings): void {
  if (!Array.isArray(settings.blurRegions) || settings.blurRegions.length === 0) return;

  const imageBounds = {
    x: settings.imgX,
    y: settings.imgY,
    width: settings.imgW,
    height: settings.imgH,
  };

  for (const region of settings.blurRegions) {
    if (!region?.width || !region?.height || region.amount <= 0) continue;
    const intersection = intersectRects(
      { x: region.x, y: region.y, width: region.width, height: region.height },
      imageBounds,
    );
    if (intersection.width <= 0 || intersection.height <= 0) continue;

    ctx.save();
    buildRoundedRectPath(
      ctx,
      intersection.x,
      intersection.y,
      intersection.width,
      intersection.height,
      Math.max(0, region.radius || 0),
    );
    ctx.clip();
    ctx.filter = `blur(${Math.max(0, region.amount || 0)}px)`;
    ctx.globalAlpha = clamp((region.opacity ?? 100) / 100, 0, 1);
    ctx.drawImage(filtered, settings.imgX, settings.imgY, settings.imgW, settings.imgH);
    ctx.filter = 'none';
    ctx.restore();
  }
}

export function renderEditorCanvas(
  targetCanvas: HTMLCanvasElement,
  sourceImage: CanvasImageSource | null,
  settings: EditorSettings,
): void {
  const w = settings.outputWidth;
  const h = settings.outputHeight;
  const ctx = context2d(targetCanvas);
  targetCanvas.width = w;
  targetCanvas.height = h;

  ctx.fillStyle = settings.backgroundColor;
  ctx.fillRect(0, 0, w, h);
  if (!sourceImage) return;

  const filtered = getFilteredImage(sourceImage, settings);
  drawImageLayer(ctx, filtered, settings, true);

  ctx.save();
  ctx.beginPath();
  ctx.rect(0, 0, w, h);
  ctx.clip();
  ctx.fillStyle = settings.backgroundColor;
  ctx.fillRect(0, 0, w, h);
  drawImageLayer(ctx, filtered, settings, false);
  drawBlurRegions(ctx, filtered, settings);
  ctx.restore();

  drawWatermark(ctx, settings, w, h);
}

export function renderExportCanvas(
  targetCanvas: HTMLCanvasElement,
  sourceImage: CanvasImageSource | null,
  settings: EditorSettings,
): void {
  const w = settings.outputWidth;
  const h = settings.outputHeight;
  const ctx = context2d(targetCanvas);
  targetCanvas.width = w;
  targetCanvas.height = h;

  ctx.fillStyle = settings.backgroundColor;
  ctx.fillRect(0, 0, w, h);
  if (!sourceImage) return;

  const filtered = getFilteredImage(sourceImage, settings);
  ctx.save();
  ctx.beginPath();
  ctx.rect(0, 0, w, h);
  ctx.clip();
  ctx.drawImage(filtered, settings.imgX, settings.imgY, settings.imgW, settings.imgH);
  drawBlurRegions(ctx, filtered, settings);
  ctx.restore();

  drawWatermark(ctx, settings, w, h);
}

export function measureWatermarkHit(settings: EditorSettings, text: string) {
  const canvas = document.createElement('canvas');
  const ctx = context2d(canvas);
  ctx.font = `${settings.watermarkWeight} ${settings.watermarkSize}px "${settings.watermarkFont}", sans-serif`;
  const textW = ctx.measureText(text).width;
  const textH = settings.watermarkSize;
  const tx = (settings.watermarkX / 100) * settings.outputWidth;
  const ty = (settings.watermarkY / 100) * settings.outputHeight;
  return { textW, textH, tx, ty };
}

export function canvasToBlob(canvas: HTMLCanvasElement, format: string, quality: number): Promise<Blob | null> {
  return new Promise((resolve) => {
    if (format === 'jpeg') {
      const flat = document.createElement('canvas');
      flat.width = canvas.width;
      flat.height = canvas.height;
      const ctx = context2d(flat);
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, flat.width, flat.height);
      ctx.drawImage(canvas, 0, 0);
      flat.toBlob(resolve, 'image/jpeg', quality);
    } else {
      canvas.toBlob(resolve, 'image/png');
    }
  });
}
