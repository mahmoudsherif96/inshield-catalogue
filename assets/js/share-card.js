/* ============================================================
   InShield — save-the-drawing button
   Adds one button to the car view. Pressing it draws the kit plate
   onto a canvas, adds a band carrying the car name, the brand and
   the shop number, and saves the result as a PNG.

   Nothing here touches the plate itself: the image is drawn as it
   is served and the band is added underneath it.

   No server, no dependencies. Injected by this file alone; the page
   only loads it.
   ============================================================ */
(function () {
  'use strict';

  var PHONE = '01147020100';
  var BRAND_AR = 'إن شيلد';
  var BRAND_EN = 'INSHIELD';
  var OUT_W = 1080;          /* card width in pixels */
  var PLATE_BOX = 1080;      /* square the drawing is fitted into */
  var BAND = 270;            /* band height under the drawing */
  var OUT_H = PLATE_BOX + BAND;
  var BG = '#14181b';
  var ACCENT = '#f0a13a';
  var FONT_AR = 'assets/fonts/plex-ar-700.woff2';
  var FONT_LA = 'assets/fonts/plex-la-600.woff2';
  var FONT_LA_B = 'assets/fonts/plex-la-700.woff2';
  var BTN_ID = 'inshield-save-card';
  var fontsReady = null;

  function loadFonts() {
    if (fontsReady) return fontsReady;
    var faces = [
      new FontFace('InshieldAr', 'url(' + FONT_AR + ')', { weight: '700' }),
      new FontFace('InshieldLa', 'url(' + FONT_LA + ')', { weight: '600' }),
      new FontFace('InshieldLa', 'url(' + FONT_LA_B + ')', { weight: '700' })
    ];
    fontsReady = Promise.all(faces.map(function (f) {
      return f.load().then(function (loaded) { document.fonts.add(loaded); }).catch(function () {});
    })).then(function () { return document.fonts.ready; });
    return fontsReady;
  }

  /* The plate's own printed title is inside the image, so it is not reachable as text. Take the
     image alt first (it is the model name), then a heading, then the file name. */
  function carName(img) {
    function tidy(t) {
      return (t || '').replace(/\s*[|]\s*(إن شيلد|InShield)\s*$/,'').replace(/\s+/g,' ').trim();
    }
    var el = document.querySelector('[data-plate-title], .car-title, .product-title, h1');
    var head = tidy(el && el.textContent);
    var alt = tidy(img.getAttribute('alt'));
    // the year range is part of the product, so a candidate carrying a year beats one without
    var hasYear = function (t) { return /\b(19|20)\d{2}\b/.test(t || ''); };
    var pick = [head, alt].filter(function (t) { return t && t.length <= 60; });
    var withYear = pick.filter(hasYear);
    if (withYear.length) return withYear[0];
    if (pick.length) return pick.sort(function (a, b) { return b.length - a.length; })[0];
    var src = img.currentSrc || img.src || '';
    var slug = src.split('/').pop().replace(/\.[a-z]+$/i, '').replace(/-/g, ' ');
    return slug.replace(/\b\w/g, function (c) { return c.toUpperCase(); });
  }

  /* keep clear of a fixed bar at the bottom of the page (the site has a sticky WhatsApp bar on
     phones): sit above it rather than under it */
  function bottomOffset() {
    var pad = 18;
    var bars = document.querySelectorAll('body *');
    for (var i = 0; i < bars.length; i++) {
      var el = bars[i];
      if (el.id === BTN_ID) continue;
      var st = getComputedStyle(el);
      if ((st.position === 'fixed' || st.position === 'sticky') && st.display !== 'none') {
        var r = el.getBoundingClientRect();
        if (r.height > 24 && r.height < 160 && r.width > window.innerWidth * 0.6 &&
            r.bottom > window.innerHeight - 8 && r.top > window.innerHeight * 0.5) {
          pad = Math.max(pad, Math.round(window.innerHeight - r.top) + 12);
        }
      }
    }
    return pad;
  }

  function loadImage(src) {
    return new Promise(function (resolve, reject) {
      var im = new Image();
      im.crossOrigin = 'anonymous';
      im.onload = function () { resolve(im); };
      im.onerror = function () { reject(new Error('image failed')); };
      im.src = src;
    });
  }

  function draw(plate, name) {
    var c = document.createElement('canvas');
    c.width = OUT_W; c.height = OUT_H;
    var ctx = c.getContext('2d');
    ctx.fillStyle = BG;
    ctx.fillRect(0, 0, OUT_W, OUT_H);

    /* fit the plate into the square without stretching it: a margin beats a squashed drawing */
    var s = Math.min(PLATE_BOX / plate.width, PLATE_BOX / plate.height);
    var w = Math.round(plate.width * s), h = Math.round(plate.height * s);
    var x = Math.round((OUT_W - w) / 2), y = Math.round((PLATE_BOX - h) / 2);
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(plate, x, y, w, h);

    ctx.fillStyle = ACCENT;
    ctx.fillRect(0, PLATE_BOX, OUT_W, 6);

    ctx.textBaseline = 'alphabetic';
    ctx.direction = 'ltr';
    ctx.textAlign = 'left';
    ctx.fillStyle = '#ffffff';
    ctx.font = '600 58px InshieldLa, sans-serif';
    ctx.fillText(name, 48, PLATE_BOX + 84);

    ctx.fillStyle = ACCENT;
    ctx.font = '700 96px InshieldLa, sans-serif';
    ctx.fillText(PHONE, 48, PLATE_BOX + 206);

    ctx.direction = 'rtl';
    ctx.textAlign = 'right';
    ctx.fillStyle = '#ffffff';
    ctx.font = '700 62px InshieldAr, sans-serif';
    ctx.fillText(BRAND_AR, OUT_W - 48, PLATE_BOX + 92);

    ctx.direction = 'ltr';
    ctx.textAlign = 'right';
    ctx.fillStyle = '#8b939a';
    ctx.font = '600 30px InshieldLa, sans-serif';
    ctx.fillText(BRAND_EN, OUT_W - 48, PLATE_BOX + 146);

    return c;
  }

  function save(img) {
    var name = carName(img);
    var src = img.currentSrc || img.src;
    return loadFonts().then(function () {
      return loadImage(src);
    }).then(function (plate) {
      var c = draw(plate, name);
      return new Promise(function (resolve, reject) {
        c.toBlob(function (blob) {
          if (!blob) { reject(new Error('no blob')); return; }
          var url = URL.createObjectURL(blob);
          var a = document.createElement('a');
          a.href = url;
          a.download = 'inshield-' + name.toLowerCase().replace(/[^a-z0-9\u0600-\u06FF]+/g, '-').replace(/^-|-$/g, '') + '.png';
          document.body.appendChild(a);
          a.click();
          setTimeout(function () {
            URL.revokeObjectURL(url);
            a.remove();
          }, 4000);
          resolve({ size: blob.size, type: blob.type, filename: a.download });
        }, 'image/png');
      });
    });
  }

  function makeButton(img) {
    var b = document.createElement('button');
    b.id = BTN_ID;
    b.type = 'button';
    b.textContent = 'احفظ الرسمة';
    b.setAttribute('aria-label', 'احفظ الرسمة على تليفونك');
    b.style.cssText = [
      'position:fixed', 'inset-inline-end:16px', 'bottom:' + bottomOffset() + 'px', 'z-index:9999',
      'padding:14px 22px', 'border:0', 'border-radius:999px', 'cursor:pointer',
      'background:' + ACCENT, 'color:#14181b', 'font:700 17px/1 system-ui,sans-serif',
      'box-shadow:0 6px 18px rgba(0,0,0,.35)'
    ].join(';');
    b.addEventListener('click', function () {
      var label = b.textContent;
      b.disabled = true;
      b.textContent = '...';
      save(img).then(function () {
        b.textContent = 'اتحفظت';
        setTimeout(function () { b.textContent = label; b.disabled = false; }, 1800);
      }).catch(function () {
        b.textContent = label;
        b.disabled = false;
      });
    });
    document.body.appendChild(b);
    return b;
  }

  /* the car view is built and torn down by the page, so watch for the drawing instead of
     assuming it exists at load time */
  function scan() {
    var img = document.querySelector('img[src*="assets/img/pages/"]');
    var have = document.getElementById(BTN_ID);
    if (img && img.complete && img.naturalWidth > 0) {
      if (!have) makeButton(img);
      else if (have.dataset.src !== img.src) { have.dataset.src = img.src; have.__img = img; }
    } else if (!img && have) {
      have.remove();
    }
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', scan);
  } else {
    scan();
  }
  new MutationObserver(scan).observe(document.documentElement, { childList: true, subtree: true });
  window.addEventListener('popstate', scan);
  window.__inshieldSaveCard = save;   /* test hook */
})();
