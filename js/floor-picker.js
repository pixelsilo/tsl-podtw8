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
  .fp_stage{position:relative;width:100%;height:100%}
  .fp_img,.fp_svg{position:absolute;inset:0;width:100%;height:100%}
  .fp_img{object-fit:cover;object-position:100% 50%}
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
    wrap.innerHTML = `<div class="fp_stage"><img class="fp_img" alt="Pod TW8, choose a floor" src="${src}"></div>`;
    const stage = wrap.firstElementChild;

    const svg = document.createElementNS(NS, "svg");
    svg.setAttribute("class", "fp_svg");
    svg.setAttribute("viewBox", `0 0 ${W} ${H}`);
    // Matches the image's object-fit: cover anchored right, so the tall block (right side) is never cropped.
    svg.setAttribute("preserveAspectRatio", "xMaxYMid slice");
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

    stage.appendChild(svg);
    stage.appendChild(tag);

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
