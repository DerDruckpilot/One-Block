const STORAGE_KEY = 'one-block-asset-editor-project-v1';

const dom = {
  fileInput: document.querySelector('#file-input'),
  jsonInput: document.querySelector('#json-input'),
  dropZone: document.querySelector('#drop-zone'),
  layerList: document.querySelector('#layer-list'),
  frameList: document.querySelector('#frame-list'),
  canvas: document.querySelector('#editor-canvas'),
  canvasWrap: document.querySelector('#canvas-wrap'),
  toast: document.querySelector('#toast'),
  noSelection: document.querySelector('#no-selection'),
  layerForm: document.querySelector('#layer-form'),
  layerName: document.querySelector('#layer-name-input'),
  layerX: document.querySelector('#layer-x-input'),
  layerY: document.querySelector('#layer-y-input'),
  layerScale: document.querySelector('#layer-scale-input'),
  layerRotation: document.querySelector('#layer-rotation-input'),
  layerOpacity: document.querySelector('#layer-opacity-input'),
  layerAnchor: document.querySelector('#layer-anchor-input'),
  layerVisible: document.querySelector('#layer-visible-input'),
  layerLocked: document.querySelector('#layer-locked-input'),
  layerFlipX: document.querySelector('#layer-flip-x-input'),
  layerFlipY: document.querySelector('#layer-flip-y-input'),
  whiteTolerance: document.querySelector('#white-tolerance-input'),
  whiteToleranceOutput: document.querySelector('#white-tolerance-output'),
  canvasSize: document.querySelector('#canvas-size-select'),
  canvasWidth: document.querySelector('#canvas-width-input'),
  canvasHeight: document.querySelector('#canvas-height-input'),
  stageZoom: document.querySelector('#stage-zoom-select'),
  gridToggle: document.querySelector('#grid-toggle'),
  onionToggle: document.querySelector('#onion-toggle'),
  onionOpacity: document.querySelector('#onion-opacity-input'),
  originalPreview: document.querySelector('#original-preview'),
  pixelPreview: document.querySelector('#pixel-preview'),
  pixelSize: document.querySelector('#pixel-size-select'),
  pixelWidth: document.querySelector('#pixel-width-input'),
  pixelHeight: document.querySelector('#pixel-height-input'),
  keepAspect: document.querySelector('#keep-aspect-input'),
  preWhite: document.querySelector('#pre-white-input'),
  sampling: document.querySelector('#sampling-input'),
  palette: document.querySelector('#palette-input'),
  dither: document.querySelector('#dither-input'),
  brightness: document.querySelector('#brightness-input'),
  contrast: document.querySelector('#contrast-input'),
  saturation: document.querySelector('#saturation-input'),
  pixelZoom: document.querySelector('#pixel-zoom-input'),
  pixelGrid: document.querySelector('#pixel-grid-input'),
  fps: document.querySelector('#fps-input'),
  loop: document.querySelector('#loop-input'),
  playButton: document.querySelector('#play-button')
};

const ctx = dom.canvas.getContext('2d');
ctx.imageSmoothingEnabled = false;

const state = {
  canvasWidth: 192,
  canvasHeight: 192,
  layers: [],
  frames: [],
  selectedLayerId: null,
  selectedFrameId: null,
  playing: false,
  playTime: 0,
  lastTimestamp: 0,
  pixelResultCanvas: null,
  drag: null
};

function createId(prefix) {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
}

function makeCanvas(width, height) {
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(width));
  canvas.height = Math.max(1, Math.round(height));
  const context = canvas.getContext('2d', { willReadFrequently: true });
  context.imageSmoothingEnabled = false;
  return { canvas, context };
}

function cloneCanvas(source) {
  const { canvas, context } = makeCanvas(source.width, source.height);
  context.drawImage(source, 0, 0);
  return canvas;
}

function getSelectedLayer() {
  return state.layers.find((layer) => layer.id === state.selectedLayerId) || null;
}

function getSelectedFrame() {
  return state.frames.find((frame) => frame.id === state.selectedFrameId) || state.frames[0] || null;
}

function getTransform(layerId, frame = getSelectedFrame()) {
  if (!frame) return null;
  frame.transforms[layerId] ??= defaultTransform();
  return frame.transforms[layerId];
}

function defaultTransform() {
  return {
    x: Math.round(state.canvasWidth / 2),
    y: Math.round(state.canvasHeight / 2),
    scale: 1,
    rotation: 0,
    opacity: 1,
    flipX: false,
    flipY: false,
    anchor: 'center',
    pivot: 'center',
    boneId: null
  };
}

function ensureInitialFrame() {
  if (state.frames.length > 0) return;
  const frame = {
    id: createId('frame'),
    name: 'Frame 1',
    transforms: {}
  };
  state.frames.push(frame);
  state.selectedFrameId = frame.id;
}

function showToast(message) {
  dom.toast.textContent = message;
  dom.toast.classList.add('is-visible');
  clearTimeout(showToast.timer);
  showToast.timer = setTimeout(() => dom.toast.classList.remove('is-visible'), 2200);
}

function fileNameWithoutExtension(name) {
  return String(name || 'layer').replace(/\.[^.]+$/, '') || 'layer';
}

function downloadBlob(blob, filename) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.append(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}

function canvasToBlob(canvas) {
  return new Promise((resolve) => canvas.toBlob((blob) => resolve(blob), 'image/png'));
}

async function dataUrlToImage(dataUrl) {
  const image = new Image();
  image.decoding = 'async';
  image.src = dataUrl;
  await image.decode();
  return image;
}

async function fileToCanvas(file) {
  const dataUrl = await new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(file);
  });
  const image = await dataUrlToImage(dataUrl);
  const { canvas, context } = makeCanvas(image.naturalWidth, image.naturalHeight);
  context.drawImage(image, 0, 0);
  return { canvas, dataUrl };
}

