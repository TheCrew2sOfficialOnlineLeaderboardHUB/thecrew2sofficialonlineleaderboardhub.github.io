/* Record watcher: run by GitHub every 10 minutes (.github/workflows/record-watch.yml).
   Reads every world record from The Big Sheet with the site's own sheet-sync.js, compares
   them with the last run (data/records-state.json), and adds every changed record, with the
   time it was noticed, to data/recent-records.json, which the homepage shows. */
const fs = require("fs"), vm = require("vm"), path = require("path");
const ROOT = path.join(__dirname, "..");
const SITE = "https://thecrew2sofficialonlineleaderboardhub.github.io/";
const STATE = path.join(ROOT, "data/records-state.json");
const RECENT = path.join(ROOT, "data/recent-records.json");
const FORMER = path.join(ROOT, "data/former-holders.json");   // per event: players who lost the record, newest first (shown as 2nd, 3rd...)
const KEEP = 25;            // newest records kept: the homepage scrolls through all of them
const MAX_CHANGES = 25;     // more at once means the sheet was reorganised: re-baseline instead of logging

const ctx = {
  console, setTimeout, clearTimeout, URL, encodeURIComponent,
  sessionStorage: { getItem: () => null, setItem() {} },
  fetch: process.env.RW_MOCK   // testing only: read saved sheet copies instead of Google
    ? async url => ({ ok: true, json: async () => JSON.parse(fs.readFileSync(/Skills/.test(decodeURIComponent(url)) ? process.env.RW_MOCK + "-skills.json" : process.env.RW_MOCK + ".json", "utf8")), text: async () => "" })
    : (url, opt = {}) => fetch(url, { ...opt, headers: { ...(opt.headers || {}), Referer: SITE } })
};
vm.createContext(ctx);
for (const f of ["js/races.js", "js/sheet-sync.js"])
  vm.runInContext(fs.readFileSync(path.join(ROOT, f), "utf8") + ";this.RACES=typeof RACES!=='undefined'?RACES:this.RACES;this.DISCIPLINES=typeof DISCIPLINES!=='undefined'?DISCIPLINES:this.DISCIPLINES;this.SHEET_SYNC=typeof SHEET_SYNC!=='undefined'?SHEET_SYNC:undefined;", ctx);
const { RACES, DISCIPLINES, SHEET_SYNC } = ctx;
const read = (f, d) => { try { return JSON.parse(fs.readFileSync(f, "utf8")); } catch (e) { return d; } };

