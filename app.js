const { fromArrayBuffer } = globalThis.GeoTIFF;

const MAX_PREVIEW_DIM = 3000;
const MIN_POINTS = 3;

const state = {
  fixed: null,
  moving: null,
  pairs: [],
  selectedPairId: null,
  nextPairId: 1,
  result: null,
};

const ui = {
  fixedInput: document.getElementById("fixedInput"),
  movingInput: document.getElementById("movingInput"),
  fixedMeta: document.getElementById("fixedMeta"),
  movingMeta: document.getElementById("movingMeta"),
  addPairBtn: document.getElementById("addPairBtn"),
  removePairBtn: document.getElementById("removePairBtn"),
  pairStatus: document.getElementById("pairStatus"),
  pairsList: document.getElementById("pairsList"),
  solveBtn: document.getElementById("solveBtn"),
  resetBtn: document.getElementById("resetBtn"),
  exportBtn: document.getElementById("exportBtn"),
  alphaSlider: document.getElementById("alphaSlider"),
  resultText: document.getElementById("resultText"),
  fixedCanvas: document.getElementById("fixedCanvas"),
  movingCanvas: document.getElementById("movingCanvas"),
  overlayCanvas: document.getElementById("overlayCanvas"),
};

function makeViewer(canvas, role) {
  const ctx = canvas.getContext("2d");
  return {
    role,
    canvas,
    ctx,
    view: {
      scale: 1,
      offsetX: 0,
      offsetY: 0,
      dragging: false,
      lastX: 0,
      lastY: 0,
      moved: false,
    },
  };
}

const fixedViewer = makeViewer(ui.fixedCanvas, "fixed");
const movingViewer = makeViewer(ui.movingCanvas, "moving");

function resizeCanvasToClient(canvas, targetAspect = 2 / 3) {
  const width = Math.max(420, canvas.clientWidth);
  const height = Math.round(width * targetAspect);
  if (canvas.width !== width || canvas.height !== height) {
    canvas.width = width;
    canvas.height = height;
    return true;
  }
  return false;
}

function setupCanvasResizing() {
  const onResize = () => {
    const changed = [
      resizeCanvasToClient(ui.fixedCanvas),
      resizeCanvasToClient(ui.movingCanvas),
      resizeCanvasToClient(ui.overlayCanvas),
    ].some(Boolean);
    if (changed) {
      drawViewer(fixedViewer);
      drawViewer(movingViewer);
      drawOverlay();
    }
  };
  window.addEventListener("resize", onResize);
  onResize();
}

function fmtPoint(p) {
  return p ? `${p.x.toFixed(1)}, ${p.y.toFixed(1)}` : "unset";
}

function getImageState(role) {
  return role === "fixed" ? state.fixed : state.moving;
}

function setImageState(role, value) {
  if (role === "fixed") state.fixed = value;
  else state.moving = value;
}

function getSelectedPair() {
  return state.pairs.find((p) => p.id === state.selectedPairId) || null;
}

function countCompletePairs() {
  return state.pairs.filter((p) => p.fixed && p.moving).length;
}

function updateControls() {
  const imagesLoaded = Boolean(state.fixed && state.moving);
  const selected = getSelectedPair();
  const complete = countCompletePairs();

  ui.addPairBtn.disabled = !imagesLoaded;
  ui.removePairBtn.disabled = !selected;
  ui.solveBtn.disabled = complete < MIN_POINTS;
  ui.exportBtn.disabled = !state.result;

  if (!imagesLoaded) {
    ui.pairStatus.textContent = "Load both images to start.";
  } else if (!selected) {
    ui.pairStatus.textContent = "Add a landmark pair, then click both images to set matched points.";
  } else {
    ui.pairStatus.textContent = `Selected pair ${selected.id}. Click fixed and moving images to set coordinates.`;
  }
}

function renderPairs() {
  ui.pairsList.innerHTML = "";
  for (const pair of state.pairs) {
    const row = document.createElement("button");
    row.className = `pair-row ${pair.id === state.selectedPairId ? "selected" : ""}`;
    row.type = "button";
    row.addEventListener("click", () => {
      state.selectedPairId = pair.id;
      renderPairs();
      updateControls();
      drawViewer(fixedViewer);
      drawViewer(movingViewer);
    });
    row.innerHTML = `<strong>#${pair.id}</strong><span>Fixed: ${fmtPoint(pair.fixed)} | Moving: ${fmtPoint(pair.moving)}</span>`;
    ui.pairsList.appendChild(row);
  }
  drawViewer(fixedViewer);
  drawViewer(movingViewer);
}

