/* Claiming leaderboard names.
   - Account page: a player claims their in-game name (it starts as Pending) and sees the answer.
   - Admin page (admin.html): the site admin approves or rejects claims.
   Approving is only possible for accounts in the admins table; the database enforces it. */
const HUB_CLAIMS = (function () {
  const esc = s => String(s == null ? "" : s).replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const P = HUB_PLAYERS;
  const day = d => d ? new Date(d).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" }) : "";
  const STATUS = { pending: "Pending", approved: "Verified", rejected: "Rejected" };
  const plural = (n, one, many) => n + " " + (n === 1 ? one : many);

  /* "12 world records · 3 other places" */
  function summary(recs) {
    const wr = recs.filter(r => r.place === 1).length, other = recs.length - wr;
    const parts = [];
    if (wr) parts.push(plural(wr, "world record", "world records"));
    if (other) parts.push(plural(other, "other place", "other places"));
    return parts.join(" · ");
  }
  /* Small chips linking to each race page */
  function chips(recs, max) {
    const label = r => {
      const D = r.race && typeof DISCIPLINES !== "undefined" ? DISCIPLINES[r.race.discipline] : null;
      return (r.race ? (r.race.sheetEvent || r.race.name) : r.event) + (D ? " · " + (D.boss ? "Boss" : D.section.replace(/s$/, "")) : "") + (r.place > 1 ? ` (#${r.place})` : "") + (r.tie ? " (tie)" : "");
    };
    const one = r => r.race
      ? `<a class="cl-chip${r.place === 1 ? " wr" : ""}" href="race.html?race=${encodeURIComponent(r.race.slug)}">${esc(label(r))}</a>`
      : `<span class="cl-chip${r.place === 1 ? " wr" : ""}">${esc(label(r))}</span>`;
    const shown = recs.slice(0, max).map(one).join("");
    const rest = recs.slice(max);
    return `<div class="cl-chips">${shown}${rest.length ? `<button type="button" class="cl-more" data-more>+${rest.length} more</button><span class="cl-rest" hidden>${rest.map(one).join("")}</span>` : ""}</div>`;
  }
  function wireMore(root) {
    root.querySelectorAll("[data-more]").forEach(b => b.onclick = () => { b.nextElementSibling.hidden = false; b.remove(); });
  }
  function proofHtml(p) {
    if (!p) return `<span class="cl-dim">No proof given</span>`;
    return /^https?:\/\/\S+$/i.test(p.trim())
      ? `<a href="${esc(p.trim())}" target="_blank" rel="noopener noreferrer nofollow">${esc(p.trim())}</a>`
      : esc(p);
  }
  function friendly(error) {
    const m = (error && error.message) || "";
    if (error && error.code === "23505") return "You've already claimed this name.";
    if (/claims_name_key_filled/.test(m)) return "That name needs letters or numbers in it.";
    if (/already|Too many|Admins only|not found|linked|waiting/i.test(m)) return m;
    return "Something went wrong. Try again.";
  }

  /* ================= Account page ================= */
  function mountAccount(el, { sb, user, profile }) {
    let main = (profile && profile.main_name) || null;
    el.innerHTML = `
      <div class="pf-h"><h2>Leaderboard names</h2></div>
      <div class="pf-box cl-box">
        <p class="cl-intro">Claim your in-game name to get your Discord avatar and a <b class="cl-tick">✓</b> next to it on every leaderboard. Each claim is checked by hand before it goes live. An account can have up to 2 names, like a main and an alt.</p>
        <div class="cl-list"><p class="cl-dim">Loading your names…</p></div>
        <p class="cl-cap" hidden>You've reached the limit of 2 leaderboard names. Remove one to claim a different name.</p>
        <form class="cl-form" autocomplete="off" novalidate>
          <label><span>Your name on the leaderboards</span>
            <input name="name" list="clNames" maxlength="40" placeholder="Start typing your in-game name" required></label>
          <datalist id="clNames"></datalist>
          <p class="cl-hint" aria-live="polite"></p>
          <label><span>Proof <small>optional</small></span>
            <input name="proof" maxlength="500" placeholder="A link to one of your runs or a screenshot, or a short note"></label>
          <div class="cl-row"><button type="submit" class="pf-btn">Send claim</button><span class="cl-msg" aria-live="polite"></span></div>
        </form>
      </div>`;
    const list = el.querySelector(".cl-list"), form = el.querySelector(".cl-form");
    const input = form.elements.name, hint = el.querySelector(".cl-hint"), msg = el.querySelector(".cl-msg");
    let known = null, linked = new Map(), mine = [];

    P.names().then(n => {
      known = new Map(n.map(x => [x.key, x]));
      el.querySelector("#clNames").innerHTML = n.map(x => `<option value="${esc(x.name)}">`).join("");
      check();
    }).catch(() => { known = null; });
    P.linked().then(m => { linked = m; check(); });

    function check() {
      const k = P.key(input.value);
      hint.className = "cl-hint";
      if (!k) { hint.textContent = ""; return true; }
      if (mine.some(c => c.name_key === k && c.status !== "rejected")) { hint.textContent = "You've already claimed this name."; hint.classList.add("bad"); return false; }
      const l = linked.get(k);
      if (l) { hint.textContent = "This name is already linked to another account. If it's yours, ask in the Discord server."; hint.classList.add("bad"); return false; }
      if (known && known.size) {
        const x = known.get(k);
        if (!x) { hint.textContent = "This name isn't on any leaderboard right now. Check the spelling."; hint.classList.add("bad"); return false; }
        hint.textContent = "Found on the leaderboards: " + [x.wr ? plural(x.wr, "world record", "world records") : "", x.count - x.wr ? plural(x.count - x.wr, "other place", "other places") : ""].filter(Boolean).join(" · ");
        hint.classList.add("good");
      } else hint.textContent = "";
      return true;
    }
    input.addEventListener("input", check);

    form.addEventListener("submit", async e => {
      e.preventDefault();
      msg.textContent = "";
      const name = input.value.trim(), proof = form.elements.proof.value.trim();
      if (!P.key(name)) { hint.textContent = "Type your in-game name first."; hint.className = "cl-hint bad"; return; }
      if (!check()) return;
      const exact = known && known.get(P.key(name));
      const btn = form.querySelector("button"); btn.disabled = true; msg.textContent = "Sending…";
      const { error } = await sb.from("claims").insert({ user_id: user.id, player_name: exact ? exact.name : name, proof: proof || null });
      btn.disabled = false;
      if (error) { msg.textContent = friendly(error); return; }
      msg.textContent = "Sent. You'll see the answer here.";
      form.reset(); hint.textContent = "";
      load();
    });

    async function load() {
      const { data, error } = await sb.from("claims").select("*").order("created_at", { ascending: false });
      if (error) { list.innerHTML = `<p class="cl-dim">Couldn't load your names. Refresh the page to try again.</p>`; return; }
      mine = data || [];
      // tags on the profile card
      const tags = document.querySelector(".pf-tags");
      if (tags && mine.some(c => c.status === "approved") && !tags.querySelector(".v")) tags.insertAdjacentHTML("afterbegin", `<span class="pf-tag v">✓ Verified player</span>`);
      const full = mine.filter(c => c.status !== "rejected").length >= 2;   // cap: 2 names per account
      form.hidden = full; el.querySelector(".cl-cap").hidden = !full;
      if (!mine.length) { list.innerHTML = `<p class="cl-dim">You haven't claimed a name yet.</p>`; return; }
      // Main name: shown first on the public profile. Default = the first name that was verified.
      const approved = mine.filter(c => c.status === "approved").sort((a, b) => new Date(a.decided_at) - new Date(b.decided_at));
      const mainKey = approved.some(c => c.name_key === main) ? main : (approved[0] && approved[0].name_key);
      const rank = c => c.status === "approved" ? (c.name_key === mainKey ? 0 : 1) : c.status === "pending" ? 2 : 3;
      mine.sort((a, b) => rank(a) - rank(b));
      const recs = await Promise.all(mine.map(c => P.recordsFor(c.name_key).catch(() => [])));
      list.innerHTML = mine.map((c, i) => `
        <div class="cl-item s-${c.status}" data-id="${c.id}">
          <div class="cl-top"><b class="cl-name">${esc(c.player_name)}</b><span class="cl-st">${STATUS[c.status]}</span>
            ${c.status === "approved" && approved.length > 1 ? (c.name_key === mainKey ? `<span class="cl-main">★ Main name</span>` : `<button type="button" class="cl-makemain" data-key="${esc(c.name_key)}">Make main</button>`) : ""}
            <button type="button" class="cl-remove">${c.status === "approved" ? "Unlink" : c.status === "pending" ? "Cancel claim" : "Remove"}</button></div>
          <div class="cl-meta">${c.status === "pending" ? "Sent " + day(c.created_at) + " · waiting to be checked"
            : c.status === "approved" ? "Verified " + day(c.decided_at) + (recs[i].length ? " · " + summary(recs[i]) : "")
            : "Rejected " + day(c.decided_at)}</div>
          ${c.admin_note ? `<div class="cl-note">${c.status === "rejected" ? "Reason: " : "Note: "}${esc(c.admin_note)}</div>` : ""}
          ${c.status === "approved" && recs[i].length ? chips(recs[i], 12) : ""}
        </div>`).join("");
      wireMore(list);
      list.querySelectorAll(".cl-makemain").forEach(b => b.onclick = async () => {
        b.disabled = true; b.textContent = "Saving…";
        const { error } = await sb.from("profiles").update({ main_name: b.dataset.key, updated_at: new Date().toISOString() }).eq("id", user.id);
        if (error) { b.disabled = false; b.textContent = "Couldn't save"; return; }
        main = b.dataset.key; P.forget(); load();
      });
      list.querySelectorAll(".cl-remove").forEach(b => b.onclick = async () => {
        if (!b.dataset.sure) { b.dataset.sure = "1"; b.textContent = "Click again to confirm"; b.classList.add("sure"); return; }
        b.disabled = true;
        const { error } = await sb.from("claims").delete().eq("id", b.closest(".cl-item").dataset.id);
        if (error) { b.textContent = "Couldn't remove"; return; }
        P.forget(); P.linked().then(m => { linked = m; });
        load();
      });
      check();
    }
    load();
  }

  /* Admin link on the account page (only shown to admins) */
  async function adminLink(el, { sb }) {
    const { data: isAdmin } = await sb.rpc("is_admin");
    if (!isAdmin) return;
    const tags = document.querySelector(".pf-tags");
    if (tags && !tags.querySelector(".a")) tags.insertAdjacentHTML("beforeend", `<span class="pf-tag a">Admin</span>`);
    const [c, t] = await Promise.all([sb.rpc("admin_claims"), sb.rpc("admin_ties")]);
    const n = list => (list.data || []).filter(x => x.status === "pending").length;
    const box = (href, title, k, one, many) => `<a class="cl-admin" href="${href}"><b>${title}</b><span>${k ? plural(k, one, many) : "None waiting"}</span></a>`;
    el.innerHTML = box("admin.html", "Review claims", n(c), "claim waiting", "claims waiting")
      + (t.error ? "" : box("ties.html", "Review ties", n(t), "tie waiting", "ties waiting"));
  }

  /* ================= Review pages (admin.html = names, ties.html = tied records) ================= */
  const KINDS = {
    claims: {
      title: "Claim review", list: "admin_claims", decide: "decide_claim", idArg: "claim_id", other: ["ties.html", "Tie review"],
      async prepare(rows) { const recs = await Promise.all(rows.map(c => P.recordsFor(c.name_key).catch(() => []))); rows.forEach((c, i) => { c.recs = recs[i]; }); },
      conflict: (c, rows) => {
        if (c.status === "approved") return null;
        const owner = rows.find(x => x.name_key === c.name_key && x.status === "approved");
        if (owner) return `Already linked to ${esc(owner.discord_name || "another account")}. Unlink that one first.`;
        if (rows.filter(x => x.user_id === c.user_id && x.status === "approved").length >= 2) return "This account already has 2 verified names, the most allowed.";
        return null;
      },
      body: (c, other) => `
        <div class="cl-claim">Claims <b>${esc(c.player_name)}</b></div>
        ${c.recs.length ? `<div class="cl-meta">${summary(c.recs)}</div>${chips(c.recs, 8)}` : `<div class="cl-warn">Not found on the leaderboards right now.</div>`}
        ${other ? `<div class="cl-warn">${other}</div>` : ""}`
    },
    ties: {
      title: "Tie review", list: "admin_ties", decide: "decide_tie", idArg: "tie_id", other: ["admin.html", "Claim review"],
      async prepare(rows) {
        const open = new Set((await P.openTies().catch(() => [])).map(e => e.race.slug));
        rows.forEach(t => { t.stillTied = open.has(t.race_slug); });
      },
      conflict: () => null,
      body: t => `
        <div class="cl-claim">Tied record <a class="cl-chip wr" href="race.html?race=${encodeURIComponent(t.race_slug)}">${esc(t.race_label)}</a></div>
        <div class="cl-meta">As <b>${esc(t.player_name)}</b></div>
        ${t.stillTied ? "" : `<div class="cl-warn">This record no longer says "Too many ties" on The Big Sheet.</div>`}`
    }
  };

  function mountAdmin(el, { sb, user, signIn }, kind = el.dataset.kind || "claims") {
    const K = KINDS[kind];
    if (!user) {
      el.innerHTML = `<div class="ac-box ac-signin"><h2>Admin sign in</h2><p>Sign in with the admin Discord account to review requests.</p>
        <button type="button" class="ac-discord"><img src="images/discord.png" alt="">Sign in with Discord</button></div>`;
      el.querySelector(".ac-discord").onclick = signIn;
      return;
    }
    el.innerHTML = `<div class="ac-box"><h2>Checking…</h2></div>`;
    let filter = "pending", rows = [];
    (async () => {
      const { data: isAdmin, error } = await sb.rpc("is_admin");
      if (error || !isAdmin) { el.innerHTML = `<div class="ac-box"><h2>Admins only</h2><p>This page is only for the site admin. <a href="account.html">Back to your account</a></p></div>`; return; }
      load();
    })();

    async function load() {
      const { data, error } = await sb.rpc(K.list);
      if (error) { el.innerHTML = `<div class="ac-box"><h2>Couldn't load requests</h2><p>${esc(friendly(error))}</p></div>`; return; }
      rows = data || [];
      await K.prepare(rows);
      draw();
    }

    function draw() {
      const count = s => rows.filter(c => s === "all" || c.status === s).length;
      const lab = s => kind === "ties" && s === "approved" ? "Counted" : STATUS[s];
      const shown = rows.filter(c => filter === "all" || c.status === filter);
      el.innerHTML = `
        <div class="pf-h"><h2>${K.title}</h2><a href="${K.other[0]}">${K.other[1]}</a><a href="account.html">Your account</a></div>
        <div class="cl-filter">${["pending", "approved", "rejected", "all"].map(s =>
          `<button type="button" data-f="${s}" class="${filter === s ? "on" : ""}">${s === "all" ? "All" : lab(s)} <i>${count(s)}</i></button>`).join("")}</div>
        <div class="cl-cards">${shown.length ? shown.map(c => {
          const other = K.conflict(c, rows);
          return `
          <div class="cl-card s-${c.status}" data-id="${c.id}">
            <div class="cl-who">
              ${c.avatar_url ? `<img src="${esc(c.avatar_url)}" alt="" referrerpolicy="no-referrer">` : `<i>${esc((c.discord_name || "?").slice(0, 2).toUpperCase())}</i>`}
              <div><b>${esc(c.discord_name || "Unknown")}</b><small>${c.discord_handle ? "@" + esc(c.discord_handle) + " · " : ""}sent ${day(c.created_at)}</small></div>
              <span class="cl-st">${lab(c.status)}</span>
            </div>
            ${K.body(c, other)}
            <div class="cl-proof"><span>${kind === "ties" ? "Evidence" : "Proof"}</span>${proofHtml(c.proof)}</div>
            ${c.admin_note ? `<div class="cl-note">Note: ${esc(c.admin_note)}</div>` : ""}
            <div class="cl-act">
              <input class="cl-notein" maxlength="300" placeholder="Note for the player (optional)">
              ${c.status !== "approved" ? `<button type="button" class="cl-ok" data-s="approved"${other ? " disabled" : ""}>Approve</button>` : ""}
              ${c.status === "pending" ? `<button type="button" class="cl-no" data-s="rejected">Reject</button>` : ""}
              ${c.status === "approved" ? `<button type="button" class="cl-no" data-s="rejected">${kind === "ties" ? "Remove" : "Unlink"}</button>` : ""}
              ${c.status === "rejected" ? `<button type="button" class="cl-back" data-s="pending">Back to pending</button>` : ""}
            </div>
            <p class="cl-msg" aria-live="polite"></p>
          </div>`; }).join("") : `<p class="cl-dim">Nothing here.</p>`}</div>`;
      wireMore(el);
      el.querySelectorAll("[data-f]").forEach(b => b.onclick = () => { filter = b.dataset.f; draw(); });
      el.querySelectorAll(".cl-act button").forEach(b => b.onclick = async () => {
        const card = b.closest(".cl-card");
        card.querySelectorAll("button").forEach(x => x.disabled = true);
        const { error } = await sb.rpc(K.decide, { [K.idArg]: +card.dataset.id, new_status: b.dataset.s, note: card.querySelector(".cl-notein").value || null });
        if (error) { card.querySelector(".cl-msg").textContent = friendly(error); card.querySelectorAll("button").forEach(x => x.disabled = false); return; }
        P.forget();
        load();
      });
    }
  }

  /* ================= Tied records (account page) ================= */
  async function mountTies(el, { sb, user }) {
    const { data: claims } = await sb.from("claims").select("player_name,status").eq("status", "approved");
    const names = (claims || []).map(c => c.player_name);
    if (!names.length) { el.innerHTML = ""; return; }
    el.innerHTML = `
      <div class="pf-h"><h2>Tied records</h2></div>
      <div class="pf-box cl-box">
        <p class="cl-intro">Some records say "Too many ties" on The Big Sheet, like maxed speedtraps and Buoy Smashing. If you've tied one, send it here with evidence. Once it's approved it counts as a world record on your profile.</p>
        <div class="cl-list ti-list"><p class="cl-dim">Loading…</p></div>
        <form class="cl-form ti-form" autocomplete="off" novalidate>
          <label><span>Tied record</span><select name="race" required><option value="">Loading records…</option></select></label>
          ${names.length > 1 ? `<label><span>Your name for this record</span><select name="name">${names.map(n => `<option>${esc(n)}</option>`).join("")}</select></label>` : ""}
          <label><span>Evidence</span><input name="proof" maxlength="500" required placeholder="A link to a video or screenshot of your run"></label>
          <div class="cl-row"><button type="submit" class="pf-btn">Send tie request</button><span class="cl-msg" aria-live="polite"></span></div>
        </form>
      </div>`;
    const list = el.querySelector(".ti-list"), form = el.querySelector(".ti-form"), msg = form.querySelector(".cl-msg");
    let open = [], mine = [];

    function label(e) { const D = DISCIPLINES[e.race.discipline]; return `${e.race.sheetEvent || e.race.name} · ${D.boss ? "Boss" : D.section.replace(/s$/, "")}`; }
    function fillSelect() {
      const taken = new Set(mine.filter(t => t.status !== "rejected").map(t => t.race_slug));
      const groups = new Map();
      open.filter(e => !taken.has(e.race.slug)).forEach(e => {
        const D = DISCIPLINES[e.race.discipline], g = D.boss ? "Bosses" : D.section;
        if (!groups.has(g)) groups.set(g, []);
        groups.get(g).push(e);
      });
      form.elements.race.innerHTML = `<option value="">Choose a record…</option>` + [...groups].map(([g, list]) =>
        `<optgroup label="${esc(g)}">${list.map(e => `<option value="${esc(e.race.slug)}">${esc(e.race.sheetEvent || e.race.name)}</option>`).join("")}</optgroup>`).join("");
      if (!groups.size) form.elements.race.innerHTML = `<option value="">No tied records left to request</option>`;
    }

    async function load() {
      const { data, error } = await sb.from("tie_claims").select("*").order("created_at", { ascending: false });
      if (error) { list.innerHTML = `<p class="cl-dim">Tie requests aren't switched on yet.</p>`; form.hidden = true; return; }
      mine = data || [];
      list.innerHTML = mine.length ? mine.map(t => `
        <div class="cl-item s-${t.status}" data-id="${t.id}">
          <div class="cl-top"><a class="cl-name ti-name" href="race.html?race=${encodeURIComponent(t.race_slug)}">${esc(t.race_label)}</a><span class="cl-st">${t.status === "approved" ? "Counted" : STATUS[t.status]}</span>
            <button type="button" class="cl-remove">${t.status === "pending" ? "Cancel" : "Remove"}</button></div>
          <div class="cl-meta">As ${esc(t.player_name)} · ${t.status === "pending" ? "sent " + day(t.created_at) + " · waiting to be checked" : (t.status === "approved" ? "approved " : "rejected ") + day(t.decided_at)}</div>
          ${t.admin_note ? `<div class="cl-note">${t.status === "rejected" ? "Reason: " : "Note: "}${esc(t.admin_note)}</div>` : ""}
        </div>`).join("") : `<p class="cl-dim">No tie requests yet.</p>`;
      list.querySelectorAll(".cl-remove").forEach(b => b.onclick = async () => {
        if (!b.dataset.sure) { b.dataset.sure = "1"; b.textContent = "Click again to confirm"; b.classList.add("sure"); return; }
        b.disabled = true;
        await sb.from("tie_claims").delete().eq("id", b.closest(".cl-item").dataset.id);
        P.forget(); load();
      });
      fillSelect();
    }

    P.openTies().then(o => { open = (o || []).slice().sort((a, b) => label(a).localeCompare(label(b))); fillSelect(); });
    load();

    form.addEventListener("submit", async e => {
      e.preventDefault();
      const slug = form.elements.race.value, proof = form.elements.proof.value.trim();
      const name = form.elements.name ? form.elements.name.value : names[0];
      const rec = open.find(x => x.race.slug === slug);
      if (!rec) { msg.textContent = "Choose the tied record first."; return; }
      if (!proof) { msg.textContent = "Add a link to your evidence."; return; }
      const btn = form.querySelector("button"); btn.disabled = true; msg.textContent = "Sending…";
      const { error } = await sb.from("tie_claims").insert({ user_id: user.id, player_name: name, race_slug: slug, race_label: label(rec), proof });
      btn.disabled = false;
      if (error) { msg.textContent = error.code === "23505" ? "You've already sent this one." : friendly(error); return; }
      msg.textContent = "Sent. You'll see the answer here.";
      form.reset(); load();
    });
  }

  /* ================= Public profile details (account page) ================= */
  const YT = /^https:\/\/(www\.|m\.)?(youtube\.com|youtu\.be)\/[^\s<>"]{1,150}$/i;
  const TW = /^https:\/\/(www\.|m\.)?twitch\.tv\/[A-Za-z0-9_]{1,25}\/?$/i;
  async function mountProfileEdit(el, { sb, user, profile }) {
    const p = profile || {};
    const { data: ok } = await sb.from("claims").select("id").eq("status", "approved").limit(1);
    const isPublic = !!(ok && ok.length);
    el.innerHTML = `
      <div class="pf-h"><h2>Public profile</h2>${isPublic ? `<a href="${P.profileUrl(user.id)}">View your profile →</a>` : ""}</div>
      <div class="pf-box cl-box">
        <p class="cl-intro">${isPublic
          ? "Your profile is public: anyone can find it in the search bar or by clicking your name on a leaderboard. It shows your Discord name and avatar, your verified names and records, your favourite discipline and the details below."
          : "Your profile becomes public once one of your leaderboard names is verified. Until then nobody else can see it."}</p>
        <form class="cl-form pp-form" autocomplete="off" novalidate>
          <label><span>Bio <small>optional · up to 300 characters</small></span>
            <textarea name="bio" maxlength="300" rows="3" placeholder="A line or two about you and your runs">${esc(p.bio || "")}</textarea></label>
          <label><span>YouTube <small>optional</small></span>
            <input name="youtube" maxlength="180" value="${esc(p.youtube || "")}" placeholder="https://www.youtube.com/@yourchannel"></label>
          <label><span>Twitch <small>optional</small></span>
            <input name="twitch" maxlength="60" value="${esc(p.twitch || "")}" placeholder="https://www.twitch.tv/yourname"></label>
          <div class="cl-row"><button type="submit" class="pf-btn">Save profile</button><span class="cl-msg" aria-live="polite"></span></div>
        </form>
      </div>`;
    const f = el.querySelector("form"), msg = el.querySelector(".cl-msg");
    f.addEventListener("submit", async e => {
      e.preventDefault();
      const bio = f.elements.bio.value.trim(), yt = f.elements.youtube.value.trim(), tw = f.elements.twitch.value.trim();
      if (yt && !YT.test(yt)) { msg.textContent = "YouTube needs a full youtube.com link, starting with https://"; return; }
      if (tw && !TW.test(tw)) { msg.textContent = "Twitch needs a link like https://www.twitch.tv/yourname"; return; }
      const btn = f.querySelector("button"); btn.disabled = true; msg.textContent = "Saving…";
      const { error } = await sb.from("profiles").update({ bio: bio || null, youtube: yt || null, twitch: tw || null, updated_at: new Date().toISOString() }).eq("id", user.id);
      btn.disabled = false;
      msg.textContent = error ? "Couldn't save. Check the links and try again." : "Saved ✓";
    });
  }

  return { mountAccount, adminLink, mountAdmin, mountTies, mountProfileEdit };
})();