async function addFiles(files) {
  ensureInitialFrame();
  const pngFiles = [...files].filter((file) => file.type === 'image/png' || file.name.toLowerCase().endsWith('.png'));
  if (pngFiles.length === 0) {
    showToast('Keine PNG-Dateien gefunden.');
    return;
  }

  for (const file of pngFiles) {
    const { canvas, dataUrl } = await fileToCanvas(file);
    const layer = {
      id: createId('layer'),
      name: fileNameWithoutExtension(file.name),
      visible: true,
      locked: false,
      boneId: null,
      originalDataUrl: dataUrl,
      currentDataUrl: canvas.toDataURL('image/png'),
      originalCanvas: cloneCanvas(canvas),
      canvas,
      width: canvas.width,
      height: canvas.height
    };
    state.layers.push(layer);
    for (const frame of state.frames) {
      frame.transforms[layer.id] = {
        ...defaultTransform(),
        x: Math.round(state.canvasWidth / 2),
        y: Math.round(state.canvasHeight / 2)
      };
    }
    state.selectedLayerId = layer.id;
  }
  renderAll();
  autoSave();
  showToast(`${pngFiles.length} PNG-Layer hinzugefuegt.`);
}

function renderAll() {
  renderCanvas();
  renderLayers();
  renderFrames();
  syncProperties();
  renderPixelPreviews();
}

function renderCanvas(frame = getSelectedFrame()) {
  dom.canvas.width = state.canvasWidth;
  dom.canvas.height = state.canvasHeight;
  ctx.imageSmoothingEnabled = false;
  ctx.clearRect(0, 0, state.canvasWidth, state.canvasHeight);

  if (dom.onionToggle.checked && frame) {
    const index = state.frames.indexOf(frame);
    const opacity = Number(dom.onionOpacity.value) || 0.32;
    if (state.frames[index - 1]) drawFrame(state.frames[index - 1], opacity, '#6fb0ff');
    if (state.frames[index + 1]) drawFrame(state.frames[index + 1], opacity, '#f0b35b');
  }

  drawFrame(frame, 1);
  drawSelectionOutline();
  if (dom.gridToggle.checked) drawGrid();
  applyStageZoom();
}

function drawFrame(frame, alpha = 1, tint = null) {
  if (!frame) return;
  for (const layer of state.layers) {
    if (!layer.visible) continue;
    const transform = getTransform(layer.id, frame);
    drawLayer(layer, transform, alpha, tint);
  }
}

function drawLayer(layer, transform, alpha = 1, tint = null) {
  if (!layer.canvas || !transform) return;
  const anchor = getAnchorOffset(layer, transform.anchor);
  ctx.save();
  ctx.globalAlpha = Math.max(0, Math.min(1, transform.opacity * alpha));
  ctx.translate(transform.x, transform.y);
  ctx.rotate((transform.rotation * Math.PI) / 180);
  ctx.scale((transform.flipX ? -1 : 1) * transform.scale, (transform.flipY ? -1 : 1) * transform.scale);
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(layer.canvas, -anchor.x, -anchor.y);
  if (tint) {
    ctx.globalCompositeOperation = 'source-atop';
    ctx.fillStyle = tint;
    ctx.fillRect(-anchor.x, -anchor.y, layer.width, layer.height);
    ctx.globalCompositeOperation = 'source-over';
  }
  ctx.restore();
}

function getAnchorOffset(layer, anchor = 'center') {
  if (anchor === 'bottom-center') return { x: layer.width / 2, y: layer.height };
  return { x: layer.width / 2, y: layer.height / 2 };
}

function drawSelectionOutline() {
  const layer = getSelectedLayer();
  const transform = layer ? getTransform(layer.id) : null;
  if (!layer || !transform) return;
  const anchor = getAnchorOffset(layer, transform.anchor);
  ctx.save();
  ctx.translate(transform.x, transform.y);
  ctx.rotate((transform.rotation * Math.PI) / 180);
  ctx.scale((transform.flipX ? -1 : 1) * transform.scale, (transform.flipY ? -1 : 1) * transform.scale);
  ctx.strokeStyle = '#f0b35b';
  ctx.lineWidth = Math.max(1, 1 / Math.max(0.1, transform.scale));
  ctx.setLineDash([4 / transform.scale, 3 / transform.scale]);
  ctx.strokeRect(-anchor.x, -anchor.y, layer.width, layer.height);
  ctx.restore();
}

function drawGrid() {
  ctx.save();
  ctx.globalAlpha = 0.22;
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 1;
  for (let x = 0; x <= state.canvasWidth; x += 8) {
    ctx.beginPath();
    ctx.moveTo(x + 0.5, 0);
    ctx.lineTo(x + 0.5, state.canvasHeight);
    ctx.stroke();
  }
  for (let y = 0; y <= state.canvasHeight; y += 8) {
    ctx.beginPath();
    ctx.moveTo(0, y + 0.5);
    ctx.lineTo(state.canvasWidth, y + 0.5);
    ctx.stroke();
  }
  ctx.restore();
}

function applyStageZoom() {
  let scale = dom.stageZoom.value === 'fit' ? fitScale() : Number(dom.stageZoom.value);
  scale = Math.max(0.1, scale || 1);
  dom.canvas.style.width = `${state.canvasWidth * scale}px`;
  dom.canvas.style.height = `${state.canvasHeight * scale}px`;
}

function fitScale() {
  const rect = dom.canvasWrap.getBoundingClientRect();
  const availableWidth = Math.max(80, rect.width - 44);
  const availableHeight = Math.max(80, rect.height - 44);
  return Math.max(0.25, Math.min(6, Math.min(availableWidth / state.canvasWidth, availableHeight / state.canvasHeight)));
}

function renderLayers() {
  dom.layerList.innerHTML = '';
  for (let index = state.layers.length - 1; index >= 0; index -= 1) {
    const layer = state.layers[index];
    const row = document.createElement('article');
    row.className = `layer-row${layer.id === state.selectedLayerId ? ' is-selected' : ''}`;
    row.dataset.layerId = layer.id;
    row.innerHTML = `
      <img class="layer-thumb" alt="" src="${layer.currentDataUrl}" />
      <div class="layer-meta">
        <div class="layer-title">${escapeHtml(layer.name)}</div>
        <div class="layer-actions">
          <button type="button" data-action="visible">${layer.visible ? 'sichtbar' : 'aus'}</button>
          <button type="button" data-action="locked">${layer.locked ? 'locked' : 'frei'}</button>
          <button type="button" data-action="up">hoch</button>
          <button type="button" data-action="down">runter</button>
          <button type="button" data-action="delete">loeschen</button>
        </div>
      </div>
    `;
    dom.layerList.append(row);
  }
}

