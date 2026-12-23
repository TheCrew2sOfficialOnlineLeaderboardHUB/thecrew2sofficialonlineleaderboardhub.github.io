/**
 * Leaderboard HUB · automatic 2-10 shift
 * --------------------------------------
 * Paste this into the 2-10 places spreadsheet: Extensions → Apps Script.
 * Then run "setup" once (see the instructions sent with this file).
 *
 * Every 5 minutes it compares The Big Sheet with what it saw last time. When a NEW PLAYER takes a
 * world record, it updates this sheet the same way you would by hand:
 *   - the previous world record holder is put at place 2 (with their time, platform, summit,
 *     vehicle, video link and Helped mark),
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

const BIG_SHEET_ID = "1FZn8bXCyMOPB8X3rRNNw9ZJ9ZMDu19fA2YXQ6ZwZ4UQ";   // The Big Sheet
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
// Same player = same name AND same platform. One name on two platforms (e.g. "ImRacer81" on PC and on
// Playstation) is two different accounts. If either row has no platform, the name alone decides.
function platKey(p) { return String(p || "").replace(/\s+/g, "").toLowerCase(); }
function samePlayer(a, b) {
  if (nameKey(a.owner) !== nameKey(b.owner)) return false;
  const x = platKey(a.platform), y = platKey(b.platform);
  return !x || !y || x === y;
}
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
    if (was && samePlayer(was, r) && resultKey(was.time) !== resultKey(r.time)) {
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
    if (!a || !b || samePlayer(was, r)) return;
    if (/^toomanyties$/.test(a) || /^toomanyties$/.test(b)) return;
    if (/\//.test(was.owner) || /\//.test(r.owner)) return;   // "Player1/Player2" ties
    const resultChanged = resultKey(was.time) !== resultKey(r.time);
    if (!resultChanged && looksLikeTypo(a, b)) return;
    // result unchanged since an earlier edit -> the old holder's real row is the one saved before that edit
    const old = !resultChanged && was.prev && samePlayer(was.prev, was) ? was.prev : was;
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
// G 2nd unit (often a formula: never overwritten), H Summit, I Vehicle, J Source, K Helped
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
  const block = sh.getRange(first, 4, n, 8);          // D..K
  const values = block.getValues(), formulas = block.getFormulas();
  const entries = [];
  rows.forEach(r => {
    const v = values[r.row - first];
    if (String(v[0]).trim()) entries.push({ owner: v[0], platform: v[1], time: v[2], time2: v[3], summit: v[4], vehicle: v[5], source: v[6], helped: v[7] });
  });

    const removed = entries.filter(e => samePlayer(e, c.now)).map(e => e.owner);
  let list = entries.filter(e => !samePlayer(e, c.now) && !samePlayer(e, c.was));
  const speed = /\|/.test(c.was.time) && !c.was.time2;   // speedtraps: "447.3 | 719.9" in one cell -> MPH only (G works out KM/H)
  list.unshift({
    owner: c.was.owner, platform: c.was.platform,
    time: speed ? c.was.time.split("|")[0].trim() : c.was.time, time2: c.was.time2,
    summit: c.was.summit, vehicle: c.was.vehicle, source: c.was.link || "", helped: c.was.helped ? "Yes" : "No"   // ᯓ➤ on The Big Sheet = helped; no mark = not helped
  });
  // nobody is dropped: when the list no longer fits (the 10th place is pushed down), the event gets an extra
  // row at the end, like a tie row, so the pushed-down player is kept on the sheet as 11th, 12th …
  // (the website only shows the top 10; the rows past 10th are the event's history)
  const kept = [], rowsSection = sh.getRange(rows[0].row, 1).getValue(), rowsEvent = sh.getRange(rows[0].row, 2).getValue();
  if (list.length > rows.length) {
    const extra = list.length - rows.length, lastRow = rows[rows.length - 1].row, lastPlace = rows[rows.length - 1].place;
    sh.insertRowsAfter(lastRow, extra);
    const width = sh.getLastColumn(), src = sh.getRange(lastRow, 1, 1, width), g = sh.getRange(lastRow, 7).getFormulaR1C1();
    for (let k = 1; k <= extra; k++) {
      const dst = sh.getRange(lastRow + k, 1, 1, width);
      src.copyTo(dst, SpreadsheetApp.CopyPasteType.PASTE_FORMAT, false);           // same look
      src.copyTo(dst, SpreadsheetApp.CopyPasteType.PASTE_DATA_VALIDATION, false);  // same dropdowns
      sh.getRange(lastRow + k, 1, 1, 3).setValues([[rowsSection, rowsEvent, lastPlace + k]]);
      if (g) sh.getRange(lastRow + k, 7).setFormulaR1C1(g);                         // the 2nd unit formula, if there is one
      rows.push({ row: lastRow + k, place: lastPlace + k });
      kept.push(list[rows.length - 1].owner + " (" + (lastPlace + k) + "th)");
    }
  }

  rows.forEach((r, i) => {
    const e = list[i] || {};
    const at = r.row - first;
    const keepG = formulas[at] ? formulas[at][3] !== "" : !!sh.getRange(r.row, 7).getFormula();
    sh.getRange(r.row, 4, 1, 3).setValues([[e.owner || "", e.platform || "", e.time || ""]]);   // D E F
    if (!keepG) sh.getRange(r.row, 7).setValue(e.time2 || "");                                    // G (only when it isn't a formula)
    sh.getRange(r.row, 8, 1, 4).setValues([[e.summit || "", e.vehicle || "", e.source || "", e.helped || ""]]);   // H I J K
  });

  const notes = [c.was.owner + " moved to 2nd"];
  if (removed.length) notes.push(removed.join(", ") + " taken out of 2-10 (new world record holder)");
  if (kept.length) notes.push("Kept below the top 10 in a new row: " + kept.join(", "));
  log(book, ["Moved", c.now.tab, c.now.section, c.now.event, "New record by " + c.now.owner + ". " + notes.join(". ") + "."]);
}


/* ---------- extra rows for ties ---------- */
/* Runs by itself when you edit the Events or Skills tab (a simple trigger: nothing to set up). It uses the
   world records the 5-minute check last saw; the 5-minute check also runs it with fresh ones. */
