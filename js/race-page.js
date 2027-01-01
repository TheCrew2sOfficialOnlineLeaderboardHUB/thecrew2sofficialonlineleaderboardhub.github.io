/* Builds the leaderboard on race.html from the ?race= part of the address.
   1st place (and the WORLD line) come live from The Big Sheet; places 2-10 stay empty
   until a race is given its own list. */
(function () {
  const DEFAULT_AVATAR = "images/default-avatar-clear.svg";   // see-through, like the game: the board shows behind it
  // Pictures for names that aren't linked to an account (key: the name, lower case)
  const NAME_AVATARS = { "emcdud#1837": "images/avatar-emcdud-stadia.jpg" };
  const nameAvatar = n => NAME_AVATARS[String(n || "").trim().toLowerCase()] || "";
  /* class icons, in the order they sit (top to bottom) in images/class-icons.png; classes not listed keep the text badge */
  const CLASS_ICONS = ["A", "AB", "AR", "DD", "DF", "DR", "HC", "HT", "JS", "MT", "MX", "PB", "RR", "RX", "SR", "TC"];

  /* Places 1-10 start empty. 1st place is filled in live from The Big Sheet;
     2nd-8th show only the rank, default picture, SR badge and level until real data is added
     (give a race its own list with  leaderboard: { players: [ { name, car, time }, ... ] }  in js/street-races.js). */
  const EMPTY = { name: "", car: "", time: "" };
  const PLACES = 10;   // leaderboard length (1st from The Big Sheet, 2nd-10th from the places sheet)
  const SAMPLE_LEADERBOARD = { players: Array.from({ length: PLACES }, () => ({ ...EMPTY })) };

  const esc = s => String(s).replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const slug = new URLSearchParams(location.search).get("race");
  const races = typeof RACES !== "undefined" ? RACES : [];
  const race = races.find(r => r.slug === slug) || races.find(r => r.oldSlug === slug);   // old numbered links still work
  if (race && race.slug !== slug) history.replaceState(null, "", "race.html?race=" + encodeURIComponent(race.slug) + location.hash);
  const box = document.getElementById("content");

  if (!race) {
    document.title = "Race not found | The Crew 2's Official Online Leaderboard HUB";
    box.innerHTML = `<div class="race-missing display">RACE NOT FOUND<br><a href="street-race.html">Back to Street Racing</a></div>`;
    return;
  }
  document.title = (race.sheetEvent || race.name) + " | The Crew 2's Official Online Leaderboard HUB";   // tab shows the event name, e.g. "New York"
  const canon = document.createElement("link"); canon.rel = "canonical";
  canon.href = location.origin + location.pathname + "?race=" + encodeURIComponent(race.slug); document.head.appendChild(canon);
  const D = DISCIPLINES[race.discipline];
  // Boss races can be opened from their discipline page or from Bosses: BACK returns to whichever it came from
  const back = document.querySelector(".back-btn");
  const cameFromBosses = /\/bosses\.html(\?|#|$)/.test(document.referrer || "");
  if (back) back.href = cameFromBosses ? "bosses.html" : D.eventsPage;
  // breadcrumb on the new layout: Home > (Bosses or the events page) > this race
  const crumbs = document.getElementById("raceCrumbs");
  if (crumbs) {
    const esc2 = t => String(t).replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
    const mid = cameFromBosses ? ["Bosses", "bosses.html"] : [D.tab === "Skills" ? race.name.replace(/\s*\d+$/, "") + "s" : D.label + " Events", D.eventsPage];
    if (D.boss && !cameFromBosses) mid[0] = { "street-race.html": "Street Racing", "offroad.html": "Offroad", "freestyle.html": "Freestyle", "pro-racing.html": "Pro Racing", "live-xtrem-events.html": "Live Xtrem" }[D.eventsPage] || D.label;
    crumbs.innerHTML = `<a href="index.html">Home</a><span>›</span><a href="${mid[1]}">${esc2(mid[0])}</a><span>›</span>${esc2(race.sheetEvent || race.name)}`;   // the real event / skill name, not "Street Race 1"
  }
  // discipline colour for the corners and the badge (Street yellow unless set)
  const root = document.documentElement.style;
  if (D.accent) root.setProperty("--accent", D.accent);
  // the footer's top line: this discipline's colour only (Live Xtrem's corner is black, so its line is the Live Xtrem green)
  root.setProperty("--foot-line", race.discipline === "live-xtrem" ? "#09c83d" : D.accent || "#ffd41b");
  if (D.onAccent) root.setProperty("--on-accent", D.onAccent);
  if (D.backColor) root.setProperty("--back", D.backColor);
  if (D.highlight) { root.setProperty("--hl-a", D.highlight[0]); root.setProperty("--hl-b", D.highlight[1]); }

  const mainSaved = (race.leaderboard || SAMPLE_LEADERBOARD).players;
  /* Main / Solo: the main leaderboards (The Big Sheet + the 2-10 sheet) or the solo ones (the solo sheet +
     its own 2-10 sheet). Every leaderboard opens on Main. Only a link copied with SHARE while on Solo (?s=solo) opens
     on Solo, and that bit is taken straight out of the address, so Back, refresh or a reopened tab is on Main again. Boss races and Live Xtrem
     can't be done in a crew, so they're solo already: no switch, and they always use the main sheets. */
  const soloOK = !D.boss && race.discipline !== "live-xtrem" && race.discipline !== "drift" && (race.discipline !== "air-race" || race.sheetEvent === "The Delivery") &&   // air race: main only, except The Delivery
      // drift scores can't be beaten in a crew, so solo is the same board
    typeof SHEET_SYNC !== "undefined" && !!SHEET_SYNC.getSoloRecord;
  let mode = "main";
  try { localStorage.removeItem("hub-lb-mode"); } catch (e) {}   // an older version remembered the last choice
  {
    const u = new URL(location.href);
    if (u.searchParams.get("s") === "solo") mode = "solo";
    if (u.searchParams.has("s")) { u.searchParams.delete("s"); try { history.replaceState(history.state, "", u.href); } catch (e) {} }
  }
  if (mode !== "solo" || !soloOK) mode = "main";
  let saved = mode === "solo" ? SAMPLE_LEADERBOARD.players : mainSaved;

  /* How a result is shown (two-unit results keep both numbers, as in the sheet):
     speedtraps "447.3 | 719.9" (MPH | KM/H), escapes yards + meters -> "48,036 | 43,924". */
  function formatResult(v, v2) {
    if (!v) return v;
    v = v.replace(/\s*\([^)]*\)/g, "").trim();   // "38,389PTS (Maximum Points)" -> "38,389PTS"
    if (D.format === "mph") return v2 ? `${v.trim()} | ${v2.trim()}` : v.split("|").map(x => x.trim()).filter(Boolean).join(" | ");   // places sheet: MPH + KM/H columns
    if (D.format === "yd") return v2 ? `${v.trim()} | ${v2.trim()}` : v.trim();
    return v;
  }

  /* Units chosen in account settings (Both / MPH / KM/H, Both / YD / M) */
  const unitsOf = t => typeof HUB_SETTINGS !== "undefined" ? HUB_SETTINGS.units(t, D.format) : t;
  const unitLabelOf = l => typeof HUB_SETTINGS !== "undefined" ? HUB_SETTINGS.unitLabel(l, D.format) : l;

  /* Put the sheet's record holder in 1st place. */
  function withLiveRecord(players, live) {
    if (!live || !live.name || !live.time) return players;
    const first = { name: live.name, car: live.car || "", carClass: live.carClass || "", time: formatResult(live.time, live.time2),
                    platform: live.platform || "", summit: live.summit || "", assisted: !!live.assisted,
                    link: /^https?:\/\//i.test(live.link || "") ? live.link : "" };
    const same = p => p.name && p.name.toLowerCase() === live.name.toLowerCase();
    const old1 = players[0] || EMPTY;
    // Saved 1st place is empty or the same player: replace it. Otherwise the old holder moves down to 2nd.
    let rest = (!old1.name || same(old1)) ? players.slice(1) : players;
    rest = rest.filter(p => !same(p));          // never list the record holder twice
    while (rest.length < PLACES - 1) rest.push({ ...EMPTY });
    return [first, ...rest.slice(0, Math.max(PLACES - 1, players.length - 1))];   // past 10 when ties added places
  }

  /* The previous record holder becomes 2nd and everyone else moves down one place. A player listed
     twice keeps their best (first) entry; the current record holder is never listed below 1st.
     When every result is a race time, the places are put in time order as well. */
  /* One entry on the board = name + platform: the same name on two platforms is two rows (two accounts, or one
     player's runs on two platforms). A row with no platform counts as the same entry as that name on any platform. */
  const nameK = p => String(p && p.name || "").replace(/\s+/g, " ").trim().toLowerCase();
  const platK = p => { const x = String(p && p.platform || ""); return /xbox/i.test(x) ? "xbox" : /stadia/i.test(x) ? "stadia" : /play\s*station|^\s*ps/i.test(x) ? "ps" : /^\s*pc\b/i.test(x) ? "pc" : ""; };
  const sameEntry = (a, b) => nameK(a) && nameK(a) === nameK(b) && (!platK(a) || !platK(b) || platK(a) === platK(b));
  const pk = p => nameK(p) + "|" + platK(p);
  function withFormerHolders(board, former, live) {
    const key = n => String(n || "").replace(/\s+/g, " ").trim().toLowerCase();   // exact names, like js/players.js
    const seen = [], list = [];
    const add = p => { if (!nameK(p) || (live && live.name && sameEntry(p, live)) || seen.some(q => sameEntry(p, q))) return; seen.push(p); list.push(p); };
    former.forEach(f => add({ ...EMPTY, ...f, time: formatResult(f.time, f.time2) }));
    board.slice(1).forEach(add);
    // keep the 2-10 sheet's own order: never re-sort it
    while (list.length < PLACES - 1) list.push({ ...EMPTY });
    return [board[0] || { ...EMPTY }, ...list.slice(0, Math.max(PLACES - 1, board.length - 1))];   // past 10 when ties added places
  }

  /* Ties. Everyone with exactly the world record's result is tied for 1st place, however they got there:
       - names written together in the 1st place cell of The Big Sheet: "EMCDUD_YT/Khalid_13_"
       - places on the 2-10 sheet with the world record's result
       - approved tie requests (account page → Ties), while The Big Sheet says "Too many ties"
     In that order: the 1st place cell, then the 2-10 sheet's own order, then tie requests by approval.
     There's no limit: with more tied players than the leaderboard's 10 places, it simply gets longer.
     Equal results share a place anywhere on the board, and the next place follows on without a gap
     (three tied for 1st, then 2nd; two tied for 4th, then 5th). Every place down to 10th still gets a row,
     so a board with shared places has more than 10 rows. */
  const isOpenTie = live => live && /^too many ties$/i.test(String(live.name || "").trim());
  const scoreKey = t => String(t || "").split("|")[0].replace(/\([^)]*\)/g, "").replace(/[^0-9]/g, "").replace(/^0+(?=\d)/, "");
  function withTies(board, live, ties) {
    if (!live || !live.time) return board;
    const key = n => String(n || "").replace(/\s+/g, " ").trim().toLowerCase();   // exact names, like js/players.js
    const wr = scoreKey(live.time), wrTime = formatResult(live.time, live.time2);
    const seen = new Set(), tied = [];
    const add = p => { if (!nameK(p) || [...seen].some(q => sameEntry(p, q))) return; seen.add(p); tied.push({ ...p, rank: 1, tied: true }); };
    // 1. the 1st place cell (one name, or several with "/")
    const first = board[0] || EMPTY;
    // Each holder's platform and run link come from their own row on the 2-10 / runs sheet: The Big Sheet's link
    // belongs to one of them only, so with several names it's never copied to the others.
    if (!isOpenTie(live) && first.name) {
      const names = first.name.split("/").map(n => n.trim()).filter(Boolean), own = (board.holders || []);
      names.forEach(n => {
        const h = own.find(r => nameK(r) === nameK({ name: n }));
        if (h) add({ ...first, name: n, platform: h.platform || first.platform || "", link: h.link || (names.length === 1 ? first.link : ""),
                     summit: h.summit || first.summit, car: h.car || first.car, carClass: h.carClass || first.carClass, assisted: h.assisted || first.assisted });
        else add({ ...first, name: n, link: names.length === 1 ? first.link : "" });
      });
    }
    // 2. the 2-10 sheet: the world record's result
    const rest = board.slice(1).filter(p => p.name && !isOpenTie(p));
    rest.forEach(p => { if (wr && scoreKey(p.time) === wr) add(p); });
    // 3. approved tie requests (only for "Too many ties" records)
    if (isOpenTie(live)) (ties || []).filter(t => t.race_slug === race.slug || (race.oldSlug && t.race_slug === race.oldSlug)).forEach(t => {
      // vehicle, platform and summit come from the tie request ("[DR] Stingray" like the sheets)
      const m = String(t.vehicle || "").match(/^\s*\[([A-Z]+)\]\s*(.*)$/);
      add({ ...EMPTY, name: t.player_name, car: m ? m[2].trim() : (t.vehicle || "").trim(), carClass: m ? m[1] : (t.vehicle ? "" : live.carClass || ""),
            platform: t.platform || "", summit: t.summit || "", time: wrTime, link: /^https:\/\//.test(t.run_link || "") ? t.run_link : "", assisted: !!t.helped, request: true });
    });
    if (!tied.length) return board;                                   // "Too many ties" with nobody named yet
    if (tied.length === 1 && !isOpenTie(live)) tied[0].tied = false;   // just the record holder: no tie
    const others = rest.filter(p => ![...seen].some(q => sameEntry(p, q)));
    /* Equal results always share a place. The next place depends on the "Ranking" setting:
       dense (default): it follows on, 1, 1, 1, 2 … 4, 4, 5, and every place down to 10th gets a row,
                        so a board with shared places has more than 10 rows
       standard:        it counts everyone ahead, 1, 1, 1, 4 … 4, 4, 6
       Either way, places past 10th on the places sheet are shown too (profiles and badges still count the top 10). */
    const standard = typeof HUB_SETTINGS !== "undefined" && HUB_SETTINGS.get().ranking === "standard";
    let rank = 1, prev = null;
    let ranked = others.map((p, i) => {
      const sk = scoreKey(p.time);
      if (!(sk && sk === prev)) rank = standard ? tied.length + i + 1 : rank + 1;
      prev = sk;
      return { ...p, rank };
    });
    // every filled place is shown, past 10th too (places added on the sheet: 11th, 12th …); empty rows only fill up to 10th
    const rows = [...tied, ...ranked];
    for (let r = standard ? rows.length + 1 : rank + 1; r <= PLACES; r++) rows.push({ ...EMPTY, rank: r });
    rows.tieCount = tied.length > 1 || isOpenTie(live) ? tied.length : 0;
    return rows;
  }

  /* Badge + level + vehicle. Skill pages with badgeFromCar use the vehicle's class and its level;
     rows without their own class (empty rows 2-10) use the record car's (1st place). */
  function carLine(p, recordClass) {
    const cls = D.badgeFromCar ? (p.carClass || recordClass || "") : "";
    const badge = cls || D.badge;
    const level = (cls && CLASS_LEVELS[cls]) || D.level || 280;
    /* Races with two vehicles (The Delivery: a plane, then an Alpha GP car) are written "540 V3 / [A] Mark II":
       each "[X]" after a "/" becomes its own class square, like the first one. An empty row shows both squares. */
    const parts = String(p.car || "").split(/\s*\/\s*(?=\[[A-Z]+\])/);
    let more = parts.slice(1).map(x => { const m = x.match(/^\[([A-Z]+)\]\s*(.*)$/);
      return `<span class="lb-sep">/</span>${classTag(m[1])}<b>${secondLevel(m[1])}</b> <span class="lb-carname">${esc(m[2])}</span>`; }).join("");
    const two = SECOND_CLASS[race.sheetEvent];
    if (!p.car && two) more = `<span class="lb-sep">/</span>${classTag(two[0])}<b>${two[1]}</b>`;
    return `${classTag(badge)}<b>${level}</b> <span class="lb-carname">${esc(parts[0])}</span>${more}${assistMark(p)}`;
  }
  // the second vehicle's class on races that use two (shown on empty rows too)
  const SECOND_CLASS = { "The Delivery": ["A", 340] };   // class and level of the second vehicle
  const secondLevel = c => { const two = SECOND_CLASS[race.sheetEvent]; return two && two[0] === c ? two[1] : CLASS_LEVELS[c] || ""; };
  function classTag(badge) {
    const color = CLASS_COLORS[badge];
    const ic = CLASS_ICONS.indexOf(badge);
    return ic >= 0
      ? `<span class="lb-badge lb-ic" role="img" aria-label="${esc(badge)}" title="${esc(badge)}" style="background-position:0 ${(ic / (CLASS_ICONS.length - 1) * 100).toFixed(4)}%"></span>`
      : `<span class="lb-badge"${color ? ` style="background:${color}"` : ""}>${esc(badge)}</span>`;
  }
  /* ᯓ➤ after the vehicle: the run was helped by multiple players (marked on The Big Sheet / places sheet) */
  function assistMark(p) {
    return p && p.assisted ? `<span class="lb-assist" title="Assisted run: helped by multiple players" aria-label="Assisted run"><i>ᯓ</i>➤</span>` : "";
  }

  /* The record written into the panel picture's "WORLD RECORD:" line, styled like the game:
     one value only (first unit for two-unit results), points end in "PTS". */
  function panelRecord(t, t2, pts) {
    const u = typeof HUB_SETTINGS !== "undefined" ? HUB_SETTINGS.panel(t, t2, D.format) : null;   // speedtraps / escapes: chosen units
    if (u !== null) return u ? `<span class="rec-text${u.length > 17 ? " longest" : u.length > 15 ? " longer" : u.length > 12 ? " long" : ""}">${esc(u)}</span>` : "";
    t = String(t || "").split("|")[0].replace(/\s*\([^)]*\)/g, "").replace(/PTS?$/i, "PTS").replace(/^(\d):(\d\d\.\d+)$/, "0$1:$2").trim();
    if (!t) return "";
    if (/^[\d.,]+$/.test(t)) t += D.format === "mph" ? "MPH" : D.format === "yd" ? "yd" : pts ? "PTS" : "";   // game shows 447.3MPH / 48036yd / 54,021PTS
    return `<span class="rec-text${t.length > 15 ? " longer" : t.length > 12 ? " long" : ""}">${esc(t)}</span>`;
  }

  /* Names linked to a Discord account (approved claims): their avatar and a check mark */
  let LINKS = new Map(), lastBoard = null, linksReady = false, MY_ID = null;   // MY_ID: the signed-in account (its rows are blue, like your own row in game)
  const linkOf = p => p && p.name && typeof HUB_PLAYERS !== "undefined" ? LINKS.get(HUB_PLAYERS.entryKey ? HUB_PLAYERS.entryKey(p.name, p.platform) : HUB_PLAYERS.key(p.name)) : null;
  // a name two players share on different platforms is claimed as "Name (Platform)"
  const claimNameOf = p => typeof HUB_PLAYERS !== "undefined" && HUB_PLAYERS.nameOf ? HUB_PLAYERS.nameOf(p.name, p.platform) : p.name;
  /* "Is this you?" on names nobody has verified yet: links to the account page with the name filled in */
  const claimPrompt = (p, l) => !linksReady || l || !p.name || p.request || /\/|^too many ties$/i.test(p.name) ? ""
    : `<a class="lb-claim" href="account.html?claim=${encodeURIComponent(claimNameOf(p))}" title="Is this you? Claim this name on your account"><span>Is this you? </span><b>Claim it</b></a>`;
  const verifiedMark = l => l ? `<span class="lb-verified" title="Verified player${l.discord_name ? " · Discord: " + esc(l.discord_name) : ""}" aria-label="Verified player">✓</span>` : "";

  /* Points races: The Big Sheet writes "54,021PTS" but the 2-10 sheet just "50,759". A race counts as
     points when any result says PTS, or every result is a plain number (no clock time). The numbers are
     then shown without "PTS" and the column says PTS once, next to SUMMIT. */
  const PTS_RE = /\s*PTS?\s*$/i;
  function isPointsBoard(players) {
    if (D.unitLabel || D.format) return false;   // speedtraps / escapes have their own units
    const vals = players.map(p => String(p.time || "").replace(/\s*\([^)]*\)/g, "").trim()).filter(Boolean);
    return vals.some(v => PTS_RE.test(v)) || (vals.length > 0 && vals.every(v => /^[\d,.]+$/.test(v)));
  }

  /* Share: the r/ link shows this race's picture, record and holder when pasted in Discord */
  /* ☆ Star: adds this race or skill to the player's personal hit list (on their profile and account page).
     Stars belong to an account; signed out, the button explains how to start one. */
  /* ☆ Star (personal hit list) and ♡ Favorite (favorites, at most 20) buttons next to SHARE */
  const marked = { star: null, fav: null };
  let starred = null;   // (kept for the heading markup)
  async function wireStar() { wireMark("star", ".lb-star"); wireMark("fav", ".lb-fav"); }
  async function wireMark(k, sel) {
    const L = typeof HUB_PLAYERS !== "undefined" && HUB_PLAYERS.LISTS ? HUB_PLAYERS.LISTS[k] : null;
    const b = document.querySelector(k === "star" ? ".lb-star:not(.lb-fav)" : sel);
    if (!L || !b || b.dataset.wired) return;
    b.dataset.wired = "1";
    const link = `<a href="${L.page}">${L.title}</a>`;
    const show = on => { marked[k] = on; if (k === "star") starred = on; b.classList.toggle("on", on); b.setAttribute("aria-pressed", on);
      b.textContent = k === "fav" ? (on ? "♥ HEARTED" : "♡ HEART") : on ? `${L.iconOn} ${L.verbOn.toUpperCase()}` : `${L.icon} ${L.verb.toUpperCase()}`;
      b.title = on ? `In your ${L.title} · click to remove it` : `Add this to your ${L.title}`; b.setAttribute("aria-label", b.title); };
    const note = text => {
      let n = document.querySelector(".lb-star-note");
      if (!n) { n = document.createElement("div"); n.className = "lb-star-note"; n.setAttribute("role", "status"); (b.closest(".lb-actions") || b.closest(".lb-heading")).appendChild(n); }
      n.innerHTML = text; clearTimeout(note.t); note.t = setTimeout(() => n.remove(), 6000);
    };
    for (let i = 0; i < 25 && !window.HUB_ACCOUNT; i++) await new Promise(r => setTimeout(r, 200));   // sign-in loads alongside
    const sb = window.HUB_ACCOUNT && HUB_ACCOUNT.sb;
    let user = null;
    if (sb) { try { const { data } = await sb.auth.getSession(); user = data && data.session && data.session.user; } catch (e) {} }
    if (user && marked[k] === null) {
      const { data } = await sb.from(L.table).select("race_slug").eq("race_slug", race.slug);
      show(!!(data && data.length));
    }
    b.onclick = async () => {
      if (!user) { note(k === "fav" ? `Hearts go in your favorites (up to ${L.max}). <a href="account.html">Sign in with Discord</a> to pick yours.`
                                     : `Stars go on your personal hit list. <a href="account.html">Sign in with Discord</a> to start one.`); return; }
      b.disabled = true;
      const { data, error } = await sb.rpc(L.toggle, { slug: race.slug });
      b.disabled = false;
      if (error) { note(new RegExp(L.toggle + "|function", "i").test(error.message || "") ? `${L.Title} aren't switched on yet (${L.sql} update needed).`.replace("Personal hit list aren't", "Stars aren't")
                                                                                         : esc(error.message || "Couldn't save. Try again.")); return; }
      show(!!data);
      note(data ? `Added to your ${link}.` : `Removed from your ${link}.`);
    };
  }

  /* Community managers: "2-10 SHEET" opens the main or solo 2-10 sheet at this event's rows */
  let isCM = null;
  function wireSheetLink() {
    if (!race.sheetEvent || typeof SHEET_SYNC === "undefined" || !SHEET_SYNC.placesSheetLink) return;
    const withSb = (fn, tries = 0) => window.HUB_ACCOUNT && window.HUB_ACCOUNT.sb ? fn(window.HUB_ACCOUNT.sb) : tries < 40 && setTimeout(() => withSb(fn, tries + 1), 250);
    withSb(async sb => {
      if (isCM === null) {
        try { const { data: { session } } = await sb.auth.getSession(); isCM = !!session && !!(await sb.rpc("is_admin")).data; } catch (e) { isCM = false; }
      }
      const row = box.querySelector(".lb-actions");
      if (!isCM || !row || row.querySelector(".lb-sheet")) return;
      const solo = mode === "solo", st = plats.has("stadia");
      const a = document.createElement("a");
      a.className = "lb-sheet"; a.target = "_blank"; a.rel = "noopener"; a.dataset.nosound = "";
      a.textContent = st ? "STADIA SHEET ↗" : SHEET_SYNC.usesRuns && SHEET_SYNC.usesRuns() ? "RUNS SHEET ↗" : solo ? "SOLO 2-10 SHEET ↗" : "2-10 SHEET ↗";
      a.title = "Community managers: edit places 2-10 for this " + (solo ? "solo " : "") + "leaderboard";
      a.href = "#"; row.appendChild(a);
      a.href = await SHEET_SYNC.placesSheetLink(solo, D.section, race.sheetEvent, D.tab || "Events", st ? "stadia" : "");
    });
  }

  function wireShare() {
    const b = document.querySelector(".lb-share");
    if (!b || b.dataset.wired) return;
    b.dataset.wired = "1";
    // Use the preview page (r/) when it exists; until the Record watch job has made it, share this page instead
    const preview = new URL("r/" + race.slug + ".html", location.href).href;
    let url = location.href.split("#")[0];
    fetch(preview, { method: "HEAD", cache: "no-store" }).then(r => { if (r.ok) url = preview; }).catch(() => {});
    b.onclick = async () => {
      let link = url;
      if (mode === "solo") { const u = new URL(location.href.split("#")[0]); u.searchParams.set("s", "solo"); link = u.href; }   // the preview page shows the main record
      const title = (race.sheetEvent || race.name) + (mode === "solo" ? " · The Crew 2 solo world record" : " · The Crew 2 world record");
      try {
        if (navigator.share && matchMedia("(pointer: coarse)").matches) { await navigator.share({ title, url: link }); return; }
        await navigator.clipboard.writeText(link);
        b.textContent = "LINK COPIED ✓";
      } catch (e) { if (e && e.name === "AbortError") return; prompt("Copy this link:", link); }
      setTimeout(() => { b.textContent = "SHARE"; }, 2200);
    };
  }

  /* Line the dark panel's corner triangle up with the slanted edge of the white strip above it */
  /* The WORLD box lines up exactly with the TIME column under it (the list's scroll bar takes a few pixels,
     different in every browser, so it's measured) */
  function alignRecords() {
    const recs = document.querySelector(".lb-records"), col = document.querySelector(".lb-colheads .lb-unit"), box = recs && recs.querySelector(".lb-rec-time");
    if (!recs || !col || !box || innerWidth <= 900) { if (recs) recs.style.marginRight = ""; return; }
    recs.style.marginRight = "";
    const d = box.getBoundingClientRect().right - col.getBoundingClientRect().right;
    if (Math.abs(d) > 0.5 && Math.abs(d) < 60) recs.style.marginRight = d + "px";
  }
  function alignCorner() {
    alignRecords();
    const stage = document.querySelector(".page-race .stage"), body = document.querySelector(".lb-body");
    if (!stage || !body) return;
    const cs = getComputedStyle(stage, "::before"), W = parseFloat(cs.width);
    const pts = (cs.clipPath.match(/polygon\((.*)\)/) || [])[1];
    if (!W || !pts) return;
    const xs = pts.split(",").map(p => p.trim().split(/\s+/)[0]).map(v => v.endsWith("%") ? parseFloat(v) / 100 * W : parseFloat(v));
    const sr = stage.getBoundingClientRect(), br = body.getBoundingClientRect();
    const topX = sr.right - W + xs[0], botX = sr.right - W + xs[3];   // slanted edge: 1st point (top) to 4th point (bottom)
    const slope = (botX - topX) / sr.height;                           // pixels across per pixel down
    const startX = botX + slope * (br.top - sr.bottom);
    const cw = br.right - startX;
    if (!(cw > 0 && slope > 0)) return;
    body.style.setProperty("--cw", cw.toFixed(1) + "px");
    body.style.setProperty("--ch", (cw / slope).toFixed(1) + "px");
  }
  /* PC: size the board so the page (white strip, board and footer) fits the window exactly (css/site.css) */
  function fitPage() {
    const root = document.documentElement, wrap = document.getElementById("content"), foot = document.querySelector("footer.hn-foot");
    if (!wrap || innerWidth <= 900) { root.style.removeProperty("--lbH"); root.style.removeProperty("--lbW"); return; }
    const top = wrap.getBoundingClientRect().top + scrollY;
    root.style.setProperty("--lbW", root.clientWidth + "px");
    root.style.setProperty("--lbH", Math.max(360, Math.floor(innerHeight - top - (foot ? foot.offsetHeight : 0))) + "px");
  }
  fitPage();
  addEventListener("load", () => { fitPage(); requestAnimationFrame(() => { alignCorner(); fitNames(); }); });
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(() => { fitPage(); requestAnimationFrame(alignCorner); });
  addEventListener("resize", () => requestAnimationFrame(() => { fitPage(); alignCorner(); fitNames(); }));

  /* Names always show in full, never cut off with "…". When a name (with its flag, ✓ and claim box) is too
     long for its bar: first the claim box shortens to "CLAIM IT", then the font gets smaller (down to 65%),
     and only a very long name finally wraps onto a second line. */
  function fitNames() {
    const over = el => el.scrollWidth > el.clientWidth + 1;
    box.querySelectorAll(".lb-name").forEach(el => {
      el.style.fontSize = ""; el.classList.remove("wrap", "short");
      if (!over(el)) return;
      if (el.querySelector(".lb-claim")) { el.classList.add("short"); if (!over(el)) return; }
      const base = parseFloat(getComputedStyle(el).fontSize);
      let size = base;
      while (over(el) && size > base * 0.65) { size -= base * 0.035; el.style.fontSize = size.toFixed(2) + "px"; }
      if (over(el)) { el.classList.add("wrap"); el.style.fontSize = (base * 0.8).toFixed(2) + "px"; }   // two lines at a readable size
    });
    // vehicle names too ("LP 570-4 Superleggera"): smaller font first, a second line only if it's really long
    box.querySelectorAll(".lb-car").forEach(el => {
      el.style.fontSize = ""; el.classList.remove("wrap");
      if (!over(el)) return;
      const base = parseFloat(getComputedStyle(el).fontSize);
      let size = base;
      while (over(el) && size > base * 0.65) { size -= base * 0.035; el.style.fontSize = size.toFixed(2) + "px"; }
      if (over(el)) { el.classList.add("wrap"); el.style.fontSize = (base * 0.8).toFixed(2) + "px"; }   // two lines at a readable size
    });
  }
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(() => fitNames());
  if (document.fonts) document.fonts.ready.then(alignCorner);

  /* Opening animation (css: #content.lb-intro). Starts when the page is actually shown: a page Chrome
     loaded ahead of time (hover) waits until it's opened. A re-render while it's playing carries on
     from the same point instead of starting over. */
  const intro = (() => {
    let start = 0;
    const begin = () => {
      start = performance.now();
      box.classList.add("lb-intro");
      box.style.setProperty("--t0", "0ms");
      setTimeout(() => box.classList.remove("lb-intro"), 1100);
    };
    if (document.prerendering) document.addEventListener("prerenderingchange", begin, { once: true });
    else begin();
    return { keep() { if (start) box.style.setProperty("--t0", -(performance.now() - start).toFixed(0) + "ms"); } };
  })();

  /* Phones: tapping a row opens this strip under it with everything that doesn't fit on the row
     (css/mobile.css shows it; on wider screens it stays hidden and the row's own cells show it all). */
  let stickyObs = null;
  function mountSticky(players, shown, unitLabel) {
    const old = document.querySelector(".lb-stick"); if (old) old.remove();
    if (stickyObs) stickyObs.disconnect();
    const recs = box.querySelector(".lb-records"); if (!recs || !("IntersectionObserver" in window)) return;
    const st = plats.has("stadia"), top = st ? players[0] || { name: "No Stadia runs", time: "" } : players[0];
    const bar = document.createElement("div"); bar.className = "lb-stick"; bar.setAttribute("aria-hidden", "true");
    bar.innerHTML = `<span class="lb-stick-n">${esc(race.sheetEvent || race.name)}</span>
      <span class="lb-stick-w"><i>${st ? "STADIA" : "WORLD"}</i> ${esc(!st && players.tieCount > 1 ? players.tieCount + " players tied" : top.name || "")}</span>
      <span class="lb-stick-t">${esc(top.time ? shown(top.time) : "")}</span><button type="button" class="lb-stick-s" tabindex="-1">SHARE</button>`;
    bar.querySelector(".lb-stick-s").onclick = () => { const s = box.querySelector(".lb-share"); if (s) s.click(); };
    document.body.appendChild(bar);
    stickyObs = new IntersectionObserver(([e]) => bar.classList.toggle("on", !e.isIntersecting && e.boundingClientRect.top < 0), { rootMargin: "-56px 0px 0px 0px" });
    stickyObs.observe(recs);
  }

  // the account's name color (one color or a gradient) on its verified names
  const HEXC = /^#[0-9a-f]{6}$/i;
  const ncClass = l => l && HEXC.test(l.name_color || "") ? (HEXC.test(l.name_color2 || "") ? " nc-grad" : " nc-solid") : "";
  const ncStyle = l => ncClass(l) ? ` style="--nc1:${l.name_color};${HEXC.test(l.name_color2 || "") ? `--nc2:${l.name_color2};` : ""}${HEXC.test(l.name_color2 || "") && HEXC.test(l.name_color3 || "") ? `--ncg:linear-gradient(90deg,${l.name_color},${l.name_color2},${l.name_color3},${l.name_color2},${l.name_color})` : ""}"` : "";

  function moreFor(p, l) {
    if (!p.name) return "";
    const facts = [
      p.platform ? `<span><i>Platform</i>${esc(p.platform)}</span>` : "",
      p.summit ? `<span><i>Summit</i>${esc(/^y/i.test(p.summit) ? "Yes" : /^n/i.test(p.summit) ? "No" : p.summit)}</span>` : "",
      p.assisted ? `<span><i>Run</i>Helped ᯓ➤</span>` : "",
      p.tied ? `<span><i>Record</i>Tied 1st place</span>` : ""].join("");
    const claim = claimPrompt(p, l) ? `<a class="lb-m-btn claim" href="account.html?claim=${encodeURIComponent(claimNameOf(p))}">Is this you? Claim it</a>` : "";
    const btns = [
      p.link ? `<a class="lb-m-btn watch" href="${esc(p.link)}" target="_blank" rel="noopener">&#9654; Watch run</a>` : "",
      l && l.user_id ? `<a class="lb-m-btn" href="${HUB_PLAYERS.profileUrl(l.user_id)}">View profile</a>` : "", claim].join("");
    return facts || btns ? `<div class="lb-more" hidden><div class="lb-m-facts">${facts}</div>${btns ? `<div class="lb-m-btns">${btns}</div>` : ""}</div>` : "";
  }

  /* Platform buttons: All platforms (the default whenever a leaderboard opens), PC, Playstation, Xbox, Stadia.
     Pick one or more platforms to show only their rows, numbered 1, 2, 3 … among those players (equal results share a
     place, like on the full board). Icons: images/platform-*.png (white shapes, coloured by CSS). */
  const PLATFORMS = [["", "ALL PLATFORMS"], ["pc", "PC"], ["ps", "PLAYSTATION"], ["xbox", "XBOX"], ["stadia", "STADIA"]];
  const platOf = p => /xbox/i.test(p) ? "xbox" : /stadia/i.test(p) ? "stadia" : /play\s*station|^\s*ps/i.test(p) ? "ps" : /^\s*pc\b/i.test(p) ? "pc" : "";
  let plats = new Set();   // the platforms picked (any number of PC / Playstation / Xbox); none picked = All platforms
  // Stadia is apart from the other three: its own runs (the Stadia sheet), its own places from 1,
  // and never mixed with PC / Playstation / Xbox. All platforms = PC, Playstation and Xbox.
  let stadia = null, stadiaFor = "";
  function render(players) {
    lastBoard = players;
    setTimeout(() => { wireShare(); wireStar(); wireSheetLink(); alignCorner(); fitNames(); });
    const top = players[0];
    const pts = isPointsBoard(players);
    const shown = t => pts ? String(t || "").replace(/\s*\([^)]*\)/g, "").replace(PTS_RE, "") : unitsOf(t);
    // column heading: the discipline's units, else PTS for points races, else TIME for clock times
    const isTime = !pts && players.some(p => /\d:\d\d/.test(String(p.time || "")));
    const unitLabel = D.unitLabel || (pts ? "PTS" : isTime ? "TIME" : "");
    let view = players;
    if (plats.has("stadia")) {
      let n = 0, prev = null;
      view = (stadia || []).map(p => {
        const sk = scoreKey(p.time) || "#" + Math.random();
        if (sk !== prev) n++;
        prev = sk;
        return { ...p, time: formatResult(p.time, p.time2), rank: n };
      }).filter(p => p.rank <= 10);   // Stadia: places 1-10
    } else if (plats.size) {
      let n = 0, prev = null;
      view = players.filter(p => p.name && plats.has(platOf(p.platform || ""))).map(p => {
        const sk = scoreKey(p.time) || "#" + Math.random();
        if (sk !== prev) n++;
        prev = sk;
        return { ...p, rank: n };
      });
    }
    const NICE = { pc: "PC", ps: "Playstation", xbox: "Xbox", stadia: "Stadia" };
    const picked = PLATFORMS.map(x => x[0]).filter(k => plats.has(k)).map(k => NICE[k]);
    const rows = plats.has("stadia") && !view.length ? `<div class="lb-empty">No Stadia runs on this leaderboard.</div>`
      : plats.size && !view.length
      ? `<div class="lb-empty">No ${picked.length > 1 ? picked.slice(0, -1).join(", ") + " or " + picked[picked.length - 1] : picked[0]} times on this leaderboard yet.</div>`
      : view.map((p, i) => { const l = linkOf(p); return `
      <div tabindex="0" style="--i:${i}" class="lb-row${p.link ? " has-video" : ""}${l ? " linked" : ""}${p.tied ? " tied" : ""}${MY_ID && l && l.user_id === MY_ID ? " me" : ""}"${p.tied ? ` title="Tied world record${p.request ? " (approved tie request)" : ""}"` : ""}>
        ${(img => l && l.user_id ? `<a class="lb-avatar" href="${HUB_PLAYERS.profileUrl(l.user_id)}" title="View ${esc(p.name)}'s profile" tabindex="-1">${img}</a>` : `<div class="lb-avatar">${img}</div>`)(`<img src="${esc((l && HUB_PLAYERS.avatarFor(l)) || p.avatar || nameAvatar(p.name) || DEFAULT_AVATAR)}" alt=""${l && HUB_PLAYERS.avatarFor(l) ? ' referrerpolicy="no-referrer"' : ""}>`)}
        <div class="lb-plate">
          <span class="lb-rank">${p.rank || i + 1}</span>
          <span class="lb-player">
            <span class="lb-name">${l && l.location && typeof HUB_FLAGS !== "undefined" ? HUB_FLAGS.html(l.location, "lb-flag") : ""}${p.name ? (l && l.user_id ? `<a class="lb-profile${ncClass(l)}" href="${HUB_PLAYERS.profileUrl(l.user_id)}" title="View profile"${ncStyle(l)}>${esc(p.name)}</a>` : claimPrompt(p, l) ? `<a class="lb-unclaimed" href="account.html?claim=${encodeURIComponent(claimNameOf(p))}" title="Is this you? Click to claim this name">${esc(p.name)}</a>` : esc(p.name)) : "&nbsp;"}${verifiedMark(l)}</span>
            <span class="lb-car">${D.boss ? (p.car ? `<span class="lb-carname">${esc(p.car)}</span>${assistMark(p)}` : "&nbsp;") : carLine(p, players[0] && players[0].carClass)}</span>
          </span>
          ${p.link ? `<span class="lb-watch"><a href="${esc(p.link)}" target="_blank" rel="noopener" title="Watch this run">&#9654; WATCH RUN</a></span>` : ""}
        </div>
        <div class="lb-cell lb-platform">${esc((p.platform || "").toUpperCase())}</div>
        <div class="lb-cell lb-summit">${esc((p.summit || "").toUpperCase())}</div>
        <div class="lb-time">${esc(shown(p.time))}</div>
      </div>${moreFor(p, l)}`; }).join("");

    // one line over the list instead of a claim button on every row: unclaimed names are links to claim them
    const claimHint = view.some(p => claimPrompt(p, linkOf(p))) ? "Your name here? Click it to claim it" : "";
    intro.keep();
    box.innerHTML = `
    <div class="lb${D.unitLabel ? " two-units" : ""}${D.format === "yd" ? " wide-result" : ""}${plats.size && !view.length ? " no-runs" : ""}" aria-label="${esc(race.sheetEvent || race.name)} leaderboard">
      <div class="lb-body">
        <div class="lb-heading">
          <div class="lb-big">LEADERBOARDS</div>
          <div class="lb-plats" role="group" aria-label="Platform">${PLATFORMS.map(([k, t]) => `<button type="button" data-p="${k}" class="lb-p-${k || "all"}${(k ? plats.has(k) : !plats.size) ? " on" : ""}" aria-pressed="${k ? plats.has(k) : !plats.size}">${k ? `<span class="lb-pi" aria-hidden="true"></span>` : `<img class="lb-pi-hub" src="images/platform-all.jpg" alt="">`}${t}</button>`).join("")}</div>
          <div class="lb-actions">${soloOK ? `<div class="lb-mode" role="group" aria-label="Main or solo leaderboard"><button type="button" data-m="main" class="${mode === "main" ? "on" : ""}" aria-pressed="${mode === "main"}">MAIN</button><button type="button" data-m="solo" class="${mode === "solo" ? "on" : ""}" aria-pressed="${mode === "solo"}">SOLO</button></div>` : ""}<button type="button" class="lb-share" title="Copy a link with a preview of this record">SHARE</button><button type="button" class="lb-star lb-fav${marked.fav ? " on" : ""}" aria-pressed="${!!marked.fav}" title="Add this to your favorites" aria-label="Add this to your favorites">${marked.fav ? "♥ HEARTED" : "♡ HEART"}</button><button type="button" class="lb-star${starred ? " on" : ""}" aria-pressed="${!!starred}" title="Add this to your personal hit list">${starred ? "★ STARRED" : "☆ STAR"}</button></div>
          <div class="lb-refresh">REFRESHED EVERY 10 MIN</div>
        </div>
        <div class="lb-records">
          ${plats.has("stadia") ? `<div class="lb-rec world"><span class="lb-rec-label">STADIA</span> <span class="lb-rec-name">${view.length ? `<span class="lb-rec-who${ncClass(linkOf(view[0]))}"${ncStyle(linkOf(view[0]))}>${esc(view[0].name)}</span>` : "No Stadia runs"}</span>${view.length ? `<span class="lb-rec-time">${unitLabel ? `<span class="lb-rec-unit">${esc(unitLabelOf(unitLabel))}</span>` : ""}${esc(shown(view[0].time))}</span>` : ""}</div>` : `<div class="lb-rec world"><span class="lb-rec-label">WORLD</span> <span class="lb-rec-name">${players.tieCount > 1 ? `${players.tieCount} PLAYERS TIED` : `<span class="lb-rec-who${ncClass(linkOf(top))}"${ncStyle(linkOf(top))}>${esc(top.name)}</span>`}</span><span class="lb-rec-time">${unitLabel ? `<span class="lb-rec-unit">${esc(unitLabelOf(unitLabel))}</span>` : ""}${esc(shown(top.time))}</span></div>`}
        </div>
        <div class="lb-list">
          <div class="lb-colheads" aria-hidden="true"><span></span><span class="lb-claimhint">${claimHint}</span><span class="lb-platform">PLATFORM</span><span class="lb-summit">SUMMIT</span><span class="lb-unit">${esc(unitLabelOf(unitLabel))}</span></div>
          ${claimHint ? `<div class="lb-claimhint-m">Your name here? Tap it, then Claim it</div>` : ""}
          ${rows}
        </div>
        ${race.image !== "images/race-placeholder.jpg" && (race.image !== D.placeholder || D.boss)
          ? `<div class="lb-card rec-card"><img src="${esc(race.image)}" alt="${esc(race.sheetEvent || race.name)}">${panelRecord(top.time, null, pts)}</div>`
          : `<img class="lb-card" src="${esc(race.image)}" alt="${esc(race.sheetEvent || race.name)}">`}
      </div>
    </div>`;

    // tap a row on touch screens to highlight it (hover does this with a mouse); on phones it also opens
    // the strip with the row's platform, Summit, video, claim and profile
    const phone = () => matchMedia("(max-width: 900px)").matches;
    box.querySelectorAll(".lb-row").forEach(r => {
      if (r.nextElementSibling && r.nextElementSibling.classList.contains("lb-more")) r.classList.add("has-more");
      r.addEventListener("touchstart", () => {
        if (phone()) return;
        box.querySelectorAll(".lb-row.active").forEach(x => x !== r && x.classList.remove("active"));
        r.classList.toggle("active");
      }, { passive: true });
      r.addEventListener("click", e => {
        if (!phone() || e.target.closest("a")) return;
        const more = r.classList.contains("has-more") ? r.nextElementSibling : null, open = !r.classList.contains("open");
        box.querySelectorAll(".lb-row.open").forEach(x => { x.classList.remove("open", "active"); if (x.nextElementSibling) x.nextElementSibling.hidden = true; });
        r.classList.toggle("open", open); r.classList.toggle("active", open);
        r.setAttribute("aria-expanded", open);
        if (more) more.hidden = !open;
      });
    });
    // phones: tap the panel picture to see it full size
    const card = box.querySelector(".lb-card");
    if (card) card.addEventListener("click", () => {
      if (!phone()) return;
      const z = document.createElement("div"); z.className = "lb-zoom"; z.setAttribute("role", "dialog"); z.setAttribute("aria-label", "Panel picture");
      z.innerHTML = `<div class="lb-zoom-in">${card.outerHTML}</div><button type="button" class="lb-zoom-x" aria-label="Close">✕</button>`;
      z.addEventListener("click", () => z.remove());
      document.body.appendChild(z);
    });
    // phones: a slim bar with the record and Share stays under the top bar once the heading scrolls away
    mountSticky(plats.has("stadia") ? view : players, shown, unitLabel);
  }

  /* Arrow keys move up and down the places, like the game. Starts from the row you're on (or hovering).
     Trying to go above the first or below the last place plays the "blocked" sound (js/sounds.js). */
  let hovered = null;
  box.addEventListener("pointerover", e => { const r = e.target.closest(".lb-row"); if (r) hovered = r; });
  box.addEventListener("pointerleave", () => { hovered = null; });
  document.addEventListener("keydown", e => {
    if (e.key !== "ArrowUp" && e.key !== "ArrowDown") return;
    if (e.altKey || e.ctrlKey || e.metaKey || e.shiftKey) return;
    const active = document.activeElement;
    if (active && active.matches("input, textarea, select, [contenteditable]")) return;
    const rows = [...box.querySelectorAll(".lb-row")];
    if (!rows.length) return;
    const from = active && active.closest && active.closest(".lb-row") ? active.closest(".lb-row") : hovered;
    if (!from || !rows.includes(from)) return;        // not on the leaderboard: the page scrolls as usual
    e.preventDefault();
    const i = rows.indexOf(from) + (e.key === "ArrowDown" ? 1 : -1);
    if (i < 0 || i >= rows.length) {
      if (from !== active) from.focus({ preventScroll: true });
      if (typeof HUB_SOUNDS !== "undefined") HUB_SOUNDS.play("blocked");
      return;
    }
    rows[i].focus({ preventScroll: false });
  });

  // Show the saved leaderboard straight away, then swap in the live record when it arrives.
  render(saved);
  if (typeof HUB_PLAYERS !== "undefined") HUB_PLAYERS.linked().then(m => { LINKS = m; linksReady = true; if (lastBoard) render(lastBoard); });
  // signed in: find out who you are, so your own names on this leaderboard get the blue row
  (async () => {
    for (let i = 0; i < 40 && !(window.HUB_ACCOUNT && HUB_ACCOUNT.sb); i++) await new Promise(r => setTimeout(r, 250));
    const sb = window.HUB_ACCOUNT && HUB_ACCOUNT.sb;
    if (!sb) return;
    try { const { data } = await sb.auth.getSession(); MY_ID = data && data.session && data.session.user ? data.session.user.id : null; } catch (e) {}
    if (MY_ID && lastBoard) render(lastBoard);
  })();
  let loadId = 0;
  function load() {
    if (!race.sheetEvent || typeof SHEET_SYNC === "undefined") return;
    const id = ++loadId, solo = mode === "solo";
    const tab = D.tab || "Events";
    // Places 2-10 from the places sheet (when set up) replace the ones saved in js/races.js
    const placesP = (solo ? SHEET_SYNC.getSoloPlaces : SHEET_SYNC.getPlaces)(D.section, race.sheetEvent, tab)
      .catch(err => { console.warn("Places 2-10 not loaded; using saved ones.", err); return null; });
    const liveP = (solo ? SHEET_SYNC.getSoloRecord : SHEET_SYNC.getRecord)(D.section, race.sheetEvent, tab)
      .catch(err => { console.warn("Live record not loaded; showing saved leaderboard.", err); return null; });
    // The 2-10 sheet is the source of truth: its Apps Script moves the old 1st place to 2nd by itself.
    // Until it runs (up to ~10 minutes), the new record holder is simply hidden from 2-10 so nobody shows twice.
    // Tie requests are for the main leaderboards only.
    const tiesP = !solo && typeof HUB_PLAYERS !== "undefined" && HUB_PLAYERS.approvedTies
      ? HUB_PLAYERS.approvedTies().catch(() => []) : Promise.resolve([]);
    Promise.all([liveP, placesP, tiesP]).then(([live, places, ties]) => {
      if (id !== loadId) return;   // switched Main / Solo again in the meantime
      let board = saved;
      if (places) board = [{ ...EMPTY }, ...places.map(p => p ? { ...p, time: formatResult(p.time, p.time2) } : { ...EMPTY })];
      if (live && places) board = withFormerHolders(board, [], live);
      if (live) board = withLiveRecord(board, live);
      board.holders = places && places.holders || [];   // the record holders' own sheet rows (platform, run link) for ties
      if (live || places) render(withTies(board, live, ties));
    });
  }
  load();
  // Stadia's board, loaded when its button is picked (again after a Main / Solo switch)
  function loadStadia() {
    const want = mode;
    if (stadiaFor === want) return render(lastBoard);
    if (!race.sheetEvent || typeof SHEET_SYNC === "undefined" || !SHEET_SYNC.getStadia) { stadia = null; stadiaFor = want; return render(lastBoard); }
    SHEET_SYNC.getStadia(D.section, race.sheetEvent, want === "solo", D.tab || "Events").catch(() => null).then(list => {
      if (mode !== want) return;
      stadia = list; stadiaFor = want;
      if (plats.has("stadia")) render(lastBoard);
    });
  }
  // the platform buttons
  box.addEventListener("click", e => {
    const b = e.target.closest(".lb-plats button");
    if (!b || !lastBoard) return;
    const k = b.dataset.p;
    if (!k) { if (!plats.size) return; plats.clear(); }   // All platforms
    else if (plats.has(k)) plats.delete(k);               // click a lit platform again to take it off
    else if (k === "stadia") { plats.clear(); plats.add(k); }   // Stadia on its own
    else { plats.delete("stadia"); plats.add(k); }
    if (plats.size === 3 && !plats.has("stadia")) plats.clear();   // PC, Playstation and Xbox = All platforms
    if (plats.has("stadia")) loadStadia(); else render(lastBoard);
  });
  // the Main / Solo switch
  box.addEventListener("click", e => {
    const b = e.target.closest(".lb-mode button");
    if (!b || b.dataset.m === mode) return;
    mode = b.dataset.m;   // the address doesn't change, so the next leaderboard opens on Main
    saved = mode === "solo" ? SAMPLE_LEADERBOARD.players : mainSaved;
    render(saved);
    load();
    if (plats.has("stadia")) loadStadia();
  });
})();