function addPair() {
  const pair = {
    id: state.nextPairId++,
    fixed: null,
    moving: null,
  };
  state.pairs.push(pair);
  state.selectedPairId = pair.id;
  state.result = null;
  renderPairs();
  updateControls();
  ui.resultText.textContent = "";
  drawOverlay();
}

function removeSelectedPair() {
  if (!state.selectedPairId) return;
  state.pairs = state.pairs.filter((p) => p.id !== state.selectedPairId);
  state.selectedPairId = state.pairs.length ? state.pairs[state.pairs.length - 1].id : null;
  state.result = null;
  renderPairs();
  updateControls();
  ui.resultText.textContent = "";
  drawOverlay();
}

function resetPairs() {
  state.pairs = [];
  state.selectedPairId = null;
  state.nextPairId = 1;
  state.result = null;
  renderPairs();
  updateControls();
  ui.resultText.textContent = "";
  drawOverlay();
}

function imageToScreen(viewer, x, y) {
  return {
    x: x * viewer.view.scale + viewer.view.offsetX,
    y: y * viewer.view.scale + viewer.view.offsetY,
  };
}

function screenToImage(viewer, x, y) {
  return {
    x: (x - viewer.view.offsetX) / viewer.view.scale,
    y: (y - viewer.view.offsetY) / viewer.view.scale,
  };
}

function fitView(viewer, image) {
  const sx = viewer.canvas.width / image.previewWidth;
  const sy = viewer.canvas.height / image.previewHeight;
  const scale = Math.min(sx, sy) * 0.98;
  viewer.view.scale = scale;
  viewer.view.offsetX = (viewer.canvas.width - image.previewWidth * scale) / 2;
  viewer.view.offsetY = (viewer.canvas.height - image.previewHeight * scale) / 2;
}

function drawViewer(viewer) {
  const image = getImageState(viewer.role);
  const { ctx, canvas } = viewer;
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  ctx.fillStyle = "#101010";
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  if (!image) return;

  ctx.setTransform(viewer.view.scale, 0, 0, viewer.view.scale, viewer.view.offsetX, viewer.view.offsetY);
  ctx.drawImage(image.surface, 0, 0);
  ctx.setTransform(1, 0, 0, 1, 0, 0);

  for (const pair of state.pairs) {
    const ptFull = pair[viewer.role];
    if (!ptFull) continue;
    const xPrev = ptFull.x / image.scaleX;
    const yPrev = ptFull.y / image.scaleY;
    const s = imageToScreen(viewer, xPrev, yPrev);

    ctx.beginPath();
    ctx.arc(s.x, s.y, 7, 0, Math.PI * 2);
    ctx.fillStyle = pair.id === state.selectedPairId ? "#f7c948" : "#71c1ff";
    ctx.fill();
    ctx.strokeStyle = "#111";
    ctx.lineWidth = 1.2;
    ctx.stroke();

    ctx.fillStyle = "#111";
    ctx.font = "12px IBM Plex Sans, sans-serif";
    ctx.fillText(String(pair.id), s.x + 9, s.y - 9);
  }
}

function normalizeTo8Bit(v, min, max) {
  if (max <= min) return 0;
  const scaled = ((v - min) / (max - min)) * 255;
  return Math.max(0, Math.min(255, Math.round(scaled)));
}

function channelExtrema(data, samplesPerPixel, channelIdx) {
  let min = Number.POSITIVE_INFINITY;
  let max = Number.NEGATIVE_INFINITY;
  const stride = Math.max(1, Math.floor(data.length / (samplesPerPixel * 400000)));
  for (let i = channelIdx; i < data.length; i += samplesPerPixel * stride) {
    const v = data[i];
    if (v < min) min = v;
    if (v > max) max = v;
  }
  return { min, max };
}

function rasterToImageData(raster, width, height, samplesPerPixel) {
  const out = new Uint8ClampedArray(width * height * 4);

  const c0 = channelExtrema(raster, samplesPerPixel, 0);
  const c1 = samplesPerPixel > 1 ? channelExtrema(raster, samplesPerPixel, 1) : c0;
  const c2 = samplesPerPixel > 2 ? channelExtrema(raster, samplesPerPixel, 2) : c0;

  const direct = c0.max <= 255 && c0.min >= 0 && c1.max <= 255 && c1.min >= 0 && c2.max <= 255 && c2.min >= 0;

  for (let px = 0; px < width * height; px++) {
    const src = px * samplesPerPixel;
    const dst = px * 4;

    let r;
    let g;
    let b;
    if (samplesPerPixel === 1 || samplesPerPixel === 2) {
      const val = raster[src];
      const gray = direct ? val : normalizeTo8Bit(val, c0.min, c0.max);
      r = gray;
      g = gray;
      b = gray;
    } else {
      r = direct ? raster[src] : normalizeTo8Bit(raster[src], c0.min, c0.max);
      g = direct ? raster[src + 1] : normalizeTo8Bit(raster[src + 1], c1.min, c1.max);
      b = direct ? raster[src + 2] : normalizeTo8Bit(raster[src + 2], c2.min, c2.max);
    }

    out[dst] = r;
    out[dst + 1] = g;
    out[dst + 2] = b;
    out[dst + 3] = 255;
  }

  return new ImageData(out, width, height);
}

