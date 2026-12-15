/* Rankings (rankings.html): every leaderboard name ranked by world records, then by other top-10 places.
   Built from the same data as the profiles: 1st places from The Big Sheet, 2-10 from the places sheet,
   ties split per player, approved "Too many ties" requests counted. Verified players show their picture
   and link to their profile. */
(function () {
  const el = document.getElementById("rankingsPage");
  if (!el) return;
  const esc = s => String(s == null ? "" : s).replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const P = HUB_PLAYERS;
  const GROUPS = [
    { key: "all", name: "Overall", color: "#ffcf1a" },
    { key: "street", name: "Street Racing", color: "#e3b62a", menu: "Street Race" },
    { key: "offroad", name: "Offroad", color: "#fb841d", menu: "Offroad" },
    { key: "freestyle", name: "Freestyle", color: "#fd2375", menu: "Freestyle" },
    { key: "pro", name: "Pro Racing", color: "#29cbf2", menu: "Pro Racing" },
    { key: "live", name: "Live Xtrem", color: "#b8bdc2" }
  ];
  const KINDS = [["all", "Events & skills"], ["events", "Events"], ["skills", "Skills"]];
  const PAGE = 50;

  // which group a discipline belongs to (from the site menu), by the page its events live on
  const groupOf = {};
  Object.entries(DISCIPLINES).forEach(([k, D]) => {
    const g = (typeof MENU !== "undefined" ? MENU : []).find(m =>
      [m.url, m.skills, m.boss && m.boss[1], ...m.events.map(e => e[1]), ...m.skillPages.map(e => e[1])].includes(D.eventsPage));
    groupOf[k] = g ? GROUPS.find(x => x.menu === g.name).key : k === "live-xtrem" ? "live" : "other";
  });
  const isSkill = k => DISCIPLINES[k] && !DISCIPLINES[k].boss && DISCIPLINES[k].tab === "Skills";

  const q = new URLSearchParams(location.search);
  let group = GROUPS.some(g => g.key === q.get("d")) ? q.get("d") : "all";
  let kind = KINDS.some(k => k[0] === q.get("k")) ? q.get("k") : "all";
  // which records: the main leaderboards (The Big Sheet + places 2-10) or the solo sheet (?s=solo)
  const SOURCES = [["main", "Main"], ["solo", "Solo"]];
  let source = q.get("s") === "solo" ? "solo" : "main";
  // Live Xtrem is solo by default, so it only has the Main records (no Solo button there)
  if (group === "live") { source = "main"; kind = "all"; }   // …and has no skills: just one "Events" button
  let search = "", shown = PAGE, entries = [], linked = new Map(), mainEntries = null, soloEntries = null, soloFailed = false;

  el.innerHTML = `<div class="rk-loading">Counting every record…</div>`;
  function load() {
    const want = source;
    const have = want === "solo" ? soloEntries : mainEntries;
    if (have) { entries = have; draw(); return; }
    el.innerHTML = `<div class="rk-loading">Counting every ${want === "solo" ? "solo " : ""}record…</div>`;
    Promise.all([want === "solo" ? P.solo() : P.all(), P.linked()]).then(([all, l]) => {
      const list = all.filter(e => e.race); linked = l;
      if (want === "solo") { soloEntries = list; soloFailed = !all.length; } else mainEntries = list;
      if (source === want) { entries = list; draw(); }
    }).catch(e => { console.warn(e); el.innerHTML = `<div class="ac-box"><h2>Couldn't load the rankings</h2><p>Refresh the page to try again.</p></div>`; });
  }
  if (group === "live" && (q.get("s") === "solo" || q.get("k"))) remember();   // tidy the address
  load();

  function table() {
    const list = entries.filter(e => (group === "all" || groupOf[e.race.discipline] === group)
      && (kind === "all" || (kind === "skills") === isSkill(e.race.discipline)));
    // One row per person: names linked to the same account are counted together. If both names are
    // on the same race (say a tie between a main and an alt) the race counts once, at the better place.
    const owner = k => { const l = linked.get(k); return l && l.user_id ? "u:" + l.user_id : "n:" + k; };
    const best = new Map();                     // person -> race -> best entry
    list.forEach(e => {
      const o = owner(e.key);
      if (!best.has(o)) best.set(o, new Map());
      const races = best.get(o), was = races.get(e.race.slug);
      if (!was || e.place < was.place || (e.place === was.place && was.tie && !e.tie)) races.set(e.race.slug, e);
    });
    const by = new Map();
    best.forEach((races, o) => {
      const x = { key: o, wr: 0, top: 0, ties: 0, names: [] };
      races.forEach(e => { if (e.place === 1) { x.wr++; if (e.tie) x.ties++; } else x.top++; });
      by.set(o, x);
    });
    // every name each person holds places under, main name first. Spellings are kept apart even when
    // they count as one name (e.g. "Jexziu" and "Jexziu." are both linked by the same verified claim).
    const seen = new Set();
    const addName = (x, k, name, main, verified) => {
      const id = x.key + "|" + name.trim().toLowerCase();
      if (!name || seen.has(id)) return;
      seen.add(id); x.names.push({ key: k, name: name.trim(), main, verified });
    };
    linked.forEach((l, k) => { const x = by.get(owner(k)); if (x) addName(x, k, l.player_name || "", !!l.is_main, true); });   // the verified spelling first
    list.forEach(e => {
      const x = by.get(owner(e.key));
      if (x) addName(x, e.key, e.name, false, false);
    });
    by.forEach(x => {
      x.names.sort((a, b) => b.main - a.main || b.verified - a.verified || a.name.localeCompare(b.name));
      x.name = x.names[0].name; x.lead = x.names[0].key;
    });
    const rows = [...by.values()].sort((a, b) => b.wr - a.wr || b.top - a.top || a.name.localeCompare(b.name));
    // equal numbers share a rank (1, 2, 2, 4 ...)
    rows.forEach((r, i) => { const p = rows[i - 1]; r.rank = p && p.wr === r.wr && p.top === r.top ? p.rank : i + 1; });
    return rows;
  }

  function draw() {
    const G = GROUPS.find(g => g.key === group);
    const all = table();
    const s = search.trim().toLowerCase();
    const rows = s ? all.filter(r => r.names.some(n => n.name.toLowerCase().includes(s)) || ((linked.get(r.lead) || {}).discord_name || "").toLowerCase().includes(s)) : all;
    const totalWr = all.reduce((n, r) => n + r.wr, 0);
    el.style.setProperty("--rk", G.color);
    el.innerHTML = `
      <div class="rk-filters">
        <div class="rk-msel">
          <label class="rk-sel" style="--c:${G.color}"><span>Discipline</span><select class="rk-dsel" aria-label="Discipline">${GROUPS.map(g => `<option value="${g.key}"${g.key === group ? " selected" : ""}>${g.name}</option>`).join("")}</select></label>
          <label class="rk-sel"><span>Records</span><select class="rk-ksel" aria-label="Records">${(group === "live" ? [["all", "Events"]] : KINDS).map(([k, n]) => `<option value="${k}"${k === kind ? " selected" : ""}>${k === "all" && group !== "live" ? "All" : n}</option>`).join("")}</select></label>
        </div>
        <div class="rk-chips" role="tablist" aria-label="Discipline">${GROUPS.map(g =>
          `<button type="button" data-g="${g.key}" class="${g.key === group ? "on" : ""}" style="--c:${g.color}">${g.name}</button>`).join("")}</div>
        <div class="rk-row2">
          <div class="rk-kinds rk-src" aria-label="Records">${SOURCES.filter(([k]) => k === "main" || group !== "live").map(([k, n]) => `<button type="button" data-s="${k}" class="${k === source ? "on" : ""}">${n}</button>`).join("")}</div>
          <div class="rk-kinds">${(group === "live" ? [["all", "Events"]] : KINDS).map(([k, n]) => `<button type="button" data-k="${k}" class="${k === kind ? "on" : ""}">${n}</button>`).join("")}</div>
          <input class="rk-search" type="search" placeholder="Find a player" value="${esc(search)}" aria-label="Find a player">
        </div>
      </div>
      <p class="rk-sum">${source === "solo" ? "Solo: " : ""}${all.length} players, ${totalWr} ${source === "solo" ? "solo " : ""}world records${group === "all" ? "" : " in " + G.name}${kind === "all" ? "" : " (" + (kind === "events" ? "events only" : "skills only") + ")"}</p>
      ${source === "solo" && soloFailed ? `<p class="cl-dim">The solo sheet couldn't be read. It needs to be shared as "Anyone with the link can view".</p>` : ""}
      <div class="rk-table${source === "solo" ? " rk-solo" : ""}" role="table">
        <div class="rk-head" role="row"><span>#</span><span>Player</span><span>World records</span><span>Top 10</span></div>
        ${rows.slice(0, shown).map(r => {
          const l = linked.get(r.lead), pic = l && P.avatarFor(l);
          const alts = r.names.slice(1).map(n => esc(n.name));
          const flag = l && l.location && typeof HUB_FLAGS !== "undefined" ? HUB_FLAGS.html(l.location, "rk-flag") : "";
          const name = flag + (l ? `<a href="${P.profileUrl(l.user_id)}">${esc(r.name)}</a><b class="rk-v" title="Verified player">✓</b>` : esc(r.name));
          const alt = alts.length ? `<em class="rk-alt" title="These names belong to the same player, so their records are counted together.">+ ${alts.join(", ")} <span>· same player</span></em>` : "";
          return `<div class="rk-r${r.rank <= 3 ? " top" + r.rank : ""}" role="row">
            <span class="rk-rank">${r.rank}</span>
            <span class="rk-p">${pic ? `<img src="${esc(pic)}" alt="" loading="lazy" referrerpolicy="no-referrer">` : `<i>${esc(r.name.slice(0, 1).toUpperCase())}</i>`}<span class="rk-n">${name}${r.ties ? `<small>${r.ties} tied</small>` : ""}${alt}</span></span>
            <span class="rk-wr">${r.wr}</span>
            <span class="rk-top">${r.top}</span>
          </div>`; }).join("") || `<p class="cl-dim rk-none">No players found.</p>`}
      </div>
      ${rows.length > shown ? `<button type="button" class="rk-more">Show more (${rows.length - shown} left)</button>` : ""}
      <p class="rk-note">${source === "solo" ? "Solo: world records from the solo leaderboards sheet." : "Ranked by world records, then by other places in the top 10."} Ties count for every player in them. Names linked to one account are counted together, once per race. ✓ = verified player.</p>`;
    el.querySelectorAll("[data-g]").forEach(b => b.onclick = () => {
      group = b.dataset.g; shown = PAGE;
      if (group === "live") kind = "all";
      if (group === "live" && source === "solo") { source = "main"; remember(); load(); return; }
      remember(); draw();
    });
    // phones: the same choices as dropdowns
    el.querySelector(".rk-dsel").onchange = e => { const b = el.querySelector(`[data-g="${e.target.value}"]`); if (b) b.click(); };
    el.querySelector(".rk-ksel").onchange = e => { const b = el.querySelector(`[data-k="${e.target.value}"]`); if (b) b.click(); };
    el.querySelectorAll("[data-k]").forEach(b => b.onclick = () => { kind = b.dataset.k; shown = PAGE; remember(); draw(); });
    el.querySelectorAll("[data-s]").forEach(b => b.onclick = () => { if (source === b.dataset.s) return; source = b.dataset.s; shown = PAGE; remember(); load(); });
    const box = el.querySelector(".rk-search");
    box.oninput = () => { search = box.value; shown = PAGE; draw(); const n = el.querySelector(".rk-search"); n.focus(); n.setSelectionRange(n.value.length, n.value.length); };
    const more = el.querySelector(".rk-more"); if (more) more.onclick = () => { shown += PAGE; draw(); };
  }
  function remember() {   // keep the choice in the address, so a link opens the same view
    const u = new URL(location.href);
    group === "all" ? u.searchParams.delete("d") : u.searchParams.set("d", group);
    kind === "all" ? u.searchParams.delete("k") : u.searchParams.set("k", kind);
    source === "main" ? u.searchParams.delete("s") : u.searchParams.set("s", source);
    history.replaceState(null, "", u);
  }
})();
