export const STORAGE_KEY = 'photo-editor';
export const SNAP_DIST = 14;

export const FOLD_KEYS = {
  output: 'photo-editor-fold-output-size',
  adjustments: 'photo-editor-fold-adjustments',
  blur: 'photo-editor-fold-blur-regions',
  watermark: 'photo-editor-fold-watermark',
  export: 'photo-editor-fold-export',
} as const;

export const HANDLE_IDS = ['nw', 'n', 'ne', 'w', 'e', 'sw', 's', 'se'] as const;

export const HANDLE_POSITIONS: Record<(typeof HANDLE_IDS)[number], [number, number]> = {
  nw: [0, 0], n: [50, 0], ne: [100, 0],
  w: [0, 50], e: [100, 50],
  sw: [0, 100], s: [50, 100], se: [100, 100],
};

export const WATERMARK_FONTS = [
  { family: 'Miriam Libre', weights: [400, 700] },
  { family: 'Roboto', weights: [300, 400, 500, 600, 700] },
  { family: 'Playfair Display', weights: [400, 500, 600, 700] },
  { family: 'Bebas Neue', weights: [400] },
  { family: 'Pacifico', weights: [400] },
] as const;

export const WEIGHT_LABELS: Record<number, string> = {
  300: 'Light (300)',
  400: 'Regular (400)',
  500: 'Medium (500)',
  600: 'Semi-bold (600)',
  700: 'Bold (700)',
};

export const WATERMARK_PRESETS = {
  'top-left': { x: 0.05, y: 0.05, align: 'left', baseline: 'top' },
  'top-center': { x: 0.5, y: 0.05, align: 'center', baseline: 'top' },
  'top-right': { x: 0.95, y: 0.05, align: 'right', baseline: 'top' },
  'center-left': { x: 0.05, y: 0.5, align: 'left', baseline: 'middle' },
  center: { x: 0.5, y: 0.5, align: 'center', baseline: 'middle' },
  'center-right': { x: 0.95, y: 0.5, align: 'right', baseline: 'middle' },
  'bottom-left': { x: 0.05, y: 0.95, align: 'left', baseline: 'bottom' },
  'bottom-center': { x: 0.5, y: 0.95, align: 'center', baseline: 'bottom' },
  'bottom-right': { x: 0.95, y: 0.95, align: 'right', baseline: 'bottom' },
  custom: null,
} as const;

export type WatermarkPosition = keyof typeof WATERMARK_PRESETS;

export const WATERMARK_POSITIONS: { id: WatermarkPosition; label: string }[] = [
  { id: 'top-left', label: '↖' },
  { id: 'top-center', label: '↑' },
  { id: 'top-right', label: '↗' },
  { id: 'center-left', label: '←' },
  { id: 'center', label: '◎' },
  { id: 'center-right', label: '→' },
  { id: 'bottom-left', label: '↙' },
  { id: 'bottom-center', label: '↓' },
  { id: 'bottom-right', label: '↘' },
  { id: 'custom', label: '✥' },
];

export const SIZE_PRESETS = [
  { group: 'Instagram', options: [
    { value: '1080x1080', label: '1080 × 1080 (Square)' },
    { value: '1080x1350', label: '1080 × 1350 (Portrait)' },
    { value: '1080x566', label: '1080 × 566 (Landscape)' },
    { value: '1080x1920', label: '1080 × 1920 (Stories)' },
  ]},
  { group: 'Twitter/X', options: [
    { value: '1200x675', label: '1200 × 675 (Landscape)' },
    { value: '1200x1200', label: '1200 × 1200 (Square)' },
    { value: '1200x1600', label: '1200 × 1600 (Portrait)' },
    { value: '1200x630', label: '1200 × 630 (Link Preview)' },
  ]},
  { group: 'Facebook', options: [
    { value: '1200x630', label: '1200 × 630 (Link Preview)' },
    { value: '1080x1080', label: '1080 × 1080 (Square)' },
    { value: '1080x1350', label: '1080 × 1350 (Portrait)' },
  ]},
  { group: 'YouTube', options: [
    { value: '1280x720', label: '1280 × 720 (Thumbnail)' },
    { value: '2560x1440', label: '2560 × 1440 (Banner)' },
  ]},
  { group: 'Other', options: [
    { value: '1920x1080', label: '1920 × 1080 (HD)' },
    { value: 'custom', label: 'Custom' },
  ]},
] as const;

