(function loadGoogleMapsOnce(){
  const KEY = "AIzaSyDt16hwV-O4m70V1HQws6mUO09VLsfgS2I";
  const ID  = "google-maps-js";

  // Queue for anything that wants to run once Maps is ready
  window.__gmapsCallbacks = window.__gmapsCallbacks || [];
  window.__gmapsLoaded = window.__gmapsLoaded || false;

  window.__gmapsRun = function (fn) {
    if (window.__gmapsLoaded && window.google && window.google.maps) fn();
    else window.__gmapsCallbacks.push(fn);
  };

  // This MUST exist before Google loads, so the callback never misses.
  window.initGoogleMap = function () {
    window.__gmapsLoaded = true;
    const cbs = (window.__gmapsCallbacks || []).splice(0);
    cbs.forEach(cb => { try { cb(); } catch(e) { console.error(e); } });
  };

  if (document.getElementById(ID)) return;

  const s = document.createElement("script");
  s.id = ID;
  s.async = true;
  s.defer = true;
  s.src = "https://maps.googleapis.com/maps/api/js?key=" + encodeURIComponent(KEY) + "&callback=initGoogleMap";
  document.head.appendChild(s);
})();

(function () {
  // ===== Selectors (your DOM) =====
  const MAP_EL_SEL        = ".google-map";
  const LIST_WRAP_SEL     = '[fs-list-element="list"]';
  const ITEM_SEL          = ".location_ci";
  const CARD_SEL          = ".location-card";
  const PIN_HOLDER_SEL    = ".pin-holder";
  const LAT_SEL           = '[axis="latitude"]';
  const LNG_SEL           = '[axis="longitude"]';

  // ===== Config =====
  // Base map style copied from NHG's own maps (nhghomes.com). Google ignores a
  // styles array when a Cloud mapId is set, so this map deliberately has no mapId.
  const MAP_STYLES = [
    { featureType: "landscape.man_made", elementType: "geometry", stylers: [{ color: "#f7f1df" }] },
    { featureType: "landscape.natural", elementType: "geometry", stylers: [{ color: "#d0e3b4" }] },
    { featureType: "landscape.natural.terrain", elementType: "geometry", stylers: [{ visibility: "off" }] },
    { featureType: "poi", elementType: "labels", stylers: [{ visibility: "off" }] },
    { featureType: "poi.business", elementType: "all", stylers: [{ visibility: "off" }] },
    { featureType: "poi.medical", elementType: "geometry", stylers: [{ color: "#fbd3da" }] },
    { featureType: "poi.park", elementType: "geometry", stylers: [{ color: "#bde6ab" }] },
    { featureType: "road", elementType: "geometry.stroke", stylers: [{ visibility: "off" }] },
    { featureType: "road", elementType: "labels", stylers: [{ visibility: "off" }] },
    { featureType: "road.highway", elementType: "geometry.fill", stylers: [{ color: "#ffe15f" }] },
    { featureType: "road.highway", elementType: "geometry.stroke", stylers: [{ color: "#efd151" }] },
    { featureType: "road.arterial", elementType: "geometry.fill", stylers: [{ color: "#ffffff" }] },
    { featureType: "road.local", elementType: "geometry.fill", stylers: [{ color: "black" }] },
    { featureType: "transit.station.airport", elementType: "geometry.fill", stylers: [{ color: "#cfb2db" }] },
    { featureType: "water", elementType: "geometry", stylers: [{ color: "#a2daf2" }] }
  ];
  const DEBOUNCE_MS = 120;
  const INFO_GAP_PX = 10;
  const FOCUS_ZOOM_DESKTOP = 15;
  const FOCUS_ZOOM_MOBILE  = 15;

  // ===== Helpers =====
  const isMobileLayout = () =>
    window.matchMedia && window.matchMedia("(max-width: 991px)").matches;

  const toNum = (txt) => {
    const n = Number(String(txt || "").trim());
    return Number.isFinite(n) ? n : null;
  };

  const isVisible = (el) => {
    if (!el || el.nodeType !== 1) return false;
    if (!el.isConnected) return false;
    const cs = getComputedStyle(el);
    if (cs.display === "none" || cs.visibility === "hidden" || cs.opacity === "0") return false;
    if (el.offsetParent === null && cs.position !== "fixed") return false;
    return true;
  };

  const debounce = (fn, ms) => {
    let t;
    return (...args) => { clearTimeout(t); t = setTimeout(() => fn(...args), ms); };
  };

  // ===== Highlight flash (on .location-card) =====
  const FLASH_CLASS = "is-map-flash";

  function ensureFlashCSS() {
    if (document.getElementById("map-flash-css")) return;
    const s = document.createElement("style");
    s.id = "map-flash-css";
    s.textContent = `
      ${CARD_SEL}.${FLASH_CLASS} {
        outline: 2px solid currentColor;
        outline-offset: 4px;
      }
    `;
    document.head.appendChild(s);
  }

  function flashCard(item) {
    const card = item?.querySelector(CARD_SEL);
    if (!card) return;
    ensureFlashCSS();
    card.classList.add(FLASH_CLASS);
    setTimeout(() => card.classList.remove(FLASH_CLASS), 900);
  }


  function getItemLatLng(item) {
    const holder = item.querySelector(PIN_HOLDER_SEL);
    if (!holder) return null;

    const lat = toNum(holder.querySelector(LAT_SEL)?.textContent);
    const lng = toNum(holder.querySelector(LNG_SEL)?.textContent);
    if (lat === null || lng === null) return null;

    return { lat, lng };
  }

  // ===== Pins, in the style of NHG's own maps (nhghomes.com) =====
  // NHG's teardrop pin, coloured by the item's first category. The development
  // (its card carries .area-map-logo) gets a larger Pod plum pin with the pod logo.
  const PIN_PATH = "M15 0C6.683 0 0 6.736 0 15.126 0 23.512 15 44 15 44s15-20.488 15-28.874C30 6.736 23.317 0 15 0Z";
  // One colour per category. Category names are NHG's own; NHG shares a colour
  // between pairs (Green space/Education, Hospitality/Transport, Sport/Attraction),
  // so the second of each pair takes another colour from NHG's site palette.
  // Keys are the Local Area Categories names, lower case.
  const PIN_COLOURS = {
    "green space": "#113600",             // NHG green
    "sport": "#1D1A69",                   // NHG navy
    "hospitality and leisure": "#FFA8B9", // NHG pink
    "supermarket": "#FECB24",             // NHG yellow
    "transport links": "#EC6211",         // NHG orange
    "education": "#FB3853",               // NHG red
    "attraction": "#970318",              // NHG maroon
    "health": "#19021A"                   // NHG near-black (NHG has no health category)
  };
  const PIN_DEFAULT = "#511B49";
  const DEV_PIN_COLOUR = "#511B49";         // Pod plum
  const DEV_LOGO_SEL = ".area-map-logo";
  const TYPE_SEL = '[fs-list-field="type"]';
  const POD_LOGO_PATHS = [
    "M43.37 91.95C55.03 91.95 68.27 81.87 68.27 59.15C68.27 37.90 56.73 27.94 44.34 27.94C37.42 27.94 30.38 31.10 26.49 37.29L26.49 26.60L3.29 29.03L-0.48 29.52L-0.35 30.00C-0.35 30.49 3.650 40.57 3.65 49.80L3.65 94.13C3.65 103.37 -0.11 113.93 -0.11 114.42L-0.11 114.90L30.25 114.90L30.25 114.42C30.25 113.930 26.49 103.37 26.49 94.13L26.49 83.81C31.59 90.01 38.27 91.95 43.37 91.95M33.17 40.81C41.31 40.81 43.61 49.68 43.61 59.15C43.61 69.36 41.79 80.65 32.68 80.65C30.98 80.65 28.92 80.29 26.49 79.07L26.49 42.76C28.92 41.30 31.23 40.81 33.17 40.81M106.89 92.07C124.51 92.07 140.66 81.87 140.66 59.52C140.66 37.29 124.51 27.94 106.89 27.94C89.16 27.94 73.25 37.17 73.25 59.52C73.25 81.87 89.16 92.07 106.89 92.07M106.89 86.48C99.61 86.48 98.76 71.54 98.76 59.52C98.76 47.61 99.61 33.41 106.89 33.41C114.06 33.41 115.15 47.49 115.15 59.52C115.15 71.54 114.06 86.48 106.89 86.48M193.37 90.61L214.02 90.61L214.02 90.13C214.02 89.64 210.26 79.07 210.26 69.84L210.26 -0.48L187.06 1.95L181.47 2.55L181.47 3.04C181.59 3.53 187.42 13.49 187.42 22.72L187.42 37.66C183.53 31.22 176.37 27.94 169.32 27.94C156.93 27.94 145.40 37.90 145.40 59.15C145.40 81.87 158.64 91.95 170.30 91.95C175.88 91.95 183.41 89.64 188.51 81.99C189.85 85.51 191.79 87.70 193.37 90.61M170.05 59.15C170.05 49.68 172.36 40.81 180.50 40.81C182.44 40.81 184.87 41.30 187.42 42.88L187.42 74.82C187.42 76.28 187.54 77.62 187.79 78.83C184.99 80.17 182.81 80.65 180.98 80.65C171.87 80.65 170.05 69.36 170.05 59.15",
    "M245.50 83.48L245.50 79.57L231.32 79.57L231.32 72.83L228.17 72.83L228.17 90.21L231.32 90.21L231.32 83.48L245.50 83.48M245.50 66.15L245.50 60.68C240.96 59.36 236.34 58.03 230.94 56.72L230.94 56.65C236.34 55.34 240.96 54.01 245.50 52.70L245.50 47.22L228.17 42.35L228.17 46.40C232.99 47.60 237.81 48.79 243.01 49.98L243.01 50.05C237.81 51.44 232.99 52.83 228.17 54.23L228.17 59.11C232.99 60.51 237.81 61.89 243.01 63.29L243.01 63.35C237.81 64.55 232.99 65.74 228.17 66.93L228.17 71.02L245.50 66.15M245.75 32.30C245.75 27.42 243.78 24.21 240.91 24.21C238.88 24.21 237.37 25.82 236.83 28.57L236.78 28.57C236.22 25.84 234.75 24.29 232.75 24.29C229.87 24.29 227.92 27.48 227.92 32.30C227.92 37.16 229.90 40.31 232.74 40.31C234.74 40.31 236.23 38.73 236.78 36.03L236.83 36.03C237.38 38.80 238.86 40.38 240.89 40.38C243.78 40.38 245.75 37.16 245.75 32.30L245.75 32.30M240.44 36.47C238.99 36.47 238.13 34.98 238.13 32.44C238.13 29.740 239.10 28.130 240.61 28.13C242.07 28.13 242.95 29.64 242.95 32.17C242.95 34.84 241.97 36.47 240.44 36.47M233.03 36.41C231.590 36.41 230.72 34.92 230.72 32.43C230.72 29.80 231.68 28.19 233.19 28.19C234.61 28.19 235.45 29.66 235.45 32.17C235.45 34.82 234.51 36.41 233.03 36.41"
  ];

  const isDevelopmentItem = (item) => !!item.querySelector(DEV_LOGO_SEL);

  function pinColourFor(item) {
    const first = item.querySelector(TYPE_SEL);
    const key = (first?.textContent || "").trim().toLowerCase();
    return PIN_COLOURS[key] || PIN_DEFAULT;
  }

  function pinSVG(item) {
    if (isDevelopmentItem(item)) {
      const logo = POD_LOGO_PATHS.map(d => `<path d="${d}"/>`).join("");
      return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 30 44" width="46" height="67" role="img" aria-label="Pod TW8">` +
        `<path d="${PIN_PATH}" fill="${DEV_PIN_COLOUR}" fill-rule="evenodd"/>` +
        `<g transform="translate(6 10.773) scale(0.07287)" fill="#FFFFFF" fill-rule="nonzero">${logo}</g></svg>`;
    }
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 30 44" width="30" height="44" aria-hidden="true">` +
      `<path d="${PIN_PATH}" fill="${pinColourFor(item)}" fill-rule="evenodd"/></svg>`;
  }

  function getIconNode(item) {
    if (!item.querySelector(PIN_HOLDER_SEL)) return null;
    const node = document.createElement("div");
    node.className = "gmap-pin";
    node.style.display = "block";
    node.style.lineHeight = "0";
    node.style.pointerEvents = "auto";
    node.innerHTML = pinSVG(item);
    return node;
  }

  // ===== Location card (our own overlay; replaces Google's InfoWindow) =====
  // Built from the list item: name, description, first category and the four
  // travel times. Styled with the site's CSS variables (Pod brand).
  const CARD_TITLE_SEL = ".card_title-text";
  const CARD_DESC_SEL = ".card_description-text";
  const CARD_DETAIL_SEL = ".card_detail";
  const DEV_SUBTITLE = "Shared Ownership apartments by NHG Homes on Boston Park Road, Brentford.";
  // Order shown on the card; matched against each travel icon's file name.
  const MODES = [
    { label: "Walk",    test: /walk/i },
    { label: "Transit", test: /bus|train|transit/i },
    { label: "Cycle",   test: /bike|cycl/i },
    { label: "Drive",   test: /car/i }
  ];

  const esc = (s) => String(s == null ? "" : s).replace(/[&<>"']/g, c =>
    ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

  function ensureCardCSS() {
    if (document.getElementById("pod-map-card-css")) return;
    const s = document.createElement("style");
    s.id = "pod-map-card-css";
    s.textContent = `
      .pod-map-card {
        position: absolute; transform: translate(-50%, -100%);
        width: 300px; max-width: calc(100vw - 32px); box-sizing: border-box;
        padding: 1.125rem 1.125rem 1rem;
        background: var(--white-body, #f7f5ec); color: var(--copy-dark, #3b1235);
        border-radius: calc(var(--rounding, .5rem) * 2);
        box-shadow: 0 12px 32px rgba(25, 2, 26, .18), 0 2px 6px rgba(25, 2, 26, .12);
        font-family: Figtree, Arial, sans-serif; font-size: 14px; line-height: 1.4;
        cursor: default; z-index: 1000;
        animation: pod-map-card-in .16s ease-out;
      }
      .pod-map-card::after {
        content: ""; position: absolute; left: 50%; bottom: -7px; width: 14px; height: 14px;
        background: var(--white-body, #f7f5ec); transform: translateX(-50%) rotate(45deg);
        box-shadow: 3px 3px 4px rgba(25, 2, 26, .06);
      }
      @keyframes pod-map-card-in { from { opacity: 0; margin-top: 6px; } to { opacity: 1; margin-top: 0; } }
      .pod-map-card__close {
        position: absolute; top: 8px; right: 8px; width: 32px; height: 32px; padding: 0;
        display: flex; align-items: center; justify-content: center;
        border: 0; border-radius: 50%; background: transparent; color: var(--brand-main, #511b49);
        cursor: pointer;
      }
      .pod-map-card__close:hover, .pod-map-card__close:focus-visible { background: rgba(81, 27, 73, .1); outline: none; }
      .pod-map-card__cat {
        display: inline-flex; align-items: center; gap: 6px; margin: 0 40px 8px 0;
        font-size: 11px; font-weight: 600; letter-spacing: .06em; text-transform: uppercase;
        color: var(--brand-main, #511b49);
      }
      .pod-map-card__dot { width: 10px; height: 10px; border-radius: 50%; flex: none; }
      .pod-map-card__title {
        margin: 0 40px 6px 0; font-family: larken, Georgia, serif; font-weight: 700;
        font-size: 1.25rem; line-height: 1.15; color: var(--brand-main, #511b49);
      }
      .pod-map-card__logo { display: block; height: 30px; width: auto; margin: 2px 40px 10px 0; }
      .pod-map-card__desc { margin: 0; font-size: 14px; }
      .pod-map-card__times {
        list-style: none; margin: 14px 0 0; padding: 0;
        display: grid; grid-template-columns: repeat(4, 1fr); gap: 6px;
      }
      .pod-map-card__time {
        display: flex; flex-direction: column; align-items: center; gap: 2px;
        padding: 8px 2px 7px; border-radius: var(--rounding, .5rem);
        background: var(--white, #fff); color: var(--brand-main, #511b49); text-align: center;
      }
      .pod-map-card__icon {
        width: 22px; height: 22px; background: currentColor;
        -webkit-mask: var(--icon) center / contain no-repeat; mask: var(--icon) center / contain no-repeat;
      }
      .pod-map-card__mins { font-size: 18px; font-weight: 700; line-height: 1.1; }
      .pod-map-card__mins small { font-size: 11px; font-weight: 600; margin-left: 1px; }
      .pod-map-card__mode { font-size: 11px; color: var(--copy-dark, #3b1235); opacity: .75; }

      /* List cards on the left, in the same style as the map card */
      .location-card.pod-list-card {
        background: var(--white, #fff); color: var(--copy-dark, #3b1235);
        border-radius: calc(var(--rounding, .5rem) * 2); cursor: pointer;
        transition: box-shadow .15s ease;
      }
      .location-card.pod-list-card:hover { box-shadow: 0 4px 16px rgba(25, 2, 26, .1); }
      .pod-list-card .pod-map-card__cat { margin: 0 0 4px; }
      .pod-list-card .card_title-text {
        font-family: larken, Georgia, serif; font-weight: 700; font-size: 1.05rem;
        line-height: 1.2; color: var(--brand-main, #511b49);
      }
      .pod-list-card .card_detail-list { display: none !important; }
      .pod-list-card .pod-map-card__times { margin: 10px 0 0; }
      .pod-list-card .pod-map-card__time { background: var(--white-body, #f7f5ec); padding: 6px 2px 5px; }
      .pod-list-card .pod-map-card__icon { width: 18px; height: 18px; }
      .pod-list-card .pod-map-card__mins { font-size: 15px; }

      /* The development's own card: light on dark, centred */
      .location-card.pod-list-card--dev { background: var(--brand-main, #511b49); text-align: center; }
      .pod-list-card--dev .card_title-div { align-items: center; padding-top: .75rem; padding-bottom: .75rem; }
      .pod-list-card--dev .area-map-logo { filter: brightness(0) invert(1); height: 44px; width: auto; margin: 0 auto; }
      .pod-list-card--dev .card_description-text {
        margin-top: 6px; color: var(--white-body, #f7f5ec);
        font-family: larken, Georgia, serif; font-size: 1rem; line-height: 1.3;
      }
    `;
    document.head.appendChild(s);
  }

  function readTimes(item) {
    const found = {};
    item.querySelectorAll(`${CARD_SEL} ${CARD_DETAIL_SEL}`).forEach(d => {
      const icon = d.querySelector("img")?.getAttribute("src") || "";
      const mins = (d.textContent || "").trim();
      if (!mins) return;
      const mode = MODES.find(m => m.test.test(icon.split("/").pop()));
      if (mode && !found[mode.label]) found[mode.label] = { icon, mins };
    });
    return MODES.filter(m => found[m.label]).map(m => ({ label: m.label, ...found[m.label] }));
  }

  function cardHTML(item) {
    const close = `<button type="button" class="pod-map-card__close" aria-label="Close">` +
      `<svg width="14" height="14" viewBox="0 0 14 14" aria-hidden="true"><path d="M1 1l12 12M13 1L1 13" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg></button>`;

    if (isDevelopmentItem(item)) {
      const logo = item.querySelector(DEV_LOGO_SEL)?.getAttribute("src");
      const devDesc = item.querySelector(CARD_DESC_SEL)?.textContent.trim() || DEV_SUBTITLE;
      return close +
        (logo ? `<img class="pod-map-card__logo" src="${esc(logo)}" alt="Pod TW8">` : `<h3 class="pod-map-card__title">Pod TW8</h3>`) +
        `<p class="pod-map-card__desc">${esc(devDesc)}</p>`;
    }

    const name = item.querySelector(CARD_TITLE_SEL)?.textContent.trim() || "";
    const desc = item.querySelector(CARD_DESC_SEL)?.textContent.trim() || "";
    const cat = item.querySelector(TYPE_SEL)?.textContent.trim() || "";
    const times = readTimes(item);

    return close +
      (cat ? `<div class="pod-map-card__cat"><span class="pod-map-card__dot" style="background:${pinColourFor(item)}"></span>${esc(cat)}</div>` : "") +
      `<h3 class="pod-map-card__title">${esc(name)}</h3>` +
      (desc ? `<p class="pod-map-card__desc">${esc(desc)}</p>` : "") +
      (times.length ? timesHTML(times) : "");
  }

  function timesHTML(times) {
    return `<ul class="pod-map-card__times" aria-label="Travel times from Pod TW8">` +
      times.map(t =>
        `<li class="pod-map-card__time"><span class="pod-map-card__icon" style="--icon:url('${esc(t.icon)}')" aria-hidden="true"></span>` +
        `<span class="pod-map-card__mins">${esc(t.mins)}<small>min</small></span>` +
        `<span class="pod-map-card__mode">${t.label}</span></li>`).join("") +
      `</ul>`;
  }

  // Restyle the list cards on the left to match the map card: category label,
  // Larken title and the same travel tiles. Runs again after list re-renders.
  function decorateListCards() {
    ensureCardCSS();
    document.querySelectorAll(ITEM_SEL).forEach(item => {
      const el = item.querySelector(CARD_SEL);
      if (!el || el.classList.contains("pod-list-card")) return;
      el.classList.add("pod-list-card");
      if (isDevelopmentItem(item)) {
        el.classList.add("pod-list-card--dev");
        return;
      }
      const titleDiv = el.querySelector(".card_title-div");
      const cat = item.querySelector(TYPE_SEL)?.textContent.trim();
      if (titleDiv && cat) {
        titleDiv.insertAdjacentHTML("afterbegin",
          `<div class="pod-map-card__cat"><span class="pod-map-card__dot" style="background:${pinColourFor(item)}"></span>${esc(cat)}</div>`);
      }
      const times = readTimes(item);
      if (titleDiv && times.length) titleDiv.insertAdjacentHTML("beforeend", timesHTML(times));
    });
  }

  let card = null; // { overlay, el, item }

  function closeCard() {
    if (!card) return;
    card.overlay.setMap(null);
    card = null;
  }

  // Pan just enough that the whole card is inside the map
  function keepCardInView() {
    if (!card || !map) return;
    const mapRect = map.getDiv().getBoundingClientRect();
    const r = card.el.getBoundingClientRect();
    const m = 16;
    let dx = 0, dy = 0;
    if (r.left < mapRect.left + m) dx = r.left - mapRect.left - m;
    else if (r.right > mapRect.right - m) dx = r.right - mapRect.right + m;
    if (r.top < mapRect.top + m) dy = r.top - mapRect.top - m;
    else if (r.bottom > mapRect.bottom - m) dy = r.bottom - mapRect.bottom + m;
    if (dx || dy) map.panBy(dx, dy);
  }

  function openCard(item, position, pinEl) {
    closeCard();
    ensureCardCSS();

    const el = document.createElement("div");
    el.className = "pod-map-card";
    el.setAttribute("role", "dialog");
    el.setAttribute("aria-label", item.querySelector(CARD_TITLE_SEL)?.textContent.trim() || "Pod TW8");
    el.innerHTML = cardHTML(item);
    el.querySelector(".pod-map-card__close").addEventListener("click", (e) => {
      e.preventDefault();
      e.stopPropagation();
      closeCard();
    });
    google.maps.OverlayView.preventMapHitsAndGesturesFrom(el);

    const pinH = pinEl ? pinEl.getBoundingClientRect().height : (isDevelopmentItem(item) ? 67 : 44);

    function CardOverlay() {}
    CardOverlay.prototype = new google.maps.OverlayView();
    CardOverlay.prototype.onAdd = function () { this.getPanes().floatPane.appendChild(el); };
    CardOverlay.prototype.draw = function () {
      const p = this.getProjection()?.fromLatLngToDivPixel(position);
      if (!p) return;
      el.style.left = p.x + "px";
      el.style.top = (p.y - pinH - INFO_GAP_PX) + "px";
    };
    CardOverlay.prototype.onRemove = function () { el.remove(); };

    const overlay = new CardOverlay();
    card = { overlay, el, item };
    overlay.setMap(map);
    requestAnimationFrame(() => requestAnimationFrame(keepCardInView));
  }

  // ===== State =====
  let map, overlays = [];
  let itemToOverlay = new WeakMap();

  function clearOverlays() {
    overlays.forEach(o => o.setMap(null));
    overlays = [];
    itemToOverlay = new WeakMap();
  }

  function fitToOverlays() {
    if (!overlays.length) return;
    const bounds = new google.maps.LatLngBounds();
    overlays.forEach(o => bounds.extend(o.getPosition()));
    map.fitBounds(bounds, 56);
  }

  function focusMapOnItem(item, { openInfo = true } = {}) {
    const overlay = itemToOverlay.get(item);
    if (!overlay) return;

    const pos = overlay.getPosition();
    map.panTo(pos);

    const targetZoom = isMobileLayout() ? FOCUS_ZOOM_MOBILE : FOCUS_ZOOM_DESKTOP;
    if (typeof map.getZoom === "function" && map.getZoom() < targetZoom) {
      map.setZoom(targetZoom);
    }

    if (openInfo) {
      openCard(item, pos, overlay.__wrapEl || null);
      google.maps.event.addListenerOnce(map, "idle", keepCardInView);
    }

    flashCard(item);
  }

  // ===== Custom Overlay (DOM pin anchored bottom-centre) =====
  // Option A stacking: top of list = highest z-index
  function createPinOverlay(item, position, baseZ) {
    const iconNode = getIconNode(item);
    if (!iconNode) return null;

    const wrap = document.createElement("div");
    wrap.className = "gmap-dom-pin";
    wrap.style.position = "absolute";
    wrap.style.transform = "translate(-50%, -100%)";
    wrap.style.cursor = "pointer";
    wrap.style.pointerEvents = "auto";
    wrap.style.zIndex = String(baseZ || 10);
    wrap.appendChild(iconNode);

    // Click or tap opens the location card (tap the same pin again to close it)
    wrap.addEventListener("click", (e) => {
      e.preventDefault();
      e.stopPropagation();

      if (card && card.item === item) {
        closeCard();
        return;
      }
      openCard(item, position, wrap);
      flashCard(item);
    });

    function PinOverlay() {
      this.position = position;
      this.el = wrap;
      this.__wrapEl = wrap;
    }
    PinOverlay.prototype = new google.maps.OverlayView();

    PinOverlay.prototype.onAdd = function () {
      const panes = this.getPanes();
      panes.overlayMouseTarget.appendChild(this.el);
    };

    PinOverlay.prototype.draw = function () {
      const proj = this.getProjection();
      if (!proj) return;
      const p = proj.fromLatLngToDivPixel(this.position);
      if (!p) return;
      this.el.style.left = p.x + "px";
      this.el.style.top  = p.y + "px";
    };

    PinOverlay.prototype.onRemove = function () {
      if (this.el && this.el.parentNode) this.el.parentNode.removeChild(this.el);
    };

    PinOverlay.prototype.getPosition = function () {
      return this.position;
    };

    return new PinOverlay();
  }

  function rebuildOverlays({ shouldFit = false } = {}) {
    const mapEl = document.querySelector(MAP_EL_SEL);
    const listWrap = document.querySelector(LIST_WRAP_SEL);
    if (!mapEl || !listWrap || !map) return;

    decorateListCards();
    const items = Array.from(listWrap.querySelectorAll(ITEM_SEL)).filter(isVisible);

    // Keep an open card unless a filter hid its place (phones fire resize often)
    if (card && !items.includes(card.item)) closeCard();
    clearOverlays();

    if (!items.length) return;

    const n = items.length;

    items.forEach((item, idx) => {
      const ll = getItemLatLng(item);
      if (!ll) return;

      const pos = new google.maps.LatLng(ll.lat, ll.lng);

      // Top of list should be on top:
      const z = (n - idx);

      const ov = createPinOverlay(item, pos, z);
      if (!ov) return;

      ov.setMap(map);
      overlays.push(ov);
      itemToOverlay.set(item, ov);
    });

    if (shouldFit) fitToOverlays();
  }

  function attachObservers() {
    const listWrap = document.querySelector(LIST_WRAP_SEL);
    if (!listWrap) return;

    const debounced = debounce(() => {
      rebuildOverlays({ shouldFit: true }); // only on list/filter changes
    }, DEBOUNCE_MS);

    const mo = new MutationObserver(() => debounced());

    mo.observe(listWrap, {
      childList: true,
      subtree: true,
      attributes: true,
      // no class watching (prevents auto-fit on highlight flash)
      attributeFilter: ["style", "hidden", "aria-hidden"]
    });

    window.addEventListener("resize", debounced, { passive: true });
    map.addListener("click", closeCard);
    document.addEventListener("keydown", (e) => { if (e.key === "Escape") closeCard(); });

    window.rebuildGoogleMapPins = () => rebuildOverlays({ shouldFit: true });
    window.__gmapListObserver = mo;
  }

  // Clicking cards focuses map + opens info (desktop + mobile)
  function attachCardClick() {
    document.addEventListener("click", (e) => {
      const card = e.target.closest(CARD_SEL);
      if (!card) return;

      // Allow real links/buttons inside cards to work
      if (e.target.closest("a, button")) return;

      const item = card.closest(ITEM_SEL);
      if (!item) return;

      e.preventDefault();
      e.stopPropagation();

      focusMapOnItem(item, { openInfo: true });
    }, true);
  }

  function init() {
    const mapEl = document.querySelector(MAP_EL_SEL);
    if (!mapEl) return;

    if (mapEl.offsetHeight < 10) {
      setTimeout(init, 60);
      return;
    }

    map = new google.maps.Map(mapEl, {
      center: { lat: 54.5, lng: -2.5 },
      zoom: 6,
      mapTypeControl: true,
      streetViewControl: true,
      fullscreenControl: false,
      styles: MAP_STYLES
    });

    attachCardClick();

    const start = Date.now();
    const t = setInterval(() => {
      const listWrap = document.querySelector(LIST_WRAP_SEL);
      const anyItems = listWrap && listWrap.querySelector(ITEM_SEL);

      if (listWrap && anyItems) {
        clearInterval(t);
        rebuildOverlays({ shouldFit: true }); // initial fit
        attachObservers();
      }

      if (Date.now() - start > 10000) {
        clearInterval(t);
        rebuildOverlays({ shouldFit: true });
        attachObservers();
      }
    }, 80);
  }

  // Use your head loader queue
  if (typeof window.__gmapsRun === "function") {
    window.__gmapsRun(init);
  } else {
    const poll = setInterval(() => {
      if (window.google && window.google.maps) {
        clearInterval(poll);
        init();
      }
    }, 50);
    setTimeout(() => clearInterval(poll), 15000);
  }

})();