function renderFrames() {
  dom.frameList.innerHTML = '';
  state.frames.forEach((frame, index) => {
    const row = document.createElement('article');
    row.className = `frame-row${frame.id === state.selectedFrameId ? ' is-selected' : ''}`;
    row.dataset.frameId = frame.id;
    row.innerHTML = `
      <div class="frame-title">${escapeHtml(frame.name)}</div>
      <button type="button" data-action="rename-frame">${index + 1}: umbenennen</button>
    `;
    dom.frameList.append(row);
  });
}

function syncProperties() {
  const layer = getSelectedLayer();
  const transform = layer ? getTransform(layer.id) : null;
  dom.noSelection.hidden = Boolean(layer);
  dom.layerForm.hidden = !layer;
  if (!layer || !transform) return;
  dom.layerName.value = layer.name;
  dom.layerX.value = Math.round(transform.x);
  dom.layerY.value = Math.round(transform.y);
  dom.layerScale.value = Number(transform.scale).toFixed(2);
  dom.layerRotation.value = Math.round(transform.rotation);
  dom.layerOpacity.value = transform.opacity;
  dom.layerAnchor.value = transform.anchor || 'center';
  dom.layerVisible.checked = layer.visible;
  dom.layerLocked.checked = layer.locked;
  dom.layerFlipX.checked = transform.flipX;
  dom.layerFlipY.checked = transform.flipY;
  dom.whiteToleranceOutput.value = dom.whiteTolerance.value;
}

function escapeHtml(value) {
  return String(value).replace(/[&<>"']/g, (char) => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#039;'
  })[char]);
}

function selectLayer(id) {
  state.selectedLayerId = id;
  renderAll();
}

function moveLayer(layerId, direction) {
  const index = state.layers.findIndex((layer) => layer.id === layerId);
  const next = index + direction;
  if (index < 0 || next < 0 || next >= state.layers.length) return;
  const [layer] = state.layers.splice(index, 1);
  state.layers.splice(next, 0, layer);
  renderAll();
  autoSave();
}

function deleteLayer(layerId) {
  const index = state.layers.findIndex((layer) => layer.id === layerId);
  if (index < 0) return;
  state.layers.splice(index, 1);
  for (const frame of state.frames) delete frame.transforms[layerId];
  if (state.selectedLayerId === layerId) {
    state.selectedLayerId = state.layers.at(-1)?.id || null;
  }
  renderAll();
  autoSave();
}

function duplicateSelectedLayer() {
  const layer = getSelectedLayer();
  if (!layer) return;
  const copy = {
    ...layer,
    id: createId('layer'),
    name: `${layer.name} Kopie`,
    originalCanvas: cloneCanvas(layer.originalCanvas),
    canvas: cloneCanvas(layer.canvas)
  };
  copy.currentDataUrl = copy.canvas.toDataURL('image/png');
  state.layers.push(copy);
  for (const frame of state.frames) {
    frame.transforms[copy.id] = {
      ...getTransform(layer.id, frame),
      x: getTransform(layer.id, frame).x + 8,
      y: getTransform(layer.id, frame).y + 8
    };
  }
  state.selectedLayerId = copy.id;
  renderAll();
  autoSave();
}

function updateSelectedTransform(partial) {
  const layer = getSelectedLayer();
  const transform = layer ? getTransform(layer.id) : null;
  if (!layer || !transform) return;
  Object.assign(transform, partial);
  renderAll();
  autoSave();
}

function updateSelectedLayer(partial) {
  const layer = getSelectedLayer();
  if (!layer) return;
  Object.assign(layer, partial);
  renderAll();
  autoSave();
}

function removeWhiteFromSelected() {
  const layer = getSelectedLayer();
  if (!layer) return;
  const tolerance = Number(dom.whiteTolerance.value) || 0;
  layer.canvas = removeWhitePixels(layer.originalCanvas, tolerance);
  layer.width = layer.canvas.width;
  layer.height = layer.canvas.height;
  layer.currentDataUrl = layer.canvas.toDataURL('image/png');
  renderAll();
  autoSave();
  showToast('Weisser Hintergrund entfernt.');
}

function removeWhitePixels(sourceCanvas, tolerance) {
  const canvas = cloneCanvas(sourceCanvas);
  const context = canvas.getContext('2d', { willReadFrequently: true });
  const imageData = context.getImageData(0, 0, canvas.width, canvas.height);
  const data = imageData.data;
  for (let i = 0; i < data.length; i += 4) {
    const distance = Math.max(255 - data[i], 255 - data[i + 1], 255 - data[i + 2]);
    if (distance <= tolerance) {
      data[i + 3] = 0;
    }
  }
  context.putImageData(imageData, 0, 0);
  return canvas;
}

function resetSelectedLayer() {
  const layer = getSelectedLayer();
  if (!layer) return;
  layer.canvas = cloneCanvas(layer.originalCanvas);
  layer.width = layer.canvas.width;
  layer.height = layer.canvas.height;
  layer.currentDataUrl = layer.canvas.toDataURL('image/png');
  renderAll();
  autoSave();
  showToast('Layer zurueckgesetzt.');
}

function getPixelOptions() {
  const size = parseSizeSelect(dom.pixelSize, dom.pixelWidth, dom.pixelHeight);
  return {
    width: size.width,
    height: size.height,
    keepAspect: dom.keepAspect.checked,
    preWhite: dom.preWhite.checked,
    whiteTolerance: Number(dom.whiteTolerance.value) || 0,
    sampling: dom.sampling.value,
    palette: Number(dom.palette.value) || 0,
    dither: Number(dom.dither.value) || 0,
    brightness: Number(dom.brightness.value) || 0,
    contrast: Number(dom.contrast.value) || 0,
    saturation: Number(dom.saturation.value) || 0
  };
}