async function loadTiffImage(file, role) {
  const bytes = await file.arrayBuffer();
  const tiff = await fromArrayBuffer(bytes);
  const image = await tiff.getImage();

  const fullWidth = image.getWidth();
  const fullHeight = image.getHeight();
  const samplesPerPixel = image.getSamplesPerPixel();

  const ratio = Math.min(1, MAX_PREVIEW_DIM / Math.max(fullWidth, fullHeight));
  const previewWidth = Math.max(1, Math.round(fullWidth * ratio));
  const previewHeight = Math.max(1, Math.round(fullHeight * ratio));

  const raster = await image.readRasters({
    interleave: true,
    width: previewWidth,
    height: previewHeight,
  });

  const imageData = rasterToImageData(raster, previewWidth, previewHeight, samplesPerPixel);
  const surface = document.createElement("canvas");
  surface.width = previewWidth;
  surface.height = previewHeight;
  surface.getContext("2d").putImageData(imageData, 0, 0);

  const loaded = {
    role,
    name: file.name,
    fullWidth,
    fullHeight,
    previewWidth,
    previewHeight,
    scaleX: fullWidth / previewWidth,
    scaleY: fullHeight / previewHeight,
    samplesPerPixel,
    surface,
  };

  return loaded;
}

function setupViewerInteraction(viewer) {
  const onPointerDown = (e) => {
    viewer.canvas.setPointerCapture(e.pointerId);
    viewer.view.dragging = true;
    viewer.view.lastX = e.offsetX;
    viewer.view.lastY = e.offsetY;
    viewer.view.moved = false;
  };

  const onPointerMove = (e) => {
    if (!viewer.view.dragging) return;
    const dx = e.offsetX - viewer.view.lastX;
    const dy = e.offsetY - viewer.view.lastY;
    if (Math.abs(dx) > 1 || Math.abs(dy) > 1) viewer.view.moved = true;
    viewer.view.offsetX += dx;
    viewer.view.offsetY += dy;
    viewer.view.lastX = e.offsetX;
    viewer.view.lastY = e.offsetY;
    drawViewer(viewer);
  };

  const onPointerUp = (e) => {
    viewer.view.dragging = false;
    if (!viewer.view.moved) {
      handleViewerClick(viewer, e.offsetX, e.offsetY);
    }
  };

  const onWheel = (e) => {
    e.preventDefault();
    const zoom = e.deltaY < 0 ? 1.1 : 0.9;
    const nextScale = Math.max(0.05, Math.min(40, viewer.view.scale * zoom));
    const imgPt = screenToImage(viewer, e.offsetX, e.offsetY);
    viewer.view.scale = nextScale;
    viewer.view.offsetX = e.offsetX - imgPt.x * nextScale;
    viewer.view.offsetY = e.offsetY - imgPt.y * nextScale;
    drawViewer(viewer);
  };

  viewer.canvas.addEventListener("pointerdown", onPointerDown);
  viewer.canvas.addEventListener("pointermove", onPointerMove);
  viewer.canvas.addEventListener("pointerup", onPointerUp);
  viewer.canvas.addEventListener("pointerleave", () => {
    viewer.view.dragging = false;
  });
  viewer.canvas.addEventListener("wheel", onWheel, { passive: false });
}

function handleViewerClick(viewer, sx, sy) {
  const image = getImageState(viewer.role);
  const selected = getSelectedPair();
  if (!image || !selected) return;

  const p = screenToImage(viewer, sx, sy);
  const clampedX = Math.max(0, Math.min(image.previewWidth - 1, p.x));
  const clampedY = Math.max(0, Math.min(image.previewHeight - 1, p.y));

  selected[viewer.role] = {
    x: clampedX * image.scaleX,
    y: clampedY * image.scaleY,
  };

  state.result = null;
  ui.resultText.textContent = "";
  renderPairs();
  updateControls();
  drawOverlay();
}

