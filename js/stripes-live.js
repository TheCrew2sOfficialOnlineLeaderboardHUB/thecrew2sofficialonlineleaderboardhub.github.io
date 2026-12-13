/* Moving, glowing speed stripes (like the game's menus).
   liveStripes(canvas, options) fills the canvas's parent box. Still image if the visitor prefers reduced motion.
   Used for the homepage background (#liveStripes) and the Live Xtrem tile (.xt-canvas). */
/* Runs draw(t) on animation frames, but only while `el` is on screen and the tab is visible,
   and no more often than `fps` times a second. Saves a lot of work on slower computers and phones. */
function runWhenVisible(el, fps, draw) {
  if (window.HUB_STILL) { requestAnimationFrame(t => draw(t)); return; }   // animations off in account settings: one still frame
  let onScreen = true, raf = 0, last = 0;
  const step = 1000 / fps;
  function loop(t) {
    raf = 0;
    if (!onScreen || document.hidden) return;
    if (t - last >= step - 1) { last = t; draw(t); }
    raf = requestAnimationFrame(loop);
  }
  const start = () => { if (!raf && onScreen && !document.hidden) raf = requestAnimationFrame(loop); };
  if ("IntersectionObserver" in window)
    new IntersectionObserver(es => { onScreen = es[0].isIntersecting; start(); }, { rootMargin: "100px" }).observe(el);
  document.addEventListener("visibilitychange", start);
  start();
}

function liveStripes(cv, o) {
  o = Object.assign({
    colors: ["#ffcf1a", "#fb841d", "#fd2375", "#29cbf2"], white: 0.12,   // share of white stripes
    angle: 45,                // degrees above horizontal the stripes point (45 = diagonal, 12 = almost flat)
    speed: [0.3, 1.2],        // pixels per frame, min and max (raise to speed up)
    len: [180, 700], density: 30000, glow: 14, alpha: 0.38, pulse: 0.22, seed: 20251205,
    onPass: null, passX: () => null   // optional: called when a stripe's tip crosses x = passX()
  }, o);
  const box = cv.parentElement, ctx = cv.getContext("2d");
  const still = o.still || matchMedia("(prefers-reduced-motion: reduce)").matches;
  const rad = o.angle * Math.PI / 180, ux = Math.cos(rad), uy = -Math.sin(rad);
  let W = 0, H = 0, lines = [], seed = o.seed;
  const rand = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  function make(anywhere) {
    const len = o.len[0] + rand() * (o.len[1] - o.len[0]);
    return {
      x: anywhere ? rand() * (W + H) - H * 0.4 : -len * ux - rand() * 300,
      y: anywhere ? rand() * (H + 300) : H * (0.1 + rand() * (o.angle > 30 ? 1.2 : 0.9)) + (o.angle > 30 ? 0 : 0),
      len, w: rand() < 0.3 ? 6 : rand() < 0.6 ? 4 : 2.5,
      c: rand() < o.white ? "#ffffff" : o.colors[Math.floor(rand() * o.colors.length)],
      v: o.speed[0] + rand() * (o.speed[1] - o.speed[0]), ph: rand() * Math.PI * 2, pair: rand() < 0.35
    };
  }
  function size() {
    const dpr = Math.min(devicePixelRatio || 1, 1.5);
    W = box.clientWidth; H = box.clientHeight;
    cv.width = W * dpr; cv.height = H * dpr; cv.style.width = W + "px"; cv.style.height = H + "px";
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    seed = o.seed;
    lines = Array.from({ length: Math.max(6, Math.round((W * H) / o.density)) }, () => make(true));
  }
  function stroke(x, y, len, w, c, a) {     // glow = a wide faint line under the solid one (much cheaper than canvas shadows)
    const x2 = x + len * ux, y2 = y + len * uy;
    ctx.strokeStyle = c;
    if (o.glow) { ctx.globalAlpha = a * 0.22; ctx.lineWidth = w + o.glow; ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x2, y2); ctx.stroke(); }
    ctx.globalAlpha = a; ctx.lineWidth = w; ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x2, y2); ctx.stroke();
  }
  let prevT = 0;
  function frame(t) {
    const k = prevT ? Math.min((t - prevT) / 16.7, 4) : 1; prevT = t;   // keeps the speed the same at any frame rate
    ctx.clearRect(0, 0, W, H);
    const px = o.onPass ? o.passX() : null;
    for (const l of lines) {
      const tipBefore = l.x + l.len * ux;
      if (!still) { l.x += l.v * k * ux; l.y += l.v * k * uy; }
      if (px !== null && tipBefore < px && l.x + l.len * ux >= px) o.onPass(l);
      const a = (l.c === "#ffffff" ? o.alpha * 0.6 : o.alpha) + o.pulse * Math.sin(t / 1400 + l.ph);
      stroke(l.x, l.y, l.len, l.w, l.c, a);
      if (l.pair) stroke(l.x + 26, l.y, l.len * 0.8, l.w * 0.6, "#ffffff", a * 0.6);
      if (l.x > W + 50 || l.y + l.len * uy > H + 400 || l.y + l.len * uy < -l.len) Object.assign(l, make(false));
    }
    ctx.globalAlpha = 1;
  }
  size();
  if (still) frame(0); else runWhenVisible(box, o.fps || 30, frame);
  let rt; const later = () => { clearTimeout(rt); rt = setTimeout(() => { size(); if (still) frame(0); }, 150); };
  addEventListener("resize", later);
  if (o.fit && "ResizeObserver" in window) { let lastH = box.clientHeight; new ResizeObserver(() => { if (Math.abs(box.clientHeight - lastH) > 40) { lastH = box.clientHeight; later(); } }).observe(box); }   // follow the page as it grows
}

