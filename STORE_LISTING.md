# Store submission cheat sheet

Live listings: Edge https://microsoftedge.microsoft.com/addons/detail/kecobckfpgekkaempmadljlmfplkbalp · Firefox https://addons.mozilla.org/en-US/firefox/addon/nivra-dark-mode-pdf-viewer/

| Store | Status | Upload |
|---|---|---|
| Microsoft Edge Add-ons | Published | `nivra-chromium-<version>.zip` (`npm run package`) |
| Firefox Add-ons (AMO) | Published | `nivra-firefox-<version>.zip` (`npm run package:firefox`) + source zip |
| Chrome Web Store | Ready to submit | `nivra-chrome-1.8.0.zip`, later `nivra-chromium-<version>.zip` |

The Name, descriptions, category and search terms below are shared by every store. Each store's own notes follow.

## Name
Nivra: Dark Mode PDF Viewer

## Short description (≤132 chars)
Read PDFs in Dark Mode, Invert, Grayscale or High Contrast. Local-first: your files never leave your device.

## Long description
Nivra opens PDFs in a fast, local viewer that makes them easier on your eyes — without ever changing the original file.

**Display modes**
- Smart Dark — dark pages with photos, charts and diagrams kept in their real colors, on the page and in the thumbnails
- Original, True Invert, Grayscale, High Contrast, Sepia and your own Custom colours
- Brightness and contrast sliders
- One-click profiles: Reading, Night, Study, Focus, Original
- "Remember for this site" (or for local files) to keep a look per website
- Your last settings are restored every time

**A complete viewer**
- Page thumbnails and an outline (bookmarks) panel
- Search, zoom, fit-to-page/width (opens fit to page), two-page view, rotate
- Document properties, print, and download a transformed copy
- Open any local PDF from the Nivra popup
- A compact bottom bar that collapses out of the way
- Keyboard shortcuts: D flips between Original and your look, ? lists them all (Ctrl+F search, Ctrl+B sidebar, R rotate, Ctrl+P print)
- Schedule: switch to Night in the evening and back to Reading in the morning, or follow your system's dark mode
- Recent files in the popup, kept only on your device (leave this line out for Firefox)
- Read aloud with your browser's built-in voices, spoken on your device
- Presentation mode: full screen, one page at a time, turned with arrow keys or a tap

**Private by design**
Everything happens on your device. No accounts, no uploads, no analytics, no remote code.

Tip: to open PDFs saved on your computer by double-clicking them, turn on "Allow access to file URLs" for Nivra in edge://extensions.

Per-store tip line (replace the one above):
- Chrome: `Tip: to open PDFs saved on your computer by double-clicking them, turn on "Allow access to file URLs" for Nivra in chrome://extensions.`
- Firefox: `Tip: allow Nivra's site access when the popup asks so PDF links open in Nivra. Firefox keeps local files in its own viewer; to read one in Nivra, click the Nivra icon and then "Choose a PDF".`

## Category
Productivity (Firefox: "Appearance" or "Other", plus the "Productivity" tag if offered)

## Search terms (≤7)
pdf, dark mode, pdf viewer, night mode, invert, reader, accessibility

---

## Microsoft Edge: notes for certification (paste into "Notes for certification")
Nivra replaces the browser's built-in PDF viewer by redirecting navigations to .pdf URLs (declarativeNetRequest) to its own viewer page, which renders the file with a bundled copy of PDF.js (Apache-2.0). `host_permissions` name only .pdf addresses (http, https, file), which the viewer needs to read the document; the browser ignores the path and grants whole sites, but Nivra does not read or change the content of other pages. `storage` holds user settings; `activeTab` lets the popup detect a PDF in the current tab. No remote code, no network requests other than the user's own PDF download and one GET of the static file bhyreshbs.github.io/Nivra/version.json when the popup opens ("update available" notice, no identifiers), no analytics. Read aloud (since 1.7.5) uses the browser's built-in speechSynthesis with on-device voices only, unless the user turns on online voices in the read-aloud bar. `wasm-unsafe-eval` in the CSP is required by PDF.js's WebAssembly image decoders (JPEG2000/JBIG2/color management).

