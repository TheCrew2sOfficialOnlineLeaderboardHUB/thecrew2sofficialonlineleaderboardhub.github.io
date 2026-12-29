/* Public player profile (profile.html?id=...). Verified players (an approved leaderboard name) have a
   public one. A player without a verified name can still open their own (and community managers can see it);
   the database refuses everyone else. profile.html with no id opens your own profile when you're signed in. */
(function () {
  const el = document.getElementById("profilePage");
  if (!el) return;
  const esc = s => String(s == null ? "" : s).replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const P = HUB_PLAYERS;
  // favorite discipline (or just a family, from before) and favorite skill, as tags that open their events
  function favTags(p) {
    if (typeof HUB_SETTINGS === "undefined") return "";
    const d = HUB_SETTINGS.favInfo(p.fav_disc || (p.fav ? "fam:" + p.fav : ""), "disc"), k = HUB_SETTINGS.favInfo(p.fav_skill, "skill");
    const tag = (i, label) => i ? `<a class="pf-tag fav ${i.family.cls}" href="${i.page}">${label}: ${esc(i.name)}</a>` : "";
    const favs = tag(d, "Favorite discipline") + tag(k, "Favorite skill");
    return favs ? `</div><div class="pf-tags pf-favs">${favs}` : "";   // favorites get their own line (closes the first row of tags)
  }
  const FAV = { "street-race": ["Street Racing", "st"], offroad: ["Offroad", "of"], freestyle: ["Freestyle", "fs"], "pro-racing": ["Pro Racing", "pr"] };
  let id = new URLSearchParams(location.search).get("id");
  const session = async () => {
    for (let i = 0; i < 25 && !window.HUB_ACCOUNT; i++) await new Promise(r => setTimeout(r, 200));
    const sb = window.HUB_ACCOUNT && HUB_ACCOUNT.sb;
    if (!sb) return null;
    try { const { data } = await sb.auth.getSession(); return data && data.session ? { sb, user: data.session.user } : null; } catch (e) { return null; }
  };
  // the public profile; if there isn't one (no verified name yet), ask again signed in: you see your own, CMs see anyone's
  let viewer = null;
  async function loadProfile() {
    let p = id ? await P.profile(id) : null;
    if (p) return p;
    const s = await session();
    if (!s) return null;
    viewer = s.user.id;
    if (!id) { id = s.user.id; try { history.replaceState(history.state, "", P.profileUrl(id)); } catch (e) {} }
    const { data, error } = await s.sb.rpc("public_profile", { pid: id });
    if (error) throw error;
    return (data && data[0]) || null;
  }
  const notFound = () => { P.applyBg(null); el.innerHTML = `<div class="ac-box"><h2>Player not found</h2><p>Only verified players have a public profile. Try the search bar to find someone.</p></div>`; };

  /* Personal hit list: everyone sees it when it's public; the player always sees their own (and can switch it) */
  async function mountStars(p) {
    const box = el.querySelector("#ppStars");
    if (!box || typeof HUB_ACHIEVE === "undefined" || !HUB_ACHIEVE.mountHitLink) return;
    for (let i = 0; i < 25 && !window.HUB_ACCOUNT; i++) await new Promise(r => setTimeout(r, 200));
    const sb = window.HUB_ACCOUNT && HUB_ACCOUNT.sb;
    if (!sb) return;
    let me = null;
    try { const { data } = await sb.auth.getSession(); me = data && data.session && data.session.user; } catch (e) {}
    const who = p.display_name || p.discord_name || (p.names || [])[0] || "";
    // favorites (♡) first, then the personal hit list (☆)
    const fbox = el.querySelector("#ppFavs");
    const one = async (k, at) => {
      const L = HUB_PLAYERS.LISTS[k];
      if (me && me.id === p.id) {
        const [{ data }, st] = await Promise.all([sb.from("profiles").select(L.col).eq("id", me.id).maybeSingle(), sb.from(L.table).select("race_slug")]);
        if (!st.error) HUB_ACHIEVE.mountHitLink(at, { kind: k, count: (st.data || []).length, isPublic: HUB_PLAYERS.listPublic(L, data) });
        return;
      }
      const { data } = await sb.rpc(L.publicList, { pid: p.id });
      if (data && data.length) HUB_ACHIEVE.mountHitLink(at, { kind: k, href: L.page + "?id=" + encodeURIComponent(p.id), count: data.length, owner: false, who });
    };
    await Promise.all([fbox ? one("fav", fbox).catch(() => {}) : null, one("star", box).catch(() => {})]);
  }

  /* Admin only: take down an uploaded picture (the player goes back to their Discord picture) */
  async function adminPictureButton(p) {
    if (!p.avatar_path) return;
    for (let i = 0; i < 25 && !window.HUB_ACCOUNT; i++) await new Promise(r => setTimeout(r, 200));   // wait for sign-in to load
    if (!window.HUB_ACCOUNT) return;
    const sb = HUB_ACCOUNT.sb;
    const { data: isAdmin } = await sb.rpc("is_admin").catch(() => ({ data: false }));
    if (!isAdmin) return;
    const av = el.querySelector(".pf-av");
    av.insertAdjacentHTML("afterend", `<button type="button" class="pp-takedown">Remove picture</button>`);
    const b = el.querySelector(".pp-takedown");
    b.onclick = async () => {
      if (!b.dataset.sure) { b.dataset.sure = "1"; b.textContent = "Click again to remove"; return; }
      b.disabled = true;
      const { data: old, error } = await sb.rpc("admin_clear_avatar", { pid: p.id });
      if (error) { b.textContent = "Couldn't remove it"; return; }
      if (old) await sb.storage.from("avatars").remove([old]).catch(() => {});
      P.forget();
      av.innerHTML = p.avatar_url ? `<img src="${esc(p.avatar_url)}" alt="" referrerpolicy="no-referrer">` : esc((p.discord_name || "?").slice(0, 2).toUpperCase());
      b.textContent = "Removed ✓";
    };
  }

  /* Admin only: take down a custom background (the page goes back to the default) */
  async function adminBgButton(p) {
    if (p.bg_style !== "custom" || !p.bg_path) return;
    for (let i = 0; i < 25 && !window.HUB_ACCOUNT; i++) await new Promise(r => setTimeout(r, 200));
    if (!window.HUB_ACCOUNT) return;
    const sb = HUB_ACCOUNT.sb;
    const { data: isAdmin } = await sb.rpc("is_admin").catch(() => ({ data: false }));
    if (!isAdmin) return;
    const card = el.querySelector(".pf-card");
    if (!card) return;
    card.insertAdjacentHTML("afterend", `<button type="button" class="pp-takedown pp-bg-takedown">Remove background</button>`);
    const b = el.querySelector(".pp-bg-takedown");
    b.onclick = async () => {
      if (!b.dataset.sure) { b.dataset.sure = "1"; b.textContent = "Click again to remove the background"; return; }
      b.disabled = true;
      const { data: old, error } = await sb.rpc("admin_clear_bg", { pid: p.id });
      if (error) { b.textContent = "Couldn't remove it"; return; }
      if (old) await sb.storage.from("avatars").remove([old]).catch(() => {});
      P.applyBg({});
      b.textContent = "Background removed ✓";
    };
  }

  loadProfile().then(async p => {
    if (!p) return notFound();
    P.applyBg(p);   // the player's chosen background
    const shown = p.display_name || p.discord_name || (p.names && p.names[0]) || "Player";   // the player's own display name wins
    document.title = `${shown} | The Crew 2's Official Online Leaderboard HUB`;
    const crumb = document.querySelector(".crumbs .here"); if (crumb) crumb.textContent = shown;
    const since = new Date(p.created_at).toLocaleDateString(typeof HUB_I18N !== "undefined" ? HUB_I18N.lang : "en-US", { month: "short", year: "numeric" });
    const fav = FAV[p.fav];
    const recs = await Promise.all((p.names || []).map(n => P.recordsFor(P.key(n)).catch(() => [])));
    const flat = [].concat(...recs);
    const wr = flat.filter(r => r.place === 1).length, other = flat.length - wr;
    // Count races and skills separately so the label fits: "Disciplines", "Skills" or "Disciplines & skills"
    const kinds = new Set(flat.filter(r => r.race).map(r => r.race.discipline !== "live-xtrem" && DISCIPLINES[r.race.discipline].boss ? "boss" : r.race.discipline));
    const isSkill = k => k !== "boss" && DISCIPLINES[k].tab === "Skills";
    const nSkill = [...kinds].filter(isSkill).length, nRace = kinds.size - nSkill, disc = kinds.size;
    const discLabel = nRace && nSkill ? "Disciplines &amp; skills" : nSkill ? (nSkill === 1 ? "Skill" : "Skills") : (nRace === 1 ? "Discipline" : "Disciplines");
    const order = Object.keys(DISCIPLINES);

    /* One section per name as it's written on the sheets: a verified name can appear under more than one
       spelling ("Jexziu" and "Jexziu."), and each spelling gets its own section, the verified one first. */
    const sections = [];
    (p.names || []).forEach((n, i) => {
      const by = new Map([[n.trim().toLowerCase(), [n, []]]]);
      recs[i].forEach(r => {
        const sp = String(r.name || n).trim(), k = sp.toLowerCase();
        if (!by.has(k)) by.set(k, [sp, []]);
        by.get(k)[1].push(r);
      });
      by.forEach(v => { if (v[1].length || v[0] === n) sections.push(v); });
    });

    function groups(list) {
      const g = new Map();
      list.slice().sort((a, b) => a.place - b.place).forEach(r => {
        const D = r.race ? DISCIPLINES[r.race.discipline] : null;
        const lx = r.race && r.race.discipline === "live-xtrem";   // set up like a boss in js/races.js, but its own group
        const k = !D ? "zz" : lx ? "live-xtrem" : D.boss ? "boss" : r.race.discipline;
        if (!g.has(k)) g.set(k, { label: !D ? "Other" : lx ? "Live Xtrem" : D.boss ? "Bosses" : D.section, at: !D ? 999 : lx ? 997.5 : D.boss ? 997 : order.indexOf(r.race.discipline), items: [] });
        g.get(k).items.push(r);
      });
      return [...g.values()].sort((a, b) => a.at - b.at).map(x => `
        <div class="pp-group"><h3>${esc(x.label)} <i>${x.items.length}</i></h3><div class="cl-chips">${x.items.map(r => {
          const text = (r.race ? (r.race.sheetEvent || r.race.name) : r.event) + (r.place > 1 ? ` · #${r.place}` : "") + (r.tie ? " (tie)" : "");
          return r.race ? `<a class="cl-chip${r.place === 1 ? " wr" : ""}" href="race.html?race=${encodeURIComponent(r.race.slug)}">${esc(text)}</a>` : `<span class="cl-chip">${esc(text)}</span>`;
        }).join("")}</div></div>`).join("");
    }

    el.innerHTML = `${p.verified === false ? `
      <div class="pp-private" role="note">${viewer === p.id ? `<b>Only you and community managers can see this page.</b>
        <span>It goes public once one of your leaderboard names is verified.</span>
        <a class="pf-btn" href="account.html?claim">Claim your name →</a>` : `<b>This player isn't verified yet.</b>
        <span>Only they and community managers can see this page.</span>`}</div>` : ""}
      <div class="pf-card">
        <div class="pf-av">${P.avatarFor(p) ? `<img src="${esc(P.avatarFor(p))}" alt="" referrerpolicy="no-referrer">` : esc((p.discord_name || "?").slice(0, 2).toUpperCase())}</div>
        <div><h1 class="pf-name${/[\u{1D400}-\u{1D7FF}\u{1F100}-\u{1F1FF}\u24B6-\u24E9\uFF21-\uFF5A]/u.test(shown) ? " fancy" : ""}">${esc(shown)}</h1>
          <div class="pf-sub">${p.location && typeof HUB_FLAGS !== "undefined" && HUB_FLAGS.name(p.location) ? `<span>${HUB_FLAGS.html(p.location)} ${esc(HUB_FLAGS.name(p.location))}</span>` : ""}<span>Member since ${esc(since)}</span></div>
          <div class="pf-tags">${p.verified === false ? `<span class="pf-tag nv">Not verified yet</span>` : `<span class="pf-tag v">✓ Verified player</span>`}${p.is_cm ? `<span class="pf-tag a">Community Manager</span>` : ""}${favTags(p)}</div>
          <div class="hb-row" id="ppBadges" hidden></div>
          ${p.bio ? `<p class="pp-bio">${esc(p.bio)}</p>` : ""}</div>
        <div class="pf-btns">
          ${p.youtube ? `<a class="pf-btn pp-yt" href="${esc(p.youtube)}" target="_blank" rel="noopener noreferrer nofollow">YouTube</a>` : ""}
          ${p.twitch ? `<a class="pf-btn pp-tw" href="${esc(p.twitch)}" target="_blank" rel="noopener noreferrer nofollow">Twitch</a>` : ""}
          ${[["discord", "pp-dc", "Discord"], ["x", "pp-x", "X"], ["instagram", "pp-ig", "Instagram"], ["snapchat", "pp-sc", "Snapchat"]]
            .filter(([k]) => /^https:\/\//.test(p[k] || "")).map(([k, c, n]) => `<a class="pf-btn ${c}" href="${esc(p[k])}" target="_blank" rel="noopener noreferrer nofollow">${n}</a>`).join("")}
        </div>
      </div>
      <div class="pp-stats">
        <div><b>${wr}</b><span>World records</span></div>
        <div><b>${other}</b><span>Other top 10 places</span></div>
        <div><b>${disc}</b><span>${discLabel}</span></div>
      </div>
      <div id="ppFavs"></div>
      <div id="ppStars"></div>
      ${sections.map(([n, list]) => `
        <div class="pf-h"><h2>${esc(n)}</h2><span class="pp-count">${list.length ? esc([list.filter(r => r.place === 1).length + " WR", list.filter(r => r.place > 1).length + " other"].join(" · ")) : ""}</span></div>
        <div class="pf-box pp-names">${list.length ? groups(list) : `<p class="cl-dim">No places on the leaderboards right now.</p>`}</div>`).join("")}`;
    if (typeof HUB_SETTINGS !== "undefined" && HUB_SETTINGS.paintName) HUB_SETTINGS.paintName(el.querySelector(".pf-name"), p.name_color, p.name_color2, p.name_color3);
    const pcBg = P.panelBg(p.panel_color, p.panel_color2, p.panel_color3);   // the player's block color
    el.classList.toggle("pc-on", !!pcBg); if (pcBg) el.style.setProperty("--pc", pcBg); else el.style.removeProperty("--pc");
    adminPictureButton(p);
    adminBgButton(p);
    mountStars(p);
    if (typeof HUB_ACHIEVE !== "undefined") HUB_ACHIEVE.mountBadges(el.querySelector("#ppBadges"), p.names || []);
  }).catch(e => { console.warn(e); el.innerHTML = `<div class="ac-box"><h2>Couldn't load this profile</h2><p>Refresh the page to try again.</p></div>`; });
})();