function solveLinearSystem(A, b) {
  const n = A.length;
  const M = A.map((row, i) => [...row, b[i]]);

  for (let col = 0; col < n; col++) {
    let pivot = col;
    for (let r = col + 1; r < n; r++) {
      if (Math.abs(M[r][col]) > Math.abs(M[pivot][col])) pivot = r;
    }
    if (Math.abs(M[pivot][col]) < 1e-10) return null;
    if (pivot !== col) [M[col], M[pivot]] = [M[pivot], M[col]];

    const div = M[col][col];
    for (let c = col; c <= n; c++) M[col][c] /= div;

    for (let r = 0; r < n; r++) {
      if (r === col) continue;
      const factor = M[r][col];
      for (let c = col; c <= n; c++) M[r][c] -= factor * M[col][c];
    }
  }

  return M.map((row) => row[n]);
}

function solveAffine() {
  const points = state.pairs.filter((p) => p.fixed && p.moving);
  if (points.length < MIN_POINTS) return null;

  const AtA = Array.from({ length: 6 }, () => Array(6).fill(0));
  const Atb = Array(6).fill(0);

  for (const p of points) {
    const x = p.moving.x;
    const y = p.moving.y;
    const X = p.fixed.x;
    const Y = p.fixed.y;

    const r1 = [x, y, 0, 0, 1, 0];
    const r2 = [0, 0, x, y, 0, 1];

    for (let i = 0; i < 6; i++) {
      for (let j = 0; j < 6; j++) {
        AtA[i][j] += r1[i] * r1[j] + r2[i] * r2[j];
      }
      Atb[i] += r1[i] * X + r2[i] * Y;
    }
  }

  const params = solveLinearSystem(AtA, Atb);
  if (!params) return null;

  const [a, b, c, d, tx, ty] = params;
  let rss = 0;
  for (const p of points) {
    const predX = a * p.moving.x + b * p.moving.y + tx;
    const predY = c * p.moving.x + d * p.moving.y + ty;
    const dx = p.fixed.x - predX;
    const dy = p.fixed.y - predY;
    rss += dx * dx + dy * dy;
  }

  const rms = Math.sqrt(rss / points.length);

  return {
    a,
    b,
    c,
    d,
    tx,
    ty,
    rms,
    n: points.length,
  };
}

function drawOverlay() {
  const ctx = ui.overlayCanvas.getContext("2d");
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.clearRect(0, 0, ui.overlayCanvas.width, ui.overlayCanvas.height);
  ctx.fillStyle = "#101010";
  ctx.fillRect(0, 0, ui.overlayCanvas.width, ui.overlayCanvas.height);

  if (!state.fixed) return;

  const fixed = state.fixed;
  const moving = state.moving;
  const w = ui.overlayCanvas.width;
  const h = ui.overlayCanvas.height;

  const s = Math.min(w / fixed.previewWidth, h / fixed.previewHeight);
  const ox = (w - fixed.previewWidth * s) / 2;
  const oy = (h - fixed.previewHeight * s) / 2;

  ctx.drawImage(fixed.surface, ox, oy, fixed.previewWidth * s, fixed.previewHeight * s);

  if (!state.result || !moving) return;

  const alpha = Number(ui.alphaSlider.value);
  const { a, b, c, d, tx, ty } = state.result;

  const aP = (a * moving.scaleX) / fixed.scaleX;
  const bP = (b * moving.scaleY) / fixed.scaleX;
  const cP = (c * moving.scaleX) / fixed.scaleY;
  const dP = (d * moving.scaleY) / fixed.scaleY;
  const eP = tx / fixed.scaleX;
  const fP = ty / fixed.scaleY;

  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.setTransform(s * aP, s * cP, s * bP, s * dP, ox + s * eP, oy + s * fP);
  ctx.drawImage(moving.surface, 0, 0);
  ctx.restore();
}

function updateResultText() {
  if (!state.result) {
    ui.resultText.textContent = "";
    return;
  }

  const r = state.result;
  ui.resultText.textContent = [
    `Affine moving->fixed (full-resolution coordinates):`,
    `X = ${r.a.toFixed(8)}*x + ${r.b.toFixed(8)}*y + ${r.tx.toFixed(3)}`,
    `Y = ${r.c.toFixed(8)}*x + ${r.d.toFixed(8)}*y + ${r.ty.toFixed(3)}`,
    `RMS residual: ${r.rms.toFixed(3)} px (${r.n} matched points)`,
  ].join("\n");
}

