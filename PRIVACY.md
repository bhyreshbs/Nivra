# Nivra — Privacy Policy

_Last updated: 22 December 2026_

Nivra is a PDF viewer extension for Microsoft Edge, Opera, Firefox and other Chromium browsers. It is built to work entirely on your device.

## What Nivra does with your documents

- PDFs are opened, rendered and recolored **locally in your browser**. They are never uploaded to Nivra or to any server run by the developer.
- When you open a PDF from a web address, your browser downloads it from that website exactly as it would without Nivra (using your normal cookies for that site, so PDFs behind a login still open).
- PDFs you choose or drop in the Nivra popup (in Firefox, in the small window it opens) are held temporarily in your browser's local storage so the viewer tab can open them, then removed. Anything left behind is deleted within a day.
- Downloaded or printed "transformed" copies are generated on your device.
- Read aloud uses your browser's built-in speech. Nivra lists only voices installed on your device, so the text is spoken without leaving it. If you choose "More voices (online)" and confirm, the browser's online voices (for example Google or Microsoft voices) are offered too; with one of those, the text being read is sent to that browser maker's speech service. You can switch back to device voices at any time.

## What Nivra stores

Nivra saves a few settings in your browser (`chrome.storage.local`, `browser.storage.local` in Firefox): whether Nivra is turned on, your display mode, brightness, contrast, custom page and text colours, zoom, sidebar and toolbar state, and — if you tick "Remember for this site" — the appearance chosen for that website's hostname. To reopen a PDF where you left off, it also keeps the page and position you last read in each of your 300 most recent PDFs, keyed by the PDF's internal fingerprint (an ID stored inside the file), never its name, address or contents. For the "Recent" list in the popup (not in Firefox) it keeps your last 10 opened PDFs: the file name, the web or file address it was opened from (none for files you choose or drop in the popup), that fingerprint, and when you opened it. Nothing is added to this list from private or incognito windows, and you can remove entries or clear the list in the popup. If you turn on the schedule, it also stores the times and looks you chose. It also keeps your reading speed and chosen voice. This data stays on your device. It is not synced or transmitted. Removing the extension deletes it.

## What Nivra does not do

- No accounts, analytics, telemetry, advertising or tracking.
- No data is sold, shared or sent to third parties, except feedback or a donation you choose to send (see below).
- No remote code is loaded; everything Nivra runs ships inside the extension package.

## Install and uninstall pages

After you install Nivra, it opens a welcome page; after you update it, it opens a "what's new" page; when you remove it, your browser opens a goodbye page. All three are static pages on this site. The address carries only the Nivra version (and, for the update page, the version you updated from) and your browser family (Edge, Chrome, Opera or Firefox). Nothing about you or your documents is sent, and the pages have no analytics. The site host (GitHub Pages) may keep ordinary server logs.

## Update check

When you open the Nivra popup, it may fetch one small static file, `version.json` on this site, to see whether a newer version is published. The request carries no version number, identifier or document information, and the answer is remembered for 6 hours. The site host (GitHub Pages) may keep ordinary server logs.

## Feedback you choose to send

The goodbye page has an optional feedback form. If you press **Send feedback**, the reason you pick, your note, and your email address if you add one are sent to us through the Web3Forms service (web3forms.com), which delivers them to our inbox. The message also includes the Nivra version and your browser family. Nothing is sent unless you press the button, and Nivra itself never sends feedback.

## Donations

The donate page on this site is optional, and Nivra works the same whether you use it or not. Once you choose an amount there, the page loads the payment button of Razorpay (razorpay.com), the company that handles the payment; until then nothing is loaded from Razorpay. What you enter in the payment window, such as your email address, phone number and card, bank or UPI details, goes to Razorpay and is handled under [Razorpay's privacy policy](https://razorpay.com/privacy/). In our Razorpay account we see the donation: its amount, its status and the contact details you entered, but not your full card number or any password. The extension itself contains no payment code and never sends anything to Razorpay.

## Permissions

**Microsoft Edge, Opera, Chrome and other Chromium browsers**

| Permission | Why |
|---|---|
| `declarativeNetRequest` / `declarativeNetRequestWithHostAccess` | Redirect navigations to PDF files into Nivra's viewer. |
| Host access to `*.pdf` URLs (web and `file://`) | Detect PDF addresses and read the PDF to display it. Nivra does not request access to other pages. |
| `storage` | Save the settings listed above. |
| `activeTab` | Let the toolbar popup see whether the current tab is a PDF so it can offer "Open in Nivra". |

**Firefox**

| Permission | Why |
|---|---|
| `webRequest` / `webRequestBlocking` | Redirect navigations to PDF files into Nivra's viewer while Nivra is switched on. No other requests are changed. |
| Host access to `*.pdf` web URLs | Detect PDF addresses and read the PDF to display it. Firefox asks you to allow this; Since 1.7.2 this also covers `dropbox.com` and `dropboxusercontent.com`, so PDFs shared from Dropbox can be read. Nivra does not request access to other pages or to files on your computer. |
| `storage` | Save the settings listed above. |
| `activeTab` | Let the toolbar popup see whether the current tab is a PDF, so switching Nivra on or off moves that PDF into or out of Nivra. |

Firefox does not let add-ons open files from your computer, so local PDFs stay in Firefox's own viewer unless you open one with "Choose a PDF" in the Nivra popup.

## Contact

Questions about this policy: support@bhyresh.me
