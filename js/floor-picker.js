/*
 * Pod TW8 floor picker
 * Shows the exterior CGI over the home page map panel with one clickable band per floor.
 * Clicking a floor opens its floor page (/apartment/<slug>), which shows the level plan and its plots.
 * The lower ground floor is not visible in the CGI, so it gets its own button.
 * A toggle switches between this building view and the site plan underneath.
 *
 * Band points are in the CGI's own pixels (1236 x 1068), traced from its window rows.
 */
(() => {
  const CGI = "https://cdn.prod.website-files.com/6b1897dc47fef8fd812bf3f6/6b189e2381ddf8b156ca2c34_pod-tw8-exterior.webp";
  const W = 1236, H = 1068;

  // slug, label, apartments on the floor, band polygon in CGI pixels (null = not visible)
  const FLOORS = [
    ["seventh", "7th Floor", 10, [[565,505],[948,266],[1230,340],[1230,457.6],[948,412],[565,584]]],
    ["sixth", "6th Floor", 10, [[565,584],[948,412],[1230,457.6],[1230,526],[948,497],[565,630]]],
    ["fifth", "5th Floor", 10, [[565,630],[948,497],[1230,526],[1230,594.4],[948,582],[565,676]]],
    ["fourth", "4th Floor", 14, [[565,676],[948,582],[1230,594.4],[1230,662.9],[948,667],[565,722.1]]],
    ["third", "3rd Floor", 33, [[565,722.1],[948,667],[1230,662.9],[1230,731.3],[948,752],[565,768.1]]],
    ["second", "2nd Floor", 33, [[565,768.1],[948,752],[1230,731.3],[1230,799.7],[948,837],[565,814.1]]],
    ["first", "1st Floor", 33, [[565,814.1],[948,837],[1230,799.7],[1230,868.2],[948,922],[565,860.1]]],
    ["ground", "Ground Floor", 31, [[565,860.1],[948,922],[1230,868.2],[1230,935],[948,1005],[565,905]]],
    ["lower-ground", "Lower Ground Floor", 5, null],
  ];
  const floorUrl = (slug) => `/apartment/${slug}`;
  const apartments = (n) => `${n} apartment${n === 1 ? "" : "s"}`;

  const CSS = `
  .fp{position:absolute;inset:0;z-index:20;background:var(--white-body,#F7F5EC);display:flex;align-items:center;justify-content:center;overflow:hidden}
  .fp[hidden]{display:none}
  .fp_stage{position:relative;width:100%;height:100%}
  .fp_img,.fp_svg{position:absolute;inset:0;width:100%;height:100%}
  .fp_img{object-fit:cover;object-position:100% 50%}
  .fp_band{fill:var(--brand-contrast,#E17A61);fill-opacity:0;stroke:#fff;stroke-opacity:0;stroke-width:2;cursor:pointer;transition:fill-opacity 300ms cubic-bezier(.23,1,.32,1)}
  .fp_svg a:hover .fp_band,.fp_svg a:focus-visible .fp_band,.fp_svg a.is-active .fp_band{fill-opacity:.6;stroke-opacity:.9}
  .fp_svg a:focus{outline:none}
  .fp_tag{position:absolute;pointer-events:none;transform:translate(-50%,-120%);background:var(--brand-main,#511B49);color:#fff;font-family:Figtree,sans-serif;font-size:.95rem;line-height:1.2;padding:.45rem .75rem;border-radius:var(--rounding,.5rem);white-space:nowrap;opacity:0;transition:opacity 200ms}
  .fp_tag.is-on{opacity:1}
  .fp_tag b{font-family:Fraunces,serif;font-weight:900;margin-right:.4rem}
  .fp_title{position:absolute;left:1.25rem;top:1.25rem;background:rgba(247,245,236,.88);padding:.8rem 1rem;border-radius:var(--rounding,.5rem);font-family:Fraunces,serif;font-weight:900;font-size:1.6rem;line-height:1.05;color:var(--brand-main,#511B49);max-width:14rem}
  .fp_title span{display:block;font-family:Figtree,sans-serif;font-weight:500;font-size:.95rem;margin-top:.35rem}
  .fp_lg{position:absolute;left:1.25rem;bottom:1.25rem;display:flex;align-items:center;gap:.6rem;background:var(--brand-main,#511B49);color:#fff;text-decoration:none;font-family:Figtree,sans-serif;font-weight:500;padding:.7rem 1rem;border-radius:var(--rounding,.5rem)}
  .fp_lg:hover{background:var(--brand-contrast,#E17A61)}
  .fp_toggle{position:absolute;right:1rem;top:1rem;z-index:21;border:0;cursor:pointer;background:#fff;color:var(--brand-main,#511B49);font-family:Figtree,sans-serif;font-weight:500;font-size:.95rem;padding:.6rem .9rem;border-radius:var(--rounding,.5rem);box-shadow:0 2px 10px rgba(81,27,73,.18)}
  `;

  const NS = "http://www.w3.org/2000/svg";

  function build(mapEl) {
    if (mapEl.hasAttribute("data-fp-ready")) return;
    mapEl.setAttribute("data-fp-ready", "");
    if (getComputedStyle(mapEl).position === "static") mapEl.style.position = "relative";

    if (!document.getElementById("fp-style")) {
      const st = document.createElement("style");
      st.id = "fp-style";
      st.textContent = CSS;
      document.head.appendChild(st);
    }

    const wrap = document.createElement("div");
    wrap.className = "fp";
    wrap.innerHTML = `<div class="fp_stage"><img class="fp_img" alt="Pod TW8, choose a floor" src="${CGI}"></div>`;
    const stage = wrap.firstElementChild;

    const svg = document.createElementNS(NS, "svg");
    svg.setAttribute("class", "fp_svg");
    svg.setAttribute("viewBox", `0 0 ${W} ${H}`);
    // Matches the image's object-fit: cover anchored right, so the tower (right side) is never cropped.
    svg.setAttribute("preserveAspectRatio", "xMaxYMid slice");
    svg.setAttribute("role", "list");
    svg.setAttribute("aria-label", "Floors");

    const tag = document.createElement("div");
    tag.className = "fp_tag";

    const showTag = (a, label, count) => {
      const poly = a.querySelector("polygon").getBBox();
      const m = svg.getScreenCTM();
      const s = stage.getBoundingClientRect();
      if (!m) return;
      const p = svg.createSVGPoint();
      p.x = poly.x + poly.width / 2;
      p.y = poly.y + poly.height / 2;
      const q = p.matrixTransform(m);
      tag.innerHTML = `<b>${label}</b>${apartments(count)}`;
      tag.style.left = `${q.x - s.left}px`;
      tag.style.top = `${q.y - s.top}px`;
      tag.classList.add("is-on");
    };
    const hideTag = () => tag.classList.remove("is-on");

    FLOORS.forEach(([slug, label, count, pts]) => {
      if (!pts) return;
      const a = document.createElementNS(NS, "a");
      a.setAttribute("href", floorUrl(slug));
      a.setAttribute("role", "listitem");
      a.setAttribute("aria-label", `${label}, ${apartments(count)}`);
      const poly = document.createElementNS(NS, "polygon");
      poly.setAttribute("class", "fp_band");
      poly.setAttribute("points", pts.map((p) => p.join(",")).join(" "));
      a.appendChild(poly);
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

    const lg = FLOORS.find((f) => !f[3]);
    if (lg) {
      const b = document.createElement("a");
      b.className = "fp_lg";
      b.href = floorUrl(lg[0]);
      b.textContent = `${lg[1]} · ${apartments(lg[2])}`;
      stage.appendChild(b);
    }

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
    const path = location.pathname.replace(/\/+$/, "");
    if (path !== "") return;
    const mapEl = document.querySelector(".map");
    if (mapEl) build(mapEl);
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init, { once: true });
  else init();
})();
