/* Website languages.
   The pages are written in English. In another language this swaps the site's own words (menus, buttons,
   headings, messages) for the translation in i18n/<code>.json, including text drawn later by other scripts.
   Player names, vehicles, times, scores and event names are never touched.
   The choice lives in the personal settings ("hub-settings" → lang), so signed-in players get it on every
   device; everyone else gets their browser's language the first time. Loaded in <head>, before the page draws. */
const HUB_I18N = (function () {
  const LANGS = [
    ["en", "English"], ["fr", "Français"], ["it", "Italiano"], ["de", "Deutsch"], ["es", "Español"],
    ["pt", "Português (Brasil)"], ["ru", "Русский"], ["ja", "日本語"], ["ar", "العربية"], ["pl", "Polski"],
    ["nl", "Nederlands"], ["ko", "한국어"], ["zh-TW", "繁體中文"], ["zh-CN", "简体中文"]];
  const VER = "1";
  const READY = ["en", "es", "fr", "it", "de", "pt", "ru", "ja", "ar", "pl", "nl", "ko", "zh-TW", "zh-CN"];   // languages with an i18n/<code>.json; add each one here as it's translated
  LANGS.splice(0, LANGS.length, ...LANGS.filter(l => READY.includes(l[0])));
  const codes = LANGS.map(l => l[0]);

  function pick() {
    let s = {};
    try { s = JSON.parse(localStorage.getItem("hub-settings") || "{}"); } catch (e) {}
    if (s.lang && codes.includes(s.lang)) return s.lang;
    for (const l of (navigator.languages || [navigator.language || "en"])) {
      const L = String(l).toLowerCase();
      if (L.startsWith("zh")) return /tw|hk|mo|hant/.test(L) ? "zh-TW" : "zh-CN";
      const c = codes.find(c => c === L.slice(0, 2));
      if (c) return c;
    }
    return "en";
  }
  const lang = pick();
  const root = document.documentElement;
  root.lang = lang;
  if (lang === "en") return { lang, LANGS, t: s => s, set: setLang, ready: Promise.resolve() };

  // hide the page until it's translated (never longer than 1.5 s), so nobody sees it switch from English
  root.classList.add("i18n-wait");
  const hide = document.createElement("style");
  hide.textContent = "html.i18n-wait body{visibility:hidden}";
  document.head.appendChild(hide);
  const reveal = () => root.classList.remove("i18n-wait");
  setTimeout(reveal, 1500);

  let exact = null, lower = null, pats = [], panels = new Set(), wrLeft = "";
  function load(d) {
    exact = new Map(); lower = new Map(); pats = [];
    panels = new Set(d.__panels || []); wrLeft = d.__wrLeft ? d.__wrLeft + "%" : "";
    Object.keys(d).forEach(k => {
      const v = d[k];
      if (!v || k.startsWith("__")) return;
      if (/\{\d\}/.test(k)) {
        const names = [];
        const src = "^" + k.split(/(\{\d\})/).map(p => { const m = p.match(/^\{(\d)\}$/); if (m) { names.push(+m[1]); return "(.+?)"; } return p.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"); }).join("") + "$";
        pats.push({ re: new RegExp(src, "i"), names, out: v, len: k.length });
      } else { const n = k.replace(/\s+/g, " "); exact.set(n, v); lower.set(n.toLowerCase(), v); }
    });
    pats.sort((a, b) => b.len - a.len);
  }
  const caps = s => /[A-Z]/.test(s) && s === s.toUpperCase();
  function t(s) {
    if (!exact || s == null) return s;
    const str = String(s), raw = str.trim(), core = raw.replace(/\s+/g, " ");
    if (!core || !/\p{L}/u.test(core)) return str;
    let out = exact.get(core);
    if (out == null) { out = lower.get(core.toLowerCase()); if (out != null && caps(core)) out = out.toLocaleUpperCase(lang); }
    if (out == null) {
      for (const p of pats) {
        const m = core.match(p.re);
        if (!m) continue;
        out = p.out.replace(/\{(\d)\}/g, (x, n) => { const i = p.names.indexOf(+n); return i >= 0 ? t(m[i + 1]) : x; });
        if (caps(core)) out = out.toLocaleUpperCase(lang);
        break;
      }
    }
    if (out == null) out = country(core);
    if (out == null) return str;
    const at = str.indexOf(raw);
    return str.slice(0, at) + out + str.slice(at + raw.length);
  }
  // country names (Location on profiles) come from the browser's own list
  let regions = null, byName = null;
  function country(name) {
    if (typeof HUB_FLAGS === "undefined" || !HUB_FLAGS.LIST) return null;
    try {
      if (!regions) { regions = new Intl.DisplayNames([lang], { type: "region" }); byName = new Map(HUB_FLAGS.LIST.map(([c, n]) => [n, c])); }
      const c = byName.get(name);
      return c ? regions.of(c.toUpperCase()) || null : null;
    } catch (e) { return null; }
  }

  // never translated: players, vehicles, results, event names, anything people typed
  const SKIP = "script,style,textarea,code,[data-no-i18n],.lb-name,.lb-car,.lb-time,.lb-rec-who,.rr-plate b,.pf-name,.pp-bio,input";
  const ATTRS = ["placeholder", "title", "aria-label", "alt"];
  const done = new WeakMap(), attrDone = new WeakMap();   // text node -> what we last wrote, so a script's own change gets translated again
  function textNode(n) {
    const v = n.nodeValue;
    if (done.get(n) === v) return;
    const p = n.parentElement;
    if (!p || p.closest(SKIP)) return;
    const o = t(v);
    if (o !== v) n.nodeValue = o;
    done.set(n, o);
  }
  // event panels: the game's own panel in this language (images/<code>/<name>.jpg), when one was made
  const PANEL = /(^|\/)images\/([\w-]+)\.jpg$/;
  function panel(img) {
    const src = img.getAttribute("src") || "", m = src.match(PANEL);
    if (!m || !panels.has(m[2])) return;
    img.setAttribute("src", src.replace(PANEL, "$1images/" + lang + "/$2.jpg"));
    const card = img.closest(".rec-card") || img.parentElement;
    if (card) { card.classList.add("l10n"); if (wrLeft) card.style.setProperty("--wr-left", wrLeft); }
  }
  function el(e) {
    if (e.tagName === "IMG") panel(e);
    if (e.closest("[data-no-i18n]")) return;
    let seen = attrDone.get(e);
    ATTRS.forEach(a => { const v = e.getAttribute(a); if (v && (!seen || seen[a] !== v)) { const o = t(v); if (o !== v) e.setAttribute(a, o); (seen || (seen = {}))[a] = o; attrDone.set(e, seen); } });
    if (e.matches("input[type=button],input[type=submit]") && e.value) { const o = t(e.value); if (o !== e.value) e.value = o; }
  }
  function walk(node) {
    if (node.nodeType === 3) return textNode(node);
    if (node.nodeType !== 1) return;
    el(node);
    const w = document.createTreeWalker(node, NodeFilter.SHOW_TEXT | NodeFilter.SHOW_ELEMENT);
    let n;
    while ((n = w.nextNode())) n.nodeType === 3 ? textNode(n) : el(n);
  }
  let lastTitle = "";
  function title() { if (document.title !== lastTitle) { document.title = t(document.title); lastTitle = document.title; } }

  function start() {
    if (!document.body) return document.addEventListener("DOMContentLoaded", start, { once: true });
    walk(document.body); title(); reveal();
    new MutationObserver(list => {
      list.forEach(m => {
        if (m.type === "characterData") textNode(m.target);
        else if (m.type === "attributes") el(m.target);
        else m.addedNodes.forEach(walk);
      });
      title();
    }).observe(root, { subtree: true, childList: true, characterData: true, attributes: true, attributeFilter: ATTRS.concat("src") });
    const te = document.querySelector("title");
    if (te) new MutationObserver(title).observe(te, { childList: true, characterData: true, subtree: true });
  }

  const CK = "hub-i18n-" + lang;
  let cached = null;
  try { cached = JSON.parse(localStorage.getItem(CK) || "null"); } catch (e) {}
  const scriptVer = (document.currentScript && (document.currentScript.src.match(/[?&]v=([^&]+)/) || [])[1]) || VER;
  let ready;
  if (cached && cached.v === scriptVer && cached.d) { load(cached.d); ready = Promise.resolve(); start(); }
  else {
    const base = document.currentScript ? document.currentScript.src.replace(/js\/i18n\.js.*$/, "") : "";
    ready = fetch(base + "i18n/" + lang + ".json?v=" + scriptVer).then(r => r.ok ? r.json() : {}).then(d => {
      load(d);
      try { localStorage.setItem(CK, JSON.stringify({ v: scriptVer, d })); } catch (e) {}
      start();
    }).catch(() => reveal());
  }
  return { lang, LANGS, t, set: setLang, ready };

  function setLang(code) {
    if (!codes.includes(code)) return;
    try {
      const s = JSON.parse(localStorage.getItem("hub-settings") || "{}");
      s.lang = code;
      if (typeof HUB_SETTINGS !== "undefined" && HUB_SETTINGS.set) HUB_SETTINGS.set({ ...HUB_SETTINGS.get(), lang: code });
      else localStorage.setItem("hub-settings", JSON.stringify(s));
    } catch (e) {}
    location.reload();
  }
})();
