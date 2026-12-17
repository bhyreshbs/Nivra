/**
 * Nivra keyboard shortcuts: the list shown by the viewer's "?" overlay. The viewer's keydown handler (viewer.js) is
 * what actually implements them; keep the two in step.
 *
 * "Mod" is Ctrl, or ⌘ on a Mac.
 */

export const SHORTCUT_GROUPS = Object.freeze([
  {
    title: 'Reading',
    items: [
      { keys: ['↓', 'Page Down'], label: 'Next page (↓: next line with a focus aid on)' },
      { keys: ['↑', 'Page Up'],   label: 'Previous page (↑: previous line with a focus aid on)' },
      { keys: ['D'],              label: 'Switch between Original and your look' },
      { keys: ['R'],              label: 'Rotate pages clockwise' },
    ],
  },
  {
    title: 'Reading aids',
    items: [
      { keys: ['L'],   label: 'Focus aid: ruler, line highlight, paragraph spotlight, off' },
      { keys: ['A'],   label: 'Read aloud · pause · continue' },
      { keys: ['Esc'], label: 'Stop reading aloud' },
      { keys: ['F'],   label: 'Present full screen' },
      { keys: ['→', '←'], label: 'Next / previous page (while presenting; or tap)' },
    ],
  },
  {
    title: 'View',
    items: [
      { keys: ['Mod+ +'], label: 'Zoom in' },
      { keys: ['Mod+ −'], label: 'Zoom out' },
      { keys: ['Mod+0'],  label: 'Fit page' },
      { keys: ['Mod+B'],  label: 'Show or hide page thumbnails' },
    ],
  },
  {
    title: 'Document',
    items: [
      { keys: ['Mod+F'],               label: 'Search' },
      { keys: ['Enter', 'Shift+Enter'], label: 'Next / previous match (while searching)' },
      { keys: ['Mod+P'],               label: 'Print' },
      { keys: ['?'],                   label: 'Show this list' },
      { keys: ['Esc'],                 label: 'Close panels' },
    ],
  },
]);

/** Is this a Mac (show ⌘ instead of Ctrl)? */
export function isMac(platform = typeof navigator !== 'undefined'
  ? (navigator.userAgentData?.platform || navigator.platform || '') : '') {
  return /mac/i.test(platform);
}

/** Display text of one key combination: "Mod+F" → "Ctrl+F" (or "⌘F" on a Mac). */
export function keyLabel(combo, mac = isMac()) {
  return combo.replace(/^Mod\+ ?/, mac ? '⌘' : 'Ctrl+');
}

/**
 * Build the shortcut list as DOM (no innerHTML: the extension pages' CSP and the
 * habit of never parsing strings as HTML). Classes: .kbd-group, .kbd-group-title,
 * .kbd-row, .kbd-keys, .kbd-label, and <kbd> for each key.
 */
export function renderShortcutList(doc = document, mac = isMac()) {
  const frag = doc.createDocumentFragment();
  for (const group of SHORTCUT_GROUPS) {
    const section = doc.createElement('div');
    section.className = 'kbd-group';
    const title = doc.createElement('div');
    title.className = 'kbd-group-title';
    title.textContent = group.title;
    section.append(title);
    for (const item of group.items) {
      const row = doc.createElement('div');
      row.className = 'kbd-row';
      const keys = doc.createElement('span');
      keys.className = 'kbd-keys';
      item.keys.forEach((k, i) => {
        if (i) keys.append(' ');
        const kbd = doc.createElement('kbd');
        kbd.textContent = keyLabel(k, mac);
        keys.append(kbd);
      });
      const label = doc.createElement('span');
      label.className = 'kbd-label';
      label.textContent = item.label;
      row.append(keys, label);
      section.append(row);
    }
    frag.append(section);
  }
  return frag;
}
