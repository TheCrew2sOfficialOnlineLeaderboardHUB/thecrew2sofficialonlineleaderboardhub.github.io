/* Shared script: page list, gear menu and search. Used by every page. */
/* ---------- Site pages (used by the menu and search) ----------
   Pages still point to Wix until they're rebuilt here. When a page is rebuilt,
   change its url to the local file, e.g. "street-race.html". */
const PAGES = [
  { name: "Home", url: "index.html" },
  { name: "Street Race", url: "street-race.html", sub: [{ name: "Street Skills", url: "street-skills.html" }] },
  { name: "Offroad", url: "offroad.html", sub: [{ name: "Offroad Skills", url: "offroad-skills.html" }] },
  { name: "Freestyle", url: "freestyle.html", sub: [{ name: "Freestyle Skills", url: "freestyle-skills.html" }] },
  { name: "Pro Racing", url: "pro-racing.html", sub: [{ name: "Pro Racing Skills", url: "pro-racing-skills.html" }] },
  { name: "Other Sheets", url: "other-sheets.html" },
  { name: "Credits", url: "credits.html" },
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
  { name: "The Crew 2 Official Speedrun Community Leaderboards", url: "https://docs.google.com/spreadsheets/d/1dhAwfRP0FMhNN_0cZFXsl6GKRYFM8zpOFgpBz79uRrw/edit?gid=2080209046#gid=2080209046" },
  { name: "The Crew 2 | The Official Solo Leaderboards", url: "https://docs.google.com/spreadsheets/d/1WphhQEUO7RuQBVoo__jvQ0Au7QhKO0XYxkb96rercxU/edit?gid=2068107166#gid=2068107166" },
  { name: "The Crew 2 | The Official Controller/Keyboard Escape Leaderboards", url: "https://docs.google.com/spreadsheets/d/1fFcxdoy7Xn8fUw5FaeqV2ZYt-MJYO8hOEiujJla9s9Y/edit?usp=drivesdk" },
  { name: "The Crew 2 | The Official Hypercar Escape Leaderboards", url: "https://docs.google.com/spreadsheets/d/1lNc2ZseRDY4LnFAXpMnbeYMm0prqaSSTAqMTIrNPzdY/edit?gid=0#gid=0" },
  { name: "The Crew 2 | The Official Alpha Grand Prix Escape Leaderboards", url: "https://docs.google.com/spreadsheets/d/15iURB4mHsAvqE5piBQq1XSbpOykp-aBefhvw6ayVRAM/edit?gid=0#gid=0" },
  { name: "The Crew 2 | The Official Glitched Low Altitude Leaderboards", url: "https://docs.google.com/spreadsheets/d/1tN1OJtD0N2dFHg3Xn7C80-2Y4I3dpiqeBcbPYPYJFac/edit?gid=0#gid=0" },
  { name: "The Crew 2 | The Official Escape Leaderboards Nitroless", url: "https://docs.google.com/spreadsheets/d/1B7F5WBp5xXQO_9T7Fd5mn1kCRn285A3Cfn_WOTgAKAg/edit?gid=692083318#gid=692083318" },
  { name: "The Crew 2 | The Complete List Of All Boosted Sets", url: "https://docs.google.com/spreadsheets/d/1AvwjooIXqz-omaDnqWqocKQjMmqH27X-A5sbhQm7OXk/edit?gid=0#gid=0" },
  { name: "The Crew 2 | The Official Jetsprint Hornet Leaderboards", url: "https://docs.google.com/spreadsheets/d/1xqllAr9NBy9ho2YH2vgtq9m_dzLD1F4COBvzQeVEJVI/edit?gid=0#gid=0" },
  { name: "Discord", url: "https://discord.gg/Rjjt8pp4NH" },
  { name: "YouTube", url: "https://www.youtube.com/@TheCrew2sOnlineLeaderboardHUB" },
];

/* ---------- Menu (side drawer) ----------
   Each discipline opens to show its pages. To add a page, add a [name, url] line to its group. */
