/* Homepage "Latest world records" section.
   Fills <section class="d-recent" data-variant="1|2|3"> from a list of recent records.
   PREVIEW: uses sample data below until the automatic record log is connected. */
(function () {
  const host = document.querySelector(".d-recent");
  if (!host || typeof RACES === "undefined") return;
  const variant = host.dataset.variant || "2";

  const now = Date.now(), H = 3600e3;
  const esc = s => String(s == null ? "" : s).replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const ago = t => { const h = Math.floor((now - t) / H); return h < 1 ? "Just now" : h < 24 ? h + "h ago" : Math.round(h / 24) === 1 ? "Yesterday" : Math.round(h / 24) + " days ago"; };
  const unitOf = D => D.format === "mph" ? "MPH" : D.format === "yd" ? "yd" : "";
  const clean = t => String(t || "").split("|")[0].replace(/\s*\([^)]*\)/g, "").replace(/\s*PTS?$/i, "PTS").replace(/^(\d):(\d\d\.\d+)$/, "0$1:$2").trim();
  const show = (t, D, t2) => { const u = typeof HUB_SETTINGS !== "undefined" ? HUB_SETTINGS.panel(t, t2 || "", D.format) : null; if (u !== null) return u; return show0(t, D); };
  const show0 = (t, D) => { t = clean(t); return /^-?[\d.,]+$/.test(t) ? t + (unitOf(D) || "PTS") : t; };
  const num = t => { t = clean(t); const m = t.match(/^(\d+):(\d+(?:\.\d+)?)$/); return m ? { v: +m[1] * 60 + +m[2], clock: true } : { v: parseFloat(t.replace(/[^\d.-]/g, "")), clock: false }; };
  function beat(s, D) {
    if (!s.prevTime) return "First record set";
    const a = num(s.prevTime), b = num(s.time), T = w => typeof HUB_I18N !== "undefined" ? HUB_I18N.t(w) : w,
      who = s.prevHolder && s.prevHolder !== s.holder ? `${T("Beat")} ${esc(s.prevHolder)}` : T("Improved own record");
    if (isNaN(a.v) || isNaN(b.v) || a.clock !== b.clock) return who;
    const d = Math.abs(a.v - b.v);
    if (!d) return who;
    let dd = d, unit = unitOf(D) || "PTS";
    const sys = typeof HUB_SETTINGS !== "undefined" ? HUB_SETTINGS.get().units : "both";
    if (sys === "metric" && D.format === "mph") { dd = d * 1.609344; unit = "KM/H"; }
    if (sys === "metric" && D.format === "yd") { dd = Math.round(d * 0.9144); unit = "m"; }
    const txt = a.clock ? d.toFixed(3).replace(/^0+(?=\.)/, "0") + "s" : (Number.isInteger(dd) ? dd.toLocaleString("en-US").replace(/,/g, unit === "m" ? "." : ",") : dd.toFixed(1)) + " " + unit;
    return `${who} ${T("by")} ${txt}`;
  }

  /* Sample records, shown only with ?demo-recent in the address (for previewing the layout) */
  const SAMPLE = [
    { slug: "hypercar-bronx", time: "01:12.408", holder: "EMCDUD_YT", platform: "PC", prevHolder: "INTEX97", prevTime: "01:12.820", at: now - 2 * H },
    { slug: "speedtrap-las-vegas", time: "447.3", holder: "Tawec.", platform: "PC", prevHolder: "Jexziu", prevTime: "445.2", at: now - 5 * H },
    { slug: "rally-raid-motorflix-hunting-the-pack", time: "02:41.118", holder: "Flicction", platform: "Xbox", prevHolder: "", prevTime: "", at: now - 26 * H },
    { slug: "power-boat-east-river-straight", time: "00:49.502", holder: "ozorii", platform: "Playstation", prevHolder: "Babba-", prevTime: "00:49.748", at: now - 44 * H },
    { slug: "drift-dominion-forsberg-1", time: "2,147,402,880", holder: "y-alm", platform: "PC", prevHolder: "EMCDUD_YT", prevTime: "2,147,384,640", at: now - 70 * H },
    { slug: "air-race-rockies", time: "01:17.120", holder: "INTEX97", platform: "PC", prevHolder: "Tawec.", prevTime: "01:17.666", at: now - 96 * H }
  ];
  ["touring-car-jersey-race-track", "jetsprint-the-swamp", "alpha-gp-jersey-city", "motocross-colorado-river-banks", "demolition-derby-carnage", "hovercraft-gator-rush-introduction", "drag-race-bonneville", "monster-truck-dallas"]
    .forEach((slug, i) => SAMPLE.push({ slug, time: "01:" + (20 + i) + ".5" + i + "8", holder: ["Babba-", "Jexziu", "Tawec.", "Flicction"][i % 4], platform: "PC", prevHolder: "EMCDUD_YT", prevTime: "01:" + (20 + i) + ".9" + i + "1", at: now - (120 + i * 30) * H }));

  function render(list) {
  const items = list.map(s => {
    const r = RACES.find(x => x.slug === s.slug); if (!r) return null;
    const D = DISCIPLINES[r.discipline];
    return Object.assign({}, s, { key: s.slug + "|" + s.at, at: typeof s.at === "string" ? Date.parse(s.at) : s.at, race: r, D,
      color: CLASS_COLORS[D.badge] || "#ffcf1a", time: show(s.time, D, s.time2), beat: beat(s, D) });
  }).filter(Boolean);
  if (!items.length) { host.hidden = true; return; }
  const link = it => `race.html?race=${encodeURIComponent(it.race.slug)}`;
  const tag = it => `<span class="rr-tag" style="--c:${it.color}">${esc(it.D.label)}</span>`;

  let body = "";
  if (variant === "1") {
    body = `<div class="rr-row">${items.slice(0, 5).map(it => `
      <a class="rr-card" data-key="${esc(it.key)}" href="${link(it)}" style="--c:${it.color}">
        <div class="rr-art"><img src="${esc(it.race.image)}" alt="" loading="lazy"><span class="rr-ago">${ago(it.at)}</span></div>
        <div class="rr-info">${tag(it)}
          <div class="rr-ev">${esc(it.race.sheetEvent)}</div>
          <div class="rr-time${it.time.length > 11 ? " long" : ""}">${esc(it.time)}</div>
          <div class="rr-who">${esc(it.holder)} <i>${esc(it.platform)}</i></div>
          <div class="rr-beat">${it.beat}</div></div></a>`).join("")}</div>`;
  } else if (variant === "2") {
    body = `<div class="rr-scroll"><button class="rr-arrow prev" type="button" aria-label="Earlier records">&#9664;</button><div class="rr-panels">${items.slice(0, 25).map(it => `
      <a class="rr-panel" data-key="${esc(it.key)}" href="${link(it)}" style="--c:${it.color}">
        <span class="rr-new"><span>NEW</span>&ensp;<span>${ago(it.at)}</span></span>
        <div class="rec-card"><img src="${esc(it.race.image)}" alt="${esc(it.race.sheetEvent)}" loading="lazy"><span class="rec-text${it.time.length > 17 ? " longest" : it.time.length > 15 ? " longer" : it.time.length > 12 ? " long" : ""}">${esc(it.time)}</span></div>
        <div class="rr-plate"><b>${esc(it.holder)}</b><span>${it.beat}</span></div></a>`).join("")}</div><button class="rr-arrow next" type="button" aria-label="More records">&#9654;</button></div>`;
  } else {
    const [top, ...rest] = items;
    body = `<div class="rr-spot">
      <a class="rr-hero" data-key="${esc(top.key)}" href="${link(top)}" style="--c:${top.color}">
        <div class="rec-card rr-hero-panel"><img src="${esc(top.race.image)}" alt=""><span class="rec-text">${esc(top.time)}</span></div>
        <div class="rr-hero-info"><span class="rr-label">Latest world record&ensp;<b>${ago(top.at)}</b></span>${tag(top)}
          <h3>${esc(top.race.sheetEvent)}</h3>
          <div class="rr-time big">${esc(top.time)}</div>
          <div class="rr-who big">${esc(top.holder)} <i>${esc(top.platform)}</i></div>
          <div class="rr-beat">${top.beat}</div>
          <span class="rr-btn">View leaderboard →</span></div></a>
      <div class="rr-list">${rest.slice(0, 4).map(it => `
        <a class="rr-mini" data-key="${esc(it.key)}" href="${link(it)}" style="--c:${it.color}"><img src="${esc(it.race.image)}" alt="" loading="lazy">
          <div>${tag(it)}<div class="rr-ev">${esc(it.race.sheetEvent)}</div><div class="rr-time${it.time.length > 11 ? " long" : ""}">${esc(it.time)}</div>
          <div class="rr-who">${esc(it.holder)}&ensp;<span>${ago(it.at)}</span></div></div></a>`).join("")}</div></div>`;
  }
  host.innerHTML = `<div class="d-head"><h2>Latest world records</h2></div>${body}`;
  host.hidden = false;
  addBins(list);
  const track = host.querySelector(".rr-panels");
  if (track) {
    const prev = host.querySelector(".rr-arrow.prev"), next = host.querySelector(".rr-arrow.next");
    const step = () => { const p = track.querySelector(".rr-panel"); return p ? (p.offsetWidth + 14) * Math.max(1, Math.round((track.clientWidth - 12 + 14) / (p.offsetWidth + 14))) : track.clientWidth; };
    const update = () => {
      prev.hidden = track.scrollLeft < 10;
      next.hidden = track.scrollLeft + track.clientWidth > track.scrollWidth - 4;
    };
    prev.addEventListener("click", () => track.scrollBy({ left: -step(), behavior: "smooth" }));
    next.addEventListener("click", () => track.scrollBy({ left: step(), behavior: "smooth" }));
    track.addEventListener("scroll", update, { passive: true });
    window.addEventListener("resize", update);
    update();
  }
  }

  /* Records a community manager removed from this list (Supabase table hidden_recent, see
     supabase/hidden-records.sql). Only the homepage list changes, never the sheets or leaderboards. */
  const cfg = typeof HUB_ACCOUNTS !== "undefined" ? HUB_ACCOUNTS : null;
  const hiddenP = cfg && cfg.url ? fetch(cfg.url + "/rest/v1/hidden_recent?select=rec_key", { headers: { apikey: cfg.anonKey, Authorization: "Bearer " + cfg.anonKey } })
    .then(r => r.ok ? r.json() : []).then(rows => new Set(rows.map(x => x.rec_key))).catch(() => new Set()) : Promise.resolve(new Set());

  // Community managers: a trash bin on every record. First click arms it, second click removes the record.
  let isCM = null;
  function addBins(list) {
    const withSb = (fn, tries = 0) => window.HUB_ACCOUNT && window.HUB_ACCOUNT.sb ? fn(window.HUB_ACCOUNT.sb) : tries < 60 && setTimeout(() => withSb(fn, tries + 1), 250);
    withSb(async sb => {
      if (isCM === null) {
        const { data: { session } } = await sb.auth.getSession();
        isCM = !!session && !!(await sb.rpc("is_admin")).data;
      }
      if (!isCM) return;
      host.querySelectorAll("[data-key]").forEach(card => {
        if (card.querySelector(".rr-bin")) return;
        const bin = document.createElement("button");
        bin.type = "button"; bin.className = "rr-bin"; bin.title = "Remove from Latest world records (community managers)";
        bin.setAttribute("aria-label", "Remove this record from the list"); bin.dataset.nosound = "";
        bin.innerHTML = `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 3h6l1 2h4v2H4V5h4l1-2zm-3 6h12l-1 12H7L6 9zm4 2v8h2v-8h-2zm4 0v8h2v-8h-2z"/></svg><span>Remove?</span>`;
        bin.addEventListener("click", async e => {
          e.preventDefault(); e.stopPropagation();
          if (!bin.classList.contains("sure")) { bin.classList.add("sure"); setTimeout(() => bin.classList.remove("sure"), 4000); return; }
          bin.disabled = true;
          const { error } = await sb.from("hidden_recent").insert({ rec_key: card.dataset.key });
          if (error && error.code !== "23505") { bin.disabled = false; bin.title = "Couldn't remove it: " + (/hidden_recent/.test(error.message || "") ? "run Supabase hidden records.sql first" : error.message); bin.classList.add("err"); return; }
          fresh(list.filter(x => x.slug + "|" + x.at !== card.dataset.key));
        });
        card.appendChild(bin);
      });
    });
  }

  /* Coming back to the homepage: draw the list this tab showed last time straight away (no pop-in),
     then check for newer records in the background and redraw only if something changed. */
  const KEY = "hub-recent-list";
  let shown = null;
  try { const c = JSON.parse(sessionStorage.getItem(KEY) || "null"); if (c && Array.isArray(c.list) && now - c.at < 6 * H) { render(c.list); shown = JSON.stringify(c.list); } } catch (e) {}
  const fresh = list => {
    const j = JSON.stringify(list);
    try { sessionStorage.setItem(KEY, JSON.stringify({ at: Date.now(), list })); } catch (e) {}
    if (j === shown) return;
    const track = host.querySelector(".rr-panels"), x = track ? track.scrollLeft : 0;
    render(list); shown = j;
    const t2 = host.querySelector(".rr-panels"); if (t2 && x) t2.scrollLeft = x;   // keep the place if it was scrolled
  };
  if (/[?&]demo-recent\b/.test(location.search)) render(SAMPLE);
  else Promise.all([fetch("data/recent-records.json?t=" + Math.floor(now / 300e3), { cache: "no-cache" }).then(r => r.ok ? r.json() : null), hiddenP])
    .then(([d, hidden]) => d && fresh((d.records || []).filter(s => !hidden.has(s.slug + "|" + s.at)))).catch(e => console.warn("RRERR", e && e.stack));
})();
