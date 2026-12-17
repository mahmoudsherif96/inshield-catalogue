/* ============================================================
   InShield — قسم تقييمات جوجل (سلايدر)
   مستقل بالكامل: بيقرا assets/data/google-reviews.json وبيبني القسم بنفسه.
   مابيلمسش أي حاجة برة .isr-section، ومايعتمدش على app.js.
   ============================================================ */
(function () {
  'use strict';

  var DATA_URL = '/assets/data/google-reviews.json';
  var AUTOPLAY_MS = 6000;
  var STAR_PATH = 'M10 1.4l2.47 5.02 5.53.79-4.01 3.9.95 5.51L10 13.99 5.06 16.62l.95-5.51-4.01-3.9 5.53-.79z';

  var root = document.querySelector('.isr-section');
  if (!root) return;

  var track = root.querySelector('.isr-track');
  var dotsBox = root.querySelector('.isr-dots');
  var slider = root.querySelector('.isr-slider');
  var prevBtn = root.querySelector('.isr-prev');
  var nextBtn = root.querySelector('.isr-next');
  if (!track || !dotsBox) return;

  var reduceMotion = window.matchMedia ? window.matchMedia('(prefers-reduced-motion: reduce)') : null;
  var cards = [];
  var dots = [];
  var timer = null;
  var paused = false;

  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }

  function starsHTML(rating, extra) {
    var r = Number(rating) || 0;
    var out = '<span class="isr-stars ' + (extra || '') + '" role="img" aria-label="تقييم ' +
      esc(r) + ' من 5">';
    for (var i = 1; i <= 5; i++) {
      var f = Math.max(0, Math.min(1, r - (i - 1)));
      out += '<span class="isr-st" style="--f:' + Math.round(f * 100) + '%">' +
        '<svg viewBox="0 0 20 20" aria-hidden="true" focusable="false"><path class="isr-star-off" d="' + STAR_PATH + '"/></svg>' +
        '<svg viewBox="0 0 20 20" aria-hidden="true" focusable="false"><path class="isr-star-on" d="' + STAR_PATH + '"/></svg>' +
        '</span>';
    }
    return out + '</span>';
  }

  function initialOf(name) {
    var s = String(name == null ? '' : name)
      .replace(/[\u200e\u200f\u202a-\u202e\u2066-\u2069]/g, '')
      .trim();
    return s ? s.charAt(0).toUpperCase() : '•';
  }

  function cardHTML(rev, i, n) {
    return '<article class="isr-card" role="group" aria-roledescription="تقييم" aria-label="' +
        (i + 1) + ' من ' + n + '">' +
      '<div class="isr-who">' +
        '<span class="isr-av" aria-hidden="true">' + esc(initialOf(rev.name)) + '</span>' +
        '<span class="isr-id">' +
          '<span class="isr-name">' + esc(rev.name) + '</span>' +
          '<span class="isr-date">' + esc(rev.date || '') + '</span>' +
          starsHTML(rev.rating, 'isr-stars-sm') +
        '</span>' +
      '</div>' +
      (rev.text && String(rev.text).trim() ? '<p class="isr-text">' + esc(rev.text) + '</p>' : '') +
    '</article>';
  }

  /* ---------- الحركة ---------- */
  function currentIndex() {
    var box = track.getBoundingClientRect();
    var mid = box.left + box.width / 2;
    var best = 0, bestDelta = Infinity;
    for (var i = 0; i < cards.length; i++) {
      var r = cards[i].getBoundingClientRect();
      var d = Math.abs(r.left + r.width / 2 - mid);
      if (d < bestDelta) { bestDelta = d; best = i; }
    }
    return best;
  }

  function paint() {
    var i = currentIndex();
    for (var k = 0; k < dots.length; k++) {
      var on = k === i;
      dots[k].classList.toggle('is-on', on);
      dots[k].setAttribute('aria-current', on ? 'true' : 'false');
    }
  }

  function goTo(i, smooth) {
    if (!cards.length) return;
    i = Math.max(0, Math.min(cards.length - 1, i));
    var tr = track.getBoundingClientRect();
    var cr = cards[i].getBoundingClientRect();
    var target = track.scrollLeft + (cr.left - tr.left) - (tr.width - cr.width) / 2;
    var animate = smooth !== false && !(reduceMotion && reduceMotion.matches);
    try {
      track.scrollTo({ left: target, behavior: animate ? 'smooth' : 'auto' });
    } catch (e) {
      track.scrollLeft = target;
    }
    paint();
  }

  function step(delta) {
    var n = cards.length;
    if (!n) return;
    var i = (currentIndex() + delta + n) % n;
    goTo(i, true);
  }

  function stop() {
    if (timer) { clearInterval(timer); timer = null; }
  }

  function start() {
    stop();
    if (paused || cards.length < 2) return;
    if (reduceMotion && reduceMotion.matches) return;
    if (document.hidden) return;
    timer = setInterval(function () { step(1); }, AUTOPLAY_MS);
  }

  /* ---------- الارتفاع الثابت: أطول كارت بيحدد ارتفاع الكل ---------- */
  function syncHeight() {
    if (!cards.length) return;
    root.style.setProperty('--isr-card-h', 'auto');
    var max = 0;
    for (var i = 0; i < cards.length; i++) {
      cards[i].style.minHeight = '0px';
      max = Math.max(max, cards[i].offsetHeight);
    }
    root.style.setProperty('--isr-card-h', max + 'px');
    for (var j = 0; j < cards.length; j++) cards[j].style.minHeight = '';
  }

  /* ---------- البناء ---------- */
  function render(data) {
    var list = (data && data.reviews ? data.reviews : []).slice();
    if (!data || data.rotate !== 'all') {
      list = list.filter(function (r) { return r.text && String(r.text).trim(); });
    }
    if (!list.length) { root.hidden = true; return; }
    root.hidden = false;

    track.innerHTML = list.map(function (r, i) { return cardHTML(r, i, list.length); }).join('');
    cards = [].slice.call(track.children);

    dotsBox.innerHTML = list.map(function (r, i) {
      return '<button type="button" class="isr-dot" data-isr-go="' + i +
        '" aria-label="تقييم ' + (i + 1) + ' من ' + list.length + '" aria-current="false"></button>';
    }).join('');
    dots = [].slice.call(dotsBox.children);

    /* سطر الملخص كله من نفس الملف: الرقم، العدد، اللينك، الاسم */
    var ratingEl = root.querySelector('.isr-rating');
    var countEl = root.querySelector('.isr-count-n');
    var aggStars = root.querySelector('.isr-agg-stars');
    var linkEl = root.querySelector('.isr-cta');
    var listingEl = root.querySelectorAll('.isr-listing');
    var rating = typeof data.rating === 'number' ? data.rating : null;
    var count = typeof data.count === 'number' ? data.count : null;

    if (ratingEl) ratingEl.textContent = rating === null ? '' : String(rating);
    if (countEl) countEl.textContent = count === null ? '' : String(count);
    if (aggStars) aggStars.innerHTML = rating === null ? '' : starsHTML(rating, '');
    if (linkEl && data.url) linkEl.setAttribute('href', data.url);
    for (var k = 0; k < listingEl.length; k++) listingEl[k].textContent = data.listing || '';

    dots.forEach(function (d) {
      d.addEventListener('click', function () { goTo(Number(d.getAttribute('data-isr-go')), true); start(); });
    });
    if (prevBtn) prevBtn.addEventListener('click', function () { step(-1); start(); });
    if (nextBtn) nextBtn.addEventListener('click', function () { step(1); start(); });

    track.addEventListener('keydown', function (e) {
      var k = e.key;
      if (k === 'ArrowLeft') { e.preventDefault(); step(1); start(); }
      else if (k === 'ArrowRight') { e.preventDefault(); step(-1); start(); }
      else if (k === 'Home') { e.preventDefault(); goTo(0, true); start(); }
      else if (k === 'End') { e.preventDefault(); goTo(cards.length - 1, true); start(); }
    });

    var scrollT = null;
    track.addEventListener('scroll', function () {
      clearTimeout(scrollT);
      scrollT = setTimeout(function () { paint(); start(); }, 120);
    }, { passive: true });

    if (slider) {
      slider.addEventListener('pointerenter', function () { paused = true; stop(); });
      slider.addEventListener('pointerleave', function () { paused = false; start(); });
    }
    root.addEventListener('focusin', function () { paused = true; stop(); });
    root.addEventListener('focusout', function () {
      setTimeout(function () {
        if (!root.contains(document.activeElement)) { paused = false; start(); }
      }, 0);
    });
    document.addEventListener('visibilitychange', function () {
      if (document.hidden) stop(); else start();
    });
    if (reduceMotion && reduceMotion.addEventListener) {
      reduceMotion.addEventListener('change', start);
    }

    syncHeight();
    paint();
    start();
  }

  var resizeT = null;
  window.addEventListener('resize', function () {
    clearTimeout(resizeT);
    resizeT = setTimeout(function () { syncHeight(); paint(); }, 150);
  });

  if (document.fonts && document.fonts.ready && document.fonts.ready.then) {
    document.fonts.ready.then(syncHeight);
  }

  fetch(DATA_URL, { cache: 'no-store' })
    .then(function (r) { if (!r.ok) throw new Error('HTTP ' + r.status); return r.json(); })
    .then(render)
    .catch(function () { root.hidden = true; });
})();