const MENU = [
  { name: "Street Race", color: "#e3b62a", url: "street-race.html", skills: "street-skills.html",
    events: [["Street Race", "street-race-events.html"], ["Drift", "drift-events.html"], ["Drag Race", "drag-race-events.html"], ["Hypercar", "hypercar-events.html"]],
    skillPages: [["Speedtraps", "speedtrap-events.html"], ["Escapes", "street-escape-events.html"], ["Mad Skills", "street-mad-skills-events.html"]],
    boss: ["The Keys to the City", "race.html?race=the-keys-to-the-city"] },
  { name: "Offroad", color: "#fb841d", url: "offroad.html", skills: "offroad-skills.html",
    events: [["Rally Raid", "rally-raid-events.html"], ["Motocross", "motocross-events.html"], ["Rally Cross", "rally-cross-events.html"], ["Hovercraft", "hovercraft-events.html"]],
    skillPages: [["Escapes", "offroad-escape-events.html"], ["Slaloms", "offroad-slalom-events.html"], ["Mad Skills", "offroad-mad-skills-events.html"]],
    boss: ["The Switch", "race.html?race=the-switch"] },
  { name: "Freestyle", color: "#fd2375", url: "freestyle.html", skills: "freestyle-skills.html",
    events: [["Aerobatics", "aerobatics-events.html"], ["Demolition Derby", "demolition-derby-events.html"], ["Jetsprint", "jetsprint-events.html"], ["Monster Truck", "monster-truck-events.html"]],
    skillPages: [["Low Altitude", "low-altitude-events.html"], ["Aerobatics", "aerobatics-skill-events.html"], ["Buoy Smashing", "buoy-smashing-events.html"], ["Mad Skills", "freestyle-mad-skills-events.html"]],
    boss: ["Mutual Benefit", "race.html?race=mutual-benefit"] },
  { name: "Pro Racing", color: "#29cbf2", url: "pro-racing.html", skills: "pro-racing-skills.html",
    events: [["Power Boat", "power-boat-events.html"], ["Touring Car", "touring-car-events.html"], ["Air Race", "air-race-events.html"], ["Alpha GP", "alpha-gp-events.html"]],
    skillPages: [["Slaloms", "pro-racing-slalom-events.html"], ["Escapes", "pro-racing-escape-events.html"], ["Mad Skills", "pro-racing-mad-skills-events.html"]],
    boss: ["Beat the Duke", "race.html?race=beat-the-duke"] },
];
const MENU_MORE = [["Rankings", "rankings.html"], ["Bosses", "bosses.html"], ["Live Xtrem", "live-xtrem-events.html"], ["Other Sheets", "other-sheets.html"],
  ["Credits", PAGES.find(p => p.name === "Credits").url]];

const menu = document.getElementById("menu");
const menuBtn = document.getElementById("menuBtn");
(function buildMenu() {
  const here = (location.pathname.split("/").pop() || "index.html") + location.search;
  const link = ([n, u], cls = "") => `<a class="${cls}${u === here ? " here" : ""}" href="${u}"${/^https?:/.test(u) ? ' target="_blank" rel="noopener"' : ""}>${n}</a>`;
  const inGroup = d => [d.url, d.skills, d.boss[1], ...d.events.map(e => e[1]), ...d.skillPages.map(e => e[1])].includes(here);
  menu.innerHTML = `
    <div class="drawer" role="dialog" aria-label="Site menu">
      <div class="drawer-top"><span class="drawer-title">MENU</span><span class="drawer-acct"></span><button class="drawer-close" id="menuClose">CLOSE ✕</button></div>
      ${link(["HOME", "index.html"], "drawer-home")}
      ${MENU.map((d, i) => `
        <div class="dz${inGroup(d) ? " open" : ""}" style="--c:${d.color}">
          <button class="dz-head" aria-expanded="${inGroup(d)}" aria-controls="dz${i}"><span>${d.name.toUpperCase()}</span><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 9l6 6 6-6"/></svg></button>
          <div class="dz-body" id="dz${i}"><div>
            ${link(["Overview", d.url], "dz-main")}
            <p class="dz-label">Disciplines</p>${d.events.map(e => link(e)).join("")}
            <p class="dz-label"><a href="${d.skills}">Skills</a></p>${d.skillPages.map(e => link(e)).join("")}
            <p class="dz-label">Boss</p>${link(d.boss)}
          </div></div>
        </div>`).join("")}
      <div class="drawer-more">${MENU_MORE.map(m => link(m)).join("")}</div>
    </div>`;
  menu.querySelectorAll(".dz-head").forEach(btn => btn.addEventListener("click", () => {
    const zone = btn.parentElement, open = !zone.classList.contains("open");
    menu.querySelectorAll(".dz.open").forEach(z => { z.classList.remove("open"); z.querySelector(".dz-head").setAttribute("aria-expanded", "false"); });
    zone.classList.toggle("open", open); btn.setAttribute("aria-expanded", open);
  }));
})();
function setMenu(open) {
  menu.classList.toggle("open", open);
  menu.setAttribute("aria-hidden", !open);
  menuBtn.setAttribute("aria-expanded", open);
  document.documentElement.classList.toggle("menu-open", open);
}
menuBtn.addEventListener("click", () => setMenu(true));
document.getElementById("menuClose").addEventListener("click", () => setMenu(false));
menu.addEventListener("click", e => { if (e.target === menu) setMenu(false); });   // click the dimmed page to close
document.addEventListener("keydown", e => { if (e.key === "Escape") setMenu(false); });

