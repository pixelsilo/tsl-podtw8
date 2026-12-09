/*
 * Pod TW8 gallery slider: every image is shown whole (fit), over a blurred copy of itself that
 * fills the frame, like social videos cropped to another shape. This sets each slide's image as
 * a CSS variable; css/styles.css draws the blurred copy and fits the image.
 */
(() => {
  const run = () => {
    document.querySelectorAll(".slider-gallery .slider-gallery_lightbox").forEach((a) => {
      const img = a.querySelector("img");
      if (!img) return;
      const set = () => a.style.setProperty("--sg-bg", `url("${img.currentSrc || img.src}")`);
      set();
      img.addEventListener("load", set);
    });
  };
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", run, { once: true });
  else run();
})();
