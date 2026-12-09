# Pod TW8 (TSL) – custom code

Custom JS and CSS for the Pod TW8 Tidy Space Lite site (Webflow, Tidywork Studio workspace). The site is a duplicate of Thatchwell Park.

Pod TW8 is NHG Homes' apartment development in Brentford: Block B, "Croyde Court", with studio, 1-bed and 2-bed apartments on floors LG to 7 and a 4th-floor roof terrace.

The repo was renamed from `tsl-paragon` on 8 Dec 2026, before any site loaded it. Always use the `tsl-podtw8` URLs.

Started on 8 Dec 2026 as a copy of exactly what Thatchwell Park loads, so Pod TW8 can change without affecting the other TSL sites that load `tsl2` and `tsl-3` unversioned:

- From `pixelsilo/tsl2` at `fabccc2`: `navbar.js`, `compare.js`, `core.js`, `favourite.js`, `map.js`, `styles.css`, and `panzoom-map-lloyd-park.js`, renamed here to `js/panzoom-map.js`.
- From `pixelsilo/tsl-3` at `9cec174`: `update-form-3.js`.

Files are plain scripts with no build step. They are served by jsDelivr, pinned to a git tag.

**Webflow site:** `6b1897dc47fef8fd812bf3f6`, staging at https://podtw8.webflow.io (no custom domain yet).