/* ---------- add a place by hand ----------
   The sheet has a "Leaderboard HUB" menu: click any row of an event, then "Add a place to this event". A new
   row is added at the end of that event (same look and dropdowns, the next place number), ready to fill in.
   The website shows every place you fill in (11th, 12th …). */
function onOpen() {
  SpreadsheetApp.getUi().createMenu("Leaderboard HUB").addItem("Add a place to this event", "addPlace").addToUi();
}
function addPlace() {
  const lock = LockService.getScriptLock();
  if (!lock.tryLock(30000)) throw new Error("The automatic check is running right now. Try again in a minute.");
  try {
    const book = SpreadsheetApp.getActive(), sh = book.getActiveSheet();
    if (TABS.indexOf(sh.getName()) < 0) throw new Error("Click a row of an event on the " + TABS.join(" or ") + " tab first.");
    const at = sh.getActiveRange().getRow();
    const b = eventBlocks(sh).find(x => x.rows.some(r => r.row === at));
    if (!b) throw new Error("Click a row of the event (its Section, Event and Place filled in) first.");
    const end = b.rows[b.rows.length - 1];
    if (end.place + 1 > MAX_PLACE) throw new Error("This event already has " + MAX_PLACE + " places, the most allowed.");
    const width = sh.getLastColumn();
    sh.insertRowsAfter(end.row, 1);
    const src = sh.getRange(end.row, 1, 1, width), dst = sh.getRange(end.row + 1, 1, 1, width);
    src.copyTo(dst, SpreadsheetApp.CopyPasteType.PASTE_FORMAT, false);
    src.copyTo(dst, SpreadsheetApp.CopyPasteType.PASTE_DATA_VALIDATION, false);
    if (sh.getRange(end.row, 7).getFormula()) sh.getRange(end.row, 7).copyTo(sh.getRange(end.row + 1, 7), SpreadsheetApp.CopyPasteType.PASTE_FORMULA, false);
    sh.getRange(end.row + 1, 1, 1, 3).setValues([[b.section, b.event, end.place + 1]]);
    sh.getRange(end.row + 1, 4).activate();
    log(book, ["Added rows", sh.getName(), b.section, b.event, "Added place " + (end.place + 1) + " by hand."]);
    book.toast("Added place " + (end.place + 1) + " to " + b.event + ".", "Leaderboard HUB", 5);
  } finally { lock.releaseLock(); }
}

