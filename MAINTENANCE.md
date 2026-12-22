# Nivra — Maintenance Guide

A routine for keeping Nivra healthy. Do a full cycle every **3–4 months**, and the quick checks monthly.

## Calendar

| When | What |
|---|---|
| Monthly | Read store reviews and `support@bhyresh.me`; check GitHub issues; confirm the privacy page and support address still work |
| Every 3–4 months | Update dependencies, run the test checklist, ship a patch or small feature |
| Yearly | Review the privacy policy, store text and screenshots for accuracy; check the licence notices |

## Quarterly cycle

### 1. Update dependencies
```
npm outdated
npm audit
npm update pdfjs-dist       # PDF.js fixes rendering and security bugs often
npm run build
npm test
```
After a PDF.js upgrade, open several different PDFs: a text document with an outline, a scanned file, one with images and a watermark, one with forms, and a CJK or non-Latin file. Check nothing renders blank (WASM decoders, fonts and cmaps are copied by `build.js`).

### 2. Watch for platform changes
- Chrome Extensions "What's new" and the Manifest V3 / `declarativeNetRequest` notes
- Microsoft Edge Add-ons developer policies
- Opera: its Chromium version (`opera://about`) must stay at or above `minimum_chrome_version` in `manifest.json`
- Firefox: the Extension Workshop blog and AMO policies (blocking `webRequest` in MV3, host-permission prompts, `data_collection_permissions`), and the current ESR (bump `strict_min_version` in `manifest.firefox.json` only when needed)
- Anything that changes how PDF navigations are handled or how file URLs are permitted

### 3. Test checklist (≈20 min in Edge and Chrome, plus ≈10 min each in Opera and Firefox)
Load `dist/` unpacked (`npm run package` first), then check:

- [ ] A web PDF opens in Nivra; turning Nivra off in the popup restores the browser viewer
- [ ] A local PDF opens (with "Allow access to file URLs" on) and via the popup drop zone / picker
- [ ] Smart Dark: photos stay in colour on a normal document, on a document with a diagonal watermark, and on a scanned page; thumbnails match
- [ ] All seven modes, the profiles, brightness / contrast; settings restored after reload
- [ ] "Remember for this site" (web) and "for local files"
- [ ] Outline tab (on a PDF with bookmarks and one without), search, zoom, fit, two-page view, rotate (button + R)
- [ ] Print (also a Letter PDF on A4 paper: no white strips), download transformed copy, document properties
- [ ] Bottom bar collapse / expand; Appearance button label animation and mode swap
- [ ] Fresh install opens the welcome page; removing the extension opens the goodbye page (both load from GitHub Pages); the goodbye feedback form sends
- [ ] Updating from the previous version (load the old build, then the new one, or use the store update) opens `update.html` with the new and old version and the new release highlighted
- [ ] With "Allow access to file URLs" off, the popup shows a red banner and the toolbar icon has a red "!" badge; with it on, both are gone
- [ ] Fresh install opens the setup window (`setup/setup.html`): red with "Open Nivra settings" until the switch is on, then it turns green by itself (Firefox: "Allow site access")
- [ ] No red errors in the viewer console (F12) and none under the extension's Errors on `edge://extensions`
- [ ] `npm test` passes
- [ ] `node tests/baseline-check.js` shows only the files you meant to change in the Chromium package (then `--update` it)

**Opera** (`npm run package:opera`, load `dist-opera/` on `opera://extensions`):
- [ ] A web PDF opens in Nivra; toggling off restores Opera's viewer
- [ ] A local PDF opens with "Allow access to file URLs" on; the popup banner and "Local file access" button open `opera://extensions`
- [ ] Popup says "Opera"; the welcome page names Opera and its cube Extensions button; the goodbye page shows the Opera store line
- [ ] A PDF with non-embedded standard fonts (e.g. plain Times/Courier text) and a CJK PDF render correctly: they use the base64-encoded fonts and CMaps

**Firefox** (`npm run package:firefox`, then `npx web-ext run --source-dir dist-firefox`):
- [ ] `npx web-ext lint --source-dir dist-firefox`: 0 errors (9 known warnings, listed in `STORE_LISTING.md`)
- [ ] Popup asks for site access; after "Allow site access" a web PDF opens in Nivra, and the red box then says local PDFs open in Firefox's viewer. No recent files, "Open in Nivra" or "Site access" rows
- [ ] Toggling off and reloading gives Firefox's viewer; toggling on with a web PDF tab open moves it into Nivra
- [ ] A local PDF stays in Firefox's viewer, the popup says "Choose a PDF", which opens a small window; there Enter, a click anywhere or a drop picks the file, the PDF opens in a tab of the original window and the small window closes (also try it from a private window)
- [ ] Welcome page shows the Firefox steps; uninstalling opens the goodbye page with the Firefox store line

