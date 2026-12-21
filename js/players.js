/* Leaderboard names linked to Discord accounts (approved claims), plus helpers to find every
   record held under a name. Works for signed-out visitors too: the linked list is public. */
const HUB_PLAYERS = (function () {
  const cfg = typeof HUB_ACCOUNTS !== "undefined" ? HUB_ACCOUNTS : {};
  // same matching as the database and the record checker: lowercase letters and numbers only
  // exact names: only capitals and extra spaces are ignored ("Jexziu" and "Jexziu." are different players)
  const key = n => String(n || "").replace(/\s+/g, " ").trim().toLowerCase();
  /* Names used by DIFFERENT players on different platforms. Each platform becomes its own name on the site:
     "ImRacer81 (PC)", "ImRacer81 (Playstation)" … for claims, profiles, badges and the check mark.
     Add a name here (any capitals) when two people share it. */
  const SPLIT_NAMES = ["ImRacer81"];
  const SPLIT = new Set(SPLIT_NAMES.map(key));
  const isSplit = n => SPLIT.has(key(n));
  // the name a leaderboard entry belongs to: the plain name, or "Name (Platform)" for a split name
  const nameOf = (n, platform) => {
    const pf = isSplit(n) ? platformOf(platform || "") : "";
    return pf ? String(n).trim() + " (" + pf + ")" : n;
  };
  const entryKey = (n, platform) => key(nameOf(n, platform));
  const CACHE = "hub-linked-v2-exact", CACHE_MS = 5 * 60 * 1000;
  /* The picture to show for a player: their own upload if they have one, else their Discord picture */
  const pictureUrl = path => cfg.url + "/storage/v1/object/public/avatars/" + String(path).split("/").map(encodeURIComponent).join("/");
  // a verified name's own leaderboard picture first, then the account's uploaded picture, then Discord's
  const avatarFor = x => (x && x.name_avatar_path && cfg.url ? pictureUrl(x.name_avatar_path)
    : x && x.avatar_path && cfg.url ? pictureUrl(x.avatar_path) : (x && x.avatar_url) || "");

  /* Map of name key -> { player_name, discord_name, avatar_url } */
  let linkedP = null;
  function linked() {
    if (linkedP) return linkedP;
    linkedP = (async () => {
      if (!cfg.url || !cfg.anonKey) return new Map();
      try {
        const c = JSON.parse(sessionStorage.getItem(CACHE) || "null");
        if (c && Date.now() - c.t < CACHE_MS) return new Map(c.list.map(p => [p.name_key, p]));
      } catch (e) {}
      try {
        const res = await fetch(cfg.url + "/rest/v1/rpc/linked_players", {
          method: "POST", headers: { apikey: cfg.anonKey, "Content-Type": "application/json" }, body: "{}" });
        if (!res.ok) throw new Error("linked_players answered " + res.status);
        const list = await res.json();
        try { sessionStorage.setItem(CACHE, JSON.stringify({ t: Date.now(), list })); } catch (e) {}
        return new Map(list.map(p => [p.name_key, p]));
      } catch (e) { console.warn("Linked players not loaded", e); return new Map(); }
    })();
    return linkedP;
  }
  const forget = () => { linkedP = null; tiesP = null; allP = null; openP = null; try { sessionStorage.removeItem(CACHE); } catch (e) {} };

  /* Approved tie requests: [{ race_slug, player_name, name_key, user_id }] */
  let tiesP = null;
  function approvedTies() {
    if (tiesP) return tiesP;
    tiesP = (async () => {
      if (!cfg.url || !cfg.anonKey) return [];
      try {
        const res = await fetch(cfg.url + "/rest/v1/rpc/approved_ties", {
          method: "POST", headers: { apikey: cfg.anonKey, "Content-Type": "application/json" }, body: "{}" });
        return res.ok ? await res.json() : [];
      } catch (e) { return []; }
    })();
    return tiesP;
  }

  /* A result reduced to its digits, to compare two results ("25,906PTS" = "25,906", "1:55.587" = "01:55.587").
     Two-unit results compare their first unit only. */
  const scoreKey = t => String(t || "").split("|")[0].replace(/\([^)]*\)/g, "").replace(/[^0-9]/g, "").replace(/^0+(?=\d)/, "");

  /* Every leaderboard entry, each with the race it belongs to (for links).
     Records marked "Too many ties" are kept apart in openTies(); approved tie requests for them are
     added back as tied world records for that player (only while the sheet still says "Too many ties"). */
  let allP = null, openP = null;
  function openTies() { all(); return openP; }
  const normEv = s => String(s || "").normalize("NFC").replace(/:\s*$/, "").trim().toLowerCase().replace(/\s+/g, " ");
  let byEventMap = null;
  const byEventGet = () => {
    if (byEventMap) return byEventMap;
    byEventMap = new Map();
    (typeof RACES !== "undefined" ? RACES : []).forEach(r => {
      const D = DISCIPLINES[r.discipline];
      if (D && r.sheetEvent) byEventMap.set([D.tab || "Events", normEv(D.section), normEv(r.sheetEvent)].join("|"), r);
    });
    return byEventMap;
  };
  /* Solo world records (the solo sheet): one entry per player per record, matched to the same races.
     "A/B" ties count for each player; "Too many ties" rows are left out. */
  /* The places sheets keep players pushed out of the top 10 (rows 11th, 12th … at the bottom of an event,
     so no data is lost). The site only counts the top 10: places follow the results (equal results share a
     place, like on the leaderboards), and anyone past 10th is left out of profiles, badges and rankings. */
  function topTen(rows, raceKeyOf) {
    const byRace = new Map();
    rows.forEach(e => { const k = raceKeyOf(e); if (!byRace.has(k)) byRace.set(k, []); byRace.get(k).push(e); });
    const out = [];
    byRace.forEach(list => {
      list.sort((a, b) => a.place - b.place);
      let rank = 1, prev = null;
      list.forEach(e => {
        if (e.place === 1) { out.push(e); return; }
        const sk = scoreKey(e.time) || "#" + e.place;
        if (sk !== prev) rank++;
        prev = sk;
        if (rank <= 10) out.push(e);
      });
    });
    return out;
  }
  let soloP = null;
  function solo() {
    if (soloP) return soloP;
    const byEvent = byEventGet();
    soloP = (typeof SHEET_SYNC !== "undefined" && SHEET_SYNC.getSoloNames ? SHEET_SYNC.getSoloNames() : Promise.resolve([])).then(list =>
      [].concat(...list.filter(e => !e.open && e.name).map(e => {
        const race = byEvent.get([e.tab, normEv(e.section), normEv(e.event)].join("|")) || null;
        const names = e.name.split("/").map(n => n.trim()).filter(Boolean);
        return names.map(n => ({ ...e, race, name: n, key: entryKey(n, e.platform), claimName: nameOf(n, e.platform), tie: names.length > 1 }));
      }))).then(rows => topTen(rows, e => e.race ? e.race.slug : [e.tab, normEv(e.section), normEv(e.event)].join("|")));
    return soloP;
  }

  function all() {
    if (allP) return allP;
    const norm = normEv, byEvent = byEventGet();
    // Ties are written "Player1/Player2" on the sheet: each player gets the record under their own name
    const raw = (typeof SHEET_SYNC !== "undefined" ? SHEET_SYNC.getAllNames() : Promise.resolve([])).then(list => list.map(e =>
      ({ ...e, race: byEvent.get([e.tab, norm(e.section), norm(e.event)].join("|")) || null })));
    openP = raw.then(list => list.filter(e => e.open && e.race));
    allP = Promise.all([raw, approvedTies()]).then(([list, ties]) => {
      const named = [].concat(...list.filter(e => !e.open).map(e => {
        const names = e.name.split("/").map(n => n.trim()).filter(Boolean);
        return names.map(n => ({ ...e, name: n, key: entryKey(n, e.platform), claimName: nameOf(n, e.platform), tie: names.length > 1 }));
      }));
      const open = new Map(list.filter(e => e.open && e.race).map(e => [e.race.slug, e]));
      const tied = ties.filter(t => open.has(t.race_slug)).map(t => {
        const e = open.get(t.race_slug);
        return { ...e, open: false, name: t.player_name, key: t.name_key, tie: true };
      });
      /* Ties by score: anyone on the 2-10 sheet with exactly the world record's result is tied for 1st place
         (and counts as holding the world record), same as "A/B" names and approved tie requests. */
      const raceKey = e => e.race ? e.race.slug : [e.tab, normEv(e.section), normEv(e.event)].join("|");
      const wrScore = new Map();
      list.forEach(e => { if (e.place === 1 && scoreKey(e.time)) wrScore.set(raceKey(e), scoreKey(e.time)); });
      const tiedRaces = new Set();
      let rows = named.concat(tied).map(e => {
        if (e.place > 1 && scoreKey(e.time) && wrScore.get(raceKey(e)) === scoreKey(e.time)) { tiedRaces.add(raceKey(e)); return { ...e, place: 1, tie: true }; }
        return e;
      });
      rows = rows.map(e => e.place === 1 && !e.tie && tiedRaces.has(raceKey(e)) ? { ...e, tie: true } : e);
      // one entry per player per record (their best place): a tied player written in the 1st place cell
      // and on the 2-10 sheet counts once
      const best = new Map();
      rows.forEach(e => { const k = raceKey(e) + "#" + e.key; const b = best.get(k); if (!b || e.place < b.place) best.set(k, e); });
      return topTen([...best.values()], raceKey);
    });
    return allP;
  }
  const recordsFor = k => all().then(list => list.filter(e => e.key === k).sort((a, b) => a.place - b.place));

  /* Names for the claim box: one entry per name, with how many places it holds */
  const names = () => all().then(list => {
    const m = new Map();
    list.forEach(e => { const x = m.get(e.key) || { name: e.claimName || e.name, key: e.key, count: 0, wr: 0 }; x.count++; if (e.place === 1) x.wr++; m.set(e.key, x); });
    return [...m.values()].sort((a, b) => b.wr - a.wr || b.count - a.count || a.name.localeCompare(b.name));
  });

  /* Verified accounts for search: [{ user_id, discord_name, avatar_url, names: [...] }] */
  const accounts = () => linked().then(m => {
    const by = new Map();
    m.forEach(p => {
      if (!p.user_id) return;
      const a = by.get(p.user_id) || { user_id: p.user_id, discord_name: p.discord_name, avatar_url: avatarFor({ avatar_path: p.avatar_path, avatar_url: p.avatar_url }), names: [] };
      if (p.is_main) a.names.unshift(p.player_name); else a.names.push(p.player_name);   // main name first
      by.set(p.user_id, a);
    });
    return [...by.values()];
  });
  const profileUrl = id => "profile.html?id=" + encodeURIComponent(id);

  /* One public profile, or null if it doesn't exist / isn't verified */
  async function profile(id) {
    if (!cfg.url || !cfg.anonKey || !/^[0-9a-f-]{36}$/i.test(id || "")) return null;
    const res = await fetch(cfg.url + "/rest/v1/rpc/public_profile", {
      method: "POST", headers: { apikey: cfg.anonKey, "Content-Type": "application/json" }, body: JSON.stringify({ pid: id }) });
    if (!res.ok) throw new Error("public_profile answered " + res.status);
    const rows = await res.json();
    return rows[0] || null;
  }

  /* Every single vehicle used on the leaderboards (The Big Sheet + places sheet), for the tie request
     vehicle list: [{ cls: "DR", name: "Stingray", full: "[DR] Stingray" }]. Relay runs ("A/B/C") are left out. */
  const vehicleNameOf = v => String(v || "").replace(/\s*(ᯓ|➤)+\s*/g, "").replace(/\s+/g, " ").trim();
  function vehicles() {
    const src = typeof SHEET_SYNC !== "undefined" ? SHEET_SYNC.getAllNames() : Promise.resolve([]);
    return src.then(list => {
      const seen = new Map();
      list.forEach(e => {
        const full = vehicleNameOf(e.vehicle);
        if (!full || full.includes("/") || /^n\/?a$/i.test(full)) return;
        const m = full.match(/^\[([A-Z]+)\]\s*(.+)$/);
        const v = m ? { cls: m[1], name: m[2].trim(), full: `[${m[1]}] ${m[2].trim()}` } : { cls: "", name: full, full };
        const k = v.full.toLowerCase();
        if (!seen.has(k)) seen.set(k, v);
      });
      return [...seen.values()].sort((a, b) => (!a.cls) - (!b.cls) || a.cls.localeCompare(b.cls) || a.name.localeCompare(b.name));   // unclassed last
    }).catch(() => []);
  }
  /* The platform a player uses, from their places on the leaderboards: "PC" | "Playstation" | "Xbox" | "" */
  function platformOf(p) { return /xbox/i.test(p) ? "Xbox" : /play\s*station|^ps/i.test(p) ? "Playstation" : /^pc\b/i.test(String(p).trim()) ? "PC" : ""; }
  function platformFor(keys) {
    const want = new Set(keys);
    const src = typeof SHEET_SYNC !== "undefined" ? SHEET_SYNC.getAllNames() : Promise.resolve([]);
    return src.then(list => {
      const count = {};
      list.forEach(e => {
        if (!e.name || !e.name.split("/").some(n => want.has(key(n)) || want.has(entryKey(n, e.platform)))) return;
        const pf = platformOf(e.platform || "");
        if (pf) count[pf] = (count[pf] || 0) + 1;
      });
      return Object.keys(count).sort((a, b) => count[b] - count[a])[0] || "";
    }).catch(() => "");
  }


  /* The two lists players keep of races and skills: the personal hit list (☆ stars, private until switched
     public) and favorites (♡ hearts, at most 20, public until switched private). The leaderboard buttons,
     the panel buttons, the list pages and the profile boxes all read these. */
  const LISTS = {
    star: { kind: "star", table: "hit_stars", toggle: "toggle_star", setPublic: "set_hitlist_public", publicList: "public_hit_list", col: "hitlist_public",
            page: "hit-list.html", title: "personal hit list", Title: "Personal hit list", max: 300, defaultPublic: false,
            reorder: "reorder_stars", reorderSql: "Supabase hit list order",
            icon: "☆", iconOn: "★", verb: "Star", verbOn: "Starred", undo: "Unstar?", done: "starred", sql: "Supabase personal hit list",
            svg: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2.6l2.9 6 6.6.9-4.8 4.6 1.2 6.5L12 17.5l-5.9 3.1 1.2-6.5L2.5 9.5l6.6-.9z"/></svg>' },
    fav:  { kind: "fav", table: "favorites", toggle: "toggle_fav", setPublic: "set_favs_public", publicList: "public_favs", col: "favs_public",
            page: "favorites.html", title: "favorites", Title: "Favorites", max: 40, defaultPublic: true, reorder: "reorder_favs", reorderSql: "Supabase favorites",
            icon: "♡", iconOn: "♥", verb: "Favorite", verbOn: "Favorited", undo: "Unfavorite?", done: "favorited", sql: "Supabase favorites",
            svg: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 20.5s-7.5-4.6-9.3-9.3C1.4 7.8 3.6 4.3 7.1 4.3c2 0 3.6 1.1 4.9 2.9 1.3-1.8 2.9-2.9 4.9-2.9 3.5 0 5.7 3.5 4.4 6.9-1.8 4.7-9.3 9.3-9.3 9.3z"/></svg>' } };
  // is the list public? (a profile row; a missing column means the default)
  const listPublic = (L, profile) => profile && profile[L.col] != null ? !!profile[L.col] : L.defaultPublic;

  /* Profile backgrounds (profile page and personal hit list): the default dark page, a discipline look, or the
     player's own picture. applyBg paints the page's main area; the account page uses BACKGROUNDS for its picker. */
  const BACKGROUNDS = [
    { id: "", name: "Default" },
    { id: "animated", name: "Default 2 · animated" },
    { id: "street", name: "Street Racing", dc: "#ffdb19" },
    { id: "offroad", name: "Offroad", dc: "#ff7300" },
    { id: "freestyle", name: "Freestyle", dc: "#fc1158" },
    { id: "pro-racing", name: "Pro Racing", dc: "#00edff" },
    { id: "live-xtrem", name: "Live Xtrem", dc: "#09c83d" },
    { id: "custom", name: "Your own picture" }];
  /* Block color of a profile: one color or a gradient of two or three, left to right (null = the normal dark grey) */
  const HEXC = /^#[0-9a-f]{6}$/i;
  function panelBg(c1, c2, c3) {
    const c = [c1, c2, c3].filter(x => HEXC.test(x || ""));
    if (!c.length || !HEXC.test(c1 || "")) return null;
    return c.length === 1 ? c[0] : `linear-gradient(100deg, ${c.join(", ")})`;
  }
  function applyBg(p, main) {
    main = main || document.querySelector("main.dp-main");
    if (!main) return;
    const was = main.dataset.pbg;
    if (was === undefined) main.dataset.wasDark = main.classList.contains("dark") ? "1" : "";
    main.classList.remove("pbg", "pbg-light", "pbg-custom", ...BACKGROUNDS.map(b => "pbg-" + b.id));
    main.querySelectorAll(":scope > .pbg-img").forEach(n => n.remove());
    main.style.removeProperty("--dc"); main.style.removeProperty("--dt");
    if (main.dataset.wasDark) main.classList.add("dark");
    let id = p && p.bg_style || "";
    if (id === "custom" && !(p.bg_path && cfg.url)) id = "";
    const b = BACKGROUNDS.find(x => x.id === id);
    main.dataset.pbg = b ? id : "";
    // the default backgrounds: the homepage stripes, still (Default) or moving (Default 2); js/stripes-live.js draws them
    main.dataset.bgMode = !b || !id ? "still" : id === "animated" ? "moving" : "off";
    if (window.HUB_BG_STRIPES) window.HUB_BG_STRIPES();
    if (!b || !id || id === "animated") return;
    main.classList.add("pbg", "pbg-" + id);
    if (id === "custom") {
      const layer = document.createElement("div");
      layer.className = "pbg-img"; layer.setAttribute("aria-hidden", "true");
      layer.style.backgroundImage = `url("${pictureUrl(p.bg_path).replace(/"/g, "%22")}")`;
      main.prepend(layer);
      return;
    }
    main.style.setProperty("--dc", b.dc);
    main.classList.remove("dark"); main.classList.add("pbg-light"); main.style.setProperty("--dt", "#141414");
  }

  return { key, entryKey, nameOf, isSplit, SPLIT_NAMES, linked, forget, all, solo, openTies, approvedTies, vehicles, platformFor, platformOf, recordsFor, names, accounts, profile, profileUrl, avatarFor, pictureUrl, BACKGROUNDS, applyBg, panelBg, scoreKey, LISTS, listPublic };
})();