function updatePixelPreview() {
  const layer = getSelectedLayer();
  if (!layer) {
    clearPreview(dom.originalPreview);
    clearPreview(dom.pixelPreview);
    state.pixelResultCanvas = null;
    return;
  }
  drawPreview(dom.originalPreview, layer.canvas, Number(dom.pixelZoom.value) || 2, dom.pixelGrid.checked);
  state.pixelResultCanvas = convertLayerToPixelCanvas(layer, getPixelOptions());
  drawPreview(dom.pixelPreview, state.pixelResultCanvas, Number(dom.pixelZoom.value) || 2, dom.pixelGrid.checked);
}

function renderPixelPreviews() {
  updatePixelPreview();
}

function clearPreview(canvas) {
  const context = canvas.getContext('2d');
  context.clearRect(0, 0, canvas.width, canvas.height);
}

function drawPreview(canvas, sourceCanvas, zoom = 2, showGrid = false) {
  if (!sourceCanvas) {
    clearPreview(canvas);
    return;
  }
  const width = Math.min(512, Math.max(64, sourceCanvas.width * zoom));
  const height = Math.min(512, Math.max(64, sourceCanvas.height * zoom));
  canvas.width = width;
  canvas.height = height;
  canvas.style.height = `${height}px`;
  const context = canvas.getContext('2d');
  context.imageSmoothingEnabled = false;
  context.clearRect(0, 0, width, height);
  const scale = Math.min(width / sourceCanvas.width, height / sourceCanvas.height);
  const drawWidth = Math.round(sourceCanvas.width * scale);
  const drawHeight = Math.round(sourceCanvas.height * scale);
  const x = Math.floor((width - drawWidth) / 2);
  const y = Math.floor((height - drawHeight) / 2);
  context.drawImage(sourceCanvas, x, y, drawWidth, drawHeight);
  if (showGrid && scale >= 4) {
    context.save();
    context.strokeStyle = 'rgba(255,255,255,0.18)';
    for (let px = 0; px <= sourceCanvas.width; px += 1) {
      context.beginPath();
      context.moveTo(x + px * scale + 0.5, y);
      context.lineTo(x + px * scale + 0.5, y + drawHeight);
      context.stroke();
    }
    for (let py = 0; py <= sourceCanvas.height; py += 1) {
      context.beginPath();
      context.moveTo(x, y + py * scale + 0.5);
      context.lineTo(x + drawWidth, y + py * scale + 0.5);
      context.stroke();
    }
    context.restore();
  }
}

function convertLayerToPixelCanvas(layer, options) {
  const source = options.preWhite ? removeWhitePixels(layer.canvas, options.whiteTolerance) : layer.canvas;
  const { canvas, context } = makeCanvas(options.width, options.height);
  const sourceContext = source.getContext('2d', { willReadFrequently: true });
  const sourceData = sourceContext.getImageData(0, 0, source.width, source.height);
  const output = context.createImageData(options.width, options.height);
  const fit = getFitRect(source.width, source.height, options.width, options.height, options.keepAspect);

  for (let y = 0; y < options.height; y += 1) {
    for (let x = 0; x < options.width; x += 1) {
      const outIndex = (y * options.width + x) * 4;
      if (x < fit.x || y < fit.y || x >= fit.x + fit.width || y >= fit.y + fit.height) {
        output.data[outIndex + 3] = 0;
        continue;
      }
      const sx0 = ((x - fit.x) / fit.width) * source.width;
      const sy0 = ((y - fit.y) / fit.height) * source.height;
      const sx1 = ((x + 1 - fit.x) / fit.width) * source.width;
      const sy1 = ((y + 1 - fit.y) / fit.height) * source.height;
      const color = sampleColor(sourceData, source.width, source.height, sx0, sy0, sx1, sy1, options.sampling);
      const adjusted = adjustColor(color, options);
      output.data[outIndex] = adjusted.r;
      output.data[outIndex + 1] = adjusted.g;
      output.data[outIndex + 2] = adjusted.b;
      output.data[outIndex + 3] = adjusted.a;
    }
  }

  if (options.palette > 0) {
    reducePalette(output, options.palette, options.dither);
  }

  context.putImageData(output, 0, 0);
  return canvas;
}

function getFitRect(sourceWidth, sourceHeight, targetWidth, targetHeight, keepAspect) {
  if (!keepAspect) return { x: 0, y: 0, width: targetWidth, height: targetHeight };
  const scale = Math.min(targetWidth / sourceWidth, targetHeight / sourceHeight);
  const width = Math.max(1, Math.round(sourceWidth * scale));
  const height = Math.max(1, Math.round(sourceHeight * scale));
  return {
    x: Math.floor((targetWidth - width) / 2),
    y: Math.floor((targetHeight - height) / 2),
    width,
    height
  };
}

function sampleColor(imageData, width, height, sx0, sy0, sx1, sy1, method) {
  if (method === 'nearest') {
    const sx = Math.max(0, Math.min(width - 1, Math.floor((sx0 + sx1) / 2)));
    const sy = Math.max(0, Math.min(height - 1, Math.floor((sy0 + sy1) / 2)));
    return readColor(imageData.data, (sy * width + sx) * 4);
  }

  const minX = Math.max(0, Math.floor(sx0));
  const minY = Math.max(0, Math.floor(sy0));
  const maxX = Math.min(width - 1, Math.ceil(sx1));
  const maxY = Math.min(height - 1, Math.ceil(sy1));
  let totalR = 0;
  let totalG = 0;
  let totalB = 0;
  let totalA = 0;
  let count = 0;
  const buckets = new Map();

  for (let y = minY; y <= maxY; y += 1) {
    for (let x = minX; x <= maxX; x += 1) {
      const color = readColor(imageData.data, (y * width + x) * 4);
      if (color.a === 0) continue;
      totalR += color.r * color.a;
      totalG += color.g * color.a;
      totalB += color.b * color.a;
      totalA += color.a;
      count += 1;
      if (method === 'dominant') {
        const key = `${Math.round(color.r / 24)},${Math.round(color.g / 24)},${Math.round(color.b / 24)},${Math.round(color.a / 64)}`;
        const bucket = buckets.get(key) || { count: 0, color };
        bucket.count += 1;
        buckets.set(key, bucket);
      }
    }
  }

  if (count === 0 || totalA === 0) return { r: 0, g: 0, b: 0, a: 0 };
  if (method === 'dominant') {
    return [...buckets.values()].sort((a, b) => b.count - a.count)[0].color;
  }
  return {
    r: Math.round(totalR / totalA),
    g: Math.round(totalG / totalA),
    b: Math.round(totalB / totalA),
    a: Math.round(totalA / count)
  };
}

