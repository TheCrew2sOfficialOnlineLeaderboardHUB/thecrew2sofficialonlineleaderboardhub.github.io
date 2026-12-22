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
  const proofList = p => String(p || "").split(/\n+/).map(x => x.trim()).filter(Boolean);
  /* Evidence: one entry per line. Links and notes are plain text; uploaded files are
     "file:<path in the evidence bucket>|<original file name>" and open through a short-lived link. */
  const EV_TYPES = ["image/png", "image/jpeg", "image/webp", "image/gif", "video/mp4", "video/webm", "video/quicktime"];
  const EV_MAX_MB = 50, EV_MAX_FILES = 10;
  const isVideo = n => /\.(mp4|webm|mov)$/i.test(n || "");
  const mb = b => b < 1048576 ? Math.max(1, Math.round(b / 1024)) + " KB" : (b / 1048576).toFixed(b < 10485760 ? 1 : 0) + " MB";

  function evidenceBox(host, { sb, user, required }) {
    host.innerHTML = `
      <div class="ti-proofs"></div>
      <div class="ev-files"></div>
      <div class="ev-actions">
        <button type="button" class="ti-addproof ev-addlink">+ Add a link or note</button>
        <label class="ti-addproof ev-addfile">+ Upload screenshots or videos
          <input type="file" multiple accept="${EV_TYPES.join(",")}" hidden></label>
      </div>
      <small class="ev-hint">Pictures or videos, ${EV_MAX_MB} MB each, ${EV_MAX_FILES} max. Private, deleted after review.</small>
      <p class="ev-err" aria-live="polite"></p>`;
    const links = host.querySelector(".ti-proofs"), filesEl = host.querySelector(".ev-files"), err = host.querySelector(".ev-err");
    const picker = host.querySelector("input[type=file]");
    let files = [];
    const addLink = (focus = true) => {
      if (links.children.length >= 20) return;
      links.insertAdjacentHTML("beforeend", `<div class="ti-proof"><input maxlength="300" placeholder="https://youtu.be/… or a short note"><button type="button" aria-label="Remove">✕</button></div>`);
      const row = links.lastElementChild;
      row.querySelector("button").onclick = () => { if (links.children.length > 1) row.remove(); else row.querySelector("input").value = ""; };
      if (focus) row.querySelector("input").focus();
    };
    const drawFiles = () => {
      filesEl.innerHTML = files.map((f, i) => `<div class="ev-file"><span>${isVideo(f.name) ? "🎬" : "🖼️"} ${esc(f.name)} <small>${mb(f.size)}</small></span><button type="button" data-i="${i}" aria-label="Remove file">✕</button></div>`).join("");
      filesEl.querySelectorAll("button").forEach(b => b.onclick = () => { files.splice(+b.dataset.i, 1); drawFiles(); });
    };
    addLink(false);
    host.querySelector(".ev-addlink").onclick = () => addLink();
    picker.onchange = () => {
      err.textContent = "";
      for (const f of picker.files) {
        if (!EV_TYPES.includes(f.type)) { err.textContent = `${f.name}: only screenshots (PNG, JPG, WEBP, GIF) and videos (MP4, WEBM, MOV).`; continue; }
        if (f.size > EV_MAX_MB * 1048576) { err.textContent = `${f.name} is ${mb(f.size)}. The limit is ${EV_MAX_MB} MB. Upload it to YouTube and add the link instead.`; continue; }
        if (files.length >= EV_MAX_FILES) { err.textContent = `Up to ${EV_MAX_FILES} files per request.`; break; }
        files.push(f);
      }
      picker.value = ""; drawFiles();
    };
    return {
      /* Uploads the files and returns every evidence line, or { error } */
      async collect(progress) {
        const lines = [...links.querySelectorAll("input")].map(i => i.value.trim()).filter(Boolean);
        if (required && !lines.length && !files.length) return { error: "Add at least one link, note or file as evidence." };
        for (let i = 0; i < files.length; i++) {
          const f = files[i];
          progress && progress(`Uploading ${files.length > 1 ? `${i + 1} of ${files.length}` : "file"}…`);
          const safe = f.name.replace(/[^A-Za-z0-9._-]+/g, "_").slice(-60);
          const path = `${user.id}/${Date.now()}-${Math.random().toString(36).slice(2, 8)}-${safe}`;
          const { error } = await sb.storage.from("evidence").upload(path, f, { contentType: f.type, upsert: false });
          if (error) return { error: `Couldn't upload ${f.name}. ${/size|large/i.test(error.message || "") ? "It's too big." : "Try again."}` };
          lines.push(`file:${path}|${f.name.replace(/[|\n]/g, " ")}`);
        }
        const text = lines.join("\n");
        if (text.length > 4000) return { error: "That's too much evidence text. Use fewer or shorter links." };
        files = []; drawFiles();
        return { lines, text };
      },
      reset() { links.innerHTML = ""; addLink(false); files = []; drawFiles(); err.textContent = ""; }
    };
  }

  /* Uploaded files are deleted once the claim or tie is approved: they're only needed for checking */
  const filePaths = proof => proofList(proof).map(p => /^file:([^|]+)/.exec(p)).filter(Boolean).map(m => m[1]);
  async function removeFiles(sb, paths) {
    if (!paths.length) return;
    try { await sb.storage.from("evidence").remove([...new Set(paths)]); } catch (e) { console.warn("Evidence not removed", e); }
  }

  /* Replace file placeholders with real links (and thumbnails for screenshots) */
  async function showFiles(root, sb) {
    for (const el of root.querySelectorAll("[data-evfile]")) {
      const { data } = await sb.storage.from("evidence").createSignedUrl(el.dataset.evfile, 3600);
      if (!data || !data.signedUrl) { el.insertAdjacentHTML("beforeend", ` <small class="cl-dim">(deleted after approval)</small>`); continue; }
      const url = esc(data.signedUrl), name = el.dataset.name;
      el.outerHTML = isVideo(name)
        ? `<a class="ev-open" href="${url}" target="_blank" rel="noopener">🎬 ${esc(name)}</a>`
        : `<a class="ev-open ev-thumb" href="${url}" target="_blank" rel="noopener"><img src="${url}" alt="${esc(name)}" loading="lazy"><span>${esc(name)}</span></a>`;
    }
  }

  function proofHtml(p) {
    if (!p) return `<span class="cl-dim">No proof given</span>`;
    const f = /^file:([^|]+)\|?(.*)$/.exec(p.trim());
    if (f) return `<span class="ev-pending" data-evfile="${esc(f[1])}" data-name="${esc(f[2] || f[1].split("/").pop())}">${isVideo(f[2] || f[1]) ? "🎬" : "🖼️"} ${esc(f[2] || "file")}</span>`;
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
        <p class="cl-intro">Claim your in-game name to get a <b class="cl-tick">✓</b> next to it on the leaderboards. Up to 2 names (a main and an alt).</p>
        <div class="cl-sugg" hidden></div>
        <div class="cl-list"><p class="cl-dim">Loading your names…</p></div>
        <p class="cl-cap" hidden>That's the max of 2 names. Unlink one to claim another.</p>
        <form class="cl-form" autocomplete="off" novalidate>
          <label><span>Your name on the leaderboards</span>
            <input name="name" list="clNames" maxlength="40" placeholder="Start typing your in-game name" required></label>
          <datalist id="clNames"></datalist>
          <p class="cl-hint" aria-live="polite"></p>
          <div class="ti-pick-h"><span>Proof</span><small>optional</small></div>
          <div class="cl-evidence"></div>
          <div class="cl-row"><button type="submit" class="pf-btn">Send claim</button><span class="cl-msg" aria-live="polite"></span></div>
        </form>
      </div>`;
    const list = el.querySelector(".cl-list"), form = el.querySelector(".cl-form");
    const input = form.elements.name, hint = el.querySelector(".cl-hint"), msg = el.querySelector(".cl-msg");
    const ev = evidenceBox(form.querySelector(".cl-evidence"), { sb, user, required: false });
    let known = null, linked = new Map(), mine = [];
    /* Names a community manager suggested for this account: link it (verified right away) or dismiss it */
    const suggEl = el.querySelector(".cl-sugg");
    async function loadSugg() {
      const { data, error } = await sb.rpc("my_name_suggestions");
      const rows = error ? [] : data || [];   // error: Supabase name suggestions update not run yet
      suggEl.hidden = !rows.length;
      suggEl.innerHTML = rows.map(r => `
        <div class="cl-sg" data-id="${r.id}">
          <div class="cl-sg-t"><span>Suggested by ${esc(r.suggested_by_name)}</span><b>${esc(r.player_name)}</b></div>
          ${r.note ? `<p class="cl-sg-n">${esc(r.note)}</p>` : ""}
          <p class="cl-sg-q">Is this your name on the leaderboards?</p>
          <div class="cl-row"><button type="button" class="pf-btn" data-a="yes">Yes, link it</button><button type="button" class="cl-sg-no" data-a="no">Not me</button><span class="cl-msg" aria-live="polite"></span></div>
        </div>`).join("");
      suggEl.querySelectorAll("[data-a]").forEach(b => b.onclick = async () => {
        const card = b.closest(".cl-sg"), m = card.querySelector(".cl-msg");
        card.querySelectorAll("button").forEach(x => x.disabled = true); m.textContent = "";
        const { error } = await sb.rpc("answer_name_suggestion", { sid: +card.dataset.id, accept: b.dataset.a === "yes" });
        if (error) { m.textContent = (error.message || "").length < 160 ? error.message : "Something went wrong. Try again."; card.querySelectorAll("button").forEach(x => x.disabled = false); return; }
        if (b.dataset.a === "yes") { P.forget(); load(); }
        loadSugg();
      });
    }
    loadSugg();

    // the suggestions: names on the leaderboards that can still be claimed (not verified to any account,
    // and not one you've already sent)
    let allNames = [], linkedReady = false;
    function fillList() {
      if (!allNames.length || !linkedReady) return;
      const mineKeys = new Set(mine.filter(c => c.status !== "rejected").map(c => c.name_key));
      el.querySelector("#clNames").innerHTML = allNames.filter(x => !linked.has(x.key) && !mineKeys.has(x.key))
        .map(x => `<option value="${esc(x.name)}">`).join("");
    }
    P.names().then(n => {
      known = new Map(n.map(x => [x.key, x])); allNames = n;
      fillList(); check();
    }).catch(() => { known = null; });
    P.linked().then(m => { linked = m; linkedReady = true; fillList(); check(); }).catch(() => { linkedReady = true; fillList(); });

    function check() {
      const k = P.key(input.value);
      hint.className = "cl-hint";
      if (!k) { hint.textContent = ""; return true; }
      if (mine.some(c => c.name_key === k && c.status !== "rejected")) { hint.textContent = "You've already claimed this name."; hint.classList.add("bad"); return false; }
      const l = linked.get(k);
      if (l) { hint.textContent = "This name is already linked to another account. If it's yours, ask in the Discord server."; hint.classList.add("bad"); return false; }
      if (known && known.size) {
        const x = known.get(k);
        if (!x) {
          const split = allNames.filter(n => n.key.indexOf(k + " (") === 0);
          hint.textContent = split.length ? "Different players use this name on different platforms. Pick yours: " + split.map(n => n.name).join(", ")
            : "This name isn't on any leaderboard right now. Check the spelling.";
          hint.classList.add("bad"); return false;
        }
        hint.textContent = "Found on the leaderboards: " + [x.wr ? plural(x.wr, "world record", "world records") : "", x.count - x.wr ? plural(x.count - x.wr, "other place", "other places") : ""].filter(Boolean).join(" · ");
        hint.classList.add("good");
      } else hint.textContent = "";
      return true;
    }
    input.addEventListener("input", check);
    // arriving from "Is this you? Claim it" on a leaderboard: fill in that name and bring the box into view
    let wanted = ""; try { wanted = sessionStorage.getItem("hub-claim") || ""; sessionStorage.removeItem("hub-claim"); } catch (e) {}
    if (wanted) setTimeout(() => {
      if (form.hidden || form.closest("[hidden]")) return;            // already at 2 names
      input.value = wanted; check(); setTimeout(() => { if (input.value === wanted) check(); }, 1500);   // again once the name list has loaded
      el.scrollIntoView({ behavior: "smooth", block: "start" });
      input.focus({ preventScroll: true });
      if (history.replaceState) history.replaceState(null, "", location.pathname);
    }, 400);

    form.addEventListener("submit", async e => {
      e.preventDefault();
      msg.textContent = "";
      const name = input.value.trim();
      if (!P.key(name)) { hint.textContent = "Type your in-game name first."; hint.className = "cl-hint bad"; return; }
      if (!check()) return;
      const exact = known && known.get(P.key(name));
      const btn = form.querySelector("button[type=submit]"); btn.disabled = true; msg.textContent = "Sending…";
      const got = await ev.collect(t => { msg.textContent = t; });
      if (got.error) { btn.disabled = false; msg.textContent = got.error; return; }
      const { error } = await sb.from("claims").insert({ user_id: user.id, player_name: exact ? exact.name : name, proof: got.text || null });
      btn.disabled = false;
      if (error) { msg.textContent = friendly(error); return; }
      msg.textContent = "Sent. You'll see the answer here.";
      form.reset(); ev.reset(); hint.textContent = "";
      load();
    });

    async function load() {
      const { data, error } = await sb.from("claims").select("*").order("created_at", { ascending: false });
      if (error) { list.innerHTML = `<p class="cl-dim">Couldn't load your names. Refresh the page to try again.</p>`; return; }
      mine = data || []; fillList();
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
            ${c.status === "approved" ? `<button type="button" class="cl-colorbtn" title="Choose how this name looks on the leaderboards"><i class="cl-sw" style="background:${c.name_color ? (c.name_color2 ? `linear-gradient(90deg,${[c.name_color, c.name_color2, c.name_color3].filter(Boolean).join(",")})` : c.name_color) : "#f1f1f1"}"></i>Leaderboard color</button><button type="button" class="cl-colorbtn cl-picbtn" title="Choose this name's picture on the leaderboards"><i class="cl-pthumb"></i>Leaderboard picture</button>` : ""}
            ${c.status === "approved" && approved.length > 1 ? (c.name_key === mainKey ? `<span class="cl-main">★ Main name</span>` : `<button type="button" class="cl-makemain" data-key="${esc(c.name_key)}">Make main</button>`) : ""}
            <button type="button" class="cl-remove">${c.status === "approved" ? "Unlink" : c.status === "pending" ? "Cancel claim" : "Remove"}</button></div>
          <div class="cl-meta">${c.status === "pending" ? "Sent " + day(c.created_at) + " · waiting to be checked"
            : c.status === "approved" ? "Verified " + day(c.decided_at) + (recs[i].length ? " · " + summary(recs[i]) : "")
            : "Rejected " + day(c.decided_at)}</div>
          ${c.admin_note ? `<div class="cl-note">${c.status === "rejected" ? "Reason: " : "Note: "}${esc(c.admin_note)}</div>` : ""}
          ${c.status === "approved" && recs[i].length ? chips(recs[i], 12) : ""}
        </div>`).join("");
      wireMore(list);
      // each verified name's own color on the leaderboards
      list.querySelectorAll(".cl-item").forEach(it => {
        const c = mine.find(x => String(x.id) === it.dataset.id);
        if (c && typeof HUB_SETTINGS !== "undefined") HUB_SETTINGS.paintName(it.querySelector(".cl-name"), c.name_color, c.name_color2, c.name_color3);
      });
      // each verified name's own picture on the leaderboards (default: the account's picture)
      const accountPic = () => { const a = document.querySelector(".pf-card .pf-av img"); return a ? a.src : ""; };
      const picFor = c => c.avatar_path ? P.pictureUrl(c.avatar_path) : accountPic();
      list.querySelectorAll(".cl-item").forEach(it => {
        const c = mine.find(x => String(x.id) === it.dataset.id), th = it.querySelector(".cl-pthumb");
        if (c && th) { const u = picFor(c); th.innerHTML = u ? `<img src="${esc(u)}" alt="" referrerpolicy="no-referrer">` : ""; }
      });
      list.querySelectorAll(".cl-picbtn").forEach(b => b.onclick = () => {
        const it = b.closest(".cl-item"), c = mine.find(x => String(x.id) === it.dataset.id);
        const open = it.querySelector(".cl-pic"); if (open) { open.remove(); return; }
        it.querySelector(".cl-top").insertAdjacentHTML("afterend", `<div class="cl-nc cl-pic">
          <span class="pp-nc-h">Leaderboard picture for ${esc(c.player_name)} <small>defaults to your account picture</small></span>
          <div class="cl-pic-row"><span class="cl-pic-prev"></span>
            <div class="cl-pic-act"><label class="pf-btn cl-pic-up">Upload a picture<input type="file" accept="image/png,image/jpeg,image/webp,image/gif" hidden></label>
              <button type="button" class="ti-x cl-pic-reset">Use my account picture</button><button type="button" class="ti-x cl-nc-cancel">Close</button>
              <p class="cl-msg" aria-live="polite">PNG, JPG, WEBP or GIF, up to 10 MB. It's cropped to a square.</p></div></div></div>`);
        const box = it.querySelector(".cl-pic"), prev = box.querySelector(".cl-pic-prev"), m = box.querySelector(".cl-msg"), reset = box.querySelector(".cl-pic-reset");
        const draw = () => { const u = picFor(c); prev.innerHTML = u ? `<img src="${esc(u)}" alt="" referrerpolicy="no-referrer">` : `<i>${esc(c.player_name.slice(0, 2).toUpperCase())}</i>`; reset.hidden = !c.avatar_path;
          const th = it.querySelector(".cl-pthumb"); if (th) th.innerHTML = u ? `<img src="${esc(u)}" alt="" referrerpolicy="no-referrer">` : ""; };
        draw();
        const setPath = async path => {
          const old = c.avatar_path;
          const { error } = await sb.rpc("set_name_picture", { claim_id: c.id, path });
          if (error) { m.textContent = /set_name_picture|function|avatar_path/i.test(error.message || "") ? "Leaderboard pictures aren't switched on yet (Supabase name colors update needed)." : friendly(error); return false; }
          c.avatar_path = path;
          if (old && old !== path) sb.storage.from("avatars").remove([old]).catch(() => {});
          P.forget(); draw(); return true;
        };
        box.querySelector(".cl-nc-cancel").onclick = () => box.remove();
        box.querySelector(".cl-pic-up input").onchange = async e => {
          const file = e.target.files[0]; e.target.value = "";
          if (!file) return;
          if (!/^image\/(png|jpeg|webp|gif)$/.test(file.type)) { m.textContent = "Use a PNG, JPG, WEBP or GIF picture."; return; }
          if (file.size > 10 * 1048576) { m.textContent = "That picture is bigger than 10 MB. Try a smaller one."; return; }
          m.textContent = "Uploading…";
          let blob; try { blob = await shrinkPicture(file); } catch (err) { m.textContent = "Couldn't read that picture. Try another one."; return; }
          const path = `${user.id}/name-${c.id}-${Date.now()}.${blob.type === "image/webp" ? "webp" : "jpg"}`;
          const { error } = await sb.storage.from("avatars").upload(path, blob, { contentType: blob.type, upsert: false, cacheControl: "31536000" });
          if (error) { m.textContent = "Couldn't upload it. Try again."; return; }
          if (await setPath(path)) m.textContent = "Saved ✓ It can take a few minutes to show on the leaderboards.";
          else sb.storage.from("avatars").remove([path]).catch(() => {});
        };
        reset.onclick = async () => { m.textContent = "Saving…"; if (await setPath(null)) m.textContent = "Back to your account picture ✓"; };
      });
      list.querySelectorAll(".cl-colorbtn:not(.cl-picbtn)").forEach(b => b.onclick = () => {
        const it = b.closest(".cl-item"), c = mine.find(x => String(x.id) === it.dataset.id);
        const open = it.querySelector(".cl-nc");
        if (open) { open.remove(); return; }
        it.querySelector(".cl-top").insertAdjacentHTML("afterend", `<div class="cl-nc">${ncEditorHtml("Leaderboard color for " + esc(c.player_name), "", " lb-pv")}
          <div class="cl-row"><button type="button" class="pf-btn cl-nc-save">Save color</button><button type="button" class="ti-x cl-nc-cancel">Cancel</button><span class="cl-msg" aria-live="polite"></span></div></div>`);
        const box = it.querySelector(".cl-nc"), ed = nameColorEditor(box.querySelector(".pp-nc"), c, () => c.player_name, { lightRow: true });
        box.querySelector(".cl-nc-cancel").onclick = () => box.remove();
        box.querySelector(".cl-nc-save").onclick = async () => {
          const v = ed.value(), m = box.querySelector(".cl-msg");
          if (v.bad) { m.textContent = "Colors need a hex code like #ff3c58."; return; }
          m.textContent = "Saving…";
          const { error } = await sb.rpc("set_name_color", { claim_id: c.id, c1: v.c1, c2: v.c2, c3: v.c3 });
          if (error) { m.textContent = /set_name_color|function|name_color/i.test(error.message || "") ? "Leaderboard colors aren't switched on yet (Supabase name colors update needed)." : friendly(error); return; }
          P.forget(); load();
        };
      });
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
    if (tags && !tags.querySelector(".a")) tags.insertAdjacentHTML("beforeend", `<span class="pf-tag a">Community Manager</span>`);
    const [c, t, a] = await Promise.all([sb.rpc("admin_claims"), sb.rpc("admin_ties"), sb.rpc("admin_accounts")]);
    const n = list => (list.data || []).filter(x => x.status === "pending").length;
    const box = (href, title, k, one, many) => `<a class="cl-admin" href="${href}"><b>${title}</b><span>${k ? plural(k, one, many) : "None waiting"}</span></a>`;
    el.innerHTML = box("admin.html", "Review claims", n(c), "claim waiting", "claims waiting")
      + (t.error ? "" : (() => {   // new ties and edits to counted ties
          const k = n(t), e = (t.data || []).filter(x => x.edit_at).length;
          return `<a class="cl-admin" href="ties.html"><b>Review ties</b><span>${[k ? plural(k, "tied record", "tied records") : "", e ? plural(e, "edit", "edits") : ""].filter(Boolean).join(" · ") + (k || e ? " waiting" : "None waiting")}</span></a>`;
        })())
      + (a.error ? "" : `<a class="cl-admin acl-link" href="accounts.html"><b>All accounts</b><span>${plural((a.data || []).length, "account", "accounts")} on the HUB</span></a>`);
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

  /* Review pages: the player's picture and name open their public profile. Only players with a verified
     name have one, so for anyone else (e.g. a first claim that's still waiting) they stay plain. */
  const canLink = (c, rows) => !!c.user_id && rows.some(x => x.user_id === c.user_id && x.status === "approved");
  const whoPic = (c, link) => {
    const img = c.avatar_url ? `<img src="${esc(c.avatar_url)}" alt="" referrerpolicy="no-referrer">` : `<i>${esc((c.discord_name || "?").slice(0, 2).toUpperCase())}</i>`;
    return link && c.user_id ? `<a class="cl-who-pic" href="${P.profileUrl(c.user_id)}" title="Open ${esc(c.discord_name || "their")} profile">${img}</a>` : `<span class="cl-who-pic" title="No public profile yet (no verified name)">${img}</span>`;
  };
  const whoName = (c, link) => link && c.user_id ? `<a href="${P.profileUrl(c.user_id)}">${esc(c.discord_name || "Unknown")}</a>` : esc(c.discord_name || "Unknown");

  function mountAdmin(el, { sb, user, signIn }, kind = el.dataset.kind || "claims") {
    const K = KINDS[kind];
    if (kind === "my-ties") {                                // tied-records.html: the player's own page
      if (!user) {
        el.innerHTML = `<div class="ac-box ac-signin"><h2>Sign in to request tied records</h2><p>Sign in with Discord, verify your leaderboard name, then send the records you've tied.</p>
          <button type="button" class="ac-discord"><img src="images/discord.png" alt="">Sign in with Discord</button></div>`;
        el.querySelector(".ac-discord").onclick = signIn;
        return;
      }
      return mountTies(el, { sb, user });
    }
    if (user && kind === "ties") return mountTieAdmin(el, { sb });
    if (user && kind === "accounts") return mountAccountList(el, { sb });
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
              ${whoPic(c, (kind === "ties" || canLink(c, rows)))}
              <div><b>${whoName(c, (kind === "ties" || canLink(c, rows)))}</b><small>${c.discord_handle ? "@" + esc(c.discord_handle) + " · " : ""}sent ${day(c.created_at)}</small></div>
              <span class="cl-st">${lab(c.status)}</span>
            </div>
            ${K.body(c, other)}
            <div class="cl-proof"><span>${kind === "ties" ? "Evidence" : "Proof"}</span>${c.proof ? proofList(c.proof).map(p => `<div>${proofHtml(p)}</div>`).join("") : proofHtml("")}</div>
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
      wireMore(el); showFiles(el, sb);
      el.querySelectorAll("[data-f]").forEach(b => b.onclick = () => { filter = b.dataset.f; draw(); });
      el.querySelectorAll(".cl-act button").forEach(b => b.onclick = async () => {
        const card = b.closest(".cl-card");
        card.querySelectorAll("button").forEach(x => x.disabled = true);
        const { error } = await sb.rpc(K.decide, { [K.idArg]: +card.dataset.id, new_status: b.dataset.s, note: card.querySelector(".cl-notein").value || null });
        if (error) { card.querySelector(".cl-msg").textContent = friendly(error); card.querySelectorAll("button").forEach(x => x.disabled = false); return; }
        if (b.dataset.s === "approved") {
          const row = rows.find(r => String(r.id) === card.dataset.id);
          if (row) await removeFiles(sb, filePaths(row.proof));
        }
        P.forget();
        load();
      });
    }
  }

  /* ================= Tied records (account page) =================
     One request can hold any number of "Too many ties" records and any number of evidence links.
     Each record is a row in tie_claims; the rows of one request share a request_id. */
  const uuid = () => (crypto.randomUUID ? crypto.randomUUID() : "10000000-1000-4000-8000-100000000000".replace(/[018]/g, c => (c ^ crypto.getRandomValues(new Uint8Array(1))[0] & 15 >> c / 4).toString(16)));
  const tieLabel = e => { const D = DISCIPLINES[e.race.discipline]; return `${e.race.sheetEvent || e.race.name} · ${D.boss ? "Boss" : D.section.replace(/s$/, "")}`; };
  function groupRequests(rows) {
    const m = new Map();
    rows.forEach(t => { const k = t.request_id || "row-" + t.id; if (!m.has(k)) m.set(k, []); m.get(k).push(t); });
    return [...m.values()];
  }

  /* ================= Tied records page (tied-records.html) =================
     Players tick the records that say "Too many ties", pick the vehicle, platform and summit for each,
     add evidence and send them in one request. The details are shown on the tied leaderboard rows. */
  const PLATFORMS = ["PC", "Playstation", "Xbox"];
  const classLabel = c => { const d = Object.values(DISCIPLINES).find(x => x.badge === c && !x.badgeFromCar); return d ? d.label : c === "A" ? "Alpha GP" : c; };
  /* Vehicle box: type to narrow the list ("sting" → [DR] Stingray, [SR] Stingray…) or open it with the arrow.
     The list holds every vehicle used on the leaderboards, grouped by class. Anything typed that isn't on
     the list is used as written, for vehicles nobody has set a record with yet. */
  let VEHICLES = [];   // filled by HUB_PLAYERS.vehicles() in mountTies
  const vehiclePicker = () => `<span class="ti-veh vcb"><input class="ti-vin" type="text" maxlength="80" role="combobox" aria-autocomplete="list" aria-expanded="false"
    aria-label="Vehicle" autocomplete="off" spellcheck="false" placeholder="Type or choose a vehicle…"><span class="loc-arrow" aria-hidden="true"></span><ul class="loc-list vlist" role="listbox" hidden></ul></span>`;
  const setVehicle = (box, value) => { box.querySelector(".ti-vin").value = value || ""; };
  const getVehicle = box => box.querySelector(".ti-vin").value.trim().replace(/\s+/g, " ");
  function wireVehicle(box, onChange) {
    const input = box.querySelector(".ti-vin"), ul = box.querySelector(".vlist");
    const fold = t => String(t).normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/[\[\]]/g, "").trim();
    let items = [], active = -1, before = "";
    function draw(text) {
      const q = fold(text || "");
      const hit = v => { const f = fold(v.full), n = fold(v.name); return !q || n.startsWith(q) || f.startsWith(q) ? 2 : f.includes(q) ? 1 : 0; };
      items = VEHICLES.map(v => [v, hit(v)]).filter(x => x[1]).sort((a, b) => b[1] - a[1]).map(x => x[0]);
      if (q) items = items.slice(0, 200);
      active = q && items.length ? 0 : -1;
      let html = "", group = null;
      items.forEach((v, i) => {
        const g = v.cls ? `${v.cls} · ${classLabel(v.cls)}` : "Other";
        if (!q && g !== group) { group = g; html += `<li class="vgrp">${esc(g)}</li>`; }
        html += `<li role="option" data-i="${i}" class="${i === active ? "on" : ""}">${v.cls ? `<b class="vcls">${esc(v.cls)}</b>` : ""}<span>${esc(v.name)}</span></li>`;
      });
      if (q && !VEHICLES.some(v => fold(v.full) === q || fold(v.name) === q))
        html += `<li class="vfree" data-free="1">Use “${esc(text.trim())}” as written</li>`;
      ul.innerHTML = html || `<li class="empty">${VEHICLES.length ? "No vehicle matches" : "Loading vehicles…"}</li>`;
    }
    const openList = t => { ul.hidden = false; input.setAttribute("aria-expanded", "true"); draw(t); };
    const closeList = () => { ul.hidden = true; input.setAttribute("aria-expanded", "false"); };
    const pick = v => { input.value = v; closeList(); onChange && onChange(); };
    const mark = () => { ul.querySelectorAll("li[data-i]").forEach(li => li.classList.toggle("on", +li.dataset.i === active)); const on = ul.querySelector("li.on"); if (on) on.scrollIntoView({ block: "nearest" }); };
    input.addEventListener("focus", () => { before = input.value; input.select(); openList(""); });
    input.addEventListener("click", () => { if (ul.hidden) openList(""); });
    input.addEventListener("input", () => { openList(input.value); onChange && onChange(); });
    input.addEventListener("keydown", e => {
      if (e.key === "ArrowDown" || e.key === "ArrowUp") {
        e.preventDefault(); if (ul.hidden) return openList(input.value);
        if (!items.length) return;
        active = Math.max(0, Math.min(items.length - 1, active + (e.key === "ArrowDown" ? 1 : -1))); mark();
      } else if (e.key === "Enter") {
        if (!ul.hidden) { e.preventDefault(); items[active] ? pick(items[active].full) : pick(getVehicle(box)); }
      } else if (e.key === "Escape") {
        if (!ul.hidden) { e.preventDefault(); input.value = before; closeList(); }
      }
    });
    ul.addEventListener("mousedown", e => {
      const li = e.target.closest("li[data-i], li[data-free]"); if (!li) return;
      e.preventDefault(); pick(li.dataset.free ? getVehicle(box) : items[+li.dataset.i].full);
    });
    input.addEventListener("blur", () => {
      if (ul.hidden) return;
      const t = fold(input.value), exact = VEHICLES.find(v => fold(v.full) === t || fold(v.name) === t);
      if (exact) input.value = exact.full;
      closeList(); onChange && onChange();
    });
    box.querySelector(".loc-arrow").addEventListener("mousedown", e => { e.preventDefault(); if (ul.hidden) input.focus(); else closeList(); });
  }
  // Summit: was the run set during a Summit event? (shown as SUMMIT YES / NO on the leaderboard)
  const summitSelect = (v = "No") => `<select class="ti-sum" title="Was this run set during a Summit? Shown in the SUMMIT column on the leaderboard." aria-label="Set during a Summit?">${[["No", "Not in a Summit"], ["Yes", "Set in a Summit"]].map(([x, t]) => `<option value="${x}"${x === v ? " selected" : ""}>${t}</option>`).join("")}</select>`;
  // link to the run (YouTube, Twitch, Medal…): shown as WATCH RUN on the leaderboard
  const helpedSelect = (v = false) => `<select class="ti-help" title="Was the run helped by other players? Helped runs get the assisted mark (ᯓ➤) on the leaderboard." aria-label="Helped run?"><option value="no"${v ? "" : " selected"}>Solo run</option><option value="yes"${v ? " selected" : ""}>Helped</option></select>`;
  const linkInput = (v = "") => `<input class="ti-run" type="url" maxlength="300" value="${esc(v)}" placeholder="Link to your run (optional)" title="YouTube, Twitch, Medal… shown as WATCH RUN on the leaderboard" aria-label="Link to your run">`;
  const cleanLink = v => { v = String(v || "").trim(); if (!v) return ""; if (!/^https?:\/\//i.test(v)) v = "https://" + v; v = v.replace(/^http:\/\//i, "https://"); return /^https:\/\/[^\s<>"]+\.[^\s<>"]+$/.test(v) && v.length <= 300 ? v : null; };
  const platformSelect = (v = "") => `<select class="ti-plat"><option value="">Choose…</option>${PLATFORMS.map(x => `<option${x === v ? " selected" : ""}>${x}</option>`).join("")}</select>`;
  const detailText = t => [t.vehicle, t.platform, t.summit === "Yes" ? "Set in a Summit" : t.summit === "No" ? "Not in a Summit" : "", t.helped ? "Helped" : ""].filter(Boolean).join(" · ");

  // Account page: a box that opens the Tied records page (only for players with a verified name)
  async function tiesLink(el, { sb }) {
    const { data: claims } = await sb.from("claims").select("player_name").eq("status", "approved");
    if (!(claims || []).length) { el.innerHTML = ""; return; }
    const { data: t } = await sb.from("tie_claims").select("status");
    const waiting = (t || []).filter(x => x.status === "pending").length, counted = (t || []).filter(x => x.status === "approved").length;
    el.innerHTML = `
      <div class="pf-h"><h2>Tied records</h2></div>
      <a class="pf-box ti-link" href="tied-records.html">
        <span><b>Request tied records</b><small>For "Too many ties" records.${counted || waiting ? ` ${counted ? plural(counted, "tie counted", "ties counted") : ""}${counted && waiting ? " · " : ""}${waiting ? plural(waiting, "waiting", "waiting") : ""}.` : ""}</small></span>
        <i aria-hidden="true">→</i></a>`;
  }

  async function mountTies(el, { sb, user }) {
    const { data: claims } = await sb.from("claims").select("player_name,status").eq("status", "approved");
    const names = (claims || []).map(c => c.player_name);
    if (!names.length) {
      el.innerHTML = `<div class="ac-box"><h2>Verify a leaderboard name first</h2><p>Tied records are sent under one of your verified leaderboard names. Claim your name on your <a href="account.html">account page</a>, and once it's verified you can come back here.</p></div>`;
      return;
    }
    el.innerHTML = `
      <div class="pf-h"><h2>Your tied records</h2><small class="ti-sum-line"></small></div>
      <div class="pf-box cl-box"><ul class="ti-rows ti-mine"><li class="cl-dim">Loading…</li></ul>
        <p class="ti-mine-help">Fix the vehicle, platform or Summit, or add a link to the run, with <b>Edit</b>. Changes to a record that already counts are checked by a community manager first; until then the leaderboard keeps the old details.</p></div>
      <div class="pf-h"><h2>Send tied records</h2></div>
      <div class="pf-box cl-box ti-page">
        <p class="cl-intro">For records marked "Too many ties", like maxed speedtraps and Buoy Smashing. Pick the ones you've tied, add your vehicle and proof, and send them in. Approved ties count as world records.</p>
        <form class="cl-form ti-form" autocomplete="off" novalidate>
          <div class="ti-step"><b>1</b><span>Tied records</span><small class="ti-count">0 selected</small></div>
          <div class="ti-pick"><p class="cl-dim">Loading records…</p></div>

          <div class="ti-step"><b>2</b><span>Details</span><small></small></div>
          <div class="ti-defaults">
            ${names.length > 1 ? `<label><span>Your name for these records</span><select name="name">${names.map(n => `<option>${esc(n)}</option>`).join("")}</select></label>` : ""}
            <label><span>Platform</span>${platformSelect()}<small class="ti-hint" hidden></small></label>
            <label class="ti-wide"><span>Vehicle</span><span class="ti-vdef">${vehiclePicker()}</span><small>For all of them, unless you change one below</small></label>
            <label><span>Summit</span>${summitSelect()}<small>Set during a Summit?</small></label>
            <label><span>Helped</span>${helpedSelect()}<small>Other players helped (ᯓ➤)</small></label>
          </div>
          <div class="ti-each" hidden>
            <div class="ti-pick-h"><span>Each record</span><small>only if it's different, plus run links</small></div>
            <div class="ti-line ti-line-h" aria-hidden="true"><span>Record</span><span>Vehicle</span><span>Summit</span><span>Helped</span><span>Run link</span></div>
            <div class="ti-each-list"></div>
          </div>

          <div class="ti-step"><b>3</b><span>Evidence</span><small></small></div>
          <div class="ti-evidence"></div>
          <div class="cl-row"><button type="submit" class="pf-btn ti-send">Send tie request</button><span class="cl-msg" aria-live="polite"></span></div>
        </form>
      </div>
      <div class="pf-h"><h2>Request history</h2></div>
      <div class="pf-box cl-box"><div class="cl-list ti-list"><p class="cl-dim">Loading…</p></div></div>`;
    const mineEl = el.querySelector(".ti-mine"), sumLine = el.querySelector(".ti-sum-line");
    let flash = null;   // { id, text } shown under a record after saving
    const list = el.querySelector(".ti-list"), form = el.querySelector(".ti-form"), msg = form.querySelector(".cl-msg");
    const pick = form.querySelector(".ti-pick"), countEl = form.querySelector(".ti-count");
    const each = form.querySelector(".ti-each"), eachList = form.querySelector(".ti-each-list");
    const defVeh = form.querySelector(".ti-vdef"), defSum = form.querySelector(".ti-defaults .ti-sum"), defPlat = form.querySelector(".ti-defaults .ti-plat"), defHelp = form.querySelector(".ti-defaults .ti-help");
    const ev = evidenceBox(form.querySelector(".ti-evidence"), { sb, user, required: true });
    let open = [], mine = [];

    const selected = () => [...pick.querySelectorAll("input[type=checkbox][data-slug]:checked")].map(c => c.dataset.slug);
    const recOf = slug => open.find(x => x.race.slug === slug);

    // one line per ticked record; lines nobody changed follow the defaults above
    function drawEach() {
      const slugs = selected(), have = new Map([...eachList.children].map(r => [r.dataset.slug, r]));
      eachList.innerHTML = "";
      slugs.forEach(slug => {
        let row = have.get(slug);
        if (!row) {
          row = document.createElement("div"); row.className = "ti-line"; row.dataset.slug = slug;
          const rec = recOf(slug);
          row.innerHTML = `<span class="ti-line-n">${esc(rec ? (rec.race.sheetEvent || rec.race.name) : slug)}<small>${esc(rec ? tieLabel(rec).split(" · ")[1] : "")}</small></span>${vehiclePicker()}${summitSelect(defSum.value)}${helpedSelect(defHelp.value === "yes")}${linkInput()}`;
          setVehicle(row, getVehicle(defVeh));
          wireVehicle(row, () => { row.dataset.own = "1"; });
          row.querySelector(".ti-sum").addEventListener("change", () => { row.dataset.ownSum = "1"; });
          row.querySelector(".ti-help").addEventListener("change", () => { row.dataset.ownHelp = "1"; });
        }
        eachList.appendChild(row);
      });
      each.hidden = !slugs.length;
    }
    const applyDefaults = () => eachList.querySelectorAll(".ti-line").forEach(r => {
      if (!r.dataset.own) setVehicle(r, getVehicle(defVeh));
      if (!r.dataset.ownSum) r.querySelector(".ti-sum").value = defSum.value;
      if (!r.dataset.ownHelp) r.querySelector(".ti-help").value = defHelp.value;
    });
    wireVehicle(defVeh, applyDefaults);
    defSum.addEventListener("change", applyDefaults);
    defHelp.addEventListener("change", applyDefaults);

    const updateCount = () => {
      const n = selected().length; countEl.textContent = n + " selected";
      form.querySelector(".ti-send").textContent = n > 1 ? `Send ${n} tied records` : "Send tie request";
      drawEach();
    };

    function fillPick() {
      const keep = new Set(selected());
      const taken = new Set(mine.filter(t => t.status !== "rejected").map(t => t.race_slug));
      const groups = new Map();
      open.filter(e => !taken.has(e.race.slug)).forEach(e => {
        const D = DISCIPLINES[e.race.discipline], g = D.boss ? "Bosses" : D.section;
        if (!groups.has(g)) groups.set(g, []);
        groups.get(g).push(e);
      });
      if (!groups.size) { pick.innerHTML = `<p class="cl-dim">${open.length ? "You've sent every tied record already." : "No records say \"Too many ties\" right now."}</p>`; updateCount(); return; }
      pick.innerHTML = [...groups].map(([g, items]) => `
        <fieldset class="ti-group"><legend><label><input type="checkbox" data-all> ${esc(g)} <i>${items.length}</i></label></legend>
          ${items.map(e => `<label class="ti-opt"><input type="checkbox" data-slug="${esc(e.race.slug)}"${keep.has(e.race.slug) ? " checked" : ""}>${esc(e.race.sheetEvent || e.race.name)}</label>`).join("")}
        </fieldset>`).join("");
      pick.querySelectorAll(".ti-group").forEach(g => {
        const all = g.querySelector("[data-all]"), boxes = [...g.querySelectorAll("[data-slug]")];
        const sync = () => { const n = boxes.filter(b => b.checked).length; all.checked = n === boxes.length; all.indeterminate = n > 0 && n < boxes.length; };
        all.onchange = () => { boxes.forEach(b => b.checked = all.checked); sync(); updateCount(); };
        boxes.forEach(b => b.onchange = () => { sync(); updateCount(); });
        sync();
      });
      updateCount();
    }

    // an inline editor for the details of a request that was already sent
    function editDetails(li, t) {
      if (li.querySelector(".ti-edit")) return;
      const box = document.createElement("div"); box.className = "ti-edit";
      const w = t.edit_at ? { vehicle: t.edit_vehicle, platform: t.edit_platform, summit: t.edit_summit, run_link: t.edit_run_link, helped: t.edit_helped ?? t.helped } : t;   // continue a waiting edit
      box.innerHTML = `${vehiclePicker()}${platformSelect(w.platform || defPlat.value)}${summitSelect(w.summit || "No")}${helpedSelect(!!w.helped)}${linkInput(w.run_link || "")}
        <button type="button" class="pf-btn ti-save">Save</button><button type="button" class="ti-x ti-cancel">Cancel</button><span class="cl-msg"></span>`;
      li.appendChild(box);
      setVehicle(box, w.vehicle || ""); wireVehicle(box);
      if (t.status === "approved") box.querySelector(".ti-save").textContent = "Send for review";
      box.querySelector(".ti-cancel").onclick = () => box.remove();
      box.querySelector(".ti-save").onclick = async () => {
        const m = box.querySelector(".cl-msg"), vehicle = getVehicle(box), platform = box.querySelector(".ti-plat").value;
        if (!vehicle) { m.textContent = "Choose a vehicle."; return; }
        if (!platform) { m.textContent = "Choose a platform."; return; }
        m.textContent = "Saving…";
        const runLink = cleanLink(box.querySelector(".ti-run").value);
        if (runLink === null) { m.textContent = "That run link doesn't look right. Paste the full link, e.g. https://youtu.be/…"; return; }
        const helped = box.querySelector(".ti-help").value === "yes";
        const args = { tie_id: t.id, new_vehicle: vehicle, new_platform: platform, new_summit: box.querySelector(".ti-sum").value, new_run_link: runLink };
        if (helped || w.helped || "helped" in t) args.new_helped = helped;   // older databases (before the helped update) don't take it
        const { data: res, error } = await sb.rpc("set_tie_details", args);
        if (error) { m.textContent = /set_tie_details|function|run_link|helped/i.test(error.message || "") ? "Editing ties needs the Supabase updates (Supabase tie edits.sql, then Supabase tie helped runs.sql)." : friendly(error); return; }
        if (t.status === "approved" && res !== "requested") { m.textContent = "Editing counted ties needs the Supabase update (Supabase tie edits.sql)."; P.forget(); return; }
        flash = { id: t.id, text: res === "requested" ? "Sent. A community manager will check the change." : "Saved." };
        P.forget(); load();
      };
    }

    async function load() {
      const { data, error } = await sb.from("tie_claims").select("*").order("created_at", { ascending: false });
      if (error) { list.innerHTML = `<p class="cl-dim">Tie requests aren't switched on yet.</p>`; form.hidden = true; return; }
      mine = data || [];
      drawMine();
      const reqs = groupRequests(mine);
      list.innerHTML = reqs.length ? reqs.map(rows => {
        const first = rows[0], pending = rows.filter(t => t.status === "pending").length;
        const notes = [...new Set(rows.map(t => t.admin_note).filter(Boolean))];
        const shared = notes.length === 1 && rows.every(t => !t.admin_note || t.admin_note === notes[0]) ? notes[0] : null;   // one note for the whole request: show it once
        const st = pending === rows.length ? "pending" : rows.every(t => t.status === "approved") ? "approved" : rows.every(t => t.status === "rejected") ? "rejected" : "mixed";
        return `
        <div class="cl-item ti-req s-${st}" data-req="${esc(first.request_id || "")}">
          <div class="cl-top"><b class="cl-name">${rows.length === 1 ? "1 tied record" : rows.length + " tied records"}</b>
            <span class="cl-st">${st === "mixed" ? "Checked" : st === "approved" ? "Counted" : STATUS[st]}</span>
            ${pending ? `<button type="button" class="cl-remove" data-cancel>${pending === rows.length ? "Cancel request" : "Cancel waiting ones"}</button>` : ""}</div>
          <div class="cl-meta">As ${esc(first.player_name)} · sent ${day(first.created_at)} · ${plural(proofList(first.proof).length, "piece of evidence", "pieces of evidence")}</div>
          ${shared ? `<div class="cl-note">Note: ${esc(shared)}</div>` : ""}
          <ul class="ti-rows">${rows.map(t => `
            <li class="s-${t.status}" data-id="${t.id}"><a href="race.html?race=${encodeURIComponent(t.race_slug)}">${esc(t.race_label)}</a>
              <span class="ti-det${detailText(t) ? "" : " none"}">${detailText(t) ? esc(detailText(t)) : t.status === "rejected" ? "" : "No vehicle or platform yet"}</span>
              ${t.run_link ? `<a class="ti-runlink" href="${esc(t.run_link)}" target="_blank" rel="noopener noreferrer nofollow">▶ Run</a>` : ""}
              <span class="ti-st">${t.status === "approved" ? "Counted" : STATUS[t.status]}</span>
              ${t.status !== "pending" ? `<button type="button" class="ti-x ti-rm" title="Remove from your list">✕</button>` : ""}
              ${t.admin_note && !shared ? `<div class="cl-note">${t.status === "rejected" ? "Reason: " : "Note: "}${esc(t.admin_note)}</div>` : ""}</li>`).join("")}</ul>
        </div>`; }).join("") : `<p class="cl-dim">No tie requests yet.</p>`;
      list.querySelectorAll("[data-cancel]").forEach(b => b.onclick = async () => {
        if (!b.dataset.sure) { b.dataset.sure = "1"; b.textContent = "Click again to confirm"; b.classList.add("sure"); return; }
        b.disabled = true;
        const ids = [...b.closest(".ti-req").querySelectorAll("li.s-pending")].map(li => li.dataset.id);
        await sb.from("tie_claims").delete().in("id", ids);
        P.forget(); load();
      });
      list.querySelectorAll(".ti-rm").forEach(b => b.onclick = async () => {
        b.disabled = true;
        await sb.from("tie_claims").delete().in("id", [b.closest("li").dataset.id]);
        P.forget(); load();
      });
      fillPick();
    }

    // every tie that's waiting or counts, one line each, with its details, run link and Edit
    function drawMine() {
      const ties = mine.filter(t => t.status !== "rejected").sort((a, b) => (a.race_label || "").localeCompare(b.race_label || ""));
      const counted = ties.filter(t => t.status === "approved").length, noLink = ties.filter(t => !t.run_link).length;
      sumLine.textContent = ties.length ? [counted ? counted + " counted" : "", ties.length - counted ? (ties.length - counted) + " waiting" : "", noLink ? noLink + " without a run link" : ""].filter(Boolean).join(" · ") : "";
      if (!ties.length) { mineEl.innerHTML = `<li class="cl-dim">No tied records yet. Send your first ones below.</li>`; return; }
      mineEl.innerHTML = ties.map(t => {
        const e = t.edit_at ? { vehicle: t.edit_vehicle, platform: t.edit_platform, summit: t.edit_summit, helped: t.edit_helped ?? t.helped } : null;
        return `
        <li class="s-${t.status}" data-id="${t.id}"><a href="race.html?race=${encodeURIComponent(t.race_slug)}">${esc(t.race_label)}</a>
          <span class="ti-det${detailText(t) ? "" : " none"}">${detailText(t) ? esc(detailText(t)) : "No vehicle or platform yet"}</span>
          ${t.run_link ? `<a class="ti-runlink" href="${esc(t.run_link)}" target="_blank" rel="noopener noreferrer nofollow">▶ Run</a>` : `<span class="ti-nolink">No run link</span>`}
          <span class="ti-st">${t.status === "approved" ? "Counted" : STATUS[t.status]}</span>
          <button type="button" class="ti-x ti-ed">${e ? "Change edit" : detailText(t) ? (t.run_link ? "Edit" : "Edit · add run link") : "Add details"}</button>
          ${e ? `<div class="ti-wait"><span>Edit waiting for review:</span> ${esc(detailText(e) || "no details")}${t.edit_run_link ? ` · <a href="${esc(t.edit_run_link)}" target="_blank" rel="noopener noreferrer nofollow">▶ Run</a>` : " · no run link"}
            <button type="button" class="ti-x ti-uncancel">Cancel edit</button></div>` : ""}
          ${flash && flash.id === t.id ? `<div class="ti-flash">${esc(flash.text)}</div>` : ""}</li>`; }).join("");
      flash = null;
      mineEl.querySelectorAll(".ti-ed").forEach(b => b.onclick = () => {
        const li = b.closest("li"); editDetails(li, mine.find(t => String(t.id) === li.dataset.id));
      });
      mineEl.querySelectorAll(".ti-uncancel").forEach(b => b.onclick = async () => {
        if (!b.dataset.sure) { b.dataset.sure = "1"; b.textContent = "Click again to cancel"; return; }
        b.disabled = true;
        const { error } = await sb.rpc("cancel_tie_edit", { tie_id: +b.closest("li").dataset.id });
        if (error) { b.textContent = friendly(error); return; }
        load();
      });
    }

    P.openTies().then(o => { open = (o || []).slice().sort((a, b) => tieLabel(a).localeCompare(tieLabel(b))); fillPick(); });
    P.vehicles().then(vs => {
      VEHICLES = vs;   // every vehicle box reads this list when it opens
    });
    // platform: taken from the player's places on the leaderboards when there are any
    P.platformFor(names.map(P.key)).then(pf => {
      if (!pf || defPlat.value) return;
      defPlat.value = pf;
      const hint = form.querySelector(".ti-hint"); hint.hidden = false; hint.textContent = "From your places on the leaderboards";
    });
    load();

    form.addEventListener("submit", async e => {
      e.preventDefault();
      const slugs = selected();
      const name = form.elements.name ? form.elements.name.value : names[0];
      if (!slugs.length) { msg.textContent = "Tick at least one tied record."; return; }
      const platform = defPlat.value;
      if (!platform) { msg.textContent = "Choose your platform."; defPlat.focus(); return; }
      const details = slugs.map(slug => {
        const row = eachList.querySelector(`.ti-line[data-slug="${CSS.escape(slug)}"]`);
        return { slug, vehicle: row ? getVehicle(row) : getVehicle(defVeh), summit: row ? row.querySelector(".ti-sum").value : defSum.value,
                 runLink: row ? cleanLink(row.querySelector(".ti-run").value) : "", helped: (row ? row.querySelector(".ti-help") : defHelp).value === "yes" };
      });
      if (details.some(d => d.runLink === null)) { msg.textContent = "One of the run links doesn't look right. Paste the full link, e.g. https://youtu.be/…"; return; }
      const missing = details.filter(d => !d.vehicle);
      if (missing.length) { msg.textContent = missing.length === details.length ? "Choose the vehicle you used." : `Choose a vehicle for ${plural(missing.length, "record", "records")}.`; return; }
      const btn = form.querySelector(".ti-send"); btn.disabled = true; msg.textContent = "Sending…";
      const got = await ev.collect(t => { msg.textContent = t; });
      if (got.error) { btn.disabled = false; msg.textContent = got.error; return; }
      const proof = got.text;
      const request_id = uuid();
      const rows = details.map(d => { const rec = recOf(d.slug); return { user_id: user.id, request_id, player_name: name, race_slug: d.slug, race_label: tieLabel(rec), proof, vehicle: d.vehicle, platform, summit: d.summit, ...(d.runLink ? { run_link: d.runLink } : {}), ...(d.helped ? { helped: true } : {}) }; });
      msg.textContent = "Sending…";
      const { error } = await sb.from("tie_claims").insert(rows);
      btn.disabled = false;
      if (error) {
        msg.textContent = error.code === "23505" ? "One of those records was already sent. Refresh and try again."
          : /helped/i.test(error.message || "") ? "Helped runs need the Supabase update (Supabase tie helped runs.sql)."
          : /run_link/i.test(error.message || "") ? "Run links need the Supabase update (Supabase tie run links.sql)."
          : /vehicle|platform|summit/i.test(error.message || "") ? "Tie details aren't switched on yet (Supabase update needed)." : friendly(error);
        return;
      }
      msg.textContent = rows.length > 1 ? `Sent ${rows.length} tied records. You'll see the answers below.` : "Sent. You'll see the answer below.";
      ev.reset();
      eachList.innerHTML = "";
      load();
    });
  }

  /* ================= Every account (accounts.html, community managers only) ================= */
  function mountAccountList(el, { sb }) {
    el.innerHTML = `<div class="ac-box"><h2>Checking…</h2></div>`;
    (async () => {
      const { data: isAdmin, error } = await sb.rpc("is_admin");
      if (error || !isAdmin) { el.innerHTML = `<div class="ac-box"><h2>Community managers only</h2><p>This page is only for community managers. <a href="account.html">Back to your account</a></p></div>`; return; }
      const [res, sgRes] = await Promise.all([sb.rpc("admin_accounts"), sb.rpc("admin_name_suggestions")]);
      if (res.error) { el.innerHTML = `<div class="ac-box"><h2>Not switched on yet</h2><p>Run <b>Supabase all accounts.sql</b> in the Supabase SQL editor, then refresh this page.</p></div>`; return; }
      const all = res.data || [];
      const suggestOK = !sgRes.error;   // Supabase name suggestions update
      let sugg = sgRes.data || [];
      const reloadSugg = async () => { const r = await sb.rpc("admin_name_suggestions"); if (!r.error) sugg = r.data || []; };
      let filter = "all", q = "";
      let me = null;   // your own account: no Delete button on it
      try { me = ((await sb.auth.getSession()).data.session || {}).user.id; } catch (e) {}
      const toolsMsg = t => (/function .*(admin_unlink_name|admin_delete_account)|does not exist/i.test(t) ? "Run Supabase account tools.sql in the Supabase SQL editor first." : t.length < 160 ? t : "Something went wrong. Try again.");
      const ago = d => {
        if (!d) return "never";
        const m = (Date.now() - new Date(d)) / 60000;
        return m < 60 ? "just now" : m < 1440 ? Math.round(m / 60) + " h ago" : m < 43200 ? Math.round(m / 1440) + " d ago" : day(d);
      };
      const FILTERS = [["all", "All"], ["verified", "Verified"], ["waiting", "Waiting"], ["none", "No name yet"]];
      const match = a => filter === "all" ? true : filter === "verified" ? a.names.length > 0 : filter === "waiting" ? a.claims_waiting + a.ties_waiting > 0 : !a.names.length;
      el.innerHTML = `
        <div class="acl-top">
          <div class="acl-sum"></div>
          <div class="acl-tools"><div class="rk-kinds acl-filters">${FILTERS.map(([k, l]) => `<button type="button" data-f="${k}" class="${k === filter ? "on" : ""}">${l}</button>`).join("")}</div>
            <input class="rk-search acl-search" type="search" placeholder="Find an account or leaderboard name" aria-label="Find an account"></div>
        </div>
        <div class="acl-list"></div>`;
      const listEl = el.querySelector(".acl-list");
      function draw() {
        const s = q.trim().toLowerCase();
        const rows = all.filter(match).filter(a => !s || [a.display_name, a.discord_name, a.discord_handle, ...a.names].some(x => String(x || "").toLowerCase().includes(s)));
        const verified = all.filter(a => a.names.length).length;
        el.querySelector(".acl-sum").textContent = `${plural(all.length, "account", "accounts")} · ${verified} verified · ${all.length - verified} without a verified name`;
        listEl.innerHTML = rows.length ? rows.map(a => {
          const pic = P.avatarFor(a), name = a.display_name || a.discord_name || "Unnamed";
          const waiting = [a.claims_waiting ? `<a class="acl-wait" href="admin.html">${plural(a.claims_waiting, "claim", "claims")} waiting</a>` : "",
                           a.ties_waiting ? `<a class="acl-wait" href="ties.html">${plural(a.ties_waiting, "tie", "ties")} waiting</a>` : ""].join("");
          return `<div class="acl-r">
            ${(inner => a.names.length ? `<a class="acl-pic" href="${P.profileUrl(a.id)}" title="Open profile">${inner}</a>` : `<span class="acl-pic">${inner}</span>`)(pic ? `<img src="${esc(pic)}" alt="" loading="lazy" referrerpolicy="no-referrer">` : `<i>${esc(name.slice(0, 1).toUpperCase())}</i>`)}
            <span class="acl-who"><b>${a.names.length ? `<a href="${P.profileUrl(a.id)}">${esc(name)}</a>` : esc(name)}${a.is_admin ? `<em class="acl-cm">Community Manager</em>` : ""}</b>
              <small>${a.location && typeof HUB_FLAGS !== "undefined" ? HUB_FLAGS.html(a.location) + " " : ""}${a.discord_handle ? "@" + esc(String(a.discord_handle).replace(/#0$/, "")) : "Discord"}${a.display_name && a.discord_name && a.display_name !== a.discord_name ? " · " + esc(a.discord_name) : ""}</small></span>
            <span class="acl-names">${a.names.length ? a.names.map((n, i) => `<span class="${i ? "" : "main"}">${esc(n)}${i ? "" : ` <b class="rk-v" title="Verified">✓</b>`}<button type="button" class="acl-un" data-uid="${a.id}" data-n="${esc(n)}" title="Unlink ${esc(n)} from this account" aria-label="Unlink ${esc(n)}">✕</button></span>`).join("") : `<span class="acl-none">No verified name</span>`}${waiting}${sugg.filter(x => x.user_id === a.id).map(x => `<span class="acl-sg" data-sid="${x.id}">Suggested: ${esc(x.player_name)} <button type="button" class="acl-sg-x" title="Take back this suggestion" aria-label="Take back this suggestion">✕</button></span>`).join("")}${suggestOK && a.names.length < 2 ? `<button type="button" class="acl-sg-btn" data-uid="${a.id}">+ Suggest or link a name</button>` : ""}</span>
            <span class="acl-dates"><span>Joined ${esc(day(a.created_at))}</span><span>Last sign-in ${esc(ago(a.last_sign_in_at))}</span>${a.ties_counted ? `<span>${plural(a.ties_counted, "tie", "ties")} counted</span>` : ""}${a.is_admin || a.id === me ? "" : `<button type="button" class="acl-del" data-uid="${a.id}">Delete account</button>`}</span>
          </div>`; }).join("") : `<p class="cl-dim acl-empty">No accounts match.</p>`;
      }
      el.querySelectorAll("[data-f]").forEach(b => b.onclick = () => { filter = b.dataset.f; el.querySelectorAll("[data-f]").forEach(x => x.classList.toggle("on", x === b)); draw(); });
      el.querySelector(".acl-search").addEventListener("input", e => { q = e.target.value; draw(); });
      // suggest a leaderboard name to an account; the player accepts or dismisses it on their account page
      // unlink a name / delete an account: each asks once (click again to confirm)
      listEl.addEventListener("click", async e => {
        const un = e.target.closest(".acl-un"), del = e.target.closest(".acl-del");
        const b = un || del;
        if (!b) return;
        if (!b.classList.contains("sure")) {
          listEl.querySelectorAll(".acl-un.sure, .acl-del.sure").forEach(x => { x.classList.remove("sure"); x.textContent = x.classList.contains("acl-del") ? "Delete account" : "✕"; });
          b.classList.add("sure");
          b.textContent = un ? "Unlink?" : "Delete for good?";
          return;
        }
        b.disabled = true;
        const row = all.find(a => a.id === b.dataset.uid);
        const { error } = un ? await sb.rpc("admin_unlink_name", { target: b.dataset.uid, name: b.dataset.n })
                             : await sb.rpc("admin_delete_account", { target: b.dataset.uid });
        if (error) { b.disabled = false; b.classList.remove("sure"); b.textContent = toolsMsg(error.message || ""); return; }
        if (un && row) row.names = row.names.filter(n => P.key(n) !== P.key(b.dataset.n));
        if (del) all.splice(all.indexOf(row), 1);
        try { sessionStorage.removeItem("hub-linked-v2-exact"); } catch (x) {}
        draw();
      });
      listEl.addEventListener("click", async e => {
        const x = e.target.closest(".acl-sg-x");
        if (x) {
          x.disabled = true;
          const { error } = await sb.rpc("withdraw_name_suggestion", { sid: +x.closest(".acl-sg").dataset.sid });
          if (!error) { await reloadSugg(); draw(); } else x.disabled = false;
          return;
        }
        const b = e.target.closest(".acl-sg-btn");
        if (!b || b.parentNode.querySelector(".acl-sg-form")) return;
        b.hidden = true;
        b.insertAdjacentHTML("afterend", `<form class="acl-sg-form" autocomplete="off">
          <input name="n" list="aclNames" maxlength="40" placeholder="Leaderboard name" required>
          <input name="note" maxlength="300" placeholder="Note for the player (optional)">
          <span class="acl-sg-btns"><button type="submit" class="pf-btn" title="The player accepts or turns it down on their account page">Suggest</button><button type="button" class="pf-btn acl-link" title="Link it to this account now, no answer needed">Link now</button><button type="button" class="acl-sg-cancel">Cancel</button></span>
          <span class="cl-msg" aria-live="polite"></span></form>`);
        const f = b.nextElementSibling, m = f.querySelector(".cl-msg");
        f.elements.n.focus();
        f.querySelector(".acl-sg-cancel").onclick = () => { f.remove(); b.hidden = false; };
        if (!el.querySelector("#aclNames")) {
          el.insertAdjacentHTML("beforeend", `<datalist id="aclNames"></datalist>`);
          const taken = new Set(all.flatMap(a => a.names.map(n => P.key(n))));
          P.names().then(n => { el.querySelector("#aclNames").innerHTML = n.filter(x => !taken.has(x.key)).map(x => `<option value="${esc(x.name)}">`).join(""); }).catch(() => {});
        }
        f.onsubmit = async ev => {
          ev.preventDefault();
          const n = f.elements.n.value.trim(); if (!n) return;
          f.querySelectorAll("button").forEach(x => x.disabled = true); m.textContent = "";
          const { error } = await sb.rpc("suggest_name", { target: b.dataset.uid, name: n, note: f.elements.note.value || null });
          if (error) { m.textContent = (error.message || "").length < 160 ? error.message : "Something went wrong. Try again."; f.querySelectorAll("button").forEach(x => x.disabled = false); return; }
          await reloadSugg(); draw();
        };
        // link it right away (community managers know it's theirs): no claim, no waiting for the player
        const link = async move => {
          const n = f.elements.n.value.trim();
          if (!n) { f.elements.n.focus(); return; }
          f.querySelectorAll("button").forEach(x => x.disabled = true); m.textContent = "";
          const { data, error } = await sb.rpc("force_link_name", { target: b.dataset.uid, name: n, move: !!move });
          if (error) {
            const msg = error.message || "";
            f.querySelectorAll("button").forEach(x => x.disabled = false);
            const other = msg.match(/^LINKED_TO:(.*)$/);
            if (other) {
              m.innerHTML = `${esc(n)} is linked to <b>${esc(other[1])}</b>. <button type="button" class="pf-btn acl-move">Move it to this account</button>`;
              m.querySelector(".acl-move").onclick = () => link(true);
            } else m.textContent = /function .*force_link_name|does not exist/i.test(msg) ? "Run Supabase force link.sql in the Supabase SQL editor first." : msg.length < 160 ? msg : "Something went wrong. Try again.";
            return;
          }
          const row = all.find(x => x.id === b.dataset.uid);
          all.forEach(x => { if (x !== row) x.names = x.names.filter(y => P.key(y) !== P.key(n)); });
          if (row && !row.names.some(y => P.key(y) === P.key(n))) row.names.push(n);
          try { sessionStorage.removeItem("hub-linked-v2-exact"); localStorage.removeItem("hub-linked-v2-exact"); } catch (x) {}
          await reloadSugg(); draw();
          const msgEl = document.createElement("p"); msgEl.className = "cl-dim acl-done"; msgEl.textContent = data || "Linked.";
          el.querySelector(".acl-sum").after(msgEl); setTimeout(() => msgEl.remove(), 6000);
        };
        f.querySelector(".acl-link").onclick = () => link(false);
      });
      draw();
    })();
  }

  /* ================= Tie review (ties.html) ================= */
  function mountTieAdmin(el, { sb }) {
    let filter = "pending", rows = [], open = new Set();
    (async () => {
      const { data: isAdmin, error } = await sb.rpc("is_admin");
      if (error || !isAdmin) { el.innerHTML = `<div class="ac-box"><h2>Admins only</h2><p>This page is only for the site admin. <a href="account.html">Back to your account</a></p></div>`; return; }
      open = new Set((await P.openTies().catch(() => [])).map(e => e.race.slug));
      load();
    })();
    async function load() {
      const { data, error } = await sb.rpc("admin_ties");
      if (error) { el.innerHTML = `<div class="ac-box"><h2>Couldn't load tie requests</h2><p>${esc(friendly(error))}</p></div>`; return; }
      rows = data || [];
      draw();
    }
    function draw() {
      const reqs = groupRequests(rows);
      const has = (r, s) => s === "all" || r.some(t => t.status === s);
      const lab = s => s === "approved" ? "Counted" : STATUS[s];
      const shown = reqs.filter(r => has(r, filter));
      const edits = rows.filter(t => t.edit_at).sort((a, b) => String(a.edit_at).localeCompare(String(b.edit_at)));
      const runA = l => l ? `<a href="${esc(l)}" target="_blank" rel="noopener noreferrer nofollow">▶ Run</a>` : "no run link";
      const editCards = () => `<div class="cl-cards ti-cards">${edits.length ? edits.map(t => {
        const e = { vehicle: t.edit_vehicle, platform: t.edit_platform, summit: t.edit_summit, helped: t.edit_helped ?? t.helped };
        return `
        <div class="cl-card s-pending" data-id="${t.id}">
          <div class="cl-who">
            ${whoPic(t, true)}
            <div><b>${whoName(t, true)}</b><small>${t.discord_handle ? "@" + esc(t.discord_handle) + " · " : ""}asked ${day(t.edit_at)}</small></div>
            <span class="cl-st">Edit</span>
          </div>
          <div class="cl-claim">Change to <a href="race.html?race=${encodeURIComponent(t.race_slug)}">${esc(t.race_label)}</a> as <b>${esc(t.player_name)}</b></div>
          <div class="ti-cmp"><span>Now</span><div>${esc(detailText(t) || "no details")} · ${runA(t.run_link)}</div>
            <span>New</span><div><b>${esc(detailText(e) || "no details")}</b> · ${runA(t.edit_run_link)}</div></div>
          <div class="cl-act"><button type="button" class="cl-ok" data-edit="yes">Approve edit</button><button type="button" class="cl-no" data-edit="no">Decline</button></div>
          <p class="cl-msg" aria-live="polite"></p>
        </div>`; }).join("") : `<p class="cl-dim">No edits waiting.</p>`}</div>`;
      el.innerHTML = `
        <div class="pf-h"><h2>Tie review</h2><a href="admin.html">Claim review</a><a href="account.html">Your account</a></div>
        <div class="cl-filter">${["pending", "edits", "approved", "rejected", "all"].map(s =>
          `<button type="button" data-f="${s}" class="${filter === s ? "on" : ""}">${s === "all" ? "All" : s === "edits" ? "Edits" : lab(s)} <i>${s === "all" ? reqs.length : s === "edits" ? edits.length : reqs.filter(r => has(r, s)).length}</i></button>`).join("")}</div>
        ${filter === "edits" ? editCards() : `<div class="cl-cards ti-cards">${shown.length ? shown.map(r => {
          const c = r[0], pending = r.filter(t => t.status === "pending").length;
          return `
          <div class="cl-card ${pending ? "s-pending" : r.every(t => t.status === "approved") ? "s-approved" : "s-rejected"}" data-req="${esc(c.request_id || "row-" + c.id)}">
            <div class="cl-who">
              ${whoPic(c, true)}
              <div><b>${whoName(c, true)}</b><small>${c.discord_handle ? "@" + esc(c.discord_handle) + " · " : ""}sent ${day(c.created_at)}</small></div>
              <span class="cl-st">${pending ? plural(pending, "waiting", "waiting") : "Done"}</span>
            </div>
            <div class="cl-claim">${plural(r.length, "tied record", "tied records")} as <b>${esc(c.player_name)}</b></div>
            <ul class="ti-rows ti-admin">${r.map(t => `
              <li class="s-${t.status}" data-id="${t.id}">
                <a href="race.html?race=${encodeURIComponent(t.race_slug)}">${esc(t.race_label)}</a>
                ${open.has(t.race_slug) ? "" : `<em class="ti-gone" title="The Big Sheet no longer says Too many ties here">no longer tied</em>`}
                <span class="ti-det${detailText(t) ? "" : " none"}">${detailText(t) ? esc(detailText(t)) : "no details"}</span>
                <span class="ti-st">${lab(t.status)}</span>
                <span class="ti-btns">
                  ${t.status !== "approved" ? `<button type="button" class="ti-ok" data-s="approved" title="Approve">✓</button>` : ""}
                  ${t.status !== "rejected" ? `<button type="button" class="ti-no" data-s="rejected" title="${t.status === "approved" ? "Remove" : "Reject"}">✕</button>` : ""}
                </span></li>`).join("")}</ul>
            <div class="cl-proof"><span>Evidence</span>${proofList(c.proof).map(p => `<div>${proofHtml(p)}</div>`).join("")}</div>
            ${pending ? `<div class="cl-act">
              <input class="cl-notein" maxlength="300" placeholder="Note for the player (optional)">
              <button type="button" class="cl-ok" data-bulk="approved">Approve ${pending > 1 ? "all " + pending : ""}</button>
              <button type="button" class="cl-no" data-bulk="rejected">Reject ${pending > 1 ? "all " + pending : ""}</button>
            </div>` : `<div class="cl-act"><input class="cl-notein" maxlength="300" placeholder="Note for the player (optional)"></div>`}
            <p class="cl-msg" aria-live="polite"></p>
          </div>`; }).join("") : `<p class="cl-dim">Nothing here.</p>`}</div>`}`;
      wireMore(el); showFiles(el, sb);
      el.querySelectorAll("[data-edit]").forEach(b => b.onclick = async () => {
        const card = b.closest(".cl-card"); card.querySelectorAll("button").forEach(x => x.disabled = true);
        const { error } = await sb.rpc("decide_tie_edit", { tie_id: +card.dataset.id, accept: b.dataset.edit === "yes" });
        if (error) { card.querySelector(".cl-msg").textContent = friendly(error); card.querySelectorAll("button").forEach(x => x.disabled = false); return; }
        P.forget(); load();
      });
      el.querySelectorAll("[data-f]").forEach(b => b.onclick = () => { filter = b.dataset.f; draw(); });
      const decide = async (card, ids, status) => {
        card.querySelectorAll("button").forEach(x => x.disabled = true);
        const note = card.querySelector(".cl-notein").value || null;
        for (const id of ids) {
          const { error } = await sb.rpc("decide_tie", { tie_id: +id, new_status: status, note });
          if (error) { card.querySelector(".cl-msg").textContent = friendly(error); card.querySelectorAll("button").forEach(x => x.disabled = false); return; }
        }
        // The files are shared by every record in the request: delete them once none of its records
        // is still waiting and at least one was approved.
        const req = rows.filter(r => (r.request_id || "row-" + r.id) === card.dataset.req);
        const after = req.map(r => ids.includes(String(r.id)) ? { ...r, status } : r);
        if (!after.some(r => r.status === "pending") && after.some(r => r.status === "approved")) await removeFiles(sb, filePaths(req[0].proof));
        P.forget(); load();
      };
      el.querySelectorAll("[data-bulk]").forEach(b => b.onclick = () => {
        const card = b.closest(".cl-card");
        decide(card, [...card.querySelectorAll("li.s-pending")].map(li => li.dataset.id), b.dataset.bulk);
      });
      el.querySelectorAll(".ti-btns button").forEach(b => b.onclick = () => decide(b.closest(".cl-card"), [b.closest("li").dataset.id], b.dataset.s));
    }
  }

  /* ================= Public profile details (account page) ================= */
  const YT = /^https:\/\/(www\.|m\.)?(youtube\.com|youtu\.be)\/[^\s<>"]{1,150}$/i;
  const TW = /^https:\/\/(www\.|m\.)?twitch\.tv\/[A-Za-z0-9_]{1,25}\/?$/i;
  /* Discord server, X, Instagram, Snapchat: a username ("@name") or a link both work; saved as a clean link.
     Returns "" for empty, null when it doesn't look right. */
  const SOCIAL = {
    discord:   { label: "Discord server", hint: "a server invite, e.g. discord.gg/yourserver",
                 fix: v => { const m = v.match(/^(?:https?:\/\/)?(?:www\.)?(?:discord\.gg|discord(?:app)?\.com\/invite)\/([A-Za-z0-9-]{2,32})\/?$/i) || v.match(/^([A-Za-z0-9-]{2,32})$/); return m ? "https://discord.gg/" + m[1] : null; } },
    x:         { label: "X (Twitter)", hint: "your @username or x.com link",
                 fix: v => { const m = v.match(/^(?:https?:\/\/)?(?:www\.|mobile\.)?(?:x|twitter)\.com\/@?([A-Za-z0-9_]{1,15})\/?(?:\?.*)?$/i) || v.match(/^@?([A-Za-z0-9_]{1,15})$/); return m ? "https://x.com/" + m[1] : null; } },
    instagram: { label: "Instagram", hint: "your @username or instagram.com link",
                 fix: v => { const m = v.match(/^(?:https?:\/\/)?(?:www\.)?instagram\.com\/@?([A-Za-z0-9._]{1,30})\/?(?:\?.*)?$/i) || v.match(/^@?([A-Za-z0-9._]{1,30})$/); return m ? "https://www.instagram.com/" + m[1] : null; } },
    snapchat:  { label: "Snapchat", hint: "your username or snapchat.com/add link",
                 fix: v => { const m = v.match(/^(?:https?:\/\/)?(?:www\.)?snapchat\.com\/add\/([A-Za-z0-9._-]{2,15})\/?(?:\?.*)?$/i) || v.match(/^@?([A-Za-z0-9._-]{2,15})$/); return m ? "https://www.snapchat.com/add/" + m[1] : null; } },
  };
  const fixSocial = (k, v) => { v = String(v || "").trim(); return v ? SOCIAL[k].fix(v) : ""; };
  /* Location box: looks like a dropdown, and typing narrows the countries ("pol" → Poland, French Polynesia).
     Arrow keys + Enter pick, Esc closes, a click picks. Empty = not shown. */
  function locationPicker(box, onPick) {
    const input = box.querySelector(".loc-in"), hidden = box.querySelector("input[type=hidden]"), ul = box.querySelector(".loc-list");
    const ALL = [["", "Not shown"]].concat(typeof HUB_FLAGS !== "undefined" ? HUB_FLAGS.list : []);
    const nameOf = c => (ALL.find(x => x[0] === c) || ["", ""])[1];
    let items = [], active = -1;
    const fold = t => t.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().trim();
    function draw(filterText) {
      const q = fold(filterText || "");
      items = !q ? ALL : [
        ...ALL.filter(([c, n]) => c && fold(n).startsWith(q)),
        ...ALL.filter(([c, n]) => c && !fold(n).startsWith(q) && (fold(n).includes(q) || c === q))];
      active = items.findIndex(x => x[0] === hidden.value); if (q && items.length) active = 0;
      ul.innerHTML = items.length ? items.map(([c, n], i) => `<li role="option" data-i="${i}" class="${i === active ? "on" : ""}${c ? "" : " none"}" aria-selected="${c === hidden.value}">${c && typeof HUB_FLAGS !== "undefined" ? HUB_FLAGS.html(c) : ""}<span>${esc(n)}</span></li>`).join("")
        : `<li class="empty">No country matches “${esc(filterText)}”</li>`;
      const on = ul.querySelector("li.on"); if (on) on.scrollIntoView({ block: "nearest" });
    }
    const openList = text => { ul.hidden = false; input.setAttribute("aria-expanded", "true"); draw(text); };
    const closeList = () => { ul.hidden = true; input.setAttribute("aria-expanded", "false"); };
    function pick(code) {
      hidden.value = code; input.value = code ? nameOf(code) : "";
      closeList(); onPick && onPick(code);
    }
    input.addEventListener("focus", () => { input.select(); openList(""); });
    input.addEventListener("click", () => { if (ul.hidden) openList(""); });
    input.addEventListener("input", () => openList(input.value));
    input.addEventListener("keydown", e => {
      if (e.key === "ArrowDown" || e.key === "ArrowUp") {
        e.preventDefault(); if (ul.hidden) return openList("");
        if (!items.length) return;
        active = Math.max(0, Math.min(items.length - 1, active + (e.key === "ArrowDown" ? 1 : -1)));
        ul.querySelectorAll("li[data-i]").forEach(li => li.classList.toggle("on", +li.dataset.i === active));
        const on = ul.querySelector("li.on"); if (on) on.scrollIntoView({ block: "nearest" });
      } else if (e.key === "Enter") {
        if (!ul.hidden) { e.preventDefault(); if (items[active]) pick(items[active][0]); }
      } else if (e.key === "Escape") {
        if (!ul.hidden) { e.preventDefault(); input.value = hidden.value ? nameOf(hidden.value) : ""; closeList(); }
      }
    });
    ul.addEventListener("mousedown", e => {        // mousedown so it wins over the input losing focus
      const li = e.target.closest("li[data-i]"); if (!li) return;
      e.preventDefault(); pick(items[+li.dataset.i][0]);
    });
    input.addEventListener("blur", () => {
      if (ul.hidden) return;
      const t = fold(input.value);
      if (!t) pick("");
      else { const exact = ALL.find(([c, n]) => c && fold(n) === t); exact ? pick(exact[0]) : (input.value = hidden.value ? nameOf(hidden.value) : "", closeList()); }
    });
    box.querySelector(".loc-arrow").addEventListener("mousedown", e => { e.preventDefault(); if (ul.hidden) input.focus(); else closeList(); });
  }

  async function mountProfileEdit(el, { sb, user, profile }) {
    const p = profile || {};
    const { data: ok } = await sb.from("claims").select("id").eq("status", "approved").limit(1);
    const isPublic = !!(ok && ok.length);
    el.innerHTML = `
      <div class="pf-h"><h2>Public profile</h2><a href="${P.profileUrl(user.id)}">View your profile →</a></div>
      <div class="pf-box cl-box">
        <p class="cl-intro">${isPublic
          ? "Anyone can see your profile from search or by clicking your name on a leaderboard."
          : "Your profile goes public once a leaderboard name is verified. Until then only you and community managers can see it."}</p>
        <div class="pp-pic">
          <div class="pp-pic-prev"></div>
          <div class="pp-pic-act">
            <div class="ti-pick-h"><span>Profile picture</span><small></small></div>
            <div class="ev-actions">
              <label class="ti-addproof pp-pic-up">Upload a picture<input type="file" accept="image/png,image/jpeg,image/webp,image/gif" hidden></label>
              <button type="button" class="ti-addproof pp-pic-reset">Use my Discord picture</button>
            </div>
            <small class="ev-hint">PNG, JPG, WEBP or GIF, 10 MB max</small>
            <p class="ev-err pp-pic-msg" aria-live="polite"></p>
          </div>
        </div>
        <div class="pp-bg">
          <div class="ti-pick-h"><span>Profile background</span><small></small></div>
          <div class="pp-bg-grid" role="radiogroup" aria-label="Profile background">${P.BACKGROUNDS.map(b =>
            `<button type="button" role="radio" class="pp-bg-sw" data-bg="${b.id}"><i class="pp-bg-th pbgt-${b.id || "default"}" aria-hidden="true"></i><span>${esc(b.name)}</span></button>`).join("")}</div>
          <div class="ev-actions"><label class="ti-addproof pp-pic-up">Upload a background<input type="file" accept="image/png,image/jpeg,image/webp" hidden></label></div>
          <small class="ev-hint">PNG, JPG or WEBP, 15 MB max. Wide game screenshots look best.</small>
          <p class="ev-err pp-pic-msg pp-bg-msg" aria-live="polite"></p>
        </div>
        <div class="pp-pc-wrap">
          ${ncEditorHtml("Block color", "", " pp-pc")}
          <div class="cl-row"><button type="button" class="pf-btn pp-pc-save">Save block color</button><span class="cl-msg pp-pc-msg" aria-live="polite"></span></div>
        </div>
        <form class="cl-form pp-form" autocomplete="off" novalidate>
          <label><span>Display name <small></small></span>
            <input name="display" maxlength="32" value="${esc(p.display_name || p.discord_name || "")}" placeholder="${esc(p.discord_name || "Your Discord name")}"></label>
          ${ncEditorHtml("Display name color", "")}
          <label class="pp-loc"><span>Location <small>optional, adds your flag</small></span>
            <span class="pp-loc-row"><span class="pp-loc-flag">${p.location && typeof HUB_FLAGS !== "undefined" ? HUB_FLAGS.html(p.location) : ""}</span>
            <span class="loc-cb"><input class="loc-in" type="text" role="combobox" aria-autocomplete="list" aria-expanded="false" aria-label="Location" autocomplete="off" spellcheck="false"
              placeholder="Type a country" value="${esc(typeof HUB_FLAGS !== "undefined" ? HUB_FLAGS.name(p.location) : "")}"><input type="hidden" name="location" value="${esc(p.location || "")}"><span class="loc-arrow" aria-hidden="true"></span>
              <ul class="loc-list" role="listbox" hidden></ul></span></span></label>
          <label><span>Bio <small>optional, 300 characters max</small></span>
            <textarea name="bio" maxlength="300" rows="3" placeholder="A line or two about you and your runs">${esc(p.bio || "")}</textarea></label>
          <label><span>YouTube <small>optional</small></span>
            <input name="youtube" maxlength="180" value="${esc(p.youtube || "")}" placeholder="https://www.youtube.com/@yourchannel"></label>
          <label><span>Twitch <small>optional</small></span>
            <input name="twitch" maxlength="60" value="${esc(p.twitch || "")}" placeholder="https://www.twitch.tv/yourname"></label>
          ${Object.entries(SOCIAL).map(([k, d]) => `<label><span>${d.label} <small>optional</small></span>
            <input name="${k}" maxlength="120" value="${esc(p[k] || "")}" placeholder="${k === "discord" ? "https://discord.gg/yourserver" : k === "snapchat" ? "yourname" : "@yourname"}" autocomplete="off" spellcheck="false"></label>`).join("")}
          <div class="cl-row"><button type="submit" class="pf-btn">Save profile</button><span class="cl-msg" aria-live="polite"></span></div>
        </form>
      </div>`;
    const f = el.querySelector("form"), msg = f.querySelector(".cl-msg");
    wirePicture(el.querySelector(".pp-pic"), { sb, user, p });
    wireBackground(el.querySelector(".pp-bg"), { sb, user, p });
    const nc = nameColorEditor(f.querySelector(".pp-nc:not(.pp-pc)"), p, () => f.elements.display.value.trim() || p.discord_name || "Player");
    const pcBox = el.querySelector(".pp-pc");
    pcBox.querySelector(".pp-nc-warn").textContent = "Light colors make the white text hard to read";
    const pc = nameColorEditor(pcBox, p, () => "121 World records", { keys: ["panel_color", "panel_color2", "panel_color3"], defaults: ["#1b1e21", "#3a1d5c", "#0d4a63"],
      paint: (el, c1, c2, c3) => { el.style.background = P.panelBg(c1, c2, c3) || ""; },
      warnIf: (c, lum) => c.reduce((a, x) => a + lum(x), 0) / c.length > .4 });
    // block color has its own Save button (it sits up with the picture and background, away from the form)
    const pcBtn = el.querySelector(".pp-pc-save"), pcMsg = el.querySelector(".pp-pc-msg");
    async function savePc() {
      const v = pc.value();
      if (v.bad) { pcMsg.textContent = "Block colors need a hex code like #3a1d5c."; return false; }
      pcBtn.disabled = true; pcMsg.textContent = "Saving…";
      const { error } = await sb.from("profiles").update({ panel_color: v.c1, panel_color2: v.c2, panel_color3: v.c3, updated_at: new Date().toISOString() }).eq("id", user.id);
      pcBtn.disabled = false;
      if (error) { pcMsg.textContent = /panel_color/i.test(error.message || "") ? "Block colors aren't switched on yet (Supabase profile backgrounds update needed)." : "Couldn't save it. Try again."; return false; }
      p.panel_color = v.c1; p.panel_color2 = v.c2; p.panel_color3 = v.c3;
      pcMsg.textContent = "Saved ✓"; savedPc = snapPc();
      return true;
    }
    pcBtn.onclick = () => savePc();
    if (f.querySelector(".loc-cb")) locationPicker(f.querySelector(".loc-cb"), code => {
      f.querySelector(".pp-loc-flag").innerHTML = typeof HUB_FLAGS !== "undefined" ? HUB_FLAGS.html(code) : "";
    });
    async function saveForm() {
      let display = f.elements.display.value.trim().replace(/\s+/g, " ");
      if (display === (p.discord_name || "")) display = "";   // same as Discord: keep following the Discord name
      if (/[<>]/.test(display)) { msg.textContent = "Display names can't contain < or >."; return; }
      const bio = f.elements.bio.value.trim(), yt = f.elements.youtube.value.trim(), tw = f.elements.twitch.value.trim();
      if (yt && !YT.test(yt)) { msg.textContent = "YouTube needs a full youtube.com link, starting with https://"; return; }
      if (tw && !TW.test(tw)) { msg.textContent = "Twitch needs a link like https://www.twitch.tv/yourname"; return; }
      const socials = {};
      for (const k of Object.keys(SOCIAL)) {
        if (!f.elements[k]) continue;
        const v = fixSocial(k, f.elements[k].value);
        if (v === null) { msg.textContent = `${SOCIAL[k].label}: use ${SOCIAL[k].hint}.`; f.elements[k].focus(); return; }
        f.elements[k].value = v;                                   // show the clean link that gets saved
        if ((v || null) !== (p[k] || null)) socials[k] = v || null;   // only send what changed
      }
      const btn = f.querySelector("button[type=submit]"); btn.disabled = true; msg.textContent = "Saving…";
      const location = f.elements.location ? f.elements.location.value || null : undefined;
      const changes = { display_name: display || null, bio: bio || null, youtube: yt || null, twitch: tw || null, ...socials, updated_at: new Date().toISOString() };
      if (location !== undefined && location !== (p.location || null)) changes.location = location;
      const col = nc.value();
      if (col.bad) { msg.textContent = "Name colors need a hex code like #ff3c58."; btn.disabled = false; return; }
      const colorChanged = col.c1 !== (p.name_color || null) || col.c2 !== (p.name_color2 || null) || col.c3 !== (p.name_color3 || null);
      if (colorChanged) { changes.name_color = col.c1; changes.name_color2 = col.c2; if (col.c3 || p.name_color3) changes.name_color3 = col.c3; }   // only sent when changed
      const { error } = await sb.from("profiles").update(changes).eq("id", user.id);
      if (error && colorChanged && /name_color/i.test(error.message || "")) { msg.textContent = "Name colors aren't switched on yet (Supabase name colors update needed)."; btn.disabled = false; return; }
      if (!error && colorChanged) { p.name_color = col.c1; p.name_color2 = col.c2; p.name_color3 = col.c3; if (window.HUB_ACCOUNT && window.HUB_ACCOUNT.setNameColor) window.HUB_ACCOUNT.setNameColor(col.c1, col.c2, col.c3, user); }
      if (!error && "location" in changes) {
        p.location = location; if (typeof HUB_PLAYERS !== "undefined") HUB_PLAYERS.forget();
        const line = document.querySelector(".ac-loc"); if (line && window.HUB_LOCLINE) line.innerHTML = window.HUB_LOCLINE(location);   // the flag under your name at the top
      }
      if (error && "location" in changes && /location/i.test(error.message || "")) { msg.textContent = "Location isn't switched on yet (Supabase update needed)."; btn.disabled = false; return; }
      if (error && Object.keys(socials).length && /discord|instagram|snapchat|"x"|column/i.test(error.message || "")) { msg.textContent = "The new social links aren't switched on yet (Supabase update needed)."; btn.disabled = false; return; }
      if (!error) Object.assign(p, socials);
      btn.disabled = false;
      msg.textContent = error ? "Couldn't save. Check the links and try again." : "Saved ✓";
      if (!error && !display) f.elements.display.value = p.discord_name || "";   // empty = back to the Discord name
      if (!error && window.HUB_ACCOUNT && window.HUB_ACCOUNT.setDisplay) { p.display_name = display || null; window.HUB_ACCOUNT.setDisplay(display || null, user); }
      if (!error) savedForm = snapForm();
      return !error;
    }
    f.addEventListener("submit", e => { e.preventDefault(); saveForm(); });

    /* Unsaved changes: leaving the page (a link, Back, reload or closing the tab) while the profile form or the
       block color has changes that weren't saved asks first: save and leave, leave without saving, or stay. */
    const snapForm = () => JSON.stringify([...new FormData(f)].concat([["nc", JSON.stringify(nc.value())]]));
    const snapPc = () => JSON.stringify(pc.value());
    let savedForm = snapForm(), savedPc = snapPc(), leaving = false;
    const changed = () => el.isConnected ? [snapForm() !== savedForm && "your public profile details", snapPc() !== savedPc && "your block color"].filter(Boolean) : [];
    window.HUB_LEAVE_GUARD = href => {
      if (leaving || !changed().length) return false;
      if (!document.querySelector(".ac-modal.unsaved")) unsavedBox(href);
      return true;
    };
    window.addEventListener("beforeunload", e => { if (!leaving && changed().length) { e.preventDefault(); e.returnValue = ""; } });
    function unsavedBox(href) {
      const what = changed();
      const m = document.createElement("div");
      m.className = "ac-modal unsaved";
      m.innerHTML = `<div class="ac-dialog" role="alertdialog" aria-modal="true" aria-labelledby="unsTitle" aria-describedby="unsText">
          <h2 id="unsTitle">You haven't saved</h2>
          <p id="unsText">You changed ${esc(what.join(" and "))} but didn't save. If you leave now, those changes are lost.</p>
          <p class="ac-err" aria-live="polite"></p>
          <div class="ac-actions"><button type="button" class="ac-cancel">Stay on this page</button><button type="button" class="ac-leave">Leave without saving</button><button type="button" class="ac-save">Save and leave</button></div>
        </div>`;
      document.body.appendChild(m);
      const close = () => { m.remove(); document.removeEventListener("keydown", key); };
      const key = e => { if (e.key === "Escape") close(); };
      document.addEventListener("keydown", key);
      m.addEventListener("click", e => { if (e.target === m) close(); });
      const leave = () => { leaving = true; close(); if (window.HUB_SOFTNAV) window.HUB_SOFTNAV.go(href, { force: true }); else location.href = href; };
      m.querySelector(".ac-cancel").onclick = close;
      m.querySelector(".ac-leave").onclick = leave;
      const sv = m.querySelector(".ac-save");
      sv.onclick = async () => {
        sv.disabled = true; sv.textContent = "Saving…";
        let ok = true;
        if (snapForm() !== savedForm) ok = (await saveForm()) && ok;
        if (snapPc() !== savedPc) ok = (await savePc()) && ok;
        if (ok) return leave();
        sv.disabled = false; sv.textContent = "Save and leave";
        m.querySelector(".ac-err").textContent = "Couldn't save: " + [msg.textContent, pcMsg.textContent].filter(t => t && !/Saved|Saving/.test(t)).join(" ") ;
      };
      m.querySelector(".ac-save").focus();
    }
  }

  /* Name color editor markup: Default, one color, or a gradient of two or three. Used for the display name
     (public profile form) and for each verified leaderboard name (Leaderboard names). */
  const ncEditorHtml = (title, hint, extra = "") => `
          <div class="pp-nc${extra}"><span class="pp-nc-h">${title} <small>${hint}</small></span>
            <div class="pp-nc-mode" role="radiogroup" aria-label="${title}">${[["", "Default"], ["solid", "One color"], ["grad", "Gradient"], ["grad3", "3-color gradient"]].map(([v, l]) =>
              `<button type="button" role="radio" data-m="${v}">${l}</button>`).join("")}</div>
            <div class="pp-nc-row">
              ${[1, 2, 3].map(i => `${i > 1 ? `<span class="pp-nc-to${i === 3 ? " t2" : ""}" aria-hidden="true">→</span>` : ""}<span class="pp-nc-c" data-i="${i}"><input type="color" aria-label="${["First", "Second", "Third"][i - 1]} color"><input type="text" class="pp-nc-hex" maxlength="7" spellcheck="false" autocomplete="off" aria-label="${["First", "Second", "Third"][i - 1]} color hex code" placeholder="#ffcf1a"></span>`).join("")}
              <button type="button" class="pp-nc-swap" title="Reverse the colors" aria-label="Reverse the colors">⇄</button>
            </div>
            <div class="pp-nc-pv"><span>Preview</span><b class="pp-nc-name"></b><em class="pp-nc-warn" hidden>Hard to read on the dark background</em></div>
          </div>`;

  /* ================= Name color (account page) =================
     Default (white), one color, or a gradient between two. Each color has a color picker and a hex box
     that stay in step; the preview shows the name as it will look. */
  function nameColorEditor(box, p, nameNow, { lightRow = false, keys = ["name_color", "name_color2", "name_color3"], defaults = ["#ffcf1a", "#ff3c58", "#29cbf2"], paint = null, warnIf = null } = {}) {
    const HEX = /^#?[0-9a-f]{6}$/i, norm = v => { v = String(v || "").trim().toLowerCase(); if (/^[0-9a-f]{6}$/.test(v)) v = "#" + v; return /^#[0-9a-f]{6}$/.test(v) ? v : null; };
    const picks = [...box.querySelectorAll(".pp-nc-c")], pv = box.querySelector(".pp-nc-name"), warn = box.querySelector(".pp-nc-warn");
    let mode = p[keys[0]] ? (p[keys[2]] ? "grad3" : p[keys[1]] ? "grad" : "solid") : "";
    const cols = keys.map((k, i) => p[k] || defaults[i]);
    const count = () => mode === "grad3" ? 3 : mode === "grad" ? 2 : 1;
    const lum = h => { const c = [1, 3, 5].map(i => parseInt(h.substr(i, 2), 16) / 255).map(v => v <= .03928 ? v / 12.92 : Math.pow((v + .055) / 1.055, 2.4)); return .2126 * c[0] + .7152 * c[1] + .0722 * c[2]; };
    function draw() {
      box.querySelectorAll(".pp-nc-mode button").forEach(b => { const on = b.dataset.m === mode; b.classList.toggle("on", on); b.setAttribute("aria-checked", on); });
      box.classList.toggle("off", !mode); box.classList.toggle("grad", mode === "grad" || mode === "grad3"); box.classList.toggle("grad3", mode === "grad3");
      picks.forEach((pk, i) => {
        const [color, hex] = pk.querySelectorAll("input");
        if (document.activeElement !== hex) hex.value = cols[i];
        color.value = norm(cols[i]) || "#ffffff";
        hex.classList.toggle("bad", !norm(cols[i]));
      });
      pv.textContent = nameNow();
      const c = cols.map(norm).slice(0, count());
      if (paint) paint(pv, mode ? c[0] : null, c[1] || null, c[2] || null);
      else if (typeof HUB_SETTINGS !== "undefined") HUB_SETTINGS.paintName(pv, mode ? c[0] : null, c[1] || null, c[2] || null);
      warn.hidden = !mode || (warnIf ? !warnIf(c.filter(Boolean), lum) : lightRow || !c.some(x => x && lum(x) < .05));
    }
    box.querySelector(".pp-nc-mode").addEventListener("click", e => { const b = e.target.closest("button"); if (b) { mode = b.dataset.m; draw(); } });
    picks.forEach((pk, i) => {
      const [color, hex] = pk.querySelectorAll("input");
      color.addEventListener("input", () => { cols[i] = color.value; if (!mode) mode = "solid"; draw(); });
      hex.addEventListener("input", () => { cols[i] = hex.value.trim(); if (norm(cols[i]) && !mode) mode = "solid"; draw(); });
      hex.addEventListener("blur", () => { const n = norm(hex.value); if (n) { cols[i] = n; draw(); } });
    });
    box.querySelector(".pp-nc-swap").addEventListener("click", () => { const n = count(); cols.splice(0, n, ...cols.slice(0, n).reverse()); draw(); });
    const form = box.closest("form"), disp = form && form.elements.display; if (disp) disp.addEventListener("input", draw);
    draw();
    return {
      value() {
        if (!mode) return { c1: null, c2: null, c3: null };
        const c = cols.map(norm).slice(0, count());
        if (c.some(x => !x)) return { bad: true };
        return { c1: c[0], c2: c[1] || null, c3: c[2] || null };
      }
    };
  }

  /* ================= Profile picture (account page) =================
     The picture is cropped to a square and shrunk to 256 x 256 in the browser before it's uploaded,
     so it's small and quick to load on the leaderboards. Without one, the Discord picture is used. */
  // a picture file -> a 256 x 256 square (WEBP, or JPG where WEBP can't be made)
  function shrinkPicture(file) {
    return new Promise((resolve, reject) => {
      const img = new Image(), src = URL.createObjectURL(file);
      img.onload = () => {
        const side = Math.min(img.naturalWidth, img.naturalHeight), c = document.createElement("canvas");
        c.width = c.height = 256;
        const g = c.getContext("2d");
        g.imageSmoothingQuality = "high";
        g.drawImage(img, (img.naturalWidth - side) / 2, (img.naturalHeight - side) / 2, side, side, 0, 0, 256, 256);
        URL.revokeObjectURL(src);
        c.toBlob(b => b && b.type === "image/webp" ? resolve(b) : c.toBlob(j => j ? resolve(j) : reject(new Error("no image")), "image/jpeg", 0.9), "image/webp", 0.88);
      };
      img.onerror = () => { URL.revokeObjectURL(src); reject(new Error("unreadable")); };
      img.src = src;
    });
  }

  /* ================= Profile background (account page) =================
     A discipline look or the player's own picture, saved as soon as it's picked. The picture is shrunk in the
     browser (at most 1920 x 1200) before it's uploaded. The last uploaded picture is kept, so switching to a
     discipline look and back doesn't need a new upload. */
  function shrinkBackground(file) {
    return new Promise((resolve, reject) => {
      const img = new Image(), src = URL.createObjectURL(file);
      img.onload = () => {
        const k = Math.min(1, 1920 / img.naturalWidth, 1200 / img.naturalHeight);
        const c = document.createElement("canvas");
        c.width = Math.max(1, Math.round(img.naturalWidth * k)); c.height = Math.max(1, Math.round(img.naturalHeight * k));
        const g = c.getContext("2d"); g.imageSmoothingQuality = "high"; g.drawImage(img, 0, 0, c.width, c.height);
        URL.revokeObjectURL(src);
        const tryQ = q => c.toBlob(b => {
          if (!b) return reject(new Error("no image"));
          if (b.size > 1900000 && q > 0.5) return tryQ(q - 0.15);   // keep it under the 2 MB storage limit
          resolve(b);
        }, "image/webp", q);
        c.toBlob(b => b && b.type === "image/webp" ? tryQ(0.82) : c.toBlob(j => j ? resolve(j) : reject(new Error("no image")), "image/jpeg", 0.85), "image/webp", 0.82);
      };
      img.onerror = () => { URL.revokeObjectURL(src); reject(new Error("unreadable")); };
      img.src = src;
    });
  }

  function wireBackground(box, { sb, user, p }) {
    if (!box) return;
    const msg = box.querySelector(".pp-bg-msg"), up = box.querySelector("input[type=file]");
    const own = box.querySelector('.pp-bg-sw[data-bg="custom"]');
    const draw = () => {
      const cur = p.bg_style === "custom" && !p.bg_path ? "" : (p.bg_style || "");
      box.querySelectorAll(".pp-bg-sw").forEach(b => { const on = b.dataset.bg === cur; b.classList.toggle("on", on); b.setAttribute("aria-checked", on); });
      const th = own.querySelector(".pp-bg-th");
      th.style.backgroundImage = p.bg_path ? `url("${P.pictureUrl(p.bg_path).replace(/"/g, "%22")}")` : "";
      th.classList.toggle("has", !!p.bg_path);
      bin.hidden = !p.bg_path;
    };
    // trash bin on your own picture (top right, like the one on Latest world records): click twice to delete it
    const cell = document.createElement("span"); cell.className = "pp-bg-cell";
    own.replaceWith(cell); cell.appendChild(own);
    const bin = document.createElement("button");
    bin.type = "button"; bin.className = "rr-bin pp-bg-bin"; bin.title = "Delete your background picture";
    bin.setAttribute("aria-label", "Delete your background picture"); bin.dataset.nosound = "";
    bin.innerHTML = `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 3h6l1 2h4v2H4V5h4l1-2zm-3 6h12l-1 12H7L6 9zm4 2v8h2v-8h-2zm4 0v8h2v-8h-2z"/></svg><span>Delete?</span>`;
    cell.appendChild(bin);
    bin.addEventListener("click", async e => {
      e.preventDefault(); e.stopPropagation();
      if (!bin.classList.contains("sure")) { bin.classList.add("sure"); setTimeout(() => bin.classList.remove("sure"), 4000); return; }
      bin.disabled = true; msg.textContent = "Deleting…";
      const wasOn = p.bg_style === "custom";
      const ok = await save(wasOn ? "" : p.bg_style, null);   // also removes the file from storage
      bin.disabled = false; bin.classList.remove("sure");
      if (ok) msg.textContent = wasOn ? "Background picture deleted ✓ Your page is back to Default." : "Background picture deleted ✓";
    });
    draw();
    async function save(style, path) {
      const changes = { bg_style: style || null, updated_at: new Date().toISOString() };
      if (path !== undefined) changes.bg_path = path;
      const old = p.bg_path;
      const { error } = await sb.from("profiles").update(changes).eq("id", user.id);
      if (error) { msg.textContent = /bg_/i.test(error.message || "") ? "Backgrounds aren't switched on yet (Supabase profile backgrounds update needed)." : "Couldn't save it. Try again."; return false; }
      p.bg_style = style || null;
      if (path !== undefined) { p.bg_path = path; if (old && old !== path) sb.storage.from("avatars").remove([old]).catch(() => {}); }
      draw();
      return true;
    }
    box.querySelectorAll(".pp-bg-sw").forEach(b => b.onclick = async () => {
      const id = b.dataset.bg;
      if (id === "custom" && !p.bg_path) { up.click(); return; }
      if (id === (p.bg_style || "")) return;
      msg.textContent = "Saving…";
      if (await save(id)) msg.textContent = `Saved ✓ ${id ? P.BACKGROUNDS.find(x => x.id === id).name : "Default"} background`;
    });
    up.onchange = async () => {
      const file = up.files[0]; up.value = "";
      if (!file) return;
      if (!/^image\/(png|jpeg|webp)$/.test(file.type)) { msg.textContent = "Use a PNG, JPG or WEBP picture."; return; }
      if (file.size > 15 * 1048576) { msg.textContent = "That picture is bigger than 15 MB. Try a smaller one."; return; }
      msg.textContent = "Uploading…";
      let blob;
      try { blob = await shrinkBackground(file); } catch (e) { msg.textContent = "Couldn't read that picture. Try another one."; return; }
      const path = `${user.id}/bg-${Date.now()}.${blob.type === "image/webp" ? "webp" : "jpg"}`;
      const { error } = await sb.storage.from("avatars").upload(path, blob, { contentType: blob.type, upsert: false, cacheControl: "31536000" });
      if (error) { msg.textContent = "Couldn't upload it. Try again."; return; }
      if (await save("custom", path)) msg.textContent = "Saved ✓ Your picture is now your background.";
      else sb.storage.from("avatars").remove([path]).catch(() => {});
    };
  }

  function wirePicture(box, { sb, user, p }) {
    const prev = box.querySelector(".pp-pic-prev"), msg = box.querySelector(".pp-pic-msg");
    const up = box.querySelector("input[type=file]"), reset = box.querySelector(".pp-pic-reset");
    const initials = esc((p.display_name || p.discord_name || "?").slice(0, 2).toUpperCase());
    const draw = () => {
      const url = P.avatarFor(p);
      prev.innerHTML = url ? `<img src="${esc(url)}" alt="Your picture" referrerpolicy="no-referrer">` : `<i>${initials}</i>`;
      reset.hidden = !p.avatar_path;
      // the big picture at the top of the account page and the top bar
      const big = document.querySelector(".pf-card .pf-av");
      if (big) big.innerHTML = url ? `<img src="${esc(url)}" alt="" referrerpolicy="no-referrer">` : initials;
      if (window.HUB_ACCOUNT) HUB_ACCOUNT.setPicture(p.avatar_path ? url : null, user);
    };
    draw();

    const shrink = shrinkPicture;
    async function setPath(path) {
      const old = p.avatar_path;
      const { error } = await sb.from("profiles").update({ avatar_path: path, updated_at: new Date().toISOString() }).eq("id", user.id);
      if (error) return false;
      p.avatar_path = path;
      if (old && old !== path) sb.storage.from("avatars").remove([old]).catch(() => {});   // tidy up the old file
      P.forget(); draw();
      return true;
    }

    up.onchange = async () => {
      const file = up.files[0]; up.value = "";
      if (!file) return;
      if (!/^image\/(png|jpeg|webp|gif)$/.test(file.type)) { msg.textContent = "Use a PNG, JPG, WEBP or GIF picture."; return; }
      if (file.size > 10 * 1048576) { msg.textContent = "That picture is bigger than 10 MB. Try a smaller one."; return; }
      msg.textContent = "Uploading…";
      let blob;
      try { blob = await shrink(file); } catch (e) { msg.textContent = "Couldn't read that picture. Try another one."; return; }
      const path = `${user.id}/${Date.now()}.${blob.type === "image/webp" ? "webp" : "jpg"}`;
      const { error } = await sb.storage.from("avatars").upload(path, blob, { contentType: blob.type, upsert: false, cacheControl: "31536000" });
      if (error) { msg.textContent = "Couldn't upload it. Try again."; return; }
      msg.textContent = (await setPath(path)) ? "Saved ✓ It can take a few minutes to show on the leaderboards." : "Couldn't save it. Try again.";
    };
    reset.onclick = async () => {
      msg.textContent = "Saving…";
      msg.textContent = (await setPath(null)) ? "Back to your Discord picture ✓" : "Couldn't save it. Try again.";
    };
  }

  return { mountAccount, adminLink, mountAdmin, mountTies, tiesLink, mountProfileEdit };
})();
