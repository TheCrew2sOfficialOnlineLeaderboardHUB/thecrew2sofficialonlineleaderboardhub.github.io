/* Accounts: Sign in with Discord (through Supabase), the account chip in the top bar,
   and the account page (account.html): profile card, settings, sign out, delete account.
   Needs js/account-config.js filled in; until then nothing here shows. */
(function () {
  const cfg = typeof HUB_ACCOUNTS !== "undefined" ? HUB_ACCOUNTS : {};
  const page = document.getElementById("accountPage");
  const adminPage = document.getElementById("adminPage");   // admin.html: claim review
  const esc = s => String(s == null ? "" : s).replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));

  const resetToDefaults = () => { if (typeof HUB_SETTINGS !== "undefined") HUB_SETTINGS.set(HUB_SETTINGS.DEFAULTS, { reload: !page && !document.getElementById("adminPage") }); };
  if (!cfg.url || !cfg.anonKey) {
    resetToDefaults();      // no accounts: everyone sees the defaults (both units, animations on)
    if (page || adminPage) (page || adminPage).innerHTML = `<div class="ac-box"><h2>Accounts are coming soon</h2><p>Sign in with Discord isn't switched on yet.</p></div>`;
    return;
  }

  // Load the Supabase library only on sites with accounts switched on
  if (window.supabase && window.supabase.createClient) setTimeout(start);   // already loaded (page swapped in by js/softnav.js)
  else {
    const lib = document.createElement("script");
    lib.src = "https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2";
    lib.onload = start;
    lib.onerror = () => { if (page) page.innerHTML = `<div class="ac-box"><h2>Couldn't load accounts</h2><p>Check your connection and refresh the page.</p></div>`; };
    document.head.appendChild(lib);
  }

  function start() {
    const sb = window.supabase.createClient(cfg.url, cfg.anonKey, {
      auth: { flowType: "pkce", detectSessionInUrl: true, persistSession: true, autoRefreshToken: true }
    });
    const signIn = () => sb.auth.signInWithOAuth({ provider: "discord",
      options: { redirectTo: location.origin + location.pathname.replace(/[^/]*$/, "") + "account.html" } });

    /* ---------- top bar: Sign in button or the avatar chip ---------- */
    const bar = document.querySelector(".hn-top .wrap");
    // after a page change the old button is carried over (js/softnav.js) so the bar doesn't jump; reuse it
    const slot = (bar && bar.querySelector(".hn-acct")) || document.createElement("div");
    slot.className = "hn-acct";
    if (bar && !slot.parentNode) bar.insertBefore(slot, bar.querySelector(".hn-social") || null);

    let myPicture = null;   // the player's own uploaded picture (replaces the Discord one everywhere)
    let myColors = [null, null, null];   // display name color(s): one, or two / three for a gradient
    let myDisplay = null;   // the display name they set (replaces the Discord name in the top bar and on the account page)
    function who(user) {
      const m = (user && user.user_metadata) || {};
      const c = m.custom_claims || {};
      return {
        name: c.global_name || m.full_name || m.name || m.preferred_username || "Player",
        shown: myDisplay || c.global_name || m.full_name || m.name || m.preferred_username || "Player",
        handle: (m.preferred_username || m.user_name || m.name || "").replace(/#0$/, ""),
        avatar: myPicture || m.avatar_url || m.picture || "",
        discordAvatar: m.avatar_url || m.picture || ""
      };
    }
    const avatarHtml = (u, cls) => u.avatar
      ? `<img class="${cls}" src="${esc(u.avatar)}" alt="" referrerpolicy="no-referrer">`
      : `<i class="${cls}">${esc(u.shown.slice(0, 2).toUpperCase())}</i>`;

    function drawBar(user) {
      drawMenu(user);
      if (!user) { slot.innerHTML = `<button type="button" class="hn-signin"><img src="images/discord.png" alt=""><span>Sign in</span></button>`;
        slot.querySelector("button").onclick = signIn; return; }
      const u = who(user);
      slot.innerHTML = `<a class="hn-me" href="account.html" title="Your account">${avatarHtml(u, "av")}<span>${esc(u.shown)}</span></a>`;
      HUB_SETTINGS.paintName(slot.querySelector(".hn-me span"), ...myColors);
    }

    /* ---------- the gear menu: Sign in, or your avatar + Account ---------- */
    function drawMenu(user) {
      const m = document.querySelector(".drawer-acct");
      if (!m) return;
      if (!user) { m.innerHTML = `<button type="button" class="drawer-signin"><img src="images/discord.png" alt=""><span>SIGN IN</span></button>`;
        m.querySelector("button").onclick = signIn; return; }
      const u = who(user);
      m.innerHTML = `<a class="drawer-me" href="account.html">${avatarHtml(u, "av")}<span>ACCOUNT</span></a>`;
    }

    /* ---------- profile row: created on first sign-in, holds the settings ---------- */
    async function loadProfile(user) {
      const u = who(user);
      let { data, error } = await sb.from("profiles").select("*").eq("id", user.id).maybeSingle();
      if (error) throw error;
      if (!data) {
        ({ data, error } = await sb.from("profiles").insert({ id: user.id, discord_name: u.name, discord_handle: u.handle,
          avatar_url: u.discordAvatar, settings: HUB_SETTINGS.get() }).select().single());
        if (error) throw error;
      } else if (data.discord_name !== u.name || data.avatar_url !== u.discordAvatar || data.discord_handle !== u.handle) {
        sb.from("profiles").update({ discord_name: u.name, discord_handle: u.handle, avatar_url: u.discordAvatar }).eq("id", user.id).then(() => {});
      }
      return data;
    }

    let shownUser;   // id of the account the page was last drawn for (null = signed out)
    async function refresh() {
      const { data: { session } } = await sb.auth.getSession();
      const user = session && session.user;
      shownUser = user ? user.id : null;
      drawBar(user);
      let profile = null;
      if (user) {
        try {
          profile = await loadProfile(user);
          myPicture = profile.avatar_path && typeof HUB_PLAYERS !== "undefined" ? HUB_PLAYERS.pictureUrl(profile.avatar_path) : null;
          myDisplay = profile.display_name || null;
          myColors = [profile.name_color || null, profile.name_color2 || null, profile.name_color3 || null];
          if (myPicture || myDisplay || myColors[0]) drawBar(user);
          HUB_SETTINGS.set(profile.settings || {}, { reload: !page && !adminPage && !refresh.done });   // the account's settings win
        } catch (e) { console.warn("Account not loaded", e); }
      }
      if (!user) resetToDefaults();   // signed out: back to the defaults (both units)
      refresh.done = true;
      if (page) drawPage(user, profile);
      if (user) tileStars();
      if (adminPage && typeof HUB_CLAIMS !== "undefined") HUB_CLAIMS.mountAdmin(adminPage, { sb, user, signIn });
    }
    /* Hover star and heart on event / skill / boss panels: the star adds the race to your personal hit list,
       the heart to your favorites (at most 20), in one click. Removing asks once more, like the community
       managers' trash bin on latest world records. Only for signed-in players; starred / favorite panels keep
       a filled star / heart. */
    function tileStars() { tileMarks(HUB_PLAYERS.LISTS.star); tileMarks(HUB_PLAYERS.LISTS.fav); }
    async function tileMarks(L) {
      const SEL = 'a.race-tile[href*="race.html?race="], a.tile[href*="race.html?race="]';
      const cls = L.kind === "fav" ? "tile-fav" : "tile-star";
      let mine;
      try {
        const { data, error } = await sb.from(L.table).select("race_slug");
        if (error) return;                                  // not switched on in Supabase yet
        mine = new Set((data || []).map(r => r.race_slug));
      } catch (e) { return; }
      const slugOf = a => { try { const q = new URL(a.href).searchParams.get("race"); const r = typeof RACES !== "undefined" && RACES.find(x => x.slug === q || x.oldSlug === q); return r ? r.slug : q; } catch (e) { return null; } };
      const paint = (b, on) => { b.classList.toggle("on", on); b.setAttribute("aria-pressed", on);
        b.title = on ? `In your ${L.title} · click to remove` : `Add to your ${L.title}`; b.setAttribute("aria-label", b.title); };
      const say = (b, text, ms = 3500) => { const sp = b.querySelector("span"); sp.textContent = text; b.classList.add("sure"); clearTimeout(b._t); b._t = setTimeout(() => { b.classList.remove("sure", "full"); sp.textContent = L.undo; }, ms); };
      function decorate() {
        document.querySelectorAll(SEL).forEach(a => {
          if (a.querySelector(":scope > ." + cls)) return;
          const slug = slugOf(a); if (!slug) return;
          if (getComputedStyle(a).position === "static") a.style.position = "relative";
          const b = document.createElement("button");
          b.type = "button"; b.className = cls; b.dataset.nosound = ""; b.innerHTML = L.svg + `<span>${L.undo}</span>`;
          paint(b, mine.has(slug));
          b.addEventListener("pointerdown", e => e.stopPropagation());
          b.addEventListener("click", async e => {
            e.preventDefault(); e.stopPropagation();
            const on = mine.has(slug);
            if (on && !b.classList.contains("sure")) { say(b, L.undo, 4000); return; }
            if (!on && mine.size >= L.max) { b.classList.add("full"); say(b, `${L.max} max`); return; }   // full: say so, nothing saved
            b.classList.remove("sure", "full", "err"); clearTimeout(b._t); b.querySelector("span").textContent = L.undo; b.disabled = true;
            const { data, error } = await sb.rpc(L.toggle, { slug });
            b.disabled = false;
            if (error) { b.classList.add("err"); b.title = "Couldn't save: " + (error.message || "try again"); if (/most you can have/i.test(error.message || "")) { b.classList.add("full"); say(b, `${L.max} max`); } return; }
            if (data) mine.add(slug); else mine.delete(slug);
            document.querySelectorAll(SEL).forEach(x => { const s2 = x.querySelector(":scope > ." + cls); if (s2 && slugOf(x) === slug) paint(s2, !!data); });
            b.classList.add("pop"); setTimeout(() => b.classList.remove("pop"), 300);
          });
          a.appendChild(b);
        });
      }
      decorate();
      // panels are drawn after the sheet loads, so look again for a little while
      let t = 0; const obs = new MutationObserver(() => { if (!t) t = setTimeout(() => { t = 0; decorate(); }, 250); });
      obs.observe(document.body, { childList: true, subtree: true });
      setTimeout(() => obs.disconnect(), 20000);
    }

    // for other scripts: the client, and a way to swap the picture in the top bar after an upload
    window.HUB_ACCOUNT = { sb, setPicture(url, user) { myPicture = url || null; drawBar(user); },
      // after saving a new display name: update the top bar and the name at the top of the account page
      setDisplay(name, user) { myDisplay = name || null; drawBar(user); const h = document.querySelector("#account .pf-name, .pf-card .pf-name"); if (h) { h.textContent = who(user).shown; h.classList.toggle("fancy", /[\u{1D400}-\u{1D7FF}\u{1F100}-\u{1F1FF}\u24B6-\u24E9\uFF21-\uFF5A]/u.test(h.textContent)); } },
      // after saving name colors: the top bar and the name at the top of the account page
      setNameColor(c1, c2, c3, user) { myColors = [c1 || null, c2 || null, c3 || null]; drawBar(user); HUB_SETTINGS.paintName(document.querySelector("#accountPage .pf-name"), ...myColors); } };
    // Supabase reports SIGNED_IN again whenever the tab comes back into view. Only redraw when the account
    // really changed (signed in, signed out, or a different account), so half-written bios, claims and tie
    // requests aren't wiped by switching tabs. Refreshing the page still starts fresh.
    sb.auth.onAuthStateChange((ev, session) => {
      if (ev !== "SIGNED_IN" && ev !== "SIGNED_OUT") return;
      const id = session && session.user ? session.user.id : null;
      if (shownUser !== undefined && id === shownUser) return;
      refresh();
    });
    refresh();

    /* ---------- account page ---------- */
    // "🇺🇸 United States · " under the name (empty when no location is set); claims.js updates it after saving
    const locLine = code => code && typeof HUB_FLAGS !== "undefined" && HUB_FLAGS.name(code) ? `${HUB_FLAGS.html(code)} ${esc(HUB_FLAGS.name(code))} ·` : "";
    window.HUB_LOCLINE = locLine;
    // "Is this you? Claim it" on a leaderboard links here with ?claim=NAME: kept through the Discord sign-in
    const claimWant = new URLSearchParams(location.search).get("claim");
    if (claimWant) try { sessionStorage.setItem("hub-claim", claimWant.slice(0, 40)); } catch (e) {}
    function drawPage(user, profile) {
      if (!user) {
        let pending = ""; try { pending = sessionStorage.getItem("hub-claim") || ""; } catch (e) {}
        page.innerHTML = `<div class="ac-box ac-signin">
          <h2>${pending ? `Sign in to claim ${esc(pending)}` : "Sign in with Discord"}</h2>
          <p>Create your Leaderboard HUB account in one click with your Discord account. No new password, and your settings follow you to every device.</p>
          <button type="button" class="ac-discord"><img src="images/discord.png" alt="">Sign in with Discord</button>
          <p class="ac-small">We only keep your Discord name, avatar, your settings and any leaderboard names you claim. <a href="privacy.html">Privacy</a></p></div>`;
        page.querySelector(".ac-discord").onclick = signIn;
        return;
      }
      const u = who(user);
      const since = new Date((profile && profile.created_at) || user.created_at).toLocaleDateString("en-US", { month: "short", year: "numeric" });
      const s = HUB_SETTINGS.get();
      // favorite discipline / skill: one dropdown, grouped by family (HUB_SETTINGS.FAMILIES)
      const favSelect = kind => {
        const cur = kind === "disc" ? (s.favDisc || (s.fav ? "fam:" + s.fav : "")) : (s.favSkill || "");
        const groups = HUB_SETTINGS.FAMILIES.filter(f => f[kind].length).map(f => `<optgroup label="${f.name}">${
          (kind === "disc" && f.key ? [["fam:" + f.key, f.name + " (whole family)"]] : []).concat(f[kind]).map(([k, n]) => `<option value="${k}"${k === cur ? " selected" : ""}>${n}</option>`).join("")}</optgroup>`).join("");
        return `<label class="rk-sel ac-fav"><select data-fav="${kind}" aria-label="Favorite ${kind === "disc" ? "discipline" : "skill"}"><option value="">None</option>${groups}</select></label>`;
      };
      const seg = (key, opts) => `<div class="pf-seg" data-key="${key}">${opts.map(([v, l]) => `<button type="button" data-v="${v}" class="${s[key] === v ? "on" : ""}">${l}</button>`).join("")}</div>`;
      page.innerHTML = `
        <div class="pf-card">
          <div class="pf-av">${u.avatar ? `<img src="${esc(u.avatar)}" alt="" referrerpolicy="no-referrer">` : esc(u.shown.slice(0, 2).toUpperCase())}</div>
          <div><h1 class="pf-name${/[\u{1D400}-\u{1D7FF}\u{1F100}-\u{1F1FF}\u24B6-\u24E9\uFF21-\uFF5A]/u.test(u.shown) ? " fancy" : ""}">${esc(u.shown)}</h1>
            <div class="pf-sub"><img src="images/discord.png" alt="">${u.handle ? "@" + esc(u.handle) + " · " : ""}Signed in with Discord · <span class="ac-loc">${locLine(profile && profile.location)}</span>Member since ${esc(since)}</div>
            <div class="pf-tags"><span class="pf-tag d">Leaderboard HUB member</span></div>
            <div class="hb-row" id="acBadges" hidden></div></div>
          <div class="pf-btns"><button type="button" class="pf-btn g" data-act="out">Sign out</button></div>
        </div>
        <div class="ac-tabs" role="tablist" aria-label="Account sections">
          <button type="button" role="tab" data-pane="profile">Profile</button><button type="button" role="tab" data-pane="records">Records</button><button type="button" role="tab" data-pane="settings">Settings</button><button type="button" role="tab" data-pane="account">Account</button>
        </div>
        <div class="ac-cols">
          <section>
            <div class="ac-pane" data-pane="profile"><div id="publicBox"></div></div>
            <div class="ac-pane" data-pane="records"><div id="claimsBox"></div>
            <div id="favBox"></div>
            <div id="starBox"></div>
            <div id="hitBox"></div>
            <div id="tiesBox"></div></div>
            <div class="ac-pane" data-pane="settings">
            <div class="pf-h"><h2>Your settings</h2><span class="ac-saved" aria-live="polite"></span></div>
            <div class="pf-box">
              <div class="pf-set"><span>Units<small>Speedtraps and escapes, on leaderboards and panels</small></span>${seg("units", [["both", "Both"], ["imperial", "Imperial"], ["metric", "Metric"]])}</div>
              <div class="ac-unitnote">Imperial: MPH and yards · Metric: KM/H and meters · Both: 447.3 MPH | 719.9 KM/H</div>
              <div class="pf-set"><span>Animations<small>Moving stripes, flag, Live Xtrem lines and video on the homepage, and flowing gradient names</small></span><button type="button" class="pf-tg${s.anim ? " on" : ""}" data-key="anim" aria-pressed="${s.anim}" aria-label="Animations"></button></div>
              <div class="pf-set"><span>Discord alerts<small>Your bot DMs you when someone beats one of your verified records</small></span><button type="button" class="pf-tg${s.alerts !== false ? " on" : ""}" data-key="alerts" aria-pressed="${s.alerts !== false}" aria-label="Discord alerts"></button></div>
              <div class="pf-set"><span>Sound effects<small>Menu sounds when you hover over and open panels</small></span><button type="button" class="pf-tg${s.sfx !== false ? " on" : ""}" data-key="sfx" aria-pressed="${s.sfx !== false}" aria-label="Sound effects"></button></div>
              <div class="pf-set"><span>New record markers<small>NEW RECORD on the panels of records in Latest world records, and a ! on their discipline or skill category</small></span><button type="button" class="pf-tg${s.newMarks !== false ? " on" : ""}" data-key="newMarks" aria-pressed="${s.newMarks !== false}" aria-label="New record markers"></button></div>
              <div class="pf-set"><span>Favorite discipline<small>Shown on your public profile; its family goes first on the homepage</small></span>${favSelect("disc")}</div>
              <div class="pf-set"><span>Favorite skill<small>Shown on your public profile</small></span>${favSelect("skill")}</div>
            </div></div>
          </section>
          <aside class="ac-pane" data-pane="account">
            <div id="adminBox"></div>
            <div class="pf-h"><h2>Your account</h2></div>
            <div class="pf-box ac-info">
              <p>Your account keeps your Discord name, avatar, the settings on this page, your public profile details and the leaderboard names you claim. Nothing is posted to Discord.</p>
              <p><a href="privacy.html">Privacy: what's stored and why</a></p>
              <button type="button" class="ac-delete" data-act="delete">Delete my account</button>
            </div>
          </aside>
        </div>`;

      HUB_SETTINGS.paintName(page.querySelector(".pf-name"), ...myColors);
      // phones: one section at a time (css/mobile.css). Claim links open Records; the last tab is remembered.
      const tabs = page.querySelector(".ac-tabs");
      const showPane = (k, scroll) => {
        page.querySelector(".ac-cols").dataset.show = k;
        tabs.querySelectorAll("button").forEach(b => { b.setAttribute("aria-selected", b.dataset.pane === k); b.classList.toggle("on", b.dataset.pane === k); });
        try { sessionStorage.setItem("hub-ac-tab", k); } catch (e) {}
        if (scroll && tabs.getBoundingClientRect().top < 56) tabs.scrollIntoView({ block: "start" });
      };
      let first = "profile";
      try { first = sessionStorage.getItem("hub-ac-tab") || first; } catch (e) {}
      const want = new URLSearchParams(location.search);
      if (want.get("claim") || location.hash === "#claims") first = "records";
      if (want.get("tab")) first = want.get("tab");
      tabs.addEventListener("click", e => { const b = e.target.closest("button"); if (b) showPane(b.dataset.pane, true); });
      showPane(["profile", "records", "settings", "account"].includes(first) ? first : "profile");

      if (typeof HUB_CLAIMS !== "undefined") {
        HUB_CLAIMS.mountAccount(page.querySelector("#claimsBox"), { sb, user, profile });
        HUB_CLAIMS.adminLink(page.querySelector("#adminBox"), { sb });
        HUB_CLAIMS.mountProfileEdit(page.querySelector("#publicBox"), { sb, user, profile });
        HUB_CLAIMS.tiesLink(page.querySelector("#tiesBox"), { sb });
        if (typeof HUB_ACHIEVE !== "undefined") {
          HUB_ACHIEVE.mountHitList(page.querySelector("#hitBox"), { sb });
          if (HUB_ACHIEVE.mountHitLink) [["fav", "#favBox"], ["star", "#starBox"]].forEach(([k, at]) => {
            const L = HUB_PLAYERS.LISTS[k];
            sb.from(L.table).select("race_slug").then(({ data, error }) => {
              if (!error) HUB_ACHIEVE.mountHitLink(page.querySelector(at), { kind: k, count: (data || []).length, isPublic: HUB_PLAYERS.listPublic(L, profile) });
            });
          });
          sb.from("claims").select("player_name").eq("status", "approved").then(({ data }) =>
            HUB_ACHIEVE.mountBadges(page.querySelector("#acBadges"), (data || []).map(c => c.player_name)));
        }
      }
      const saved = page.querySelector(".ac-saved");
      let timer;
      async function save(next) {
        HUB_SETTINGS.set(next);
        saved.textContent = "Saving…";
        clearTimeout(timer);
        timer = setTimeout(async () => {
          const { error } = await sb.from("profiles").update({ settings: HUB_SETTINGS.get(), updated_at: new Date().toISOString() }).eq("id", user.id);
          saved.textContent = error ? "Couldn't save. Try again." : "Saved";
        }, 400);
      }
      page.querySelectorAll(".pf-seg").forEach(g => g.addEventListener("click", e => {
        const b = e.target.closest("button"); if (!b) return;
        g.querySelectorAll("button").forEach(x => x.classList.toggle("on", x === b));
        save({ ...HUB_SETTINGS.get(), [g.dataset.key]: b.dataset.v });
      }));
      page.querySelectorAll("[data-fav]").forEach(sel => sel.addEventListener("change", () => {
        const v = sel.value, next = { ...HUB_SETTINGS.get() };
        if (sel.dataset.fav === "skill") next.favSkill = v;
        else { const i = HUB_SETTINGS.favInfo(v, "disc"); next.favDisc = v; next.fav = i && i.family.key ? i.family.key : ""; }
        save(next);
      }));
      page.querySelectorAll(".pf-tg").forEach(tg => tg.addEventListener("click", () => {
        const on = !tg.classList.contains("on");
        tg.classList.toggle("on", on); tg.setAttribute("aria-pressed", on);
        save({ ...HUB_SETTINGS.get(), [tg.dataset.key]: on });
      }));
      page.querySelector('[data-act="out"]').onclick = async () => { await sb.auth.signOut(); HUB_SETTINGS.set(HUB_SETTINGS.DEFAULTS); location.reload(); };
      page.querySelector('[data-act="delete"]').onclick = () => openDelete();
      function openDelete() {
        const m = document.createElement("div");
        m.className = "ac-modal";
        m.innerHTML = `<div class="ac-dialog" role="dialog" aria-modal="true" aria-labelledby="acDelTitle">
            <h2 id="acDelTitle">Are you sure?</h2>
            <p>This deletes your Leaderboard HUB account, your profile and all your settings for good. You can sign in again later to make a new account.</p>
            <p class="ac-err" aria-live="polite"></p>
            <div class="ac-actions"><button type="button" class="ac-cancel">Cancel</button><button type="button" class="ac-confirm">Delete my account</button></div>
          </div>`;
        document.body.appendChild(m);
        const close = () => { m.remove(); document.removeEventListener("keydown", key); };
        const key = e => { if (e.key === "Escape") close(); };
        document.addEventListener("keydown", key);
        m.addEventListener("click", e => { if (e.target === m) close(); });
        m.querySelector(".ac-cancel").onclick = close;
        m.querySelector(".ac-cancel").focus();
        m.querySelector(".ac-confirm").onclick = async e => {
          e.target.disabled = true; e.target.textContent = "Deleting…";
          const ok = await deleteAccount();
          if (!ok) { m.querySelector(".ac-err").textContent = "Couldn't delete your account. Try again."; e.target.disabled = false; e.target.textContent = "Delete my account"; }
        };
      }
      async function deleteAccount() {
        // remove uploaded evidence files first (they're stored apart from the database rows)
        try {
          const { data: files } = await sb.storage.from("evidence").list(user.id, { limit: 1000 });
          if (files && files.length) await sb.storage.from("evidence").remove(files.map(f => user.id + "/" + f.name));
          const { data: pics } = await sb.storage.from("avatars").list(user.id, { limit: 100 });
          if (pics && pics.length) await sb.storage.from("avatars").remove(pics.map(f => user.id + "/" + f.name));
        } catch (e) {}
        const { error } = await sb.rpc("delete_my_account");
        if (error) return false;
        await sb.auth.signOut();
        try { localStorage.removeItem("hub-settings"); } catch (e) {}
        location.href = "index.html";
        return true;
      }
    }
  }
})();
