(() => {
  // =========================
  // Shared helpers
  // =========================
  const ready = (fn) => {
    if (document.readyState === "loading") {
      document.addEventListener("DOMContentLoaded", fn, { once: true });
    } else {
      fn();
    }
  };

  const debounce = (fn, ms) => {
    let t;
    return () => {
      clearTimeout(t);
      t = setTimeout(fn, ms);
    };
  };

  const norm = (s) => (s || "").trim().replace(/\s+/g, " ");

  const isHoverDevice = () =>
    window.matchMedia &&
    window.matchMedia("(hover: hover) and (pointer: fine)").matches;

  // =========================
  // Config / selectors
  // =========================
  const MAP_FLEX_SEL = ".map-flex";
  const MAP_SEL = ".map";
  const MAP_CONTAINER_SEL = ".m-container";

  const LIST_SEL = '[pin="list"], [pins="list"]';
  const ITEM_SEL = ".plot_ci";
  const CARD_SEL = ".plot-card";

  const PIN_HOLDER_SEL = ".pin-holder";
  const PIN_SEL = ".pin";
  const PIN_WRAP_SEL = ".map-pin";
  const X_SEL = '[axis="x"]';
  const Y_SEL = '[axis="y"]';

  const DEBOUNCE_MS = 80;

  // =========================
  // Pan / zoom viewer
  // =========================
  // Our own engine (in place of the panzoom library) so the site plan and the floor plans move
  // like the building view: they open fitted to the panel, wheel / buttons / double tap zoom
  // smoothly, drags pan with inertia, two fingers pinch-zoom and pan. It keeps the small API the
  // pins and tooltips below use: getTransform(), on("zoom" | "pan", fn).
  function injectViewerCss() {
    if (document.getElementById("pz-viewer-css")) return;
    const s = document.createElement("style");
    s.id = "pz-viewer-css";
    s.textContent = `
      .map.pz-ready{touch-action:none;overflow:hidden;cursor:grab;transition:background-color 300ms ease}
      .map.pz-ready.is-dragging{cursor:grabbing}
      .map.pz-ready .map-flex{transform-origin:0 0;will-change:transform}
      .pz_zoom{position:absolute;right:1rem;bottom:1rem;display:flex;flex-direction:column;gap:.4rem;z-index:20}
      .pz_zoom button{width:2.6rem;height:2.6rem;border:0;cursor:pointer;background:#fff;color:var(--brand-main,#511B49);font-family:Figtree,sans-serif;font-size:1.35rem;line-height:1;border-radius:var(--rounding,.5rem);box-shadow:0 2px 10px rgba(81,27,73,.18);display:flex;align-items:center;justify-content:center}
      .pz_zoom button:hover{background:var(--brand-main,#511B49);color:#fff}
      .pz_zoom button.pz_fit{font-size:.8rem;font-weight:500}
    `;
    document.head.appendChild(s);
  }

  // view: the panel (clips); mover: the element that is transformed; content: the box to fit
  // (inside mover, or mover itself). opts: maxZoom (times the fitted size), fitLabel, bgUrl.
  function createViewer(view, mover, content, opts = {}) {
    injectViewerCss();
    view.classList.add("pz-ready");
    mover.style.transformOrigin = "0 0";
    mover.style.willChange = "transform";
    if (getComputedStyle(view).position === "static") view.style.position = "relative";

    const handlers = { zoom: [], pan: [] };
    const emit = () => { handlers.zoom.forEach((f) => f()); handlers.pan.forEach((f) => f()); };

    let s = 1, tx = 0, ty = 0;      // on screen
    let S = 1, TX = 0, TY = 0;      // easing towards
    let vx = 0, vy = 0;             // inertia, px per 60fps frame
    let fitS = 1, maxS = 8, touched = false, dragged = false, raf = 0, last = 0;

    // The plan's box inside .map-flex at scale 1, and the panel size.
    const geo = () => ({
      vw: view.clientWidth, vh: view.clientHeight,
      x0: content.offsetLeft, y0: content.offsetTop, w: content.offsetWidth, h: content.offsetHeight,
    });
    const apply = () => { mover.style.transform = `translate3d(${tx}px,${ty}px,0) scale(${s})`; emit(); };
    const clampFor = (sc, x, y) => {
      const g = geo(), w = g.w * sc, h = g.h * sc, left = -g.x0 * sc, top = -g.y0 * sc;
      return [
        w <= g.vw ? (g.vw - w) / 2 + left : Math.min(left, Math.max(g.vw - w + left, x)),
        h <= g.vh ? (g.vh - h) / 2 + top : Math.min(top, Math.max(g.vh - h + top, y)),
      ];
    };
    const limits = () => {
      const g = geo();
      if (!g.vw || !g.vh || !g.w || !g.h) return false;
      // the whole plan fits the panel; with data-pz-fit="cover" on the panel it fills it instead
      // (for artwork whose edges can be cropped, like the home page's wide site plan)
      const cover = view.getAttribute("data-pz-fit") === "cover";
      fitS = (cover ? Math.max : Math.min)(g.vw / g.w, g.vh / g.h);
      maxS = fitS * (opts.maxZoom || 8);
      return true;
    };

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
    const fit = (smooth) => {
      if (!limits()) return;
      vx = vy = 0;
      const g = geo(); // centred (with a cover fit the plan is wider or taller than the panel)
      goTo(fitS, (g.vw - g.w * fitS) / 2 - g.x0 * fitS, (g.vh - g.h * fitS) / 2 - g.y0 * fitS, smooth);
    };
    const zoomAt = (factor, cx, cy, smooth = true) => {
      if (!limits()) return;
      if (cx == null) { cx = view.clientWidth / 2; cy = view.clientHeight / 2; }
      const ns = Math.min(maxS, Math.max(fitS, S * factor)), k = ns / S;
      vx = vy = 0; touched = true;
      goTo(ns, cx - (cx - TX) * k, cy - (cy - TY) * k, smooth);
    };
    const local = (x, y) => { const r = view.getBoundingClientRect(); return [x - r.left, y - r.top]; };
    const isUi = (t) => t.closest && t.closest(".pz_zoom,.map-tooltip");

    view.addEventListener("wheel", (e) => {
      if (isUi(e.target)) return;
      e.preventDefault();
      const [cx, cy] = local(e.clientX, e.clientY);
      zoomAt(Math.pow(1.0018, -e.deltaY), cx, cy);
    }, { passive: false });

    // One pointer pans (inertia on release); two pinch-zoom and pan; a quick second tap zooms in.
    // Taps on pins and links are stopped further down the tree, so they never start a pan.
    const pts = new Map();
    let startX = 0, startY = 0, startTx = 0, startTy = 0;
    let pinch = null, samples = [], lastTap = { t: 0, x: 0, y: 0 };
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
        if (!dragged && Math.hypot(dx, dy) > 6) { dragged = true; view.classList.add("is-dragging"); }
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
        const ns = Math.min(maxS, Math.max(fitS, pinch.s * d / pinch.d)), k = ns / pinch.s;
        dragged = true; touched = true; vx = vy = 0;
        goTo(ns, cx - (pinch.cx - pinch.tx) * k, cy - (pinch.cy - pinch.ty) * k, false);
      }
    };
    function onUp(e) {
      if (!pts.has(e.pointerId)) return;
      pts.delete(e.pointerId);
      if (pts.size === 1) { pinch = null; const [p] = [...pts.values()]; beginPan(p[0], p[1]); return; }
      if (pts.size) return;
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
      window.removeEventListener("pointercancel", onUp);
      view.classList.remove("is-dragging");
      if (dragged && !pinch && samples.length > 1) {
        const now = performance.now();
        const recent = samples.filter((p) => now - p[0] < 100);
        if (recent.length > 1) {
          const a = recent[0], b = recent[recent.length - 1], ms = Math.max(8, b[0] - a[0]);
          vx = ((b[1] - a[1]) / ms) * 16.7; vy = ((b[2] - a[2]) / ms) * 16.7;
          const sp = Math.hypot(vx, vy), cap = 60;
          if (sp > cap) { vx *= cap / sp; vy *= cap / sp; }
          if (sp > 0.5) kick(); else vx = vy = 0;
        }
      } else if (!dragged && e.type === "pointerup") {
        const now = performance.now();
        if (now - lastTap.t < 320 && Math.hypot(e.clientX - lastTap.x, e.clientY - lastTap.y) < 30) {
          const [cx, cy] = local(e.clientX, e.clientY);
          zoomAt(1.8, cx, cy);
          lastTap.t = 0;
        } else lastTap = { t: now, x: e.clientX, y: e.clientY };
      }
      pinch = null;
      setTimeout(() => { dragged = false; }, 0);
    }
    view.addEventListener("pointerdown", (e) => {
      if (e.button > 0 || isUi(e.target)) return;
      if (!pts.size) {
        dragged = false; pinch = null;
        window.addEventListener("pointermove", onMove);
        window.addEventListener("pointerup", onUp);
        window.addEventListener("pointercancel", onUp);
      }
      vx = vy = 0;
      if (raf) { S = s; TX = tx; TY = ty; }
      pts.set(e.pointerId, [e.clientX, e.clientY]);
      if (pts.size === 2) beginPinch(); else if (pts.size === 1) beginPan(e.clientX, e.clientY);
    });
    // A drag never counts as a click on whatever it started over.
    view.addEventListener("click", (e) => { if (dragged) { e.preventDefault(); e.stopPropagation(); } }, true);

    // Prevent <a> inside the map from triggering pan/drag
    const stopPanOnAnchors = (e) => {
      if (e.target && e.target.closest && e.target.closest("a")) e.stopImmediatePropagation();
    };
    mover.addEventListener("pointerdown", stopPanOnAnchors, true);

    const zoom = document.createElement("div");
    zoom.className = "pz_zoom";
    zoom.innerHTML = `<button type="button" aria-label="Zoom in">+</button><button type="button" aria-label="Zoom out">−</button><button type="button" class="pz_fit" aria-label="${opts.fitLabel || "Show the whole plan"}">Fit</button>`;
    const [zin, zout, zfit] = zoom.querySelectorAll("button");
    zin.addEventListener("click", () => zoomAt(1.5));
    zout.addEventListener("click", () => zoomAt(1 / 1.5));
    zfit.addEventListener("click", () => { touched = false; fit(true); });
    view.appendChild(zoom);

    // Refit when the panel changes size (rotation, resize, a hidden panel shown) until the visitor
    // has zoomed or panned; after that just keep the plan in bounds.
    const ro = new ResizeObserver(() => {
      if (!limits()) return;
      if (!touched) fit(false);
      else { vx = vy = 0; goTo(Math.min(maxS, Math.max(fitS, S)), TX, TY, false); }
    });
    ro.observe(view);
    ro.observe(content);

    // Match the panel to the plan image's own background, so there's no visible edge. Only when
    // all four corners of the image are the same colour (a padded plan, not a full-bleed picture).
    const bg = opts.bgUrl || (getComputedStyle(content).backgroundImage.match(/url\(["']?(.+?)["']?\)/) || [])[1];
    // The CSS background is fetched without CORS; ask for our own copy (a separate cache entry) so
    // the canvas can read it, and try once more if that fails.
    const sample = (tries) => {
      const img = new Image();
      img.crossOrigin = "anonymous";
      img.onerror = () => { if (tries > 0) setTimeout(() => sample(tries - 1), 800); };
      img.onload = () => {
        try {
          const c = document.createElement("canvas"), w = img.naturalWidth, h = img.naturalHeight;
          c.width = w; c.height = h;
          const g = c.getContext("2d");
          g.drawImage(img, 0, 0);
          const px = [[1, 1], [w - 2, 1], [1, h - 2], [w - 2, h - 2]].map(([x, y]) => g.getImageData(x, y, 1, 1).data);
          const same = px.every((p) => p[3] === 255 && px[0].every((v, i) => Math.abs(v - p[i]) <= 2));
          if (same) view.style.backgroundColor = `rgb(${px[0][0]},${px[0][1]},${px[0][2]})`;
        } catch (e) { /* image not readable cross-origin: keep the panel colour */ }
      };
      img.src = bg + (bg.includes("?") ? "&" : "?") + "pz-bg=" + (2 - tries);
    };
    if (bg) sample(1);

    const api = {
      getTransform: () => ({ x: tx, y: ty, scale: s }),
      on: (name, fn) => { (handlers[name] || (handlers[name] = [])).push(fn); },
      moveTo: (x, y) => { touched = true; goTo(S, x, y, false); },
      zoomAbs: (x, y, sc) => { touched = true; zoomAt(sc / S, x, y, false); },
      fit: () => { touched = false; fit(true); },
    };
    fit(false);
    return api;
  }

  function initPanZoom() {
    const mapFlex = document.querySelector(MAP_FLEX_SEL);
    const view = mapFlex && mapFlex.closest(MAP_SEL);
    const content = mapFlex && mapFlex.querySelector(MAP_CONTAINER_SEL);
    if (!mapFlex || !view || !content) return null;
    const api = createViewer(view, mapFlex, content);
    // Debug handle (kept)
    window.mapPz = api;
    return api;
  }

  // Plot page floor plan (Plot media > Floorplan tab): the same viewer on the floor plan image,
  // so it can be zoomed and moved in place (no lightbox), on desktop and touch.
  function initFloorplanViewer() {
    const holder = document.querySelector('.w-tab-pane[data-w-tab="right-tabs_floorplan"] .tab-content_holder');
    const img = holder && holder.querySelector("img");
    if (!img || holder.querySelector(".pz-fp")) return;
    img.loading = "eager";
    const start = () => {
      const w = img.naturalWidth, h = img.naturalHeight;
      if (!w || !h) return;
      const mover = document.createElement("div");
      mover.className = "pz-fp";
      mover.style.cssText = `position:absolute;left:0;top:0;width:${w}px;height:${h}px`;
      img.style.cssText = "display:block;width:100%;height:100%;max-width:none;object-fit:fill;-webkit-user-drag:none;user-select:none";
      img.draggable = false;
      holder.appendChild(mover);
      mover.appendChild(img);
      holder.style.overflow = "hidden";
      holder.style.height = holder.style.height || "100%";
      createViewer(holder, mover, mover, { maxZoom: 6, fitLabel: "Show the whole floor plan", bgUrl: img.currentSrc || img.src });
    };
    if (img.complete && img.naturalWidth) start();
    else img.addEventListener("load", start, { once: true });
  }

  // =========================
  // Pins: build + inverse scale
  // =========================
  function numberFromEl(el) {
    if (!el) return null;
    const val = (el.textContent || "").trim().replace("%", "");
    const num = Number(val);
    return Number.isFinite(num) ? num : null;
  }

  function getAllLists() {
    return Array.from(document.querySelectorAll(LIST_SEL));
  }

  function getAllItemsFromLists(lists) {
    return lists.flatMap((list) => Array.from(list.querySelectorAll(ITEM_SEL)));
  }

  function applyInversePinScale() {
    const pz = window.mapPz;
    if (!pz || typeof pz.getTransform !== "function") return;

    const tr = pz.getTransform();
    const inv = 1 / (tr.scale || 1);

    document.querySelectorAll(`${MAP_CONTAINER_SEL} ${PIN_WRAP_SEL}`).forEach((pin) => {
      // Always include translate so pins remain centered
      pin.style.transform = `translate(-50%, -50%) scale(${inv})`;
    });
  }

  function buildPins() {
    const mapContainer = document.querySelector(MAP_CONTAINER_SEL);
    const lists = getAllLists();

    if (!mapContainer || !lists.length) return false;

    const items = getAllItemsFromLists(lists);
    if (!items.length) return false;

    // Clear existing pins
    mapContainer.querySelectorAll(PIN_WRAP_SEL).forEach((el) => el.remove());

    let added = 0;

    items.forEach((item) => {
      const holder = item.querySelector(PIN_HOLDER_SEL);
      if (!holder) return;

      const pin = holder.querySelector(PIN_SEL);
      const xEl = holder.querySelector(X_SEL);
      const yEl = holder.querySelector(Y_SEL);
      if (!pin || !xEl || !yEl) return;

      const x = numberFromEl(xEl);
      const y = numberFromEl(yEl);
      if (x === null || y === null) return;

      const wrap = document.createElement("div");
      wrap.className = "map-pin";
      wrap.style.position = "absolute";
      wrap.style.left = `${x}%`;
      wrap.style.top = `${y}%`;
      wrap.style.transform = "translate(-50%, -50%)"; // scale applied after build
      wrap.style.zIndex = "10";

      wrap.appendChild(pin.cloneNode(true));
      mapContainer.appendChild(wrap);
      added++;
    });

    // Re-apply inverse scaling after rebuild
    applyInversePinScale();

    if (added) console.log(`[map pins] Added ${added} pins (from ${lists.length} list(s))`);
    return !!added;
  }

  // Observe lists (including lists inserted later)
  function initPinObservers() {
    const debouncedRebuild = debounce(buildPins, DEBOUNCE_MS);

    const attached = new WeakSet();
    const listObservers = new Map();

    function attachToList(listEl) {
      if (!listEl || attached.has(listEl)) return;
      attached.add(listEl);

      const mo = new MutationObserver((mutations) => {
        const relevant = mutations.some((m) => {
          const added = Array.from(m.addedNodes || []).some(
            (n) => n.nodeType === 1 && (n.matches?.(ITEM_SEL) || n.querySelector?.(ITEM_SEL))
          );
          const removed = Array.from(m.removedNodes || []).some(
            (n) => n.nodeType === 1 && (n.matches?.(ITEM_SEL) || n.querySelector?.(ITEM_SEL))
          );
          return added || removed;
        });

        if (relevant) debouncedRebuild();
      });

      mo.observe(listEl, { childList: true, subtree: true });
      listObservers.set(listEl, mo);
    }

    function scanAndAttach() {
      getAllLists().forEach(attachToList);
    }

    // Initial attach + initial build
    scanAndAttach();
    debouncedRebuild();

    // If lists appear/disappear later (tabs/filters/etc.), attach and rebuild.
    // Optimized to only fire when list wrappers are added/removed, avoiding pin rebuild loops.
    const moLists = new MutationObserver((mutations) => {
      const hasListChange = mutations.some(m => 
        Array.from(m.addedNodes).some(n => n.nodeType === 1 && (n.matches?.(LIST_SEL) || n.querySelector?.(LIST_SEL))) ||
        Array.from(m.removedNodes).some(n => n.nodeType === 1 && (n.matches?.(LIST_SEL) || n.querySelector?.(LIST_SEL)))
      );

      if (hasListChange) {
        scanAndAttach();
        debouncedRebuild();
      }
    });
    moLists.observe(document.body, { childList: true, subtree: true });

    // Debug handles (kept)
    window.rebuildMapPins = buildPins;
    window.__mapPinsListObserver = moLists;
    window.__mapPinsObservers = () => Array.from(listObservers.values());
  }

  // Keep pins scaled on zoom (single hookup; removed your duplicate script)
  function initInverseScalingListener() {
    const pz = window.mapPz;
    if (!pz || typeof pz.on !== "function") return;
    applyInversePinScale();
    pz.on("zoom", applyInversePinScale);
  }

  // =========================
  // Tooltip / mobile scroll behaviour
  // =========================
  function initTooltipAndTapBehaviour() {
    const map = document.querySelector(MAP_SEL);
    const mapContainer = document.querySelector(MAP_CONTAINER_SEL);
    if (!map || !mapContainer) return;

    // Ensure .map can anchor absolute tooltip
    const mapStyle = getComputedStyle(map);
    if (mapStyle.position === "static") map.style.position = "relative";

    // One shared plot card for the pins.
    // - Mouse: hovering a pin shows its card next to it; moving between pins swaps the card in place,
    //   and the card stays while the pointer moves onto it (click it to open the plot).
    // - Touch / pen: the first tap on a pin shows its card, a tap on the card opens the plot, tapping
    //   the same pin again or the map closes it.
    // - Stacked layout (phones: plot list above the plan): a tap on a pin scrolls the list to that
    //   plot's card and highlights it, first restoring the list if the plan is maximised.
    // The mode is decided per interaction from the pointer type and the layout, not once on load.
    const tip = document.createElement("div");
    tip.className = "map-tooltip";
    tip.setAttribute("role", "dialog");
    map.appendChild(tip);

    if (!document.getElementById("map-tooltip-css")) {
      const s = document.createElement("style");
      s.id = "map-tooltip-css";
      s.textContent = `
        .map-tooltip{position:absolute;z-index:9999;left:0;top:0;visibility:hidden;opacity:0;pointer-events:none;
          transform:translateY(8px) scale(.97);transform-origin:var(--tip-origin,top left);
          transition:opacity 180ms ease,transform 260ms cubic-bezier(.23,1,.32,1),visibility 0s linear 260ms}
        .map-tooltip.is-open{visibility:visible;opacity:1;transform:none;pointer-events:auto;transition:opacity 180ms ease,transform 260ms cubic-bezier(.23,1,.32,1)}
        .map-tooltip.is-moving{transition:left 200ms cubic-bezier(.23,1,.32,1),top 200ms cubic-bezier(.23,1,.32,1),opacity 180ms ease,transform 260ms cubic-bezier(.23,1,.32,1)}
        .map-tooltip .plot-card{max-width:340px;pointer-events:auto;cursor:pointer;-webkit-tap-highlight-color:transparent;box-shadow:0 10px 30px rgba(25,2,26,.22)}
        .is-pin-target .plot-card{animation:pin-target 1.6s ease}
        @keyframes pin-target{0%,60%{box-shadow:0 0 0 3px var(--brand-main,#511B49)}100%{box-shadow:0 0 0 3px transparent}}
        .pin > *{pointer-events:none}
      `;
      document.head.appendChild(s);
    }

    let activePin = null;
    let closeTimer = null;
    let clearTimer = null;

    const stopCloseTimer = () => {
      if (closeTimer) clearTimeout(closeTimer);
      closeTimer = null;
    };
    const setActivePin = (pinWrap) => {
      mapContainer.querySelectorAll(`${PIN_WRAP_SEL}.is-active`).forEach((p) => p.classList.remove("is-active"));
      if (pinWrap) pinWrap.classList.add("is-active");
    };

    const closeTooltip = () => {
      stopCloseTimer();
      activePin = null;
      setActivePin(null);
      tip.classList.remove("is-open", "is-moving");
      // empty it after the fade so it doesn't vanish mid-animation
      clearTimeout(clearTimer);
      clearTimer = setTimeout(() => { if (!activePin) tip.innerHTML = ""; }, 300);
    };

    function findItemForPin(pinWrap) {
      const pinLabel = norm(pinWrap.querySelector(".pin")?.textContent);
      if (!pinLabel) return null;

      const items = getAllItemsFromLists(getAllLists());
      for (const item of items) {
        const holderLabel = norm(item.querySelector(".pin-holder .pin")?.textContent);
        if (holderLabel === pinLabel) return item;
      }
      return null;
    }

    function findCardForPin(pinWrap) {
      const item = findItemForPin(pinWrap);
      return item ? item.querySelector(CARD_SEL) : null;
    }

    // phones: the plot list sits above the plan
    const isStacked = () => {
      const list = document.querySelector(".left-container"), plan = document.querySelector(".right-container");
      if (!list || !plan) return false;
      return plan.getBoundingClientRect().top >= list.getBoundingClientRect().top + 40;
    };

    function showInList(pinWrap) {
      const item = findItemForPin(pinWrap);
      if (!item) return;
      setActivePin(pinWrap);
      const plan = document.querySelector(".right-container");
      const btn = document.querySelector(".expand-button");
      const maxed = plan && plan.classList.contains("open");
      if (maxed && btn) btn.click(); // the plan is maximised: bring the list back first
      setTimeout(() => {
        item.scrollIntoView({ behavior: "smooth", block: "nearest", inline: "center" });
        item.classList.remove("is-pin-target");
        void item.offsetWidth;
        item.classList.add("is-pin-target");
        setTimeout(() => item.classList.remove("is-pin-target"), 1700);
      }, maxed ? 450 : 0);
    }

    function positionTooltip(pinWrap) {
      if (!pinWrap || !pinWrap.isConnected) return;

      const pinRect = pinWrap.getBoundingClientRect();
      const mapRect = map.getBoundingClientRect();
      const tipW = tip.offsetWidth, tipH = tip.offsetHeight;
      const mapW = mapRect.width, mapH = mapRect.height;
      const gap = 10;

      // beside the pin: right if it fits, else left; below if it fits, else above
      const right = pinRect.right - mapRect.left + gap;
      const left = pinRect.left - mapRect.left - gap - tipW;
      const below = pinRect.top - mapRect.top;
      const above = pinRect.bottom - mapRect.top - tipH;
      const goRight = right + tipW <= mapW || left < 0;
      const goDown = below + tipH <= mapH || above < 0;
      const x = Math.max(8, Math.min(goRight ? right : left, mapW - tipW - 8));
      const y = Math.max(8, Math.min(goDown ? below : above, mapH - tipH - 8));

      tip.style.left = `${x}px`;
      tip.style.top = `${y}px`;
      tip.style.setProperty("--tip-origin", `${goDown ? "top" : "bottom"} ${goRight ? "left" : "right"}`);
    }

    function openTooltip(pinWrap) {
      stopCloseTimer();
      clearTimeout(clearTimer);
      if (activePin === pinWrap && tip.classList.contains("is-open")) return;

      const card = findCardForPin(pinWrap);
      if (!card) return;

      const wasOpen = tip.classList.contains("is-open");
      activePin = pinWrap;
      setActivePin(pinWrap);
      tip.innerHTML = "";
      tip.appendChild(card.cloneNode(true));
      // already showing another pin's card: glide to the new pin instead of closing and reopening
      tip.classList.toggle("is-moving", wasOpen);
      void tip.offsetWidth; // lay out the new card so it can be measured and positioned now
      positionTooltip(pinWrap);
      tip.classList.add("is-open");
    }

    // Keep the card clickable and away from the plan's pan/zoom. Bubble phase, so links inside
    // still get the click first.
    const isolate = (e) => e.stopPropagation();
    ["pointerdown", "pointerup", "mousedown", "mouseup", "touchstart", "touchend", "click", "wheel"].forEach((ev) => {
      tip.addEventListener(ev, isolate, false);
    });

    // A click or tap on the plan away from pins and the card closes it
    map.addEventListener("click", (e) => {
      if (e.target.closest(".map-tooltip") || e.target.closest(PIN_WRAP_SEL)) return;
      closeTooltip();
    });
    document.addEventListener("keydown", (e) => { if (e.key === "Escape") closeTooltip(); });

    // Follow the pin while the plan pans or zooms (beside-pin mode only)
    const pz = window.mapPz;
    if (pz && typeof pz.on === "function") {
      const sync = () => { if (activePin) { tip.classList.remove("is-moving"); positionTooltip(activePin); } };
      pz.on("zoom", sync);
      pz.on("pan", sync);
    }
    new ResizeObserver(() => { if (activePin) positionTooltip(activePin); }).observe(map);

    // Mouse: hover
    mapContainer.addEventListener("pointerover", (e) => {
      if (e.pointerType !== "mouse" || isStacked()) return;
      const pinWrap = e.target.closest(PIN_WRAP_SEL);
      if (pinWrap) openTooltip(pinWrap);
    });
    const leave = (e) => {
      if (e.pointerType !== "mouse") return;
      const toEl = e.relatedTarget;
      if (toEl && toEl.closest && (toEl.closest(PIN_WRAP_SEL) || toEl.closest(".map-tooltip"))) return;
      stopCloseTimer();
      closeTimer = setTimeout(closeTooltip, 160);
    };
    mapContainer.addEventListener("pointerout", (e) => { if (e.target.closest(PIN_WRAP_SEL)) leave(e); });
    tip.addEventListener("pointerenter", stopCloseTimer);
    tip.addEventListener("pointerleave", leave);

    // Mouse click on a pin (e.g. keyboard users, or a click without hover): toggle its card
    mapContainer.addEventListener("click", (e) => {
      const pinWrap = e.target.closest(PIN_WRAP_SEL);
      if (!pinWrap || e.pointerType === "touch") return;
      if (lastTapAt && performance.now() - lastTapAt < 600) return; // the tap handler below dealt with it
      if (isStacked()) { closeTooltip(); showInList(pinWrap); return; }
      openTooltip(pinWrap);
    });

    // Touch / pen: tap a pin to show its card, tap again to close
    let down = null, lastTapAt = 0;
    mapContainer.addEventListener("pointerdown", (e) => {
      if (e.pointerType === "mouse") return;
      const pinWrap = e.target.closest(PIN_WRAP_SEL);
      if (!pinWrap) return;
      down = { pinWrap, x: e.clientX, y: e.clientY };
      e.stopPropagation(); // a tap on a pin isn't the start of a pan
    }, true);
    mapContainer.addEventListener("pointerup", (e) => {
      if (!down) return;
      const { pinWrap } = down;
      const moved = Math.abs(e.clientX - down.x) > 8 || Math.abs(e.clientY - down.y) > 8;
      down = null;
      if (moved) return;
      e.preventDefault();
      e.stopPropagation();
      lastTapAt = performance.now();
      if (isStacked()) { closeTooltip(); showInList(pinWrap); return; }
      if (activePin === pinWrap && tip.classList.contains("is-open")) closeTooltip();
      else openTooltip(pinWrap);
    }, true);

    window.closeMapTooltip = closeTooltip;
  }

  // =========================
  // Boot
  // =========================
  ready(() => {
    initPanZoom();
    initFloorplanViewer();
    initPinObservers();
    initInverseScalingListener();

    // Wait until pins + at least one list exist (same approach, but shorter)
    const start = Date.now();
    const t = setInterval(() => {
      const pins = document.querySelectorAll(`${MAP_CONTAINER_SEL} ${PIN_WRAP_SEL}`).length;
      const lists = document.querySelectorAll(LIST_SEL).length;

      if (pins && lists) {
        clearInterval(t);
        initTooltipAndTapBehaviour();
      }

      if (Date.now() - start > 8000) {
        clearInterval(t);
        console.warn("[map tooltip] Timed out waiting for pins/lists");
      }
    }, 60);
  });
})();