function onEdit(e) {
  try {
    const sh = e && e.range && e.range.getSheet();
    if (!sh || TABS.indexOf(sh.getName()) < 0) return;
    if (e.range.getLastColumn() < 4 || e.range.getColumn() > 11) return;   // only edits in D..K
    // One run at a time. Typing fast starts a run for every cell; without this they all read the sheet
    // at once and each added its own extra rows (duplicate, jumbled place numbers). A run that has to
    // wait re-reads the sheet first; if it can't get a turn, the 5-minute check catches up.
    const lock = LockService.getScriptLock();
    if (!lock.tryLock(15000)) return;
    try {
      const state = readState(sh.getParent());
      const records = state.records ? Object.keys(state.records).map(k => state.records[k]) : [];
      fixTieRows(sh.getParent(), records, sh.getName());
      SpreadsheetApp.flush();
    } finally { lock.releaseLock(); }
  } catch (err) {}
}

/* A result reduced to its digits, the same way the website compares results
   ("25,906PTS" = "25,906", "1:55.587" = "01:55.587"). Two-unit results compare their first unit only. */
function scoreKey(t) {
  return String(t || "").split("|")[0].replace(/\([^)]*\)/g, "").replace(/[^0-9]/g, "").replace(/^0+(?=\d)/, "");
}

/* How many results in an event share a result with the one above them (the first row is compared with
   the world record). Only the result counts: the same time or score twice is a tie, whoever set it. */
function tieCount(rows, rec) {
  let prevK = rec ? scoreKey(rec.time) : "", shared = 0;
  rows.forEach(r => {
    if (!r.owner) return;
    const k = scoreKey(r.time);
    if (k && k === prevK) shared++;
    prevK = k;
  });
  return shared;
}

/* The events on a tab, each a run of rows with the same Section + Event */
function eventBlocks(sh) {
  const last = sh.getLastRow();
  if (last < 2) return [];
  const vals = sh.getRange(2, 1, last - 1, 11).getDisplayValues();
  const blocks = [];
  let cur = null;
  vals.forEach((v, i) => {
    const place = parseInt(v[2], 10);
    if (!String(v[1]).trim() || !(place >= 2)) { cur = null; return; }
    const k = norm(v[0]) + "|" + norm(v[1]);
    if (!cur || cur.k !== k) { cur = { k: k, section: v[0], event: v[1], rows: [] }; blocks.push(cur); }
    cur.rows.push({ row: i + 2, place: place, owner: String(v[3]).trim(), platform: v[4], time: v[5],
                    filled: v.slice(3, 11).some(c => String(c).trim() !== "") });
  });
  return blocks;
}
const inOrder = b => b.rows.every((r, i) => r.place === i + 2);   // places 2, 3, 4 … with no repeats or gaps