export const ADJUSTMENT_SLIDERS = [
  { id: 'exposure', label: 'Exposure', min: -100, max: 100, step: 1, snap: 0, suffix: '', float: false },
  { id: 'brightness', label: 'Brightness', min: 0, max: 200, step: 1, snap: 100, suffix: '%', float: false },
  { id: 'contrast', label: 'Contrast', min: 0, max: 200, step: 1, snap: 100, suffix: '%', float: false },
  { id: 'saturation', label: 'Saturation', min: 0, max: 200, step: 1, snap: 100, suffix: '%', float: false },
  { id: 'hue', label: 'Hue', min: -180, max: 180, step: 1, snap: 0, suffix: '°', float: false },
  { id: 'blur', label: 'Blur', min: 0, max: 20, step: 0.5, snap: 0, suffix: 'px', float: true },
  { id: 'grayscale', label: 'Grayscale', min: 0, max: 100, step: 1, snap: 0, suffix: '%', float: false },
  { id: 'sepia', label: 'Sepia', min: 0, max: 100, step: 1, snap: 0, suffix: '%', float: false },
  { id: 'shadows', label: 'Shadows', min: -100, max: 100, step: 1, snap: 0, suffix: '', float: false },
  { id: 'highlights', label: 'Highlights', min: -100, max: 100, step: 1, snap: 0, suffix: '', float: false },
  { id: 'blackPoint', label: 'Black point', min: 0, max: 100, step: 1, snap: 0, suffix: '%', float: false },
] as const;

export type AdjustmentId = (typeof ADJUSTMENT_SLIDERS)[number]['id'];

export interface BlurRegion {
  id: string;
  x: number;
  y: number;
  width: number;
  height: number;
  amount: number;
  radius: number;
  opacity: number;
}

export interface EditorSettings {
  imageDataUrl: string | null;
  imageLabel: string;
  sourceWidth: number;
  sourceHeight: number;
  imgX: number;
  imgY: number;
  imgW: number;
  imgH: number;
  outputWidth: number;
  outputHeight: number;
  sizePreset: string;
  backgroundColor: string;
  exposure: number;
  brightness: number;
  contrast: number;
  saturation: number;
  hue: number;
  blur: number;
  grayscale: number;
  sepia: number;
  shadows: number;
  highlights: number;
  blackPoint: number;
  watermarkEnabled: boolean;
  watermarkText: string;
  watermarkFont: string;
  watermarkWeight: number;
  watermarkSize: number;
  watermarkColor: string;
  watermarkOpacity: number;
  watermarkPosition: WatermarkPosition;
  watermarkX: number;
  watermarkY: number;
  exportFormat: 'png' | 'jpeg';
  exportQuality: number;
  viewZoom: number | 'fit';
  blurRegions: BlurRegion[];
  selectedBlurRegionId: string | null;
}

export function weightsFor(family: string): readonly number[] {
  return WATERMARK_FONTS.find((font) => font.family === family)?.weights ?? [400];
}

export function nearestWeight(family: string, weight: number): number {
  const weights = weightsFor(family);
  return weights.reduce((best, candidate) =>
    Math.abs(candidate - weight) < Math.abs(best - weight) ? candidate : best
  );
}

export function createDefaultSettings(): EditorSettings {
  return {
    imageDataUrl: null,
    imageLabel: '',
    sourceWidth: 0,
    sourceHeight: 0,
    imgX: 0,
    imgY: 0,
    imgW: 0,
    imgH: 0,
    outputWidth: 1080,
    outputHeight: 1080,
    sizePreset: '1080x1080',
    backgroundColor: '#ffffff',
    exposure: 0,
    brightness: 100,
    contrast: 100,
    saturation: 100,
    hue: 0,
    blur: 0,
    grayscale: 0,
    sepia: 0,
    shadows: 0,
    highlights: 0,
    blackPoint: 0,
    watermarkEnabled: true,
    watermarkText: '',
    watermarkFont: 'Miriam Libre',
    watermarkWeight: 400,
    watermarkSize: 48,
    watermarkColor: '#ffffff',
    watermarkOpacity: 80,
    watermarkPosition: 'bottom-right',
    watermarkX: 95,
    watermarkY: 95,
    exportFormat: 'png',
    exportQuality: 0.92,
    viewZoom: 'fit',
    blurRegions: [],
    selectedBlurRegionId: null,
  };
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

export function normalizeSettings(data: unknown): EditorSettings {
  const settings = createDefaultSettings();
  if (!isRecord(data)) return settings;
  Object.assign(settings, data);
  if (!WATERMARK_FONTS.some((font) => font.family === settings.watermarkFont)) {
    settings.watermarkFont = 'Miriam Libre';
  }
  settings.watermarkWeight = nearestWeight(settings.watermarkFont, Number(settings.watermarkWeight) || 400);
  if (!Array.isArray(settings.blurRegions)) settings.blurRegions = [];
  if (settings.watermarkPosition !== 'custom' && !(settings.watermarkPosition in WATERMARK_PRESETS)) {
    settings.watermarkPosition = 'bottom-right';
  }
  if (settings.exportFormat !== 'png' && settings.exportFormat !== 'jpeg') settings.exportFormat = 'png';
  if (settings.viewZoom !== 'fit' && !Number.isFinite(settings.viewZoom)) settings.viewZoom = 'fit';
  return settings;
}
