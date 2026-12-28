/* "Your record was beaten" alerts, sent by the record checker after it finds new world records.
   For each record that changed hands, it asks Supabase which Discord account the OLD holder's name is
   verified to (only players who left alerts on), and your bot sends them a DM with the new record.

   Needs two GitHub repository secrets (Settings -> Secrets and variables -> Actions):
     HUB_ALERTS_KEY     the key shown by supabase/record-alerts.sql
     DISCORD_BOT_TOKEN  your bot's token (Discord Developer Portal -> your app -> Bot)
   Without them it just skips the alerts. The Supabase address and public key are read from
   js/account-config.js. A player only gets the DM if they share a server with the bot and
   allow DMs from server members. */
const fs = require("fs"), path = require("path");
const ROOT = path.join(__dirname, "..");
const SITE = "https://thecrew2sofficialonlineleaderboardhub.github.io/";
const key = n => String(n || "").replace(/\s+/g, " ").trim().toLowerCase();   // exact names, like js/players.js
const platformOf = p => /xbox/i.test(p) ? "Xbox" : /play\s*station|^ps/i.test(p) ? "Playstation" : /^pc\b/i.test(String(p || "").trim()) ? "PC" : "";
// a verified name: plain, or "Name (Platform)" for a name different players share on different platforms
const findId = (who, n, pf) => who.get(key(n)) || (platformOf(pf) ? who.get(key(n + " (" + platformOf(pf) + ")")) : undefined);

function supabaseConfig() {
  const src = fs.readFileSync(path.join(ROOT, "js/account-config.js"), "utf8");
  const url = (src.match(/url:\s*"([^"]+)"/) || [])[1], anonKey = (src.match(/anonKey:\s*"([^"]+)"/) || [])[1];
  return url && anonKey ? { url, anonKey } : null;
}

async function discord(token, method, route, body) {
  for (let attempt = 0; attempt < 3; attempt++) {
    const res = await fetch("https://discord.com/api/v10" + route, {
      method, headers: { Authorization: "Bot " + token, "Content-Type": "application/json", "User-Agent": "LeaderboardHUB-alerts (github.io, 1.0)" },
      body: body ? JSON.stringify(body) : undefined
    });
    if (res.status === 429) { const j = await res.json().catch(() => ({})); await new Promise(r => setTimeout(r, (j.retry_after || 1) * 1000 + 200)); continue; }
    return { ok: res.ok, status: res.status, json: await res.json().catch(() => ({})) };
  }
  return { ok: false, status: 429, json: {} };
}

/* alerts: [{ slug, title, image, color, holder, newResult, prevHolder, prevResult }] */
async function sendAlerts(alerts, { fetchImpl } = {}) {
  if (fetchImpl) global.fetch = fetchImpl;   // tests
  const secret = process.env.HUB_ALERTS_KEY, token = process.env.DISCORD_BOT_TOKEN;
  if (!alerts.length) return { sent: 0 };
  if (!secret || !token) { console.log("Record alerts: not set up (HUB_ALERTS_KEY / DISCORD_BOT_TOKEN secrets missing), skipped."); return { sent: 0 }; }
  const cfg = supabaseConfig();
  if (!cfg) { console.log("Record alerts: js/account-config.js has no Supabase details, skipped."); return { sent: 0 }; }

  const res = await fetch(cfg.url + "/rest/v1/rpc/alert_targets", {
    method: "POST", headers: { apikey: cfg.anonKey, "Content-Type": "application/json" }, body: JSON.stringify({ key: secret }) });
  if (!res.ok) { console.log("Record alerts: Supabase refused the key (" + res.status + "), skipped."); return { sent: 0 }; }
  const who = new Map((await res.json()).map(t => [t.name_key, t.discord_id]));

  let sent = 0;
  for (const a of alerts) {
    const id = findId(who, a.prevHolder, a.prevPlatform);
    if (!id) continue;                                // old holder isn't a verified player (or switched alerts off)
    if (findId(who, a.holder, a.platform) === id) continue;      // beaten by their own other name: no alert
    const dm = await discord(token, "POST", "/users/@me/channels", { recipient_id: id });
    if (!dm.ok) { console.log(`Record alerts: couldn't open a DM with ${a.prevHolder} (${dm.status}).`); continue; }
    const msg = await discord(token, "POST", `/channels/${dm.json.id}/messages`, { embeds: [{
      title: "Your world record was beaten",
      url: SITE + "r/" + a.slug + ".html",
      description: `**${a.holder}** just took your **${a.title}** world record.\n\nNew record: **${a.newResult}**\nYour record: ${a.prevResult}`,
      color: parseInt(String(a.color || "#ffcf1a").replace("#", ""), 16),
      thumbnail: a.image ? { url: SITE + a.image } : undefined,
      footer: { text: "The Crew 2's Official Online Leaderboard HUB\nTurn notifications off in your website account settings" }
    }] });
    if (msg.ok) { sent++; console.log(`Record alerts: told ${a.prevHolder} about ${a.slug}.`); }
    else console.log(`Record alerts: DM to ${a.prevHolder} failed (${msg.status}). They may have DMs from server members turned off.`);
  }
  return { sent };
}
module.exports = { sendAlerts };
