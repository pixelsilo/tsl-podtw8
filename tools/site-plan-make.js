// Builds images/site-plan-wide.webp and images/site-plan-building.png from the original square
// site plan. Run tools/site-plan-fit.js first (it writes out/shapes.json). Run from a scratch folder
// holding siteplan.webp (the Webflow site plan asset) with sharp installed; adjust the require path.
const sharp = require("../fontpkg/node_modules/sharp");
const fs = require("fs");

const W = 3840, H = 2390;          // wide canvas
const OW = 2400, OH = 2390;        // original
const X0 = 480;                    // original's left edge on the canvas (development centred)
const CX = 1440, CY = 1147;        // development centre in original coords
const LILAC = "rgb(242,234,244)", PLUM = "rgb(80,27,72)", ORANGE = "rgb(225,123,96)", BLUE = "rgb(168,204,222)";

(async () => {
  fs.mkdirSync("out", { recursive: true });
  const orig = sharp("siteplan.webp").ensureAlpha();

  // 1. Fade only the right edge, where the original drawing runs out; everywhere else the map
  // stays as drawn (top, bottom and left already sit inside the original's own shapes).
  const fade = Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${OW}" height="${OH}">
    <defs><linearGradient id="g" x1="0" y1="0" x2="${OW}" y2="0" gradientUnits="userSpaceOnUse">
      <stop offset="0" stop-color="#fff" stop-opacity="1"/>
      <stop offset="0.8" stop-color="#fff" stop-opacity="1"/>
      <stop offset="1" stop-color="#fff" stop-opacity="0"/>
    </linearGradient></defs>
    <rect width="${OW}" height="${OH}" fill="url(#g)"/></svg>`);
  const F = JSON.parse(fs.readFileSync("out/shapes.json", "utf8"));
  const lensMask = Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${OW}" height="${OH}">
    <ellipse cx="${F.lens.cx}" cy="${F.lens.cy}" rx="${F.lens.rx}" ry="${F.lens.ry}" transform="rotate(${F.lens.deg} ${F.lens.cx} ${F.lens.cy})" fill="#fff"/></svg>`);
  const fadedFull = await orig.clone().composite([{ input: fade, blend: "dest-in" }]).png().toBuffer();
  // the map stays inside the lilac oval: clip the original to it
  const faded = await sharp(fadedFull).composite([{ input: lensMask, blend: "dest-in" }]).png().toBuffer();

  // 2. The original's own shapes, continued: plum background, the lilac oval, the orange oval and
  // blue where they overlap. Fitted to the original by fit2.js (out/shapes.json), so they sit
  // exactly under the original's edges and simply carry on past them.
  const el = (e, fill) => `<ellipse cx="${e.cx + X0}" cy="${e.cy}" rx="${e.rx}" ry="${e.ry}" transform="rotate(${e.deg} ${e.cx + X0} ${e.cy})" fill="${fill}"/>`;
  const shapes = Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}">
    <rect width="${W}" height="${H}" fill="${PLUM}"/>${el(F.lens, LILAC)}</svg>`);
  // drawn over the map, as in the original: the orange oval, and blue where it overlaps the lilac one
  const overlay = Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}">
    <defs><clipPath id="l">${el(F.lens, "#000")}</clipPath></defs>
    ${el(F.orange, ORANGE)}<g clip-path="url(#l)">${el(F.orange, BLUE)}</g></svg>`);

  const bg = { create: { width: W, height: H, channels: 4, background: LILAC } };
  await sharp(bg)
    .composite([{ input: shapes, left: 0, top: 0 }, { input: faded, left: X0, top: 0 }, { input: overlay, left: 0, top: 0 }])
    .removeAlpha()
    .webp({ quality: 84, effort: 6 })
    .toFile("out/site-plan-wide.webp");

  // 3. Building mask: the flat building purple (153,123,153), grown a little to take in the outline.
  const { data, info } = await sharp("siteplan.webp").removeAlpha().raw().toBuffer({ resolveWithObject: true });
  const m = Buffer.alloc(OW * OH);
  for (let i = 0, p = 0; p < OW * OH; p++, i += info.channels) {
    const r = data[i], g = data[i + 1], b = data[i + 2];
    if (Math.abs(r - 153) < 14 && Math.abs(g - 123) < 14 && Math.abs(b - 153) < 14) m[p] = 255;
  }
  // keep only big connected regions (the blocks), dropping stray pixels of the same colour
  const lab = new Int32Array(OW * OH), sizes = [0];
  for (let p = 0; p < OW * OH; p++) {
    if (!m[p] || lab[p]) continue;
    const id = sizes.length; let n = 0; const st = [p]; lab[p] = id;
    while (st.length) {
      const q = st.pop(); n++;
      const x = q % OW, y = (q / OW) | 0;
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const nx = x + dx, ny = y + dy;
        if (nx < 0 || ny < 0 || nx >= OW || ny >= OH) continue;
        const r = ny * OW + nx;
        if (m[r] && !lab[r]) { lab[r] = id; st.push(r); }
      }
    }
    sizes.push(n);
  }
  const keep = new Set(sizes.map((n, i) => (n > 20000 ? i : -1)).filter((i) => i > 0));
  // building fill + the dark outline (inside the development's area), then fill in every hole the
  // outline encloses: the shared roof terrace is part of the building (it sits on the 3rd floor).
  const wall = Buffer.alloc(OW * OH);
  let bx1 = OW, by1 = OH, bx2 = 0, by2 = 0;
  for (let p = 0; p < OW * OH; p++) if (keep.has(lab[p])) { const x = p % OW, y = (p / OW) | 0; bx1 = Math.min(bx1, x); bx2 = Math.max(bx2, x); by1 = Math.min(by1, y); by2 = Math.max(by2, y); }
  for (let p = 0; p < OW * OH; p++) {
    const x = p % OW, y = (p / OW) | 0;
    if (keep.has(lab[p])) { wall[p] = 1; continue; }
    if (x < bx1 - 40 || x > bx2 + 40 || y < by1 - 40 || y > by2 + 40) continue;
    const i = p * info.channels, r = data[i], g = data[i + 1], b = data[i + 2];
    if (Math.abs(r - 80) + Math.abs(g - 27) + Math.abs(b - 72) < 90) wall[p] = 1; // outline plum
  }
  // flood the outside from the border; whatever it can't reach (and isn't wall) is enclosed
  const outside = new Uint8Array(OW * OH), q = [];
  for (let x = 0; x < OW; x++) q.push(x, (OH - 1) * OW + x);
  for (let y = 0; y < OH; y++) q.push(y * OW, y * OW + OW - 1);
  while (q.length) { const p = q.pop(); if (outside[p] || wall[p]) continue; outside[p] = 1;
    const x = p % OW; if (x > 0) q.push(p - 1); if (x < OW - 1) q.push(p + 1); if (p >= OW) q.push(p - OW); if (p < OW * (OH - 1)) q.push(p + OW); }
  const mask = Buffer.alloc(OW * OH);
  for (let p = 0; p < OW * OH; p++) if (!outside[p]) mask[p] = 255;
  // drop small enclosed bits (text, symbols) that aren't joined to the building
  const lab2 = new Int32Array(OW * OH), sz2 = [0];
  for (let p = 0; p < OW * OH; p++) { if (!mask[p] || lab2[p]) continue; const id = sz2.length; let n = 0; const st = [p]; lab2[p] = id;
    while (st.length) { const c = st.pop(); n++; const x = c % OW;
      for (const r of [x > 0 ? c - 1 : -1, x < OW - 1 ? c + 1 : -1, c - OW, c + OW]) if (r >= 0 && r < OW * OH && mask[r] && !lab2[r]) { lab2[r] = id; st.push(r); } }
    sz2.push(n); }
  for (let p = 0; p < OW * OH; p++) if (mask[p] && sz2[lab2[p]] < 20000) mask[p] = 0;
  const grown = mask;
  // highlight layer on the wide canvas, half resolution: coral fill where the building is
  const hl = Buffer.alloc(OW * OH * 4);
  for (let p = 0; p < OW * OH; p++) if (grown[p]) { hl[p * 4] = 0xE1; hl[p * 4 + 1] = 0x7A; hl[p * 4 + 2] = 0x61; hl[p * 4 + 3] = 255; }
  const hlOrig = await sharp(hl, { raw: { width: OW, height: OH, channels: 4 } }).png().toBuffer();
  const hlFull = await sharp({ create: { width: W, height: H, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } } })
    .composite([{ input: hlOrig, left: X0, top: 0 }]).png().toBuffer();
  await sharp(hlFull)
    .resize(W / 2, Math.round(H / 2))
    .png({ compressionLevel: 9, palette: true })
    .toFile("out/site-plan-building.png");

  // bounding box of the building on the wide canvas (for the label position)
  let x1 = OW, y1 = OH, x2 = 0, y2 = 0;
  for (let p = 0; p < OW * OH; p++) if (grown[p]) { const x = p % OW, y = (p / OW) | 0; x1 = Math.min(x1, x); x2 = Math.max(x2, x); y1 = Math.min(y1, y); y2 = Math.max(y2, y); }
  const meta = { width: W, height: H, blocks: keep.size, building: { x: x1 + X0, y: y1, w: x2 - x1, h: y2 - y1 } };
  fs.writeFileSync("out/meta.json", JSON.stringify(meta));
  await sharp("out/site-plan-wide.webp").resize(1280).png().toFile("out/preview-wide.png");
  const hlPrev = await sharp("out/site-plan-building.png").resize(1280, 797, { fit: "fill" }).png().toBuffer();
  const widePrev = await sharp("out/site-plan-wide.webp").resize(1280, 797, { fit: "fill" }).png().toBuffer();
  await sharp(widePrev).composite([{ input: hlPrev }]).png().toFile("out/preview-hl.png");
  console.log(meta, fs.statSync("out/site-plan-wide.webp").size, fs.statSync("out/site-plan-building.png").size);
})();