(async () => {
  const now = {};
  let filled = 0;
  for (const r of RACES) {
    const D = DISCIPLINES[r.discipline];
    if (!D || !r.sheetEvent) continue;
    let rec = null;
    try { rec = await SHEET_SYNC.getRecord(D.section, r.sheetEvent, D.tab || "Events"); } catch (e) {}
    const time = rec && rec.time ? rec.time.split("|")[0].trim() : "";
    if (time) filled++;
    now[r.slug] = { time, holder: rec ? rec.name : "", platform: rec ? rec.platform : "", car: rec ? rec.car : "",
      link: rec ? rec.link || "" : "",
      // kept so a dethroned holder can be shown in 2nd exactly as they were listed in 1st
      full: rec ? { time: rec.time, time2: rec.time2 || "", car: rec.car, carClass: rec.carClass || "", summit: rec.summit || "", assisted: !!rec.assisted } : null };
  }
  if (filled < RACES.length * 0.5) { console.log(`Only ${filled} records read: sheet unreachable, nothing changed.`); return; }

  /* Only a change to the Owner or to the result (Time/Score, Time, Score, MPH | KM/H,
     Yards (yd) | Score: | Meters (m)) counts as a new record. Everything else (links, vehicle,
     platform, Summit) is ignored, and so are spelling-only edits: capital letters, spaces and
     punctuation in a name, or a time written differently ("1:16.762" = "01:16.762"). */
  const ownerKey = n => String(n || "").replace(/\s+/g, " ").trim().toLowerCase();   // exact names: "Jexziu" and "Jexziu." are different players
  const resultKey = t => {
    t = String(t || "").split("|")[0].replace(/\([^)]*\)/g, "");
    const m = t.match(/(\d+):(\d+(?:\.\d+)?)/);
    if (m) return "t" + (+m[1] * 60 + +m[2]).toFixed(3);
    const n = t.replace(/[^\d.-]/g, "");
    return n ? "n" + parseFloat(n) : "";
  };
  const old = read(STATE, null);
  const recent = read(RECENT, { records: [] });
  const former = read(FORMER, {});
  let formerChanged = false;
  const changes = [];
  if (old) for (const [slug, cur] of Object.entries(now)) {
    const was = old[slug];
    if (!was || !cur.time) continue;
    if (resultKey(cur.time) === resultKey(was.time) && ownerKey(cur.holder) === ownerKey(was.holder)) continue;
    changes.push({ slug, ...cur, prevHolder: was.time ? was.holder : "", prevPlatform: was.platform || "", prevTime: was.time || "", at: new Date().toISOString() });
  }
  if (!old) console.log("First run: saved the current records as the starting point.");
  else if (changes.length > MAX_CHANGES) console.log(`${changes.length} changes at once: treated as a sheet reorganisation, starting point updated.`);
  else if (changes.length) {
    recent.records = [...changes.map(({ full, ...c }) => full && full.time2 ? { ...c, time2: full.time2 } : c), ...recent.records]   // time2: the sheet's own meters / km/h.slice(0, KEEP);
    // A different player took the record: the old holder becomes 2nd (and anyone dethroned before moves down)
    for (const c of changes) {
      const was = old[c.slug];
      if (!was || !was.time || ownerKey(was.holder) === ownerKey(c.holder)) continue;
      if (resultKey(was.time) === resultKey(c.time)) continue;   // same result: someone tied the record, nobody lost it
      const f = was.full || { time: was.time };
      const entry = { name: was.holder, platform: was.platform || "", time: f.time || was.time, time2: f.time2 || "",
        car: f.car || was.car || "", carClass: f.carClass || "", summit: f.summit || "", assisted: !!f.assisted,
        link: /^https?:\/\//i.test(was.link || "") ? was.link : "", until: c.at };
      const list = (former[c.slug] || []).filter(p => ownerKey(p.name) !== ownerKey(entry.name) && ownerKey(p.name) !== ownerKey(c.holder));
      former[c.slug] = [entry, ...list].slice(0, 9);
      formerChanged = true;
    }
    console.log("New records:", changes.map(c => `${c.slug} ${c.time} ${c.holder}`).join("; "));
    // "Your record was beaten" DMs for verified players (tools/record-alerts.js)
    try {
      const share = require("./share-pages.js");
      const plat = p => String(p || "").replace(/\s+/g, "").toLowerCase();
      // a different player: another name, or the same name on another platform (record-alerts.js checks
      // whether both are the same verified account)
      const alerts = changes.filter(c => c.prevHolder && (ownerKey(c.prevHolder) !== ownerKey(c.holder) || (plat(c.prevPlatform) && plat(c.platform) && plat(c.prevPlatform) !== plat(c.platform)))
          && !/^too many ties$/i.test(c.prevHolder) && !/^too many ties$/i.test(c.holder) && !/\//.test(c.prevHolder + c.holder)
          && resultKey(c.time) !== resultKey(old[c.slug].time))   // a tie (same result) isn't a beaten record
        .map(c => {
          const r = RACES.find(x => x.slug === c.slug), D = DISCIPLINES[r.discipline];
          return { slug: c.slug, title: share.label(r, D), image: r.image, color: share.colorOf(D), holder: c.holder, prevHolder: c.prevHolder, platform: c.platform || "", prevPlatform: c.prevPlatform || "",
            newResult: share.result(D, now[c.slug].full, now[c.slug].time), prevResult: share.result(D, old[c.slug].full, old[c.slug].time) };
        });
      await require("./record-alerts.js").sendAlerts(alerts);
    } catch (e) { console.log("Record alerts failed:", e.message); }
  } else console.log("No new records.");
  // Discord pictures: pick up players' new Discord pictures (about once an hour)
  try { await require("./discord-avatars.js").updatePictures(); } catch (e) { console.log("Discord pictures failed:", e.message); }
  fs.mkdirSync(path.dirname(STATE), { recursive: true });
  // the snapshot keeps the full 1st-place row, so a dethroned holder keeps their video, vehicle and ᯓ➤
  const snapText = JSON.stringify(now, null, 1);
  if (!fs.existsSync(STATE) || fs.readFileSync(STATE, "utf8") !== snapText) fs.writeFileSync(STATE, snapText);
  if (formerChanged || !fs.existsSync(FORMER)) fs.writeFileSync(FORMER, JSON.stringify(former, null, 1));
  if (changes.length && changes.length <= MAX_CHANGES || !fs.existsSync(RECENT)) fs.writeFileSync(RECENT, JSON.stringify(recent, null, 1));
})().then(() => process.exit(0), e => { console.error(e); process.exit(1); });
