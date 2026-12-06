/* New homepage drafts: fills in the record counts from js/races.js */
(function () {
  const FAM = {
    street:   { d: ["street-race", "drift", "drag-race", "hypercar"], s: ["speedtrap", "street-escape", "street-mad-skills"], b: "keys-to-the-city" },
    offroad:  { d: ["rally-raid", "motocross", "rally-cross", "hovercraft"], s: ["offroad-escape", "offroad-slalom", "offroad-mad-skills"], b: "the-switch" },
    freestyle:{ d: ["aerobatics", "demolition-derby", "jetsprint", "monster-truck"], s: ["aerobatics-skill", "buoy-smashing", "low-altitude", "freestyle-mad-skills"], b: "mutual-benefit" },
    pro:      { d: ["power-boat", "touring-car", "air-race", "alpha-gp"], s: ["pro-racing-escape", "pro-racing-slalom", "pro-racing-mad-skills"], b: "beat-the-duke" },
  };
  const count = list => RACES.filter(r => list.includes(r.discipline)).length;
  const fmt = n => n.toLocaleString("en-US");
  document.querySelectorAll("[data-count]").forEach(el => {
    const k = el.dataset.count, f = FAM[k];
    if (k === "all") el.textContent = fmt(RACES.length);
    else if (k === "bosses") el.textContent = RACES.filter(r => DISCIPLINES[r.discipline].boss && r.discipline !== "live-xtrem").length;
    else if (k === "live") el.textContent = count(["live-xtrem"]);
    else if (k === "skills") el.textContent = fmt(Object.values(FAM).reduce((n, f) => n + count(f.s), 0));
    else if (k === "events") el.textContent = fmt(Object.values(FAM).reduce((n, f) => n + count(f.d), 0));
    else if (f) el.textContent = fmt(count([...f.d, ...f.s, f.b]));
  });
  document.querySelectorAll("[data-disc]").forEach(el => el.textContent = count([el.dataset.disc]));
  document.querySelectorAll("[data-events]").forEach(el => el.textContent = count(FAM[el.dataset.events].d));
  document.querySelectorAll("[data-skills]").forEach(el => el.textContent = count(FAM[el.dataset.skills].s));
})();
