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
  .fp_tag b{font-family:Fraunces,serif;font-weight:900;margin-right:.4rem}
  .fp_title{position:absolute;left:1.25rem;top:1.25rem;background:rgba(247,245,236,.88);padding:.8rem 1rem;border-radius:var(--rounding,.5rem);font-family:Fraunces,serif;font-weight:900;font-size:1.6rem;line-height:1.05;color:var(--brand-main,#511B49);max-width:14rem}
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
    // Opens fitted so the whole image shows. Wheel, pinch or the buttons zoom; drag pans.
    // A drag never counts as a click on a floor.
    let s = 1, tx = 0, ty = 0, fitS = 1, touched = false, dragged = false;
    const MAX = 6; // times the fitted size
    const box = () => stage.getBoundingClientRect();
    const apply = () => { layer.style.transform = `translate(${tx}px,${ty}px) scale(${s})`; };
    const clamp = () => {
      const r = box(), w = W * s, h = H * s;
      tx = w <= r.width ? (r.width - w) / 2 : Math.min(0, Math.max(r.width - w, tx));
      ty = h <= r.height ? (r.height - h) / 2 : Math.min(0, Math.max(r.height - h, ty));
    };
    const fit = () => {
      const r = box();
      if (!r.width || !r.height) return;
      fitS = Math.min(r.width / W, r.height / H);
      s = fitS; clamp(); apply();
    };
    const zoomAt = (factor, cx, cy) => {
      const r = box();
      if (cx == null) { cx = r.width / 2; cy = r.height / 2; }
      const ns = Math.min(fitS * MAX, Math.max(fitS, s * factor)), k = ns / s;
      tx = cx - (cx - tx) * k; ty = cy - (cy - ty) * k; s = ns;
      touched = true; clamp(); apply(); hideTag();
    };

    stage.addEventListener("wheel", (e) => {
      e.preventDefault();
      const r = box();
      zoomAt(Math.pow(1.0015, -e.deltaY), e.clientX - r.left, e.clientY - r.top);
    }, { passive: false });

    stage.addEventListener("dblclick", (e) => {
      if (e.target.closest(".fp_title,.fp_extra,.fp_zoom")) return;
      const r = box();
      zoomAt(1.8, e.clientX - r.left, e.clientY - r.top);
    });

    const pts = new Map();
    let startX = 0, startY = 0, startTx = 0, startTy = 0, pinchD = 0, pinchS = 1;
    const onMove = (e) => {
      if (!pts.has(e.pointerId)) return;
      pts.set(e.pointerId, [e.clientX, e.clientY]);
      const r = box();
      if (pts.size === 1) {
        const dx = e.clientX - startX, dy = e.clientY - startY;
        if (!dragged && Math.hypot(dx, dy) > 6) { dragged = true; stage.classList.add("is-dragging"); hideTag(); }
        if (dragged) { tx = startTx + dx; ty = startTy + dy; touched = true; clamp(); apply(); }
      } else if (pts.size === 2) {
        const [a, b] = [...pts.values()];
        const d = Math.hypot(a[0] - b[0], a[1] - b[1]);
        const cx = (a[0] + b[0]) / 2 - r.left, cy = (a[1] + b[1]) / 2 - r.top;
        dragged = true;
        zoomAt((pinchS * d / pinchD) / s, cx, cy);
      }
    };
    const onUp = (e) => {
      pts.delete(e.pointerId);
      if (pts.size === 1) { const [p] = [...pts.values()]; startX = p[0]; startY = p[1]; startTx = tx; startTy = ty; }
      if (!pts.size) {
        stage.classList.remove("is-dragging");
        window.removeEventListener("pointermove", onMove);
        window.removeEventListener("pointerup", onUp);
        window.removeEventListener("pointercancel", onUp);
        setTimeout(() => { dragged = false; }, 0); // after the click that ends a drag
      }
    };
    stage.addEventListener("pointerdown", (e) => {
      if (e.button > 0 || e.target.closest(".fp_title,.fp_extra,.fp_zoom")) return;
      if (!pts.size) {
        dragged = false;
        window.addEventListener("pointermove", onMove);
        window.addEventListener("pointerup", onUp);
        window.addEventListener("pointercancel", onUp);
      }
      pts.set(e.pointerId, [e.clientX, e.clientY]);
      startX = e.clientX; startY = e.clientY; startTx = tx; startTy = ty;
      if (pts.size === 2) {
        const [a, b] = [...pts.values()];
        pinchD = Math.hypot(a[0] - b[0], a[1] - b[1]) || 1; pinchS = s;
      }
    });
    // Swallow the click that ends a drag so panning across a floor doesn't open it.
    svg.addEventListener("click", (e) => { if (dragged) { e.preventDefault(); e.stopPropagation(); } }, true);

    const zoom = document.createElement("div");
    zoom.className = "fp_zoom";
    zoom.innerHTML = `<button type="button" aria-label="Zoom in">+</button><button type="button" aria-label="Zoom out">−</button><button type="button" class="fp_fit" aria-label="Show the whole building">Fit</button>`;
    const [zin, zout, zfit] = zoom.querySelectorAll("button");
    zin.addEventListener("click", () => zoomAt(1.4));
    zout.addEventListener("click", () => zoomAt(1 / 1.4));
    zfit.addEventListener("click", () => { touched = false; fit(); });
    stage.appendChild(zoom);

    // Refit when the panel changes size (window resize, panel opened on mobile) until the visitor has zoomed or panned.
    new ResizeObserver(() => { if (!touched) fit(); else { clamp(); apply(); } }).observe(stage);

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