function fixTieRows(book, records, onlyTab) {
  // tie rows this script added, per event ("tab|section|event" → how many): only those are ever removed again,
  // so places you add yourself (11th, 12th …) stay, even while they're still empty
  const state = readState(book);
  const added = state.tieRows || (state.tieRows = {});
  let changed = false;
  const wr = {};
  (records || []).forEach(r => { wr[recKey(r)] = r; });
  TABS.forEach(tab => {
    if (onlyTab && tab !== onlyTab) return;
    const sh = book.getSheetByName(tab);
    if (!sh) return;
    const jobs = [];
    const blocks = eventBlocks(sh), seen = {};
    blocks.forEach(b => { seen[b.k] = (seen[b.k] || 0) + 1; });
    blocks.forEach(b => {
      if (!inOrder(b) || seen[b.k] > 1) return;   // mixed-up place numbers, or the event in more than one spot: leave it alone (run repairPlaces)
      const rec = wr[[tab, norm(b.section), norm(b.event)].join("|")];
      const shared = tieCount(b.rows, rec);
      const need = Math.min(9 + shared, MAX_PLACE - 1);
      const end = b.rows[b.rows.length - 1];
      const ek = [tab, norm(b.section), norm(b.event)].join("|");
      if (need > b.rows.length) {
        jobs.push({ at: end.row, add: need - b.rows.length, b: b, from: end.place, shared: shared, ek: ek });
      } else if (b.rows.length > need) {
        // take away extra rows (past place 10) from the bottom, only while they're empty, and only as many
        // as this script added for ties (never rows you added yourself)
        const gone = [];
        for (let i = b.rows.length - 1; i >= 0 && b.rows.length - gone.length > need && gone.length < (added[ek] || 0); i--) {
          const r = b.rows[i];
          if (r.place <= 10 || r.filled) break;
          gone.push(r.row);
        }
        if (gone.length) jobs.push({ at: Math.min.apply(null, gone), del: gone.length, b: b, ek: ek });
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
        added[j.ek] = (added[j.ek] || 0) + j.add; changed = true;
        log(book, ["Added rows", tab, j.b.section, j.b.event, "Added place" + (j.add > 1 ? "s " + (j.from + 1) + "-" + (j.from + j.add) : " " + (j.from + 1)) +
          " because " + j.shared + (j.shared === 1 ? " result is" : " results are") + " tied with the one above."]);
      } else {
        sh.deleteRows(j.at, j.del);
        added[j.ek] = Math.max(0, (added[j.ek] || 0) - j.del); if (!added[j.ek]) delete added[j.ek]; changed = true;
        log(book, ["Removed rows", tab, j.b.section, j.b.event, "Removed " + j.del + " empty extra " + (j.del === 1 ? "row" : "rows") + " (fewer ties now)."]);
      }
    });
  });
  if (changed) writeState(book, state);
}

/* ---------- one-time repair ----------
   Run "repairPlaces" once (pick it next to Run) to clean up events whose rows got mixed up or scattered:
   - every row of an event, wherever it is on the tab, is brought back together where the event first appears,
   - rows with anything typed in them come first, in the order they're in now; they're never removed and
     their contents aren't touched,
   - empty extra rows are removed, so the event has places 2-10 plus one per real tie,
   - the place numbers are written again as 2, 3, 4 …
   Every event it changes is written to the "Auto changes" tab, with any filled row whose place number changed. */
