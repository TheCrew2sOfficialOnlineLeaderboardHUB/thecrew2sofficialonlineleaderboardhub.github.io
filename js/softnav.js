/* Page changes without reloading the browser tab, so the menu sounds keep playing to the end.
   Clicking a link to another page of the site fetches that page, swaps in its content, updates the
   address bar (Back / Forward work as usual) and runs its scripts again. The tab itself never unloads,
   so a sound that has started is never cut off and no dark "transition" is needed.

   How the scripts are handled:
   - LIBRARY scripts (data and helpers) run once and stay: races, settings, sheets, players, flags…
   - PAGE scripts (anything that draws the page) run again for every page. Their window / document
     listeners, timers and animation loops from the previous page are switched off first.
   Anything unexpected falls back to a normal page load. Loaded in <head> before every other script. */
(function () {
  if (window.HUB_SOFTNAV) return;
  const LIBRARY = new Set(["races.js", "hub-settings.js", "account-config.js", "sheet-sync.js", "players.js", "flags.js",
    "achievements.js", "claims.js", "sounds.js", "softnav.js"]);
  const base = src => String(src || "").split("?")[0].split("/").pop();
  const isLibrary = () => { const s = document.currentScript; return !!(s && LIBRARY.has(base(s.src))); };

  /* ---------- keep track of what each page sets up, so it can be switched off ---------- */
  let gen = 0;
  const tracked = [];   // { gen, kind, target, args }
  const W = window, D = document;
  const wAdd = W.addEventListener.bind(W), wRemove = W.removeEventListener.bind(W);
  const dAdd = D.addEventListener.bind(D), dRemove = D.removeEventListener.bind(D);
  let softRunning = false;   // while a page's scripts run again after a swap
  const late = (type, target) => softRunning && ((type === "DOMContentLoaded" && target === D) || (type === "load" && target === W));
  W.addEventListener = function (type, fn, opts) {
    if (late(type, W)) { setTimeout(() => { try { typeof fn === "function" ? fn.call(W, new Event(type)) : fn.handleEvent(new Event(type)); } catch (e) { console.warn(e); } }); return; }
    if (!isLibrary()) tracked.push({ gen, kind: "w", args: [type, fn, opts] });
    return wAdd(type, fn, opts);
  };
  D.addEventListener = function (type, fn, opts) {
    if (late(type, D)) { setTimeout(() => { try { typeof fn === "function" ? fn.call(D, new Event(type)) : fn.handleEvent(new Event(type)); } catch (e) { console.warn(e); } }); return; }
    if (!isLibrary()) tracked.push({ gen, kind: "d", args: [type, fn, opts] });
    return dAdd(type, fn, opts);
  };
  const sInt = W.setInterval.bind(W);
  W.setInterval = function (fn, ms, ...rest) { const id = sInt(fn, ms, ...rest); if (!isLibrary()) tracked.push({ gen, kind: "i", id }); return id; };
  const rAF = W.requestAnimationFrame.bind(W);
  W.requestAnimationFrame = function (fn) { const g = gen; return rAF(t => { if (g === gen) fn(t); }); };   // old page's animation loops stop
  function cleanup(g) {
    for (let i = tracked.length - 1; i >= 0; i--) {
      const t = tracked[i];
      if (t.gen > g) continue;
      if (t.kind === "w") wRemove(...t.args);
      else if (t.kind === "d") dRemove(...t.args);
      else if (t.kind === "i") clearInterval(t.id);
      tracked.splice(i, 1);
    }
  }

  /* ---------- fetching pages (hovering a link fetches it ahead of time) ---------- */
  const cache = new Map();
  const pageUrl = u => { const x = new URL(u, location.href); x.hash = ""; return x.href; };
  function fetchPage(u) {
    const k = pageUrl(u);
    if (!cache.has(k)) cache.set(k, fetch(k, { credentials: "same-origin" }).then(r => {
      if (!r.ok || !/text\/html/.test(r.headers.get("content-type") || "")) throw new Error("not a page");
      return r.text();
    }).catch(e => { cache.delete(k); throw e; }));
    return cache.get(k);
  }
  /* Pictures the new page shows first: its own <img>s plus, for leaderboards and event lists, the race
     pictures that its scripts draw. They load (up to a short limit) before the page is swapped in. */
  function picturesFor(href, doc) {
    const list = [...doc.querySelectorAll("img[src]")].slice(0, 24).map(i => i.getAttribute("src"));
    try {
      const u = new URL(href, location.href), file = u.pathname.split("/").pop() || "index.html";
      if (typeof RACES !== "undefined" && typeof DISCIPLINES !== "undefined") {
        if (file === "race.html") { const r = RACES.find(x => x.slug === u.searchParams.get("race")); if (r) list.push(r.image); }
        else RACES.filter(r => (DISCIPLINES[r.discipline] || {}).eventsPage === file).slice(0, 12).forEach(r => list.push(r.image));
      }
    } catch (e) {}
    return [...new Set(list.filter(Boolean))];
  }
  const preloaded = new Map();
  function preload(srcs, limitMs) {
    const all = srcs.map(src => {
      const k = new URL(src, location.href).href;
      if (!preloaded.has(k)) preloaded.set(k, new Promise(ok => { const im = new Image(); im.onload = im.onerror = () => ok(); im.src = k; if (im.decode) im.decode().then(ok, ok); }));
      return preloaded.get(k);
    });
    return Promise.race([Promise.all(all), new Promise(ok => setTimeout(ok, limitMs))]);
  }

  const scriptText = new Map();
  const getScript = src => { if (!scriptText.has(src)) scriptText.set(src, fetch(src).then(r => { if (!r.ok) throw new Error(src); return r.text(); })); return scriptText.get(src); };
  const loadedOnce = new Set();   // every script file that has run in this tab
  const noteScripts = () => [...D.scripts].forEach(s => { const n = base(s.src); if (n) loadedOnce.add(n); });

  function sameSite(a) {
    if (!a || !a.href || (a.target && a.target !== "_self") || a.hasAttribute("download")) return null;
    const u = new URL(a.href, location.href);
    if (u.origin !== location.origin || !/\.html$|\/$/.test(u.pathname)) return null;
    return u;
  }

  /* ---------- swapping in a page ---------- */
  let busy = false, here = location.href;
  async function go(href, { push = true, scroll = 0, force = false } = {}) {
    if (busy) return true;
    // a page with unsaved changes (the account page's profile form) can hold the visitor here: it shows its own box
    if (!force && typeof window.HUB_LEAVE_GUARD === "function" && window.HUB_LEAVE_GUARD(href)) return true;
    busy = true;
    D.documentElement.classList.add("hub-loading");
    noteScripts();   // the scripts of the page we're leaving (the first page's are only known now)
    // like the game's tabs: the old page darkens and drifts left (css: html.hub-exit) while the new one loads
    const calm = matchMedia("(prefers-reduced-motion: reduce)").matches;
    D.documentElement.classList.remove("hub-enter");
    if (!calm) D.documentElement.classList.add("hub-exit");
    const exitDone = new Promise(ok => setTimeout(ok, calm ? 0 : 210));
    try {
      const html = await fetchPage(href);
      const doc = new DOMParser().parseFromString(html, "text/html");
      await preload(picturesFor(href, doc), 700);   // a short loading buffer so the pictures are there when the page appears
      await exitDone;
      const scripts = [...doc.body.querySelectorAll("script")].map(s => ({ src: s.getAttribute("src"), type: s.type, code: s.textContent }));
      doc.body.querySelectorAll("script").forEach(s => s.remove());
      // remember where we were, then move on
      if (push) { try { history.replaceState({ ...(history.state || {}), y: scrollY }, ""); } catch (e) {} history.pushState({ y: 0 }, "", href); }
      const old = gen; gen++;
      cleanup(old);
      window.HUB_LEAVE_GUARD = null; here = new URL(href, location.href).href;
      D.title = doc.title;
      const meta = doc.querySelector('meta[name="description"]'), myMeta = D.querySelector('meta[name="description"]');
      if (meta && myMeta) myMeta.setAttribute("content", meta.getAttribute("content"));
      const body = D.importNode(doc.body, true);
      // keep the top bar exactly as it is: same fitted size and the account button carried over
      const oldTop = D.querySelector(".hn-top"), newTop = body.querySelector(".hn-top");
      if (oldTop && newTop) {
        oldTop.classList.forEach(c => { if (/^t\d$/.test(c)) newTop.classList.add(c); });
        const acct = oldTop.querySelector(".hn-acct"), w = newTop.querySelector(".wrap");
        if (acct && w && !w.querySelector(".hn-acct")) w.insertBefore(acct.cloneNode(true), w.querySelector(".hn-social") || null);
      }
      D.documentElement.replaceChild(body, D.body);
      // ...then the new page slides in from the right out of the dark (css: html.hub-enter)
      D.documentElement.classList.remove("hub-exit");
      if (!calm) {
        void body.offsetWidth; D.documentElement.classList.add("hub-enter");
        clearTimeout(go.enterT); go.enterT = setTimeout(() => D.documentElement.classList.remove("hub-enter"), 480);
      }
      const u = new URL(href, location.href);
      if (u.hash && D.getElementById(u.hash.slice(1))) D.getElementById(u.hash.slice(1)).scrollIntoView();
      else scrollTo(0, scroll);
      // run the page's scripts in order
      softRunning = true;
      for (const s of scripts) {
        if (s.type && !/javascript|^module$/i.test(s.type)) continue;
        try {
          if (!s.src) { new Function(s.code)(); continue; }
          const name = base(s.src);
          if (LIBRARY.has(name) && loadedOnce.has(name)) continue;            // libraries stay loaded
          if (!loadedOnce.has(name)) {                                          // first time: load it normally (global)
            await new Promise((ok, no) => { const el = D.createElement("script"); el.src = s.src; el.onload = ok; el.onerror = no; D.body.appendChild(el); });
            loadedOnce.add(name);
          } else new Function(await getScript(s.src))();                       // page script again, in its own scope
        } catch (e) { console.warn("Page script failed:", s.src || "inline", e); }
      }
      softRunning = false;
      D.dispatchEvent(new Event("hub:page"));                                  // libraries that work with the page (sounds, settings)
      return true;
    } catch (e) {
      console.warn("Soft page change failed, loading normally:", e);
      D.documentElement.classList.remove("hub-exit");
      location.href = href;
      return false;
    } finally {
      softRunning = false; busy = false;
      D.documentElement.classList.remove("hub-loading");
    }
  }

  // Back / Forward
  try { history.replaceState({ ...(history.state || {}), y: scrollY }, ""); } catch (e) {}
  wAdd("popstate", e => {
    const target = location.href;
    if (typeof window.HUB_LEAVE_GUARD === "function" && window.HUB_LEAVE_GUARD(target)) {   // unsaved changes: stay, the box is showing
      try { history.pushState({ y: scrollY }, "", here); } catch (e2) {}
      return;
    }
    go(target, { push: false, scroll: (e.state && e.state.y) || 0, force: true });
  });
  // fetch a page ahead of time when the pointer rests on its link
  dAdd("pointerover", e => {
    const a = e.target.closest && e.target.closest("a[href]"); const u = sameSite(a);
    if (!u || pageUrl(u) === pageUrl(location.href)) return;
    fetchPage(u.href).then(html => preload(picturesFor(u.href, new DOMParser().parseFromString(html, "text/html")), 3000)).catch(() => {});
  }, { passive: true });
  history.scrollRestoration = "manual";

  window.HUB_SOFTNAV = { go, sameSite, get busy() { return busy; }, get watching() { return tracked.length; } };
})();
