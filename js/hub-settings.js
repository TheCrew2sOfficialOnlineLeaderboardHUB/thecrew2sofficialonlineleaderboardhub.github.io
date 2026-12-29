/* Personal settings, applied on every page before anything is drawn.
   Signed-in players' settings are saved to their account (js/account.js) and copied here so
   the next page load can use them straight away, even before the account has loaded. */
const HUB_SETTINGS = (function () {
  const KEY = "hub-settings";
  const DEFAULTS = { units: "both", ranking: "dense", anim: true, fav: "", favDisc: "", favSkill: "", newMarks: true, alerts: true, sfx: true, boxLen: "n", lang: "" };   // boxLen: events box length on PC, "n" normal · "w" wide · "f" full   // fav: family shown first on the homepage (follows favDisc) · newMarks: NEW tags on records set since your last visit   // sfx: menu sounds (js/sounds.js)   // alerts: Discord DM when a verified record is beaten   // units: "both" | "imperial" | "metric"
  let s = { ...DEFAULTS };
  const clean = o => { o = { ...DEFAULTS, ...(o || {}) }; delete o.speed; delete o.distance;
    if (!["both", "imperial", "metric"].includes(o.units)) o.units = "both";
    if (!["dense", "standard"].includes(o.ranking)) o.ranking = "dense";
    if (!["n", "w", "f"].includes(o.boxLen)) o.boxLen = "n";
    if (typeof o.lang !== "string") o.lang = "";   // website language (js/i18n.js); "" = the browser's   // ranking: how tied places are numbered on leaderboards
    return o; };
  try { s = clean(JSON.parse(localStorage.getItem(KEY) || "{}")); } catch (e) {}

  /* Favorite discipline / skill choices, by family (Settings and public profiles). [key, name] */
  const FAMILIES = [
    { key: "street-race", name: "Street Racing", cls: "st", page: "street-race.html",
      disc: [["street-race", "Street Race"], ["drift", "Drift"], ["drag-race", "Drag Race"], ["hypercar", "Hypercar"]],
      skill: [["speedtrap", "Speedtraps"], ["street-escape", "Street Racing Escapes"], ["street-mad-skills", "Street Mad Skills"]] },
    { key: "offroad", name: "Offroad", cls: "of", page: "offroad.html",
      disc: [["rally-raid", "Rally Raid"], ["motocross", "Motocross"], ["rally-cross", "Rally Cross"], ["hovercraft", "Hovercraft"]],
      skill: [["offroad-escape", "Offroad Escapes"], ["offroad-slalom", "Offroad Slaloms"], ["offroad-mad-skills", "Offroad Mad Skills"]] },
    { key: "freestyle", name: "Freestyle", cls: "fs", page: "freestyle.html",
      disc: [["aerobatics", "Aerobatics"], ["demolition-derby", "Demolition Derby"], ["jetsprint", "Jetsprint"], ["monster-truck", "Monster Truck"]],
      skill: [["aerobatics-skill", "Aerobatics Skills"], ["buoy-smashing", "Buoy Smashing"], ["low-altitude", "Low Altitude"], ["freestyle-mad-skills", "Freestyle Mad Skills"]] },
    { key: "pro-racing", name: "Pro Racing", cls: "pr", page: "pro-racing.html",
      disc: [["power-boat", "Power Boat"], ["touring-car", "Touring Car"], ["air-race", "Air Race"], ["alpha-gp", "Alpha Grand Prix"]],
      skill: [["pro-racing-escape", "Pro Racing Escapes"], ["pro-racing-slalom", "Pro Racing Slaloms"], ["pro-racing-mad-skills", "Pro Racing Mad Skills"]] },
    { key: "", name: "Other", cls: "xt", page: "live-xtrem-events.html", disc: [["live-xtrem", "Live Xtrem"]], skill: [] }];
  /* "hypercar" -> { name: "Hypercar", family, page }; old settings only had a family ("fam:offroad" or "offroad") */
  function favInfo(v, kind) {
    if (!v) return null;
    if (/^fam:/.test(v) || (kind === "disc" && !FAMILIES.some(f => f.disc.some(d => d[0] === v)))) {
      const f = FAMILIES.find(f => f.key && f.key === v.replace(/^fam:/, ""));
      return f ? { name: f.name, family: f, page: f.page } : null;
    }
    for (const f of FAMILIES) { const d = (kind === "skill" ? f.skill : f.disc).find(x => x[0] === v); if (d) return { name: d[1], family: f, page: d[0] + "-events.html" }; }
    return null;
  }

  function apply() {
    const html = document.documentElement;
    html.classList.toggle("still", !s.anim);            // homepage animations off (css + js/stripes-live.js)
    window.HUB_STILL = !s.anim;
  }
  apply();

  function favFirst() {                                  // favorite discipline first on the homepage
    const cards = document.querySelector(".d-cards");
    if (!cards || !s.fav) return;
    const card = cards.querySelector(`a[href^="${s.fav}"]`);
    if (card && cards.firstElementChild !== card) cards.prepend(card);
  }
  function stillVideo() {                                // no moving background video either
    if (!s.anim) document.querySelectorAll(".d-hero .bgvid iframe").forEach(f => f.remove());
  }
  document.addEventListener("DOMContentLoaded", () => { favFirst(); stillVideo(); });
  document.addEventListener("hub:page", () => { favFirst(); stillVideo(); });   // page swapped in by js/softnav.js

  /* ---------- "New since your last visit" ----------
     Your last visit = the last time a page of the hub was open before this browser session began. Records
     in the latest world records list (data/recent-records.json) set after that get a NEW tag wherever they
     show: event panels, discipline tiles, homepage cards, the leaderboard and latest world records.
     The first visit ever has nothing marked. */
  const NEW = (function () {
    const LS = "hub-last-seen", SS = "hub-since";
    let since = Date.now();
    try {
      since = +sessionStorage.getItem(SS) || 0;
      if (!since) { since = +localStorage.getItem(LS) || Date.now(); sessionStorage.setItem(SS, String(since)); }
    } catch (e) {}
    const touch = () => { try { localStorage.setItem(LS, String(Date.now())); } catch (e) {} };
    touch();
    addEventListener("pagehide", touch); document.addEventListener("visibilitychange", touch);
    let recentP = null;
    const recent = () => recentP || (recentP = fetch("data/recent-records.json?t=" + Math.floor(Date.now() / 300000))
      .then(r => r.ok ? r.json() : {}).then(d => d.records || []).catch(() => []));
    // records community managers removed from Latest world records don't count
    let hiddenP = null;
    const hidden = () => hiddenP || (hiddenP = (typeof HUB_ACCOUNTS !== "undefined" && HUB_ACCOUNTS.url
      ? fetch(HUB_ACCOUNTS.url + "/rest/v1/hidden_recent?select=rec_key", { headers: { apikey: HUB_ACCOUNTS.anonKey, Authorization: "Bearer " + HUB_ACCOUNTS.anonKey } })
          .then(r => r.ok ? r.json() : []).then(rows => new Set(rows.map(x => x.rec_key))).catch(() => new Set())
      : Promise.resolve(new Set())));
    /* A record is new while it's in Latest world records (its 25 newest, minus any a community manager
       removed): its panel gets NEW RECORD and its discipline / skill category gets "!". */
    const SHOWN = 25;
    /* Once you open a leaderboard, its new record counts as seen (in this browser): the panel loses NEW RECORD
       and the category's "!" stops counting it. Stored as race -> time of the newest record seen there. */
    const SEEN_KEY = "hub-seen-records";
    const seenMap = () => { try { return JSON.parse(localStorage.getItem(SEEN_KEY)) || {}; } catch (e) { return {}; } };
    const saveSeen = m => {
      try {
        const keep = Object.entries(m).sort((a, b) => b[1] - a[1]).slice(0, 300);   // keep it small
        localStorage.setItem(SEEN_KEY, JSON.stringify(Object.fromEntries(keep)));
      } catch (e) {}
    };
    /* Signed in: what you've seen is also kept on your account (Supabase seen records update), so a record
       you opened in one browser or device isn't NEW in another. Pulled at most once a minute and merged
       (the later time wins); this browser's own seen records are pushed up at the same time. */
    let acctAt = 0, acctP = null;
    const withSb = () => new Promise(res => {
      let n = 0;
      const look = () => window.HUB_ACCOUNT && window.HUB_ACCOUNT.sb ? res(window.HUB_ACCOUNT.sb) : ++n > 40 ? res(null) : setTimeout(look, 150);
      look();
    });
    const signedIn = async () => {
      const sb = await withSb(); if (!sb) return null;
      try { const { data } = await sb.auth.getSession(); return data && data.session ? sb : null; } catch (e) { return null; }
    };
    function syncSeen() {
      if (acctP && Date.now() - acctAt < 60e3) return acctP;
      acctAt = Date.now();
      acctP = (async () => {
        const sb = await signedIn(); if (!sb) return;
        const { data, error } = await sb.rpc("my_seen");
        if (error || !data || typeof data !== "object") return;   // not switched on yet
        const m = seenMap(); let up = false;
        Object.entries(data).forEach(([k, t]) => { if (typeof t === "number" && !((m[k] || 0) >= t)) m[k] = t; });
        Object.entries(m).forEach(([k, t]) => { if (!((data[k] || 0) >= t)) up = true; });
        saveSeen(m);
        if (up) sb.rpc("mark_seen", { items: m }).then(() => {}, () => {});
      })().catch(() => {});
      return acctP;
    }
    // don't hold the page up for long: markers show with what's known after at most 1.5 s
    const accountSeen = () => Promise.race([syncSeen(), new Promise(r => setTimeout(r, 1500))]);
    const markSeen = (slug, t) => {
      const m = seenMap(); if ((m[slug] || 0) >= t) return;
      m[slug] = t; saveSeen(m);
      signedIn().then(sb => sb && sb.rpc("mark_seen", { items: { [slug]: t } }).then(() => {}, () => {}));
    };
    // race slug -> time of its newest new record
    async function newRaces() {
      const m = new Map();
      if (s.newMarks === false || typeof RACES === "undefined") return m;
      const [list, hid] = await Promise.all([recent(), hidden(), accountSeen()]);
      const seen = seenMap();
      list.filter(r => !hid.has(r.slug + "|" + r.at)).sort((a, b) => Date.parse(b.at) - Date.parse(a.at)).slice(0, SHOWN).forEach(r => {
        const t = Date.parse(r.at);
        const race = RACES.find(x => x.slug === r.slug || x.oldSlug === r.slug);
        if (race && !((seen[race.slug] || 0) >= t)) m.set(race.slug, Math.max(m.get(race.slug) || 0, t));
      });
      return m;
    }
    const pageOf = h => { try { const u = new URL(h, location.href); return { file: u.pathname.split("/").pop() || "index.html", race: u.searchParams.get("race") }; } catch (e) { return {}; } };
    const badge = (el, text, tip) => {
      if (el.querySelector(":scope > .new-badge")) return;
      if (getComputedStyle(el).position === "static") el.style.position = "relative";
      const b = document.createElement("span"); b.className = "new-badge" + (text === "!" ? " bang" : "") + (text === "!" && el.closest(".d-cards") ? " subtle" : ""); b.textContent = text;
      if (tip) { b.title = tip; b.setAttribute("aria-label", tip); el.title = el.title || tip; }
      el.appendChild(b);
    };
    let busy = false, pageNew = null;
    async function decorate() {
      if (busy || s.newMarks === false || typeof DISCIPLINES === "undefined") return;
      busy = true;
      try {
        const m = await newRaces();
        if (!m.size && !(pageNew && pageNew.href === location.href)) return;
        const byPage = new Map();   // events page / family page -> how many new records
        m.forEach((t, slug) => {
          const r = RACES.find(x => x.slug === slug), D = DISCIPLINES[r.discipline] || {};
          const add = f => f && byPage.set(f, (byPage.get(f) || 0) + 1);
          add(D.eventsPage);
          const fam = FAMILIES.find(f => f.disc.concat(f.skill).some(x => x[0] === r.discipline));
          if (fam && fam.page !== D.eventsPage) add(fam.page);
          if (fam && fam.skill.some(x => x[0] === r.discipline)) add(fam.page.replace(".html", "-skills.html").replace("street-race-skills", "street-skills"));   // the family's Skills tile
        });
        document.querySelectorAll("a.race-tile, a.tile, .d-cards a, a.d-card, a.d-tile, a.bn-s").forEach(a => {
          const { file, race } = pageOf(a.getAttribute("href") || "");
          if (race) { const r = RACES.find(x => x.slug === race || x.oldSlug === race); if (r && m.has(r.slug)) badge(a, "New record"); }
          else if (byPage.has(file)) { const n = byPage.get(file); badge(a, "!", n + (n === 1 ? " new record" : " new records") + " in here"); }
        });
        const here = pageOf(location.href);
        if (here.file === "race.html") {
          const r = RACES.find(x => x.slug === here.race || x.oldSlug === here.race);
          // opening the leaderboard counts as seeing its new record: the tag shows on this visit only
          if (r && m.has(r.slug) && !(pageNew && pageNew.href === location.href)) { pageNew = { href: location.href, slug: r.slug }; markSeen(r.slug, m.get(r.slug)); }
          const rec = document.querySelector(".lb-records .lb-rec");
          if (pageNew && pageNew.href === location.href && rec && !rec.querySelector(".new-tag"))
            rec.insertAdjacentHTML("afterbegin", `<span class="new-tag" title="A new world record">New record</span>`);
        }
      } finally { busy = false; }
    }
    // pages draw their panels after loading, so look again whenever something is added (a little later)
    let t = 0, obs = null, stopT = 0;
    const soon = () => { if (!t) t = setTimeout(() => { t = 0; decorate(); }, 300); };
    const watch = () => {
      if (obs) obs.disconnect();
      obs = new MutationObserver(soon);
      if (document.body) obs.observe(document.body, { childList: true, subtree: true });
      clearTimeout(stopT); stopT = setTimeout(() => obs && obs.disconnect(), 20000);   // pages are drawn by then
      soon();
    };
    document.addEventListener("DOMContentLoaded", watch);
    document.addEventListener("hub:page", watch);
    if (document.readyState !== "loading") watch();
    return { since: () => since, newRaces };
  })();

  /* Display name colors: one color, or a gradient between two (hex codes from the account's public profile) */
  const HEX = /^#[0-9a-f]{6}$/i;
  function paintName(el, c1, c2, c3) {
    if (!el) return;
    el.classList.remove("nc-solid", "nc-grad");
    ["--nc1", "--nc2", "--ncg"].forEach(v => el.style.removeProperty(v));
    if (!HEX.test(c1 || "")) return;
    el.style.setProperty("--nc1", c1);
    if (HEX.test(c2 || "")) {
      el.style.setProperty("--nc2", c2); el.classList.add("nc-grad");
      if (HEX.test(c3 || "")) el.style.setProperty("--ncg", `linear-gradient(90deg, ${c1}, ${c2}, ${c3}, ${c2}, ${c1})`);   // three colors (mirrored so the flowing animation loops smoothly)
    }
    else el.classList.add("nc-solid");
  }

  return {
    DEFAULTS, FAMILIES, favInfo, NEW, paintName,
    get: () => ({ ...s }),
    /* Replace settings (from the account or the settings form). reload: re-draw pages that depend on them. */
    set(next, { reload = false } = {}) {
      const changed = JSON.stringify(clean(next)) !== JSON.stringify(s);
      s = clean(next);
      try { localStorage.setItem(KEY, JSON.stringify(s)); } catch (e) {}
      apply(); favFirst(); stillVideo();
      if (changed) try { document.dispatchEvent(new CustomEvent("hub-settings")); } catch (e) {}
      if (changed && reload) location.reload();
      return changed;
    },
    /* Leaderboard cells "447.3 | 719.9" (MPH | KM/H) or "48,036 | 43,924" (yd | m) -> the chosen system.
       kind: "mph" or "yd" (D.format); anything else is returned unchanged. */
    units(text, kind) {
      if (!text || (kind !== "mph" && kind !== "yd") || s.units === "both") return text;
      const [a, b] = pair(text, "", kind);
      return s.units === "metric" ? (b || a) : a;
    },
    unitLabel(label, kind) {
      if (!label || (kind !== "mph" && kind !== "yd") || s.units === "both" || !/\|/.test(label)) return label;
      const parts = label.split("|").map(x => x.trim());
      return s.units === "metric" ? parts[parts.length - 1] : parts[0];
    },
    /* Text for the panel's "WORLD RECORD:" line: 447.3MPH / 719.9KM/H / 447.3MPH | 719.9KM/H */
    panel(time, time2, kind) {
      if (kind !== "mph" && kind !== "yd") return null;
      const [a, b] = pair(time, time2, kind);
      if (!a) return "";
      const [ia, mb] = kind === "mph" ? ["MPH", "KM/H"] : ["yd", "m"];
      if (s.units === "imperial" || !b) return a + ia;
      if (s.units === "metric") return b + mb;
      return `${a}${ia} | ${b}${mb}`;
    }
  };
  /* imperial and metric numbers of a result; metric is worked out when the sheet only has imperial */
  function pair(time, time2, kind) {
    const tidy = v => String(v || "").replace(/\s*\([^)]*\)/g, "").replace(/[^\d.,|-]/g, "").trim();
    let [a, b] = String(time || "").split("|").map(tidy);
    if (!b && time2) b = tidy(time2);
    if (a && !b) {
      const n = parseFloat(a.replace(/,/g, ""));
      if (!isNaN(n)) b = kind === "mph" ? (n * 1.609344).toFixed(1) : Math.round(n * 0.9144).toLocaleString("en-US").replace(/,/g, ".")   /* meters are grouped with dots, like the sheets: 43.924 */;
    }
    return [a || "", b || ""];
  }
})();
