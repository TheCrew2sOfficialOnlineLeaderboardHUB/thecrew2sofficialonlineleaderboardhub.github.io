/**
 * Leaderboard HUB · automatic 2-10 shift
 * --------------------------------------
 * Paste this into the 2-10 places spreadsheet: Extensions → Apps Script.
 * Then run "setup" once (see the instructions sent with this file).
 *
 * Every 5 minutes it compares The Big Sheet with what it saw last time. When a NEW PLAYER takes a
 * world record, it updates this sheet the same way you would by hand:
 *   - the previous world record holder is put at place 2 (with their time, platform, summit,
 *     vehicle and video link),
 *   - everyone below moves down one place,
 *   - whoever would end up 11th is removed,
 *   - if the new record holder was already somewhere in 2-10, they're taken out (they're 1st now)
 *     and only the players above them move down.
 * Each change is written to the "Auto changes" tab so you can see (and undo) what it did.
 *
 * It does NOT react to:
 *   - the same player improving their own record (2-10 doesn't change),
 *   - fixing a typo in the owner's name (similar name, same result),
 *   - other edits: links, vehicles, notes, formatting.
 * It waits until The Big Sheet has stopped changing for one check (5 minutes), so a record you're
 * still typing in isn't picked up half-finished.
 *
 * Extra rows for ties: the website gives players with the same result the same place, and still shows
 * every place down to 10th. So an event with a tie needs more than 9 rows here. The script adds them
 * by itself, right under the event (place 11, 12, …), as soon as you type a tied result:
 *   - one extra row for every result that equals the one above it (the first row is compared with
 *     the world record on The Big Sheet, so a player tied for 1st counts too),
 *   - an extra row that's empty again (the tie was fixed) is removed; rows you've filled in are never removed.
 * New rows copy the formatting, dropdowns and the 2nd unit formula of the event's last row, so nothing
 * changes color. It only writes Section, Event and Place in the new rows.
 */

const BIG_SHEET_ID = "1WphhQEUO7RuQBVoo__jvQ0Au7QhKO0XYxkb96rercxU";   // SOLO version: reads "The Crew 2 | The Official Solo Leaderboards" instead of The Big Sheet
const TABS = ["Events", "Skills"];                                      // same tab names in both sheets
const STATE_TAB = "_autoshift_state";                                  // hidden tab the script uses as memory
const LOG_TAB = "Auto changes";
const MAX_CHANGES = 25;
const MAX_PLACE = 60;     // the most places one event can grow to (ties)   // more than this at once = a big reorganisation of The Big Sheet: just re-read it, move nobody

/* ---------- run once ---------- */
function setup() {
  ScriptApp.getProjectTriggers().forEach(t => ScriptApp.deleteTrigger(t));
  ScriptApp.newTrigger("checkRecords").timeBased().everyMinutes(5).create();
  checkRecords();   // first run: remembers the current records, moves nobody
  SpreadsheetApp.getActive().toast("Automatic 2-10 shift is on. It checks The Big Sheet every 5 minutes.", "Leaderboard HUB", 8);
}

/* ---------- the check (runs every 5 minutes) ---------- */
function checkRecords() {
  const lock = LockService.getScriptLock();
  if (!lock.tryLock(20000)) return;
  try {
    const big = SpreadsheetApp.openById(BIG_SHEET_ID);
    const records = [];
    TABS.forEach(tab => {
      const sh = big.getSheetByName(tab);
      if (!sh) return;
      const range = sh.getDataRange();
      listRecords(range.getDisplayValues(), range.getRichTextValues(), tab).forEach(r => records.push(r));
    });
    if (!records.length) return;

    const book = SpreadsheetApp.getActive();
    const state = readState(book);
    try { fixTieRows(book, records); } catch (e) { log(book, ["Error", "", "", "", "Tie rows: " + e.message]); }
    const fingerprint = Utilities.base64Encode(Utilities.computeDigest(Utilities.DigestAlgorithm.MD5, JSON.stringify(records)));

    // Wait until The Big Sheet has been the same for one whole check, so half-typed records are ignored.
    if (state.pending !== fingerprint) { state.pending = fingerprint; writeState(book, state); return; }
    if (state.done === fingerprint) return;   // nothing new since the last time we acted

    if (!state.records) {   // very first run: just remember everything
      state.records = indexRecords(records, null); state.done = fingerprint; writeState(book, state);
      log(book, ["Started", "", "", "", "Remembering " + records.length + " records. Nobody moved."]);
      return;
    }

    const changes = findChanges(state.records, records);
    if (changes.length > MAX_CHANGES) {
      log(book, ["Skipped", "", "", "", changes.length + " records changed at once (looks like a big reorganisation). Nobody moved."]);
    } else {
      changes.forEach(c => applyShift(book, c));
    }
    state.records = indexRecords(records, state.records); state.done = fingerprint;
    writeState(book, state);
  } finally {
    lock.releaseLock();
  }
}

