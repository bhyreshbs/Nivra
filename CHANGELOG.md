# Changelog

Every browser (Edge, Chrome, Opera, Firefox) ships the same version number. Each release is also
listed, in user-facing wording, on `docs/update.html`, which Nivra opens after every update.
Add the new entry to both files when you bump the version.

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
- Separate store packages: `nivra-chromium-<version>.zip` (Edge, Chrome), `nivra-opera-<version>.zip`, `nivra-firefox-<version>.zip`; `npm run package:all` builds all three.

## 1.7.0

- Opera support (same code as Chromium; its own package with PDF.js fonts/CMaps base64-encoded for the Opera store).
- Firefox build: `webRequest` redirect, site-access prompt, local files left to Firefox's viewer.
- One shared version number for all browsers.

## 1.6.1

- Edge PDF fallback, popup file-access banner, welcome and goodbye pages.
