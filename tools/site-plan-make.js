// Builds the wide site plan (images/site-plan-wide.webp) and the building highlight
// (images/site-plan-building.png) from the original square site plan. Run from a scratch folder
// holding siteplan.webp (the Webflow site plan asset) with sharp installed; adjust the require path.
const sharp = require("../fontpkg/node_modules/sharp");
const fs = require("fs");

const W = 3840, H = 2390;          // wide canvas
const OW = 2400, OH = 2390;        // original
const X0 = 480;                    // original's left edge on the canvas (development centred)
const CX = 1440, CY = 1147;        // development centre in original coords
const LILAC = "#F2EAF4", PLUM = "#511B49", ORANGE = "#E17B60", BLUE = "#A8CCDE";

(async () => {
  fs.mkdirSync("out", { recursive: true });
  // Paint out the original's own plum/orange/blue shapes (connected to the image edge), so only
  // the new shapes show and no faded ghost of the old ones is left.
  const src = await sharp("siteplan.webp").removeAlpha().raw().toBuffer({ resolveWithObject: true });
  const D = src.data, CH = src.info.channels;
  const deco = [[80, 27, 72], [225, 123, 96], [168, 204, 222]];
  const near = (p) => { const r = D[p * CH], g = D[p * CH + 1], b = D[p * CH + 2];
    return deco.some(([R, G, B]) => Math.abs(r - R) + Math.abs(g - G) + Math.abs(b - B) < 70); };
  const out = Buffer.alloc(OW * OH);
  const st = [];
  for (let x = 0; x < OW; x++) { st.push(x, (OH - 1) * OW + x); }
  for (let y = 0; y < OH; y++) { st.push(y * OW, y * OW + OW - 1); }
  while (st.length) {
    const q = st.pop();
    if (out[q] || !near(q)) continue;
    out[q] = 255;
    const x = q % OW, y = (q / OW) | 0;
    if (x > 0) st.push(q - 1); if (x < OW - 1) st.push(q + 1);
    if (y > 0) st.push(q - OW); if (y < OH - 1) st.push(q + OW);
  }
  // grow 4px to take the anti-aliased edges, then paint lilac there
  const decoMask = await sharp(out, { raw: { width: OW, height: OH, channels: 1 } }).blur(2.5).threshold(20).extractChannel(0).raw().toBuffer();
  const clean = Buffer.from(D);
  for (let p = 0; p < OW * OH; p++) if (decoMask[p]) { clean[p * CH] = 0xF2; clean[p * CH + 1] = 0xEA; clean[p * CH + 2] = 0xF4; }
  const orig = sharp(clean, { raw: { width: OW, height: OH, channels: CH } }).ensureAlpha();

  // 1. Fade the surroundings: opaque around the development, transparent towards the edges.
  const fade = Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${OW}" height="${OH}">
    <defs><radialGradient id="g" cx="${CX}" cy="${CY}" r="960" gradientUnits="userSpaceOnUse">
      <stop offset="0" stop-color="#fff" stop-opacity="1"/>
      <stop offset="0.66" stop-color="#fff" stop-opacity="1"/>
      <stop offset="0.9" stop-color="#fff" stop-opacity="0.15"/>
      <stop offset="0.99" stop-color="#fff" stop-opacity="0"/>
    </radialGradient></defs>
    <rect width="${OW}" height="${OH}" fill="url(#g)"/></svg>`);
  const faded = await orig.clone().composite([{ input: fade, blend: "dest-in" }]).png().toBuffer();

  // 2. Brand shapes, in the brochure's style, running off both sides.
  const shapes = Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}">
    <path fill="${PLUM}" d="M0 0 H1720 C1420 160 1050 520 880 980 C760 1300 760 1700 900 2390 H0 Z"/>
    <path fill="${ORANGE}" d="M0 0 H560 C930 260 1000 820 780 1340 C640 1660 330 1880 0 1960 Z"/>
    <path fill="${BLUE}" d="M0 1180 C260 1080 560 1050 800 1120 C720 1420 470 1700 0 1830 Z" opacity="0.95"/>
    <path fill="${PLUM}" d="M3840 980 C3480 1300 3200 1800 3110 2390 H3840 Z"/>
    <path fill="${ORANGE}" d="M3840 1560 C3620 1760 3480 2060 3440 2390 H3840 Z"/>
  </svg>`);

  const bg = { create: { width: W, height: H, channels: 4, background: LILAC } };
  await sharp(bg)
    .composite([{ input: faded, left: X0, top: 0 }, { input: shapes, left: 0, top: 0 }])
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
  const mask = Buffer.alloc(OW * OH);
  for (let p = 0; p < OW * OH; p++) if (keep.has(lab[p])) mask[p] = 255;
  const grown = await sharp(mask, { raw: { width: OW, height: OH, channels: 1 } }).blur(6).threshold(40).extractChannel(0).raw().toBuffer();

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