function solveAndRender() {
  const result = solveAffine();
  if (!result) {
    ui.resultText.textContent = "Could not solve affine transform. Confirm at least 3 non-collinear point pairs.";
    ui.resultText.classList.add("error");
    state.result = null;
    updateControls();
    drawOverlay();
    return;
  }

  ui.resultText.classList.remove("error");
  state.result = result;
  updateControls();
  updateResultText();
  drawOverlay();
}

function buildExportPayload() {
  const { a, b, c, d, tx, ty, rms, n } = state.result;
  const pairs = state.pairs.filter((p) => p.fixed && p.moving).map((p) => ({
    id: p.id,
    fixed: p.fixed,
    moving: p.moving,
  }));

  return {
    created_at: new Date().toISOString(),
    method: "landmark_affine_least_squares",
    fixed_image: {
      name: state.fixed.name,
      full_width: state.fixed.fullWidth,
      full_height: state.fixed.fullHeight,
      preview_width: state.fixed.previewWidth,
      preview_height: state.fixed.previewHeight,
    },
    moving_image: {
      name: state.moving.name,
      full_width: state.moving.fullWidth,
      full_height: state.moving.fullHeight,
      preview_width: state.moving.previewWidth,
      preview_height: state.moving.previewHeight,
    },
    affine_moving_to_fixed: {
      a,
      b,
      c,
      d,
      tx,
      ty,
      matrix_3x3: [
        [a, b, tx],
        [c, d, ty],
        [0, 0, 1],
      ],
    },
    fit_quality: {
      rms_pixels: rms,
      matched_landmark_pairs: n,
    },
    landmark_pairs: pairs,
    xenium_style_helper: {
      note: "Apply affine_moving_to_fixed to moving image pixel coordinates to map into fixed image coordinates.",
      fixed_hires_scalef: state.fixed.previewWidth / state.fixed.fullWidth,
      moving_hires_scalef: state.moving.previewWidth / state.moving.fullWidth,
    },
  };
}

function exportResult() {
  if (!state.result) return;
  const payload = buildExportPayload();
  const blob = new Blob([JSON.stringify(payload, null, 2)], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = "affine_alignment.json";
  a.click();
  URL.revokeObjectURL(url);
}

async function loadRoleFile(role, file) {
  const metaEl = role === "fixed" ? ui.fixedMeta : ui.movingMeta;
  metaEl.textContent = `Loading ${file.name}...`;
  metaEl.classList.remove("error");

  try {
    const image = await loadTiffImage(file, role);
    setImageState(role, image);

    if (role === "fixed") {
      ui.fixedMeta.textContent = `${image.name} | full ${image.fullWidth}x${image.fullHeight} | preview ${image.previewWidth}x${image.previewHeight}`;
      fitView(fixedViewer, image);
      drawViewer(fixedViewer);
    } else {
      ui.movingMeta.textContent = `${image.name} | full ${image.fullWidth}x${image.fullHeight} | preview ${image.previewWidth}x${image.previewHeight}`;
      fitView(movingViewer, image);
      drawViewer(movingViewer);
    }

    state.result = null;
    ui.resultText.textContent = "";
    drawOverlay();
    updateControls();
  } catch (err) {
    const msg = err?.message || String(err);
    metaEl.textContent = `Failed to load ${file.name}: ${msg}`;
    metaEl.classList.add("error");
  }
}

function setupEvents() {
  ui.fixedInput.addEventListener("change", (e) => {
    const file = e.target.files?.[0];
    if (file) loadRoleFile("fixed", file);
  });

  ui.movingInput.addEventListener("change", (e) => {
    const file = e.target.files?.[0];
    if (file) loadRoleFile("moving", file);
  });

  ui.addPairBtn.addEventListener("click", addPair);
  ui.removePairBtn.addEventListener("click", removeSelectedPair);
  ui.resetBtn.addEventListener("click", resetPairs);
  ui.solveBtn.addEventListener("click", solveAndRender);
  ui.exportBtn.addEventListener("click", exportResult);
  ui.alphaSlider.addEventListener("input", drawOverlay);

  setupViewerInteraction(fixedViewer);
  setupViewerInteraction(movingViewer);
}

function init() {
  if (!fromArrayBuffer) {
    ui.resultText.textContent = "GeoTIFF loader not found. Ensure vendor/geotiff.js is present next to index.html.";
    ui.resultText.classList.add("error");
    return;
  }
  setupCanvasResizing();
  setupEvents();
  updateControls();
  drawViewer(fixedViewer);
  drawViewer(movingViewer);
  drawOverlay();
}

init();