On first install Nivra opens a static welcome page and a small setup window (an extension page that shows whether "Allow access to file URLs" is on); after an update it opens a static "what's new" page; and it registers an uninstall URL for a static goodbye page. The three pages are on bhyreshbs.github.io/Nivra (hosted by GitHub Pages). Only the extension version and browser family are in the URL; there are no analytics. On Edge a `tabs.onUpdated` fallback redirects tabs that still show a .pdf URL; it uses the existing host permissions and adds none.

To test: open any https://…/file.pdf link — it should open in Nivra. Toggle Nivra off in the toolbar popup to restore the browser viewer. Drop a PDF on the popup's "Drop a PDF here" box, or click the box, to open a local file.

The popup's Donate link opens a page on the site above in a new tab. Donating is optional and unlocks nothing, and the extension contains no payment code.

---

## Chrome Web Store (paste into the Developer Dashboard)

Upload `nivra-chrome-1.8.0.zip`. It is the 1.8.0 release without the `declarativeNetRequest` permission (see "After the release" in `CHANGELOG.md`). Use the Chrome tip line above in the description.

**Single purpose**
Nivra opens PDF files in its own viewer, where they can be read in dark mode and other comfortable colours.

**Permission justifications**
- `declarativeNetRequestWithHostAccess`: One redirect rule sends a page or frame that opens a .pdf address to Nivra's bundled viewer page. The rule is removed when the user switches Nivra off in the popup. No other requests are blocked or changed.
- `storage`: Saves the user's settings on the device: on/off, display mode, brightness, contrast, zoom, per-site look, last reading position and the short list of recent PDFs. None of it is sent anywhere.
- `activeTab`: Lets the popup see whether the current tab is a PDF, so it can offer "Open in Nivra" and move that PDF into or out of the viewer when Nivra is switched on or off.
- Host permissions: PDFs can be on any website, so Nivra needs access to redirect a .pdf address to its viewer and to download that PDF for display. The patterns name only .pdf addresses (`*://*/*.pdf*`, `file:///*/*.pdf*` and their upper-case forms); Chrome ignores the path and grants whole sites. Nivra has no content scripts and does not read or change the content of other pages. File access works only if the user turns on "Allow access to file URLs".

