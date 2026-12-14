/* hit-list.html and favorites.html: draws the personal hit list or the favorites (js/achievements.js);
   data-kind="fav" on #hitListPage picks favorites */
(function () {
  const run = () => HUB_ACHIEVE.mountHitPage(document.getElementById("hitListPage"),
    { title: document.getElementById("hlTitle"), crumbs: document.getElementById("hlCrumbs"), back: document.getElementById("hlBack"),
      kind: (document.getElementById("hitListPage") || {}).dataset ? document.getElementById("hitListPage").dataset.kind || "star" : "star" });
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", run); else run();
})();
