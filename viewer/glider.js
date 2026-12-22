/**
 * Travelling indicators: one shape per group (sidebar tabs, profiles, display modes,
 * colours, page sizes, thumbnails) that glides to whatever is selected, instead of one
 * highlight going out and another coming on. Looks and timing: .nv-glider in glass.css.
 */
export function createGlider(frame = false) {
  const el = document.createElement('div');
  el.className = frame ? 'nv-glider is-frame' : 'nv-glider';
  el.dataset.at = '';
  el.setAttribute('aria-hidden', 'true');
  return el;
}

/** Send a glider to { x, y, w, h } in its parent; no box fades it out where it is. */
export function moveGlider(el, box, animate = true) {
  const at = box ? [box.x, box.y, box.w, box.h].join(' ') : '';
  if (el.dataset.at === at) return;                  // never restart a move already under way
  if (box) {
    // Coming back from hidden it appears in place; it does not fly in from its last spot.
    const jump = !animate || !el.dataset.at;
    if (jump) el.style.transition = 'none';
    el.style.width = `${box.w}px`;
    el.style.height = `${box.h}px`;
    el.style.transform = `translate(${box.x}px, ${box.y}px)`;
    if (jump) {
      void el.offsetWidth;                           // apply before transitions come back
      el.style.transition = '';
    }
  }
  el.dataset.at = at;
}

/**
 * Give a group its glider. It follows the class that marks the selected child, so the
 * code that selects things does not need to know about it. `box` must be positioned.
 */
export function addGlider(box, active, { frame = false, gap = 0 } = {}) {
  if (!box) return;
  const el = createGlider(frame);
  box.append(el);
  const place = animate => {
    if (!box.offsetWidth) return;                    // not laid out; the resize below places it
    // offset* and not getBoundingClientRect: panels are scaled while they open
    const t = box.querySelector(active);
    moveGlider(el, t && {
      x: t.offsetLeft - gap,
      y: t.offsetTop - gap,
      w: t.offsetWidth + 2 * gap,
      h: t.offsetHeight + 2 * gap,
    }, animate);
  };
  new MutationObserver(() => place(true))
    .observe(box, { subtree: true, childList: true, attributes: true, attributeFilter: ['class'] });
  new ResizeObserver(() => place(false)).observe(box);
}
