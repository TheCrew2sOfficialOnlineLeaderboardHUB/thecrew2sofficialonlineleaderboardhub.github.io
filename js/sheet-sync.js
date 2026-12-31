/* Live world records from "The Big Sheet" (Events and Skills tabs).
   The page downloads the tab straight from Google each time it opens,
   so a new record in the sheet shows on the site without re-uploading anything. */
const SHEET_SYNC = (function () {
  const SHEET_ID = "1FZn8bXCyMOPB8X3rRNNw9ZJ9ZMDu19fA2YXQ6ZwZ4UQ";
  const csvUrl = tab => `https://docs.google.com/spreadsheets/d/${SHEET_ID}/gviz/tq?tqx=out:csv&headers=0&sheet=${encodeURIComponent(tab)}`;
  /* Google Sheets API key (optional). With a key, the page also gets the video links behind
     "Click:" in the Source column, so 1st place becomes clickable. Without one it reads the
     plain CSV (records still update, no links). Restrict the key to this website and to the
     Google Sheets API in Google Cloud. */
  const API_KEY = "AIzaSyDCOKsTnoU7IaBNL8YK7U_35QICgyTVB1I";
  const apiUrl = tab => `https://sheets.googleapis.com/v4/spreadsheets/${SHEET_ID}?ranges=${encodeURIComponent(tab)}` +
    `&fields=${encodeURIComponent("sheets.data.rowData.values(formattedValue,hyperlink,textFormatRuns.format.link.uri)")}&key=`;
  const CACHE_MS = 60 * 1000; // re-download each tab at most once a minute

  // Small CSV reader that understands quotes (event names and scores can contain commas)
  function parseCSV(text) {
    const rows = []; let row = [], cell = "", q = false;
    for (let i = 0; i < text.length; i++) {
      const c = text[i];
      if (q) {
        if (c === '"') { if (text[i + 1] === '"') { cell += '"'; i++; } else q = false; }
        else cell += c;
      } else if (c === '"') q = true;
      else if (c === ",") { row.push(cell); cell = ""; }
      else if (c === "\n" || c === "\r") {
        if (c === "\r" && text[i + 1] === "\n") i++;
        row.push(cell); rows.push(row); row = []; cell = "";
      } else cell += c;
    }
    if (cell !== "" || row.length) { row.push(cell); rows.push(row); }
    return rows;
  }

  const norm = s => String(s || "").normalize("NFC").replace(/:\s*$/, "").trim().toLowerCase().replace(/\s+/g, " ");

  /* Find one event in one section, e.g. ("Street Races", "Bay Area To Central Valley").
     Columns are located by their header labels, because each section of the tab
     puts Owner / Platform / Time / Vehicle in slightly different columns.
     A sub-section without its own header (e.g. "Street Mad Skills" inside "Mad Skills")
     keeps using the header above it. */
  function findRecord(rows, sectionName, eventName, links) {
    const want = norm(eventName), section = norm(sectionName);
    let inSection = false, cols = null;
    for (let ri = 0; ri < rows.length; ri++) {
      const r = rows[ri];
      const filled = r.filter(c => c.trim() !== "");
      const labels = r.map(norm);
      // a header row: "Event:"/"Skill:" plus "Owner:" (or just "Platform:", when the "Owner:" label was left out)
      const isHeader = (labels.includes("event") || labels.includes("skill")) && (labels.includes("owner") || labels.includes("platform"));
      const title = filled.find(c => /:\s*$/.test(c));
      if (!isHeader && title && filled.length <= 2) {
        // section title row like "Street Races:" (a colon-ended name and at most one stray cell)
        inSection = norm(title) === section; continue;
      }
      if (isHeader) { // remember the latest header even outside the wanted section (sub-sections reuse it)
        const at = (...names) => labels.findIndex(l => names.includes(l));
        // the result column: Time / Score / Time/Score / "MPH | KM/H" / "Yards (yd) | Score: | Meters (m)"
        const value = labels.findIndex(l => ["time/score", "time", "score"].includes(l) || /^mph\b|^yards\b/.test(l));
        // escapes put yards and meters in two columns under one heading ("Yards (yd) | Score: | Meters (m)")
        const time2 = value >= 0 && /\|/.test(labels[value]) && labels[value + 1] === "" ? value + 1 : -1;
        // no "Owner:" label: the owner is the column just before "Platform:"
        cols = { event: at("event", "skill"), owner: at("owner") >= 0 ? at("owner") : at("platform") - 1, platform: at("platform"),
                 time: value, time2, summit: at("summit"), vehicle: at("vehicle"), source: at("source") };
        continue;
      }
      if (!inSection) continue;
      if (cols && norm(r[cols.event]) === want) {
        return {
          name: (r[cols.owner] || "").trim(),
          platform: (r[cols.platform] || "").trim(),
          time: (r[cols.time] || "").replace(/[^\d:.,|()A-Za-z ]/g, "").replace(/\s+/g, " ").trim(), // drops the ᯓ➤ mark
          assisted: r.some(c => /ᯓ|➤/.test(c || "")),   // ᯓ➤ anywhere in the row = run helped by multiple players
          time2: cols.time2 >= 0 ? (r[cols.time2] || "").replace(/[^\d:.,|()A-Za-z ]/g, "").trim() : "",
          car: (r[cols.vehicle] || "").replace(/^\s*\[[A-Z]+\]\s*/, "").trim(), // drops "[SR] "
          carClass: ((r[cols.vehicle] || "").match(/^\s*\[([A-Z]+)\]/) || [])[1] || "",   // "SR" from "[SR] ..."
          summit: (cols.summit >= 0 ? r[cols.summit] || "" : "").trim(),
          source: (cols.source >= 0 ? r[cols.source] || "" : "").trim(),
          link: (cols.source >= 0 && links && links[ri] && links[ri][cols.source]) || ""
        };
      }
    }
    return null;
  }

  // Sheets API answer -> { rows: text grid, links: matching grid of video links }
  function fromApi(json) {
    const rowData = (((json.sheets || [])[0] || {}).data || [])[0]?.rowData || [];
    const rows = [], links = [];
    for (const rd of rowData) {
      const vals = rd.values || [];
      rows.push(vals.map(v => v.formattedValue || ""));
      links.push(vals.map(v => {
        if (v.hyperlink) return v.hyperlink;
        const run = (v.textFormatRuns || []).find(t => t.format && t.format.link && t.format.link.uri);
        return run ? run.format.link.uri : "";
      }));
    }
    return { rows, links };
  }

  const inflight = {};   // one download per tab even when many events ask at once (events pages)
  function loadSheet(tab) {
    if (!inflight[tab]) inflight[tab] = loadSheetNow(tab).finally(() => setTimeout(() => { delete inflight[tab]; }, CACHE_MS));
    return inflight[tab];
  }
  async function loadSheetNow(tab) {
    const CACHE_KEY = "tc2-sheet-v3-" + tab;
    try {
      const c = JSON.parse(sessionStorage.getItem(CACHE_KEY) || "null");
      if (c && Date.now() - c.t < CACHE_MS) return c.data;
    } catch (e) {}
    let data = null;
    if (API_KEY) {
      try {
        const res = await fetch(apiUrl(tab) + encodeURIComponent(API_KEY), { cache: "no-store" });
        if (res.ok) data = fromApi(await res.json());
        else console.warn("Sheets API answered " + res.status + "; using CSV instead (no video links).");
      } catch (e) { console.warn("Sheets API unreachable; using CSV instead.", e); }
    }
    if (!data) {
      const res = await fetch(csvUrl(tab), { cache: "no-store" });
      if (!res.ok) throw new Error("Sheet download failed: " + res.status);
      data = { rows: parseCSV(await res.text()), links: null };
    }
    try { sessionStorage.setItem(CACHE_KEY, JSON.stringify({ t: Date.now(), data })); } catch (e) {}
    return data;
  }

  /* ---------- Places 2-10: "Leaderboard HUB Website 2-10" ----------
     Put the sheet's ID here (the long code in its address, between /d/ and /edit) once it is
     uploaded to Google Drive and shared as "Anyone with the link can view". Empty = not used;
     the site then shows the places saved in js/races.js. */
  const PLACES_SHEET_ID = "1fKpOw1lHJV4WfWcA9EXbRXneOgCewLkdyl8IHPmvFVQ";   // "Leaderboard HUB Website" places sheet
  const placesUrl = tab => `https://docs.google.com/spreadsheets/d/${PLACES_SHEET_ID}/gviz/tq?tqx=out:csv&headers=1&sheet=${encodeURIComponent(tab)}`;
  async function loadPlaces(tab, id = PLACES_SHEET_ID) {
    const KEY = "tc2-places-v1-" + (id === PLACES_SHEET_ID ? "" : id.slice(0, 8) + "-") + tab;
    try { const c = JSON.parse(sessionStorage.getItem(KEY) || "null"); if (c && Date.now() - c.t < CACHE_MS) return c.rows; } catch (e) {}
    let rows = null;
    if (API_KEY) {   // the API gives every cell exactly as shown in the sheet (the CSV export can drop numbers in mixed columns)
      try {
        const res = await fetch(`https://sheets.googleapis.com/v4/spreadsheets/${id}/values/${encodeURIComponent(tab)}?key=${encodeURIComponent(API_KEY)}`, { cache: "no-store" });
        if (res.ok) rows = ((await res.json()).values || []).map(r => r.map(c => String(c)));
        else console.warn("Sheets API answered " + res.status + " for the places sheet; using CSV instead.");
      } catch (e) { console.warn("Sheets API unreachable for the places sheet; using CSV instead.", e); }
    }
    if (!rows) {
      const res = await fetch(`https://docs.google.com/spreadsheets/d/${id}/gviz/tq?tqx=out:csv&headers=1&sheet=${encodeURIComponent(tab)}`, { cache: "no-store" });
      if (!res.ok) throw new Error("Places sheet download failed: " + res.status);
      rows = parseCSV(await res.text());
    }
    try { sessionStorage.setItem(KEY, JSON.stringify({ t: Date.now(), rows })); } catch (e) {}
    return rows;
  }
  /* Rows of the places sheet for one event -> players for places 2-10, and 11+ when ties needed extra rows (null if none filled in).
     Columns: Section, Event, Place, Owner, Platform, Time / Score, 2nd unit, Summit, Vehicle, Source, Helped */
  function findPlaces(rows, sectionName, eventName) {
    const s = norm(sectionName), e = norm(eventName), out = [], holders = [];
    for (const r of rows) {
      if (norm(r[0]) !== s || norm(r[1]) !== e) continue;
      const holder = /^\s*([–—-]|1)\s*$/.test(r[2] || "");   // the world record holders' own rows ("–" in the sheet, "1" from the runs sheet)
      const place = parseInt(r[2], 10), name = (r[3] || "").trim();
      if (!name || (!holder && !(place >= 2 && place <= 60))) continue;   // past 10 when ties need extra rows
      const veh = (r[8] || "").trim(), src = (r[9] || "").trim();
      const mark = /\s*(ᯓ|➤)+\s*/g;
      const row = { name: name.replace(mark, "").trim(), assisted: /^\s*y/i.test(r[10] || "") || r.some(c => /ᯓ|➤/.test(c || "")),   // "Helped" column K = Yes, or ᯓ➤ typed in the row
        platform: (r[4] || "").trim(), time: (r[5] || "").replace(mark, "").trim(), time2: (r[6] || "").replace(mark, "").trim(),
        summit: (r[7] || "").trim(), car: veh.replace(/^\s*\[[A-Z]+\]\s*/, ""), carClass: (veh.match(/^\s*\[([A-Z]+)\]/) || [])[1] || "",
        link: /^https?:\/\//i.test(src) ? src : "" };
      if (holder) holders.push(row); else out[place - 2] = row;
    }
    if (!out.length && !holders.length) return null;
    const res = Array.from({ length: Math.max(9, out.length) }, (_, i) => out[i] || null);
    res.holders = holders;   // the holders' platform and run link, for ties (see withTies in js/race-page.js)
    return res;
  }
  /* ---------- Runs sheet: "Leaderboard HUB Website Runs" (replaces both 2-10 sheets once its ID is set) ----------
     Every run from 2nd place down, once: Section, Event, Place, Solo place (both filled in by its script), Owner,
     Platform, Time / Score, 2nd unit, Summit, Vehicle, Source, Helped (columns found by their headings) (Yes = crew help, only counts on Main; No = solo, counts on Main and Solo). No place numbers:
     the site sorts the runs (times fastest first, scores highest first), keeps each player's best run per platform,
     and leaves out whoever holds 1st on that leaderboard's Big Sheet. The result has the same layout as the old
     2-10 sheets (with place numbers), so everything that read those keeps working.
     Empty = the old 2-10 sheets above are used. */
  const RUNS_SHEET_ID = "1QeRTOX1mDvDO-rpkZ3k1dcAe-zmulhrJgFSzlcPLFTE";   // "Leaderboard HUB Website Runs"
  const runsMemo = {};
  const resultNum = t => { let x = String(t || "").replace(/\s*(ᯓ|➤)+\s*/g, "").split("|")[0].trim();
    if (/^\d{1,2}\.\d{2}\.\d{1,3}$/.test(x)) x = x.replace(".", ":");   // 03.41.831 typed for 03:41.831
    if (/:/.test(x)) { const p = x.split(":").map(Number); return { time: true, v: p.reduce((a, b) => a * 60 + b, 0) }; }
    const n = parseFloat(x.replace(/[^\d.]/g, "")); return { time: false, v: isNaN(n) ? NaN : n }; };
  // times or scores: whichever most results are (one mistyped result can't flip a time leaderboard)
  const isTimes = rs => { const t = rs.filter(r => r.time).length; return t > 0 && t >= rs.length - t; };
  const platOf = p => /xbox/i.test(p) ? "xbox" : /stadia/i.test(p) ? "stadia" : /play\s*station|^\s*ps/i.test(p) ? "ps" : /^\s*pc\b/i.test(p) ? "pc" : "";
  const nk = n => String(n || "").replace(/\s*(ᯓ|➤)+\s*/g, "").replace(/\s+/g, " ").trim().toLowerCase();
  /* Slipstream events: their solo runs live on their own tab, "Solo Slipped Events" / "Solo Slipped Skills", so the
     much faster slipstream runs (Main) and the solo runs (Solo) don't sit in one list. An event on that tab gets its
     Solo board from there (every run on it counts as solo) and its Main board from the Events / Skills tab only.
     Read through the Sheets API only: a missing tab must come back empty, never as another tab. */
  const slipMemo = {};
  function loadSlipped(tab) {
    const name = "Solo Slipped " + tab;
    if (!slipMemo[tab]) slipMemo[tab] = (async () => {
      const KEY = "tc2-slipped-v1-" + tab;
      try { const c = JSON.parse(sessionStorage.getItem(KEY) || "null"); if (c && Date.now() - c.t < CACHE_MS) return c.rows; } catch (e) {}
      let rows = [];
      try {
        const res = await fetch(`https://sheets.googleapis.com/v4/spreadsheets/${RUNS_SHEET_ID}/values/${encodeURIComponent(name)}?key=${encodeURIComponent(API_KEY)}`, { cache: "no-store" });
        if (res.ok) rows = ((await res.json()).values || []).map(r => r.map(c => String(c)));
      } catch (e) {}
      try { sessionStorage.setItem(KEY, JSON.stringify({ t: Date.now(), rows })); } catch (e) {}
      return rows;
    })().finally(() => setTimeout(() => { delete slipMemo[tab]; }, CACHE_MS));
    return slipMemo[tab];
  }
  function runsPlaces(tab, solo) {
    const k = tab + (solo ? "|solo" : "|main");
    if (!runsMemo[k]) runsMemo[k] = (async () => {
      const [mainRows, slipRows, holders] = await Promise.all([
        loadPlaces(tab, RUNS_SHEET_ID),
        API_KEY ? loadSlipped(tab) : Promise.resolve([]),
        (solo ? loadSolo(tab) : loadSheet(tab).then(d => d.rows)).then(r => listRecords(r, tab)).catch(() => [])
      ]);
      // events that have a Solo Slipped block
      const slipped = new Set(slipRows.filter(r => r.length > 1 && String(r[1] || "").trim() && norm(r[1]) !== "event" && norm(r[1]) !== "skill")
        .map(r => norm(r[0]) + "|" + norm(r[1])));
      const rows = solo
        ? mainRows.filter(r => !slipped.has(norm(r[0]) + "|" + norm(r[1]))).concat(slipRows.map(r => r.slice()).map(r => (r.__slip = 1, r)))
        : mainRows;
      const wr = {};
      holders.forEach(h => { (wr[norm(h.section) + "|" + norm(h.event)] = wr[norm(h.section) + "|" + norm(h.event)] || []).push(h); });
      // the columns, by their headings (so a column added or moved in the sheet doesn't break anything)
      const head = (rows.find(r => r.some(c => norm(c) === "owner")) || []).map(norm);
      const at = (re, d) => { const i = head.findIndex(h => re.test(h)); return i >= 0 ? i : d; };
      const ix = { sec: at(/^section/, 0), ev: at(/^event|^skill/, 1), owner: at(/^owner/, 4), plat: at(/^platform/, 5), time: at(/^time|^score/, 6),
                   t2: at(/^2nd unit/, 7), summit: at(/^summit/, 8), veh: at(/^vehicle/, 9), src: at(/^source/, 10), helped: at(/^helped/, 11) };
      const events = new Map();
      rows.forEach(row => {
        const r = [row[ix.sec], row[ix.ev], row[ix.owner], row[ix.plat], row[ix.time], row[ix.t2], row[ix.summit], row[ix.veh], row[ix.src], row[ix.helped]].map(c => c == null ? "" : String(c));
        const name = r[2].replace(/\s*(ᯓ|➤)+\s*/g, "").trim();
        if (!name || norm(r[2]) === "owner" || !r[4].trim()) return;
        if (platOf(r[3]) === "stadia") return;   // Stadia has its own sheet and its own boards (see getStadia)
        if (solo && !row.__slip && !/^\s*n/i.test(r[9])) return;   // Solo: only runs with Helped = No (a Solo Slipped tab is all solo)
        const ek = norm(r[0]) + "|" + norm(r[1]);
        if (!events.has(ek)) events.set(ek, []);
        events.get(ek).push(r);
      });
      const out = [];
      events.forEach((list, ek) => {
        const holderList = wr[ek] || [];
        const isHolder = r => holderList.some(h => h.name.split("/").some(n => nk(n) === nk(r[2]) && (!platOf(h.platform) || !platOf(r[3]) || platOf(h.platform) === platOf(r[3]))));
        const allTimes = isTimes(list.map(r => resultNum(r[4])));
        // the record holders' own rows (platform, run link): passed on as place "1" so ties can use them
        const hseen = new Set();
        list.filter(isHolder).sort((a, b) => (/^https?:/i.test(b[8]) ? 1 : 0) - (/^https?:/i.test(a[8]) ? 1 : 0)).forEach(r => {
          const hk = nk(r[2]) + "|" + platOf(r[3] || ""); if (hseen.has(hk)) return; hseen.add(hk);
          out.push([r[0], r[1], "1", r[2], r[3], r[4], r[5], r[6], r[7], r[8], r[9]]);
        });
        list = list.filter(r => !isHolder(r)).sort((a, b) => {
          const x = resultNum(a[4]), y = resultNum(b[4]);
          if (isNaN(x.v)) return 1; if (isNaN(y.v)) return -1;
          return allTimes ? x.v - y.v : y.v - x.v;
        });
        const seen = new Set();
        let place = 2;
        list.forEach(r => {
          const pk = nk(r[2]) + "|" + platOf(r[3] || "");
          if (seen.has(pk)) return;   // a player's slower run on the same platform
          seen.add(pk);
          out.push([r[0], r[1], String(place++), r[2], r[3], r[4], r[5], r[6], r[7], r[8], r[9]]);
        });
      });
      return out;
    })().finally(() => setTimeout(() => { delete runsMemo[k]; }, CACHE_MS));
    return runsMemo[k];
  }
  /* Stadia: its own sheet, "Leaderboard HUB Website Stadia" (Events and Skills tabs, same columns as the runs
     sheet), kept apart from PC / Playstation / Xbox. Its board starts at 1 (no Big Sheet record), each player's best
     run once. No Stadia run was helped, so the sheet has no Helped column and Main and Solo show the same runs.
     Returns players in place order (null if none for this event).
     Empty ID = no Stadia boards yet. */
  const STADIA_SHEET_ID = "1JJMwrusGrV27f6AEfcb4aTdzSGPnlsI99EweVKQFCOU";   // "Leaderboard HUB Website Stadia"
  const stadiaMemo = {};
  async function getStadia(sectionName, eventName, solo, tab = "Events") {
    if (!STADIA_SHEET_ID) return null;
    if (!stadiaMemo[tab]) stadiaMemo[tab] = loadPlaces(tab, STADIA_SHEET_ID).catch(() => [])
      .finally(() => setTimeout(() => { delete stadiaMemo[tab]; }, CACHE_MS));
    const rows = await stadiaMemo[tab];
    const head = (rows.find(r => r.some(c => norm(c) === "owner")) || []).map(norm);
    const at = (re, d) => { const i = head.findIndex(h => re.test(h)); return i >= 0 ? i : d; };
    const ix = { sec: at(/^section/, 0), ev: at(/^event|^skill/, 1), owner: at(/^owner/, 3), time: at(/^time|^score/, 5),
                 t2: at(/^2nd unit/, 7), summit: at(/^summit/, 8), veh: at(/^vehicle/, 9), src: at(/^source/, 10), helped: at(/^helped/, -1) };
    const s = norm(sectionName), e = norm(eventName), mark = /\s*(ᯓ|➤)+\s*/g, c = (r, i) => String(r[i] == null ? "" : r[i]);
    let list = rows.filter(r => norm(c(r, ix.sec)) === s && norm(c(r, ix.ev)) === e && c(r, ix.owner).trim() && norm(c(r, ix.owner)) !== "owner"
      && !isNaN(resultNum(c(r, ix.time)).v) && (!solo || ix.helped < 0 || !/^\s*y/i.test(c(r, ix.helped))));
    if (!list.length) return null;
    const allTimes = isTimes(list.map(r => resultNum(c(r, ix.time))));
    list.sort((a, b) => { const x = resultNum(c(a, ix.time)).v, y = resultNum(c(b, ix.time)).v; return allTimes ? x - y : y - x; });
    const seen = new Set();
    return list.filter(r => { const k = nk(c(r, ix.owner)); if (seen.has(k)) return false; seen.add(k); return true; }).map(r => {
      const veh = c(r, ix.veh).trim(), src = c(r, ix.src).trim();
      return { name: c(r, ix.owner).replace(mark, "").trim(), assisted: ix.helped >= 0 && /^\s*y/i.test(c(r, ix.helped)), platform: "Stadia",
        time: c(r, ix.time).replace(mark, "").trim(), time2: c(r, ix.t2).replace(mark, "").trim(), summit: c(r, ix.summit).trim(),
        car: veh.replace(/^\s*\[[A-Z]+\]\s*/, ""), carClass: (veh.match(/^\s*\[([A-Z]+)\]/) || [])[1] || "",
        link: /^https?:\/\//i.test(src) ? src : "" };
    });
  }
  async function getPlaces(sectionName, eventName, tab = "Events") {
    if (RUNS_SHEET_ID) return findPlaces(await runsPlaces(tab, false), sectionName, eventName);
    if (!PLACES_SHEET_ID) return null;
    return findPlaces(await loadPlaces(tab), sectionName, eventName);
  }

  async function getRecord(sectionName, eventName, tab = "Events") {
    const { rows, links } = await loadSheet(tab);
    return findRecord(rows, sectionName, eventName, links);
  }

  /* Every name on the leaderboards: 1st places from The Big Sheet and places 2-10 from the places
     sheet -> [{ name, section, event, tab, place, platform, vehicle }]. Used for claiming names on the account page. */
  function listRecords(rows, tab) {
    const out = [];
    let section = "", cols = null;
    for (const r of rows) {
      const filled = r.filter(c => c.trim() !== "");
      const labels = r.map(norm);
      // a header row: "Event:"/"Skill:" plus "Owner:" (or just "Platform:", when the "Owner:" label was left out)
      const isHeader = (labels.includes("event") || labels.includes("skill")) && (labels.includes("owner") || labels.includes("platform"));
      const title = filled.find(c => /:\s*$/.test(c));
      if (!isHeader && title && filled.length <= 2) { section = title.replace(/:\s*$/, "").trim(); continue; }
      if (isHeader) { cols = { event: labels.findIndex(l => l === "event" || l === "skill"), owner: labels.indexOf("owner") >= 0 ? labels.indexOf("owner") : labels.indexOf("platform") - 1, platform: labels.indexOf("platform"), vehicle: labels.indexOf("vehicle"),
        time: labels.findIndex(l => ["time/score", "time", "score"].includes(l) || /^mph\b|^yards\b/.test(l)) }; continue; }
      if (!cols || !section || cols.owner < 0) continue;
      const event = (r[cols.event] || "").replace(/:\s*$/, "").trim(), name = (r[cols.owner] || "").replace(/\s*(ᯓ|➤)+\s*/g, "").trim();
      // "Too many ties": nobody named. Kept as an open tie that verified players can request on the account page.
      const time = cols.time >= 0 ? (r[cols.time] || "").trim() : "";
      if (event && /^too many ties$/i.test(name)) out.push({ name: "", open: true, section, event, tab, place: 1, time });
      else if (event && name) out.push({ name, section, event, tab, place: 1,
        platform: cols.platform >= 0 ? (r[cols.platform] || "").trim() : "", vehicle: cols.vehicle >= 0 ? (r[cols.vehicle] || "").trim() : "", time });
    }
    return out;
  }
  async function getAllNames() {
    const tabs = ["Events", "Skills"];
    const big = await Promise.all(tabs.map(t => loadSheet(t).then(d => listRecords(d.rows, t)).catch(() => [])));
    const places = PLACES_SHEET_ID || RUNS_SHEET_ID ? await Promise.all(tabs.map(t => (RUNS_SHEET_ID ? runsPlaces(t, false) : loadPlaces(t)).then(rows => rows.map(r => {
      const place = parseInt(r[2], 10), name = (r[3] || "").replace(/\s*(ᯓ|➤)+\s*/g, "").trim();
      return place >= 2 && place <= 60 && name ? { name, section: (r[0] || "").trim(), event: (r[1] || "").trim(), tab: t, place,
        platform: (r[4] || "").trim(), vehicle: (r[8] || "").trim(), time: (r[5] || "").trim() } : null;
    }).filter(Boolean)).catch(() => []))) : [];
    return [].concat(...big, ...places);
  }

  /* ---------- Solo records: "The Crew 2 | The Official Solo Leaderboards" ----------
     Same layout as The Big Sheet (Events and Skills tabs). Must be shared as "Anyone with the link can view".
     Only 1st places (there is no 2-10 sheet for solo). -> same entries as getAllNames, with solo: true */
  const SOLO_SHEET_ID = "1WphhQEUO7RuQBVoo__jvQ0Au7QhKO0XYxkb96rercxU";
  async function loadSolo(tab) {
    const KEY = "tc2-solo-v1-" + tab;
    try { const c = JSON.parse(sessionStorage.getItem(KEY) || "null"); if (c && Date.now() - c.t < CACHE_MS) return c.rows; } catch (e) {}
    let rows = null;
    if (API_KEY) {
      try {
        const res = await fetch(`https://sheets.googleapis.com/v4/spreadsheets/${SOLO_SHEET_ID}/values/${encodeURIComponent(tab)}?key=${encodeURIComponent(API_KEY)}`, { cache: "no-store" });
        if (res.ok) rows = ((await res.json()).values || []).map(r => r.map(v => v == null ? "" : String(v)));
        else console.warn("Solo sheet: Sheets API answered " + res.status + "; trying CSV.");
      } catch (e) { console.warn("Solo sheet: Sheets API unreachable; trying CSV.", e); }
    }
    if (!rows) {
      const res = await fetch(`https://docs.google.com/spreadsheets/d/${SOLO_SHEET_ID}/gviz/tq?tqx=out:csv&headers=0&sheet=${encodeURIComponent(tab)}`, { cache: "no-store" });
      if (!res.ok) throw new Error("Solo sheet download failed: " + res.status);
      rows = parseCSV(await res.text());
    }
    try { sessionStorage.setItem(KEY, JSON.stringify({ t: Date.now(), rows })); } catch (e) {}
    return rows;
  }
  // The solo sheet with its video links (like The Big Sheet), for the Solo leaderboards
  const soloInflight = {};
  function loadSoloLinked(tab) {
    if (!soloInflight[tab]) soloInflight[tab] = (async () => {
      const KEY = "tc2-solo-linked-v1-" + tab;
      try { const c = JSON.parse(sessionStorage.getItem(KEY) || "null"); if (c && Date.now() - c.t < CACHE_MS) return c.data; } catch (e) {}
      let data = null;
      if (API_KEY) {
        try {
          const res = await fetch(`https://sheets.googleapis.com/v4/spreadsheets/${SOLO_SHEET_ID}?ranges=${encodeURIComponent(tab)}&fields=${encodeURIComponent("sheets.data.rowData.values(formattedValue,hyperlink,textFormatRuns.format.link.uri)")}&key=${encodeURIComponent(API_KEY)}`, { cache: "no-store" });
          if (res.ok) data = fromApi(await res.json());
        } catch (e) {}
      }
      if (!data) data = { rows: await loadSolo(tab), links: null };
      try { sessionStorage.setItem(KEY, JSON.stringify({ t: Date.now(), data })); } catch (e) {}
      return data;
    })().finally(() => setTimeout(() => { delete soloInflight[tab]; }, CACHE_MS));
    return soloInflight[tab];
  }
  async function getSoloRecord(sectionName, eventName, tab = "Events") {
    const { rows, links } = await loadSoloLinked(tab);
    return findRecord(rows, sectionName, eventName, links);
  }
  /* Solo places 2-10: a copy of the 2-10 sheet for the solo leaderboards (same columns, same Apps Script).
     Put its ID here once it's made and shared as "Anyone with the link can view". Empty = Solo boards show 1st place only. */
  const SOLO_PLACES_SHEET_ID = "1Jsxtj6Q0gASc1Df_XH_gFns5LKk4NP9lT0DS510RnDs";   // "Leaderboard HUB Website Solo 2-10"
  async function getSoloPlaces(sectionName, eventName, tab = "Events") {
    if (RUNS_SHEET_ID) return findPlaces(await runsPlaces(tab, true), sectionName, eventName);
    if (!SOLO_PLACES_SHEET_ID) return null;
    return findPlaces(await loadPlaces(tab, SOLO_PLACES_SHEET_ID), sectionName, eventName);
  }

  /* Community managers: a link straight to one event's rows in a 2-10 sheet (main or solo).
     Finds the tab's id (gid) and the event's first row, so the sheet opens right there. */
  const gidCache = {};
  async function placesSheetLink(solo, sectionName, eventName, tab = "Events", which = "") {
    const id = which === "stadia" ? STADIA_SHEET_ID : RUNS_SHEET_ID || (solo ? SOLO_PLACES_SHEET_ID : PLACES_SHEET_ID);   // one runs sheet for both, once it's set
    if (!id) return "";
    let url = `https://docs.google.com/spreadsheets/d/${id}/edit`;
    try {
      if (!gidCache[id]) gidCache[id] = fetch(`https://sheets.googleapis.com/v4/spreadsheets/${id}?fields=sheets.properties(sheetId,title)&key=${encodeURIComponent(API_KEY)}`)
        .then(r => r.ok ? r.json() : { sheets: [] }).then(j => Object.fromEntries((j.sheets || []).map(x => [x.properties.title, x.properties.sheetId])));
      const s = norm(sectionName), e = norm(eventName);
      // Solo on a slipstream event: its solo runs are on the Solo Slipped tab
      let rows = null;
      if (solo && id === RUNS_SHEET_ID && which !== "stadia") {
        const sr = await loadSlipped(tab);
        if (sr.some(r => norm(r[0]) === s && norm(r[1]) === e)) { rows = sr; tab = "Solo Slipped " + tab; }
      }
      const gid = (await gidCache[id])[tab];
      if (gid == null) return url;
      rows = rows || await loadPlaces(tab, id);
      const i = rows.findIndex(r => norm(r[0]) === s && norm(r[1]) === e);   // same columns A and B in the runs sheet
      return url + `#gid=${gid}` + (i >= 0 ? `&range=A${i + 1}` : "");
    } catch (err) { return url; }
  }

  let soloP = null;
  function getSoloNames() {
    if (!soloP) soloP = Promise.all(["Events", "Skills"].map(t => loadSolo(t).then(rows => listRecords(rows, t)).catch(e => { console.warn(e); return []; })))
      .then(parts => [].concat(...parts).map(e => ({ ...e, solo: true })));
    return soloP;
  }

  return { getRecord, getPlaces, getStadia, getSoloRecord, getSoloPlaces, hasSoloPlaces: () => !!(SOLO_PLACES_SHEET_ID || RUNS_SHEET_ID), usesRuns: () => !!RUNS_SHEET_ID, placesSheetLink, getAllNames, getSoloNames, listRecords, findPlaces, parseCSV, findRecord, fromApi, csvUrl, apiUrl };
})();
if (typeof module !== "undefined") module.exports = SHEET_SYNC;
