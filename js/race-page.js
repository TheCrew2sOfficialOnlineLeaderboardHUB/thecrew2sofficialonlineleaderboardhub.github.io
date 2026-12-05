/* Builds the leaderboard on race.html from the ?race= part of the address.
   1st place (and the WORLD line) come live from The Big Sheet; places 2-8 use the
   saved list below until real data is added. */
(function () {
  const DEFAULT_AVATAR = "images/default-avatar.svg";
  const LEVEL = 280; // shown for every player, whatever the sheet says

  // Sample data from the "Bay Area to Central Valley" screenshot. Replace per race later.
  const SAMPLE_LEADERBOARD = {
    players: [
      { name: "User-Unloaded",    car: "MAZDA COSMO SPORT",                           time: "02:00.514" },
      { name: "Z_z_Z",            car: "CHEVROLET CAMARO Z28",                        time: "02:30.480" },
      { name: "Cyc_-",            car: "PORSCHE 959",                                 time: "02:46.258" },
      { name: "Babba-",           car: "PORSCHE 959",                                 time: "02:49.388" },
      { name: "e32-.-RobertoBr",  car: "PORSCHE 959",                                 time: "02:51.776" },
      { name: "Txkara",           car: "LAMBORGHINI Countach LP 5000 Quattrovalvole", time: "02:53.408" },
      { name: "WheelModeAbuser",  car: "LAMBORGHINI Countach LP 5000 Quattrovalvole", time: "02:53.538" },
      { name: "Tawec.",           car: "LAMBORGHINI Countach LP 5000 Quattrovalvole", time: "02:53.631" }
    ]
  };

  const esc = s => String(s).replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const slug = new URLSearchParams(location.search).get("race");
  const races = typeof STREET_RACES !== "undefined" ? STREET_RACES : [];
  const race = races.find(r => r.slug === slug);
  const box = document.getElementById("content");

  if (!race) {
    document.title = "Race not found | The Crew 2's Online Leaderboard HUB";
    box.innerHTML = `<div class="race-missing display">RACE NOT FOUND<br><a href="street-race-events.html">Back to all Street Races</a></div>`;
    return;
  }
  document.title = race.name + " | The Crew 2's Online Leaderboard HUB";

  const saved = (race.leaderboard || SAMPLE_LEADERBOARD).players;

  /* Put the sheet's record holder in 1st place.
     Same player as the saved 1st place: just update their time and car.
     New player: they go to 1st, everyone else moves down one (the list stays 8 long). */
  function withLiveRecord(players, live) {
    if (!live || !live.name || !live.time) return players;
    const first = { name: live.name, car: live.car || (players[0] && players[0].car) || "", time: live.time,
                    platform: live.platform || "", summit: live.summit || "",
                    link: /^https?:\/\//i.test(live.link || "") ? live.link : "" };
    const rest = players.filter((p, i) => i > 0 && p.name.toLowerCase() !== live.name.toLowerCase());
    if (players[0] && players[0].name.toLowerCase() === live.name.toLowerCase()) return [ { ...players[0], ...first }, ...rest ];
    return [first, ...players.filter(p => p.name.toLowerCase() !== live.name.toLowerCase())].slice(0, 8);
  }

  function render(players) {
    const top = players[0];
    const rows = players.map((p, i) => `
      <${p.link ? `a href="${esc(p.link)}" target="_blank" rel="noopener" title="Watch this run"` : `div tabindex="0"`} class="lb-row${p.link ? " has-video" : ""}">
        <div class="lb-avatar"><img src="${esc(p.avatar || DEFAULT_AVATAR)}" alt=""></div>
        <div class="lb-plate">
          <span class="lb-rank">${i + 1}</span>
          <span class="lb-player">
            <span class="lb-name">${esc(p.name)}</span>
            <span class="lb-car"><span class="lb-badge">SR</span><b>${LEVEL}</b> ${esc(p.car)}</span>
          </span>
          ${p.link ? `<span class="lb-watch"><span>&#9654; WATCH RUN</span></span>` : ""}
        </div>
        <div class="lb-cell lb-platform">${esc((p.platform || "").toUpperCase())}</div>
        <div class="lb-cell lb-summit">${esc((p.summit || "").toUpperCase())}</div>
        <div class="lb-time">${esc(p.time)}</div>
      </${p.link ? "a" : "div"}>`).join("");

    box.innerHTML = `
    <div class="lb" aria-label="${esc(race.name)} leaderboard">
      <div class="lb-body">
        <div class="lb-heading">
          <div class="lb-big">LEADERBOARDS</div>
          <div class="lb-refresh">REFRESHED EVERY 10 MIN</div>
        </div>
        <div class="lb-records">
          <div class="lb-rec world"><span class="lb-rec-label">WORLD</span> <span class="lb-rec-name">${esc(top.name)}</span><span class="lb-rec-time">${esc(top.time)}</span></div>
        </div>
        <div class="lb-list">
          <div class="lb-colheads" aria-hidden="true"><span></span><span></span><span class="lb-platform">PLATFORM</span><span class="lb-summit">SUMMIT</span><span></span></div>
          ${rows}
        </div>
        <img class="lb-card" src="${esc(race.image)}" alt="${esc(race.name)}">
      </div>
    </div>`;

    // tap a row on touch screens to highlight it (hover does this with a mouse)
    box.querySelectorAll(".lb-row").forEach(r => r.addEventListener("touchstart", () => {
      box.querySelectorAll(".lb-row.active").forEach(x => x !== r && x.classList.remove("active"));
      r.classList.toggle("active");
    }, { passive: true }));
  }

  // Show the saved leaderboard straight away, then swap in the live record when it arrives.
  render(saved);
  if (race.sheetEvent && typeof SHEET_SYNC !== "undefined") {
    SHEET_SYNC.getRecord("Street Races", race.sheetEvent)
      .then(live => { if (live) render(withLiveRecord(saved, live)); })
      .catch(err => console.warn("Live record not loaded; showing saved leaderboard.", err));
  }
})();
