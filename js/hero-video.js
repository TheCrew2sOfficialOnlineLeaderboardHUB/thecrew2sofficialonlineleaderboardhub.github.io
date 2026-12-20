/* Home page intro video (YouTube, in the hero): loops it without YouTube's playlist buttons.
   The usual way to loop an embed (loop=1&playlist=<same video>) turns it into a one-video playlist, and
   YouTube then shows its previous / pause / next buttons whenever the playlist starts or restarts.
   So the embed has no playlist, and this script loops it instead: just before the end it jumps back to the
   start and keeps playing (before YouTube's end screen with other videos can appear).
   Talks to the player with YouTube's postMessage API (enablejsapi=1 on the embed), no extra script needed. */
(function () {
  const frame = document.querySelector(".d-hero .bgvid iframe");
  if (!frame) return;
  const RESTART_BEFORE = 0.6;   // seconds before the end
  let time = 0, length = 0, ready = false, restarting = false;
  const send = (func, args) => { try { frame.contentWindow.postMessage(JSON.stringify({ event: "command", func, args: args || [] }), "*"); } catch (e) {} };
  const restart = () => {
    if (restarting) return;
    restarting = true;
    send("seekTo", [0, true]); send("playVideo");
    setTimeout(() => { restarting = false; }, 1500);
  };
  const fromYouTube = e => {
    let host = ""; try { host = new URL(e.origin).hostname; } catch (x) { return; }
    if (!/(^|\.)youtube(-nocookie)?\.com$/.test(host) || e.source !== frame.contentWindow) return;
    let d; try { d = typeof e.data === "string" ? JSON.parse(e.data) : e.data; } catch (x) { return; }
    if (!d || !d.event) return;
    ready = true;
    const info = d.info || {};
    if (typeof info.currentTime === "number") time = info.currentTime;
    if (typeof info.duration === "number" && info.duration > 0) length = info.duration;
    if (info.playerState === 0 || (length && time >= length - RESTART_BEFORE)) restart();   // 0 = ended
  };
  window.addEventListener("message", fromYouTube);
  // ask the player to send its time (repeat until it answers: it may not be loaded yet)
  const listen = () => { try { frame.contentWindow.postMessage(JSON.stringify({ event: "listening", id: 1, channel: "widget" }), "*"); } catch (e) {} };
  let tries = 0;
  const knock = setInterval(() => { if (ready || ++tries > 40 || !frame.isConnected) { clearInterval(knock); return; } listen(); }, 250);
  frame.addEventListener("load", listen);
  const stop = setInterval(() => { if (!frame.isConnected) { window.removeEventListener("message", fromYouTube); clearInterval(stop); clearInterval(knock); } }, 2000);
})();