function readColor(data, index) {
  return {
    r: data[index],
    g: data[index + 1],
    b: data[index + 2],
    a: data[index + 3]
  };
}

function adjustColor(color, options) {
  if (color.a === 0) return color;
  let { r, g, b } = color;
  const brightness = options.brightness * 2.55;
  const contrast = (100 + options.contrast) / 100;
  r = (r - 128) * contrast + 128 + brightness;
  g = (g - 128) * contrast + 128 + brightness;
  b = (b - 128) * contrast + 128 + brightness;
  const saturation = (100 + options.saturation) / 100;
  const gray = r * 0.299 + g * 0.587 + b * 0.114;
  r = gray + (r - gray) * saturation;
  g = gray + (g - gray) * saturation;
  b = gray + (b - gray) * saturation;
  return {
    r: clampByte(r),
    g: clampByte(g),
    b: clampByte(b),
    a: color.a
  };
}

function reducePalette(imageData, colorCount, ditherStrength) {
  const data = imageData.data;
  const levels = Math.max(2, Math.round(Math.cbrt(colorCount)));
  const step = 255 / (levels - 1);
  const errors = new Float32Array(data.length);

  for (let y = 0; y < imageData.height; y += 1) {
    for (let x = 0; x < imageData.width; x += 1) {
      const index = (y * imageData.width + x) * 4;
      if (data[index + 3] === 0) continue;
      const old = [
        clampByte(data[index] + errors[index]),
        clampByte(data[index + 1] + errors[index + 1]),
        clampByte(data[index + 2] + errors[index + 2])
      ];
      const next = old.map((value) => clampByte(Math.round(value / step) * step));
      data[index] = next[0];
      data[index + 1] = next[1];
      data[index + 2] = next[2];

      if (ditherStrength > 0) {
        const diff = old.map((value, channel) => (value - next[channel]) * ditherStrength);
        spreadError(errors, imageData.width, imageData.height, x + 1, y, diff, 7 / 16);
        spreadError(errors, imageData.width, imageData.height, x - 1, y + 1, diff, 3 / 16);
        spreadError(errors, imageData.width, imageData.height, x, y + 1, diff, 5 / 16);
        spreadError(errors, imageData.width, imageData.height, x + 1, y + 1, diff, 1 / 16);
      }
    }
  }
}

function spreadError(errors, width, height, x, y, diff, factor) {
  if (x < 0 || y < 0 || x >= width || y >= height) return;
  const index = (y * width + x) * 4;
  errors[index] += diff[0] * factor;
  errors[index + 1] += diff[1] * factor;
  errors[index + 2] += diff[2] * factor;
}

function clampByte(value) {
  return Math.max(0, Math.min(255, Math.round(value)));
}

async function convertResultToLayer() {
  const layer = getSelectedLayer();
  if (!layer) return;
  state.pixelResultCanvas = convertLayerToPixelCanvas(layer, getPixelOptions());
  const canvas = cloneCanvas(state.pixelResultCanvas);
  const newLayer = {
    id: createId('layer'),
    name: `${layer.name}_pixel_${canvas.width}`,
    visible: true,
    locked: false,
    boneId: layer.boneId || null,
    originalDataUrl: canvas.toDataURL('image/png'),
    currentDataUrl: canvas.toDataURL('image/png'),
    originalCanvas: cloneCanvas(canvas),
    canvas,
    width: canvas.width,
    height: canvas.height
  };
  state.layers.push(newLayer);
  for (const frame of state.frames) {
    frame.transforms[newLayer.id] = {
      ...defaultTransform(),
      x: Math.round(state.canvasWidth / 2),
      y: Math.round(state.canvasHeight / 2)
    };
  }
  state.selectedLayerId = newLayer.id;
  renderAll();
  autoSave();
  showToast('Pixelgrafik als neuer Layer uebernommen.');
}

async function exportPixelPng() {
  const layer = getSelectedLayer();
  if (!layer) return;
  state.pixelResultCanvas = convertLayerToPixelCanvas(layer, getPixelOptions());
  const blob = await canvasToBlob(state.pixelResultCanvas);
  downloadBlob(blob, `${safeFileName(layer.name)}_pixel_${state.pixelResultCanvas.width}.png`);
}

async function exportCurrentFrame() {
  const canvas = renderFrameToCanvas(getSelectedFrame(), state.canvasWidth, state.canvasHeight);
  const blob = await canvasToBlob(canvas);
  downloadBlob(blob, `${safeFileName(getSelectedFrame()?.name || 'frame')}.png`);
}

function renderFrameToCanvas(frame, width, height) {
  const { canvas, context } = makeCanvas(width, height);
  context.clearRect(0, 0, width, height);
  context.imageSmoothingEnabled = false;
  const scaleX = width / state.canvasWidth;
  const scaleY = height / state.canvasHeight;
  context.save();
  context.scale(scaleX, scaleY);
  for (const layer of state.layers) {
    if (!layer.visible) continue;
    const transform = getTransform(layer.id, frame);
    drawLayerOnContext(context, layer, transform);
  }
  context.restore();
  return canvas;
}

function drawLayerOnContext(context, layer, transform) {
  if (!layer.canvas || !transform) return;
  const anchor = getAnchorOffset(layer, transform.anchor);
  context.save();
  context.globalAlpha = Math.max(0, Math.min(1, transform.opacity));
  context.translate(transform.x, transform.y);
  context.rotate((transform.rotation * Math.PI) / 180);
  context.scale((transform.flipX ? -1 : 1) * transform.scale, (transform.flipY ? -1 : 1) * transform.scale);
  context.imageSmoothingEnabled = false;
  context.drawImage(layer.canvas, -anchor.x, -anchor.y);
  context.restore();
}

