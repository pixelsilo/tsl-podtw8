// Fit the site plan's two ovals directly to the image: the lilac oval (everything inside it is
// lilac, map or blue) and the orange oval (orange or blue inside). Nelder-Mead on a 1/4 size class
// map, maximising pixel agreement. Writes out/shapes.json and a check render.
const sharp = require("../fontpkg/node_modules/sharp");
const fs = require("fs");
const S = 4;

const near = (r, g, b, c, t) => Math.abs(r - c[0]) + Math.abs(g - c[1]) + Math.abs(b - c[2]) < t;
const PLUM = [80, 27, 72], LILAC = [242, 234, 244], ORANGE = [225, 123, 96], BLUE = [168, 204, 222];

function nelderMead(f, x0, steps, iters = 1500) {
  const n = x0.length;
  let pts = [x0.slice()];
  for (let i = 0; i < n; i++) { const p = x0.slice(); p[i] += steps[i]; pts.push(p); }
  let vals = pts.map(f);
  for (let k = 0; k < iters; k++) {
    const idx = vals.map((v, i) => i).sort((a, b) => vals[a] - vals[b]);
    pts = idx.map((i) => pts[i]); vals = idx.map((i) => vals[i]);
    const c = new Array(n).fill(0);
    for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) c[j] += pts[i][j] / n;
    const at = (t) => c.map((cj, j) => cj + t * (pts[n][j] - cj));
    const xr = at(-1), fr = f(xr);
    if (fr < vals[0]) { const xe = at(-2), fe = f(xe); if (fe < fr) { pts[n] = xe; vals[n] = fe; } else { pts[n] = xr; vals[n] = fr; } }
    else if (fr < vals[n - 1]) { pts[n] = xr; vals[n] = fr; }
    else { const xc = at(0.5), fc = f(xc);
      if (fc < vals[n]) { pts[n] = xc; vals[n] = fc; }
      else for (let i = 1; i <= n; i++) { pts[i] = pts[i].map((v, j) => pts[0][j] + 0.5 * (v - pts[0][j])); vals[i] = f(pts[i]); } }
  }
  return { x: pts[0], v: vals[0] };
}

(async () => {
  const { data, info } = await sharp("siteplan.webp").removeAlpha().resize(600, 598, { fit: "fill" }).raw().toBuffer({ resolveWithObject: true });
  const W = info.width, H = info.height, CH = info.channels;
  // 1 plum, 2 inside-lens (lilac/map), 3 orange, 4 blue, 0 unknown (development, edges)
  const cls = new Uint8Array(W * H);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const p = y * W + x, r = data[p * CH], g = data[p * CH + 1], b = data[p * CH + 2];
    const inDev = x > 150 && x < 500 && y > 90 && y < 470; // the development: its outlines are plum too
    if (near(r, g, b, ORANGE, 30)) cls[p] = 3;
    else if (near(r, g, b, BLUE, 30)) cls[p] = 4;
    else if (near(r, g, b, PLUM, 30)) cls[p] = inDev ? 0 : 1;
    else cls[p] = 2; // lilac or map: inside the lilac oval
  }
  const inside = (e, x, y) => {
    const t = (e[4] * Math.PI) / 180, c = Math.cos(t), s = Math.sin(t);
    const dx = x - e[0], dy = y - e[1];
    const u = (dx * c + dy * s) / e[2], v = (-dx * s + dy * c) / e[3];
    return u * u + v * v <= 1;
  };
  const cost = (wantIn, wantOut) => (e) => {
    if (e[2] < 10 || e[3] < 10) return 1e9;
    let bad = 0;
    for (let y = 0; y < H; y += 2) for (let x = 0; x < W; x += 2) {
      const k = cls[y * W + x];
      if (!k) continue;
      const i = inside(e, x, y);
      if ((wantIn.includes(k) && !i) || (wantOut.includes(k) && i)) bad++;
    }
    return bad;
  };
  const best = (f, starts, steps) => starts.map((s) => nelderMead(f, s, steps)).sort((a, b) => a.v - b.v)[0];
  const lensF = cost([2, 4], [1, 3]);
  const lens = best(lensF, [[400, 400, 380, 600, 40], [450, 350, 450, 700, 35], [350, 420, 330, 520, 45], [500, 450, 500, 800, 30]], [60, 60, 80, 80, 10]);
  const orF = cost([3, 4], [1, 2]);
  const orange = best(orF, [[-300, 50, 270, 500, -55], [-200, 100, 250, 450, -50], [-350, 0, 300, 550, -60]], [60, 60, 60, 60, 10]);
  const toFull = (e) => ({ cx: e[0] * S, cy: e[1] * S, rx: e[2] * S, ry: e[3] * S, deg: e[4] });
  const out = { lens: toFull(lens.x), orange: toFull(orange.x), miss: { lens: lens.v, orange: orange.v } };
  console.log(JSON.stringify(out, null, 1));
  fs.writeFileSync("out/shapes.json", JSON.stringify(out));

  // check render at full size, original on top at 50% to compare edges
  const el = (e, fill) => `<ellipse cx="${e.cx}" cy="${e.cy}" rx="${e.rx}" ry="${e.ry}" transform="rotate(${e.deg} ${e.cx} ${e.cy})" fill="${fill}"/>`;
  const L = out.lens, O = out.orange;
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="2400" height="2390">
    <defs><clipPath id="l">${el(L, "#000")}</clipPath></defs>
    <rect width="2400" height="2390" fill="rgb(80,27,72)"/>${el(L, "rgb(242,234,244)")}${el(O, "rgb(225,123,96)")}
    <g clip-path="url(#l)">${el(O, "rgb(168,204,222)")}</g></svg>`;
  fs.writeFileSync("out/shapes-orig.svg", svg);
  const render = await sharp(Buffer.from(svg)).png().toBuffer();
  const origHalf = await sharp("siteplan.webp").ensureAlpha(0.5).png().toBuffer();
  await sharp(render).composite([{ input: origHalf }]).resize(700).png().toFile("out/fit-check.png");
})();