/* homepage background */
const bgCanvas = document.getElementById("liveStripes");
if (bgCanvas && bgCanvas.dataset.wait) {
  /* profile and hit list pages: wait for the player's background choice (js/players.js applyBg sets data-bg-mode on <main>):
     "still" = Default, "moving" = Default 2, "off" = a discipline look or their own picture */
  const main = bgCanvas.closest("main");
  window.HUB_BG_STRIPES = () => {
    if (!document.body.contains(bgCanvas) || bgCanvas.dataset.on) return;
    const mode = main && main.dataset.bgMode;
    if (!mode || mode === "off") return;
    bgCanvas.dataset.on = mode;
    liveStripes(bgCanvas, { still: mode !== "moving", fit: true });
  };
  window.HUB_BG_STRIPES();
  setTimeout(() => { if (main && !main.dataset.bgMode) { main.dataset.bgMode = "still"; window.HUB_BG_STRIPES(); } }, 6000);   // profile never loaded
} else if (bgCanvas) liveStripes(bgCanvas, {});

/* Live Xtrem tile: the original artwork rebuilt in layers. Flat grey, then the artwork's own stripes
   (same lanes, colours and thickness as images/live-xtrem.jpg) moving along their lanes, then the logo on top.
   At the start every stripe sits exactly where it is in the original picture. The logo shakes as stripes pass under it.
   Coordinates are in the original 367 x 411 picture. */
