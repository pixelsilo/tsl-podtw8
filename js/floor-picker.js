/*
 * Pod TW8 floor picker
 * Shows the exterior CGI over the home page map panel with one clickable band per floor.
 * Clicking a floor opens its floor page (/apartment/<slug>), which shows the level plan and its plots.
 * Floors with no band in the CGI (the lower ground floor) get their own button.
 * A toggle switches between this building view and the site plan underneath.
 *
 * The bands live in floor-bands.json next to this script, so they can be refined in
 * tools/band-editor.html without touching this file. Format: each facade lists its floors
 * bottom to top, its edge lines (a bottom and a top corner each) and the floor heights as
 * fractions of the way up; a floor's band is the strip between two heights across every edge.
 */
(() => {
  const SELF = document.currentScript && document.currentScript.src;
  const DATA_URL = SELF ? SELF.replace(/floor-picker\.js(\?.*)?$/, "floor-bands.json") : null;
  const NS = "http://www.w3.org/2000/svg";

  const floorUrl = (slug) => `/apartment/${slug}`;
  const apartments = (n) => `${n} apartment${n === 1 ? "" : "s"}`;

  // A point a fraction h of the way up an edge line, from its bottom corner to its top corner.
  const at = (col, h) => [col.bottom[0] + (col.top[0] - col.bottom[0]) * h, col.bottom[1] + (col.top[1] - col.bottom[1]) * h];

  // Polygons per floor slug. Each facade has edge lines (bottom and top corners) and one set of
  // floor heights (0 = bottom, 1 = top) shared by every edge, so floor lines always line up.
  function bandsFrom(data) {
    const out = {};
    (data.facades || []).forEach((fa) => {
      fa.floors.forEach((slug, i) => {
        const lower = fa.columns.map((c) => at(c, fa.heights[i]));
        const upper = fa.columns.map((c) => at(c, fa.heights[i + 1])).reverse();
        (out[slug] = out[slug] || []).push(lower.concat(upper));
      });
    });
    return out;
  }

  const CSS = `
  .fp{position:absolute;inset:0;z-index:20;background:var(--white-body,#F7F5EC);overflow:hidden}
  .fp[hidden]{display:none}
  .fp_stage{position:relative;width:100%;height:100%;overflow:hidden;touch-action:none;cursor:grab}
  .fp_stage.is-dragging{cursor:grabbing}
  .fp_layer{position:absolute;left:0;top:0;transform-origin:0 0;will-change:transform}
  .fp_img,.fp_svg{position:absolute;inset:0;width:100%;height:100%;display:block}
  .fp_img{user-select:none;-webkit-user-drag:none;pointer-events:none}
  .fp_zoom{position:absolute;right:1rem;bottom:1rem;display:flex;flex-direction:column;gap:.4rem;z-index:2}
  .fp_zoom button{width:2.6rem;height:2.6rem;border:0;cursor:pointer;background:#fff;color:var(--brand-main,#511B49);font-family:Figtree,sans-serif;font-size:1.35rem;line-height:1;border-radius:var(--rounding,.5rem);box-shadow:0 2px 10px rgba(81,27,73,.18);display:flex;align-items:center;justify-content:center}
  .fp_zoom button:hover{background:var(--brand-main,#511B49);color:#fff}
  .fp_zoom button.fp_fit{font-size:.8rem;font-weight:500}
  .fp_band{fill:var(--brand-contrast,#E17A61);fill-opacity:0;stroke:#fff;stroke-opacity:0;stroke-width:2;stroke-linejoin:round;cursor:pointer;transition:fill-opacity 300ms cubic-bezier(.23,1,.32,1)}
  .fp_svg a:hover .fp_band,.fp_svg a:focus-visible .fp_band,.fp_svg a.is-active .fp_band{fill-opacity:.6;stroke-opacity:.9}
  .fp_svg a:focus{outline:none}
  .fp_tag{position:absolute;pointer-events:none;transform:translate(-50%,-120%);background:var(--brand-main,#511B49);color:#fff;font-family:Figtree,sans-serif;font-size:.95rem;line-height:1.2;padding:.45rem .75rem;border-radius:var(--rounding,.5rem);white-space:nowrap;opacity:0;transition:opacity 200ms}
  .fp_tag.is-on{opacity:1}
  .fp_tag b{font-family:larken,Fraunces,serif;font-weight:900;margin-right:.4rem}
  .fp_title{position:absolute;left:1.25rem;top:1.25rem;background:rgba(247,245,236,.88);padding:.8rem 1rem;border-radius:var(--rounding,.5rem);font-family:larken,Fraunces,serif;font-weight:900;font-size:1.6rem;line-height:1.05;color:var(--brand-main,#511B49);max-width:14rem}
  .fp_title span{display:block;font-family:Figtree,sans-serif;font-weight:500;font-size:.95rem;margin-top:.35rem}
  .fp_extra{position:absolute;left:1.25rem;bottom:1.25rem;display:flex;flex-direction:column;gap:.5rem}
  .fp_lg{display:flex;align-items:center;gap:.6rem;background:var(--brand-main,#511B49);color:#fff;text-decoration:none;font-family:Figtree,sans-serif;font-weight:500;padding:.7rem 1rem;border-radius:var(--rounding,.5rem)}
  .fp_lg:hover{background:var(--brand-contrast,#E17A61)}
  .fp_toggle{position:absolute;right:1rem;top:1rem;z-index:21;border:0;cursor:pointer;background:#fff;color:var(--brand-main,#511B49);font-family:Figtree,sans-serif;font-weight:500;font-size:.95rem;padding:.6rem .9rem;border-radius:var(--rounding,.5rem);box-shadow:0 2px 10px rgba(81,27,73,.18)}
  `;

  function build(mapEl, data) {
    if (mapEl.hasAttribute("data-fp-ready")) return;
    mapEl.setAttribute("data-fp-ready", "");
    if (getComputedStyle(mapEl).position === "static") mapEl.style.position = "relative";

    if (!document.getElementById("fp-style")) {
      const st = document.createElement("style");
      st.id = "fp-style";
      st.textContent = CSS;
      document.head.appendChild(st);
    }

    const { src, width: W, height: H } = data.image;
    const bands = bandsFrom(data);

    const wrap = document.createElement("div");
    wrap.className = "fp";
    // The image and the floor bands share one layer that pans and zooms as a unit.
    wrap.innerHTML = `<div class="fp_stage"><div class="fp_layer" style="width:${W}px;height:${H}px"><img class="fp_img" alt="Pod TW8, choose a floor" src="${src}"></div></div>`;
    const stage = wrap.firstElementChild;
    const layer = stage.firstElementChild;

    const svg = document.createElementNS(NS, "svg");
    svg.setAttribute("class", "fp_svg");
    svg.setAttribute("viewBox", `0 0 ${W} ${H}`);
    svg.setAttribute("preserveAspectRatio", "none");
    svg.setAttribute("role", "list");
    svg.setAttribute("aria-label", "Floors");

    const tag = document.createElement("div");
    tag.className = "fp_tag";

    const showTag = (a, label, count) => {
      const box = a.querySelector("polygon").getBBox(); // first face: the tall block where it has one
      const m = svg.getScreenCTM();
      if (!m) return;
      const s = stage.getBoundingClientRect();
      const p = svg.createSVGPoint();
      p.x = box.x + box.width / 2;
      p.y = box.y + box.height / 2;
      const q = p.matrixTransform(m);
      tag.innerHTML = `<b>${label}</b>${apartments(count)}`;
      tag.style.left = `${q.x - s.left}px`;
      tag.style.top = `${q.y - s.top}px`;
      tag.classList.add("is-on");
    };
    const hideTag = () => tag.classList.remove("is-on");

    const extra = document.createElement("div");
    extra.className = "fp_extra";

    data.floors.forEach(({ slug, label, apartments: count }) => {
      const faces = bands[slug];
      if (!faces || !faces.length) {
        const b = document.createElement("a");
        b.className = "fp_lg";
        b.href = floorUrl(slug);
        b.textContent = `${label} · ${apartments(count)}`;
        extra.appendChild(b);
        return;
      }
      const a = document.createElementNS(NS, "a");
      a.setAttribute("href", floorUrl(slug));
      a.setAttribute("role", "listitem");
      a.setAttribute("aria-label", `${label}, ${apartments(count)}`);
      faces.forEach((pts) => {
        const poly = document.createElementNS(NS, "polygon");
        poly.setAttribute("class", "fp_band");
        poly.setAttribute("points", pts.map((p) => p.join(",")).join(" "));
        a.appendChild(poly);
      });
      a.addEventListener("mouseenter", () => showTag(a, label, count));
      a.addEventListener("focus", () => showTag(a, label, count));
      a.addEventListener("mouseleave", hideTag);
      a.addEventListener("blur", hideTag);
      svg.appendChild(a);
    });

    layer.appendChild(svg);
    stage.appendChild(tag);

    // ---- Pan and zoom ----
    // Rests framed on the building (less sky). Wheel, buttons and double tap zoom smoothly; drag pans
    // with inertia; two fingers pinch-zoom and pan. A drag never counts as a click on a floor.
    // Resting view fills the panel and frames the building (just above the highest roof corner down
    // to the ground), so most of the sky is cropped. Visitors can still zoom out to the whole image.
    const topCorner = Math.min(...(data.facades || []).flatMap((fa) => fa.columns.map((c) => c.top[1])));
    const FOCUS = { x: 0, y: Math.max(0, (isFinite(topCorner) ? topCorner : 0) - H * 0.04), w: W };
    FOCUS.h = H - FOCUS.y;

    let s = 1, tx = 0, ty = 0;      // what is on screen
    let S = 1, TX = 0, TY = 0;      // where it is easing to
    let vx = 0, vy = 0;             // pan inertia, px per 60fps frame
    let minS = 0.1, restS = 1, maxS = 6, touched = false, dragged = false, raf = 0, last = 0;
    const box = () => stage.getBoundingClientRect();
    const apply = () => { layer.style.transform = `translate3d(${tx}px,${ty}px,0) scale(${s})`; };
    const clampFor = (sc, x, y) => {
      const r = box(), w = W * sc, h = H * sc;
      return [
        w <= r.width ? (r.width - w) / 2 : Math.min(0, Math.max(r.width - w, x)),
        h <= r.height ? (r.height - h) / 2 : Math.min(0, Math.max(r.height - h, y)),
      ];
    };
    const limits = () => {
      const r = box();
      if (!r.width || !r.height) return false;
      minS = Math.min(r.width / W, r.height / H);                 // zoomed right out: the whole image
      // Resting: fill the panel, then zoom in a little more (up to cropping a quarter of the width)
      // so the sky above the roofs drops off the top.
      const cover = Math.max(r.width / W, r.height / H);
      restS = Math.max(cover, Math.min(r.height / FOCUS.h, r.width / (W * 0.75)));
      maxS = restS * 6;
      return true;
    };
    const restView = () => {
      // centre on the building (horizontally the image centre, vertically the roofs-to-ground band), kept in bounds
      const r = box();
      const x = r.width / 2 - (W / 2) * restS;
      const y = r.height / 2 - (FOCUS.y + FOCUS.h / 2) * restS;
      return [restS, ...clampFor(restS, x, y)];
    };

    // Easing loop: on-screen values glide towards the targets; inertia keeps panning after a flick.
    const step = (now) => {
      const dt = Math.min(64, last ? now - last : 16.7) / 16.7;
      last = now;
      if (vx || vy) {
        TX += vx * dt; TY += vy * dt;
        const f = Math.pow(0.93, dt); vx *= f; vy *= f;
        const [cx, cy] = clampFor(S, TX, TY);
        if (cx !== TX) vx = 0;
        if (cy !== TY) vy = 0;
        TX = cx; TY = cy;
        if (Math.hypot(vx, vy) < 0.05) vx = vy = 0;
      }
      const k = 1 - Math.pow(1 - 0.2, dt);
      s += (S - s) * k; tx += (TX - tx) * k; ty += (TY - ty) * k;
      const done = !vx && !vy && Math.abs(S - s) < S * 0.0005 && Math.abs(TX - tx) < 0.3 && Math.abs(TY - ty) < 0.3;
      if (done) { s = S; tx = TX; ty = TY; }
      apply();
      raf = done ? 0 : requestAnimationFrame(step);
    };
    const kick = () => { if (!raf) { last = 0; raf = requestAnimationFrame(step); } };
    const goTo = (ns, nx, ny, smooth) => {
      S = ns; [TX, TY] = clampFor(ns, nx, ny);
      if (smooth) kick();
      else { s = S; tx = TX; ty = TY; apply(); }
    };
    const rest = (smooth) => { if (limits()) { vx = vy = 0; goTo(...restView(), smooth); } };

    // Zoom by a factor about a point in the stage (default: its centre), based on where the view is heading.
    const zoomAt = (factor, cx, cy, smooth = true) => {
      const r = box();
      if (cx == null) { cx = r.width / 2; cy = r.height / 2; }
      const ns = Math.min(maxS, Math.max(minS, S * factor)), k = ns / S;
      vx = vy = 0; touched = true; hideTag();
      goTo(ns, cx - (cx - TX) * k, cy - (cy - TY) * k, smooth);
    };

    stage.addEventListener("wheel", (e) => {
      e.preventDefault();
      const r = box();
      zoomAt(Math.pow(1.0018, -e.deltaY), e.clientX - r.left, e.clientY - r.top);
    }, { passive: false });

    // Pointer handling: one finger or the mouse pans (with inertia on release); two fingers pinch-zoom and pan together.
    // A quick second tap on the image zooms in on that spot.
    const pts = new Map();
    let startX = 0, startY = 0, startTx = 0, startTy = 0;
    let pinch = null, samples = [], lastTap = { t: 0, x: 0, y: 0 };
    const local = (x, y) => { const r = box(); return [x - r.left, y - r.top]; };
    const beginPan = (x, y) => { startX = x; startY = y; startTx = TX; startTy = TY; samples = [[performance.now(), x, y]]; };
    const beginPinch = () => {
      const [a, b] = [...pts.values()];
      const [cx, cy] = local((a[0] + b[0]) / 2, (a[1] + b[1]) / 2);
      pinch = { d: Math.hypot(a[0] - b[0], a[1] - b[1]) || 1, s: S, cx, cy, tx: TX, ty: TY };
    };
    const onMove = (e) => {
      if (!pts.has(e.pointerId)) return;
      pts.set(e.pointerId, [e.clientX, e.clientY]);
      if (pts.size === 1 && !pinch) {
        const dx = e.clientX - startX, dy = e.clientY - startY;
        if (!dragged && Math.hypot(dx, dy) > 6) { dragged = true; stage.classList.add("is-dragging"); hideTag(); }
        if (dragged) {
          touched = true; vx = vy = 0;
          goTo(S, startTx + dx, startTy + dy, false);
          samples.push([performance.now(), e.clientX, e.clientY]);
          if (samples.length > 6) samples.shift();
        }
      } else if (pts.size >= 2 && pinch) {
        const [a, b] = [...pts.values()];
        const d = Math.hypot(a[0] - b[0], a[1] - b[1]);
        const [cx, cy] = local((a[0] + b[0]) / 2, (a[1] + b[1]) / 2);
        const ns = Math.min(maxS, Math.max(minS, pinch.s * d / pinch.d)), k = ns / pinch.s;
        dragged = true; touched = true; vx = vy = 0; hideTag();
        goTo(ns, cx - (pinch.cx - pinch.tx) * k, cy - (pinch.cy - pinch.ty) * k, false);
      }
    };
    const stopListening = () => {
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
      window.removeEventListener("pointercancel", onUp);
    };
    function onUp(e) {
      pts.delete(e.pointerId);
      if (pts.size === 1) {
        // a pinch became a one-finger pan: restart from here, no inertia jump
        pinch = null;
        const [p] = [...pts.values()];
        beginPan(p[0], p[1]);
        return;
      }
      if (pts.size) return;
      stopListening();
      stage.classList.remove("is-dragging");
      if (dragged && !pinch && samples.length > 1) {
        // fling: average speed over the last ~100ms of the drag
        const now = performance.now();
        const recent = samples.filter((p) => now - p[0] < 100);
        if (recent.length > 1) {
          const a = recent[0], b = recent[recent.length - 1], ms = Math.max(8, b[0] - a[0]);
          vx = ((b[1] - a[1]) / ms) * 16.7; vy = ((b[2] - a[2]) / ms) * 16.7;
          const sp = Math.hypot(vx, vy), cap = 60;
          if (sp > cap) { vx *= cap / sp; vy *= cap / sp; }
          if (sp > 0.5) kick(); else vx = vy = 0;
        }
      } else if (!dragged && e.type === "pointerup" && !e.target.closest("a")) {
        // double tap / double click on the image zooms in there
        const now = performance.now();
        if (now - lastTap.t < 320 && Math.hypot(e.clientX - lastTap.x, e.clientY - lastTap.y) < 30) {
          const [cx, cy] = local(e.clientX, e.clientY);
          zoomAt(1.8, cx, cy);
          lastTap.t = 0;
        } else lastTap = { t: now, x: e.clientX, y: e.clientY };
      }
      pinch = null;
      setTimeout(() => { dragged = false; }, 0); // after the click that ends a drag
    }
    stage.addEventListener("pointerdown", (e) => {
      if (e.button > 0 || e.target.closest(".fp_title,.fp_extra,.fp_zoom")) return;
      if (!pts.size) {
        dragged = false; pinch = null;
        window.addEventListener("pointermove", onMove);
        window.addEventListener("pointerup", onUp);
        window.addEventListener("pointercancel", onUp);
      }
      vx = vy = 0; // catching a moving view stops it
      if (raf) { S = s; TX = tx; TY = ty; }
      pts.set(e.pointerId, [e.clientX, e.clientY]);
      if (pts.size === 2) beginPinch(); else if (pts.size === 1) beginPan(e.clientX, e.clientY);
    });
    // Swallow the click that ends a drag so panning across a floor doesn't open it.
    svg.addEventListener("click", (e) => { if (dragged) { e.preventDefault(); e.stopPropagation(); } }, true);

    const zoom = document.createElement("div");
    zoom.className = "fp_zoom";
    zoom.innerHTML = `<button type="button" aria-label="Zoom in">+</button><button type="button" aria-label="Zoom out">−</button><button type="button" class="fp_fit" aria-label="Reset the view">Fit</button>`;
    const [zin, zout, zfit] = zoom.querySelectorAll("button");
    zin.addEventListener("click", () => zoomAt(1.5));
    zout.addEventListener("click", () => zoomAt(1 / 1.5));
    zfit.addEventListener("click", () => { touched = false; rest(true); });
    stage.appendChild(zoom);

    // Re-frame when the panel changes size (rotation, window resize, panel opened on mobile)
    // until the visitor has zoomed or panned; after that just keep the view in bounds.
    new ResizeObserver(() => {
      if (!limits()) return;
      if (!touched) rest(false);
      else { const ns = Math.min(maxS, Math.max(minS, S)); vx = vy = 0; goTo(ns, TX, TY, false); }
    }).observe(stage);

    const title = document.createElement("div");
    title.className = "fp_title";
    title.innerHTML = `Choose a floor<span>Select a floor to see its apartments</span>`;
    stage.appendChild(title);
    if (extra.children.length) stage.appendChild(extra);

    const toggle = document.createElement("button");
    toggle.type = "button";
    toggle.className = "fp_toggle";
    const setLabel = () => { toggle.textContent = wrap.hidden ? "Building view" : "Site plan"; };
    toggle.addEventListener("click", () => { wrap.hidden = !wrap.hidden; setLabel(); });
    setLabel();

    mapEl.appendChild(wrap);
    mapEl.appendChild(toggle);
  }

  function init() {
    // Home page only: the floor pages use the same map panel for their level plan.
    if (location.pathname.replace(/\/+$/, "") !== "") return;
    const mapEl = document.querySelector(".map");
    if (!mapEl || !DATA_URL) return;
    fetch(DATA_URL)
      .then((r) => (r.ok ? r.json() : Promise.reject(r.status)))
      .then((data) => build(mapEl, data))
      .catch((e) => console.warn("[floor-picker] could not load floor-bands.json", e));
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init, { once: true });
  else init();
})();
