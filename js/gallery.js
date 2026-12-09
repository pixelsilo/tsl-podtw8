/*
 * Pod TW8 gallery slider (.slider-gallery, a Webflow slider of CMS images, no lightbox).
 * - Every image is shown whole (fit) over a blurred copy of itself that fills the frame: each
 *   slide's CMS item gets its image as --sg-bg and css/styles.css draws the blur.
 * - A thumbnail drawer: the "All photos" button by the dots slides a strip of every image up from
 *   the bottom of the slider. Tapping a thumbnail goes to that image (through Webflow's own dots,
 *   so the slider stays in charge); the current image is highlighted and kept in view.
 */
(() => {
  const CSS = `
  .slider-gallery{position:relative}
  .sg_toggle{position:absolute;right:1rem;bottom:1rem;z-index:6;display:flex;align-items:center;gap:.45rem;border:0;cursor:pointer;
    background:rgba(255,255,255,.92);color:var(--brand-main,#511B49);font-family:"Archivo Expanded",Verdana,sans-serif;font-weight:700;
    font-size:.62rem;letter-spacing:.04em;text-transform:uppercase;padding:.55rem .8rem;border-radius:999px;box-shadow:0 2px 10px rgba(0,0,0,.18)}
  .sg_toggle svg{width:1rem;height:1rem;display:block}
  .sg_toggle:hover{background:var(--brand-main,#511B49);color:#fff}
  .sg_drawer{position:absolute;left:0;right:0;bottom:0;z-index:5;padding:.9rem 1rem 3.6rem;
    background:linear-gradient(to top,rgba(25,2,26,.82),rgba(25,2,26,.55) 70%,rgba(25,2,26,0));
    transform:translateY(100%);opacity:0;pointer-events:none;transition:transform 380ms cubic-bezier(.23,1,.32,1),opacity 250ms ease}
  .slider-gallery.sg-open .sg_drawer{transform:none;opacity:1;pointer-events:auto}
  .slider-gallery.sg-open .w-slider-nav{opacity:0;pointer-events:none}
  .sg_strip{display:flex;gap:.6rem;overflow-x:auto;scroll-behavior:smooth;padding:.3rem .1rem;scrollbar-width:thin;-webkit-overflow-scrolling:touch}
  .sg_thumb{flex:0 0 auto;width:7.5rem;aspect-ratio:3/2;border:0;padding:0;cursor:pointer;border-radius:calc(var(--rounding,.5rem) * .8);overflow:hidden;
    opacity:.7;outline:2px solid transparent;outline-offset:2px;transition:opacity 200ms,outline-color 200ms;background:#000}
  .sg_thumb img{width:100%;height:100%;object-fit:cover;display:block}
  .sg_thumb:hover{opacity:1}
  .sg_thumb.is-active{opacity:1;outline-color:var(--brand-pink,#F5B2C2)}
  @media (max-width:479px){.sg_thumb{width:5.5rem}.sg_toggle span{display:none}}
  `;
  const GRID = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><rect x="3.5" y="3.5" width="7" height="7" rx="1.2"/><rect x="13.5" y="3.5" width="7" height="7" rx="1.2"/><rect x="3.5" y="13.5" width="7" height="7" rx="1.2"/><rect x="13.5" y="13.5" width="7" height="7" rx="1.2"/></svg>';

  function setup(slider) {
    if (slider.hasAttribute("data-sg-ready")) return;
    slider.setAttribute("data-sg-ready", "");
    const slides = [...slider.querySelectorAll(".w-slide")];
    const imgs = slides.map((s) => s.querySelector("img"));

    // blurred background copy of each image
    imgs.forEach((img) => {
      if (!img) return;
      const host = img.closest(".w-dyn-item") || img.parentElement;
      const set = () => host.style.setProperty("--sg-bg", `url("${img.currentSrc || img.src}")`);
      set();
      img.addEventListener("load", set, { once: true });
    });

    // the drawer
    if (slides.length < 2) return;
    const toggle = document.createElement("button");
    toggle.type = "button";
    toggle.className = "sg_toggle";
    toggle.setAttribute("aria-expanded", "false");
    toggle.innerHTML = `${GRID}<span>All photos</span>`;
    const drawer = document.createElement("div");
    drawer.className = "sg_drawer";
    drawer.setAttribute("aria-label", "All photos");
    const strip = document.createElement("div");
    strip.className = "sg_strip";
    imgs.forEach((img, i) => {
      const b = document.createElement("button");
      b.type = "button";
      b.className = "sg_thumb";
      b.setAttribute("aria-label", `Photo ${i + 1} of ${imgs.length}`);
      if (img) b.innerHTML = `<img src="${img.currentSrc || img.src}" alt="" loading="lazy">`;
      b.addEventListener("click", () => go(i));
      strip.appendChild(b);
    });
    drawer.appendChild(strip);
    slider.appendChild(drawer);
    slider.appendChild(toggle);
    const thumbs = [...strip.children];

    // go to a slide through Webflow's own dots
    const dots = () => [...slider.querySelectorAll(".w-slider-dot")];
    const go = (i) => { const d = dots()[i]; if (d) d.click(); };
    const current = () => Math.max(0, dots().findIndex((d) => d.classList.contains("w-active")));
    const mark = () => {
      const i = current();
      thumbs.forEach((t, k) => t.classList.toggle("is-active", k === i));
      const t = thumbs[i];
      if (t) strip.scrollTo({ left: t.offsetLeft - (strip.clientWidth - t.offsetWidth) / 2 });
    };

    const open = (on) => {
      slider.classList.toggle("sg-open", on);
      toggle.setAttribute("aria-expanded", on);
      toggle.querySelector("span").textContent = on ? "Close" : "All photos";
      if (on) mark();
    };
    toggle.addEventListener("click", () => open(!slider.classList.contains("sg-open")));
    document.addEventListener("keydown", (e) => { if (e.key === "Escape") open(false); });

    const nav = slider.querySelector(".w-slider-nav");
    if (nav) new MutationObserver(mark).observe(nav, { subtree: true, attributes: true, attributeFilter: ["class"] });
    mark();
  }

  const run = () => {
    if (!document.getElementById("sg-style")) {
      const st = document.createElement("style");
      st.id = "sg-style";
      st.textContent = CSS;
      document.head.appendChild(st);
    }
    document.querySelectorAll(".slider-gallery").forEach(setup);
  };
  // after Webflow has built the slider (its dots), so the drawer can drive them
  const start = () => (window.Webflow && window.Webflow.push ? window.Webflow.push(run) : run());
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", start, { once: true });
  else start();
  window.addEventListener("load", run, { once: true });
})();
