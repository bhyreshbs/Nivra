# Changelog

Every browser (Edge, Chrome, Firefox) ships the same version number. Each release is also
listed, in user-facing wording, on `docs/update.html`, which Nivra opens after every update.
Add the new entry to both files when you bump the version.

## 1.8.0

- New look in the viewer, popup, setup window, Firefox file window and site: solid ink surfaces, bone paper for what is selected, outlined 4px tiles, icons on a 16px grid. The logo is redrawn light on the left, dark on the right.
- Travelling selection (`viewer/glider.js`): one shape per group (sidebar tabs, profiles, display modes, colours, page sizes, thumbnails) slides to the selected item. The popup switch and the site's menu, contents list, display modes and amounts do the same (`docs/glide.js`).
- Two-page view: the sidebar marks every page in view, and the page number holds still during a page change.
- Print: the background covers the whole sheet. The vector copy (Edge, Chrome) is laid out on the local paper size (`transformations/print-paper.js`: Letter or A4 by region) in the page's own edge colour. Firefox gets absolute page sizes and a repeated backdrop, because its `vh` leaves out the default margins in print and it paints the document background white unless "Print backgrounds" is on.
- Firefox: the popup's "Choose a PDF" opens a small window (`open/open.html`) instead of a tab; the PDF opens in the original window.
- Firefox: the popup no longer has recent files, "Open in Nivra" or "Site access" rows. Recent files are not recorded there, and `nivraRecent` is deleted on update. Site access is asked for in the red banner; once granted, the PDF in the current tab moves into Nivra.
- Popup: green Donate button, linking to the new donate page (`docs/donate.html`).
- Site: full-width layout, tab icon, contents beside What's new and Privacy, and new About, Contact, Pricing, Terms and Refunds pages. The goodbye page links to Firefox Add-ons.
- Privacy policy covers donations and the Firefox changes.

### After the release (version still 1.8.0)

Small fixes kept here until the next version bump. Edge and Firefox users get the package change with the next version.

- Chromium package: dropped `declarativeNetRequest`; `declarativeNetRequestWithHostAccess` alone does the redirect. In the Chrome Web Store upload, not yet in the published Edge package.
- Privacy policy: says plainly that Chromium browsers grant the .pdf access for whole websites, and adds the Chrome Web Store Limited Use statement.
- Store notes: Chrome Web Store form texts, and the `chrome://extensions` tip for the Chrome listing.
- Donate page: UPI for people in India; international payments are coming soon.

## 1.7.5

