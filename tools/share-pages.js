/* Link previews: writes r/<race>.html for every race.
   Discord, WhatsApp, X etc. don't run the site's JavaScript, so a plain race.html?race=... link
   shows a generic preview. Each r/ page carries that race's own title, current world record,
   panel picture and discipline color, then sends the visitor straight on to the real leaderboard.
   Run by the record checker (GitHub Actions) after every check, using data/records-state.json,
   so the record in the preview stays current. Only pages whose content changed are rewritten. */
const fs = require("fs"), vm = require("vm"), path = require("path");
const ROOT = path.join(__dirname, "..");
const SITE = "https://thecrew2sofficialonlineleaderboardhub.github.io/";
const OUT = path.join(ROOT, "r");

const ctx = { console, sessionStorage: { getItem: () => null, setItem() {} } };
vm.createContext(ctx);
vm.runInContext(fs.readFileSync(path.join(ROOT, "js/races.js"), "utf8") + ";this.RACES=RACES;this.DISCIPLINES=DISCIPLINES;", ctx);
const { RACES, DISCIPLINES } = ctx;

// discipline color = its group's color in the site menu (Street yellow, Offroad orange, ...)
const siteJs = fs.readFileSync(path.join(ROOT, "js/site.js"), "utf8");
const menuSrc = siteJs.slice(siteJs.indexOf("const MENU = ["), siteJs.indexOf("];", siteJs.indexOf("const MENU = [")) + 2);
const MENU = vm.runInNewContext(menuSrc.replace("const MENU =", "MENU ="), { MENU: null });
const colorOf = D => {
  const g = MENU.find(m => [m.url, m.skills, m.boss && m.boss[1], ...m.events.map(e => e[1]), ...m.skillPages.map(e => e[1])].includes(D.eventsPage));
  return g ? g.color : "#ffcf1a";
};

const esc = s => String(s == null ? "" : s).replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
const clean = t => String(t || "").replace(/\s*\([^)]*\)/g, "").replace(/\s*(ᯓ|➤)+\s*/g, "").trim();
function result(D, full, time) {
  const raw = clean(full && full.time || time);
  const [a, b] = raw.split("|").map(x => x.trim());
  const b2 = b || clean(full && full.time2);
  if (D.format === "mph") return a + " MPH" + (b2 ? " | " + b2 + " KM/H" : "");
  if (D.format === "yd") return a.replace(/\s*yd$/i, "") + " yd" + (b2 ? " | " + b2.replace(/\s*m$/i, "") + " m" : "");
  if (/^[\d.,]+\s*(PTS?)?$/i.test(a)) return a.replace(/\s*PTS?$/i, "") + " PTS";
  return a;
}
// plain wording for link previews (no emoji or "·" separators): "Alpha Grand Prix: Jersey City", "The Switch (Boss)"
const label = (r, D) => D.boss ? `${D.label} (Boss)` : `${D.section.replace(/s$/, "")}: ${r.sheetEvent || r.name}`;

function page(r, rec) {
  const D = DISCIPLINES[r.discipline];
  const title = label(r, D);
  const target = `../race.html?race=${encodeURIComponent(r.slug)}`;
  const has = rec && rec.time && rec.holder && !/^too many ties$/i.test(rec.holder);
  const desc = has
    ? `World record ${result(D, rec.full, rec.time)} by ${clean(rec.holder)}${rec.platform ? " on " + rec.platform : ""}.`
    : rec && /^too many ties$/i.test(rec.holder || "") ? `World record ${result(D, rec.full, rec.time)}, tied by too many players to list.`
    : "The world record and top 10 for this race.";
  const img = SITE + (r.image || D.placeholder || "images/icon-192.png");
  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<title>${esc(title)} | The Crew 2 world records</title>
<meta name="description" content="${esc(desc)}">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta property="og:type" content="website">
<meta property="og:site_name" content="The Crew 2's Official Online Leaderboard HUB">
<meta property="og:title" content="${esc(title)}">
<meta property="og:description" content="${esc(desc)}">
<meta property="og:image" content="${esc(img)}">
<meta property="og:url" content="${SITE}r/${r.slug}.html">
<meta name="twitter:card" content="summary">
<meta name="theme-color" content="${colorOf(D)}">
<link rel="canonical" href="${SITE}race.html?race=${encodeURIComponent(r.slug)}">
<meta http-equiv="refresh" content="0; url=${target}">
<script>location.replace(${JSON.stringify(target)} + location.hash);</script>
</head>
<body style="background:#121416;color:#fff;font-family:sans-serif"><p><a style="color:#ffcf1a" href="${target}">Open the ${esc(title)} leaderboard</a></p></body>
</html>
`;
}

function writeAll() {
  let state = {};
  try { state = JSON.parse(fs.readFileSync(path.join(ROOT, "data/records-state.json"), "utf8")); } catch (e) {}
  fs.mkdirSync(OUT, { recursive: true });
  let written = 0;
  for (const r of RACES) {
    if (!DISCIPLINES[r.discipline] || !r.slug) continue;
    const file = path.join(OUT, r.slug + ".html"), html = page(r, state[r.slug]);
    if (!fs.existsSync(file) || fs.readFileSync(file, "utf8") !== html) { fs.writeFileSync(file, html); written++; }
  }
  console.log(`Link previews: ${written} page(s) updated, ${RACES.length} races.`);
}
if (require.main === module) writeAll();   // "node tools/share-pages.js"
module.exports = { page, result, label, colorOf, writeAll, RACES, DISCIPLINES };
