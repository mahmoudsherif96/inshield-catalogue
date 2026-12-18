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

  /* the two titles the band carries: the Arabic name the page already prints for the car,
     and the English one. Both are read from the page, never invented. */
  function pageTitles(img) {
    function t(sel) {
      var el = document.querySelector(sel);
      return el ? (el.textContent || '').replace(/\s+/g, ' ').trim() : '';
    }
    var ar = t('.ki-ar') || t('[data-plate-title] .ki-ar') || BRAND_AR;
    var en = t('.ki-lat') || carName(img);
    if (en && en.toLowerCase() === ar.toLowerCase()) en = '';
    /* the years are on the page twice: the kit meta line and the drawing's alt text */
    var yr = (t('.ki-meta').match(/(19|20)\d{2}\s*[-\u2013\u2014]\s*(19|20)\d{2}/) || [])[0]
          || ((img.getAttribute('alt') || '').match(/(19|20)\d{2}\s*[-\u2013\u2014]\s*(19|20)\d{2}/) || [])[0]
          || '';
    return { ar: ar, en: en, years: yr.replace(/[^0-9]+/g, '-').replace(/^-+|-+$/g, '') };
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

  /* shrink a line until it fits the width it is given, instead of letting it run off the edge */
  function fitText(ctx, text, maxW, family, weight, size, minSize) {
    var s = size;
    for (;;) {
      ctx.font = weight + ' ' + s + 'px ' + family + ', sans-serif';
      if (ctx.measureText(text).width <= maxW || s <= minSize) break;
      s -= 2;
    }
    return s;
  }

  function draw(plate, titles, logo) {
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

    /* العلامة على الصورة نفسها: اللي ياخد الرسمة ويحطها في أي حتة لازم يشوف
       إن شيلد. بتتحط في الركن الشمال تحت جوه مساحة الرسمة، على خلفية فاتحة
       عشان تبان على الأرضية الغامقة، وما بتغطيش قطعة ولا رقم. */

    ctx.fillStyle = ACCENT;
    ctx.fillRect(0, PLATE_BOX, OUT_W, 6);

    var pad = 48, maxW = OUT_W - pad * 2;

    /* one thing per line. the Arabic name is the line the customer reads first */
    ctx.textBaseline = 'alphabetic';
    ctx.direction = 'rtl';
    ctx.textAlign = 'right';
    ctx.fillStyle = '#ffffff';
    fitText(ctx, titles.ar, maxW, 'InshieldAr', '700', 62, 34);
    ctx.fillText(titles.ar, OUT_W - pad, PLATE_BOX + 92);

    /* the English name underneath, smaller, shrunk to fit; dropped if it would not stay legible */
    if (titles.en) {
      var enSize = fitText(ctx, titles.en, maxW, 'InshieldLa', '600', 40, 26);
      if (enSize >= 26) {
        ctx.direction = 'ltr';
        ctx.fillStyle = '#cfd6dc';
        ctx.font = '600 ' + enSize + 'px InshieldLa, sans-serif';
        ctx.fillText(titles.en, OUT_W - pad, PLATE_BOX + 152);
      }
    }

    /* العلامة في الشريط الغامق تحت الرسمة، فوق رقم التليفون: ما بتغطيش قطعة
       ولا بادج ولا سطر من الليجند، وبتفضل مقروءة مع الرقم. */
    if (logo) {
      var lw = 176, lh = Math.round(logo.height * lw / logo.width);
      var lx = pad, ly = PLATE_BOX + 24;
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(lx - 10, ly - 8, lw + 20, lh + 16);
      ctx.imageSmoothingQuality = 'high';
      ctx.drawImage(logo, lx, ly, lw, lh);
    }

    ctx.direction = 'ltr';
    ctx.textAlign = 'left';
    ctx.fillStyle = ACCENT;
    ctx.font = '700 84px InshieldLa, sans-serif';
    ctx.fillText(PHONE, pad, PLATE_BOX + 236);

    ctx.textAlign = 'right';
    ctx.fillStyle = '#8b939a';
    ctx.font = '600 28px InshieldLa, sans-serif';
    ctx.fillText(BRAND_EN, OUT_W - pad, PLATE_BOX + 232);

    return c;
  }

  /* a filename a person would recognise: inshield-toyota-rav4-2019-2024.png,
     built from the car and its years, never from the image src */
  function fileName(titles) {
    var raw = (titles.en || titles.ar || 'inshield').toLowerCase();
    var yr = raw.match(/(19|20)\d{2}\s*[-\u2013\u2014]\s*(19|20)\d{2}/);
    var years = titles.years || (yr ? yr[0].replace(/[^0-9]+/g, '-') : '');
    var base = raw.replace(/(19|20)\d{2}\s*[-\u2013\u2014]\s*(19|20)\d{2}/, ' ')
      .replace(/\b(interior|exterior|protection|protector|advanced|basic|full|set|kit|kits|pre|cut|film|inside|inner)\b/g, ' ')
      .replace(/[^a-z0-9\u0600-\u06FF]+/g, '-').replace(/^-+|-+$/g, '');
    if (!base) base = 'inshield';
    return 'inshield-' + base + (years ? '-' + years : '') + '.png';
  }

  function save(img) {
    var titles = pageTitles(img);
    var src = img.currentSrc || img.src;
    return loadFonts().then(function () {
      return Promise.all([
        loadImage(src),
        loadImage('/assets/img/logo-lock.png').catch(function () { return null; })
      ]);
    }).then(function (imgs) {
      var plate = imgs[0], logo = imgs[1];
      var c = draw(plate, titles, logo);
      return new Promise(function (resolve, reject) {
        c.toBlob(function (blob) {
          if (!blob) { reject(new Error('no blob')); return; }
          var url = URL.createObjectURL(blob);
          var a = document.createElement('a');
          a.href = url;
          a.download = fileName(titles);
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

  /* هل الزرار واقف على العنوان؟ لو أيوة بيختفي (visibility + aria-hidden +
     مش قابل للفوكس)، ولو لأ بيرجع. بيشتغل على أي صفحة فيها الزرار، مش على
     صفحة الموديل بس. */
  /* الزرار عايم فوق الصفحة، فحاجتين لازم يتوقفوا:
     1) ما يقفش على أي عنصر بيتلمس (لينك أو زرار) تحته - روابط الفوتر كانت
        بتتقص و«دخول الإدارة» كان مغطى.
     2) ما يقفش على عنوان الصفحة.
     بنعمل ده بقياس: نخفي الزرار لحظة، نسأل المتصفح إيه اللي تحت النقط بتاعته،
     ولو لقينا عنصر بيتلمس نسيبه مخفي. مفيش تحريك لأي حاجة في الصفحة.
     كمان اللابل بيتبع لغة الصفحة الحالية، مش اللغة اللي كانت وقت الإنشاء. */
  function guard(b) {
    var labelAr = 'احفظ الرسمة', labelEn = 'Save the drawing';
    var lastLang = null;
    function setLabel() {
      var lang = (document.documentElement.lang || 'ar') === 'en' ? 'en' : 'ar';
      if (lang === lastLang) return;
      lastLang = lang;
      b.textContent = lang === 'en' ? labelEn : labelAr;
      b.setAttribute('aria-label', lang === 'en' ? 'Save the drawing to your phone' : 'احفظ الرسمة على تليفونك');
    }
    function sync() {
      setLabel();
      var br = b.getBoundingClientRect();
      if (!br.width || !br.height) return;
      var t = document.querySelector('.ap-name') || document.querySelector('#view-app h1') ||
              document.querySelector('.page-head h1') || document.querySelector('h1');
      var hit = false;
      if (t) {
        var tr = t.getBoundingClientRect();
        hit = !(tr.right <= br.left || tr.left >= br.right || tr.bottom <= br.top || tr.top >= br.bottom);
      }
      /* الفوتر: الزرار ما يفضلش عايم فوقه خالص، لأن روابطه لازم تتلمس */
      if (!hit) {
        var foot = document.querySelector('footer.site-foot, footer, .site-foot');
        if (foot) {
          var fr = foot.getBoundingClientRect();
          if (fr.height && !(fr.right <= br.left || fr.left >= br.right || fr.bottom <= br.top || fr.top >= br.bottom)) hit = true;
        }
      }
      if (!hit && document.elementsFromPoint) {
        b.style.visibility = 'hidden';
        var pts = [[br.left + 6, br.top + br.height / 2], [br.left + br.width / 2, br.top + br.height / 2], [br.right - 6, br.top + br.height / 2]];
        for (var i = 0; i < pts.length && !hit; i++) {
          var els = document.elementsFromPoint(pts[i][0], pts[i][1]) || [];
          for (var j = 0; j < els.length; j++) {
            var el = els[j];
            if (!el || el === b || (el.contains && el.contains(b))) continue;
            /* الصور والرسومات كمان: الزرار كان بيقف على كارت صورة الصالون
               عند 390 بكسل ويغطيها. أي عنصر مرئي بيتلمس أو بيتشاف (صورة،
               رسمة، فيجور) الزرار بيتخبى فوقه. */
            if (el.closest && el.closest('a[href],button,input,select,textarea,label,figure,img,svg,.km-main,.ap-photo,.ap-art,.mc-kit-art')) { hit = true; break; }
          }
        }
        b.style.visibility = '';
      }
      if (hit) {
        b.style.visibility = 'hidden';
        b.setAttribute('aria-hidden', 'true');
        b.tabIndex = -1;
      } else {
        b.style.visibility = '';
        b.removeAttribute('aria-hidden');
        b.removeAttribute('tabindex');
      }
    }
    function queue() { sync(); }
    window.addEventListener('scroll', queue, { passive: true });
    window.addEventListener('resize', queue);
    if (window.ResizeObserver) { try { new ResizeObserver(queue).observe(document.body); } catch (e) {} }
    /* مبدّل اللغة بيغيّر lang على <html> من غير أي حدث، فبنراقب العنصر ده */
    if (window.MutationObserver) {
      try { new MutationObserver(queue).observe(document.documentElement, { attributes: true, attributeFilter: ['lang', 'dir', 'class'] }); } catch (e) {}
    }
    sync();
    setTimeout(sync, 400); setTimeout(sync, 1200); setTimeout(sync, 2500);
  }

  function makeButton(img) {
    var b = document.createElement('button');
    b.id = BTN_ID;
    b.type = 'button';
    var enPage = (document.documentElement.lang || 'ar') === 'en';
    b.textContent = enPage ? 'Save the drawing' : 'احفظ الرسمة';
    b.setAttribute('aria-label', enPage ? 'Save the drawing to your phone' : 'احفظ الرسمة على تليفونك');
    b.style.cssText = [
      'position:fixed', 'inset-inline-end:16px', 'bottom:' + bottomOffset() + 'px', 'z-index:9999',
      'padding:14px 22px', 'border:0', 'border-radius:999px', 'cursor:pointer',
      'background:' + ACCENT, 'color:#14181b', 'font:700 17px/1 system-ui,sans-serif',
      'box-shadow:0 6px 18px rgba(0,0,0,.35)'
    ].join(';');
    /* الزرار عايم فوق الصفحة، فلازم الصفحة تسيبلها مساحة في آخرها: من غير
       كده كان بيقف على كارت «الشاشة الرئيسية» ويقص عنوانه على 360 و390. */
    document.documentElement.classList.add('has-savebtn');
    /* الزرار عايم فوق الصفحة، فأي حاجة بتعدي من تحته بتتقص. المساحة المحجوزة
       تحت (has-savebtn) بتحمي آخر عنصر في الصفحة، لكن عنوان الموديل بيقع في
       نفس الشريط أول ما الصفحة تفتح على الموبايل (الرسم فوقه فبينزل لتحت).
       الحل: الزرار يختفي وقت ما يكون العنوان تحته بالظبط، ويرجع أول ما يفضى
       المكان. مفيش تحريك للعنوان، ومفيش تدخّل في تخطيط الصفحة. */
    guard(b);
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
    b.__img = img;
    b.dataset.src = img.src;
    document.body.appendChild(b);
    return b;
  }

  /* the car view is built and torn down by the page, so watch for the drawing instead of
     assuming it exists at load time */
  function scan() {
    var img = document.querySelector('img[src*="assets/img/pages/"]');
    var have = document.getElementById(BTN_ID);
    if (!img) {
      if (have) have.remove();
      return;
    }
    /* the plate can finish loading long after the last DOM change, and nothing else will
       call us again, so the image's own load is what we wait on */
    if (img.__scHooked !== true) {
      img.__scHooked = true;
      img.addEventListener('load', scan);
      img.addEventListener('error', scan);
    }
    if (!(img.complete && img.naturalWidth > 0)) {
      if (have && have.__img !== img) have.remove();
      return;
    }
    if (!have) { makeButton(img); return; }
    if (have.__img !== img) { have.__img = img; have.dataset.src = img.src; }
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
