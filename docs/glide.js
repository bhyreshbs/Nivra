// One shape that travels to the selected item of a group, like the selection in the viewer
// (viewer/glider.js). `selected` finds that item; `solid` is a paper tile, otherwise a frame.
// Returns a function to call after the selection changes.
window.nvGlide = function (box, selected, solid) {
  var el = document.createElement('span');
  el.className = solid ? 'glider solid' : 'glider';
  el.setAttribute('aria-hidden', 'true');
  box.appendChild(el);
  box.classList.add('has-glider');
  function place(animate) {
    var on = box.querySelector(selected || '[aria-pressed="true"]');
    var jump = animate === false || !el.classList.contains('is-on');   // appear in place, never fly in
    el.classList.toggle('is-on', !!on);
    if (!on) return;
    if (jump) el.style.transition = 'none';
    el.style.width = on.offsetWidth + 'px';
    el.style.height = on.offsetHeight + 'px';
    el.style.transform = 'translate(' + on.offsetLeft + 'px, ' + on.offsetTop + 'px)';
    if (jump) { void el.offsetWidth; el.style.transition = ''; }
  }
  place(false);
  new ResizeObserver(function () { place(false); }).observe(box);
  return place;
};
