/* Things only verified players get, built from the same data as the profiles and rankings:
   - hitList(keys):  every race where the player is 2nd-10th, closest to the world record first
   - badges(keys):   milestones earned automatically (WR counts, all-rounder, boss slayer, discipline king…)
   keys = the name keys of one player's verified names (HUB_PLAYERS.key). */
const HUB_ACHIEVE = (function () {
  const P = HUB_PLAYERS;
  const esc = s => String(s == null ? "" : s).replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));

  // which menu group a discipline belongs to (Street Racing / Offroad / Freestyle / Pro Racing)
  const GROUPS = { "Street Race": "Street Racing", "Offroad": "Offroad", "Freestyle": "Freestyle", "Pro Racing": "Pro Racing" };
  const groupOf = {};
  Object.entries(DISCIPLINES).forEach(([k, D]) => {
    const g = (typeof MENU !== "undefined" ? MENU : []).find(m =>
      [m.url, m.skills, m.boss && m.boss[1], ...m.events.map(e => e[1]), ...m.skillPages.map(e => e[1])].includes(D.eventsPage));
    groupOf[k] = g ? GROUPS[g.name] || g.name : "";
  });

  /* A result as a number: clock times in seconds (lower is better), everything else (points, mph, yards)
     as a plain number (higher is better). "447.3 | 719.9" uses the first unit. */
  function valueOf(t) {
    let s = String(t || "").replace(/ᯓ|➤/g, "").replace(/\([^)]*\)/g, "").split("|")[0].trim();
    if (!s || /tie/i.test(s)) return null;
    if (/\d:\d/.test(s)) {
      const parts = s.replace(/[^\d:.]/g, "").split(":").map(Number);
      if (parts.some(isNaN)) return null;
      return { v: parts.reduce((a, x) => a * 60 + x, 0), low: true };
    }
    const n = parseFloat(s.replace(/,/g, "").replace(/[^\d.]/g, ""));
    return isNaN(n) ? null : { v: n, low: false, pts: /pts?\s*$/i.test(s) };
  }
  const clock = sec => {
    const m = Math.floor(sec / 60), r = sec - m * 60;
    return m ? `${m}:${r.toFixed(3).padStart(6, "0")}` : r.toFixed(3);
  };
  const num = (n, d) => n.toLocaleString("en-US", { maximumFractionDigits: d, minimumFractionDigits: 0 });
  function gapText(me, wr, race) {
    const d = Math.abs(wr.v - me.v), D = DISCIPLINES[race.discipline] || {};
    if (me.low) return "+" + clock(d) + (d < 60 ? " s" : "");
    const unit = D.format === "mph" ? " mph" : D.format === "yd" ? " yd" : (me.pts || wr.pts || Number.isInteger(wr.v)) ? " PTS" : "";
    return "−" + num(d, d < 10 ? 2 : d < 100 ? 1 : 0) + unit;
  }

  /* Races where the player is 2nd-10th, with how far off the world record they are.
     -> [{ race, place, name, mine, wr, holder, gap, pct }] sorted by pct (closest first) */
  function hitList(keys) {
    const want = new Set(keys);
    return P.all().then(list => {
      const wrBy = new Map();
      list.forEach(e => { if (e.place === 1 && e.race && !wrBy.has(e.race.slug)) wrBy.set(e.race.slug, e); });
      const best = new Map();   // one line per race: the player's best place there
      list.forEach(e => {
        if (!e.race || e.place < 2 || !want.has(e.key)) return;
        const was = best.get(e.race.slug);
        if (!was || e.place < was.place) best.set(e.race.slug, e);
      });
      // races they already hold are not on the list
      list.forEach(e => { if (e.race && e.place === 1 && want.has(e.key)) best.delete(e.race.slug); });
      const out = [];
      best.forEach(e => {
        const w = wrBy.get(e.race.slug);
        const me = valueOf(e.time), wr = w && valueOf(w.time);
        const ok = me && wr && me.low === wr.low && wr.v > 0;
        const pct = ok ? Math.abs(wr.v - me.v) / wr.v * 100 : Infinity;
        out.push({ race: e.race, place: e.place, name: e.name, mine: e.time, wr: w ? w.time : "", holder: w ? w.name : "",
                   gap: ok ? gapText(me, wr, e.race) : "", pct });
      });
      return out.sort((a, b) => a.pct - b.pct || a.place - b.place);
    });
  }

  /* ---------- badges ---------- */
  const isSkill = d => { const D = DISCIPLINES[d]; return !!(D && !D.boss && D.tab === "Skills"); };
  const TIERS = [[100, "100 world records", "c4"], [50, "50 world records", "c3"], [25, "25 world records", "c2"], [10, "10 world records", "c1"], [1, "World record holder", "c0"]];
  function badges(keys) {
    const want = new Set(keys);
    return Promise.all([P.all(), P.linked()]).then(([list, linked]) => {
      const owner = k => { const l = linked.get(k); return l && l.user_id ? "u:" + l.user_id : "n:" + k; };
      const me = owner(keys[0]);
      // world records per person, once per race (a main and an alt tied on one race count once)
      const wrs = new Map();   // person -> Map(slug -> entry)
      const places = new Map(); // person -> Set(slug) of 2-10 places
      list.forEach(e => {
        if (!e.race) return;
        const o = want.has(e.key) ? me : owner(e.key);
        if (e.place === 1) { if (!wrs.has(o)) wrs.set(o, new Map()); wrs.get(o).set(e.race.slug, e); }
        else { if (!places.has(o)) places.set(o, new Set()); places.get(o).add(e.race.slug); }
      });
      const mine = [...(wrs.get(me) || new Map()).values()];
      const out = [];
      const add = (id, label, desc, cls, icon) => out.push({ id, label, desc, cls, icon });

      const n = mine.length, tier = TIERS.find(([k]) => n >= k);
      if (tier) add("wr" + tier[0], tier[1], `Holds ${n} world record${n === 1 ? "" : "s"}`, "wr " + tier[2], tier[0] === 1 ? "WR" : String(tier[0]));

      // #1 in the Rankings (most world records overall)
      let top = 0, topWho = [];
      wrs.forEach((m, o) => { if (m.size > top) { top = m.size; topWho = [o]; } else if (m.size === top) topWho.push(o); });
      if (n && topWho.includes(me)) add("rank1", "#1 in the Rankings", "Most world records of any player", "gold", "#1");

      // all-rounder: a world record in all four groups
      const groups = new Set(mine.map(e => groupOf[e.race.discipline]).filter(g => Object.values(GROUPS).includes(g)));
      if (groups.size === 4) add("allround", "All-rounder", "World records in Street Racing, Offroad, Freestyle and Pro Racing", "violet", "4");

      const bosses = mine.filter(e => DISCIPLINES[e.race.discipline] && DISCIPLINES[e.race.discipline].boss).length;
      if (bosses) add("boss", "Boss slayer", `World record on ${bosses} boss race${bosses === 1 ? "" : "s"}`, "red", "B");

      const skills = mine.filter(e => { const D = DISCIPLINES[e.race.discipline]; return D && !D.boss && D.tab === "Skills"; }).length;
      if (skills >= 10) add("skills", "Skills specialist", `${skills} skill world records`, "pink", "SK");

      // discipline / skill king: holds at least 80% of its world records (counted out of every race in it)
      const per = new Map();   // discipline -> Map(person -> count)
      wrs.forEach((m, o) => m.forEach(e => {
        const d = e.race.discipline; if (!per.has(d)) per.set(d, new Map());
        per.get(d).set(o, (per.get(d).get(o) || 0) + 1);
      }));
      const kings = [];
      const total = {};
      (typeof RACES !== "undefined" ? RACES : []).forEach(r => { total[r.discipline] = (total[r.discipline] || 0) + 1; });
      per.forEach((counts, d) => {
        const mineN = counts.get(me) || 0, all = total[d] || 0, D = DISCIPLINES[d];
        if (!D || D.boss || all < 2 || mineN < 2 || mineN / all < 0.8) return;
        kings.push({ text: `${D.section || D.label} (${mineN} of ${all})`, skill: isSkill(d) });
      });
      // the word follows what they rule: skills, disciplines (races), or both
      const kSkills = kings.filter(k => k.skill).length, kRaces = kings.length - kSkills;
      const word = n => kRaces && kSkills ? (n === 1 ? "discipline or skill" : "disciplines & skills") : kSkills ? (n === 1 ? "skill" : "skills") : (n === 1 ? "discipline" : "disciplines");
      if (kings.length === 1) add("king", `${kings[0].text.replace(/ \(.*\)$/, "")} king`, "Holds at least 80% of the world records in " + kings[0].text, "gold", "♛");
      else if (kings.length) add("king", `King of ${kings.length} ${word(kings.length)}`, "Holds at least 80% of the world records in: " + kings.map(k => k.text).join(", "), "gold", "♛");

      const top10 = new Set([...(places.get(me) || []), ...mine.map(e => e.race.slug)]).size;
      if (top10 >= 50) add("top10", "Top-10 regular", `On ${top10} leaderboards`, "blue", "10");
      return out;
    });
  }
  const badgeHtml = list => list.map(b => `<span class="hb ${b.cls}" title="${esc(b.desc)}"><i>${esc(b.icon)}</i>${esc(b.label)}</span>`).join("");

  return { hitList, badges, badgeHtml, valueOf };
})();

