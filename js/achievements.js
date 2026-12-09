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
  const head = extra => `<div class="pf-h"><h2>Your hit list</h2>${extra ? `<span class="pp-count">${extra}</span>` : ""}</div>`;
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