/* ---------- reading The Big Sheet (same rules as the website) ---------- */
function norm(s) { return String(s || "").normalize("NFC").replace(/:\s*$/, "").trim().toLowerCase().replace(/\s+/g, " "); }
// exact names: only capitals and extra spaces are ignored ("Jexziu" and "Jexziu." are different players)
function nameKey(s) { return String(s || "").replace(/\s+/g, " ").trim().toLowerCase(); }
function resultKey(s) {
  const t = String(s || "").split("|")[0].replace(/\([^)]*\)/g, "").trim();
  const m = t.match(/^(\d+):(\d+(?:\.\d+)?)$/);
  if (m) return String(+m[1] * 60 + +m[2]);
  const n = t.replace(/[^\d.]/g, "");
  return n ? String(+n) : t.toLowerCase();
}

function listRecords(rows, rich, tab) {
  const out = [];
  let section = "", cols = null;
  rows.forEach((r, ri) => {
    const filled = r.filter(c => String(c).trim() !== "");
    const labels = r.map(norm);
    const isHeader = (labels.indexOf("event") >= 0 || labels.indexOf("skill") >= 0) && labels.indexOf("owner") >= 0;
    const title = filled.find(c => /:\s*$/.test(c));
    if (!isHeader && title && filled.length <= 2) { section = String(title).replace(/:\s*$/, "").trim(); return; }
    if (isHeader) {
      const at = names => labels.findIndex(l => names.indexOf(l) >= 0);
      const value = labels.findIndex(l => ["time/score", "time", "score"].indexOf(l) >= 0 || /^mph\b|^yards\b/.test(l));
      const time2 = value >= 0 && /\|/.test(labels[value]) && labels[value + 1] === "" ? value + 1 : -1;
      cols = { event: at(["event", "skill"]), owner: at(["owner"]), platform: at(["platform"]), time: value, time2: time2,
               summit: at(["summit"]), vehicle: at(["vehicle"]), source: at(["source"]) };
      return;
    }
    if (!cols || !section || cols.owner < 0 || cols.event < 0) return;
    const event = String(r[cols.event] || "").replace(/:\s*$/, "").trim();
    if (!event) return;
    const cell = i => i >= 0 ? String(r[i] || "").trim() : "";
    let link = "";
    if (cols.source >= 0 && rich[ri] && rich[ri][cols.source]) {
      const rt = rich[ri][cols.source];
      link = rt.getLinkUrl() || (rt.getRuns().map(x => x.getLinkUrl()).filter(Boolean)[0] || "");
    }
    if (!link && /^https?:\/\//i.test(cell(cols.source))) link = cell(cols.source);
    out.push({
      tab: tab, section: section, event: event,
      owner: cell(cols.owner).replace(/\s*(ᯓ|➤)+\s*/g, "").trim(),
      platform: cell(cols.platform),
      time: cell(cols.time).replace(/\s*(ᯓ|➤)+\s*/g, "").trim(),
      time2: cell(cols.time2).replace(/\s*(ᯓ|➤)+\s*/g, "").trim(),
      summit: cell(cols.summit), vehicle: cell(cols.vehicle), link: link,
      helped: r.some(c => /ᯓ|➤/.test(String(c || "")))
    });
  });
  return out;
}

const recKey = r => [r.tab, norm(r.section), norm(r.event)].join("|");
/* Remember every record. When only the result changed (same owner), also keep the row as it was
   before ("prev"): if you type the new time first and the new owner's name a bit later, the old holder
   still goes to 2nd with THEIR time, not the new one. */
function indexRecords(list, before) {
  const m = {};
  list.forEach(r => {
    const was = before && before[recKey(r)];
    let prev = was ? was.prev || null : null;
    if (was && nameKey(was.owner) === nameKey(r.owner) && resultKey(was.time) !== resultKey(r.time)) {
      prev = Object.assign({}, was); delete prev.prev;
    }
    m[recKey(r)] = prev ? Object.assign({}, r, { prev: prev }) : r;
  });
  return m;
}

/* A real new record holder: the owner changed, and either the result changed too or the names are
   clearly different people (not a typo fix like "Jexziu" -> "Jexzlu"). Ties ("Too many ties") are skipped. */
function findChanges(before, now) {
  const out = [];
  now.forEach(r => {
    const was = before[recKey(r)];
    if (!was) return;
    const a = nameKey(was.owner), b = nameKey(r.owner);
    if (!a || !b || a === b) return;
    if (/^toomanyties$/.test(a) || /^toomanyties$/.test(b)) return;
    if (/\//.test(was.owner) || /\//.test(r.owner)) return;   // "Player1/Player2" ties
    const resultChanged = resultKey(was.time) !== resultKey(r.time);
    if (!resultChanged && looksLikeTypo(a, b)) return;
    // result unchanged since an earlier edit -> the old holder's real row is the one saved before that edit
    const old = !resultChanged && was.prev && nameKey(was.prev.owner) === a ? was.prev : was;
    out.push({ now: r, was: old });
  });
  return out;
}
function looksLikeTypo(a, b) {
  if (a.indexOf(b) >= 0 || b.indexOf(a) >= 0) return true;
  const d = [];   // edit distance
  for (let i = 0; i <= a.length; i++) { d[i] = [i]; }
  for (let j = 0; j <= b.length; j++) d[0][j] = j;
  for (let i = 1; i <= a.length; i++) for (let j = 1; j <= b.length; j++)
    d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
  return d[a.length][b.length] <= 2;
}

/* ---------- moving people in this sheet ---------- */
// Columns in the 2-10 sheet: A Section, B Event, C Place, D Owner, E Platform, F Time/Score,
// G 2nd unit (often a formula: never overwritten), H Summit, I Vehicle, J Source (solo runs: no Helped column)
function applyShift(book, c) {
  const sh = book.getSheetByName(c.now.tab);
  if (!sh) return;
  const last = sh.getLastRow();
  const ab = sh.getRange(2, 1, last - 1, 3).getValues();
  const rows = [];
  ab.forEach((r, i) => { if (norm(r[0]) === norm(c.now.section) && norm(r[1]) === norm(c.now.event)) rows.push({ row: i + 2, place: +r[2] }); });
  if (!rows.length) { log(book, ["Not found", c.now.tab, c.now.section, c.now.event, "This event isn't in the 2-10 sheet, so nobody moved."]); return; }
  rows.sort((x, y) => x.place - y.place);

  const first = rows[0].row, n = rows[rows.length - 1].row - first + 1;
  const block = sh.getRange(first, 4, n, 7);          // D..J
  const values = block.getValues(), formulas = block.getFormulas();
  const entries = [];
  rows.forEach(r => {
    const v = values[r.row - first];
    if (String(v[0]).trim()) entries.push({ owner: v[0], platform: v[1], time: v[2], time2: v[3], summit: v[4], vehicle: v[5], source: v[6] });
  });

  const newKey = nameKey(c.now.owner), oldKey = nameKey(c.was.owner);
  const removed = entries.filter(e => nameKey(e.owner) === newKey).map(e => e.owner);
  let list = entries.filter(e => { const k = nameKey(e.owner); return k !== newKey && k !== oldKey; });
  const speed = /\|/.test(c.was.time) && !c.was.time2;   // speedtraps: "447.3 | 719.9" in one cell -> MPH only (G works out KM/H)
  list.unshift({
    owner: c.was.owner, platform: c.was.platform,
    time: speed ? c.was.time.split("|")[0].trim() : c.was.time, time2: c.was.time2,
    summit: c.was.summit, vehicle: c.was.vehicle, source: c.was.link || ""
  });
  const dropped = list.slice(rows.length).map(e => e.owner);
  list = list.slice(0, rows.length);

  rows.forEach((r, i) => {
    const e = list[i] || {};
    const at = r.row - first;
    const keepG = formulas[at][3] !== "";
    sh.getRange(r.row, 4, 1, 3).setValues([[e.owner || "", e.platform || "", e.time || ""]]);   // D E F
    if (!keepG) sh.getRange(r.row, 7).setValue(e.time2 || "");                                    // G (only when it isn't a formula)
    sh.getRange(r.row, 8, 1, 3).setValues([[e.summit || "", e.vehicle || "", e.source || ""]]);   // H I J
  });

  const notes = [c.was.owner + " moved to 2nd"];
  if (removed.length) notes.push(removed.join(", ") + " taken out of 2-10 (new world record holder)");
  if (dropped.length) notes.push(dropped.join(", ") + " dropped (would be 11th)");
  log(book, ["Moved", c.now.tab, c.now.section, c.now.event, "New record by " + c.now.owner + ". " + notes.join(". ") + "."]);
}


/* ---------- extra rows for ties ---------- */
/* Runs by itself when you edit the Events or Skills tab (a simple trigger: nothing to set up). It uses the
   world records the 5-minute check last saw; the 5-minute check also runs it with fresh ones. */
function onEdit(e) {
  try {
    const sh = e && e.range && e.range.getSheet();
    if (!sh || TABS.indexOf(sh.getName()) < 0) return;
    if (e.range.getLastColumn() < 4 || e.range.getColumn() > 10) return;   // only edits in D..J
    const state = readState(sh.getParent());
    const records = state.records ? Object.keys(state.records).map(k => state.records[k]) : [];
    fixTieRows(sh.getParent(), records, sh.getName());
  } catch (err) {}
}

/* A result reduced to its digits, the same way the website compares results
   ("25,906PTS" = "25,906", "1:55.587" = "01:55.587"). Two-unit results compare their first unit only. */
function scoreKey(t) {
  return String(t || "").split("|")[0].replace(/\([^)]*\)/g, "").replace(/[^0-9]/g, "").replace(/^0+(?=\d)/, "");
}

function fixTieRows(book, records, onlyTab) {
  const wr = {};
  (records || []).forEach(r => { wr[recKey(r)] = r; });
  TABS.forEach(tab => {
    if (onlyTab && tab !== onlyTab) return;
    const sh = book.getSheetByName(tab);
    if (!sh) return;
    const last = sh.getLastRow();
    if (last < 2) return;
    const vals = sh.getRange(2, 1, last - 1, 10).getDisplayValues();
    // the events, each a run of rows with the same Section + Event
    const blocks = [];
    let cur = null;
    vals.forEach((v, i) => {
      const place = parseInt(v[2], 10);
      if (!String(v[1]).trim() || !(place >= 2)) { cur = null; return; }
      const k = norm(v[0]) + "|" + norm(v[1]);
      if (!cur || cur.k !== k) { cur = { k: k, section: v[0], event: v[1], rows: [] }; blocks.push(cur); }
      cur.rows.push({ row: i + 2, place: place, owner: String(v[3]).trim(), time: v[5],
                      filled: v.slice(3, 10).some(c => String(c).trim() !== "") });
    });
    const jobs = [];
    blocks.forEach(b => {
      const rec = wr[[tab, norm(b.section), norm(b.event)].join("|")];
      let prev = rec ? scoreKey(rec.time) : "", shared = 0;
      b.rows.slice().sort((x, y) => x.place - y.place).forEach(r => {
        if (!r.owner) return;
        const k = scoreKey(r.time);
        if (k && k === prev) shared++;
        prev = k;
      });
      const need = Math.min(9 + shared, MAX_PLACE - 1);
      const end = b.rows[b.rows.length - 1];
      if (need > b.rows.length) {
        jobs.push({ at: end.row, add: need - b.rows.length, b: b, from: end.place, shared: shared });
      } else if (b.rows.length > need) {
        // take away extra rows (past place 10) from the bottom, only while they're empty
        const gone = [];
        for (let i = b.rows.length - 1; i >= 0 && b.rows.length - gone.length > need; i--) {
          const r = b.rows[i];
          if (r.place <= 10 || r.filled) break;
          gone.push(r.row);
        }
        if (gone.length) jobs.push({ at: Math.min.apply(null, gone), del: gone.length, b: b });
      }
    });
    // bottom of the sheet first, so the row numbers above stay right
    jobs.sort((x, y) => y.at - x.at).forEach(j => {
      const width = sh.getLastColumn();
      if (j.add) {
        sh.insertRowsAfter(j.at, j.add);
        const src = sh.getRange(j.at, 1, 1, width), dst = sh.getRange(j.at + 1, 1, j.add, width);
        src.copyTo(dst, SpreadsheetApp.CopyPasteType.PASTE_FORMAT, false);           // same look as the row above
        src.copyTo(dst, SpreadsheetApp.CopyPasteType.PASTE_DATA_VALIDATION, false);  // same dropdowns
        if (sh.getRange(j.at, 7).getFormula()) sh.getRange(j.at, 7).copyTo(sh.getRange(j.at + 1, 7, j.add, 1), SpreadsheetApp.CopyPasteType.PASTE_FORMULA, false);
        const abc = [];
        for (let i = 1; i <= j.add; i++) abc.push([j.b.section, j.b.event, j.from + i]);
        sh.getRange(j.at + 1, 1, j.add, 3).setValues(abc);
        log(book, ["Added rows", tab, j.b.section, j.b.event, "Added place" + (j.add > 1 ? "s " + (j.from + 1) + "-" + (j.from + j.add) : " " + (j.from + 1)) +
          " because " + j.shared + (j.shared === 1 ? " result is" : " results are") + " tied with the one above."]);
      } else {
        sh.deleteRows(j.at, j.del);
        log(book, ["Removed rows", tab, j.b.section, j.b.event, "Removed " + j.del + " empty extra " + (j.del === 1 ? "row" : "rows") + " (fewer ties now)."]);
      }
    });
  });
}

/* ---------- memory and log ---------- */
function readState(book) {
  const sh = book.getSheetByName(STATE_TAB);
  if (!sh) return {};
  const v = sh.getRange(1, 1, Math.max(sh.getLastRow(), 1), 1).getValues().map(r => r[0]).join("");
  try { return v ? JSON.parse(v) : {}; } catch (e) { return {}; }
}
function writeState(book, state) {
  let sh = book.getSheetByName(STATE_TAB);
  if (!sh) { sh = book.insertSheet(STATE_TAB); sh.hideSheet(); }
  const text = JSON.stringify(state), parts = [];
  for (let i = 0; i < text.length; i += 40000) parts.push([text.slice(i, i + 40000)]);   // a cell holds 50,000 characters
  sh.clearContents();
  sh.getRange(1, 1, parts.length, 1).setValues(parts);
}
function log(book, cols) {
  let sh = book.getSheetByName(LOG_TAB);
  if (!sh) {
    sh = book.insertSheet(LOG_TAB);
    sh.appendRow(["When", "What", "Tab", "Section", "Event", "Details"]);
    sh.getRange(1, 1, 1, 6).setFontWeight("bold");
    sh.setFrozenRows(1);
  }
  sh.insertRowAfter(1);
  sh.getRange(2, 1, 1, 6).setValues([[new Date()].concat(cols)]);
}
