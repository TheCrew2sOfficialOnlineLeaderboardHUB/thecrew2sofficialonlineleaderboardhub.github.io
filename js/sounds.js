/* Menu sounds, like the game's menus. Only on the homepage panels, discipline / event tiles, leaderboard
   rows, the top bar and the menu (see PANELS / ROWS / NAV below); everything else is silent.
   sounds/hover.mp3   – hovering over (or keyboard-focusing) a panel or leaderboard row, and each panel
                        that passes while scrolling an events list
   sounds/select.mp3  – pressing / opening a panel (plays the moment the mouse button goes down)
   sounds/nav1.mp3 / nav2.mp3 – the top bar and the menu's links, one of the two picked at random each time
   sounds/blocked.mp3 – trying to move past 1st or last place with the arrow keys on a leaderboard
                        (js/race-page.js)
   sounds/back.mp3    – the ← BACK buttons
   Turned off with the "Sound effects" setting (HUB_SETTINGS.sfx). Browsers only allow sound after the
   visitor's first click, tap or key press on the page, so hovering before that stays silent.

   Opening another page: the page cuts to dark (css: html.hub-leaving) and waits while the select sound
   plays, fading it out just before the page changes. The next page doesn't play it again. Chrome, Edge
   and Opera have usually loaded that page already from the hover (speculation rules in each page's
   head), so it appears straight away. */
(function () {
  const VOLUME = { hover: 0.35, select: 0.45, back: 0.45, blocked: 0.28, nav1: 0.4, nav2: 0.4 };
  /* Sounds only on these (everything else on the site is silent):
     PANELS – homepage panels, discipline / event / boss tiles, the other-sheets tiles: hover sound + select sound
     ROWS   – leaderboard rows: hover sound (and the arrow keys / "blocked" sound in race-page.js)
     NAV    – the top bar and the menu's links: one of the two navigation sounds when clicked, no hover sound */
  const PANELS = ".d-card, .bslot, .blab, .d-tile, .d-sheet, .tile, .race-tile, .sheet-tile:not(.empty), [data-sound=\"panel\"]";
  const ROWS = ".lb-row";
  const NAV = ".hn-nav a, .hn-brand, #menu .drawer-home, #menu .dz-head, #menu .dz-body a, #menu .drawer-more a, [data-sound=\"nav\"]";
  const BACK = ".dp-back, .back-btn, [data-sound=\"back\"]";        // ← BACK buttons: the exit sound
  const HOVER = PANELS + ", " + ROWS;
  const SELECT = PANELS + ", " + NAV + ", " + BACK;
  const SKIP = "[data-nosound]";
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
    // js/softnav.js swaps the page in without unloading the tab, so the sound plays on to the end
    if (window.HUB_SOFTNAV) { window.HUB_SOFTNAV.go(url.href); return; }
    try { sessionStorage.setItem("hub-sfx-carry", "1"); } catch (e2) {}               // (fallback) next page: fade in from dark
    document.documentElement.classList.add("hub-leaving");
    const pressAge = Math.min(performance.now() - selectAt, leaveMs);                 // the sound began at the press
    const wait = Math.max(150, leaveMs - pressAge);
    setTimeout(() => fadeSelect(FADE_MS), Math.max(0, wait - FADE_MS));
    setTimeout(() => { location.href = url.href; }, wait);
  });
  // While the page is changing, ignore other clicks and Enter / Space (css: html.hub-leaving body)
  const busy = e => { const c = document.documentElement.classList; if (c.contains("hub-leaving") || c.contains("hub-loading")) { e.preventDefault(); e.stopImmediatePropagation(); } };
  ["pointerdown", "click", "auxclick"].forEach(t => addEventListener(t, busy, true));
  addEventListener("keydown", e => { if (e.key === "Enter" || e.key === " ") busy(e); }, true);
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
  document.addEventListener("hub:page", () => { current = null; startScrollers(); });   // a new page was swapped in (js/softnav.js)
})();
