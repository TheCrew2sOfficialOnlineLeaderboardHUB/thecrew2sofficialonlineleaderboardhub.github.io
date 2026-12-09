/* Menu sounds, like the game's menus.
   sounds/hover.mp3  – hovering over (or keyboard-focusing) a panel, menu item or button, and each panel
                       that passes while scrolling an events list
   sounds/select.mp3 – clicking / opening one
   Turned off with the "Sound effects" setting (HUB_SETTINGS.sfx). Browsers only allow sound after the
   visitor's first click, tap or key press on the page, so hovering before that stays silent. */
(function () {
  const VOLUME = { hover: 0.35, select: 0.45 };
  const HOVER = 'a[href], button, [role="button"], summary, select, .lb-row, .pf-tg';
  const SELECT = 'a[href], button, [role="button"], summary, .pf-tg';
  const SKIP = "p a, input, textarea, [data-nosound]";

  const on = () => typeof HUB_SETTINGS === "undefined" || HUB_SETTINGS.get().sfx !== false;
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return;

  let ctx = null;
  const buffers = {};
  function setup() {
    if (ctx) return;
    try { ctx = new AC(); } catch (e) { return; }
    ["hover", "select"].forEach(name =>
      fetch("sounds/" + name + ".mp3").then(r => r.arrayBuffer())
        .then(b => new Promise((ok, no) => ctx.decodeAudioData(b, ok, no)))
        .then(buf => { buffers[name] = buf; }).catch(() => {}));
  }

  let lastHover = 0;
  function play(name, offset = 0) {
    if (!on() || !ctx || !buffers[name]) return;
    if (ctx.state === "suspended") ctx.resume().catch(() => {});
    if (ctx.state !== "running") return;
    const now = performance.now();
    if (name === "hover") { if (now - lastHover < 45) return; lastHover = now; }
    const src = ctx.createBufferSource(), gain = ctx.createGain();
    src.buffer = buffers[name];
    if (offset > 0) {                                   // picking up mid-sound: fade in quickly so it doesn't click
      gain.gain.setValueAtTime(0, ctx.currentTime);
      gain.gain.linearRampToValueAtTime(VOLUME[name], ctx.currentTime + 0.03);
    } else gain.gain.value = VOLUME[name];
    src.connect(gain).connect(ctx.destination);
    src.start(0, offset);
  }

  /* The select sound is longer than a page change. When a link opens another page, the old page notes
     when the sound started and the new page plays the rest of it from the same moment.
     (Works in Chrome, Edge and Opera, which let a site keep playing sound after a click on the page
     before. Other browsers just stop at the page change.) */
  const CARRY = "hub-sfx-carry";
  function carryOver() {
    let t = 0;
    try { t = +sessionStorage.getItem(CARRY) || 0; sessionStorage.removeItem(CARRY); } catch (e) {}
    if (!t || !on() || !ctx) return;
    const tries = Date.now() + 1500;
    (function attempt() {
      const buf = buffers.select, offset = (Date.now() - t) / 1000;
      if (!buf || offset >= buf.duration - 0.05 || Date.now() > tries) { if (!buf && Date.now() <= tries) setTimeout(attempt, 30); return; }
      if (ctx.state !== "running") { ctx.resume().then(() => { if (ctx.state === "running") play("select", (Date.now() - t) / 1000); }).catch(() => {}); return; }
      play("select", offset);
    })();
  }
  window.HUB_SOUNDS = { play };

  // Load straight away; the first click / tap / key unlocks playback
  setup();
  carryOver();
  const unlock = () => { if (ctx && ctx.state === "suspended") ctx.resume().catch(() => {}); };
  ["pointerdown", "keydown", "touchstart"].forEach(t => addEventListener(t, unlock, { capture: true, passive: true }));

  const usable = el => el && !el.disabled && el.getAttribute("aria-disabled") !== "true" && !el.matches(SKIP);

  /* ---------- hover ---------- */
  let current = null;
  document.addEventListener("pointerover", e => {
    if (e.pointerType === "touch") return;            // taps: just the select sound
    const el = e.target.closest(".lb-row") || e.target.closest(HOVER);   // a leaderboard row counts as one item
    if (el === current) return;
    current = el;
    if (usable(el)) play("hover");
  });
  document.addEventListener("pointerleave", () => { current = null; });
  document.addEventListener("focusin", e => {           // keyboard (Tab) moves
    const el = e.target.closest(HOVER);
    if (el && el !== current && usable(el) && el.matches(":focus-visible")) { current = el; play("hover"); }
  });

  /* ---------- select ---------- */
  document.addEventListener("click", e => {
    const el = e.target.closest(SELECT);
    if (usable(el)) play("select");
  }, true);

  // Same-tab links to another page wait a moment so the sound is heard before the page changes
  document.addEventListener("click", e => {
    const a = e.target.closest("a[href]");
    if (!a || e.defaultPrevented || !on() || !ctx || ctx.state !== "running" || !buffers.select) return;
    if (e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    if ((a.target && a.target !== "_self") || a.hasAttribute("download") || !usable(a)) return;
    const url = new URL(a.href, location.href);
    if (url.origin !== location.origin) return;
    if (url.pathname === location.pathname && url.search === location.search && url.hash) return;   // jump on the same page
    e.preventDefault();
    try { sessionStorage.setItem(CARRY, String(Date.now())); } catch (e2) {}
    setTimeout(() => { location.href = url.href; }, 160);
  });

  /* ---------- scrolling an events list: one tick per panel ---------- */
  function watchScroller(vp) {
    let last = null;
    vp.addEventListener("scroll", () => {
      const tile = vp.querySelector(".race-tile");
      if (!tile) return;
      const step = tile.getBoundingClientRect().width + (parseFloat(getComputedStyle(tile.parentElement).columnGap) || 0);
      const i = Math.round(vp.scrollLeft / (step || 1));
      if (last !== null && i !== last) play("hover");
      last = i;
    }, { passive: true });
  }
  const startScrollers = () => document.querySelectorAll("#raceViewport, [data-sfx-scroll]").forEach(watchScroller);
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", startScrollers); else startScrollers();
})();