async function exportSpritesheet() {
  const frameWidth = Number(prompt('Framebreite fuer Spritesheet', String(state.canvasWidth))) || state.canvasWidth;
  const frameHeight = Number(prompt('Framehoehe fuer Spritesheet', String(state.canvasHeight))) || state.canvasHeight;
  const mode = prompt('Layout: horizontal oder grid', 'horizontal') === 'grid' ? 'grid' : 'horizontal';
  const columns = mode === 'grid' ? Math.ceil(Math.sqrt(state.frames.length)) : state.frames.length;
  const rows = mode === 'grid' ? Math.ceil(state.frames.length / columns) : 1;
  const { canvas, context } = makeCanvas(columns * frameWidth, rows * frameHeight);
  context.imageSmoothingEnabled = false;
  state.frames.forEach((frame, index) => {
    const frameCanvas = renderFrameToCanvas(frame, frameWidth, frameHeight);
    const x = (index % columns) * frameWidth;
    const y = Math.floor(index / columns) * frameHeight;
    context.drawImage(frameCanvas, x, y);
  });
  const blob = await canvasToBlob(canvas);
  downloadBlob(blob, `one_block_spritesheet_${frameWidth}x${frameHeight}.png`);
}

function exportProjectJson() {
  const project = serializeProject();
  const blob = new Blob([JSON.stringify(project, null, 2)], { type: 'application/json' });
  downloadBlob(blob, 'one_block_asset_editor_project.json');
}

function serializeProject() {
  return {
    version: 1,
    tool: 'One Block Asset & Animation Editor',
    canvas: {
      width: state.canvasWidth,
      height: state.canvasHeight
    },
    fps: Number(dom.fps.value) || 8,
    loop: dom.loop.checked,
    settings: {
      onionOpacity: Number(dom.onionOpacity.value) || 0.32
    },
    layers: state.layers.map((layer) => ({
      id: layer.id,
      name: layer.name,
      visible: layer.visible,
      locked: layer.locked,
      boneId: layer.boneId || null,
      width: layer.width,
      height: layer.height,
      originalDataUrl: layer.originalDataUrl,
      currentDataUrl: layer.currentDataUrl
    })),
    frames: state.frames.map((frame) => ({
      id: frame.id,
      name: frame.name,
      transforms: structuredClone(frame.transforms)
    })),
    selectedLayerId: state.selectedLayerId,
    selectedFrameId: state.selectedFrameId
  };
}

async function loadProject(project) {
  if (!project || !Array.isArray(project.layers) || !Array.isArray(project.frames)) {
    throw new Error('Ungueltiges Projekt-JSON.');
  }
  state.canvasWidth = Number(project.canvas?.width) || 192;
  state.canvasHeight = Number(project.canvas?.height) || 192;
  dom.canvasWidth.value = state.canvasWidth;
  dom.canvasHeight.value = state.canvasHeight;
  state.layers = [];
  for (const saved of project.layers) {
    const dataUrl = saved.currentDataUrl || saved.originalDataUrl;
    const image = await dataUrlToImage(dataUrl);
    const { canvas, context } = makeCanvas(image.naturalWidth, image.naturalHeight);
    context.drawImage(image, 0, 0);
    const originalImage = await dataUrlToImage(saved.originalDataUrl || dataUrl);
    const original = makeCanvas(originalImage.naturalWidth, originalImage.naturalHeight);
    original.context.drawImage(originalImage, 0, 0);
    state.layers.push({
      id: saved.id || createId('layer'),
      name: saved.name || 'Layer',
      visible: saved.visible !== false,
      locked: saved.locked === true,
      boneId: saved.boneId || null,
      originalDataUrl: saved.originalDataUrl || dataUrl,
      currentDataUrl: dataUrl,
      originalCanvas: original.canvas,
      canvas,
      width: canvas.width,
      height: canvas.height
    });
  }
  state.frames = project.frames.map((frame, index) => ({
    id: frame.id || createId('frame'),
    name: frame.name || `Frame ${index + 1}`,
    transforms: frame.transforms || {}
  }));
  ensureInitialFrame();
  state.selectedLayerId = project.selectedLayerId || state.layers.at(-1)?.id || null;
  state.selectedFrameId = project.selectedFrameId || state.frames[0].id;
  dom.fps.value = Number(project.fps) || 8;
  dom.loop.checked = project.loop !== false;
  dom.onionOpacity.value = Number(project.settings?.onionOpacity) || 0.32;
  renderAll();
}

function saveLocalProject() {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(serializeProject()));
  showToast('Projekt lokal gespeichert.');
}

async function loadLocalProject() {
  const raw = localStorage.getItem(STORAGE_KEY);
  if (!raw) {
    showToast('Kein lokales Projekt vorhanden.');
    return;
  }
  await loadProject(JSON.parse(raw));
  showToast('Lokales Projekt geladen.');
}

function autoSave() {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(serializeProject()));
  } catch {
    // Large embedded images can exceed LocalStorage. Manual JSON export remains available.
  }
}

function resetProject() {
  if (!confirm('Projekt wirklich zuruecksetzen?')) return;
  state.layers = [];
  state.frames = [];
  state.selectedLayerId = null;
  state.selectedFrameId = null;
  ensureInitialFrame();
  localStorage.removeItem(STORAGE_KEY);
  renderAll();
}

function addFrame(duplicate = false) {
  const source = duplicate ? getSelectedFrame() : null;
  const frame = {
    id: createId('frame'),
    name: `Frame ${state.frames.length + 1}`,
    transforms: source ? structuredClone(source.transforms) : {}
  };
  for (const layer of state.layers) {
    frame.transforms[layer.id] ??= defaultTransform();
  }
  state.frames.push(frame);
  state.selectedFrameId = frame.id;
  renderAll();
  autoSave();
}

function deleteSelectedFrame() {
  if (state.frames.length <= 1) {
    showToast('Mindestens ein Frame bleibt erhalten.');
    return;
  }
  const index = state.frames.findIndex((frame) => frame.id === state.selectedFrameId);
  if (index < 0) return;
  state.frames.splice(index, 1);
  state.selectedFrameId = state.frames[Math.max(0, index - 1)].id;
  renderAll();
  autoSave();
}