**Remote code:** No, I am not using remote code. (`wasm-unsafe-eval` is in the CSP for PDF.js's WebAssembly image decoders, which ship in the package.)

**Data usage:** tick *Web history* (addresses of the last 10 opened PDFs) and *Website content* (the PDF being shown). Both are handled on the device and are not sent to the developer. The one exception to "on the device": if the reader turns on online voices for Read aloud, the browser sends the text being read to its speech service. Tick all three certification statements.

**Privacy policy:** https://bhyreshbs.github.io/Nivra/privacy.html

**Images:** `assets/Screenshots/v1.8.0/1` to `5` (not `4-firefox`), small promo tile `assets/nivra-440x280.png`, optional marquee `assets/nivra-promo-1400x560.png`.

**Test instructions**
No account is needed. Open any https link ending in .pdf: it opens in Nivra. Switch Nivra off in the toolbar popup and reload to get Chrome's own viewer back. To open a local file, click "Drop a PDF here" in the popup.

**After it is published:** add the store link to `STORE_LINKS` in `popup/popup.js`, to `docs/goodbye.html` ("coming soon"), and to the table at the top of this file.

---

## Firefox Add-ons (addons.mozilla.org)

Free. Sign in at https://addons.mozilla.org/developers/, **Submit a New Add-on**, "On this site", upload `nivra-firefox-<version>.zip`.

- Add-on id: `nivra@bhyresh.me` (`manifest.firefox.json`). It is permanent once the first version is uploaded.
- Minimum Firefox 140 (desktop) / 142 (Android); `data_collection_permissions: none` is declared in the manifest.
- **Source code:** answer "Yes" to "Do you need to submit source code?" (PDF.js and the Tailwind CSS are machine-generated) and upload `nivra-source-<version>.zip`.
- **Build the upload from that source zip**, not from your working copy. On Windows `core.autocrlf=true` checks files out with CRLF, while the reviewer's source zip should have LF, so a zip built from the working copy would differ in every text file. `git archive` converts to CRLF too under that setting, so switch it off for both archives:
  ```
  git tag v<version> && git -c core.autocrlf=false archive --format=zip -o nivra-source-<version>.zip v<version>
  rm -rf ../nivra-amo && mkdir ../nivra-amo && git -c core.autocrlf=false archive v<version> | tar -x -C ../nivra-amo
  cd ../nivra-amo && npm ci && npm run build && npm run package:firefox
  ```
  Upload `../nivra-amo/nivra-firefox-<version>.zip` and `nivra-source-<version>.zip`.
- Run `npx web-ext lint --source-dir dist-firefox` first. Expected (1.8.0): 0 errors and 9 warnings: 4 `UNSAFE_VAR_ASSIGNMENT` inside unmodified PDF.js files (`pdfjs/build/pdf.mjs`, `pdfjs/build/pdf.worker.mjs`, `pdfjs/web/pdf_viewer.mjs` ×2); 1 for `import()` of the bundled pdf-lib file in `transformations/vector-export.js`; 2 × `runtime.requestUpdateCheck` (`popup/popup.js`) and 2 × `extension.inIncognito` (`viewer/viewer.js`), both feature-detected and unused on Firefox.
- Privacy policy: https://bhyreshbs.github.io/Nivra/privacy.html. Support email: support@bhyresh.me. Homepage: https://bhyresh.me.
- Licence: choose the one in `LICENSE`.

**Notes to reviewer (paste into "Notes to Reviewer")**

What it does: Nivra replaces Firefox's built-in PDF viewer with its own viewer page (viewer/viewer.html), which renders PDFs locally with a bundled copy of PDF.js and recolours them (dark, invert, grayscale, high contrast). The original file is never modified or uploaded.

Permissions:
- `webRequest` + `webRequestBlocking`: background/sw.firefox.js redirects main_frame requests whose URL path ends in .pdf to viewer/viewer.html?file=<url> while the user has Nivra switched on. Nothing else is inspected or changed.
- Host permissions `*://*/*.pdf*` (and the .PDF / .Pdf variants): needed for that redirect and for the viewer to download the PDF. Since 1.7.2 also `*://*.dropbox.com/*` and `*://*.dropboxusercontent.com/*`: a Dropbox share link (…/x.pdf?dl=0) returns an HTML preview page, so the viewer re-requests it with dl=1, which redirects to dropboxusercontent.com; the host access lets the viewer read that response. No other URLs are requested. The popup asks the user to grant them (permissions.request) because Firefox treats MV3 host permissions as opt-in.
- `storage`: user settings (on/off, display mode, brightness, contrast, per-site look). Never transmitted.
- `activeTab`: the popup checks whether the current tab is a PDF, so switching Nivra on or off moves that PDF into or out of Nivra.
- CSP `wasm-unsafe-eval`: required by PDF.js's WebAssembly image decoders (JPEG2000, JBIG2, colour management), all shipped in pdfjs/web/wasm/. No remote code, no eval.
- No data collection (data_collection_permissions: none). The only network requests are the user's own PDF downloads and, when the popup opens, one GET of the static file https://bhyreshbs.github.io/Nivra/version.json (cached 6 hours, no identifiers sent) to show an "update available" notice. On first install a setup window (setup/setup.html, an extension page that asks the user to allow site access) and a static welcome page are opened; after an update a static "what's new" page is opened; an uninstall URL is set. The static pages are on bhyreshbs.github.io/Nivra (GitHub Pages); the URLs carry only the version, the previous version (update page) and b=firefox.

Read aloud (since 1.7.5) uses the page's own speechSynthesis (Web Speech API) with voices installed on the device; no permission is used and no text is sent anywhere by Nivra. Presentation mode uses the Fullscreen API.

Local files: Firefox does not expose file:// URLs to webRequest or to extension pages, so local PDFs stay in Firefox's viewer. Users can open one in Nivra with "Choose a PDF" in the popup, which opens a small extension window (open/open.html) with a file picker and drop area; the file is read as a File and handed to the viewer through IndexedDB.

Donations: the popup's Donate link opens a page on bhyreshbs.github.io/Nivra in a new tab. Donating is optional and unlocks nothing; the add-on contains no payment code.

Third-party code (unmodified, verifiable against npm):
- pdfjs-dist 6.2.108 (Apache-2.0): pdfjs/build/pdf.mjs, pdfjs/build/pdf.worker.mjs, pdfjs/web/pdf_viewer.mjs, pdf_viewer.css, images, cmaps, standard_fonts, wasm, iccs. 4 of the linter warnings are inside these files. The others: transformations/vector-export.js imports the bundled vendor/pdf-lib file (a constant extension URL, not remote code); popup/popup.js calls runtime.requestUpdateCheck and viewer/viewer.js reads extension.inIncognito only when they exist, so on Firefox those lines do nothing.
- @fontsource/inter 5.3.0 (OFL-1.1): viewer/fonts/inter/.
- pdf-lib 1.17.1 (MIT): vendor/pdf-lib/pdf-lib.esm.min.mjs is node_modules/pdf-lib/dist/pdf-lib.esm.min.js renamed (.mjs so it loads as a module), plus its LICENSE. Used only to write the "download in this mode" file.
- viewer/viewer.css is generated by Tailwind CSS 4.3.3 from viewer/input.css.
All other JavaScript is hand-written, unminified source.

How to reproduce the build (from the uploaded source zip):
1. Node.js 24 (built with v24.22.3, npm 12.2.3). Windows, macOS or Linux; the zip step uses the system `tar` (bsdtar).
2. `npm ci` (exact versions from package-lock.json)
3. `npm run build` (generates viewer/viewer.css with Tailwind and copies PDF.js, fonts and decoders from node_modules)
4. `npm run package:firefox`
5. The extension files are in `dist-firefox/`, identical to the contents of the uploaded `nivra-firefox-<version>.zip` (the zip itself differs only in timestamps). The uploaded zip was built this way from this same source archive, and the build is deterministic: two clean builds produce byte-identical `dist-firefox/`.

To test: allow site access from the toolbar popup when prompted, then open any https://…/file.pdf link — it opens in Nivra. Switch Nivra off in the popup and reload: Firefox's own viewer is used. Click "Choose a PDF" in the popup to open a local file.

---

## Still needed from you (can't be generated)
- Store logo 300×300 PNG (`assets/Logo.png` can be resized) and 1–6 screenshots at 1280×800 (e.g. Smart Dark page, appearance panel, outline sidebar, popup). Take Firefox screenshots of the popup's site-access state for AMO.
- Optional: small promo tile 440×280 (draft at the bottom of `logo.html`), YouTube demo link.
- Developer accounts: Partner Center and AMO (both free).

Privacy policy URL: https://bhyreshbs.github.io/Nivra/privacy.html
Website URL (optional): https://bhyresh.me
Support contact (optional): support@bhyresh.me (forwards to the owner's inbox; do not use a personal address)
Logo: `assets/nivra-300.png` (300×300). Rebuild before uploading: `npm run build` then `npm run package` (Edge) or `npm run package:firefox` (Firefox).
