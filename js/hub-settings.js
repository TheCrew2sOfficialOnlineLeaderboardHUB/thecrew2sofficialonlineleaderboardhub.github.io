/* Personal settings, applied on every page before anything is drawn.
   Signed-in players' settings are saved to their account (js/account.js) and copied here so
   the next page load can use them straight away, even before the account has loaded. */
const HUB_SETTINGS = (function () {
  const KEY = "hub-settings";
  const DEFAULTS = { units: "both", anim: true, fav: "", alerts: true, sfx: true };   // sfx: menu sounds (js/sounds.js)   // alerts: Discord DM when a verified record is beaten   // units: "both" | "imperial" | "metric"
  let s = { ...DEFAULTS };
  const clean = o => { o = { ...DEFAULTS, ...(o || {}) }; delete o.speed; delete o.distance;
    if (!["both", "imperial", "metric"].includes(o.units)) o.units = "both"; return o; };
  try { s = clean(JSON.parse(localStorage.getItem(KEY) || "{}")); } catch (e) {}

  function apply() {
    const html = document.documentElement;
    html.classList.toggle("still", !s.anim);            // homepage animations off (css + js/stripes-live.js)
    window.HUB_STILL = !s.anim;
  }
  apply();

  function favFirst() {                                  // favorite discipline first on the homepage
    const cards = document.querySelector(".d-cards");
    if (!cards || !s.fav) return;
    const card = cards.querySelector(`a[href^="${s.fav}"]`);
    if (card && cards.firstElementChild !== card) cards.prepend(card);
  }
  function stillVideo() {                                // no moving background video either
    if (!s.anim) document.querySelectorAll(".d-hero .bgvid iframe").forEach(f => f.remove());
  }
  document.addEventListener("DOMContentLoaded", () => { favFirst(); stillVideo(); });
  document.addEventListener("hub:page", () => { favFirst(); stillVideo(); });   // page swapped in by js/softnav.js

  return {
    DEFAULTS,
    get: () => ({ ...s }),
    /* Replace settings (from the account or the settings form). reload: re-draw pages that depend on them. */
    set(next, { reload = false } = {}) {
      const changed = JSON.stringify(clean(next)) !== JSON.stringify(s);
      s = clean(next);
      try { localStorage.setItem(KEY, JSON.stringify(s)); } catch (e) {}
      apply(); favFirst(); stillVideo();
      if (changed && reload) location.reload();
      return changed;
    },
    /* Leaderboard cells "447.3 | 719.9" (MPH | KM/H) or "48,036 | 43,924" (yd | m) -> the chosen system.
       kind: "mph" or "yd" (D.format); anything else is returned unchanged. */
    units(text, kind) {
      if (!text || (kind !== "mph" && kind !== "yd") || s.units === "both") return text;
      const [a, b] = pair(text, "", kind);
      return s.units === "metric" ? (b || a) : a;
    },
    unitLabel(label, kind) {
      if (!label || (kind !== "mph" && kind !== "yd") || s.units === "both" || !/\|/.test(label)) return label;
      const parts = label.split("|").map(x => x.trim());
      return s.units === "metric" ? parts[parts.length - 1] : parts[0];
    },
    /* Text for the panel's "WORLD RECORD:" line: 447.3MPH / 719.9KM/H / 447.3MPH | 719.9KM/H */
    panel(time, time2, kind) {
      if (kind !== "mph" && kind !== "yd") return null;
      const [a, b] = pair(time, time2, kind);
      if (!a) return "";
      const [ia, mb] = kind === "mph" ? ["MPH", "KM/H"] : ["yd", "m"];
      if (s.units === "imperial" || !b) return a + ia;
      if (s.units === "metric") return b + mb;
      return `${a}${ia} | ${b}${mb}`;
    }
  };
  /* imperial and metric numbers of a result; metric is worked out when the sheet only has imperial */
  function pair(time, time2, kind) {
    const tidy = v => String(v || "").replace(/\s*\([^)]*\)/g, "").replace(/[^\d.,|-]/g, "").trim();
    let [a, b] = String(time || "").split("|").map(tidy);
    if (!b && time2) b = tidy(time2);
    if (a && !b) {
      const n = parseFloat(a.replace(/,/g, ""));
      if (!isNaN(n)) b = kind === "mph" ? (n * 1.609344).toFixed(1) : Math.round(n * 0.9144).toLocaleString("en-US").replace(/,/g, ".")   /* meters are grouped with dots, like the sheets: 43.924 */;
    }
    return [a || "", b || ""];
  }
})();
