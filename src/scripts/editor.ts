import { canvasToBlob, measureWatermarkHit, renderEditorCanvas, renderExportCanvas } from '../lib/canvas';
import { ensureFont } from '../lib/fonts';
import { clamp, getResizeAnchor, parseSizePreset, snapSliderValue, snapTransform, touchDistance } from '../lib/geometry';
import {
  HANDLE_IDS,
  HANDLE_POSITIONS,
  STORAGE_KEY,
  WEIGHT_LABELS,
  createDefaultSettings,
  nearestWeight,
  normalizeSettings,
  weightsFor,
  type BlurRegion,
  type EditorSettings,
  type WatermarkPosition,
} from '../lib/settings';

function must<T extends HTMLElement>(id: string): T {
  const el = document.getElementById(id);
  if (!(el instanceof HTMLElement)) throw new Error(`Missing #${id}`);
  return el as T;
}

function isPosition(value: string): value is WatermarkPosition {
  return [
    'top-left', 'top-center', 'top-right',
    'center-left', 'center', 'center-right',
    'bottom-left', 'bottom-center', 'bottom-right',
    'custom',
  ].includes(value);
}

export function startEditor(): void {
  const settings: EditorSettings = createDefaultSettings();
  let sourceImage: HTMLImageElement | null = null;
  let saveTimer = 0;
  let statusTimer = 0;
  let displayScale = 1;
  let fitScale = 1;
  let interactionScale: number | null = null;
  let isDragging = false;
  let rafId = 0;
  let renderToken = 0;

  const workspace = must<HTMLElement>('workspace');
  const dropZone = must<HTMLElement>('drop-zone');
  const dropFile = must<HTMLInputElement>('drop-file');
  const canvasArea = must<HTMLElement>('canvas-area');
  const zoomLabel = must<HTMLElement>('zoom-label');
  const wrap = must<HTMLElement>('canvas-wrap');
  const stage = must<HTMLElement>('canvas-stage');
  const previewCanvas = must<HTMLCanvasElement>('preview-canvas');
  const overlay = must<HTMLElement>('edit-overlay');
  const fileInput = must<HTMLInputElement>('file-input');
  const removeButton = must<HTMLButtonElement>('remove-image');
  const imageInfo = must<HTMLElement>('image-info');
  const sizePreset = must<HTMLSelectElement>('size-preset');
  const customSize = must<HTMLElement>('custom-size');
  const outputWidth = must<HTMLInputElement>('output-width');
  const outputHeight = must<HTMLInputElement>('output-height');
  const backgroundColor = must<HTMLInputElement>('background-color');
  const blurEmpty = must<HTMLElement>('blur-empty');
  const blurEditor = must<HTMLElement>('blur-editor');
  const blurSelect = must<HTMLSelectElement>('blur-select');
  const blurX = must<HTMLInputElement>('blur-x');
  const blurY = must<HTMLInputElement>('blur-y');
  const blurWidth = must<HTMLInputElement>('blur-width');
  const blurHeight = must<HTMLInputElement>('blur-height');
  const watermarkEnabled = must<HTMLInputElement>('watermark-enabled');
  const watermarkText = must<HTMLInputElement>('watermark-text');
  const watermarkFont = must<HTMLSelectElement>('watermark-font');
  const watermarkWeight = must<HTMLSelectElement>('watermark-weight');
  const watermarkColor = must<HTMLInputElement>('watermark-color');
  const watermarkHint = must<HTMLElement>('watermark-hint');
  const exportFormat = must<HTMLSelectElement>('export-format');
  const exportQualityField = must<HTMLElement>('export-quality-field');
  const exportStatus = must<HTMLElement>('export-status');
  const renderCanvas = document.createElement('canvas');

  const drag = {
    active: false,
    mode: '' as '' | 'move' | 'resize' | 'watermark' | 'blur-move' | 'blur-resize',
    handle: '',
    screenStartX: 0,
    screenStartY: 0,
    startImgX: 0,
    startImgY: 0,
    anchorX: 0,
    anchorY: 0,
    startRegionX: 0,
    startRegionY: 0,
    startRegionW: 0,
    startRegionH: 0,
    regionId: '' as string | null,
  };
  const pinch = { active: false, startDist: 0, startZoom: 1 };
  const sliderTimers = new Map<string, number>();

  function writeStorage(): void {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(settings));
    } catch {
      /* storage full or unavailable */
    }
  }

  function persist(): void {
    window.clearTimeout(saveTimer);
    saveTimer = window.setTimeout(writeStorage, 400);
  }

  function persistNow(): void {
    window.clearTimeout(saveTimer);
    writeStorage();
  }

  function showStatus(message: string, isError = false): void {
    exportStatus.hidden = false;
    exportStatus.textContent = message;
    exportStatus.className = isError ? 'status status-error' : 'status status-success';
    window.clearTimeout(statusTimer);
    statusTimer = window.setTimeout(() => {
      exportStatus.hidden = true;
    }, 3000);
  }

  function hasImage(): boolean {
    return sourceImage !== null;
  }

  function isCustomWatermark(): boolean {
    return settings.watermarkPosition === 'custom'
      && settings.watermarkEnabled
      && settings.watermarkText.trim().length > 0;
  }

  function selectedBlurRegion(): BlurRegion | null {
    return settings.blurRegions.find((region) => region.id === settings.selectedBlurRegionId) ?? null;
  }

  function resetImageTransform(): void {
    if (!sourceImage) return;
    const scale = Math.max(
      settings.outputWidth / settings.sourceWidth,
      settings.outputHeight / settings.sourceHeight,
    );
    settings.imgW = settings.sourceWidth * scale;
    settings.imgH = settings.sourceHeight * scale;
    settings.imgX = (settings.outputWidth - settings.imgW) / 2;
    settings.imgY = (settings.outputHeight - settings.imgH) / 2;
  }

  function setNumber(input: HTMLInputElement, value: number): void {
    if (document.activeElement === input) return;
    const next = String(Math.round(value));
    if (input.value !== next) input.value = next;
  }

  function setText(input: HTMLInputElement | HTMLSelectElement, value: string): void {
    if (document.activeElement === input) return;
    if (input.value !== value) input.value = value;
  }

  function sliderRawValue(row: HTMLElement): number {
    if (row.dataset.slider === 'exportQuality') return Math.round(settings.exportQuality * 100);
    if (row.dataset.blur) {
      const region = selectedBlurRegion();
      if (!region) return 0;
      const key = row.dataset.blur as keyof BlurRegion;
      const value = region[key];
      return typeof value === 'number' ? value : 0;
    }
    const id = row.dataset.slider as keyof EditorSettings;
    const value = settings[id];
    return typeof value === 'number' ? value : 0;
  }

  function syncSlider(row: HTMLElement): void {
    const edit = row.querySelector<HTMLElement>('.value-edit');
    if (edit && !edit.hidden) return;
    const range = row.querySelector<HTMLInputElement>('input[type="range"]');
    const valueBtn = row.querySelector<HTMLButtonElement>('[data-value-btn]');
    if (!range || !valueBtn) return;
    const value = sliderRawValue(row);
    const shown = row.dataset.float === '1' ? value : Math.round(value);
    range.value = String(value);
    valueBtn.textContent = `${shown}${row.dataset.suffix ?? ''}`;
  }

  function syncWeightOptions(): void {
    const weights = weightsFor(settings.watermarkFont);
    const signature = weights.join(',');
    if (watermarkWeight.dataset.signature !== signature) {
      watermarkWeight.replaceChildren();
      for (const weight of weights) {
        const option = document.createElement('option');
        option.value = String(weight);
        option.textContent = WEIGHT_LABELS[weight] ?? String(weight);
        watermarkWeight.append(option);
      }
      watermarkWeight.dataset.signature = signature;
    }
    setText(watermarkWeight, String(settings.watermarkWeight));
  }

  function syncBlur(): void {
    const regions = settings.blurRegions;
    blurEmpty.hidden = regions.length > 0;
    blurEditor.hidden = regions.length === 0;
    if (regions.length === 0) return;

    const signature = regions.map((region) => region.id).join(',');
    if (blurSelect.dataset.signature !== signature) {
      blurSelect.replaceChildren();
      regions.forEach((region, index) => {
        const option = document.createElement('option');
        option.value = region.id;
        option.textContent = `Region ${index + 1}`;
        blurSelect.append(option);
      });
      blurSelect.dataset.signature = signature;
    }
    if (!regions.some((region) => region.id === settings.selectedBlurRegionId)) {
      settings.selectedBlurRegionId = regions[regions.length - 1]?.id ?? null;
    }
    setText(blurSelect, settings.selectedBlurRegionId ?? '');
    const region = selectedBlurRegion();
    if (!region) return;
    setNumber(blurX, region.x);
    setNumber(blurY, region.y);
    setNumber(blurWidth, region.width);
    setNumber(blurHeight, region.height);
  }

  function syncForm(): void {
    removeButton.hidden = !hasImage();
    imageInfo.hidden = !hasImage();
    imageInfo.textContent = hasImage()
      ? `${settings.imageLabel} — ${settings.sourceWidth} × ${settings.sourceHeight}px`
      : '';
    dropZone.hidden = hasImage();
    canvasArea.hidden = !hasImage();
    workspace.classList.toggle('has-image', hasImage());

    setText(sizePreset, settings.sizePreset);
    customSize.hidden = settings.sizePreset !== 'custom';
    setNumber(outputWidth, settings.outputWidth);
    setNumber(outputHeight, settings.outputHeight);
    setText(backgroundColor, settings.backgroundColor);

    document.querySelectorAll<HTMLElement>('[data-slider], [data-blur]').forEach(syncSlider);
    syncBlur();

    watermarkEnabled.checked = settings.watermarkEnabled;
    setText(watermarkText, settings.watermarkText);
    setText(watermarkFont, settings.watermarkFont);
    syncWeightOptions();
    setText(watermarkColor, settings.watermarkColor);
    watermarkHint.hidden = settings.watermarkPosition !== 'custom';
    document.querySelectorAll<HTMLButtonElement>('[data-position]').forEach((button) => {
      button.classList.toggle('active', button.dataset.position === settings.watermarkPosition);
    });

    setText(exportFormat, settings.exportFormat);
    exportQualityField.hidden = settings.exportFormat !== 'jpeg';
  }

  function computeFitScale(): number {
    const rect = wrap.getBoundingClientRect();
    const pad = 24;
    const availW = rect.width - pad;
    const availH = rect.height - pad;
    if (availW <= 0 || availH <= 0) return 1;
    return Math.min(availW / settings.outputWidth, availH / settings.outputHeight);
  }

  function currentViewZoom(): number {
    fitScale = computeFitScale();
    return settings.viewZoom === 'fit' ? fitScale : settings.viewZoom;
  }

  function updateDisplayScale(): void {
    displayScale = currentViewZoom();
    zoomLabel.textContent = settings.viewZoom === 'fit'
      ? `Fit (${Math.round(fitScale * 100)}%)`
      : `${Math.round(settings.viewZoom * 100)}%`;
  }

  function updateOverlay(): void {
    const scale = interactionScale ?? displayScale;
    const w = Math.round(settings.outputWidth * scale);
    const h = Math.round(settings.outputHeight * scale);
    stage.style.width = `${w}px`;
    stage.style.height = `${h}px`;
    previewCanvas.style.width = `${w}px`;
    previewCanvas.style.height = `${h}px`;
    overlay.style.width = `${w}px`;
    overlay.style.height = `${h}px`;
    previewCanvas.classList.toggle('watermark-active', isCustomWatermark());
    previewCanvas.classList.toggle('dragging', isDragging);

    if (!hasImage()) {
      overlay.hidden = true;
      overlay.replaceChildren();
      return;
    }

    overlay.hidden = false;
    overlay.replaceChildren();
    for (const region of settings.blurRegions) {
      const el = document.createElement('div');
      const selected = region.id === settings.selectedBlurRegionId;
      el.className = selected ? 'blur-region selected' : 'blur-region';
      el.dataset.regionId = region.id;
      el.style.left = `${region.x * scale}px`;
      el.style.top = `${region.y * scale}px`;
      el.style.width = `${region.width * scale}px`;
      el.style.height = `${region.height * scale}px`;
      el.style.borderRadius = `${(region.radius || 0) * scale}px`;
      if (selected) {
        for (const id of HANDLE_IDS) {
          const handle = document.createElement('div');
          handle.className = 'handle';
          handle.dataset.handle = id;
          handle.dataset.regionId = region.id;
          handle.style.left = `${HANDLE_POSITIONS[id][0]}%`;
          handle.style.top = `${HANDLE_POSITIONS[id][1]}%`;
          el.append(handle);
        }
      }
      overlay.append(el);
    }

    const selection = document.createElement('div');
    selection.className = 'img-selection';
    selection.style.left = `${settings.imgX * scale}px`;
    selection.style.top = `${settings.imgY * scale}px`;
    selection.style.width = `${settings.imgW * scale}px`;
    selection.style.height = `${settings.imgH * scale}px`;
    for (const id of HANDLE_IDS) {
      const handle = document.createElement('div');
      handle.className = 'handle';
      handle.dataset.handle = id;
      handle.style.left = `${HANDLE_POSITIONS[id][0]}%`;
      handle.style.top = `${HANDLE_POSITIONS[id][1]}%`;
      selection.append(handle);
    }
    overlay.append(selection);
  }

  async function paintPreview(): Promise<void> {
    const token = ++renderToken;
    if (!sourceImage) return;
    if (settings.watermarkEnabled && settings.watermarkText.trim()) {
      await ensureFont(settings.watermarkFont, settings.watermarkWeight);
    }
    if (token !== renderToken || !sourceImage) return;
    renderEditorCanvas(renderCanvas, sourceImage, settings);
    const ctx = previewCanvas.getContext('2d');
    if (!ctx) return;
    previewCanvas.width = settings.outputWidth;
    previewCanvas.height = settings.outputHeight;
    ctx.drawImage(renderCanvas, 0, 0);
  }

  function renderFull(): void {
    if (!hasImage()) return;
    updateDisplayScale();
    updateOverlay();
    void paintPreview();
  }

  function renderInteraction(): void {
    updateOverlay();
    void paintPreview();
  }

  function scheduleRender(): void {
    if (rafId) return;
    rafId = requestAnimationFrame(() => {
      rafId = 0;
      renderFull();
    });
  }

  function loadImageFromSource(src: string, label: string, isNewImage: boolean): void {
    const img = new Image();
    img.onload = () => {
      settings.imageDataUrl = src;
      settings.imageLabel = label || 'Image';
      sourceImage = img;
      settings.sourceWidth = img.naturalWidth;
      settings.sourceHeight = img.naturalHeight;
      if (isNewImage || !settings.imgW || !settings.imgH) resetImageTransform();
      persist();
      syncForm();
      requestAnimationFrame(() => renderFull());
    };
    img.onerror = () => showStatus('Could not load image.', true);
    img.src = src;
  }

  function confirmReplace(): boolean {
    if (!hasImage()) return true;
    return window.confirm("You'll lose the current progress. Are you sure you want to upload a new image?");
  }

  function loadFile(file: File | null | undefined, skipConfirm = false): void {
    if (!file?.type.startsWith('image/')) return;
    if (!skipConfirm && !confirmReplace()) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') loadImageFromSource(reader.result, file.name, true);
    };
    reader.readAsDataURL(file);
  }

  function applySizePreset(): void {
    if (settings.sizePreset !== 'custom') {
      const size = parseSizePreset(settings.sizePreset);
      if (size) {
        settings.outputWidth = size.width;
        settings.outputHeight = size.height;
      }
    }
    resetImageTransform();
    persist();
    syncForm();
    scheduleRender();
  }

  function resetFilters(): void {
    settings.exposure = 0;
    settings.brightness = 100;
    settings.contrast = 100;
    settings.saturation = 100;
    settings.hue = 0;
    settings.blur = 0;
    settings.grayscale = 0;
    settings.sepia = 0;
    settings.shadows = 0;
    settings.highlights = 0;
    settings.blackPoint = 0;
    persist();
    syncForm();
    scheduleRender();
  }

  function assignSettingNumber(id: string, value: number): void {
    const key = id as keyof EditorSettings;
    if (typeof settings[key] === 'number') {
      (settings as unknown as Record<string, number>)[id] = value;
    }
  }

  function updateSelectedBlurRegion(patch: Partial<BlurRegion>): void {
    const region = selectedBlurRegion();
    if (!region) return;
    Object.assign(region, patch);
    region.width = Math.max(10, region.width);
    region.height = Math.max(10, region.height);
    region.amount = clamp(region.amount, 1, 40);
    region.radius = clamp(region.radius, 0, 200);
    region.opacity = clamp(region.opacity, 10, 100);
    persist();
    syncForm();
    scheduleRender();
  }

  function applySlider(row: HTMLElement, raw: string, useSnap: boolean): void {
    const min = Number(row.dataset.min);
    const max = Number(row.dataset.max);
    const snap = Number(row.dataset.snap ?? 0);
    const isFloat = row.dataset.float === '1';
    let value = Number(raw);
    if (!Number.isFinite(value)) return;
    if (useSnap) value = snapSliderValue(value, snap, min, max);
    value = clamp(value, min, max);
    if (!isFloat) value = Math.round(value);

    if (row.dataset.blur) {
      const key = row.dataset.blur as keyof BlurRegion;
      updateSelectedBlurRegion({ [key]: value });
      return;
    }
    if (row.dataset.slider === 'exportQuality') {
      settings.exportQuality = value / 100;
      persist();
      syncSlider(row);
      return;
    }
    assignSettingNumber(row.dataset.slider ?? '', value);
    persist();
    syncSlider(row);
    scheduleRender();
  }

  function onSliderInput(row: HTMLElement, raw: string): void {
    const key = row.dataset.slider ?? row.dataset.blur ?? '';
    const apply = () => applySlider(row, raw, true);
    if (row.dataset.debounce !== '1') {
      apply();
      return;
    }
    const existing = sliderTimers.get(key);
    if (existing) window.clearTimeout(existing);
    sliderTimers.set(key, window.setTimeout(() => {
      sliderTimers.delete(key);
      apply();
    }, 90));
  }

  function onPrecise(row: HTMLElement, raw: string): void {
    const key = row.dataset.slider ?? row.dataset.blur ?? '';
    const existing = sliderTimers.get(key);
    if (existing) {
      window.clearTimeout(existing);
      sliderTimers.delete(key);
    }
    applySlider(row, raw, false);
  }

  function bindSlider(row: HTMLElement): void {
    const range = row.querySelector<HTMLInputElement>('input[type="range"]');
    const valueBtn = row.querySelector<HTMLButtonElement>('[data-value-btn]');
    const edit = row.querySelector<HTMLElement>('.value-edit');
    const precise = row.querySelector<HTMLInputElement>('.value-input');
    const ok = row.querySelector<HTMLButtonElement>('.value-ok');
    if (!range || !valueBtn || !edit || !precise || !ok) return;

    range.addEventListener('input', () => onSliderInput(row, range.value));
    valueBtn.addEventListener('click', (event) => {
      event.preventDefault();
      event.stopPropagation();
      const current = sliderRawValue(row);
      precise.value = String(row.dataset.float === '1' ? current : Math.round(current));
      valueBtn.hidden = true;
      edit.hidden = false;
      precise.focus();
      precise.select();
    });

    const closeEdit = () => {
      edit.hidden = true;
      valueBtn.hidden = false;
    };
    const commit = () => {
      if (edit.hidden) return;
      closeEdit();
      if (Number.isNaN(Number(precise.value))) {
        syncSlider(row);
        return;
      }
      onPrecise(row, precise.value);
    };
    ok.addEventListener('mousedown', (event) => {
      event.preventDefault();
    });
    ok.addEventListener('click', (event) => {
      event.preventDefault();
      event.stopPropagation();
      commit();
    });
    precise.addEventListener('keydown', (event) => {
      if (event.key === 'Enter') {
        event.preventDefault();
        commit();
      } else if (event.key === 'Escape') {
        event.preventDefault();
        closeEdit();
        syncSlider(row);
        precise.blur();
      }
    });
    precise.addEventListener('blur', () => {
      commit();
    });
  }

  function addBlurRegion(): void {
    const width = Math.max(80, Math.round(settings.outputWidth * 0.2));
    const height = Math.max(80, Math.round(settings.outputHeight * 0.2));
    const region: BlurRegion = {
      id: `blur-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
      x: Math.round((settings.outputWidth - width) / 2),
      y: Math.round((settings.outputHeight - height) / 2),
      width,
      height,
      amount: 10,
      radius: 12,
      opacity: 100,
    };
    settings.blurRegions.push(region);
    settings.selectedBlurRegionId = region.id;
    persist();
    syncForm();
    scheduleRender();
  }

  function removeImage(): void {
    if (!hasImage()) return;
    if (!window.confirm('Remove the current image? Your settings will be kept.')) return;
    settings.imageDataUrl = null;
    settings.imageLabel = '';
    sourceImage = null;
    settings.sourceWidth = 0;
    settings.sourceHeight = 0;
    settings.imgX = 0;
    settings.imgY = 0;
    settings.imgW = 0;
    settings.imgH = 0;
    settings.blurRegions = [];
    settings.selectedBlurRegionId = null;
    persistNow();
    syncForm();
    updateOverlay();
  }

  async function downloadImage(): Promise<void> {
    if (!sourceImage) {
      showStatus('Load an image first.', true);
      return;
    }
    if (settings.watermarkEnabled && settings.watermarkText.trim()) {
      await ensureFont(settings.watermarkFont, settings.watermarkWeight);
    }
    const canvas = document.createElement('canvas');
    renderExportCanvas(canvas, sourceImage, settings);
    const ext = settings.exportFormat === 'jpeg' ? 'jpg' : 'png';
    const blob = await canvasToBlob(canvas, settings.exportFormat, settings.exportQuality);
    if (!blob) {
      showStatus('Download failed.', true);
      return;
    }
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.download = `photo-editor-${settings.outputWidth}x${settings.outputHeight}.${ext}`;
    link.href = url;
    link.click();
    URL.revokeObjectURL(url);
    showStatus('Image downloaded.');
  }

  async function copyToClipboard(): Promise<void> {
    if (!sourceImage) {
      showStatus('Load an image first.', true);
      return;
    }
    if (!navigator.clipboard?.write || !window.ClipboardItem) {
      showStatus('Clipboard not supported in this browser.', true);
      return;
    }
    if (settings.watermarkEnabled && settings.watermarkText.trim()) {
      await ensureFont(settings.watermarkFont, settings.watermarkWeight);
    }
    const canvas = document.createElement('canvas');
    renderExportCanvas(canvas, sourceImage, settings);
    const pngBlobPromise = canvasToBlob(canvas, 'png', 1).then((blob) => {
      if (!blob) throw new Error('Blob creation failed');
      return blob;
    });
    try {
      await navigator.clipboard.write([new ClipboardItem({ 'image/png': pngBlobPromise })]);
      showStatus('Copied to clipboard.');
    } catch {
      showStatus('Copy failed — try downloading instead.', true);
    }
  }

  function getActiveScale(): number {
    return interactionScale ?? displayScale;
  }

  function frameCoords(point: { clientX: number; clientY: number }): { x: number; y: number } {
    const rect = previewCanvas.getBoundingClientRect();
    const scale = getActiveScale();
    return {
      x: (point.clientX - rect.left) / scale,
      y: (point.clientY - rect.top) / scale,
    };
  }

  function hitTestImage(point: { x: number; y: number }): boolean {
    return point.x >= settings.imgX
      && point.x <= settings.imgX + settings.imgW
      && point.y >= settings.imgY
      && point.y <= settings.imgY + settings.imgH;
  }

  function hitTestBlurRegion(point: { x: number; y: number }): BlurRegion | null {
    for (let i = settings.blurRegions.length - 1; i >= 0; i -= 1) {
      const region = settings.blurRegions[i];
      if (
        point.x >= region.x && point.x <= region.x + region.width
        && point.y >= region.y && point.y <= region.y + region.height
      ) {
        return region;
      }
    }
    return null;
  }

  function hitTestWatermark(point: { x: number; y: number }): boolean {
    if (!isCustomWatermark()) return false;
    const { textW, textH, tx, ty } = measureWatermarkHit(settings, settings.watermarkText);
    return Math.abs(point.x - tx) < textW / 2 + 14 && Math.abs(point.y - ty) < textH / 2 + 14;
  }

  function beginInteraction(point: { clientX: number; clientY: number }): void {
    interactionScale = displayScale;
    drag.screenStartX = point.clientX;
    drag.screenStartY = point.clientY;
  }

  function endInteraction(): void {
    interactionScale = null;
  }

  function applyResize(localX: number, localY: number, handle: string): void {
    const aspect = settings.sourceWidth / settings.sourceHeight;
    let newW: number;
    let newH: number;
    if (handle === 'e' || handle === 'w') {
      newW = Math.abs(localX - drag.anchorX);
      newH = newW / aspect;
    } else if (handle === 'n' || handle === 's') {
      newH = Math.abs(localY - drag.anchorY);
      newW = newH * aspect;
    } else {
      newW = Math.abs(localX - drag.anchorX);
      newH = Math.abs(localY - drag.anchorY);
      if (newW / aspect > newH) newH = newW / aspect;
      else newW = newH * aspect;
    }
    newW = Math.max(20, newW);
    newH = Math.max(20, newH);
    settings.imgX = handle.includes('w') ? drag.anchorX - newW : drag.anchorX;
    settings.imgY = handle.includes('n') ? drag.anchorY - newH : drag.anchorY;
    settings.imgW = newW;
    settings.imgH = newH;
    if (sourceImage) snapTransform(settings, settings.sourceWidth, settings.sourceHeight);
  }

  function applyBlurResize(localX: number, localY: number, handle: string): void {
    const region = settings.blurRegions.find((item) => item.id === drag.regionId);
    if (!region) return;
    const minSize = 10;
    const right = drag.startRegionX + drag.startRegionW;
    const bottom = drag.startRegionY + drag.startRegionH;
    let nextX = drag.startRegionX;
    let nextY = drag.startRegionY;
    let nextW = drag.startRegionW;
    let nextH = drag.startRegionH;
    if (handle.includes('w')) {
      nextX = Math.min(localX, right - minSize);
      nextW = right - nextX;
    }
    if (handle.includes('e')) nextW = Math.max(minSize, localX - drag.startRegionX);
    if (handle.includes('n')) {
      nextY = Math.min(localY, bottom - minSize);
      nextH = bottom - nextY;
    }
    if (handle.includes('s')) nextH = Math.max(minSize, localY - drag.startRegionY);
    region.x = nextX;
    region.y = nextY;
    region.width = nextW;
    region.height = nextH;
  }

  function onPointerDown(point: { clientX: number; clientY: number }, target: EventTarget | null, source: Event): void {
    if (!hasImage() || pinch.active) return;
    const el = target instanceof HTMLElement ? target : null;

    if (el?.classList.contains('handle')) {
      const regionId = el.dataset.regionId;
      if (regionId) {
        const region = settings.blurRegions.find((item) => item.id === regionId);
        if (!region) return;
        settings.selectedBlurRegionId = regionId;
        beginInteraction(point);
        drag.active = true;
        drag.mode = 'blur-resize';
        drag.handle = el.dataset.handle ?? '';
        drag.regionId = regionId;
        drag.startRegionX = region.x;
        drag.startRegionY = region.y;
        drag.startRegionW = region.width;
        drag.startRegionH = region.height;
        isDragging = true;
        source.preventDefault();
        syncForm();
        return;
      }
      beginInteraction(point);
      drag.active = true;
      drag.mode = 'resize';
      drag.handle = el.dataset.handle ?? '';
      const anchor = getResizeAnchor(drag.handle, settings.imgX, settings.imgY, settings.imgW, settings.imgH);
      drag.anchorX = anchor.x;
      drag.anchorY = anchor.y;
      isDragging = true;
      source.preventDefault();
      return;
    }

    const pointInFrame = frameCoords(point);
    const blurRegionId = el?.dataset.regionId;
    const blurHit = hitTestBlurRegion(pointInFrame);

    if (hitTestWatermark(pointInFrame)) {
      beginInteraction(point);
      drag.active = true;
      drag.mode = 'watermark';
      isDragging = true;
      source.preventDefault();
      return;
    }

    if (blurRegionId || blurHit) {
      const regionId = blurRegionId || blurHit?.id;
      const region = settings.blurRegions.find((item) => item.id === regionId);
      if (!region || !regionId) return;
      settings.selectedBlurRegionId = regionId;
      beginInteraction(point);
      drag.active = true;
      drag.mode = 'blur-move';
      drag.regionId = regionId;
      drag.startRegionX = region.x;
      drag.startRegionY = region.y;
      isDragging = true;
      source.preventDefault();
      syncForm();
      return;
    }

    if (el?.classList.contains('img-selection') || hitTestImage(pointInFrame)) {
      beginInteraction(point);
      drag.active = true;
      drag.mode = 'move';
      drag.startImgX = settings.imgX;
      drag.startImgY = settings.imgY;
      isDragging = true;
      source.preventDefault();
    }
  }

  function onPointerMove(point: { clientX: number; clientY: number }): void {
    if (pinch.active || !drag.active) return;
    if (drag.mode === 'move') {
      const scale = getActiveScale();
      settings.imgX = drag.startImgX + (point.clientX - drag.screenStartX) / scale;
      settings.imgY = drag.startImgY + (point.clientY - drag.screenStartY) / scale;
      if (sourceImage) snapTransform(settings, settings.sourceWidth, settings.sourceHeight);
    } else {
      const pointInFrame = frameCoords(point);
      if (drag.mode === 'watermark') {
        settings.watermarkX = clamp((pointInFrame.x / settings.outputWidth) * 100, 0, 100);
        settings.watermarkY = clamp((pointInFrame.y / settings.outputHeight) * 100, 0, 100);
      } else if (drag.mode === 'blur-move') {
        const region = settings.blurRegions.find((item) => item.id === drag.regionId);
        if (!region) return;
        const scale = getActiveScale();
        region.x = drag.startRegionX + (point.clientX - drag.screenStartX) / scale;
        region.y = drag.startRegionY + (point.clientY - drag.screenStartY) / scale;
        syncBlur();
      } else if (drag.mode === 'blur-resize') {
        applyBlurResize(pointInFrame.x, pointInFrame.y, drag.handle);
        syncBlur();
      } else if (drag.mode === 'resize') {
        applyResize(pointInFrame.x, pointInFrame.y, drag.handle);
      }
    }
    renderInteraction();
    persist();
  }

  function onPointerUp(): void {
    if (!drag.active) return;
    if ((drag.mode === 'move' || drag.mode === 'resize') && sourceImage) {
      snapTransform(settings, settings.sourceWidth, settings.sourceHeight);
    }
    drag.active = false;
    drag.mode = '';
    drag.regionId = null;
    endInteraction();
    isDragging = false;
    renderFull();
    persistNow();
  }

  function setZoom(mode: number | 'fit'): void {
    if (mode === 'fit') settings.viewZoom = 'fit';
    else if (mode === 1) settings.viewZoom = 1;
    else {
      const current = settings.viewZoom === 'fit' ? fitScale : settings.viewZoom;
      settings.viewZoom = clamp(current * mode, 0.1, 3);
    }
    persist();
    renderFull();
  }

  document.querySelectorAll<HTMLElement>('[data-slider], [data-blur]').forEach(bindSlider);
  document.querySelectorAll<HTMLDetailsElement>('[data-fold]').forEach((details) => {
    const key = details.dataset.fold;
    if (!key) return;
    try {
      const saved = localStorage.getItem(key);
      if (saved === '1') details.open = true;
      if (saved === '0') details.open = false;
    } catch {
      /* localStorage might be unavailable */
    }
    details.addEventListener('toggle', () => {
      try {
        localStorage.setItem(key, details.open ? '1' : '0');
      } catch {
        /* ignore storage write errors */
      }
    });
  });

  must<HTMLButtonElement>('upload-image').addEventListener('click', () => {
    if (confirmReplace()) fileInput.click();
  });
  fileInput.addEventListener('change', () => {
    const file = fileInput.files?.[0];
    if (file) {
      loadFile(file, hasImage());
      fileInput.value = '';
    }
  });
  removeButton.addEventListener('click', removeImage);

  dropZone.addEventListener('click', () => {
    if (!hasImage()) dropFile.click();
  });
  dropZone.addEventListener('keydown', (event) => {
    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault();
      if (!hasImage()) dropFile.click();
    }
  });
  dropFile.addEventListener('change', () => {
    const file = dropFile.files?.[0];
    if (file) {
      loadFile(file, hasImage());
      dropFile.value = '';
    }
  });
  dropZone.addEventListener('dragover', (event) => {
    event.preventDefault();
    event.stopPropagation();
    dropZone.classList.add('drag-over');
  });
  dropZone.addEventListener('dragleave', () => dropZone.classList.remove('drag-over'));
  dropZone.addEventListener('drop', (event) => {
    event.preventDefault();
    event.stopPropagation();
    dropZone.classList.remove('drag-over');
    const file = event.dataTransfer?.files?.[0];
    if (file) loadFile(file, hasImage());
  });

  sizePreset.addEventListener('change', () => {
    settings.sizePreset = sizePreset.value;
    applySizePreset();
  });
  outputWidth.addEventListener('input', () => {
    const value = Number(outputWidth.value);
    if (!Number.isFinite(value)) return;
    settings.outputWidth = clamp(Math.round(value), 100, 5000);
    persist();
    scheduleRender();
  });
  outputHeight.addEventListener('input', () => {
    const value = Number(outputHeight.value);
    if (!Number.isFinite(value)) return;
    settings.outputHeight = clamp(Math.round(value), 100, 5000);
    persist();
    scheduleRender();
  });
  backgroundColor.addEventListener('input', () => {
    settings.backgroundColor = backgroundColor.value;
    persist();
    scheduleRender();
  });
  must<HTMLButtonElement>('reset-fit').addEventListener('click', () => {
    resetImageTransform();
    persist();
    scheduleRender();
  });
  must<HTMLButtonElement>('reset-filters').addEventListener('click', resetFilters);

  must<HTMLButtonElement>('add-blur').addEventListener('click', addBlurRegion);
  blurSelect.addEventListener('change', () => {
    settings.selectedBlurRegionId = blurSelect.value || null;
    persist();
    syncForm();
    scheduleRender();
  });
  for (const [input, key] of [
    [blurX, 'x'],
    [blurY, 'y'],
    [blurWidth, 'width'],
    [blurHeight, 'height'],
  ] as const) {
    input.addEventListener('change', () => {
      const value = Number(input.value);
      if (!Number.isFinite(value)) return;
      updateSelectedBlurRegion({ [key]: Math.round(value) });
    });
  }
  must<HTMLButtonElement>('blur-remove').addEventListener('click', () => {
    if (!settings.selectedBlurRegionId) return;
    settings.blurRegions = settings.blurRegions.filter((region) => region.id !== settings.selectedBlurRegionId);
    settings.selectedBlurRegionId = settings.blurRegions[settings.blurRegions.length - 1]?.id ?? null;
    persist();
    syncForm();
    scheduleRender();
  });
  must<HTMLButtonElement>('blur-clear').addEventListener('click', () => {
    settings.blurRegions = [];
    settings.selectedBlurRegionId = null;
    persist();
    syncForm();
    scheduleRender();
  });

  watermarkEnabled.addEventListener('change', () => {
    settings.watermarkEnabled = watermarkEnabled.checked;
    persist();
    syncForm();
    scheduleRender();
  });
  watermarkText.addEventListener('input', () => {
    settings.watermarkText = watermarkText.value;
    persist();
    syncForm();
    scheduleRender();
  });
  watermarkFont.addEventListener('change', () => {
    settings.watermarkFont = watermarkFont.value;
    settings.watermarkWeight = nearestWeight(settings.watermarkFont, settings.watermarkWeight);
    persist();
    syncForm();
    scheduleRender();
  });
  watermarkWeight.addEventListener('change', () => {
    settings.watermarkWeight = nearestWeight(settings.watermarkFont, Number(watermarkWeight.value));
    persist();
    syncForm();
    scheduleRender();
  });
  watermarkColor.addEventListener('input', () => {
    settings.watermarkColor = watermarkColor.value;
    persist();
    scheduleRender();
  });
  document.getElementById('position-grid')?.addEventListener('click', (event) => {
    const button = (event.target as HTMLElement).closest<HTMLButtonElement>('[data-position]');
    const position = button?.dataset.position;
    if (!position || !isPosition(position)) return;
    settings.watermarkPosition = position;
    persist();
    syncForm();
    scheduleRender();
  });

  exportFormat.addEventListener('change', () => {
    settings.exportFormat = exportFormat.value === 'jpeg' ? 'jpeg' : 'png';
    persist();
    syncForm();
  });
  must<HTMLButtonElement>('download-image').addEventListener('click', () => void downloadImage());
  must<HTMLButtonElement>('copy-image').addEventListener('click', () => void copyToClipboard());

  overlay.addEventListener('mousedown', (event) => onPointerDown(event, event.target, event));
  window.addEventListener('mousemove', (event) => onPointerMove(event));
  window.addEventListener('mouseup', onPointerUp);
  wrap.addEventListener('touchstart', (event) => {
    if (!hasImage()) return;
    if (event.touches.length === 2) {
      drag.active = false;
      endInteraction();
      pinch.active = true;
      pinch.startDist = touchDistance(event.touches);
      pinch.startZoom = currentViewZoom();
      event.preventDefault();
      return;
    }
    if (event.touches.length === 1 && !pinch.active) onPointerDown(event.touches[0], event.target, event);
  }, { passive: false });
  window.addEventListener('touchmove', (event) => {
    if (pinch.active && event.touches.length === 2) {
      const dist = touchDistance(event.touches);
      if (pinch.startDist > 0) {
        settings.viewZoom = clamp(pinch.startZoom * (dist / pinch.startDist), 0.1, 3);
        renderFull();
      }
      event.preventDefault();
      return;
    }
    if (drag.active && event.touches.length === 1) {
      onPointerMove(event.touches[0]);
      event.preventDefault();
    }
  }, { passive: false });
  window.addEventListener('touchend', (event) => {
    if (pinch.active && event.touches.length < 2) {
      pinch.active = false;
      renderFull();
      persist();
    }
    if (event.touches.length === 0) onPointerUp();
  });
  window.addEventListener('touchcancel', (event) => {
    if (pinch.active && event.touches.length < 2) {
      pinch.active = false;
      renderFull();
      persist();
    }
    if (event.touches.length === 0) onPointerUp();
  });
  wrap.addEventListener('wheel', (event) => {
    if (!hasImage() || (!event.ctrlKey && !event.metaKey)) return;
    event.preventDefault();
    const factor = event.deltaY < 0 ? 1.08 : 1 / 1.08;
    settings.viewZoom = clamp(currentViewZoom() * factor, 0.1, 3);
    persist();
    renderFull();
  }, { passive: false });

  must<HTMLButtonElement>('zoom-out').addEventListener('click', () => setZoom(1 / 1.2));
  must<HTMLButtonElement>('zoom-in').addEventListener('click', () => setZoom(1.2));
  must<HTMLButtonElement>('zoom-100').addEventListener('click', () => setZoom(1));
  must<HTMLButtonElement>('zoom-fit').addEventListener('click', () => setZoom('fit'));
  window.addEventListener('resize', scheduleRender);
  new ResizeObserver(() => scheduleRender()).observe(wrap);

  document.addEventListener('paste', (event) => {
    const items = event.clipboardData?.items;
    if (!items) return;
    for (const item of items) {
      if (!item.type.startsWith('image/')) continue;
      event.preventDefault();
      const file = item.getAsFile();
      if (!file) return;
      if (hasImage()) {
        if (confirmReplace()) loadFile(file, true);
      } else {
        loadFile(file, true);
      }
      return;
    }
  });
  document.addEventListener('dragover', (event) => {
    if (Array.from(event.dataTransfer?.types ?? []).includes('Files')) event.preventDefault();
  });
  document.addEventListener('drop', (event) => {
    const file = event.dataTransfer?.files?.[0];
    if (!file?.type.startsWith('image/')) return;
    event.preventDefault();
    if (hasImage()) {
      if (confirmReplace()) loadFile(file, true);
    } else {
      loadFile(file, true);
    }
  });

  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      Object.assign(settings, normalizeSettings(JSON.parse(raw) as unknown));
      if (settings.blurRegions.length > 0 && !settings.selectedBlurRegionId) {
        settings.selectedBlurRegionId = settings.blurRegions[0].id;
      }
    }
  } catch {
    /* ignore broken drafts */
  }

  syncForm();
  if (settings.imageDataUrl) {
    loadImageFromSource(settings.imageDataUrl, settings.imageLabel || 'Saved image', false);
  }
}
