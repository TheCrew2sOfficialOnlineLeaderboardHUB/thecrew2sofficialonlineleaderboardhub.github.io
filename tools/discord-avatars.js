/* Discord pictures follow Discord. Every time the record checker runs (every 10 minutes, often less often on GitHub), it asks Discord (with your bot) for the
   current picture of every account that has Discord linked, and saves any that changed to Supabase, so the site
   never keeps showing an old picture after a player changes theirs on Discord.

   Uses the same GitHub secrets as the record alerts (HUB_ALERTS_KEY and DISCORD_BOT_TOKEN) and needs
   supabase/discord-pictures.sql run once. Without them it just skips. */
const fs = require("fs"), path = require("path");
const ROOT = path.join(__dirname, "..");

function supabaseConfig() {
  const src = fs.readFileSync(path.join(ROOT, "js/account-config.js"), "utf8");
  const url = (src.match(/url:\s*"([^"]+)"/) || [])[1], anonKey = (src.match(/anonKey:\s*"([^"]+)"/) || [])[1];
  return url && anonKey ? { url, anonKey } : null;
}

// the picture link, the same way Discord sign-in gives it to the site
function pictureUrl(id, hash) {
  if (hash) return `https://cdn.discordapp.com/avatars/${id}/${hash}.${hash.startsWith("a_") ? "gif" : "png"}`;
  let n = 0;
  try { n = Number((BigInt(id) >> 22n) % 6n); } catch (e) {}
  return `https://cdn.discordapp.com/embed/avatars/${n}.png`;   // no picture set: Discord's default one
}
const hashOf = u => (String(u || "").match(/\/avatars\/\d+\/([A-Za-z0-9_]+)\./) || [])[1] || "";

async function discordUser(token, id) {
  for (let attempt = 0; attempt < 3; attempt++) {
    const res = await fetch("https://discord.com/api/v10/users/" + id, {
      headers: { Authorization: "Bot " + token, "User-Agent": "LeaderboardHUB-pictures (github.io, 1.0)" } });
    if (res.status === 429) { const j = await res.json().catch(() => ({})); await new Promise(r => setTimeout(r, (j.retry_after || 1) * 1000 + 200)); continue; }
    return res.ok ? res.json() : null;
  }
  return null;
}

async function updatePictures({ force = false, fetchImpl } = {}) {
  if (fetchImpl) global.fetch = fetchImpl;   // tests
  const secret = process.env.HUB_ALERTS_KEY, token = process.env.DISCORD_BOT_TOKEN;
  if (!secret || !token) { console.log("Discord pictures: not set up (HUB_ALERTS_KEY / DISCORD_BOT_TOKEN secrets missing), skipped."); return { updated: 0 }; }
  const cfg = supabaseConfig();
  if (!cfg) return { updated: 0 };
  const rpc = (name, body) => fetch(cfg.url + "/rest/v1/rpc/" + name, {
    method: "POST", headers: { apikey: cfg.anonKey, "Content-Type": "application/json" }, body: JSON.stringify(body) });

  const res = await rpc("avatar_targets", { key: secret });
  if (!res.ok) {
    const body = await res.text().catch(() => "");
    let msg = body;
    try { const j = JSON.parse(body); msg = [j.message, j.hint, j.details].filter(Boolean).join(" | "); } catch (e) {}
    console.log("Discord pictures: Supabase said no (" + res.status + "): " + msg);
    if (/not allowed/i.test(msg)) console.log("Discord pictures: the HUB_ALERTS_KEY GitHub secret doesn't match the key in Supabase (the one supabase/record-alerts.sql shows).");
    else if (/could not find|does not exist|schema cache/i.test(msg)) console.log("Discord pictures: run supabase/discord-pictures.sql in the Supabase SQL editor.");
    return { updated: 0 };
  }
  const targets = await res.json();
  let updated = 0;
  for (const t of targets) {
    if (!/^\d+$/.test(String(t.discord_id || ""))) continue;
    const u = await discordUser(token, t.discord_id);
    if (!u) continue;
    const now = pictureUrl(u.id || t.discord_id, u.avatar);
    const same = u.avatar ? hashOf(t.avatar_url) === u.avatar : t.avatar_url === now;
    if (same) continue;
    const s = await rpc("set_discord_avatar", { key: secret, uid: t.user_id, url: now });
    if (s.ok) { updated++; console.log(`Discord pictures: updated ${u.global_name || u.username || t.discord_id}.`); }
    else console.log(`Discord pictures: couldn't save ${u.global_name || u.username || t.discord_id} (${s.status}): ` + (await s.text().catch(() => "")).slice(0, 200));
  }
  console.log(`Discord pictures: checked ${targets.length}, updated ${updated}.`);
  return { updated };
}
module.exports = { updatePictures, pictureUrl };

if (require.main === module) updatePictures({ force: true }).then(() => process.exit(0), e => { console.error(e); process.exit(1); });