/* Account page: "Your hit list" (claims.js isn't needed: reads the player's verified names itself) */
HUB_ACHIEVE.mountHitList = async function (el, { sb }) {
  const esc = s => String(s == null ? "" : s).replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const head = extra => `<div class="pf-h"><h2>Records within reach</h2>${extra ? `<span class="pp-count">${extra}</span>` : ""}</div>`;
  const { data: claims } = await sb.from("claims").select("player_name").eq("status", "approved");
  const names = (claims || []).map(c => c.player_name);
  if (!names.length) {
    el.innerHTML = head("") + `<div class="pf-box hl-box hl-locked"><b>Your hit list unlocks with a verified name</b>
      <p>Once your leaderboard name is verified, this shows every race where you're 2nd–10th, sorted by how close you are to the world record, so you know exactly which records to go for next.</p></div>`;
    return;
  }
  el.innerHTML = head("") + `<div class="pf-box hl-box"><p class="cl-dim">Loading your places…</p></div>`;
  const list = await HUB_ACHIEVE.hitList(names.map(HUB_PLAYERS.key));
  const box = el.querySelector(".hl-box");
  if (!list.length) { box.innerHTML = `<p class="cl-dim">No 2nd–10th places right now. Every leaderboard you're on, you're on top.</p>`; return; }
  let shown = 8;
  const row = h => {
    const D = DISCIPLINES[h.race.discipline] || {};
    return `<a class="hl-r" href="race.html?race=${encodeURIComponent(h.race.slug)}">
      <span class="hl-place">${h.place}</span>
      <span class="hl-race"><b>${esc(h.race.sheetEvent || h.race.name)}</b><small>${esc(D.label || "")}${h.holder ? ` · WR ${esc(h.holder)}${h.wr ? " · " + esc(h.wr) : ""}` : ""}</small></span>
      <span class="hl-you"><small>You${names.length > 1 ? " (" + esc(h.name) + ")" : ""}</small>${esc(h.mine || "–")}</span>
      <span class="hl-gap">${h.gap ? esc(h.gap) : "–"}<small>${isFinite(h.pct) ? (h.pct < 0.1 ? "<0.1" : h.pct.toFixed(h.pct < 10 ? 1 : 0)) + "% off" : ""}</small></span></a>`;
  };
  function draw() {
    el.querySelector(".pp-count") || el.querySelector(".pf-h").insertAdjacentHTML("beforeend", `<span class="pp-count"></span>`);
    el.querySelector(".pp-count").textContent = `${list.length} record${list.length === 1 ? "" : "s"} within reach`;
    box.innerHTML = `<p class="hl-intro">Every race where you're 2nd–10th, closest to the world record first.</p>
      <div class="hl-list">${list.slice(0, shown).map(row).join("")}</div>
      ${list.length > shown ? `<button type="button" class="pf-btn hl-more">Show all ${list.length}</button>` : ""}`;
    const more = box.querySelector(".hl-more"); if (more) more.onclick = () => { shown = list.length; draw(); };
  }
  draw();
};