const XT = { w: 367, h: 360, logo: [78, 49, 307, 181] };
const XT_LINES = [
  // [x1, y1, x2, y2, colour, thickness, style, speed]   style: "thin" | "cut" (flat ends) | "dot" (round end with ring)
  [33, 42, 75, 2, "#e9e9e9", 2.2, "thin", 1.0],
  [172, 34, 205, 2, "#e9e9e9", 2.2, "thin", 1.3],
  [332, 119, 370, 82, "#e9e9e9", 2.2, "thin", 0.9],
  [335, 320, 370, 287, "#e9e9e9", 2.2, "thin", 1.1],
  [5, 227, 66, 166, "#ff1f5a", 11, "cut", 0.8],
  [146, 239, 185, 201, "#ff7a1a", 11, "cut", 1.15],
  [259, 316, 372, 202, "#17c3f2", 10, "dot", 0.7],
  [322, 358, 367, 316, "#ffd21a", 11, "cut", 0.95],
];
document.querySelectorAll(".xt").forEach(tile => {
  const cv = tile.querySelector(".xt-canvas"), logo = tile.querySelector(".xt-title"), ctx = cv.getContext("2d");
  const still = o.still || matchMedia("(prefers-reduced-motion: reduce)").matches;
  let W, H, s, ox, oy, D;
  const lanes = XT_LINES.map(([x1, y1, x2, y2, c, w, st, v]) => {
    // stripes that touch the picture's edge carry on past it, so they still reach the tile's edge
    const L0 = Math.hypot(x2 - x1, y2 - y1), dx = (x2 - x1) / L0, dy = (y2 - y1) / L0;
    if (x1 <= 8) { x1 -= dx * 60; y1 -= dy * 60; }
    if (x2 >= 365) { x2 += dx * 60; y2 += dy * 60; }
    const len = Math.hypot(x2 - x1, y2 - y1);
    return { x1, y1, ux: (x2 - x1) / len, uy: (y2 - y1) / len, len, c, w, st, v, prevTip: null };
  });
  function size() {
    const dpr = Math.min(devicePixelRatio || 1, 2);
    W = tile.clientWidth; H = tile.clientHeight;
    cv.width = W * dpr; cv.height = H * dpr; cv.style.width = W + "px"; cv.style.height = H + "px";
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    s = Math.min(W / XT.w, H / XT.h); ox = (W - XT.w * s) / 2; oy = 0;   // fit the artwork, centred
    D = Math.hypot(W, H) / s + 60;
    const [lx1, ly1, lx2, ly2] = XT.logo;                                 // put the logo where it is in the artwork
    const lw = (lx2 - lx1) * s, lh = (ly2 - ly1) * s;                      // logo: artwork size, centred in the tile
    Object.assign(logo.style, { left: (W - lw) / 2 + "px", top: (H - lh) / 2 - 10 + "px", width: lw + "px", marginLeft: 0 });
  }
  function draw(l, p) {
    const ax = ox + (l.x1 + l.ux * p) * s, ay = oy + (l.y1 + l.uy * p) * s;
    const bx = ax + l.ux * l.len * s, by = ay + l.uy * l.len * s, w = l.w * s;
    ctx.fillStyle = ctx.strokeStyle = l.c;
    const a0 = ctx.globalAlpha;                 // glow: a wider faint copy first
    ctx.globalAlpha = a0 * 0.25; ctx.lineWidth = w + 10 * s; ctx.lineCap = "round";
    ctx.beginPath(); ctx.moveTo(ax, ay); ctx.lineTo(bx, by); ctx.stroke(); ctx.globalAlpha = a0;
    if (l.st === "cut") {                       // flat (horizontal) ends, like the artwork
      const hw = w / Math.abs(l.uy) / 2;
      ctx.beginPath(); ctx.moveTo(ax - hw, ay); ctx.lineTo(ax + hw, ay); ctx.lineTo(bx + hw, by); ctx.lineTo(bx - hw, by); ctx.closePath(); ctx.fill();
    } else {
      ctx.lineWidth = w; ctx.lineCap = l.st === "dot" ? "round" : "butt";
      ctx.beginPath(); ctx.moveTo(ax, ay); ctx.lineTo(bx, by); ctx.stroke();
      if (l.st === "dot") { ctx.lineWidth = 2 * s; ctx.strokeStyle = "#ffffff"; ctx.fillStyle = "#2a2b2f";
        ctx.beginPath(); ctx.arc(ax, ay, w * 0.42, 0, Math.PI * 2); ctx.fill(); ctx.stroke(); }
    }
    return [bx, by];
  }
  /* Cycle: a wave of stripes races through (4x speed) -> the logo shakes while stripes are passing under it
     -> the stripes are gone, shaking stops -> pause 2-3 s -> repeat. */
  const SPEED = 16, PAUSE = [1000, 1000], COPIES = 4;   // COPIES: stripes per artwork lane in each wave
  let phase = "wave", waveStart = null, pauseUntil = 0, wave = [], lastPass = -1e9;
  function laneRange(l) {                        // how far along its lane a stripe travels to fully cross the tile
    const corners = [[0, 0], [W, 0], [0, H], [W, H]].map(([x, y]) => ((x - ox) / s - l.x1) * l.ux + ((y - oy) / s - l.y1) * l.uy);
    return [Math.min(...corners) - l.len - 4, Math.max(...corners) + 4];
  }
  function newWave(t) {                          // each artwork lane sends several stripes, slightly spread out sideways
    waveStart = t; wave = [];
    for (const l of lanes) for (let k = 0; k < COPIES; k++) {
      const off = k === 0 ? 0 : (Math.random() - 0.5) * 60, c = Object.assign({}, l);
      c.x1 = l.x1 - l.uy * off; c.y1 = l.y1 + l.ux * off;
      c.delay = k === 0 ? Math.random() * 150 : Math.random() * 900;
      c.v = l.v * (0.8 + Math.random() * 0.5);
      [c.p0, c.p1] = laneRange(c); wave.push(c);
    }
  }
  function hitsLogo(ax, ay, bx, by, x1, y1, x2, y2) {   // does the stripe's segment cross the logo box?
    for (let k = 0; k <= 12; k++) { const x = ax + (bx - ax) * k / 12, y = ay + (by - ay) * k / 12; if (x > x1 && x < x2 && y > y1 && y < y2) return true; }
    return false;
  }
  function frame(t) {
    ctx.clearRect(0, 0, W, H);
    if (still) { ctx.globalAlpha = 1; lanes.forEach(l => draw(l, 0)); return; }
    let passing = false;
    if (phase === "pause" && t >= pauseUntil) { phase = "wave"; waveStart = null; }
    if (phase === "wave") {
      if (waveStart === null) newWave(t);
      const lx1 = logo.offsetLeft, ly1 = logo.offsetTop, lx2 = lx1 + logo.offsetWidth, ly2 = ly1 + logo.offsetHeight;
      let alive = 0;
      for (const l of wave) {
        const el = Math.max(0, t - waveStart - l.delay) / 16.7;
        const p = l.p0 + el * l.v * SPEED;
        if (p > l.p1) continue;
        alive++;
        ctx.globalAlpha = 0.9;
        const ax = ox + (l.x1 + l.ux * p) * s, ay = oy + (l.y1 + l.uy * p) * s;
        const [bx, by] = draw(l, p);
        if (l.w > 5 && hitsLogo(ax, ay, bx, by, lx1, ly1, lx2, ly2)) passing = true;
      }
      if (!alive) { phase = "pause"; pauseUntil = t + PAUSE[0] + Math.random() * (PAUSE[1] - PAUSE[0]); }
    }
    ctx.globalAlpha = 1;
    if (passing) lastPass = t;
    logo.classList.toggle("shaking", t - lastPass < 250);   // keep rumbling through short gaps between stripes
  }
  size();
  if (still) frame(0); else runWhenVisible(tile, 30, frame);
  let rt; const later = () => { clearTimeout(rt); rt = setTimeout(() => { size(); if (still) frame(0); }, 150); };
  addEventListener("resize", later);
  if (o.fit && "ResizeObserver" in window) { let lastH = box.clientHeight; new ResizeObserver(() => { if (Math.abs(box.clientHeight - lastH) > 40) { lastH = box.clientHeight; later(); } }).observe(box); }   // follow the page as it grows
});
