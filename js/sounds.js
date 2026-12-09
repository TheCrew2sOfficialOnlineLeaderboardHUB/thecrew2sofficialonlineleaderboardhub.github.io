/* Menu sounds, like the game's menus.
   sounds/hover.mp3  – hovering over (or keyboard-focusing) a panel, menu item or button, and each panel
                       that passes while scrolling an events list
   sounds/select.mp3 – pressing / opening one (plays the moment the mouse button goes down)
   sounds/back.mp3   – leaving: BACK buttons, going up through the breadcrumbs, closing the menu or a
                       dialog (also with Esc), and the browser's own Back / Forward buttons
   sounds/nav1.mp3 / nav2.mp3 – plain site navigation (top bar, the menu's links, the Rankings filters),
                       one of the two picked at random each time. These buttons make no hover sound.
   sounds/blocked.mp3 – trying to move past 1st or 10th place with the arrow keys on a leaderboard
                       (js/race-page.js)
   Turned off with the "Sound effects" setting (HUB_SETTINGS.sfx). Browsers only allow sound after the
   visitor's first click, tap or key press on the page, so hovering before that stays silent.

   Opening another page: the page cuts to dark (css: html.hub-leaving) and waits while the select sound
   plays, fading it out just before the page changes. The next page doesn't play it again. Chrome, Edge
   and Opera have usually loaded that page already from the hover (speculation rules in each page's
   head), so it appears straight away. */
