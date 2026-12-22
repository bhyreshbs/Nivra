// The paper tile in the nav leaves for the page you click at once, and the page follows it.
// Nothing is stored or read from the browser, so it also works on files opened from disk.
(function () {
  var box = document.querySelector('.nav-links');
  if (!box) return;
  var CURRENT = '[aria-current="page"]', home = box.querySelector(CURRENT);
  var glide = nvGlide(box, CURRENT, true);
  function mark(link) {
    var old = box.querySelector(CURRENT);
    if (old) old.removeAttribute('aria-current');
    if (link) link.setAttribute('aria-current', 'page');
    glide();
  }
  document.addEventListener('click', function (e) {
    if (e.defaultPrevented || e.button || e.ctrlKey || e.metaKey || e.shiftKey || e.altKey) return;
    var a = e.target.closest('a[href]'), href = a && a.getAttribute('href');
    if (!href || a.target || !/^[a-z]+\.html$/.test(href)) return;
    var to = box.querySelector('a[href="' + href + '"]');
    if (to === box.querySelector(CURRENT) || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    e.preventDefault();
    mark(to);
    var early = document.createElement('link');   // fetch the page while the tile travels
    early.rel = 'prefetch';
    early.href = a.href;
    document.head.appendChild(early);
    setTimeout(function () { location.href = a.href; }, 240);   // the tile is all but there by then
  });
  // Coming back with the Back button can show this page as it was left.
  window.addEventListener('pageshow', function (e) { if (e.persisted) mark(home); });
})();
