/* The hub logo waving like a flag in the wind, filling its whole box (no pole).
   The motion repeats exactly every LOOP seconds, so it also makes a seamless looping icon (GIF / Discord).
   Used on The Big Sheet tile: <canvas class="flag-canvas" data-src="images/checkered-2.jpg">. */
const FLAG = { LOOP: 2.4, COLS: 36, ROWS: 8, AMP: 0.045, WAVES: 1, OVERSCAN: 1.14 };
const _flagShade = document.createElement("canvas");   // smooth light/shadow layer (one pixel per grid point, stretched with smoothing)
const _flagSrc = new WeakMap();                         // the logo upscaled once, for smoother pieces
function drawFlag(ctx, img, W, H, t, grid, env) {   // grid: pieces (finer for the icon); env: 0 = flat logo, 1 = full wave
  const COLS = grid || FLAG.COLS, ROWS = grid || FLAG.ROWS;   // folds run across, so few pieces are needed top to bottom
  if (env === undefined) env = 1;
  const S = Math.max(W, H) * (1 + (FLAG.OVERSCAN - 1) * env);   // logo drawn a little bigger than the box so the waves never show an edge
  const x0 = (W - S) / 2, y0 = (H - S) / 2, cw = S / COLS, ch = S / ROWS, TAU = Math.PI * 2;
  let src = _flagSrc.get(img);
  if (!src) { src = document.createElement("canvas"); src.width = src.height = 1024; const g = src.getContext("2d"); g.imageSmoothingQuality = "high"; g.drawImage(img, 0, 0, 1024, 1024); _flagSrc.set(img, src); }
  const sw = 1024 / COLS, sh = 1024 / ROWS, n = COLS + 1, m = ROWS + 1;
  // work out every grid point's movement once per frame (not once per neighbouring piece)
  const DX = new Float32Array(n * m), DY = new Float32Array(n * m), SL = new Float32Array(n * m);
  for (let j = 0; j < m; j++) for (let i = 0; i < n; i++) {
    const u = i / COLS, v = j / ROWS, reach = 0.55 + 0.45 * u;   // the wind side moves a bit more
    const ph = TAU * (u * FLAG.WAVES - t / FLAG.LOOP) + v * 1.1, k = j * n + i;
    DX[k] = -0.022 * S * reach * (1 - Math.cos(ph)) * env;        // cloth pulls in as it folds
    DY[k] = (FLAG.AMP * S * reach * Math.sin(ph) + 0.012 * S * reach * Math.sin(2 * ph + 1.3)) * env;
    SL[k] = Math.cos(ph) * reach * env;                           // slope, for light and shadow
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
  if (typeof runWhenVisible === "function" && cv.dataset.hd) {
    const hd = new Image();
    hd.onload = () => { if (!flagGL(cv, hd)) canvasFlag(cv); };
    hd.onerror = () => canvasFlag(cv);
    hd.src = cv.dataset.hd;
    return;
  }
  canvasFlag(cv);
});
function canvasFlag(cv) {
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
}

/* ---------- Sharper, faster version on the graphics card (WebGL) ----------
   The logo is one smooth surface, bent by the same wave as above and lit by the folds,
   drawn at the screen's full sharpness. Falls back to the canvas version if WebGL isn't available. */
function flagGL(cv, src) {
  const gl = cv.getContext("webgl", { premultipliedAlpha: false, antialias: true });
  if (!gl) return false;
  const VS = `attribute vec2 uv; uniform float t, loop, amp, waves; uniform vec2 box; uniform float S;
    varying vec2 vUv; varying float vSl;
    void main() {
      float reach = 0.55 + 0.45 * uv.x, TAU = 6.2831853;
      float ph = TAU * (uv.x * waves - t / loop) + uv.y * 1.1;
      float dx = -0.022 * S * reach * (1.0 - cos(ph));
      float dy = amp * S * reach * sin(ph) + 0.012 * S * reach * sin(2.0 * ph + 1.3);
      vec2 p = (box - vec2(S)) * 0.5 + uv * S + vec2(dx, dy);
      vUv = uv; vSl = cos(ph) * reach;
      gl_Position = vec4(p.x / box.x * 2.0 - 1.0, 1.0 - p.y / box.y * 2.0, 0.0, 1.0);
    }`;
  const FS = `precision mediump float; uniform sampler2D tex; varying vec2 vUv; varying float vSl;
    void main() {
      vec3 c = texture2D(tex, vUv).rgb;
      c = vSl > 0.0 ? mix(c, vec3(1.0), vSl * 0.16) : mix(c, vec3(0.0), -vSl * 0.32);
      gl_FragColor = vec4(c, 1.0);
    }`;
  const sh = (type, code) => { const s = gl.createShader(type); gl.shaderSource(s, code); gl.compileShader(s); return gl.getShaderParameter(s, gl.COMPILE_STATUS) ? s : null; };
  const vs = sh(gl.VERTEX_SHADER, VS), fs = sh(gl.FRAGMENT_SHADER, FS);
  if (!vs || !fs) return false;
  const prog = gl.createProgram(); gl.attachShader(prog, vs); gl.attachShader(prog, fs); gl.linkProgram(prog);
  if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) return false;
  gl.useProgram(prog);
  const N = 64, uv = [], idx = [];                    // 64 x 64 smooth mesh (trivial for a graphics card)
  for (let j = 0; j <= N; j++) for (let i = 0; i <= N; i++) uv.push(i / N, j / N);
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const a = j * (N + 1) + i, b = a + 1, c = a + N + 1, d = c + 1; idx.push(a, b, c, b, d, c); }
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(uv), gl.STATIC_DRAW);
  const loc = gl.getAttribLocation(prog, "uv"); gl.enableVertexAttribArray(loc); gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint16Array(idx), gl.STATIC_DRAW);
  const tex = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, tex);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, src);
  const U = n => gl.getUniformLocation(prog, n);
  gl.uniform1f(U("loop"), FLAG.LOOP); gl.uniform1f(U("amp"), FLAG.AMP); gl.uniform1f(U("waves"), FLAG.WAVES);
  let W = 0, H = 0;
  function size() {
    const dpr = Math.min(devicePixelRatio || 1, 2), box = cv.parentElement;
    W = box.clientWidth; H = box.clientHeight;
    cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr); cv.style.width = W + "px"; cv.style.height = H + "px";
    gl.viewport(0, 0, cv.width, cv.height);
    gl.uniform2f(U("box"), W, H); gl.uniform1f(U("S"), Math.max(W, H) * FLAG.OVERSCAN);
  }
  function frame(ms) { gl.uniform1f(U("t"), ms / 1000); gl.drawElements(gl.TRIANGLES, idx.length, gl.UNSIGNED_SHORT, 0); }
  size(); frame(performance.now());
  const still = matchMedia("(prefers-reduced-motion: reduce)").matches;
  if (!still) runWhenVisible(cv.parentElement, 30, frame);
  let rt; addEventListener("resize", () => { clearTimeout(rt); rt = setTimeout(() => { size(); frame(performance.now()); }, 150); });
  return true;
}