- Resume where you left off: the viewer saves the page and spot you were reading in each PDF (keyed by the PDF fingerprint, last 300 documents, `nivraPositions` in local storage) and returns there the next time that PDF is opened, with a short "Resumed on page N" notice. A link that names a page (`#page=N`) still wins.
- Sepia and Custom colours display modes. Sepia is warm paper (`#f4ecd8`) with brown ink (`#5b4636`); Custom lets the reader pick the page background and text colour (two colour pickers, a swap button, and presets: Warm night, Amber, Slate, Sage, Cream). Both reuse the Smart Dark pipeline with an SVG duotone filter (`transformations/paper.js`) instead of the invert, so photos keep their real colours and the text layer is never recoloured. A dark custom background leaves already-dark pages alone, as Smart Dark does. Export and print apply the same colours. New prefs `customBg` / `customText` (validated hex, also kept per site when pinned).
- Privacy policy lists the saved reading positions and custom colours.
- "Download in this mode" keeps the PDF's real text and vector graphics instead of photographing every page (the old export was 180 dpi JPEG pages, so text looked soft and could not be selected). Each page's original content is kept as a Form XObject and recoloured with PDF blend modes (`transformations/vector-plan.js`, `transformations/vector-export.js`, using pdf-lib 1.17.1 in `vendor/pdf-lib/`): text stays sharp at any zoom, selectable and searchable; links, bookmarks and metadata are kept; photos keep their real colours in Smart Dark, Sepia and Custom; files are usually smaller. Brightness, contrast, invert and the Sepia / Custom colours match the screen exactly; Smart Dark is very close; High Contrast leaves out its small saturation boost. Highlights and other markup (underline, strike-out, ink, shapes, stamps, note icons) are painted into the recoloured page, so they look as on screen (left as annotations, a yellow highlight turned into a black band on a dark page); the annotations keep their comments and popups. Links and form fields are untouched. Encrypted or damaged files fall back to page images, now at 300 dpi and JPEG quality 0.95 (was 180 dpi, 0.92).
- Smart Dark sidebar thumbnails keep small pictures (such as a logo) in their real colours, like the page does; before, a picture under 24 px at thumbnail size was darkened in the thumbnail only.
- Print is as sharp as the download: in Chrome and Edge it prints the same vector copy, through the browser's own PDF viewer in a hidden frame (before, pages were printed as 150 dpi images, so text looked soft). Highlights print as on screen. The vector copy asks for actual-size printing (/ViewerPreferences /PrintScaling /None), so a dark or tinted page is not shrunk inside a white frame; the printer's own unprintable edge still applies unless it prints borderless. Firefox, a browser with its PDF viewer turned off, and encrypted files still print page images, now at 300 dpi (200 dpi above 50 pages, 150 dpi above 200) and JPEG quality 0.95.
- Schedule (Appearance panel): switch looks automatically, either by time of day (a Day profile from a start time, a Night profile from another; nights may cross midnight) or by following the system's dark/light setting. Checked when the viewer opens, every 30 seconds, when the tab comes back into view and when the system theme changes. A look you pick by hand stays until the next switch; a look pinned with "Remember for this site" pauses the schedule on that site. New prefs `schedule`, `scheduleDay`, `scheduleNight`, `dayStart`, `nightStart`.
- **D** flips between Original and your current look (the look to return to is kept in `toggleBack`, so it survives a reload). **?** opens a list of every viewer shortcut (`shared/shortcuts.js`), with ⌘ on a Mac. The popup no longer has its own Keyboard Shortcuts panel.
- Recent files in the popup: the last 5 PDFs you opened, with where they came from, the page you reached and when. Kept only on this device (`nivraRecent`, last 10: name, address, PDF fingerprint, time), never recorded in private/incognito windows, and removable one by one or all at once. Files picked or dropped in the popup have no address to reopen, so choosing one opens the file picker again. If the file is already open in a viewer tab (same address, or the same PDF by fingerprint, so picked files count too), the popup switches to that tab instead of opening a second copy; private windows are never picked.
- Read aloud (**A**, or the speaker button): the browser's built-in speech reads from the selection or the top of the view, sentence by sentence, crossing paragraphs and pages, with the spoken words marked on the page and the view following along. Lines, paragraphs and sentences are worked out from the PDF's text positions (`viewer/text-blocks.js`: baseline grouping, font-size and spacing checks, de-hyphenation); a click on the text while reading moves reading there. A small bar has previous / play-pause / next sentence, speed (0.8×–2×) and a voice list. Only voices installed on the device are offered, so the text stays local; online voices are an explicit opt-in that says the text is sent to the voice service. The voice is matched to the document's language when possible. **Esc** stops. New prefs `speechRate`, `speechVoice`, `speechOnline`.
- Presentation mode (**F**, or the screen button): full screen, one page fitted to the page area on a dark background, with the toolbars and thumbnails still in place (taps, swipes and the wheel turn pages only over the page; a zoom or two-page choice made while presenting is kept on leaving); → ↓ Page Down Space Enter / ← ↑ Page Up Backspace turn pages, Home / End jump, a tap on the right or left of the screen or a swipe turns pages, and the mouse wheel steps one page. A page counter shows briefly; the cursor and the exit button hide when idle. **Esc** or **F** leaves and restores the previous zoom, scroll and spread modes on the page you reached.
- Shortcut list (**?**) has a Reading aids group (read aloud, presentation).
- Toolbar buttons show a quick tooltip on hover or keyboard focus with the feature name and its shortcut key (`viewer/tooltips.js`), instead of the slow plain browser tooltip. Several button titles were tidied (zoom, page, thumbnails now name their keys).
- Privacy policy describes read aloud and the online-voice opt-in.
- Settings changed in one viewer tab now reach the other open tabs, so an older tab cannot overwrite them.
- Store packages now include `shared/` (the viewer already imported `shared/browser.js` for print).
- Popup scrolls when its content is taller than the browser allows.

## 1.7.4

- Popup shows an "update available" notice when `docs/version.json` on the site is newer than the installed version (6-hour cache, one static GET, no identifiers). Includes "Update now" (`runtime.requestUpdateCheck`, Chromium), store link, per-browser steps and a remove-and-reinstall fallback.
- Privacy policy, store notes and MAINTENANCE updated for the version check.

## 1.7.3

- Firefox: Firefox closes the toolbar popup when the file dialog opens or a file is dragged in, so choosing/dropping a local PDF never completed. The popup's drop zone now opens `open/open.html` in a tab with the same picker and drop area (Firefox package only).

## 1.7.2

- Dropbox share links (`dl=0` preview pages) now open: the viewer fetches them with `dl=1`.
- Firefox: host permissions for `dropbox.com` and `dropboxusercontent.com`.

## 1.7.1

- Setup window after install: red until "Allow access to file URLs" is on (Firefox: site access), turns green by itself.
- Red "!" badge on the toolbar icon and a red banner in the popup while that step is missing.
- Nivra opens `docs/update.html` after every update so users can see what changed.
- Goodbye page: working feedback form (Web3Forms).
- Separate store packages: `nivra-chromium-<version>.zip` (Edge, Chrome), `nivra-firefox-<version>.zip`; `npm run package:all` builds both.

## 1.7.0

- Firefox build: `webRequest` redirect, site-access prompt, local files left to Firefox's viewer.
- One shared version number for all browsers.

## 1.6.1

- Edge PDF fallback, popup file-access banner, welcome and goodbye pages.
