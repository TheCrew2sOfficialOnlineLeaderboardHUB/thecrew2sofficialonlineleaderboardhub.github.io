/* Builds the horizontal race box on an events page (the page's <body data-discipline="...">)
   and drives its scroll bar. */
(function () {
  const viewport = document.getElementById("raceViewport");
  const track = document.getElementById("raceTrack");
  const bar = document.getElementById("raceBar");
  const thumb = document.getElementById("raceThumb");
  const prev = document.getElementById("racePrev");
  const next = document.getElementById("raceNext");
  if (!viewport || typeof RACES === "undefined") return;
  const discipline = document.body.dataset.discipline || "street-race";
  const D = DISCIPLINES[discipline];
  const list = RACES.filter(r => r.discipline === discipline);

  /* ---------- race tiles ---------- */
  const label = r => String(r.sheetEvent || r.name).replace(/"/g, "&quot;");
  track.innerHTML = list.map((r, i) =>
    `<a class="race-tile${r.image !== D.placeholder ? " rec-card" : ""}" href="race.html?race=${encodeURIComponent(r.slug)}" title="${label(r)}">
       <img src="${r.image}" alt="${label(r)}" loading="${i < 8 ? "eager" : "lazy"}" draggable="false">
       ${r.image === D.placeholder ? `<span class="race-num">${i + 1}</span>` : ""}
     </a>`).join("");

  /* ---------- world records on the event panels (live from The Big Sheet) ---------- */
  if (typeof SHEET_SYNC !== "undefined") {
    const tiles = track.querySelectorAll(".race-tile");
    list.forEach((r, i) => {
      if (r.image === D.placeholder || !r.sheetEvent) return;
      SHEET_SYNC.getRecord(D.section, r.sheetEvent, D.tab || "Events").then(rec => {
        let t = rec && rec.time ? String(rec.time) : "";
        const u = typeof HUB_SETTINGS !== "undefined" && rec ? HUB_SETTINGS.panel(rec.time, rec.time2, D.format) : null;   // speedtraps / escapes: chosen units
        if (u !== null) t = u;
        else t = t.split("|")[0].replace(/\s*\([^)]*\)/g, "").replace(/PTS?$/i, "PTS").replace(/^(\d):(\d\d\.\d+)$/, "0$1:$2").trim();
        if (!t) return;
        if (u === null && /^[\d.,]+$/.test(t)) t += D.format === "mph" ? "MPH" : D.format === "yd" ? "yd" : "PTS";   // game shows 447.3MPH / 48036yd / 54,021PTS (a plain number elsewhere is points)
        const span = document.createElement("span");
        span.className = "rec-text" + (t.length > 17 ? " longest" : t.length > 15 ? " longer" : t.length > 12 ? " long" : "");
        span.textContent = t;
        tiles[i].appendChild(span);
      }).catch(() => {});
    });
  }

  /* ---------- phones: swipe through the panels, or see them all in a grid (css/mobile.css) ---------- */
  const box = viewport.closest(".race-box");
  if (box && !box.querySelector(".ev-view")) {
    const VIEW_KEY = "hub-event-view";
    // how long the box is on PC, for everyone (kept in this browser): the panels stay the same size, a longer box shows more of them
    const SIZES = [["n", "Normal", "The usual length"], ["w", "Wide", "Longer: more events in view"], ["f", "Full", "The whole width of the window"]];
    // saved with your settings: on your account when you're signed in (every device), otherwise in this browser
    const HS = typeof HUB_SETTINGS !== "undefined" ? HUB_SETTINGS : null;
    let size = HS ? HS.get().boxLen || "n" : "n";
    let view = "swipe";
    try { view = localStorage.getItem(VIEW_KEY) === "grid" ? "grid" : "swipe"; } catch (e) {}
    const sw = document.createElement("div");
    sw.className = "ev-view"; sw.setAttribute("role", "group"); sw.setAttribute("aria-label", "How to show the events");
    sw.innerHTML = `<span class="ev-count">${list.length} ${list.length === 1 ? "event" : "events"}</span>
      <span class="ev-size" role="group" aria-label="Box length"><b>Box</b>${SIZES.map(([k, l, t]) => `<button type="button" data-s="${k}" title="${t}">${l}</button>`).join("")}</span>
      <button type="button" class="ev-mode" data-v="swipe" title="Swipe" aria-label="Swipe"><svg viewBox="0 0 24 24" aria-hidden="true"><rect x="7" y="4" width="10" height="16" rx="1"/><path d="M3 7v10M21 7v10"/></svg><span class="ev-l">Swipe</span></button>
      <button type="button" class="ev-mode" data-v="grid" title="Grid" aria-label="Grid"><svg viewBox="0 0 24 24" aria-hidden="true"><rect x="4" y="4" width="7" height="7"/><rect x="13" y="4" width="7" height="7"/><rect x="4" y="13" width="7" height="7"/><rect x="13" y="13" width="7" height="7"/></svg><span class="ev-l">Grid</span></button>`;
    box.parentNode.insertBefore(sw, box);
    const setView = v => {
      view = v; box.classList.toggle("ev-grid", v === "grid");
      sw.querySelectorAll(".ev-mode").forEach(b => b.setAttribute("aria-pressed", b.dataset.v === v));
      try { localStorage.setItem(VIEW_KEY, v); } catch (e) {}
      requestAnimationFrame(() => typeof update === "function" && update());
    };
    const setSize = k => {
      // keep the same panel at the left edge when the size changes
      const first = [...track.children].find(t => t.offsetLeft + t.offsetWidth > viewport.scrollLeft);
      const frac = first ? (viewport.scrollLeft - first.offsetLeft) / first.offsetWidth : 0;
      size = k; box.dataset.size = k; sw.dataset.size = k;
      fit();
      sw.querySelectorAll("[data-s]").forEach(b => b.setAttribute("aria-pressed", b.dataset.s === k));
      if (HS && HS.get().boxLen !== k) {
        HS.set({ ...HS.get(), boxLen: k });
        saveToAccount();
      }
      if (first) { viewport.classList.add("no-smooth"); viewport.scrollLeft = first.offsetLeft + frac * first.offsetWidth; viewport.classList.remove("no-smooth"); }
      requestAnimationFrame(() => typeof update === "function" && update());
    };
    sw.addEventListener("click", e => {
      const b = e.target.closest("button");
      if (!b) return;
      if (b.dataset.s) { if (b.dataset.s !== size) setSize(b.dataset.s); }
      else if (b.dataset.v !== view) setView(b.dataset.v);
    });
    /* PC: the box is trimmed to a whole number of panels, so none is cut off at the right edge */
    function fit() {
      [box, sw].forEach(x => { x.style.width = x.style.marginLeft = x.style.marginRight = ""; });
      track.style.paddingRight = "";
      box.style.removeProperty("--rt-max");
      if (innerWidth <= 900 || !track.firstElementChild) return;
      // the whole box fits in the window when the page opens: on short windows the panels get a little smaller
      // (never below 170px wide), so the mouse wheel scrolls the panels instead of the page
      const tH = track.firstElementChild.getBoundingClientRect().height;
      const room = innerHeight - (box.getBoundingClientRect().top + scrollY) - (box.offsetHeight - tH) - 16;
      if (tH > 0 && room < tH) box.style.setProperty("--rt-max", Math.max(170, room * 236 / 555) + "px");
      const pcs = getComputedStyle(box.parentElement);
      const B = box.getBoundingClientRect().width, P = box.parentElement.clientWidth - parseFloat(pcs.paddingLeft) - parseFloat(pcs.paddingRight);
      const chrome = B - viewport.clientWidth;
      const first = track.firstElementChild.getBoundingClientRect();
      const lead = Math.max(0, first.left + viewport.scrollLeft - viewport.getBoundingClientRect().left);   // room before the first panel (kept on both sides)
      const t = first.width, g = parseFloat(getComputedStyle(track).columnGap) || 0;
      const n = Math.max(1, Math.floor((viewport.clientWidth - 2 * lead + g + 0.5) / (t + g)));
      const w = Math.ceil(n * t + (n - 1) * g + 2 * lead + chrome);
      if (w < B - 1) [box, sw].forEach(x => { x.style.width = w + "px"; x.style.marginLeft = x.style.marginRight = (P - w) / 2 + "px"; });
      // the end of the list also stops on a panel's edge (a little empty space after the last one instead of a cut panel)
      const max = viewport.scrollWidth - viewport.clientWidth, rest = max % (t + g);
      if (max > 0 && rest > 1 && rest < t + g - 1) track.style.paddingRight = (parseFloat(getComputedStyle(track).paddingRight) || 0) + (t + g - rest) + "px";
      requestAnimationFrame(() => typeof update === "function" && update());
    }
    window.addEventListener("resize", fit);
    window.addEventListener("load", fit);
    setView(view);
    setSize(size);
    // signed in on another device: the account's choice arrives a moment after the page loads
    document.addEventListener("hub-settings", () => { const k = HS && HS.get().boxLen; if (k && k !== size) setSize(k); });
    let saveT;
    function saveToAccount() {
      clearTimeout(saveT);
      saveT = setTimeout(async () => {
        try {
          const sb = window.HUB_ACCOUNT && HUB_ACCOUNT.sb;
          const sess = sb && (await sb.auth.getSession()).data.session;
          if (sess) await sb.from("profiles").update({ settings: HS.get(), updated_at: new Date().toISOString() }).eq("id", sess.user.id);
        } catch (e) {}
      }, 500);
    }
  }

  /* ---------- scroll bar ---------- */
  const maxScroll = () => viewport.scrollWidth - viewport.clientWidth;
  function update() {
    const barW = bar.clientWidth;
    const ratio = viewport.clientWidth / viewport.scrollWidth;
    const thumbW = Math.max(40, Math.round(barW * ratio));
    const max = maxScroll();
    const x = max > 0 ? (barW - thumbW) * (viewport.scrollLeft / max) : 0;
    thumb.style.width = thumbW + "px";
    thumb.style.transform = `translateX(${x}px)`;
    prev.disabled = viewport.scrollLeft <= 1;
    next.disabled = viewport.scrollLeft >= max - 1;
  }
  viewport.addEventListener("scroll", update, { passive: true });
  window.addEventListener("resize", update);
  window.addEventListener("load", update);

  /* ---------- remember where you left off ----------
     Saved per page for this browser tab, so going to a leaderboard and pressing BACK
     (or the browser's back) returns to the same spot in the list. */
  const SCROLL_KEY = "scroll:" + location.pathname;
  let saveTimer;
  const save = () => { try { sessionStorage.setItem(SCROLL_KEY, String(Math.round(viewport.scrollLeft))); } catch (e) {} };
  viewport.addEventListener("scroll", () => { clearTimeout(saveTimer); saveTimer = setTimeout(save, 150); }, { passive: true });
  window.addEventListener("pagehide", save);
  track.addEventListener("pointerdown", e => { if (e.target.closest(".race-tile")) { clearTimeout(saveTimer); save(); } });
  let saved = 0;
  try { saved = parseInt(sessionStorage.getItem(SCROLL_KEY), 10) || 0; } catch (e) {}
  if (saved > 0) {
    const restore = () => { viewport.style.scrollBehavior = "auto"; viewport.scrollLeft = saved; viewport.style.scrollBehavior = ""; update(); };
    restore();
    requestAnimationFrame(restore);
    window.addEventListener("load", restore, { once: true });
  }

  // drag the handle, or press anywhere on the bar to jump there and keep dragging
  let dragging = false, grabOffset = 0;
  function scrollToPointer(clientX) {
    const r = bar.getBoundingClientRect();
    const thumbW = thumb.offsetWidth;
    const pos = Math.min(Math.max(clientX - r.left - grabOffset, 0), r.width - thumbW);
    viewport.scrollLeft = (r.width - thumbW) > 0 ? pos / (r.width - thumbW) * maxScroll() : 0;
  }
  bar.addEventListener("pointerdown", e => {
    e.preventDefault();
    dragging = true;
    bar.setPointerCapture(e.pointerId);
    bar.classList.add("dragging");
    viewport.classList.add("no-smooth");
    const t = thumb.getBoundingClientRect();
    grabOffset = (e.target === thumb) ? e.clientX - t.left : thumb.offsetWidth / 2;
    scrollToPointer(e.clientX);
  });
  bar.addEventListener("pointermove", e => { if (dragging) scrollToPointer(e.clientX); });
  const stop = () => { dragging = false; bar.classList.remove("dragging"); viewport.classList.remove("no-smooth"); };
  bar.addEventListener("pointerup", stop);
  bar.addEventListener("pointercancel", stop);

  // keyboard on the bar
  bar.addEventListener("keydown", e => {
    const step = { ArrowLeft: -1, ArrowRight: 1, PageUp: -4, PageDown: 4 }[e.key];
    if (e.key === "Home") { e.preventDefault(); viewport.scrollTo({ left: 0 }); }
    else if (e.key === "End") { e.preventDefault(); viewport.scrollTo({ left: maxScroll() }); }
    else if (step) { e.preventDefault(); viewport.scrollBy({ left: step * tileStep() }); }
  });

  // arrow buttons move about one box-width
  const tileStep = () => (track.firstElementChild ? track.firstElementChild.getBoundingClientRect().width : 200) + (parseFloat(getComputedStyle(track).columnGap) || 12);
  // arrows move by whole panels (a page less one), landing on a panel's edge
  const pageStep = dir => {
    const st = tileStep(), n = Math.max(1, Math.floor((viewport.clientWidth + 12) / st) - 1);
    const at = Math.round(viewport.scrollLeft / st);
    viewport.scrollTo({ left: Math.max(0, Math.min(maxScroll(), (at + dir * n) * st)) });
  };
  prev.addEventListener("click", () => pageStep(-1));
  next.addEventListener("click", () => pageStep(1));

  // mouse wheel over the box scrolls sideways (page scrolls normally once you hit either end)
  viewport.addEventListener("wheel", e => {
    if (Math.abs(e.deltaX) > Math.abs(e.deltaY)) return; // trackpads already scroll sideways
    const max = maxScroll();
    if ((e.deltaY < 0 && viewport.scrollLeft <= 0) || (e.deltaY > 0 && viewport.scrollLeft >= max)) return;
    e.preventDefault();
    viewport.classList.add("no-smooth");
    viewport.scrollLeft += e.deltaY;
    clearTimeout(viewport._t); viewport._t = setTimeout(() => viewport.classList.remove("no-smooth"), 150);
  }, { passive: false });

  update();
})();