function eventGroups(sh) {
  const last = sh.getLastRow();
  if (last < 2) return [];
  const vals = sh.getRange(2, 1, last - 1, 11).getDisplayValues();
  const groups = [], byKey = {};
  vals.forEach((v, i) => {
    const place = parseInt(v[2], 10);
    if (!String(v[1]).trim() || !(place >= 2)) return;
    const k = norm(v[0]) + "|" + norm(v[1]);
    if (!byKey[k]) { byKey[k] = { k: k, section: v[0], event: v[1], rows: [] }; groups.push(byKey[k]); }
    byKey[k].rows.push({ row: i + 2, place: place, owner: String(v[3]).trim(), platform: v[4], time: v[5],
                        filled: v.slice(3, 11).some(c => String(c).trim() !== "") });
  });
  return groups;
}
function groupSize(g, rec) {
  const filled = g.rows.filter(r => r.filled);
  // the event's own rows (the first unbroken run) are all kept, so places added by hand (11th, 12th …) stay;
  // only empty extra copies elsewhere on the tab are removed
  let firstRun = 1;
  while (firstRun < g.rows.length && g.rows[firstRun].row === g.rows[0].row + firstRun) firstRun++;
  return Math.max(Math.min(9 + tieCount(filled, rec), MAX_PLACE - 1), filled.length, Math.min(firstRun, MAX_PLACE - 1));
}
function groupIsFine(g, rec) {
  const first = g.rows[0].row;
  const together = g.rows.every((r, i) => r.row === first + i);
  const numbered = g.rows.every((r, i) => r.place === i + 2);
  const filledFirst = g.rows.every((r, i) => !r.filled || i === 0 || g.rows[i - 1].filled);
  return together && numbered && filledFirst && g.rows.length <= groupSize(g, rec);
}
function repairPlaces() {
  const lock = LockService.getScriptLock();
  if (!lock.tryLock(30000)) throw new Error("The automatic check is running right now. Try again in a minute.");
  try {
    const book = SpreadsheetApp.getActive();
    const state = readState(book);
    const wr = {};
    Object.keys(state.records || {}).forEach(k => { const r = state.records[k]; wr[recKey(r)] = r; });
    let events = 0, removed = 0;
    TABS.forEach(tab => {
      const sh = book.getSheetByName(tab);
      if (!sh) return;
      const recOf = g => wr[[tab, norm(g.section), norm(g.event)].join("|")];
      for (let guard = 0; guard < 2000; guard++) {
        const g = eventGroups(sh).find(x => !groupIsFine(x, recOf(x)));
        if (!g) break;
        const rec = recOf(g), size = groupSize(g, rec);
        const pieces = 1 + g.rows.filter((r, i) => i > 0 && r.row !== g.rows[i - 1].row + 1).length;
        const before = {};
        g.rows.forEach((r, i) => { if (r.filled) before[r.row] = r.place; });
        // 1. keep the filled rows and the first empty rows needed to fill the event up; remove the other empty rows
        let emptiesLeft = size - g.rows.filter(r => r.filled).length;
        const gone = [];
        g.rows.forEach(r => { if (!r.filled) { if (emptiesLeft > 0) emptiesLeft--; else gone.push(r.row); } });
        gone.sort((x, y) => y - x);
        for (let i = 0; i < gone.length; ) {
          let j = i;
          while (j + 1 < gone.length && gone[j + 1] === gone[j] - 1) j++;
          sh.deleteRows(gone[j], j - i + 1);
          i = j + 1;
        }
        // where the kept rows are now (rows above a removed row don't move; rows below move up)
        const kept = g.rows.filter(r => gone.indexOf(r.row) < 0).map(r => ({ was: r, pos: r.row - gone.filter(x => x < r.row).length }));
        // 2. bring them together where the event starts: filled rows first (in their current order), then the empty ones
        const order = kept.filter(x => x.was.filled).concat(kept.filter(x => !x.was.filled));
        const anchor = Math.min.apply(null, kept.map(x => x.pos));
        order.forEach((item, i) => {
          const target = anchor + i;
          if (item.pos === target) return;
          sh.moveRows(sh.getRange(item.pos + ":" + item.pos), target);   // moves it up, above the row now at "target"
          kept.forEach(x => { if (x !== item && x.pos >= target && x.pos < item.pos) x.pos++; });
          item.pos = target;
        });
        // 3. places 2, 3, 4 …
        sh.getRange(anchor, 3, order.length, 1).setValues(order.map((x, i) => [i + 2]));
        const moved = [];
        order.forEach((x, i) => { if (x.was.filled && before[x.was.row] !== i + 2) moved.push(x.was.owner + " " + before[x.was.row] + "→" + (i + 2)); });
        events++; removed += gone.length;
        log(book, ["Repaired", tab, g.section, g.event,
          (pieces > 1 ? "Brought " + pieces + " scattered pieces back together. " : "") +
          (gone.length ? "Removed " + gone.length + " empty extra " + (gone.length === 1 ? "row" : "rows") + ". " : "") +
          "Places now 2-" + (order.length + 1) + "." + (moved.length ? " Moved: " + moved.join(", ") + "." : "")]);
      }
    });
    book.toast(events ? "Repaired " + events + (events === 1 ? " event" : " events") + " and removed " + removed + " empty rows. Details in Auto changes."
                      : "Nothing to repair.", "Leaderboard HUB", 10);
  } finally { lock.releaseLock(); }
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
