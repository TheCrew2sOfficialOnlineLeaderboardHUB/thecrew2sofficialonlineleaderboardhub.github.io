/* hit-list.html: draws the personal hit list (js/achievements.js) */
(function () {
  const run = () => HUB_ACHIEVE.mountHitPage(document.getElementById("hitListPage"),
    { title: document.getElementById("hlTitle"), crumbs: document.getElementById("hlCrumbs"), back: document.getElementById("hlBack") });
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", run); else run();
})();