**Current release:** tag `v1.15.1` (floor plan pins: white discs with the plot number in Larken and a status-colour ring, plum when active, re-centred in each flat in the CMS and lined up in rows and columns; plot card: hover shows it beside the pin and glides between pins, a touch tap shows it and a second tap or a tap on the plan closes it, on phones a tap scrolls the plot list to the card and restores the list if the plan is maximised; Building and Site plan are real Webflow tabs, the building view draws into the Building pane; gallery: Webflow lightbox removed, thumbnail drawer added; gallery slider shows whole images over a blurred copy, wider dots; nav has one Gallery link (dropdown hidden in Webflow, kept for an interior gallery later); site plan map clipped to its oval; no underline on the map tabs; home map: Building / Site plan tabs in the panel tab bar, the panel fades in once settled; site plan map fades only at its right edge; site plan keeps the original shapes, extended; the hover covers the whole building incl. the roof terrace; card floor tag and tenure in body type; site plan view: wide artwork that fills the panel, building lights up on hover and opens the building view, no floor pins; wide uppercase labels across the site: buttons, tabs, tags, card titles, pins and compare labels; Archivo Expanded stand-in for Freizeit 120 on uppercase labels; area map cards: own branded card instead of Google's pop-up, travel times as icon tiles, list cards to match; area map categories renamed to NHG's, one colour each; area map uses NHG's base map style; area map pins in NHG's style: teardrop pins coloured by category and a plum Pod TW8 pin; building view lists every floor with its availability, worked out from the plot cards, or the floor's "Floor message" from the CMS when set; Larken in the building view title and labels; the plot page floor plan uses the same pan/zoom viewer as the site and floor plans, with no lightbox; plans open fitted with the panel matched to the image colour). Published to webflow.io on 9 Dec 2026.

## Plot data

`data/build_plots.py` holds the 179 plots transcribed from the Block B floorplan PDFs (Studios V6a, 1 bed V5, 2 bed V6a): one row per layout with its sq m, sq ft and plots by floor. Run `python data/build_plots.py` from `data/` to rebuild `data/plots.csv`. It checks that plots 1 to 179 are each present exactly once.

In Webflow the Apartment Blocks collection holds the nine floors (slugs `lower-ground`, `ground`, `first` … `seventh`), Saxon Wharf style. Each floor has a Level Plan cropped from the Apartment Locators pages of the floorplan PDFs, with the printed plot numbers removed. Every plot is linked to its floor, and its x/y pin is where its number sits on that plate in the PDF. Every plot has tenure Shared Ownership and availability Coming Soon. Each plot's floorplan image is its layout's sheet from the PDFs (`pod-tw8-layout-NN.webp`, where NN is the layout number in `build_plots.py`). Prices and per-plot availability are not in the PDFs and need the client's price list.

## Area map data

`data/local_areas.json` lists the Local Areas items: the development row (Block B, The Paragon, Boston Park Road, TW8 9RN) and 47 places, with Google Maps pins, category slugs and descriptions. The places come from the map on NHG's Pod TW8 page (https://nhghomes.com/developments/pod-tw8, minus the demolished Griffin Park and the conservatory inside Kew), the brochure's local-area and travel pages, plus nearby schools and health services. The development pin is the centre of the Block B building in OpenStreetMap. NHG's own pin is 11 m away. Google's Block B pin is on the north edge, where routing starts from Reynard Way behind the site and adds long detours. Pins for large gated places sit at an entrance, such as Kew at Elizabeth Gate. Each Webflow item's slug is the name slugified, or the place's `slug` where one is given. The 37 Gillingham items left over from Thatchwell Park stay archived.

Travel times come from `data/local_area_times.py`. It uses the Google Distance Matrix API, with a weekday 09:00 departure for public transport and car. Set `GOOGLE_MAPS_API_KEY` and run it from `data/`. It writes `data/local_area_times.csv` with times keyed by slug, to patch onto the existing items.

## Brand

From the NHG brochure: plum `#511B49`, coral `#E17A61`, sky `#A7CDDF`, lilac `#CDA3CC`, pink `#F5B2C2`, cream `#F7F5EC`. The brochure uses three fonts; the site uses these:
- **Larken** (display headings, Bold 700 and Black 900): the real font, from the Adobe Fonts kit `izq8imv`, connected in Webflow Site settings.
- **Freizeit** (body text): needs a paid web licence, so the site uses the stand-in **Figtree** (400/500/700, uploaded in Webflow Site settings > Fonts).
- **Freizeit 120** (the wide cut for uppercase labels): stand-in **Archivo Expanded** (600/700, uploaded in Webflow Site settings > Fonts). `css/styles.css` applies it to the nav links, the phone menu, buttons, tabs and toggles, plot card titles and availability, plan pins, Compare row labels, the area map filter chips, and the category and travel-mode labels on the map cards. The building view floor list, the plot card floor tag and tenure, and the plot page floor tags stay in Figtree (noted in the CSS).

## Files

| File | Loaded on | What it does |
|---|---|---|
| `css/styles.css` | All pages (site head) | Small style fixes |
| `js/gallery.js` | All pages (site footer) | Gallery slider (`.slider-gallery`, no Webflow lightbox): gives each slide its image as `--sg-bg` so `css/styles.css` shows it whole over a blurred copy, and adds an "All photos" thumbnail drawer that drives Webflow's dots |
| `js/floor-picker.js` | Home page (site footer, runs on `/` only) | Covers the home page map panel with the exterior CGI and one clickable band per floor (Lower Ground to 7th), linking to each floor page. It rests filling the panel with most of the sky cropped, and refits on resize until touched. Wheel, the +/−/Fit buttons and double tap zoom smoothly; dragging pans with inertia; two fingers pinch-zoom and pan; zooming out shows the whole image (a drag never opens a floor). Lower Ground is a band under the tall block, extended down from the ground floor (a floor with no band would get its own button instead). The title box lists every floor with its availability: "N of M available", "Coming soon" or "Sold out", counted from the plot cards on the page (floor pill + status class). If a floor has a **Floor message** in Apartment Blocks, that shows instead; the home page Apartment Blocks list carries it in a hidden `[fp-floor][fp-message]` element bound to the CMS. The home page's right-hand panel has two real Webflow tabs, **Building** (`right-tabs_building`, the default; the building view is drawn into its pane) and **Site plan** (`right-tabs_site-plan`, the `.map` pane). On the site plan the floor picker swaps in `images/site-plan-wide.webp` (made by `tools/site-plan-make.js`: surroundings faded, brand shapes run to the sides), sets `data-pz-fit="cover"` so it fills the panel, hides the floor pins, and uses `images/site-plan-building.png` as the hover highlight and hit test (click the building to go back to the building view) |
| `js/floor-bands.json` | Loaded by `floor-picker.js` | The floor bands on the CGI. Each building face (tall block, middle wing, left block) lists its floors bottom to top, its edge lines (a bottom and a top corner each) and one set of floor heights as fractions of the way up. Every edge uses the same heights, so floor lines always line up; a floor's band is the strip between two heights across every edge |
| `js/panzoom-map.js` | All pages (site footer) | Pan/zoom map with pins from the CMS lists. On the home page it draws the floor pins on the site plan; on a floor page it draws that floor's plot pins on its Level Plan. Plots and floors without x/y are skipped. Uses its own pan/zoom engine (not the panzoom library): opens with the whole plan fitted to the panel, wheel, +/−/Fit buttons and double tap zoom smoothly, drags pan with inertia, two fingers pinch; the panel takes the plan image's corner colour so there is no edge. On the plot page it also drives the Floorplan tab image (zoom and move in place; the Webflow lightbox was removed) |
| `js/navbar.js` | All pages | Nav behaviour |
| `js/compare.js` | All pages | Compare plots |
| `js/core.js` | All pages | 3D Vista relopen, price formatting |
| `js/favourite.js` | All pages | Favourites |
| `js/update-form-3.js` | All pages | Admin update form |
| `js/map.js` | Area Map page (page footer) | Google area map |

`panzoom.min.js` (unpkg) and Finsweet Attributes are still loaded directly in Webflow.

## Refining the floor bands

Serve this folder on port 5500 (`python -m http.server 5500` from the repo root) and open http://localhost:5500/tools/band-editor.html. It draws every floor at once over the CGI. Only the corners (top and bottom of each edge line) move freely: drag them to set the perspective (they snap to corners on other faces; hold Alt to stop; Shift locks to the original axis). Floor lines are plum diamonds that slide up and down the edges, moving on every edge of the face together. "Even out floors" spaces them evenly. Add or remove edges to follow corners and returns. Ctrl/Alt + wheel or +/− zooms, Space-drag pans. Edits autosave in the browser. Download `floor-bands.json`, replace `js/floor-bands.json`, then release as below.

## Releasing

1. Edit the files, commit and push.
2. Tag the release: `git tag -a v1.0.1 -m "what changed"` then `git push origin v1.0.1`.
3. Check that `https://cdn.jsdelivr.net/gh/pixelsilo/tsl-podtw8@v1.0.1/js/core.js` returns the new code.
4. Change the version in the Webflow site head and footer, and in the Area Map page footer, then publish to webflow.io for review. Publish live only after approval.

Never move or re-push an existing tag, because jsDelivr caches tagged files permanently. To roll back, set the version back to the previous tag and republish.

## Local testing

Serve this folder on port 5500 (e.g. VS Code Live Server, or `npx serve -l 5500`). Then swap the CDN block in Webflow custom code for the commented-out Local block. Keep script order the same: the scripts rely on `DOMContentLoaded` and on loading in order.

## Webflow side

The site head, footer and Area Map page code to paste is in `webflow-custom-code.html`.

## Demo data (remove before launch)

Until NHG sends real figures, the 179 plots carry **demo** values: prices from size and floor, a 25% share, rent at 2.75% of the unsold share, service charges by type, statuses (6th and 7th floors Coming Soon, the rest Available, Reserved or Sold by plot number) and thumbnails cycling through each plot's gallery. The nav shows a **Demonstration data** badge (class `demo-badge`, in the navigation component) while this is the case. Replace the values with NHG's and delete the badge before the site goes live.
