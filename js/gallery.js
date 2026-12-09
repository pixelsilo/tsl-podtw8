/*
 * Pod TW8 gallery slider: every image is shown whole (fit), over a blurred copy of itself that
 * fills the frame, like social videos cropped to another shape. This sets each slide's image as
 * the CSS variable --sg-bg; css/styles.css draws the blurred copy and fits the image.
 * The variable goes on the slide's CMS item (the lightbox link inside inherits it), because
 * Webflow's lightbox can rebuild the link itself after this runs.
 */
(() => {
  const run = () => {
    document.querySelectorAll(".slider-gallery .slider-gallery_lightbox").forEach((a) => {
      const img = a.querySelector("img");
      if (!img) return;
      const host = a.closest(".w-dyn-item") || a.parentElement;
      const set = () => host.style.setProperty("--sg-bg", `url("${img.currentSrc || img.src}")`);
      set();
      img.addEventListener("load", set, { once: true });
    });
  };
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", run, { once: true });
  else run();
  window.addEventListener("load", run, { once: true });
})();
