// Contents beside a long page: one link per [data-toc] section, and a paper tile that
// travels to the section being read.
(function () {
  var box = document.getElementById('toc'), parts = Array.prototype.slice.call(document.querySelectorAll('[data-toc]'));
  if (!box || !parts.length) return;
  var links = parts.map(function (part) {
    var a = document.createElement('a');
    a.href = '#' + part.id;
    a.textContent = part.getAttribute('data-toc');
    box.appendChild(a);
    return a;
  });
  var at = 0, held = false, queued = false;
  links[0].setAttribute('aria-current', 'true');
  var glide = nvGlide(box, '[aria-current]', true);
  function mark(i) {
    if (i === at) return;
    links[at].removeAttribute('aria-current');
    links[at = i].setAttribute('aria-current', 'true');
    glide();
  }
  function read() {
    queued = false;
    if (held) return;
    // The reading line moves from the top of the window to the bottom as the page is
    // scrolled, so the first and the last section both get their turn.
    var room = document.documentElement.scrollHeight - innerHeight;
    var line = room > 0 ? innerHeight * scrollY / room : 0, found = 0, last = -Infinity;
    parts.forEach(function (part, i) {
      var top = part.getBoundingClientRect().top;
      if (top <= line && top > last + 1) { found = i; last = top; }   // of two side by side, the left one
    });
    mark(found);
  }
  addEventListener('scroll', function () { if (!queued) { queued = true; requestAnimationFrame(read); } }, { passive: true });
  // A section chosen here stays marked until the reader scrolls on.
  box.addEventListener('click', function (e) {
    var i = links.indexOf(e.target);
    if (i >= 0) { held = true; mark(i); }
  });
  ['wheel', 'touchmove', 'keydown', 'pointerdown'].forEach(function (type) {
    addEventListener(type, function (e) { if (!box.contains(e.target)) held = false; }, { passive: true });
  });
})();