/* Badges row under a player's name (account page and public profile) */
HUB_ACHIEVE.mountBadges = function (el, names) {
  if (!el || !names || !names.length) return;
  HUB_ACHIEVE.badges(names.map(HUB_PLAYERS.key)).then(b => { el.innerHTML = HUB_ACHIEVE.badgeHtml(b); el.hidden = !b.length; }).catch(() => {});
};

/* Personal hit list: the races and skills a player starred (☆ on a leaderboard), with the world record and
   the player's own place on each. Private until the player makes it public.
   owner: true on your own account page / profile (remove stars, switch public or private)
   stars: [{ race_slug, created_at }] for someone else's public list (from public_hit_list) */
HUB_ACHIEVE.mountStars = async function (el, { sb, owner = false, stars = null, names = [], isPublic = false, verified = true, who = "" }) {
  if (!el) return;
  const esc = s => String(s == null ? "" : s).replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  el.id = el.id || "stars";
  let list = stars;
  if (owner) {
    const { data, error } = await sb.from("hit_stars").select("race_slug, created_at").order("created_at", { ascending: false });
    if (error) {
      el.innerHTML = `<div class="pf-h"><h2>Personal hit list</h2></div><div class="pf-box"><p class="cl-dim">${/hit_stars|relation|does not exist/i.test(error.message || "") ? "The personal hit list isn't switched on yet (Supabase personal hit list update needed)." : "Couldn't load your hit list. Refresh to try again."}</p></div>`;
      return;
    }
    list = data || [];
  }
  list = (list || []).map(s => ({ ...s, race: RACES.find(r => r.slug === s.race_slug || r.oldSlug === s.race_slug) })).filter(s => s.race);
  if (!owner && !list.length) { el.innerHTML = ""; return; }   // private, or nothing starred

  const keys = new Set(names.map(HUB_PLAYERS.key));
  const all = await HUB_PLAYERS.all().catch(() => []);
  const bySlug = new Map();
  all.forEach(e => { if (!e.race) return; const a = bySlug.get(e.race.slug) || []; a.push(e); bySlug.set(e.race.slug, a); });

  const FAM_C = { st: "#ffcf1a", of: "#fb841d", fs: "#fd2375", pr: "#29cbf2", xt: "#09c83d" };
  const famColor = d => { const f = typeof HUB_SETTINGS !== "undefined" && HUB_SETTINGS.FAMILIES.find(f => f.disc.concat(f.skill).some(x => x[0] === d)); return f ? FAM_C[f.cls] : "#ffcf1a"; };
  const card = s => {
    const r = s.race, D = DISCIPLINES[r.discipline] || {}, rows = (bySlug.get(r.slug) || []).slice().sort((a, b) => a.place - b.place);
    const wr = rows.filter(e => e.place === 1), mine = rows.find(e => keys.has(e.key));
    const fmt = t => { t = String(t || "").replace(/\s*[ᯓ≂➤]+/g, "").trim(); return typeof HUB_SETTINGS !== "undefined" && D.format ? HUB_SETTINGS.units(t, D.format) : t; };
    const you = !names.length ? "" : mine ? (mine.place === 1 ? `<span class="hs-you wr">World record${wr.length > 1 ? " (tied)" : ""}</span>` : `<span class="hs-you">#${mine.place}${mine.time ? " · " + esc(fmt(mine.time)) : ""}</span>`) : `<span class="hs-you none">Not on the board yet</span>`;
    return `<div class="hs-card" data-slug="${esc(r.slug)}">
      <a class="hs-link" href="race.html?race=${encodeURIComponent(r.slug)}">
        <span class="hs-img"><img src="${esc(r.image)}" alt="" loading="lazy"></span>
        <span class="hs-txt"><small style="--c:${famColor(r.discipline)}">${esc(D.label || D.section || "")}</small><b>${esc(r.sheetEvent || r.name)}</b>
          <span class="hs-wr">${wr.length ? `WR ${esc(wr.length > 2 ? wr.length + " players tied" : wr.map(e => e.name).join(" / "))}${wr[0].time ? " · " + esc(fmt(wr[0].time)) : ""}` : "WR: too many ties"}</span>${you}</span></a>
      ${owner ? `<button type="button" class="hs-unstar" title="Remove from your hit list" aria-label="Remove ${esc(r.sheetEvent || r.name)} from your hit list">★</button>` : ""}
    </div>`;
  };
  let pub = isPublic;
  function draw() {
    const count = `${list.length} starred`;
    el.innerHTML = `<div class="pf-h"><h2>Personal hit list</h2><span class="pp-count">${count}</span>
        ${owner ? `<div class="hs-vis" role="group" aria-label="Who can see your hit list"><button type="button" data-v="0" class="${pub ? "" : "on"}">🔒 Private</button><button type="button" data-v="1" class="${pub ? "on" : ""}">🔑 Public</button></div>` : ""}</div>
      <div class="pf-box hs-box">
        ${owner ? `<p class="hs-intro">${pub ? (verified ? "🔑 Public: anyone can see this list on your profile." : "🔑 Public: it shows on your profile once you have a verified name.") : "🔒 Private: only you can see this list."} Star any race or skill with <b>☆ Star</b> on its leaderboard to add it.</p>` : `<p class="hs-intro">Races and skills ${esc(who || "this player")} is going for.</p>`}
        ${list.length ? `<div class="hs-grid">${list.map(card).join("")}</div>` : `<p class="cl-dim">Nothing starred yet. Open any leaderboard and press ☆ Star.</p>`}
      </div>`;
    if (!owner) return;
    el.querySelectorAll(".hs-vis button").forEach(b => b.onclick = async () => {
      const want = b.dataset.v === "1"; if (want === pub) return;
      const { error } = await sb.rpc("set_hitlist_public", { make_public: want });
      if (error) { el.querySelector(".hs-intro").textContent = /set_hitlist_public|function/i.test(error.message || "") ? "Switching it public needs the Supabase personal hit list update." : "Couldn't save. Try again."; return; }
      pub = want; draw();
    });
    el.querySelectorAll(".hs-unstar").forEach(b => b.onclick = async () => {
      const slug = b.closest(".hs-card").dataset.slug;
      if (!b.dataset.sure) { b.dataset.sure = "1"; b.classList.add("sure"); b.textContent = "Remove?"; setTimeout(() => { if (b.isConnected) { delete b.dataset.sure; b.classList.remove("sure"); b.textContent = "★"; } }, 3000); return; }
      b.disabled = true;
      const { data, error } = await sb.rpc("toggle_star", { slug });
      if (error || data) { b.disabled = false; return; }
      list = list.filter(s => s.race.slug !== slug); draw();
    });
  }
  draw();
  if (owner && location.hash === "#stars") setTimeout(() => el.scrollIntoView({ block: "start" }), 300);
};