function renameFrame(frameId) {
  const frame = state.frames.find((entry) => entry.id === frameId);
  if (!frame) return;
  const name = prompt('Frame-Name', frame.name);
  if (!name) return;
  frame.name = name.trim() || frame.name;
  renderAll();
  autoSave();
}

function playLoop(timestamp = 0) {
  if (!state.playing) return;
  const fps = Math.max(1, Number(dom.fps.value) || 8);
  if (!state.lastTimestamp) state.lastTimestamp = timestamp;
  state.playTime += (timestamp - state.lastTimestamp) / 1000;
  state.lastTimestamp = timestamp;
  const index = Math.floor(state.playTime * fps);
  if (index >= state.frames.length && !dom.loop.checked) {
    state.playing = false;
    dom.playButton.textContent = 'Start';
    return;
  }
  state.selectedFrameId = state.frames[index % state.frames.length].id;
  renderAll();
  requestAnimationFrame(playLoop);
}

function togglePlayback() {
  state.playing = !state.playing;
  dom.playButton.textContent = state.playing ? 'Stop' : 'Start';
  state.playTime = 0;
  state.lastTimestamp = 0;
  if (state.playing) requestAnimationFrame(playLoop);
}

function pointerToCanvas(event) {
  const rect = dom.canvas.getBoundingClientRect();
  return {
    x: ((event.clientX - rect.left) / rect.width) * state.canvasWidth,
    y: ((event.clientY - rect.top) / rect.height) * state.canvasHeight
  };
}

function findLayerAt(point) {
  for (let index = state.layers.length - 1; index >= 0; index -= 1) {
    const layer = state.layers[index];
    if (!layer.visible || layer.locked) continue;
    const transform = getTransform(layer.id);
    if (pointHitsLayer(point, layer, transform)) return layer;
  }
  return null;
}

function pointHitsLayer(point, layer, transform) {
  if (!transform) return false;
  const anchor = getAnchorOffset(layer, transform.anchor);
  const rotation = (-transform.rotation * Math.PI) / 180;
  const dx = point.x - transform.x;
  const dy = point.y - transform.y;
  const rx = dx * Math.cos(rotation) - dy * Math.sin(rotation);
  const ry = dx * Math.sin(rotation) + dy * Math.cos(rotation);
  const scaleX = (transform.flipX ? -1 : 1) * transform.scale;
  const scaleY = (transform.flipY ? -1 : 1) * transform.scale;
  const localX = rx / scaleX + anchor.x;
  const localY = ry / scaleY + anchor.y;
  return localX >= 0 && localY >= 0 && localX <= layer.width && localY <= layer.height;
}

function parseSizeSelect(select, widthInput, heightInput) {
  if (select.value !== 'custom') {
    const [width, height] = select.value.split('x').map(Number);
    widthInput.value = width;
    heightInput.value = height;
    return { width, height };
  }
  return {
    width: Math.max(1, Number(widthInput.value) || 96),
    height: Math.max(1, Number(heightInput.value) || 96)
  };
}

function updateCanvasSize() {
  const size = parseSizeSelect(dom.canvasSize, dom.canvasWidth, dom.canvasHeight);
  state.canvasWidth = size.width;
  state.canvasHeight = size.height;
  renderAll();
  autoSave();
}

function safeFileName(name) {
  return String(name || 'asset').toLowerCase().replace(/[^a-z0-9_-]+/g, '_').replace(/^_+|_+$/g, '') || 'asset';
}