(function () {
  const VOLUME = { hover: 0.35, select: 0.45, back: 0.45, blocked: 0.28, nav1: 0.4, nav2: 0.4 };
  const HOVER = 'a[href], button, [role="button"], summary, select, .lb-row, .pf-tg';
  const SELECT = 'a[href], button, [role="button"], summary, .pf-tg';
  const SKIP = "p a, input, textarea, [data-nosound]";
  const BACK = '.dp-back, .back-btn, .crumbs a, .drawer-close, #menuClose, .close, .ac-cancel, [data-sound="back"]';
  const NAV = ".hn-nav a, .hn-brand, #menu .drawer-home, #menu .dz-head, #menu .dz-body a, #menu .drawer-more a, .rk-chips button, .rk-kinds button, [data-sound=\"nav\"]";
  const kindOf = el => el.matches(BACK) ? "back" : el.matches(NAV) ? "nav" : "select";
  const LEAVE_MS = 420;          // how long the dark cut lasts before the next page opens
  const FADE_MS = 120;           // the select sound fades out over the last part of that
  const NAV_LEAVE_MS = 640;      // the navigation sounds land their hit at about 0.52 s, so they wait a little longer

  const on = () => typeof HUB_SETTINGS === "undefined" || HUB_SETTINGS.get().sfx !== false;
  const AC = window.AudioContext || window.webkitAudioContext;

  let ctx = null;
  const buffers = {};
  function setup() {
    if (ctx || !AC) return;
    try { ctx = new AC({ latencyHint: "interactive" }); } catch (e) { return; }
    ["hover", "select", "back", "blocked", "nav1", "nav2"].forEach(name =>
      fetch("sounds/" + name + ".mp3").then(r => r.arrayBuffer())
        .then(b => new Promise((ok, no) => ctx.decodeAudioData(b, ok, no)))
        .then(buf => { buffers[name] = buf; }).catch(() => {}));
  }

  let lastHover = 0, selectGain = null, selectAt = -1e9, leaveMs = 420;
  function play(name) {
    if (name === "nav") name = Math.random() < 0.5 ? "nav1" : "nav2";
    if (!on() || !ctx || !buffers[name]) return;
    if (ctx.state === "suspended") {                     // first press on the page: start as soon as sound is allowed
      ctx.resume().then(() => { if (name !== "hover" && ctx.state === "running") play(name); }).catch(() => {});
      return;
    }
    if (ctx.state !== "running") return;
    const now = performance.now();
    if (name === "hover") { if (now - lastHover < 45) return; lastHover = now; }
    const src = ctx.createBufferSource(), gain = ctx.createGain();
    src.buffer = buffers[name];
    gain.gain.value = VOLUME[name];
    src.connect(gain).connect(ctx.destination);
    src.start();
    if (name !== "hover" && name !== "blocked") { selectGain = gain; selectAt = now; leaveMs = /^nav/.test(name) ? NAV_LEAVE_MS : LEAVE_MS; }   // the sound a page change waits for
  }
  function fadeSelect(ms) {
    if (!selectGain || !ctx) return;
    const g = selectGain.gain, t = ctx.currentTime;
    g.cancelScheduledValues(t); g.setValueAtTime(g.value, t); g.linearRampToValueAtTime(0, t + ms / 1000);
  }
  window.HUB_SOUNDS = { play };

  // Load straight away; the first press / tap / key unlocks playback
  setup();
  const unlock = () => { if (ctx && ctx.state === "suspended") ctx.resume().catch(() => {}); };
  ["pointerdown", "keydown", "touchstart"].forEach(t => addEventListener(t, unlock, { capture: true, passive: true }));
  const clearFlag = () => { try { sessionStorage.removeItem("hub-sfx-carry"); } catch (e) {} };   // (read by the head snippet for the fade-in)
  if (document.prerendering) document.addEventListener("prerenderingchange", clearFlag, { once: true }); else clearFlag();

  const usable = el => el && !el.disabled && el.getAttribute("aria-disabled") !== "true" && !el.matches(SKIP);

  /* ---------- hover ---------- */
  let current = null;
  document.addEventListener("pointerover", e => {
    if (e.pointerType === "touch") return;            // taps: just the select sound
    const el = e.target.closest(".lb-row") || e.target.closest(HOVER);   // a leaderboard row counts as one item
    if (el === current) return;
    current = el;
    if (usable(el) && !el.matches(NAV)) play("hover");       // site navigation buttons: no hover sound
  });
  document.addEventListener("pointerleave", () => { current = null; });
  document.addEventListener("focusin", e => {           // keyboard (Tab) moves
    const el = e.target.closest(HOVER);
    if (el && el !== current && usable(el) && !el.matches(NAV) && el.matches(":focus-visible")) { current = el; play("hover"); }
  });

  /* ---------- select: on press, so it's heard right away ---------- */
  let pressed = 0;
  document.addEventListener("pointerdown", e => {
    if (e.button !== 0) return;
    const el = e.target.closest(SELECT);
    if (usable(el)) { play(kindOf(el)); pressed = performance.now(); }
  }, true);
  document.addEventListener("click", e => {               // Enter / Space on the keyboard (no press before it)
    if (performance.now() - pressed < 1500) return;
    const el = e.target.closest(SELECT);
    if (usable(el)) play(kindOf(el));
  }, true);
  // Esc closes the menu or a dialog
  addEventListener("keydown", e => {
    if (e.key !== "Escape") return;
    const menu = document.getElementById("menu");
    if ((menu && menu.getAttribute("aria-hidden") === "false") || document.querySelector(".ac-modal")) play("back");
  }, true);
  // The browser's Back / Forward buttons (only heard where the browser allows sound on arrival)
  function arrivedBack() {
    if (!ctx || !on()) return;
    const until = performance.now() + 1200;               // too late after this: stay quiet rather than play out of nowhere
    const tryPlay = () => {
      if (performance.now() > until) return;
      if (!buffers.back) return setTimeout(tryPlay, 40);
      if (ctx.state === "running") return play("back");
      ctx.resume().then(() => { if (ctx.state === "running" && performance.now() <= until) play("back"); }).catch(() => {});
    };
    tryPlay();
  }
  const navEntry = performance.getEntriesByType && performance.getEntriesByType("navigation")[0];
  if (navEntry && navEntry.type === "back_forward" && !document.prerendering) arrivedBack();   // page loaded again
  addEventListener("pageshow", e => { if (e.persisted) arrivedBack(); });                    // page kept in memory

  /* ---------- opening another page ---------- */
  document.addEventListener("click", e => {
    const a = e.target.closest("a[href]");
    if (!a || e.defaultPrevented) return;
    if (e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    if ((a.target && a.target !== "_self") || a.hasAttribute("download") || a.matches("[data-nosound]")) return;
    const url = new URL(a.href, location.href);
    if (url.origin !== location.origin || !/^https?:$/.test(url.protocol)) return;
    if (url.pathname === location.pathname && url.search === location.search) return;   // jump on the same page
    e.preventDefault();
    try { sessionStorage.setItem("hub-sfx-carry", "1"); } catch (e2) {}               // next page: fade in from dark
    document.documentElement.classList.add("hub-leaving");
    const pressAge = Math.min(performance.now() - selectAt, leaveMs);                 // the sound began at the press
    const wait = Math.max(150, leaveMs - pressAge);
    setTimeout(() => fadeSelect(FADE_MS), Math.max(0, wait - FADE_MS));
    setTimeout(() => { location.href = url.href; }, wait);
  });
  // Coming back with the Back button can show this page exactly as it was left: take the dark cover off
  addEventListener("pageshow", () => document.documentElement.classList.remove("hub-leaving"));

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
