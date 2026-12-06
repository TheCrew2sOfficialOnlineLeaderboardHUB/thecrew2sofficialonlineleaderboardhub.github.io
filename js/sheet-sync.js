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
      const isHeader = (labels.includes("event") || labels.includes("skill")) && labels.includes("owner");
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
        cols = { event: at("event", "skill"), owner: at("owner"), platform: at("platform"),
                 time: value, time2, summit: at("summit"), vehicle: at("vehicle"), source: at("source") };
        continue;
      }
      if (!inSection) continue;
      if (cols && norm(r[cols.event]) === want) {
        return {
          name: (r[cols.owner] || "").trim(),
          platform: (r[cols.platform] || "").trim(),
          time: (r[cols.time] || "").replace(/[^\d:.,|()A-Za-z ]/g, "").replace(/\s+/g, " ").trim(), // drops the ᯓ➤ mark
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

  async function loadSheet(tab) {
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

  async function getRecord(sectionName, eventName, tab = "Events") {
    const { rows, links } = await loadSheet(tab);
    return findRecord(rows, sectionName, eventName, links);
  }

  return { getRecord, parseCSV, findRecord, fromApi, csvUrl, apiUrl };
})();
if (typeof module !== "undefined") module.exports = SHEET_SYNC;