/* ---------- Search ---------- */
const RACE_SEARCH = typeof RACES !== "undefined"
  ? RACES.map(r => ({ name: r.name === r.sheetEvent ? r.name : `${r.name.replace(/\s*\d+$/, "")} · ${r.sheetEvent}`, url: "race.html?race=" + encodeURIComponent(r.slug) })) : [];   // search finds races by number or event name
const all = PAGES.flatMap(p => [p, ...(p.sub || [])]).concat(EXTRA_SEARCH, RACE_SEARCH);
const input = document.getElementById("search");
const results = document.getElementById("results");
let active = -1;
// Verified players (accounts with an approved leaderboard name) can be searched by Discord or in-game name
let PLAYER_SEARCH = [];
if (input) input.addEventListener("focus", () => {
  if (typeof HUB_PLAYERS === "undefined") return;   // players.js loads after this file
  HUB_PLAYERS.accounts().then(async list => {
    PLAYER_SEARCH = list.map(a => ({ name: `${a.discord_name || a.names[0]} · Player`, find: [a.discord_name, ...a.names].join(" ").toLowerCase(),
      url: HUB_PLAYERS.profileUrl(a.user_id), player: a }));
    if (input.value.trim()) render();
    // community managers also find every other account (ones without a verified name too)
    try {
      for (let i = 0; i < 25 && !window.HUB_ACCOUNT; i++) await new Promise(r => setTimeout(r, 200));
      const sb = window.HUB_ACCOUNT && HUB_ACCOUNT.sb;
      if (!sb || !(await sb.auth.getSession()).data.session) return;
      const { data: cm } = await sb.rpc("is_admin");
      if (!cm) return;
      const { data, error } = await sb.rpc("admin_accounts");
      if (error || !data) return;
      const have = new Set(list.map(a => a.user_id));
      data.filter(a => !have.has(a.id)).forEach(a => {
        const shownName = a.display_name || a.discord_name || "Unnamed";
        PLAYER_SEARCH.push({ name: shownName + " · Account",
          find: [a.display_name, a.discord_name, a.discord_handle, ...(a.names || [])].join(" ").toLowerCase(),
          url: HUB_PLAYERS.profileUrl(a.id),
          player: { discord_name: shownName, avatar_url: HUB_PLAYERS.avatarFor ? HUB_PLAYERS.avatarFor(a) : a.avatar_url, names: a.names || [] } });
      });
      if (input.value.trim()) render();
    } catch (e) {}
  });
}, { once: true });
const escS = s => String(s == null ? "" : s).replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
function render() {
  const q = input.value.trim().toLowerCase();
  if (!q) { results.classList.remove("open"); return; }
  const players = PLAYER_SEARCH.filter(p => p.find.includes(q)).slice(0, 4);
  const hits = players.concat(all.filter(p => p.name.toLowerCase().includes(q)).slice(0, 8 - players.length));
  active = hits.length ? 0 : -1;
  results.innerHTML = hits.length
    ? hits.map((p, i) => p.player
        ? `<a class="display sr-player${i === 0 ? " active" : ""}" href="${p.url}">${p.player.avatar_url ? `<img src="${escS(p.player.avatar_url)}" alt="" referrerpolicy="no-referrer">` : ""}<span>${escS(p.player.discord_name || p.player.names[0])}<small>${p.player.names.length ? "✓ " + escS(p.player.names.join(" · ")) : "No verified name"}</small></span></a>`
        : `<a class="display${i === 0 ? " active" : ""}" href="${p.url}"${p.url.startsWith("http") ? ' target="_blank" rel="noopener"' : ""}>${p.name}</a>`).join("")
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

/* Top bar: make room for the search box and the account button instead of cutting them off
   (css: .hn-top.t1 … t5). Runs on load, on resize and when the account button appears. */
(function () {
  const top = document.querySelector(".hn-top"), wrap = top && top.querySelector(".wrap");
  if (!wrap) return;
  // t6 hides CREDITS, t7 narrows the search box, t8 hides LIVE XTREM and BOSS RACES, t9 RANKINGS
  // (all of them are in the menu too; the one you're on always stays)
  // order = what goes first: your name on the account button stays as long as possible
  const steps = ["t1", "t2", "t3", "t4", "t6", "t8", "t7", "t5", "t9"];
  function fitHeader() {
    top.classList.remove(...steps);
    if (innerWidth <= 900) return;
    for (const s of steps) {
      if (wrap.scrollWidth <= wrap.clientWidth + 1) break;
      top.classList.add(s);
    }
  }
  let raf = 0;
  const soon = () => { cancelAnimationFrame(raf); raf = requestAnimationFrame(fitHeader); };
  addEventListener("resize", soon);
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(soon);
  new MutationObserver(soon).observe(wrap, { childList: true, subtree: true, characterData: true });
  soon();
})();

/* Top bar: the section you're in is shown as selected (the logo on the homepage). The link to the page
   you're already on can't be clicked: no reload, no sound, so tapping it fast doesn't cut sounds off. */
(function () {
  const nav = document.querySelector(".hn-nav"), brand = document.querySelector(".hn-brand");
  if (!nav && !brand) return;
  const file = location.pathname.split("/").pop() || "index.html";
  const here = file + location.search;
  let page = here;
  // a leaderboard belongs to the section of its discipline (or its boss page)
  if (file === "race.html" && typeof RACES !== "undefined") {
    const slug = new URLSearchParams(location.search).get("race");
    const r = RACES.find(x => x.slug === slug || x.oldSlug === slug);
    if (r) {
      const D = DISCIPLINES[r.discipline] || {};
      const boss = MENU.find(m => m.boss && m.boss[1] === "race.html?race=" + r.slug);
      page = boss ? boss.boss[1] : D.eventsPage || here;
    }
  }
  const group = MENU.find(m => [m.url, m.skills, m.boss && m.boss[1], ...m.events.map(e => e[1]), ...m.skillPages.map(e => e[1])].includes(page));
  // Live Xtrem pages and its leaderboards light up LIVE XTREM; boss pages and boss leaderboards BOSS RACES
  let special = null;
  if (file === "live-xtrem-events.html") special = "live-xtrem-events.html";
  if (file === "bosses.html") special = "bosses.html";
  if (file === "race.html" && typeof RACES !== "undefined") {
    const slug = new URLSearchParams(location.search).get("race");
    const r = RACES.find(x => x.slug === slug || x.oldSlug === slug), D = r && DISCIPLINES[r.discipline];
    if (D && D.eventsPage === "live-xtrem-events.html") special = "live-xtrem-events.html";
    else if (D && D.boss) special = "bosses.html";
  }
  const selected = special && nav ? nav.querySelector(`a[href="${special}"]`)
    : file === "index.html" ? brand
    : file === "rankings.html" ? nav && nav.querySelector('a[href="rankings.html"]')
    : file === "credits.html" ? nav && nav.querySelector('a[href="credits.html"]')
    : group && nav ? nav.querySelector(`a[href="${group.url}"]`) : null;
  if (selected) { selected.classList.add("on"); }
  // the link to this exact page: selected and not clickable
  const same = a => { const u = new URL(a.href, location.href); const f = u.pathname.split("/").pop() || "index.html"; return f + u.search === here; };
  [brand, ...(nav ? nav.querySelectorAll("a") : [])].forEach(a => {
    if (a && same(a)) { a.setAttribute("aria-current", "page"); a.setAttribute("aria-disabled", "true"); a.dataset.nosound = ""; a.classList.add("here"); }
  });
  const block = e => {
    const a = e.target.closest && e.target.closest('.hn-top a[aria-current="page"]');
    if (!a) return;
    e.preventDefault(); e.stopImmediatePropagation();
    // already on this page: the logo (or section) just brings you back to the top of it
    if (e.type === "click" && scrollY > 0) scrollTo({ top: 0, behavior: "smooth" });
  };
  addEventListener("pointerdown", block, true);
  addEventListener("click", block, true);
})();

/* ---------- Phones and tablets: bottom bar (css/mobile.css shows it at 900px and below) ----------
   Home · Disciplines · Rankings · Account. "Disciplines" opens a sheet with the six sections. The search
   bar stays in the top bar. Built again on every page (soft page changes swap the whole body). */
(function () {
  if (document.querySelector(".bn") || !document.querySelector(".hn-top")) return;
  // only with the phone stylesheet on the page (a page saved by the browser before an update may not have it)
  if (!document.querySelector('link[href*="css/mobile.css"]')) return;
  const file = location.pathname.split("/").pop() || "index.html";
  const slug = file === "race.html" ? new URLSearchParams(location.search).get("race") : null;
  const r = slug && typeof RACES !== "undefined" ? RACES.find(x => x.slug === slug || x.oldSlug === slug) : null;
  const D = r ? DISCIPLINES[r.discipline] || {} : null;
  const inMenu = MENU.some(m => [m.url, m.skills, m.boss && m.boss[1], ...m.events.map(e => e[1]), ...m.skillPages.map(e => e[1])].includes(file + location.search) || [m.url, m.skills, ...m.events.map(e => e[1]), ...m.skillPages.map(e => e[1])].includes(file));
  const tab = file === "index.html" ? "home"
    : file === "rankings.html" ? "rank"
    : ["account.html", "tied-records.html", "hit-list.html", "favorites.html", "admin.html", "ties.html", "accounts.html"].includes(file) ? "acct"
    : r || inMenu || ["bosses.html", "live-xtrem-events.html"].includes(file) ? "disc" : "";
  const ico = {
    home: '<path d="M3 11l9-7 9 7v9a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z"/>',
    disc: '<rect x="3" y="3" width="7.5" height="7.5" rx="1.5"/><rect x="13.5" y="3" width="7.5" height="7.5" rx="1.5"/><rect x="3" y="13.5" width="7.5" height="7.5" rx="1.5"/><rect x="13.5" y="13.5" width="7.5" height="7.5" rx="1.5"/>',
    rank: '<path d="M4 20V11h4v9M10 20V5h4v15M16 20v-6h4v6"/>',
    acct: '<circle cx="12" cy="8" r="4"/><path d="M4 21c1.5-4 4.5-6 8-6s6.5 2 8 6"/>'
  };
  const svg = k => `<svg viewBox="0 0 24 24" width="24" height="24" aria-hidden="true">${ico[k]}</svg>`;
  const item = (k, label, href) => {
    const on = tab === k, current = href && href === file;
    return href
      ? `<a class="bn-i${on ? " on" : ""}" data-t="${k}" href="${href}"${current ? ' aria-current="page" data-nosound' : ""}>${svg(k)}<span>${label}</span></a>`
      : `<button type="button" class="bn-i${on ? " on" : ""}" data-t="${k}" aria-expanded="false" aria-controls="bnSheet">${svg(k)}<span>${label}</span></button>`;
  };
  const sections = [
    ["Street Racing", "street-race.html", "#ffcf1a", "street"], ["Offroad", "offroad.html", "#fb841d", "offroad"],
    ["Freestyle", "freestyle.html", "#fd2375", "freestyle"], ["Pro Racing", "pro-racing.html", "#29cbf2", "pro"],
    ["Live Xtrem", "live-xtrem-events.html", "#09c83d", "xt"], ["Boss Races", "bosses.html", "#ffcf1a", "boss"]];
  const sectionOf = () => {
    if (D && D.eventsPage === "live-xtrem-events.html" || file === "live-xtrem-events.html") return "live-xtrem-events.html";
    if (D && D.boss || file === "bosses.html") return "bosses.html";
    const g = MENU.find(m => [m.url, m.skills, ...m.events.map(e => e[1]), ...m.skillPages.map(e => e[1])].includes(file === "race.html" && D ? D.eventsPage : file));
    return g ? g.url : "";
  };
  const mine = sectionOf();
  const bar = document.createElement("nav");
  bar.className = "bn"; bar.setAttribute("aria-label", "Main");
  bar.innerHTML = item("home", "Home", "index.html") + item("disc", "Disciplines") + item("rank", "Rankings", "rankings.html") + item("acct", "Account", "account.html");
  const sheet = document.createElement("div");
  sheet.className = "bn-sheet"; sheet.id = "bnSheet"; sheet.hidden = true;
  sheet.innerHTML = `<div class="bn-card" role="dialog" aria-label="Disciplines">
      <div class="bn-grab" aria-hidden="true"></div>
      <div class="bn-head"><b>Disciplines</b><button type="button" class="bn-x" aria-label="Close">✕</button></div>
      <div class="bn-grid">${sections.map(([n, u, c, k]) => `<a class="bn-s bn-${k}${u === mine ? " on" : ""}" href="${u}" style="--c:${c}"${u === file ? ' aria-current="page" data-nosound' : ""}><span>${n}</span></a>`).join("")}</div>
      <div class="bn-more"><a href="other-sheets.html">Other sheets</a><a href="credits.html">Credits</a><button type="button" class="bn-menu">Full menu</button></div>
    </div>`;
  document.body.append(sheet, bar);
  document.documentElement.classList.add("has-bn");

  const discBtn = bar.querySelector('[data-t="disc"]');
  let closeT = 0;
  const open = on => {
    clearTimeout(closeT);
    discBtn.setAttribute("aria-expanded", on);
    if (on) { sheet.hidden = false; requestAnimationFrame(() => sheet.classList.add("open")); }
    else { sheet.classList.remove("open"); closeT = setTimeout(() => { sheet.hidden = true; }, 260); }
  };
  discBtn.addEventListener("click", () => open(sheet.hidden || !sheet.classList.contains("open")));
  sheet.addEventListener("click", e => {
    if (e.target === sheet || e.target.closest(".bn-x")) open(false);
    else if (e.target.closest(".bn-menu")) { open(false); const b = document.getElementById("menuBtn"); if (b) b.click(); }
    else if (e.target.closest("a")) open(false);
  });
  document.addEventListener("keydown", e => { if (e.key === "Escape" && !sheet.hidden) open(false); });
  // same page: tapping it just scrolls back up
  bar.addEventListener("click", e => {
    const a = e.target.closest('a[aria-current="page"]');
    if (a) { e.preventDefault(); scrollTo({ top: 0, behavior: "smooth" }); }
  });
  // the Account tab shows your picture once you're signed in (copied from the top bar's account button)
  const acct = bar.querySelector('[data-t="acct"]');
  const syncAcct = () => {
    const img = document.querySelector(".hn-top .hn-me .av, .hn-top .hn-me img"), name = document.querySelector(".hn-top .hn-me span");
    const old = acct.querySelector(".bn-av");
    if (img) {
      const av = img.cloneNode(true); av.classList.add("bn-av"); av.removeAttribute("id");
      if (old) old.replaceWith(av); else acct.querySelector("svg").replaceWith(av);
      acct.querySelector("span").textContent = "You";
      acct.title = name ? name.textContent : "Your account";
    }
  };
  const top = document.querySelector(".hn-top");
  new MutationObserver(syncAcct).observe(top, { childList: true, subtree: true });
  syncAcct();
})();

/* A Discord picture that no longer exists (the player changed it on Discord; the new one is picked up the next
   time they sign in with Discord) shows the default picture instead of a broken image. */
document.addEventListener("error", e => {
  const img = e.target;
  if (!img || img.tagName !== "IMG" || img.dataset.fellBack || !/discord(app)?\.(com|net)/i.test(img.src)) return;
  img.dataset.fellBack = "1";
  img.src = "images/default-avatar.svg";
}, true);