function wireEvents() {
  dom.fileInput.addEventListener('change', () => addFiles(dom.fileInput.files));
  dom.jsonInput.addEventListener('change', async () => {
    const file = dom.jsonInput.files[0];
    if (!file) return;
    await loadProject(JSON.parse(await file.text()));
    showToast('Projekt importiert.');
  });

  for (const eventName of ['dragenter', 'dragover']) {
    dom.dropZone.addEventListener(eventName, (event) => {
      event.preventDefault();
      dom.dropZone.classList.add('is-dragging');
    });
  }
  for (const eventName of ['dragleave', 'drop']) {
    dom.dropZone.addEventListener(eventName, (event) => {
      event.preventDefault();
      dom.dropZone.classList.remove('is-dragging');
    });
  }
  dom.dropZone.addEventListener('drop', (event) => addFiles(event.dataTransfer.files));

  dom.layerList.addEventListener('click', (event) => {
    const row = event.target.closest('.layer-row');
    if (!row) return;
    const action = event.target.dataset.action;
    const layer = state.layers.find((entry) => entry.id === row.dataset.layerId);
    if (!layer) return;
    if (!action) {
      selectLayer(layer.id);
      return;
    }
    event.stopPropagation();
    if (action === 'visible') updateSelectedOrLayer(layer, { visible: !layer.visible });
    if (action === 'locked') updateSelectedOrLayer(layer, { locked: !layer.locked });
    if (action === 'up') moveLayer(layer.id, 1);
    if (action === 'down') moveLayer(layer.id, -1);
    if (action === 'delete') deleteLayer(layer.id);
  });

  dom.frameList.addEventListener('click', (event) => {
    const row = event.target.closest('.frame-row');
    if (!row) return;
    if (event.target.dataset.action === 'rename-frame') {
      renameFrame(row.dataset.frameId);
      return;
    }
    state.selectedFrameId = row.dataset.frameId;
    renderAll();
  });

  document.querySelector('#duplicate-layer-button').addEventListener('click', duplicateSelectedLayer);
  document.querySelector('#remove-white-button').addEventListener('click', removeWhiteFromSelected);
  document.querySelector('#reset-layer-button').addEventListener('click', resetSelectedLayer);
  document.querySelector('#convert-button').addEventListener('click', updatePixelPreview);
  document.querySelector('#convert-preview-button').addEventListener('click', updatePixelPreview);
  document.querySelector('#convert-to-layer-button').addEventListener('click', convertResultToLayer);
  document.querySelector('#export-pixel-button').addEventListener('click', exportPixelPng);
  document.querySelector('#export-frame-button').addEventListener('click', exportCurrentFrame);
  document.querySelector('#export-sheet-button').addEventListener('click', exportSpritesheet);
  document.querySelector('#export-json-button').addEventListener('click', exportProjectJson);
  document.querySelector('#save-local-button').addEventListener('click', saveLocalProject);
  document.querySelector('#load-local-button').addEventListener('click', loadLocalProject);
  document.querySelector('#reset-project-button').addEventListener('click', resetProject);
  document.querySelector('#add-frame-button').addEventListener('click', () => addFrame(false));
  document.querySelector('#duplicate-frame-button').addEventListener('click', () => addFrame(true));
  document.querySelector('#delete-frame-button').addEventListener('click', deleteSelectedFrame);
  dom.playButton.addEventListener('click', togglePlayback);

  dom.layerName.addEventListener('input', () => updateSelectedLayer({ name: dom.layerName.value }));
  dom.layerX.addEventListener('input', () => updateSelectedTransform({ x: Number(dom.layerX.value) || 0 }));
  dom.layerY.addEventListener('input', () => updateSelectedTransform({ y: Number(dom.layerY.value) || 0 }));
  dom.layerScale.addEventListener('input', () => updateSelectedTransform({ scale: Math.max(0.05, Number(dom.layerScale.value) || 1) }));
  dom.layerRotation.addEventListener('input', () => updateSelectedTransform({ rotation: Number(dom.layerRotation.value) || 0 }));
  dom.layerOpacity.addEventListener('input', () => updateSelectedTransform({ opacity: Number(dom.layerOpacity.value) || 0 }));
  dom.layerAnchor.addEventListener('input', () => updateSelectedTransform({ anchor: dom.layerAnchor.value, pivot: dom.layerAnchor.value }));
  dom.layerVisible.addEventListener('input', () => updateSelectedLayer({ visible: dom.layerVisible.checked }));
  dom.layerLocked.addEventListener('input', () => updateSelectedLayer({ locked: dom.layerLocked.checked }));
  dom.layerFlipX.addEventListener('input', () => updateSelectedTransform({ flipX: dom.layerFlipX.checked }));
  dom.layerFlipY.addEventListener('input', () => updateSelectedTransform({ flipY: dom.layerFlipY.checked }));

  dom.whiteTolerance.addEventListener('input', () => {
    dom.whiteToleranceOutput.value = dom.whiteTolerance.value;
    updatePixelPreview();
  });
  dom.canvasSize.addEventListener('change', updateCanvasSize);
  dom.canvasWidth.addEventListener('change', () => {
    dom.canvasSize.value = 'custom';
    updateCanvasSize();
  });
  dom.canvasHeight.addEventListener('change', () => {
    dom.canvasSize.value = 'custom';
    updateCanvasSize();
  });
  dom.stageZoom.addEventListener('change', renderCanvas);
  dom.gridToggle.addEventListener('input', renderCanvas);
  dom.onionToggle.addEventListener('input', renderCanvas);
  dom.onionOpacity.addEventListener('input', renderCanvas);
  for (const control of [
    dom.pixelSize,
    dom.pixelWidth,
    dom.pixelHeight,
    dom.keepAspect,
    dom.preWhite,
    dom.sampling,
    dom.palette,
    dom.dither,
    dom.brightness,
    dom.contrast,
    dom.saturation,
    dom.pixelZoom,
    dom.pixelGrid
  ]) {
    control.addEventListener('input', updatePixelPreview);
    control.addEventListener('change', updatePixelPreview);
  }

  dom.canvas.addEventListener('pointerdown', (event) => {
    const point = pointerToCanvas(event);
    const layer = findLayerAt(point);
    if (!layer) return;
    state.selectedLayerId = layer.id;
    const transform = getTransform(layer.id);
    state.drag = {
      layerId: layer.id,
      pointerId: event.pointerId,
      offsetX: point.x - transform.x,
      offsetY: point.y - transform.y
    };
    dom.canvas.setPointerCapture(event.pointerId);
    dom.canvas.classList.add('is-dragging');
    renderAll();
  });
  dom.canvas.addEventListener('pointermove', (event) => {
    if (!state.drag) return;
    const layer = state.layers.find((entry) => entry.id === state.drag.layerId);
    if (!layer || layer.locked) return;
    const point = pointerToCanvas(event);
    const transform = getTransform(layer.id);
    transform.x = Math.round(point.x - state.drag.offsetX);
    transform.y = Math.round(point.y - state.drag.offsetY);
    renderAll();
  });
  dom.canvas.addEventListener('pointerup', endDrag);
  dom.canvas.addEventListener('pointercancel', endDrag);

  window.addEventListener('resize', applyStageZoom);
  document.addEventListener('keydown', handleKeyboardMove);
}

function updateSelectedOrLayer(layer, partial) {
  Object.assign(layer, partial);
  state.selectedLayerId = layer.id;
  renderAll();
  autoSave();
}

function endDrag(event) {
  if (!state.drag || state.drag.pointerId !== event.pointerId) return;
  state.drag = null;
  dom.canvas.classList.remove('is-dragging');
  autoSave();
}

function handleKeyboardMove(event) {
  if (!['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(event.key)) return;
  if (event.target && ['INPUT', 'SELECT', 'TEXTAREA'].includes(event.target.tagName)) return;
  const layer = getSelectedLayer();
  if (!layer || layer.locked) return;
  const amount = event.shiftKey ? 10 : 1;
  const transform = getTransform(layer.id);
  if (event.key === 'ArrowLeft') transform.x -= amount;
  if (event.key === 'ArrowRight') transform.x += amount;
  if (event.key === 'ArrowUp') transform.y -= amount;
  if (event.key === 'ArrowDown') transform.y += amount;
  event.preventDefault();
  renderAll();
  autoSave();
}

async function boot() {
  ensureInitialFrame();
  wireEvents();
  renderAll();
  window.oneBlockAssetEditor = {
    addFiles,
    serializeProject,
    loadProject,
    removeWhitePixels,
    convertLayerToPixelCanvas,
    get state() {
      return state;
    }
  };
}

boot();
