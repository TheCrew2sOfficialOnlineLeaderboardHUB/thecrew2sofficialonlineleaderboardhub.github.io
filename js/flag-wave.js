/* The hub logo waving like a flag in the wind, filling its whole box (no pole).
   The motion repeats exactly every LOOP seconds, so it also makes a seamless looping icon (GIF / Discord).
   Used on The Big Sheet tile: <canvas class="flag-canvas" data-src="images/checkered-2.jpg">. */
const FLAG = { LOOP: 2.4, COLS: 96, ROWS: 96, AMP: 0.045, WAVES: 1, OVERSCAN: 1.14 };
const _flagShade = document.createElement("canvas");   // smooth light/shadow layer (one pixel per grid point, stretched with smoothing)
const _flagSrc = new WeakMap();                         // the logo upscaled once, for smoother pieces
function drawFlag(ctx, img, W, H, t, grid) {      // grid: optional finer detail (used for the exported icon)
  const COLS = grid || FLAG.COLS, ROWS = grid || FLAG.ROWS;
  const S = Math.max(W, H) * FLAG.OVERSCAN;           // logo drawn a little bigger than the box so the waves never show an edge
  const x0 = (W - S) / 2, y0 = (H - S) / 2, cw = S / COLS, ch = S / ROWS;
  let src = _flagSrc.get(img);
  if (!src) { src = document.createElement("canvas"); src.width = src.height = 1024; const g = src.getContext("2d"); g.imageSmoothingQuality = "high"; g.drawImage(img, 0, 0, 1024, 1024); _flagSrc.set(img, src); }
  const sw = 1024 / COLS, sh = 1024 / ROWS, TAU = Math.PI * 2;
  const w = (u, v) => {                               // u, v = 0..1 across / down the logo
    const reach = 0.55 + 0.45 * u;                    // the wind side moves a bit more
    const ph = TAU * (u * FLAG.WAVES - t / FLAG.LOOP) + v * 1.1;
    return [-0.022 * S * reach * (1 - Math.cos(ph)),  // cloth pulls in as it folds
            FLAG.AMP * S * reach * Math.sin(ph) + 0.012 * S * reach * Math.sin(2 * ph + 1.3),
            Math.cos(ph) * reach];                    // slope, for light and shadow
  };
  ctx.clearRect(0, 0, W, H);
  for (let i = 0; i < COLS; i++) for (let j = 0; j < ROWS; j++) {
    const u = i / COLS, v = j / ROWS, [dx, dy] = w(u, v);
    const [dx2] = w((i + 1) / COLS, v), [, dy3] = w(u, (j + 1) / ROWS);
    const x = x0 + i * cw + dx, y = y0 + j * ch + dy, cW = cw + (dx2 - dx) + 0.9, cH = ch + (dy3 - dy) + 0.9;
    if (x > W || y > H || x + cW < 0 || y + cH < 0) continue;
    ctx.drawImage(src, i * sw, j * sh, sw, sh, x, y, cW, cH);
  }
  // light and shadow: one smooth layer laid over the cloth
  const n = COLS + 1, m = ROWS + 1;
  if (_flagShade.width !== n) { _flagShade.width = n; _flagShade.height = m; }
  const g = _flagShade.getContext("2d"), data = g.createImageData(n, m);
  for (let j = 0; j < m; j++) for (let i = 0; i < n; i++) {
    const sl = w(i / COLS, j / ROWS)[2], k = (j * n + i) * 4, c = sl > 0 ? 255 : 0;
    data.data[k] = data.data[k + 1] = data.data[k + 2] = c;
    data.data[k + 3] = Math.round((sl > 0 ? sl * 0.16 : -sl * 0.32) * 255);
  }
  g.putImageData(data, 0, 0);
  ctx.imageSmoothingEnabled = true; ctx.imageSmoothingQuality = "high";
  ctx.drawImage(_flagShade, x0 - cw / 2, y0 - ch / 2 + 0.0, S + cw, S + ch);
}
document.querySelectorAll(".flag-canvas").forEach(cv => {
  const ctx = cv.getContext("2d"), img = new Image(), still = matchMedia("(prefers-reduced-motion: reduce)").matches;
  let W, H;
  img.src = cv.dataset.src;
  function size() {
    const dpr = Math.min(devicePixelRatio || 1, 2), box = cv.parentElement;
    W = box.clientWidth; H = box.clientHeight;
    cv.width = W * dpr; cv.height = H * dpr; cv.style.width = W + "px"; cv.style.height = H + "px";
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }
  function frame(ms) {
    if (img.complete && img.naturalWidth) drawFlag(ctx, img, W, H, still ? 0 : ms / 1000);
    if (!still) requestAnimationFrame(frame);
  }
  size(); img.onload = () => frame(0); requestAnimationFrame(frame);
  let rt; addEventListener("resize", () => { clearTimeout(rt); rt = setTimeout(size, 150); });
});
