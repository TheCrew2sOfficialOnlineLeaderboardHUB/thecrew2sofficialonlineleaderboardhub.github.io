/* Fills in race.html from the ?race= part of the address. */
(function () {
  const slug = new URLSearchParams(location.search).get("race");
  const races = typeof STREET_RACES !== "undefined" ? STREET_RACES : [];
  const i = races.findIndex(r => r.slug === slug);
  const race = races[i];
  const box = document.getElementById("content");
  if (!race) {
    document.title = "Race not found | The Crew 2's Online Leaderboard HUB";
    box.innerHTML = `<div class="race-info"><h2 class="race-name display">RACE NOT FOUND</h2>
      <p class="race-sub display"><a href="street-race-events.html">Back to all Street Races</a></p></div>`;
    return;
  }
  document.title = race.name + " | The Crew 2's Online Leaderboard HUB";
  const prevR = races[i - 1], nextR = races[i + 1];
  box.innerHTML = `
    <div class="race-layout">
      <img class="race-art" src="${race.image}" alt="${race.name}">
      <div class="race-info">
        <p class="race-sub display">STREET RACE ${i + 1} OF ${races.length}</p>
        <h2 class="race-name display">${race.name}</h2>
        <div class="race-nav">
          ${prevR ? `<a class="back-btn display inline" href="race.html?race=${encodeURIComponent(prevR.slug)}">&#8592; PREV</a>` : ""}
          ${nextR ? `<a class="back-btn display inline" href="race.html?race=${encodeURIComponent(nextR.slug)}">NEXT &#8594;</a>` : ""}
        </div>
      </div>
    </div>`;
})();
