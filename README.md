# Pod TW8 (TSL) – custom code

Custom JS and CSS for the Pod TW8 Tidy Space Lite site (Webflow, Tidywork Studio workspace). The site is a duplicate of Thatchwell Park.

Pod TW8 is NHG Homes' apartment development in Brentford: Block B, "Croyde Court", with studio, 1-bed and 2-bed apartments on floors LG to 7 and a 4th-floor roof terrace.

The repo was renamed from `tsl-paragon` on 8 Dec 2026, before any site loaded it. Always use the `tsl-podtw8` URLs.

Started on 8 Dec 2026 as a copy of exactly what Thatchwell Park loads, so Pod TW8 can change without affecting the other TSL sites that load `tsl2` and `tsl-3` unversioned:

- From `pixelsilo/tsl2` at `fabccc2`: `navbar.js`, `compare.js`, `core.js`, `favourite.js`, `map.js`, `styles.css`, and `panzoom-map-lloyd-park.js`, renamed here to `js/panzoom-map.js`.
- From `pixelsilo/tsl-3` at `9cec174`: `update-form-3.js`.

Files are plain scripts with no build step. They are served by jsDelivr, pinned to a git tag.

**Webflow site:** `6b1897dc47fef8fd812bf3f6`, staging at https://podtw8.webflow.io (no custom domain yet).

**Current release:** tag `v1.0.0`, identical to Thatchwell Park's code. Published to webflow.io on 9 Dec 2026.

## Files

| File | Loaded on | What it does |
|---|---|---|
| `css/styles.css` | All pages (site head) | Small style fixes |
| `js/panzoom-map.js` | All pages (site footer) | Site plan pan/zoom, map pins from the CMS lists, tooltips. Still Lloyd Park's map logic and needs adapting to Pod TW8's plan |
| `js/navbar.js` | All pages | Nav behaviour |
| `js/compare.js` | All pages | Compare plots |
| `js/core.js` | All pages | 3D Vista relopen, price formatting |
| `js/favourite.js` | All pages | Favourites |
| `js/update-form-3.js` | All pages | Admin update form |
| `js/map.js` | Area Map page (page footer) | Google area map |

`panzoom.min.js` (unpkg) and Finsweet Attributes are still loaded directly in Webflow.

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