### 4. Housekeeping
- Review store reviews (anything under 3 stars is an early warning) and note repeat complaints
- Confirm `https://bhyreshbs.github.io/Nivra/privacy.html` loads and shows the current contact address
- Send a test mail to `support@bhyresh.me` and confirm it arrives
- Keep `package.json`, `manifest.json` and `manifest.firefox.json` versions identical (and the `v…` label in `popup/popup.html`); `npm run package:firefox` refuses mismatched manifests
- Confirm `welcome.html`, `update.html`, `privacy.html`, `donate.html` and `goodbye.html` load under `https://bhyreshbs.github.io/Nivra/` (`SITE_URL` in `background/sw.js`); all but the goodbye page share one navbar (Welcome / What's new / Privacy / Donate), kept identical by `tests/site-nav.test.mjs`
- Send a test note through the goodbye page's feedback form and confirm it arrives (Web3Forms; the access key is `FEEDBACK_KEY` in `docs/goodbye.html`, and the free plan has monthly limits)
- Check the latest release is the first entry on `docs/update.html` and in `CHANGELOG.md`
- Live Edge listing: https://microsoftedge.microsoft.com/addons/detail/kecobckfpgekkaempmadljlmfplkbalp

## Releasing an update

1. Bump `version` in `manifest.json`, `manifest.firefox.json`, `package.json` (`npm version X --no-git-tag-version` also fixes `package-lock.json`) and the `v…` label in `popup/popup.html`. **Add the release to `docs/update.html` (top of the list, `data-v` = the version) and `CHANGELOG.md`**: Nivra opens the update page after every update, and `tests/update-page.test.mjs` fails if the newest entry is not the current version. Every browser always ships the same version, and for now releases stay in the 1.7.x series (next: 1.7.2, 1.7.3, …) unless you decide otherwise. Each new version must be higher than anything already on a store. **Update notice:** the popup shows "update available" when `docs/version.json` is higher than the installed version. Change `docs/version.json` (and push, so GitHub Pages serves it) only AFTER the new version is live on the stores; `tests/update-check.test.mjs` fails if it is ahead of `manifest.json`.
2. `npm test`, `npm run build`, `npm run package:all` (or the three `package*` scripts one by one).
3. Load `dist/` (Edge), `dist-opera/` (Opera) and `dist-firefox/` (Firefox) and run the checklist above.
4. Commit, then tag the release: `git tag v<version>`.
5. **Edge:** Partner Center → the extension → **Update** → upload `nivra-chromium-<version>.zip`, update the listing text/screenshots if anything visible changed, add certification notes (see `STORE_LISTING.md`), then submit.
6. **Opera:** addons.opera.com developer dashboard → Nivra → upload `nivra-opera-<version>.zip` as a new version (not the Edge zip: Opera rejects PDF.js's raw font/CMap files).
7. **Firefox:** build the upload from the tagged source (not the working copy; see "Firefox Add-ons" in `STORE_LISTING.md` for why and the exact commands), then AMO → Nivra → **Upload New Version** → `nivra-firefox-<version>.zip` plus `nivra-source-<version>.zip`, with the reviewer notes.
8. Push: `git push && git push --tags`.

Notes:
- Do not resubmit while a version is in review; it restarts the review.
- Partner Center, Opera and AMO all reject a version number that was already used.
- AMO reviews each version and may ask for the source zip again; keep the tagged commit.
- Avoid new permissions. A new permission can disable the extension for existing users until they approve it, and it triggers a fuller review.
- Never load remote code (scripts, wasm, or `eval`). Everything must ship in the package.

## Roadmap ideas

**Next (after 1.8.0)**
- Light annotations: highlights and notes kept in a separate layer, so the original file is never changed
- Chrome Web Store and Brave releases (the largest audience not reached yet)
- Phase 7 adapters, starting with EPUB or Google Docs, toward "a visual layer for any document"
- Firefox local files: a better flow for opening `file://` PDFs

**Later**
- Smart Dark tuning from real-world PDFs that misbehave (charts with labels, partly dark pages, scans)
- Focus aids (reading ruler, line highlight, paragraph spotlight): built in 1.7.5 development, removed before release because they did not feel right; revisit with a new design
- Print options (page range, ink-saving)
- More languages in `_locales/` (Hindi, Spanish, German, French)
- Customisable shortcuts and a settings page
- Automated viewer tests in a headless browser

## Things to keep in good order

| Item | Where |
|---|---|
| Store listing text, search terms, certification and reviewer notes (Edge, Opera, AMO) | `STORE_LISTING.md` |
| Firefox manifest and background script | `manifest.firefox.json`, `background/sw.firefox.js` (Chromium: `manifest.json`, `background/sw.js`) |
| What's-new page and changelog (opened after every update) | `docs/update.html`, `CHANGELOG.md` |
| Goodbye-page feedback form (Web3Forms account, key in the page, privacy policy mentions it) | `docs/goodbye.html`, `PRIVACY.md` |
| Donate page (Razorpay Payment Button; its public ID is `BUTTON_ID` in the page, its amount field must be labelled "Amount", its redirect URL is `donate.html?thanks=1`; no key secret anywhere) | `docs/donate.html` (tests: `tests/donate-page.test.mjs`), "Donations" in `PRIVACY.md` and `docs/privacy.html` |
| Pages Razorpay asks for (the name on them must match the Razorpay account: bhyreshbs; the refund rule is on `refunds.html`, `terms.html` and `donate.html`) | `docs/about.html`, `contact.html`, `pricing.html`, `terms.html`, `refunds.html` (tests: `tests/site-nav.test.mjs`) |
| Site look (viewer tokens, Inter in `docs/fonts/`, travelling selection) | `docs/nivra.css`, `docs/glide.js` (the travelling tile), `docs/nav.js` (menu), `docs/toc.js` (contents beside What's new and Privacy; one link per `data-toc`) |
| Release zips | `nivra-chromium-<version>.zip` (Edge, Chrome), `nivra-opera-<version>.zip`, `nivra-firefox-<version>.zip` + `nivra-source-<version>.zip`; all built by `npm run package:all` |
| Chromium package baseline | `tests/baseline.json` (`node tests/baseline-check.js --update` after an intended release) |
| Privacy policy (source and published page) | `PRIVACY.md`, `docs/privacy.html` (GitHub Pages from `/docs`) |
| Logo, store images, promo tile | `assets/`, `logo.html` (`node make-promo-shot.js` regenerates the helper) |
| Contact address | `support@bhyresh.me` (Cloudflare Email Routing → owner's inbox) |
| Licences | `LICENSE`; PDF.js (Apache-2.0), Inter (OFL-1.1) and pdf-lib (MIT, `vendor/pdf-lib/LICENSE`) keep their own notices in the package |
| Schedule, D toggle, shortcut list, recent files | `settings/schedule.js`, `shared/shortcuts.js` (the table behind the viewer's ? overlay), `settings/recent.js` (tests: `tests/schedule.test.mjs`, `tests/shortcuts.test.mjs`, `tests/recent.test.mjs`). A new viewer shortcut goes in `shared/shortcuts.js` too. |
| Read aloud, presentation | `viewer/text-blocks.js` (lines and paragraphs from `getTextContent`, sentence split; tests: `tests/text-blocks.test.mjs`), `viewer/reading-tools.js` (`speechSynthesis`, sentence marks, read-aloud bar; on-device voices unless `speechOnline`), `viewer/presentation.js` (full screen, page-fit, keys/tap/swipe; never saves zoom or scroll prefs). Styles at the end of `viewer/glass.css`. |
| Vector download (pdf-lib, copied to `vendor/pdf-lib/` by `build.js`) | `transformations/vector-export.js`, `transformations/vector-plan.js` (tests: `tests/vector-plan.test.mjs`, `tests/vector-export.test.mjs`) |

## When something breaks

1. Reproduce with `?nivraDebug=1&file=<pdf url>` added to the viewer address (the `file=` part must stay last) to see how Smart Dark classified each image (orange = inverted, red = preserved).
2. Fix, add a test if the logic is testable (`tests/`), and ship a patch release.
3. If a release is badly broken, upload the previous version's zip as a new, higher version number. Store versions cannot be reused.
