/* Shared script: page list, gear menu and search. Used by every page. */
/* ---------- Site pages (used by the menu and search) ----------
   Pages still point to Wix until they're rebuilt here. When a page is rebuilt,
   change its url to the local file, e.g. "street-race.html". */
const WIX = "https://thecrew2sonline.wixsite.com/leaderboardhub";
const PAGES = [
  { name: "Home", url: "index.html" },
  { name: "Street Race", url: "street-race.html", sub: [{ name: "Street Skills", url: WIX + "/street-skills" }] },
  { name: "Offroad", url: WIX + "/offroad", sub: [{ name: "Offroad Skills", url: WIX + "/offroad-skills" }] },
  { name: "Freestyle", url: WIX + "/freestyle", sub: [{ name: "Freestyle Skills", url: WIX + "/freestyle-skills" }] },
  { name: "Pro Racing", url: WIX + "/pro-racing", sub: [{ name: "Pro Racing Skills", url: WIX + "/pro-racing-skills" }] },
  { name: "Other Sheets", url: WIX + "/other-sheets" },
  { name: "Credits", url: WIX + "/credits" },
];
const EXTRA_SEARCH = [
  { name: "The Big Sheet", url: "https://docs.google.com/spreadsheets/d/1FZn8bXCyMOPB8X3rRNNw9ZJ9ZMDu19fA2YXQ6ZwZ4UQ/edit?gid=363608802#gid=363608802" },
  { name: "All WR Holders", url: "https://docs.google.com/spreadsheets/d/1FZn8bXCyMOPB8X3rRNNw9ZJ9ZMDu19fA2YXQ6ZwZ4UQ/edit?gid=1315165600#gid=1315165600" },
  { name: "Live Xtrem Series", url: "https://docs.google.com/spreadsheets/d/1tSVgfM1NOa50XYiFLk0EBLpSQAOQQJNlDoEvQ8gn9lo/edit?gid=0#gid=0" },
  { name: "Bosses", url: "https://docs.google.com/spreadsheets/d/1JoR6iy78LZWrYDX_d1q6MyZd1Ob4ew4m-p-fJAyC9Os/edit?gid=0#gid=0" },
  { name: "Street Race Events", url: "street-race-events.html" },
  { name: "Drift", url: "https://docs.google.com/spreadsheets/d/1N4Xzj7OMp6dhYGjVkeyDZavVAYzykLje9j9D71pd_Vw/edit?gid=0#gid=0" },
  { name: "Drag Race", url: "https://docs.google.com/spreadsheets/d/1WgvfVELw7gfz8e6fDenR0yrwajt2Crf6Hpv47nixli8/edit?gid=0#gid=0" },
  { name: "Hypercar", url: "https://docs.google.com/spreadsheets/d/1C2LhlwN4ADrMrZ1AFhep8HqOottOu6YFoX95AY-Upzo/edit?gid=0#gid=0" },
  { name: "The Keys to the City", url: "https://docs.google.com/spreadsheets/d/1JoR6iy78LZWrYDX_d1q6MyZd1Ob4ew4m-p-fJAyC9Os/edit?gid=0#gid=0" },
  { name: "Discord", url: "https://discord.gg/BEWwE57akY" },
  { name: "YouTube", url: "https://www.youtube.com/@TheCrew2sOnlineLeaderboardHUB" },
];

/* ---------- Menu ---------- */
const menu = document.getElementById("menu");
const menuBtn = document.getElementById("menuBtn");
document.getElementById("menuList").innerHTML = PAGES.map(p =>
  `<li><a href="${p.url}">${p.name}</a>${p.sub ? `<ul>${p.sub.map(s => `<li><a href="${s.url}">${s.name}</a></li>`).join("")}</ul>` : ""}</li>`
).join("");
function setMenu(open) {
  menu.classList.toggle("open", open);
  menu.setAttribute("aria-hidden", !open);
  menuBtn.setAttribute("aria-expanded", open);
}
menuBtn.addEventListener("click", () => setMenu(true));
document.getElementById("menuClose").addEventListener("click", () => setMenu(false));
document.addEventListener("keydown", e => { if (e.key === "Escape") setMenu(false); });

/* ---------- Search ---------- */
const RACE_SEARCH = typeof STREET_RACES !== "undefined"
  ? STREET_RACES.map(r => ({ name: r.name, url: "race.html?race=" + encodeURIComponent(r.slug) })) : [];
const all = PAGES.flatMap(p => [p, ...(p.sub || [])]).concat(EXTRA_SEARCH, RACE_SEARCH);
const input = document.getElementById("search");
const results = document.getElementById("results");
let active = -1;
function render() {
  const q = input.value.trim().toLowerCase();
  if (!q) { results.classList.remove("open"); return; }
  const hits = all.filter(p => p.name.toLowerCase().includes(q)).slice(0, 8);
  active = hits.length ? 0 : -1;
  results.innerHTML = hits.length
    ? hits.map((p, i) => `<a class="display${i === 0 ? " active" : ""}" href="${p.url}"${p.url.startsWith("http") ? ' target="_blank" rel="noopener"' : ""}>${p.name}</a>`).join("")
    : `<div class="empty">No results</div>`;
  results.classList.add("open");
}
input.addEventListener("input", render);
input.addEventListener("keydown", e => {
  const links = [...results.querySelectorAll("a")];
  if (!links.length) return;
  if (e.key === "ArrowDown" || e.key === "ArrowUp") {
    e.preventDefault();
    active = (active + (e.key === "ArrowDown" ? 1 : -1) + links.length) % links.length;
    links.forEach((l, i) => l.classList.toggle("active", i === active));
  } else if (e.key === "Enter" && active >= 0) {
    links[active].click();
  }
});
document.addEventListener("click", e => { if (!e.target.closest(".search")) results.classList.remove("open"); });
