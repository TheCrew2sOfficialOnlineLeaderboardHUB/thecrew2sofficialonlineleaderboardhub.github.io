/* Diagonal stripe background for dark pages (homepage, Bosses). Needs <svg id="stripes"> inside .stage */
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
