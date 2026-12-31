/* Boss race tiles (Street Racing, Offroad, Freestyle, Pro Racing and Bosses pages):
   writes the live world record from The Big Sheet into the blank "WORLD RECORD:" line
   of the boss panel, on the normal picture and on the hover picture. */
(function () {
  if (typeof SHEET_SYNC === "undefined" || typeof RACES === "undefined") return;
  // Where the record line sits in each picture: top and height as a share of the picture's height
  const LINE = {
    "images/sr-keys-to-the-city.jpg":        [906, 48, 1129],
    "images/sr-keys-to-the-city-select.jpg": [908, 47, 1151],
    "images/boss-the-switch.jpg":            [906, 48, 1129],
    "images/boss-the-switch-select.jpg":     [913, 49, 1158],
    "images/or-the-switch.jpg":              [906, 48, 1129],
    "images/or-the-switch-select.jpg":       [913, 49, 1158],
    "images/boss-mutual-benefit.jpg":        [903, 48, 1125],
    "images/fs-mutual-benefit.jpg":          [903, 48, 1125],
    "images/fs-mutual-benefit-select.jpg":   [911, 48, 1154],
    "images/boss-mutual-benefit-select.jpg": [911, 48, 1154],
    "images/boss-beat-the-duke.jpg":         [907, 48, 1129],
    "images/boss-beat-the-duke-select.jpg":  [905, 48, 1144]
  };
  const clean = t => String(t || "").split("|")[0].replace(/\s*\([^)]*\)/g, "").replace(/PTS?$/i, "PTS").replace(/^(\d):(\d\d\.\d+)$/, "0$1:$2").trim();
  document.querySelectorAll('a.tile[href^="race.html?race="]').forEach(tile => {
    const slug = new URL(tile.href, location.href).searchParams.get("race");
    const race = RACES.find(r => r.slug === slug);
    const D = race && DISCIPLINES[race.discipline];
    if (!D || !D.boss || !race.sheetEvent) return;
    SHEET_SYNC.getRecord(D.section, race.sheetEvent, D.tab || "Events").then(rec => {
      let t = clean(rec && rec.time);
      if (!t) return;
      if (/^[\d.,]+$/.test(t)) t += "PTS";   // a plain number is points, written like the game
      tile.classList.add("rec-card");
      tile.querySelectorAll("img").forEach(img => {
        const line = LINE[img.getAttribute("src").split("?")[0].replace(/images\/[\w-]+\/(?=[^/]+$)/, "images/")];   // a translated panel (images/<lang>/…) sits on the same line
        if (!line) return;
        const span = document.createElement("span");
        span.className = "rec-text" + (t.length > 15 ? " longer" : t.length > 12 ? " long" : "") + (img.classList.contains("hover") ? " on-hover" : " on-base");
        span.style.top = (line[0] / line[2] * 100) + "%";
        span.style.height = (line[1] / line[2] * 100) + "%";
        if (tile.classList.contains("l10n") && !/images\/[\w-]+\/[^/]+$/.test(img.getAttribute("src").split("?")[0])) span.style.left = "48.4%";   // English hover panel on a translated card
        span.textContent = t;
        tile.appendChild(span);
      });
    }).catch(() => {});
  });
})();