/* The link box to a personal hit list (account page and profiles), like the Tied records box */
HUB_ACHIEVE.mountHitLink = function (el, { kind = "star", href = "", count = 0, isPublic = false, owner = true, who = "" }) {
  if (!el) return;
  const esc = s => String(s == null ? "" : s).replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const L = HUB_PLAYERS.LISTS[kind], fav = kind === "fav";
  const many = n => n === 1 ? "1 race or skill" : n + " races and skills";
  el.innerHTML = `
    <div class="pf-h"><h2>${L.Title}</h2></div>
    <a class="pf-box ti-link hs-link-box${fav ? " fav" : ""}" href="${href || L.page}">
      <span><b>${owner ? "Your " + L.title : esc(who) + "'s " + L.title}</b><small>${owner
        ? (fav ? `Races and skills you favorited with ♡ on their leaderboard or panel (up to ${L.max}). ${count ? count + " of " + L.max + " · " : ""}`
               : `Races and skills you starred with ☆ on their leaderboard or panel. ${count ? (count === 1 ? "1 starred" : count + " starred") + " · " : ""}`)
          + (isPublic ? "🔑 Public: shown on your profile." : "🔒 Private: only you can see it.")
        : fav ? `${esc(who)}'s ${count === 1 ? "favorite race or skill" : count + " favorite races and skills"}.` : `${many(count)} ${esc(who)} is going for.`}</small></span>
      <i aria-hidden="true">→</i></a>`;
};

/* hit-list.html: one player's personal hit list, as panels. ?id=<account> for someone else's public list;
   without it, your own (with the Private / Public switch). */
HUB_ACHIEVE.mountHitPage = async function (el, { title, crumbs, back, kind = "star" } = {}) {
  if (!el) return;
  const L = HUB_PLAYERS.LISTS[kind], fav = kind === "fav";
  const esc = s => String(s == null ? "" : s).replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const box = msg => {
    const m = document.querySelector("main.dp-main");
    if (m && !m.dataset.bgMode && HUB_PLAYERS.applyBg) HUB_PLAYERS.applyBg(null);   // no player background to show: the default
    el.innerHTML = `<div class="ac-box">${msg}</div>`;
  };
  for (let i = 0; i < 25 && !window.HUB_ACCOUNT; i++) await new Promise(r => setTimeout(r, 200));
  const sb = window.HUB_ACCOUNT && HUB_ACCOUNT.sb;
  if (!sb) return box(`<h2>Couldn't load</h2><p>Refresh the page to try again.</p>`);
  let me = null;
  try { const { data } = await sb.auth.getSession(); me = data && data.session && data.session.user; } catch (e) {}
  const id = new URLSearchParams(location.search).get("id");
  const owner = !id || (me && me.id === id);
  let colors = [];
  const setTitle = name => {
    const t = (name ? name + "'s " : "") + L.title;
    if (title) {
      // the player's display name, in their name color / gradient (like their profile header)
      title.innerHTML = name ? `<span class="hl-name${/[\u{1D400}-\u{1D7FF}\u{1F100}-\u{1F1FF}\u24B6-\u24E9\uFF21-\uFF5A]/u.test(name) ? " fancy" : ""}">${esc(name)}</span>'s ${L.title}` : L.Title;
      const n = title.querySelector(".hl-name");
      if (n && typeof HUB_SETTINGS !== "undefined" && HUB_SETTINGS.paintName) HUB_SETTINGS.paintName(n, ...colors);
    }
    document.title = t.charAt(0).toUpperCase() + t.slice(1) + " | The Crew 2's Official Online Leaderboard HUB";
  };

  let stars = [], names = [], who = "", pub = false, verified = false;
  if (owner) {
    if (!me) { setTitle(""); return box(fav ? `<h2>Sign in to see your favorites</h2><p>Heart up to ${L.max} races and skills with ♡ on their leaderboard or panel and they'll be collected here. <a href="account.html">Sign in with Discord</a></p>`
                                            : `<h2>Sign in to see your personal hit list</h2><p>Star races and skills with ☆ on their leaderboard or panel and they'll be collected here. <a href="account.html">Sign in with Discord</a></p>`); }
    // your own order first (favorites can be dragged around), then newest first
    const listQuery = () => L.reorder
      ? sb.from(L.table).select("race_slug, created_at, position").order("position", { ascending: true, nullsFirst: true }).order("created_at", { ascending: false })
          .then(r => r.error ? sb.from(L.table).select("race_slug, created_at").order("created_at", { ascending: false }) : r)
      : sb.from(L.table).select("race_slug, created_at").order("created_at", { ascending: false });
    const [st, pr, cl] = await Promise.all([
      listQuery(),
      sb.from("profiles").select("*").eq("id", me.id).maybeSingle(),
      sb.from("claims").select("player_name").eq("status", "approved")]);
    if (st.error) return box(`<h2>Not switched on yet</h2><p>${fav ? "Favorites need" : "The personal hit list needs"} the ${L.sql} update.</p>`);
    stars = st.data || []; names = (cl.data || []).map(c => c.player_name); verified = names.length > 0;
    const p = pr.data || {}; pub = HUB_PLAYERS.listPublic(L, p);
    if (HUB_PLAYERS.applyBg) HUB_PLAYERS.applyBg(p); colors = [p.name_color, p.name_color2, p.name_color3];
    const m = me.user_metadata || {};
    who = p.display_name || p.discord_name || (m.custom_claims && m.custom_claims.global_name) || m.full_name || m.name || "Your";
  } else {
    const p = await HUB_PLAYERS.profile(id).catch(() => null);
    if (!p) { setTitle(""); return box(`<h2>Player not found</h2><p>Only verified players have a public profile.</p>`); }
    who = p.display_name || p.discord_name || (p.names || [])[0] || "Player"; names = p.names || [];
    if (HUB_PLAYERS.applyBg) HUB_PLAYERS.applyBg(p);
    colors = [p.name_color, p.name_color2, p.name_color3];
    if (back) back.href = HUB_PLAYERS.profileUrl(id);
    if (crumbs) crumbs.innerHTML = `<a href="index.html">Home</a><span>›</span><a href="${HUB_PLAYERS.profileUrl(id)}">${esc(who)}</a><span>›</span>${L.Title}`;
    const { data } = await sb.rpc(L.publicList, { pid: id });
    stars = data || [];
    setTitle(who);
    if (!stars.length) return box(fav ? `<h2>No favorites to show</h2><p>${esc(who)} has made their favorites private, or hasn't picked any yet.</p><p><a href="${HUB_PLAYERS.profileUrl(id)}">Back to ${esc(who)}'s profile</a></p>`
                                      : `<h2>This hit list is private</h2><p>${esc(who)} hasn't made their personal hit list public, or hasn't starred anything yet.</p><p><a href="${HUB_PLAYERS.profileUrl(id)}">Back to ${esc(who)}'s profile</a></p>`);
  }
  setTitle(who);

  const list = stars.map(s => ({ ...s, race: RACES.find(r => r.slug === s.race_slug || r.oldSlug === s.race_slug) })).filter(s => s.race);
  const keys = new Set(names.map(HUB_PLAYERS.key));
  const all = await HUB_PLAYERS.all().catch(() => []);
  const bySlug = new Map();
  all.forEach(e => { if (!e.race) return; const a = bySlug.get(e.race.slug) || []; a.push(e); bySlug.set(e.race.slug, a); });
  const clean = t => String(t || "").replace(/\s*[ᯓ≂➤]+/g, "").trim();

  /* boss panels: where the blank "WORLD RECORD:" line sits (top, height, picture height), as in js/boss-records.js */
  const BOSS_LINE = {
    "images/sr-keys-to-the-city.jpg": [906, 48, 1129], "images/boss-the-switch.jpg": [906, 48, 1129],
    "images/boss-mutual-benefit.jpg": [903, 48, 1125], "images/boss-beat-the-duke.jpg": [907, 48, 1129]
  };
  const panel = s => {
    const r = s.race, D = DISCIPLINES[r.discipline] || {}, rows = (bySlug.get(r.slug) || []).slice().sort((a, b) => a.place - b.place);
    const wr = rows.filter(e => e.place === 1), mine = rows.find(e => keys.has(e.key));
    const fmt = t => { t = clean(t); return typeof HUB_SETTINGS !== "undefined" && D.format ? HUB_SETTINGS.units(t, D.format) : t; };
    const you = !names.length ? "" : mine ? (mine.place === 1 ? `<span class="hs-you wr">${owner ? "Your" : esc(who) + "'s"} world record${wr.length > 1 ? " (tied)" : ""}</span>` : `<span class="hs-you">${owner ? "You" : esc(who)}: #${mine.place}${mine.time ? " · " + esc(fmt(mine.time)) : ""}</span>`) : `<span class="hs-you none">${owner ? "You're" : esc(who) + " is"} not on the board yet</span>`;
    return `<div class="hp-item" data-slug="${esc(r.slug)}">
      <a class="race-tile${r.image !== D.placeholder || D.boss ? " rec-card" : ""}" href="race.html?race=${encodeURIComponent(r.slug)}" title="${esc(r.sheetEvent || r.name)}"><img src="${esc(r.image)}" alt="${esc(r.sheetEvent || r.name)}" loading="lazy" draggable="false"></a>
      <div class="hp-info"><small>${esc(D.label || D.section || "")}</small>
        <span class="hs-wr">${wr.length ? `WR ${esc(wr.length > 2 ? wr.length + " players tied" : wr.map(e => e.name).join(" / "))}${wr[0].time ? " · " + esc(fmt(wr[0].time)) : ""}` : "WR: too many ties"}</span>${you}</div>
    </div>`;
  };
  function draw() {
    el.innerHTML = `
      <div class="hp-bar">
        <span class="hp-count">${fav ? `${list.length} of ${L.max} favorites` : list.length === 1 ? "1 starred" : list.length + " starred"}</span>
        ${owner ? `<span class="hp-note">${pub ? (verified ? "🔑 Public: anyone can see this list on your profile." : "🔑 Public: it shows on your profile once you have a verified name.") : "🔒 Private: only you can see this list."}</span>
        <div class="hs-vis" role="group" aria-label="Who can see your ${L.title}"><button type="button" data-v="0" class="${pub ? "" : "on"}">🔒 Private</button><button type="button" data-v="1" class="${pub ? "on" : ""}">🔑 Public</button></div>` : ""}
      </div>
      ${owner && L.reorder && list.length > 1 ? `<p class="hp-hint" aria-live="polite">Press and hold a panel, then drag it to change the order.</p>` : ""}
      ${list.length ? `<div class="hp-grid">${list.map(panel).join("")}</div>`
        : fav ? `<div class="ac-box"><h2>No favorites yet</h2><p>Hover over any event or skill panel and press the ♡, or use ♡ Favorite on a leaderboard. You can pick up to ${L.max}.</p></div>`
        : `<div class="ac-box"><h2>Nothing starred yet</h2><p>Hover over any event or skill panel and press the ☆, or use ☆ Star on a leaderboard. Starred races and skills show up here.</p></div>`}`;
    // the world record on each panel, like the event lists
    if (typeof SHEET_SYNC !== "undefined") el.querySelectorAll(".hp-item").forEach(it => {
      const s = list.find(x => x.race.slug === it.dataset.slug), r = s.race, D = DISCIPLINES[r.discipline] || {};
      if ((r.image === D.placeholder && !D.boss) || !r.sheetEvent) return;
      SHEET_SYNC.getRecord(D.section, r.sheetEvent, D.tab || "Events").then(rec => {
        let t = rec && rec.time ? String(rec.time) : "";
        const u = typeof HUB_SETTINGS !== "undefined" && rec ? HUB_SETTINGS.panel(rec.time, rec.time2, D.format) : null;
        if (u !== null) t = u;
        else t = t.split("|")[0].replace(/\s*\([^)]*\)/g, "").replace(/PTS?$/i, "PTS").replace(/^(\d):(\d\d\.\d+)$/, "0$1:$2").trim();
        if (!t) return;
        if (u === null && /^[\d.,]+$/.test(t)) t += D.format === "mph" ? "MPH" : D.format === "yd" ? "yd" : "PTS";
        const span = document.createElement("span");
        span.className = "rec-text" + (t.length > 17 ? " longest" : t.length > 15 ? " longer" : t.length > 12 ? " long" : "");
        span.textContent = t;
        const line = BOSS_LINE[r.image];   // boss panels have their record line in a different spot
        if (line) { span.style.top = (line[0] / line[2] * 100) + "%"; span.style.height = (line[1] / line[2] * 100) + "%"; }
        it.querySelector(".race-tile").appendChild(span);
      }).catch(() => {});
    });
    if (!owner) return;
    el.querySelectorAll(".hs-vis button").forEach(b => b.onclick = async () => {
      const want = b.dataset.v === "1"; if (want === pub) return;
      const { error } = await sb.rpc(L.setPublic, { make_public: want });
      if (error) { el.querySelector(".hp-note").textContent = "Couldn't save. Try again."; return; }
      pub = want; draw();
    });
    if (L.reorder && list.length > 1) wireDrag();
  }

  /* Rearranging (your favorites): press and hold a panel (about a third of a second, without moving), then
     drag it; the other panels make room as it passes. Letting go saves the order. A quick click still opens
     the leaderboard, and a swipe still scrolls the page on phones. */
  function wireDrag() {
    const grid = el.querySelector(".hp-grid"), hint = el.querySelector(".hp-hint");
    if (!grid) return;
    let timer = 0, start = null, drag = null, stopClick = false, scrollT = 0, lastY = 0;
    const order = () => [...grid.querySelectorAll(":scope > .hp-item")].map(it => it.dataset.slug);
    const cancel = () => { clearTimeout(timer); start = null; };
    grid.addEventListener("pointerdown", e => {
      const it = e.target.closest(".hp-item");
      if (!it || it.parentNode !== grid || e.button > 0 || e.target.closest("button")) return;
      start = { x: e.clientX, y: e.clientY, it, id: e.pointerId, before: order().join() };
      clearTimeout(timer);
      timer = setTimeout(() => {
        if (!start) return;
        drag = start.it;
        drag.classList.add("hp-drag"); grid.classList.add("hp-sorting");
        try { grid.setPointerCapture(start.id); } catch (err) {}
        if (navigator.vibrate) try { navigator.vibrate(12); } catch (err) {}
        if (hint) hint.textContent = "Drag it where you want it, then let go.";
      }, 320);
    });
    grid.addEventListener("pointermove", e => {
      if (!start) return;
      if (!drag) { if (Math.hypot(e.clientX - start.x, e.clientY - start.y) > 8) cancel(); return; }   // moved first: a scroll or a click
      e.preventDefault();
      lastY = e.clientY;
      const over = document.elementFromPoint(e.clientX, e.clientY), t = over && over.closest(".hp-item");
      if (t && t !== drag && t.parentNode === grid) {
        const items = [...grid.children], a = items.indexOf(drag), b = items.indexOf(t);
        grid.insertBefore(drag, a < b ? t.nextSibling : t);
      }
      // near the top or bottom of the screen: scroll along
      if (!scrollT) scrollT = setInterval(() => {
        if (!drag) { clearInterval(scrollT); scrollT = 0; return; }
        const edge = 70, d = lastY < edge ? -(edge - lastY) : lastY > innerHeight - edge ? lastY - (innerHeight - edge) : 0;
        if (d) scrollBy(0, Math.max(-24, Math.min(24, d / 2)));
      }, 16);
    });
    const end = async () => {
      clearTimeout(timer);
      const d = drag, before = start && start.before;
      start = null; drag = null;
      clearInterval(scrollT); scrollT = 0;
      if (!d) return;
      d.classList.remove("hp-drag"); grid.classList.remove("hp-sorting");
      stopClick = true; setTimeout(() => { stopClick = false; }, 80);
      const now = order();
      if (now.join() === before) { if (hint) hint.textContent = "Press and hold a panel, then drag it to change the order."; return; }
      list.sort((x, y) => now.indexOf(x.race.slug) - now.indexOf(y.race.slug));
      if (hint) hint.textContent = "Saving the new order…";
      const { error } = await sb.rpc(L.reorder, { slugs: now });
      if (hint) hint.textContent = error ? (/reorder|function/i.test(error.message || "") ? "Reordering isn't switched on yet (Supabase favorites update needed)." : "Couldn't save the order. Try again.")
                                         : "Order saved ✓";
    };
    grid.addEventListener("pointerup", end);
    grid.addEventListener("pointercancel", end);
    grid.addEventListener("click", e => { if (stopClick) { e.preventDefault(); e.stopPropagation(); } }, true);   // letting go isn't a click
    grid.addEventListener("contextmenu", e => { if (start || drag) e.preventDefault(); });                        // no long-press menu on phones
    grid.addEventListener("touchmove", e => { if (drag) e.preventDefault(); }, { passive: false });               // the page doesn't scroll under the finger
    grid.addEventListener("dragstart", e => e.preventDefault());
  }
  draw();
};
