/* Homepage only: intro video controls and the diagonal stripe background. */
/* ---------- Intro video (YouTube player with our own controls, like the Wix player) ---------- */
const VIDEO_ID = "Bm830T3fBVA";
const vBox = document.getElementById("video");
const vPlay = document.getElementById("vPlay");
const vMute = document.getElementById("vMute");
const vTime = document.getElementById("vTime");
const vFill = document.getElementById("vFill");
const vBar = document.getElementById("vBar");
let player = null, ready = false, userPaused = false, uiTimer;

const fmt = t => { t = Math.max(0, Math.floor(t || 0)); return Math.floor(t / 60) + ":" + String(t % 60).padStart(2, "0"); };

function fitVideo() {
  if (!player || !player.getIframe) return;
  const f = player.getIframe(), r = vBox.getBoundingClientRect(), ar = 16 / 9;
  let w = r.width, h = w / ar;
  if (h < r.height) { h = r.height; w = h * ar; }
  f.style.width = w + "px"; f.style.height = h + "px";
}
function setPaused(p) {
  vBox.classList.toggle("paused", p);
  vPlay.querySelector(".i-play").style.display = p ? "" : "none";
  vPlay.querySelector(".i-pause").style.display = p ? "none" : "";
  vPlay.setAttribute("aria-label", p ? "Play" : "Pause");
}
function setMutedIcon() {
  if (!ready) return;
  const m = player.isMuted();
  vMute.querySelector(".i-muted").style.display = m ? "" : "none";
  vMute.querySelector(".i-sound").style.display = m ? "none" : "";
  vMute.setAttribute("aria-label", m ? "Unmute" : "Mute");
}
function tick() {
  if (!ready) return;
  const cur = player.getCurrentTime(), dur = player.getDuration();
  vTime.textContent = fmt(cur) + " / " + fmt(dur);
  vFill.style.width = dur ? (cur / dur * 100) + "%" : "0";
}
function togglePlay() {
  if (!ready) return;
  if (player.getPlayerState() === YT.PlayerState.PLAYING) { userPaused = true; player.pauseVideo(); }
  else { userPaused = false; player.playVideo(); }
}
function showUiBriefly() {
  vBox.classList.add("show-ui");
  clearTimeout(uiTimer);
  uiTimer = setTimeout(() => vBox.classList.remove("show-ui"), 2500);
}

window.onYouTubeIframeAPIReady = function () {
  player = new YT.Player("ytPlayer", {
    videoId: VIDEO_ID,
    host: "https://www.youtube-nocookie.com",
    playerVars: { autoplay: 1, mute: 1, controls: 0, loop: 1, playlist: VIDEO_ID, rel: 0,
                  playsinline: 1, modestbranding: 1, iv_load_policy: 3, disablekb: 1, fs: 0 },
    events: {
      onReady: e => { ready = true; fitVideo(); e.target.mute(); e.target.playVideo(); setMutedIcon(); tick(); setInterval(tick, 250); },
      onStateChange: e => {
        if (e.data === YT.PlayerState.PLAYING) setPaused(false);
        else if (e.data === YT.PlayerState.PAUSED) setPaused(true);
        else if (e.data === YT.PlayerState.ENDED) { player.seekTo(0); player.playVideo(); }
      }
    }
  });
};
const api = document.createElement("script");
api.src = "https://www.youtube.com/iframe_api";
document.head.appendChild(api);

document.getElementById("vHit").addEventListener("click", () => { togglePlay(); showUiBriefly(); });
vPlay.addEventListener("click", togglePlay);
document.getElementById("vRestart").addEventListener("click", () => { if (ready) { player.seekTo(0, true); userPaused = false; player.playVideo(); } });
document.getElementById("vNext").addEventListener("click", () => { if (ready) player.seekTo(Math.min(player.getCurrentTime() + 10, player.getDuration() - 0.5), true); });
vMute.addEventListener("click", () => { if (!ready) return; player.isMuted() ? player.unMute() : player.mute(); setTimeout(setMutedIcon, 50); });
vBar.addEventListener("click", e => {
  if (!ready) return;
  const r = vBar.getBoundingClientRect();
  player.seekTo((e.clientX - r.left) / r.width * player.getDuration(), true); tick();
});
vBar.addEventListener("keydown", e => {
  if (!ready || (e.key !== "ArrowLeft" && e.key !== "ArrowRight")) return;
  e.preventDefault(); player.seekTo(player.getCurrentTime() + (e.key === "ArrowRight" ? 5 : -5), true);
});
document.getElementById("vYouTube").addEventListener("click", function () {
  if (ready) this.href = "https://www.youtube.com/watch?v=" + VIDEO_ID + "&t=" + Math.floor(player.getCurrentTime()) + "s";
  if (ready && !userPaused) { player.pauseVideo(); }
});
document.getElementById("vFull").addEventListener("click", () => {
  const fsEl = document.fullscreenElement || document.webkitFullscreenElement;
  if (fsEl) (document.exitFullscreen || document.webkitExitFullscreen).call(document);
  else (vBox.requestFullscreen || vBox.webkitRequestFullscreen).call(vBox);
});
["fullscreenchange", "webkitfullscreenchange"].forEach(ev => document.addEventListener(ev, () => setTimeout(fitVideo, 60)));
window.addEventListener("resize", fitVideo);
vBox.addEventListener("touchstart", showUiBriefly, { passive: true });
/* Browsers can pause the video in a background tab; resume it when you come back
   (unless you paused it yourself). */
document.addEventListener("visibilitychange", () => {
  if (document.visibilityState === "visible" && ready && !userPaused) player.playVideo();
});

/* ---------- Diagonal stripe background ---------- */
const COLORS = ["#ffffff", "#04c4f0", "#e41a52", "#f17a21", "#f8d915"];
function rng(seed) { return () => (seed = (seed * 16807) % 2147483647) / 2147483647; }
function drawStripes() {
  const svg = document.getElementById("stripes");
  const stage = svg.parentElement;
  const w = stage.clientWidth, h = stage.clientHeight;
  const rand = rng(20251205);
  const ns = "http://www.w3.org/2000/svg";
  svg.setAttribute("viewBox", `0 0 ${w} ${h}`);
  svg.innerHTML = "";
  const count = Math.round((w * h) / 26000);
  for (let i = 0; i < count; i++) {
    const x = rand() * (w + h) - h * 0.5;
    const y = rand() * (h + 200);
    const len = 160 + rand() * 520;
    const d = len / Math.SQRT2;
    const pair = rand() < 0.5;
    const color = COLORS[1 + Math.floor(rand() * 4)];
    const lines = pair
      ? [{ c: "#ffffff", o: 0, w: 4 }, { c: color, o: 26 + rand() * 16, w: 6 }]
      : [{ c: rand() < 0.25 ? "#ffffff" : color, o: 0, w: rand() < 0.5 ? 4 : 5 }];
    const shift = (rand() - 0.5) * 60;
    for (const l of lines) {
      const el = document.createElementNS(ns, "line");
      const sx = x + l.o, sy = y;
      el.setAttribute("x1", sx); el.setAttribute("y1", sy);
      el.setAttribute("x2", sx + d + (l.o ? shift : 0)); el.setAttribute("y2", sy - d - (l.o ? shift : 0));
      el.setAttribute("stroke", l.c); el.setAttribute("stroke-width", l.w);
      svg.appendChild(el);
    }
  }
}
let t; window.addEventListener("resize", () => { clearTimeout(t); t = setTimeout(drawStripes, 120); });
window.addEventListener("load", drawStripes);
drawStripes();
