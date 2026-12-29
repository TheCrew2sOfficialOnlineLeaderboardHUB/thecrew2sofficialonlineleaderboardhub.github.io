/* Accounts: Sign in with Discord (through Supabase), the account chip in the top bar,
   and the account page (account.html): profile card, settings, sign out, delete account.
   Needs js/account-config.js filled in; until then nothing here shows. */
(function () {
  const cfg = typeof HUB_ACCOUNTS !== "undefined" ? HUB_ACCOUNTS : {};
  const page = document.getElementById("accountPage");
  const adminPage = document.getElementById("adminPage");   // admin.html: claim review
  const esc = s => String(s == null ? "" : s).replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));

  const resetToDefaults = () => { window.HUB_SAVE_SETTINGS = null; if (typeof HUB_SETTINGS !== "undefined") HUB_SETTINGS.set({ ...HUB_SETTINGS.DEFAULTS, lang: HUB_SETTINGS.get().lang }, { reload: !page && !document.getElementById("adminPage") }); };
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
    const accountUrl = location.origin + location.pathname.replace(/[^/]*$/, "") + "account.html";
    const discordSignIn = () => sb.auth.signInWithOAuth({ provider: "discord", options: { redirectTo: accountUrl } });
    // the top bar's Sign in goes to the account page, which offers Discord or email + password
    const signIn = () => { if (/account\.html$/.test(location.pathname)) { const f = document.querySelector(".ac-signin"); if (f) f.scrollIntoView({ block: "start" }); } else location.href = "account.html"; };

    /* ---------- top bar: Sign in button or the avatar chip ---------- */
    const bar = document.querySelector(".hn-top .wrap");
    // after a page change the old button is carried over (js/softnav.js) so the bar doesn't jump; reuse it
    const slot = (bar && bar.querySelector(".hn-acct")) || document.createElement("div");
    slot.className = "hn-acct";
    if (bar && !slot.parentNode) bar.insertBefore(slot, bar.querySelector(".hn-social") || null);

    let myPicture = null;   // the player's own uploaded picture (replaces the Discord one everywhere)
    let myColors = [null, null, null];   // display name color(s): one, or two / three for a gradient
    let myDisplay = null;   // the display name they set (replaces the Discord name in the top bar and on the account page)
    /* The account's name and picture. Discord accounts (and email accounts that linked Discord later) use the
       Discord identity; email-only accounts use the name picked when signing up. */
    // signed in with Discord, or linked it (the Discord sign-in carries Discord's own details: a provider id or claims)
    const isDiscord = user => {
      if (!user) return false;
      const ids = user.identities || [], am = user.app_metadata || {}, m = user.user_metadata || {};
      if (ids.some(i => i.provider === "discord") || am.provider === "discord" || (am.providers || []).includes("discord")) return true;
      return !ids.some(i => i.provider === "email") && !!(m.provider_id || m.custom_claims || m.preferred_username);
    };
    function who(user) {
      const disc = ((user && user.identities) || []).find(i => i.provider === "discord");
      const m = (disc && disc.identity_data) || (user && user.user_metadata) || {};
      const c = m.custom_claims || {};
      return {
        discord: isDiscord(user),
        email: (user && user.email) || "",
        name: c.global_name || m.full_name || m.name || m.preferred_username || "Player",
        shown: myDisplay || c.global_name || m.full_name || m.name || m.preferred_username || "Player",
        handle: isDiscord(user) ? (m.preferred_username || m.user_name || m.name || "").replace(/#0$/, "") : "",
        avatar: myPicture || m.avatar_url || m.picture || "",
        discordAvatar: m.avatar_url || m.picture || ""
      };
    }
    const avatarHtml = (u, cls) => u.avatar
      ? `<img class="${cls}" src="${esc(u.avatar)}" alt="" referrerpolicy="no-referrer">`
      : `<i class="${cls}">${esc(u.shown.slice(0, 2).toUpperCase())}</i>`;

    function drawBar(user) {
      drawMenu(user);
      if (!user) { slot.innerHTML = `<button type="button" class="hn-signin"><svg class="hn-si-ic" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="8" r="4.2"/><path d="M3.8 21c.9-4.3 4.2-6.6 8.2-6.6s7.3 2.3 8.2 6.6"/></svg><span>Sign in</span></button>`;
        slot.querySelector("button").onclick = signIn; return; }
      const u = who(user);
      slot.innerHTML = `<a class="hn-me" href="account.html" title="Your account">${avatarHtml(u, "av")}<span>${esc(u.shown)}</span></a>`;
      HUB_SETTINGS.paintName(slot.querySelector(".hn-me span"), ...myColors);
    }

    /* ---------- the gear menu: Sign in, or your avatar + Account ---------- */
    function drawMenu(user) {
      const m = document.querySelector(".drawer-acct");
      if (!m) return;
      if (!user) { m.innerHTML = `<button type="button" class="drawer-signin"><svg class="hn-si-ic" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="8" r="4.2"/><path d="M3.8 21c.9-4.3 4.2-6.6 8.2-6.6s7.3 2.3 8.2 6.6"/></svg><span>SIGN IN</span></button>`;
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
        // email accounts: the name picked at sign-up is also their display name, so it stays if they link Discord later
        ({ data, error } = await sb.from("profiles").insert({ id: user.id, discord_name: u.name, discord_handle: u.handle,
          avatar_url: u.discordAvatar, settings: HUB_SETTINGS.get(), ...(u.discord ? {} : { display_name: u.name }) }).select().single());
        if (error) throw error;
      } else if (data.discord_name !== u.name || data.discord_handle !== u.handle) {
        sb.from("profiles").update({ discord_name: u.name, discord_handle: u.handle }).eq("id", user.id).then(() => {});
      }
      // the Discord picture: taken from a fresh Discord sign-in only. An older sign-in still carries the picture from
      // back then, and the record checker keeps the saved one up to date with Discord in between.
      const fresh = user.last_sign_in_at && Date.now() - new Date(user.last_sign_in_at) < 10 * 60000;
      if (data && fresh && u.discordAvatar && data.avatar_url !== u.discordAvatar) {
        data.avatar_url = u.discordAvatar;
        sb.from("profiles").update({ avatar_url: u.discordAvatar }).eq("id", user.id).then(() => {});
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
          const accountSet = { ...(profile.settings || {}) }, localLang = HUB_SETTINGS.get().lang;
          window.HUB_SAVE_SETTINGS = () => sb.from("profiles").update({ settings: HUB_SETTINGS.get(), updated_at: new Date().toISOString() }).eq("id", user.id);
          const keepLang = !accountSet.lang && localLang;   // picked a language before this account had one: keep it
          if (keepLang) accountSet.lang = localLang;
          HUB_SETTINGS.set(accountSet, { reload: !page && !adminPage && !refresh.done });   // the account's settings win
          if (keepLang) window.HUB_SAVE_SETTINGS();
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
    let recovering = false;   // opened the "set a new password" link from the email
    sb.auth.onAuthStateChange((ev, session) => {
      if (ev === "PASSWORD_RECOVERY") { recovering = true; shownUser = undefined; refresh(); return; }
      if (ev === "USER_UPDATED") return;
      if (ev !== "SIGNED_IN" && ev !== "SIGNED_OUT") return;
      const id = session && session.user ? session.user.id : null;
      if (shownUser !== undefined && id === shownUser) return;
      refresh();
    });
    refresh();

    /* ---------- email + password ---------- */
    const emailOk = e => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e);
    const authMsg = (error, fallback) => {
      const m = String((error && error.message) || "");
      if (/invalid login credentials/i.test(m)) return "That email and password don't match an account.";
      if (/email not confirmed/i.test(m)) return "Confirm your email first: open the link we sent you (check spam too).";
      if (/already registered|already been registered|exists/i.test(m)) return "There's already an account with that email. Sign in instead, or reset the password.";
      if (/password.*(short|least|weak)|weak.*password/i.test(m)) return "Pick a stronger password: at least 8 characters.";
      if (/rate limit|too many|security purposes/i.test(m)) return "Too many tries. Wait a minute and try again.";
      if (/provider is not enabled|signups not allowed|email.*disabled/i.test(m)) return "Email sign-in isn't switched on yet.";
      if (/manual linking|linking.*disabled/i.test(m)) return "Linking Discord isn't switched on yet.";
      return fallback;
    };
    function wireEmailForm(box) {
      const f = box.querySelector(".ac-email"), msg = f.querySelector(".ac-msg"), go = f.querySelector('[type="submit"]');
      let mode = "in";
      box.querySelectorAll(".ac-mode button").forEach(b => b.onclick = () => {
        mode = b.dataset.m;
        box.querySelectorAll(".ac-mode button").forEach(x => { x.classList.toggle("on", x === b); x.setAttribute("aria-pressed", x === b); });
        f.querySelectorAll(".ac-up").forEach(l => { l.hidden = mode !== "up"; });
        f.elements.password.autocomplete = mode === "up" ? "new-password" : "current-password";
        go.textContent = mode === "up" ? "Create account" : "Sign in";
        f.querySelector(".ac-forgot").hidden = mode === "up";
        msg.textContent = "";
      });
      f.addEventListener("submit", async e => {
        e.preventDefault();
        const email = f.elements.email.value.trim(), pw = f.elements.password.value, name = f.elements.name.value.trim();
        if (!emailOk(email)) { msg.textContent = "Enter your email address."; f.elements.email.focus(); return; }
        if (pw.length < 8) { msg.textContent = "Passwords are at least 8 characters."; f.elements.password.focus(); return; }
        if (mode === "up") {
          if (name.length < 2) { msg.textContent = "Pick a name (2 to 32 characters)."; f.elements.name.focus(); return; }
          if (pw !== f.elements.password2.value) { msg.textContent = "The two passwords don't match."; f.elements.password2.focus(); return; }
        }
        go.disabled = true; msg.textContent = mode === "up" ? "Creating your account…" : "Signing in…";
        if (mode === "in") {
          const { error } = await sb.auth.signInWithPassword({ email, password: pw });
          go.disabled = false;
          if (error) msg.textContent = authMsg(error, "Couldn't sign in. Try again.");
          return;   // signed in: the page redraws by itself
        }
        const { data, error } = await sb.auth.signUp({ email, password: pw, options: { data: { name, full_name: name }, emailRedirectTo: accountUrl } });
        go.disabled = false;
        if (error) { msg.textContent = authMsg(error, "Couldn't create the account. Try again."); return; }
        if (data && data.session) return;   // no email check needed: signed in already
        f.innerHTML = `<p class="ac-sent"><b>Check your email.</b> We sent a link to ${esc(email)}. Open it to finish creating your account (check spam too). The link brings you back here, signed in.</p>`;
      });
      f.querySelector(".ac-forgot").onclick = async () => {
        const email = f.elements.email.value.trim();
        if (!emailOk(email)) { msg.textContent = "Type your email above first, then click Forgot your password."; f.elements.email.focus(); return; }
        msg.textContent = "Sending…";
        const { error } = await sb.auth.resetPasswordForEmail(email, { redirectTo: accountUrl + "?reset=1" });
        msg.textContent = error ? authMsg(error, "Couldn't send the email. Try again.") : `If an account uses ${email}, a link to set a new password is on its way (check spam too).`;
      };
    }

    // Account tab: how you sign in. Email accounts can link Discord and change their password;
    // Discord accounts see that they're linked.
    function wireLogin(box, user, u) {
      if (!box) return;
      const hasEmail = (user.identities || []).some(i => i.provider === "email");
      box.innerHTML = `
        <div class="ac-login-row"><img src="images/discord.png" alt=""><span><b>Discord</b><small>${u.discord ? `Linked${u.handle ? " as @" + esc(u.handle) : ""}` : "Not linked"}</small></span>
          ${u.discord ? "" : `<button type="button" class="pf-btn ac-link-discord">Link Discord</button>`}</div>
        ${hasEmail ? `<div class="ac-login-row"><i aria-hidden="true">@</i><span><b>Email and password</b><small>${esc(u.email)}</small></span></div>
        <form class="cl-form ac-pw" novalidate>
          <label><span>New password</span><input name="pw" type="password" autocomplete="new-password" placeholder="At least 8 characters"></label>
          <label><span>New password again</span><input name="pw2" type="password" autocomplete="new-password"></label>
          <div class="cl-row"><button type="submit" class="pf-btn">Change password</button><span class="cl-msg" aria-live="polite"></span></div>
        </form>` : ""}
        <p class="ac-login-msg cl-msg" aria-live="polite"></p>`;
      const out = box.querySelector(".ac-login-msg");
      const link = box.querySelector(".ac-link-discord");
      if (link) link.onclick = async () => {
        link.disabled = true; out.textContent = "Opening Discord…";
        const { error } = await sb.auth.linkIdentity({ provider: "discord", options: { redirectTo: accountUrl + "?tab=settings" } });
        if (error) { link.disabled = false; out.textContent = authMsg(error, "Couldn't link Discord. Try again."); }
      };
      const pf = box.querySelector(".ac-pw");
      if (pf) pf.addEventListener("submit", async e => {
        e.preventDefault();
        const m = pf.querySelector(".cl-msg"), a = pf.elements.pw.value, b = pf.elements.pw2.value;
        if (a.length < 8) { m.textContent = "At least 8 characters."; return; }
        if (a !== b) { m.textContent = "The two passwords don't match."; return; }
        m.textContent = "Saving…";
        const { error } = await sb.auth.updateUser({ password: a });
        m.textContent = error ? authMsg(error, /different|same/i.test(error.message || "") ? "That's your current password. Pick a new one." : "Couldn't change it. Try again.") : "Password changed ✓";
        if (!error) pf.reset();
      });
    }

    // Opened the link from a "forgot your password" email: set the new password first
    function newPasswordBox(user) {
      const box = document.createElement("div");
      box.className = "ac-box ac-reset";
      box.innerHTML = `<h2>Set a new password</h2><p>You opened a password reset link. Pick a new password for ${esc(user.email || "your account")}.</p>
        <form class="cl-form" novalidate>
          <label><span>New password</span><input name="pw" type="password" autocomplete="new-password" placeholder="At least 8 characters"></label>
          <label><span>New password again</span><input name="pw2" type="password" autocomplete="new-password"></label>
          <div class="cl-row"><button type="submit" class="pf-btn">Save new password</button><span class="cl-msg" aria-live="polite"></span></div>
        </form>`;
      page.prepend(box);
      box.scrollIntoView({ block: "start" });
      box.querySelector("input").focus();
      const f = box.querySelector("form"), m = f.querySelector(".cl-msg");
      f.addEventListener("submit", async e => {
        e.preventDefault();
        const a = f.elements.pw.value, b = f.elements.pw2.value;
        if (a.length < 8) { m.textContent = "At least 8 characters."; return; }
        if (a !== b) { m.textContent = "The two passwords don't match."; return; }
        m.textContent = "Saving…";
        const { error } = await sb.auth.updateUser({ password: a });
        if (error) { m.textContent = authMsg(error, "Couldn't save it. Try again."); return; }
        recovering = false;
        try { history.replaceState(history.state, "", "account.html"); } catch (err) {}
        box.innerHTML = `<h2>Password changed ✓</h2><p>You're signed in. Next time, sign in with your email and the new password.</p>`;
      });
    }

    /* ---------- account page ---------- */
    // "🇺🇸 United States · " under the name (empty when no location is set); claims.js updates it after saving
    const locLine = code => code && typeof HUB_FLAGS !== "undefined" && HUB_FLAGS.name(code) ? `${HUB_FLAGS.html(code)} ${esc(HUB_FLAGS.name(code))}` : "";
    window.HUB_LOCLINE = locLine;
    // "Is this you? Claim it" on a leaderboard links here with ?claim=NAME: kept through the Discord sign-in
    const claimWant = new URLSearchParams(location.search).get("claim");
    if (claimWant) try { sessionStorage.setItem("hub-claim", claimWant.slice(0, 40)); } catch (e) {}
    function drawPage(user, profile) {
      if (!user) {
        let pending = ""; try { pending = sessionStorage.getItem("hub-claim") || ""; } catch (e) {}
        page.innerHTML = `<div class="ac-box ac-signin">
          <h2>${pending ? `Sign in to claim ${esc(pending)}` : "Sign in"}</h2>
          <p>Sign in with Discord in one click, or use an email and password if you'd rather not link Discord. Either way your settings follow you to every device.</p>
          <button type="button" class="ac-discord"><img src="images/discord.png" alt="">Sign in with Discord</button>
          <div class="ac-or"><span>or use your email</span></div>
          <div class="ac-mode" role="group" aria-label="Email sign-in"><button type="button" data-m="in" class="on" aria-pressed="true">Sign in</button><button type="button" data-m="up" aria-pressed="false">Create an account</button></div>
          <form class="cl-form ac-email" autocomplete="on" novalidate>
            <label class="ac-up" hidden><span>Name</span><input name="name" maxlength="32" autocomplete="nickname" placeholder="The name people see, like EMCDUD"></label>
            <label><span>Email</span><input name="email" type="email" autocomplete="email" placeholder="you@example.com"></label>
            <label><span>Password</span><input name="password" type="password" autocomplete="current-password" placeholder="At least 8 characters"></label>
            <label class="ac-up" hidden><span>Password again</span><input name="password2" type="password" autocomplete="new-password"></label>
            <div class="cl-row"><button type="submit" class="pf-btn">Sign in</button><button type="button" class="ac-forgot">Forgot your password?</button></div>
            <p class="ac-msg" aria-live="polite"></p>
          </form>
          <p class="ac-small">We keep your name, avatar or picture, your email (for signing in only), your settings and any leaderboard names you claim. Email accounts can link Discord later for record alerts. <a href="privacy.html">Privacy</a></p></div>`;
        page.querySelector(".ac-discord").onclick = discordSignIn;
        wireEmailForm(page.querySelector(".ac-signin"));
        return;
      }
      const u = who(user);
      const since = new Date((profile && profile.created_at) || user.created_at).toLocaleDateString(typeof HUB_I18N !== "undefined" ? HUB_I18N.lang : "en-US", { month: "short", year: "numeric" });
      const s = HUB_SETTINGS.get();
      // favorite discipline / skill: one dropdown, grouped by family (HUB_SETTINGS.FAMILIES)
      const favSelect = kind => {
        const cur = kind === "disc" ? (s.favDisc || (s.fav ? "fam:" + s.fav : "")) : (s.favSkill || "");
        const groups = HUB_SETTINGS.FAMILIES.filter(f => f[kind].length).map(f => `<optgroup label="${f.name}">${
          (kind === "disc" && f.key ? [["fam:" + f.key, f.name + " (whole family)"]] : []).concat(f[kind]).map(([k, n]) => `<option value="${k}"${k === cur ? " selected" : ""}>${n}</option>`).join("")}</optgroup>`).join("");
        return `<label class="rk-sel ac-fav"><select data-fav="${kind}" aria-label="Favorite ${kind === "disc" ? "discipline" : "skill"}"><option value="">None</option>${groups}</select></label>`;
      };
      const langSelect = () => typeof HUB_I18N === "undefined" ? "" : `<label class="rk-sel ac-fav" data-no-i18n><select data-lang aria-label="Language">${
        HUB_I18N.LANGS.map(([c, n]) => `<option value="${c}"${c === HUB_I18N.lang ? " selected" : ""}>${n}</option>`).join("")}</select></label>`;
      const seg = (key, opts) => `<div class="pf-seg" data-key="${key}">${opts.map(([v, l]) => `<button type="button" data-v="${v}" class="${s[key] === v ? "on" : ""}">${l}</button>`).join("")}</div>`;
      page.innerHTML = `
        <div class="pf-card">
          <div class="pf-av">${u.avatar ? `<img src="${esc(u.avatar)}" alt="" referrerpolicy="no-referrer">` : esc(u.shown.slice(0, 2).toUpperCase())}</div>
          <div><h1 class="pf-name${/[\u{1D400}-\u{1D7FF}\u{1F100}-\u{1F1FF}\u24B6-\u24E9\uFF21-\uFF5A]/u.test(u.shown) ? " fancy" : ""}">${esc(u.shown)}</h1>
            <div class="pf-sub">${u.discord ? `<span class="pf-dc"><img src="images/discord.png" alt="">${u.handle ? "@" + esc(u.handle) : "Discord"}</span>` : ""}<span class="ac-loc">${locLine(profile && profile.location)}</span><span>Member since ${esc(since)}</span></div>
            <div class="pf-tags"><span class="pf-tag d">Leaderboard HUB member</span></div>
            <div class="hb-row" id="acBadges" hidden></div></div>
          <div class="pf-btns"><button type="button" class="pf-btn g" data-act="out">Sign out</button></div>
        </div>
        <div class="ac-tabs" role="tablist" aria-label="Account sections">
          <button type="button" role="tab" data-pane="profile"><span class="ac-tl">Customize Profile</span><span class="ac-ts">Profile</span></button><button type="button" role="tab" data-pane="personal"><span class="ac-tl">Personalization</span><span class="ac-ts">Personal</span></button><button type="button" role="tab" data-pane="records"><span class="ac-tl">Record Info</span><span class="ac-ts">Records</span></button><button type="button" role="tab" data-pane="settings">Settings</button>
        </div>
        <div class="ac-cols">
          <section>
            <div class="ac-pane" data-pane="profile"><div id="publicBox"></div></div>
            <div class="ac-pane" data-pane="personal"><div id="claimsBox"></div>
            <div id="favBox"></div>
            <div id="starBox"></div></div>
            <div class="ac-pane" data-pane="records"><div id="tiesBox"></div>
            <div id="hitBox"></div></div>
            <div class="ac-pane ac-setpane" data-pane="settings"><div>
            <div class="pf-h"><h2>Your settings</h2><span class="ac-saved" aria-live="polite"></span></div>
            <div class="pf-box">
              <div class="pf-set"><span>Language<small>The website and your Discord alerts</small></span>${langSelect()}</div>
              <div class="pf-set"><span>Units<small>Speedtraps and escapes</small></span>${seg("units", [["both", "Both"], ["imperial", "Imperial"], ["metric", "Metric"]])}</div>
              <div class="ac-unitnote">Imperial: MPH, yards &nbsp; Metric: KM/H, meters</div>
              <div class="pf-set"><span>Ranking<small>How tied places are numbered</small></span>${seg("ranking", [["dense", "Dense"], ["standard", "Standard"]])}</div>
              <div class="ac-unitnote">Dense: 1, 1, 1, 2, 3 &nbsp; Standard: 1, 1, 1, 4, 5</div>
              <div class="pf-set"><span>Animations<small>Moving backgrounds and names</small></span><button type="button" class="pf-tg${s.anim ? " on" : ""}" data-key="anim" aria-pressed="${s.anim}" aria-label="Animations"></button></div>
              <div class="pf-set"><span>Discord alerts<small>${u.discord ? "DM when someone beats your record" : "Our Discord bot DMs you when someone beats one of your verified records. Link Discord under Signing in, on this tab, to get them."}</small></span><button type="button" class="pf-tg${s.alerts !== false ? " on" : ""}" data-key="alerts" aria-pressed="${s.alerts !== false}" aria-label="Discord alerts"></button></div>
              <div class="pf-set"><span>Sound effects<small>Menu sounds</small></span><button type="button" class="pf-tg${s.sfx !== false ? " on" : ""}" data-key="sfx" aria-pressed="${s.sfx !== false}" aria-label="Sound effects"></button></div>
              <div class="pf-set"><span>New record markers<small>Flags records set since your last visit</small></span><button type="button" class="pf-tg${s.newMarks !== false ? " on" : ""}" data-key="newMarks" aria-pressed="${s.newMarks !== false}" aria-label="New record markers"></button></div>
              <div class="pf-set"><span>Favorite discipline<small>Shown on your profile</small></span>${favSelect("disc")}</div>
              <div class="pf-set"><span>Favorite skill<small>Shown on your profile</small></span>${favSelect("skill")}</div>
            </div></div>
          <aside>
            <div id="adminBox"></div>
            <div class="pf-h"><h2>Signing in</h2></div>
            <div class="pf-box ac-login" id="acLogin"></div>
            <div class="pf-h"><h2>Your account</h2></div>
            <div class="pf-box ac-info">
              <p>Nothing gets posted to Discord.</p>
              <p><a href="privacy.html">Privacy: what's stored and why</a></p>
              <button type="button" class="ac-delete" data-act="delete">Delete my account</button>
            </div>
          </aside></div>
          </section>
        </div>`;

      HUB_SETTINGS.paintName(page.querySelector(".pf-name"), ...myColors);
      wireLogin(page.querySelector("#acLogin"), user, u);
      if (recovering || new URLSearchParams(location.search).get("reset")) newPasswordBox(user);
      // one section at a time, picked from the tabs. Claim links open Personalization; the last tab is remembered.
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
      if (want.get("tab")) first = want.get("tab");
      if (want.get("claim") || location.hash === "#claims") first = "personal";
      if (first === "account") first = "settings";   // signing in and account details now sit under Settings
      tabs.addEventListener("click", e => { const b = e.target.closest("button"); if (b) showPane(b.dataset.pane, true); });
      showPane(["profile", "personal", "records", "settings"].includes(first) ? first : "profile");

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
      const langSel = page.querySelector("[data-lang]");
      if (langSel) langSel.addEventListener("change", async () => {
        HUB_SETTINGS.set({ ...HUB_SETTINGS.get(), lang: langSel.value });
        saved.textContent = "Saving…";
        try { await window.HUB_SAVE_SETTINGS(); } catch (e) {}
        location.reload();
      });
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
      page.querySelector('[data-act="out"]').onclick = async () => { await sb.auth.signOut(); HUB_SETTINGS.set({ ...HUB_SETTINGS.DEFAULTS, lang: HUB_SETTINGS.get().lang }); location.reload(); };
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
