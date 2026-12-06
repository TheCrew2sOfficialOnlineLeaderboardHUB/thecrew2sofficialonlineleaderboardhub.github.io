/* The hub logo waving like a flag in the wind, filling its whole box (no pole).
   The motion repeats exactly every LOOP seconds, so it also makes a seamless looping icon (GIF / Discord).
   Used on The Big Sheet tile: <canvas class="flag-canvas" data-src="images/checkered-2.jpg">. */
const FLAG = { LOOP: 2.4, COLS: 36, ROWS: 8, AMP: 0.045, WAVES: 1, OVERSCAN: 1.14 };
const _flagShade = document.createElement("canvas");   // smooth light/shadow layer (one pixel per grid point, stretched with smoothing)
const _flagSrc = new WeakMap();                         // the logo upscaled once, for smoother pieces
function drawFlag(ctx, img, W, H, t, grid) {      // grid: pieces across and down (finer for the exported icon)
  const COLS = grid || FLAG.COLS, ROWS = grid || FLAG.ROWS;   // folds run across, so few pieces are needed top to bottom
  const S = Math.max(W, H) * FLAG.OVERSCAN;           // logo drawn a little bigger than the box so the waves never show an edge
  const x0 = (W - S) / 2, y0 = (H - S) / 2, cw = S / COLS, ch = S / ROWS, TAU = Math.PI * 2;
  let src = _flagSrc.get(img);
  if (!src) { src = document.createElement("canvas"); src.width = src.height = 1024; const g = src.getContext("2d"); g.imageSmoothingQuality = "high"; g.drawImage(img, 0, 0, 1024, 1024); _flagSrc.set(img, src); }
  const sw = 1024 / COLS, sh = 1024 / ROWS, n = COLS + 1, m = ROWS + 1;
  // work out every grid point's movement once per frame (not once per neighbouring piece)
  const DX = new Float32Array(n * m), DY = new Float32Array(n * m), SL = new Float32Array(n * m);
  for (let j = 0; j < m; j++) for (let i = 0; i < n; i++) {
    const u = i / COLS, v = j / ROWS, reach = 0.55 + 0.45 * u;   // the wind side moves a bit more
    const ph = TAU * (u * FLAG.WAVES - t / FLAG.LOOP) + v * 1.1, k = j * n + i;
    DX[k] = -0.022 * S * reach * (1 - Math.cos(ph));              // cloth pulls in as it folds
    DY[k] = FLAG.AMP * S * reach * Math.sin(ph) + 0.012 * S * reach * Math.sin(2 * ph + 1.3);
    SL[k] = Math.cos(ph) * reach;                                 // slope, for light and shadow
  }
  ctx.clearRect(0, 0, W, H);
  for (let i = 0; i < COLS; i++) for (let j = 0; j < ROWS; j++) {
    const k = j * n + i, x = x0 + i * cw + DX[k], y = y0 + j * ch + DY[k];
    const cW = cw + (DX[k + 1] - DX[k]) + 0.9, cH = ch + (DY[k + n] - DY[k]) + 0.9;
    if (x > W || y > H || x + cW < 0 || y + cH < 0) continue;
    ctx.drawImage(src, i * sw, j * sh, sw, sh, x, y, cW, cH);
  }
  // light and shadow: one smooth layer laid over the cloth
  if (_flagShade.width !== n || _flagShade.height !== m) { _flagShade.width = n; _flagShade.height = m; }
  const g = _flagShade.getContext("2d"), data = g.createImageData(n, m), d = data.data;
  for (let k = 0; k < n * m; k++) {
    const sl = SL[k], c = sl > 0 ? 255 : 0;
    d[k * 4] = d[k * 4 + 1] = d[k * 4 + 2] = c; d[k * 4 + 3] = (sl > 0 ? sl * 0.16 : -sl * 0.32) * 255;
  }
  g.putImageData(data, 0, 0);
  ctx.imageSmoothingEnabled = true; ctx.imageSmoothingQuality = "high";
  ctx.drawImage(_flagShade, x0 - cw / 2, y0 - ch / 2, S + cw, S + ch);
}
document.querySelectorAll(".flag-canvas").forEach(cv => {
  const ctx = cv.getContext("2d"), img = new Image(), still = matchMedia("(prefers-reduced-motion: reduce)").matches;
  let W, H;
  img.src = cv.dataset.src;
  function size() {
    const dpr = Math.min(devicePixelRatio || 1, 1.5), box = cv.parentElement;
    W = box.clientWidth; H = box.clientHeight;
    cv.width = W * dpr; cv.height = H * dpr; cv.style.width = W + "px"; cv.style.height = H + "px";
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }
  function frame(ms) { if (img.complete && img.naturalWidth) drawFlag(ctx, img, W, H, still ? 0 : ms / 1000); }
  size(); img.onload = () => frame(performance.now());
  if (!still) {
    if (typeof runWhenVisible === "function") runWhenVisible(cv.parentElement, 24, frame);   // from stripes-live.js (the flag moves slowly; 24 fps looks the same)
    else (function loop(t) { frame(t); requestAnimationFrame(loop); })(performance.now());
  }
  let rt; addEventListener("resize", () => { clearTimeout(rt); rt = setTimeout(() => { size(); frame(performance.now()); }, 150); });
});
