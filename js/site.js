/* Shared script: page list, gear menu and search. Used by every page. */
/* ---------- Site pages (used by the menu and search) ----------
   Pages still point to Wix until they're rebuilt here. When a page is rebuilt,
   change its url to the local file, e.g. "street-race.html". */
const WIX = "https://thecrew2sonline.wixsite.com/leaderboardhub";
const PAGES = [
  { name: "Home", url: "index.html" },
  { name: "Street Race", url: "street-race.html", sub: [{ name: "Street Skills", url: "street-skills.html" }] },
  { name: "Offroad", url: "offroad.html", sub: [{ name: "Offroad Skills", url: "offroad-skills.html" }] },
  { name: "Freestyle", url: "freestyle.html", sub: [{ name: "Freestyle Skills", url: "freestyle-skills.html" }] },
  { name: "Pro Racing", url: "pro-racing.html", sub: [{ name: "Pro Racing Skills", url: "pro-racing-skills.html" }] },
  { name: "Other Sheets", url: WIX + "/other-sheets" },
  { name: "Credits", url: WIX + "/credits" },
];
const EXTRA_SEARCH = [
  { name: "The Big Sheet", url: "https://docs.google.com/spreadsheets/d/1FZn8bXCyMOPB8X3rRNNw9ZJ9ZMDu19fA2YXQ6ZwZ4UQ/edit?gid=363608802#gid=363608802" },
  { name: "All WR Holders", url: "https://docs.google.com/spreadsheets/d/1FZn8bXCyMOPB8X3rRNNw9ZJ9ZMDu19fA2YXQ6ZwZ4UQ/edit?gid=1315165600#gid=1315165600" },
  { name: "Live Xtrem", url: "live-xtrem-events.html" },
  { name: "Bosses", url: "bosses.html" },
  { name: "Street Race Events", url: "street-race-events.html" },
  { name: "Drift Events", url: "drift-events.html" },
  { name: "Drag Race Events", url: "drag-race-events.html" },
  { name: "Hypercar Events", url: "hypercar-events.html" },
  { name: "Speedtraps", url: "speedtrap-events.html" },
  { name: "Street Escapes", url: "street-escape-events.html" },
  { name: "Street Mad Skills", url: "street-mad-skills-events.html" },
  { name: "Rally Raid Events", url: "rally-raid-events.html" },
  { name: "Motocross Events", url: "motocross-events.html" },
  { name: "Rally Cross Events", url: "rally-cross-events.html" },
  { name: "Hovercraft Events", url: "hovercraft-events.html" },
  { name: "Offroad Escapes", url: "offroad-escape-events.html" },
  { name: "Offroad Slaloms", url: "offroad-slalom-events.html" },
  { name: "Offroad Mad Skills", url: "offroad-mad-skills-events.html" },
  { name: "Aerobatics Events", url: "aerobatics-events.html" },
  { name: "Demolition Derby Events", url: "demolition-derby-events.html" },
  { name: "Jetsprint Events", url: "jetsprint-events.html" },
  { name: "Monster Truck Events", url: "monster-truck-events.html" },
  { name: "Aerobatics Skills", url: "aerobatics-skill-events.html" },
  { name: "Buoy Smashing", url: "buoy-smashing-events.html" },
  { name: "Low Altitude", url: "low-altitude-events.html" },
  { name: "Freestyle Mad Skills", url: "freestyle-mad-skills-events.html" },
  { name: "Power Boat Events", url: "power-boat-events.html" },
  { name: "Touring Car Events", url: "touring-car-events.html" },
  { name: "Air Race Events", url: "air-race-events.html" },
  { name: "Alpha GP Events", url: "alpha-gp-events.html" },
  { name: "Pro Racing Escapes", url: "pro-racing-escape-events.html" },
  { name: "Pro Racing Slaloms", url: "pro-racing-slalom-events.html" },
  { name: "Pro Racing Mad Skills", url: "pro-racing-mad-skills-events.html" },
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
const RACE_SEARCH = typeof RACES !== "undefined"
  ? RACES.map(r => ({ name: r.name, url: "race.html?race=" + encodeURIComponent(r.slug) })) : [];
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
