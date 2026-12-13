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
          <span class="hs-wr">${wr.length ? `WR ${esc(wr.map(e => e.name).join(" / "))}${wr[0].time ? " · " + esc(fmt(wr[0].time)) : ""}` : "WR: too many ties"}</span>${you}</span></a>
      ${owner ? `<button type="button" class="hs-unstar" title="Remove from your hit list" aria-label="Remove ${esc(r.sheetEvent || r.name)} from your hit list">★</button>` : ""}
    </div>`;
  };
  let pub = isPublic;
  function draw() {
    const count = `${list.length} starred`;
    el.innerHTML = `<div class="pf-h"><h2>Personal hit list</h2><span class="pp-count">${count}</span>
        ${owner ? `<div class="hs-vis" role="group" aria-label="Who can see your hit list"><button type="button" data-v="0" class="${pub ? "" : "on"}">🔒 Private</button><button type="button" data-v="1" class="${pub ? "on" : ""}">Public</button></div>` : ""}</div>
      <div class="pf-box hs-box">
        ${owner ? `<p class="hs-intro">${pub ? (verified ? "Public: anyone can see this list on your profile." : "Public: it shows on your profile once you have a verified name.") : "Private: only you can see this list."} Star any race or skill with <b>☆ Star</b> on its leaderboard to add it.</p>` : `<p class="hs-intro">Races and skills ${esc(who || "this player")} is going for.</p>`}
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
