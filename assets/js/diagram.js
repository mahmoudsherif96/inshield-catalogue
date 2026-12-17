/* ============================================================
   InShield — kit diagram component
   قالب ثابت للأماكن. القطع المؤهلة بس هي اللي بتترسم: شاشة، عداد،
   زراير، أو بيانو بلاك. أي بلاستيك عادي أو كربون أو كروم أو جلد مش داخل.
   المكان اللي مش مؤهل بيفضل في الملف بعلامة eligible:false ومش بيترسم.

   قاعدة التصميم بكلام العميل نفسه:
   «ده الشكل الموحد لكل الكيت يعني ده التصميم مع اختلاف القطع طبعا لكل عربية»
   يعني رسمة واحدة، نفس التصميم لكل الكيتات، واللي بيتغير هو القطع نفسها
   على كل عربية. مفيش رسمة تانية ومفيش إعادة تصميم.
   ============================================================ */
(function () {
  /* نفس نظام الأرقام اللي في الصفحة: عربي-هندي في العربي */
  /* أرقام اللافتات على الرسم غربية في اللغتين: القايمة اللي جنبها بأرقام غربية،
     والاتنين لازم يتقروا بنفس الشكل عشان العميل يوصّل الرقم بالقطعة. */
  function dgNum(n) {
    return String(n);
  }

  'use strict';

  var VB = { w: 1120, h: 1240, x: -95 };

  /* ---------- القطع الـ13: مكان ثابت + شكل مبدئي ---------- */
  var SLOTS = [
    {
      id: 'cluster', box:  [110, 75, 210, 90], en: 'Instrument Cluster', ar: 'العدادات',
      label: { x: 212, y: 186, anchor: 'middle' },
      paths: ['M30 18 L210 18 Q238 18 238 46 L238 92 Q238 120 210 120 L30 120 Q2 120 2 92 L2 46 Q2 18 30 18 Z'],
      lines: ['M20 40 L220 40 Q226 40 226 46 L226 90 Q226 96 220 96 L20 96 Q14 96 14 90 L14 46 Q14 40 20 40 Z',
              'M12 106 Q120 120 228 106']
    },
    {
      id: 'center-display', box:  [400, 32, 200, 112], en: 'Center Display Trim', ar: 'إطار الشاشة الوسطى',
      label: { x: 467, y: 148, anchor: 'middle' },
      paths: ['M372 222 L532 222 Q542 222 542 232 L542 306 Q542 316 532 316 L372 316 Q362 316 362 306 L362 232 Q362 222 372 222 Z'],
      lines: ['M376 232 L528 232 Q532 232 532 236 L532 302 Q532 306 528 306 L376 306 Q372 306 372 302 L372 236 Q372 232 376 232 Z']
    },
    {
      id: 'ac-panel', box:  [415, 165, 170, 62], en: 'AC Control Panel Trim', ar: 'إطار مفاتيح التكييف',
      label: { x: 500, y: 300, anchor: 'middle' },
      paths: ['M0 14 Q0 0 16 0 L184 0 Q200 0 200 14 L200 46 Q200 60 184 60 L16 60 Q0 60 0 46 Z'],
      holes: ['M24 14 Q36 10 44 20 Q46 32 34 36 Q22 34 20 24 Z',
              'M88 12 Q102 8 110 20 Q112 32 98 36 Q86 32 84 20 Z',
              'M152 14 Q164 10 172 20 Q174 32 162 36 Q150 34 148 24 Z'],
      lines: ['M66 8 L66 52', 'M130 8 L130 52']
    },
    {
      id: 'dash-panel', box: [650, 70, 270, 78], en: 'Piano Black Dash Panel', ar: 'بيانو بلاك صدر العربية',
      label: { x: 785, y: 200, anchor: 'middle' },
      paths: ['M0 18 Q0 0 24 0 L256 0 Q280 0 280 18 L280 62 Q280 80 256 80 L24 80 Q0 80 0 62 Z'],
      lines: ['M60 8 L60 72', 'M220 8 L220 72']
    },
    {
      id: 'gear-shift', box:  [420, 610, 160, 200], en: 'Gear Shift Panel Trim', ar: 'إطار عصا الفتيس',
      label: { x: 460, y: 786, anchor: 'middle' },
      paths: ['M404 610 Q404 602 412 602 L508 602 Q516 602 516 610 L528 740 Q530 754 516 754 L404 754 Q390 754 392 740 Z'],
      lines: ['M418 626 L502 626 L512 726 L408 726 Z', 'M424 738 L496 738']
    },
    {
      id: 'mirror-control', box:  [66, 470, 118, 86], en: 'Mirror Control Panel Trim', ar: 'إطار مفاتيح المرايا',
      label: { x: 383, y: 512, anchor: 'middle' },
      paths: ['M0 12 Q0 0 14 0 L122 0 Q136 0 136 12 L136 32 Q136 44 122 44 L14 44 Q0 44 0 32 Z'],
      holes: ['M20 10 Q32 6 40 15 Q42 26 32 31 Q20 31 18 21 Z',
              'M96 10 Q108 6 116 15 Q118 26 108 31 Q96 31 94 21 Z'],
      lines: ['M68 6 L68 38']
    },
    {
      id: 'front-switch-left', box:  [84, 300, 62, 152], en: 'Left Front Window Switch Trim', ar: 'مفاتيح إزاز أمامي أيسر',
      label: { x: 262, y: 388, anchor: 'middle' },
      paths: ['M240 462 Q240 452 250 452 L274 452 Q284 452 284 462 L284 560 Q284 570 274 570 L250 570 Q240 570 240 560 Z'],
      holes: ['M253 466 Q253 458 262 458 Q271 458 271 466 L271 482 Q271 490 262 490 Q253 490 253 482 Z',
              'M254 500 Q254 494 262 494 Q270 494 270 500 L270 548 Q270 554 262 554 Q254 554 254 548 Z']
    },
    {
      id: 'front-switch-right', box:  [854, 300, 62, 152], en: 'Right Front Window Switch Trim', ar: 'مفاتيح إزاز أمامي أيمن',
      label: { x: 660, y: 388, anchor: 'middle' },
      paths: ['M620 462 Q620 452 630 452 L654 452 Q664 452 664 462 L664 560 Q664 570 654 570 L630 570 Q620 570 620 560 Z'],
      holes: ['M633 466 Q633 458 642 458 Q651 458 651 466 L651 482 Q651 490 642 490 Q633 490 633 482 Z',
              'M634 500 Q634 494 642 494 Q650 494 650 500 L650 548 Q650 554 642 554 Q634 554 634 548 Z']
    },
    {
      id: 'rear-switch-left', box:  [86, 740, 58, 92], en: 'Left Rear Window Switch Trim', ar: 'مفاتيح إزاز خلفي أيسر',
      label: { x: 277, y: 966, anchor: 'middle' },
      paths: ['M252 856 Q252 846 262 846 L292 846 Q302 846 302 856 L302 912 Q302 922 292 922 L262 922 Q252 922 252 912 Z'],
      holes: ['M268 866 Q268 860 277 860 Q286 860 286 866 L286 902 Q286 908 277 908 Q268 908 268 902 Z']
    },
    {
      id: 'rear-switch-right', box:  [856, 740, 58, 92], en: 'Right Rear Window Switch Trim', ar: 'مفاتيح إزاز خلفي أيمن',
      label: { x: 661, y: 966, anchor: 'middle' },
      paths: ['M636 856 Q636 846 646 846 L676 846 Q686 846 686 856 L686 912 Q686 922 676 922 L646 922 Q636 922 636 912 Z'],
      holes: ['M652 866 Q652 860 661 860 Q670 860 670 866 L670 902 Q670 908 661 908 Q652 908 652 902 Z'],
    },
    /* بيانو بلاك الكونسول: القطعة الواحدة اللي بتلف حوض التخزين وعصا الفتيس
       والكوبايات. الحواف والشاشات والأزرار جواها خطوط، مش مواضع لوحدها. */
    {
      id: 'console-plate', box: [404, 560, 176, 300], en: 'Console Plate', ar: 'بيانو بلاك الكونسول',
      label: { x: 661, y: 1000, anchor: 'middle' },
      paths: ['M400 552 Q400 544 408 544 L512 544 Q520 544 520 552 L534 832 Q536 848 520 848 L400 848 Q384 848 386 832 Z'],
      lines: ['M414 572 L506 572 L514 700 L406 700 Z', 'M420 726 L500 726', 'M420 800 L500 800']
    },
    {
      id: 'dashboard-left', eligible: false, /* إطار عادي: بيانو بلاك في بعض العربيات وبلاستيك في غيرها، مفيش تأكيد لكل موديل */ box: [0, 29, 341, 60], en: 'Dashboard Trim Left', ar: 'إطار أمامي أيسر',
      label: { x: 240, y: 152, anchor: 'middle' },
      paths: ['M86 236 Q74 252 86 268 L196 278 L318 288 Q342 290 346 278 Q348 268 340 260 L316 246 L196 236 Q130 230 86 236 Z'],
      holes: ['M100 246 Q92 253 101 259 Q120 263 141 263 Q153 263 151 253 Q149 245 132 245 Q112 245 100 246 Z'],
      lines: ['M196 240 L196 276', 'M262 244 L262 280']
    },
    {
      id: 'dashboard-right', eligible: false, /* إطار عادي: نفس السبب */ box: [659, 24, 341, 64], en: 'Dashboard Trim Right', ar: 'إطار أمامي أيمن',
      label: { x: 745, y: 152, anchor: 'middle' },
      paths: ['M846 236 Q858 252 846 268 L736 278 L614 288 Q590 290 586 278 Q584 268 592 260 L616 246 L736 236 Q802 230 846 236 Z'],
      holes: ['M832 246 Q840 253 831 259 Q812 263 791 263 Q779 263 781 253 Q783 245 800 245 Q820 245 832 246 Z'],
      lines: ['M736 240 L736 276', 'M670 244 L670 280']
    },
    {
      id: 'front-door-left', eligible: false, /* إطار باب: بلاستيك/جلد، مش واحد من الأربعة */ box: [56, 133, 90, 416], en: 'Left Front Door Trim', ar: 'إطار الباب الأمامي الأيسر',
      label: { x: 116, y: 462, anchor: 'end' },
      paths: ['M128 336 C128 326 136 320 148 320 L168 320 C180 320 186 328 186 340 L184 500 C183 560 174 610 162 634 C156 646 146 646 140 634 C130 610 122 560 121 500 L120 372 C120 350 122 340 128 336 Z'],
      lines: ['M152 420 C168 424 172 448 168 476 C165 496 156 508 148 506 C140 504 138 486 140 462 C142 440 146 422 152 420 Z']
    },
    {
      id: 'front-door-right', eligible: false, /* إطار باب: بلاستيك/جلد، مش واحد من الأربعة */ box: [843, 144, 91, 421], en: 'Right Front Door Trim', ar: 'إطار الباب الأمامي الأيمن',
      label: { x: 814, y: 462, anchor: 'start' },
      paths: ['M790 336 C790 326 782 320 770 320 L750 320 C738 320 732 328 732 340 L734 500 C735 560 744 610 756 634 C762 646 772 646 778 634 C788 610 796 560 797 500 L798 372 C798 350 796 340 790 336 Z'],
      lines: ['M766 420 C750 424 746 448 750 476 C753 496 762 508 770 506 C778 504 780 486 778 462 C776 440 772 422 766 420 Z']
    },
    {
      id: 'rear-door-left', eligible: false, /* إطار باب خلفي: بلاستيك/جلد، مش واحد من الأربعة */ box: [73, 620, 68, 345], en: 'Left Rear Door Trim', ar: 'إطار الباب الخلفي الأيسر',
      label: { x: 116, y: 828, anchor: 'end' },
      paths: ['M132 700 C132 690 140 684 152 684 L170 684 C182 684 188 692 188 704 L186 830 C185 880 176 924 164 946 C158 958 148 958 142 946 C132 924 124 880 123 830 L122 736 C122 714 126 704 132 700 Z'],
      lines: ['M156 770 C172 774 176 796 172 820 C169 838 160 848 152 846 C144 844 142 828 144 808 C146 788 150 772 156 770 Z']
    },
    {
      id: 'rear-door-right', eligible: false, /* إطار باب خلفي: بلاستيك/جلد، مش واحد من الأربعة */ box: [873, 609, 75, 360], en: 'Right Rear Door Trim', ar: 'إطار الباب الخلفي الأيمن',
      label: { x: 814, y: 828, anchor: 'start' },
      paths: ['M788 700 C788 690 780 684 768 684 L750 684 C738 684 732 692 732 704 L734 830 C735 880 744 924 756 946 C762 958 772 958 778 946 C788 924 796 880 797 830 L798 736 C798 714 794 704 788 700 Z'],
      lines: ['M764 770 C748 774 744 796 748 820 C751 838 760 848 768 846 C776 844 778 828 776 808 C774 788 770 772 764 770 Z']
    },
  ];

  // The accent lives in one place: the stylesheet. Read it, do not restate it.
  function accentVar(name, fallback) {
    try {
      var v = getComputedStyle(document.documentElement).getPropertyValue(name).trim();
      return v || fallback;
    } catch (e) { return fallback; }
  }
  var GREENS = { fill: accentVar('--accent', '#b7e600'), stroke: accentVar('--accent-hi', '#e4ff63') };

  function esc(s) {
    return String(s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }

  function bboxOf(paths, pad) {
    var minX = 1e9, minY = 1e9, maxX = -1e9, maxY = -1e9;
    paths.forEach(function (p) {
      var n = String(p).match(/-?\d+(?:\.\d+)?/g) || [];
      for (var i = 0; i + 1 < n.length; i += 2) {
        var x = parseFloat(n[i]), y = parseFloat(n[i + 1]);
        if (x < minX) minX = x; if (x > maxX) maxX = x;
        if (y < minY) minY = y; if (y > maxY) maxY = y;
      }
    });
    if (pad === undefined) pad = 0;
    return [minX - pad, minY - pad, (maxX - minX) + pad * 2, (maxY - minY) + pad * 2];
  }

  function splitTwo(str) {
    var w = String(str).split(' ');
    if (w.length < 2) return [str];
    var best = 1, bestDiff = 1e9;
    for (var i = 1; i < w.length; i++) {
      var a = w.slice(0, i).join(' ').length;
      var b = w.slice(i).join(' ').length;
      var diff = Math.abs(a - b);
      if (diff < bestDiff) { bestDiff = diff; best = i; }
    }
    return [w.slice(0, best).join(' '), w.slice(best).join(' ')];
  }

  function labelBlock(slot, lang) {
    var L = slot.label;
    var primary = splitTwo(lang === 'en' ? slot.en : slot.ar);
    var secondary = splitTwo(lang === 'en' ? slot.ar : slot.en);
    var out = [];
    var y = L.y;
    primary.forEach(function (line) {
      out.push('<text class="dg-label" direction="ltr" x="' + L.x + '" y="' + y + '" text-anchor="' + L.anchor + '">' +
        esc(line) + '</text>');
      y += 17;
    });
    y += 3;
    secondary.forEach(function (line) {
      out.push('<text class="dg-label-2" direction="ltr" x="' + L.x + '" y="' + y + '" text-anchor="' + L.anchor + '">' +
        esc(line) + '</text>');
      y += 15;
    });
    return out.join('');
  }

  function leaderLine(slot) {
    var a = slot.leader;
    return '<line class="dg-leader" x1="' + a[0] + '" y1="' + a[1] + '" x2="' + a[2] + '" y2="' + a[3] + '"/>';
  }

  /* مناطق خفيفة للسياق: مكان اللوحة الأمامية ومكان الكونسول في العربية.
     مش قطع، ومش بتتحسب في الكيت: خط متقطع رمادي فاتح بس. */
  var ZONES = [
    { x: 40, y: 20, w: 920, h: 235, rx: 30 },   /* اللوحة الأمامية */
    { x: 400, y: 275, w: 200, h: 660, rx: 28 }, /* الكونسول الوسط */
    { x: 40, y: 275, w: 150, h: 330, rx: 26 },  /* باب أمامي أيسر */
    { x: 810, y: 275, w: 150, h: 330, rx: 26 }, /* باب أمامي أيمن */
    { x: 40, y: 625, w: 150, h: 310, rx: 26 },  /* باب خلفي أيسر */
    { x: 810, y: 625, w: 150, h: 310, rx: 26 }  /* باب خلفي أيمن */
  ];

  /* model: كائن الموديل (اختياري). opts: {lang, active, compact} */
  function render(model, opts) {
    opts = opts || {};
    var lang = opts.lang === 'en' ? 'en' : 'ar';
    var active = opts.active && opts.active.length ? opts.active : null;
    var plain = !!opts.plain;
    /* صورة عرض للكارت: شكل الكيت لوحده، خط واحد رفيع، من غير أرقام ولا تفاصيل */
    var sil = !!opts.silhouette;
    var missing = (model && model.missing) || [];
    var overrides = (model && model.pieces) || {};
    var images = (model && model.images) || {};

    /* حالات القطعة على الفئة: مؤكد / مش موجود / محتاج تأكيد.
       المؤكد بيتـرسم عادي، المحتاج تأكيد بيتـرسم بعلامة، والمش موجود مش بيتـرسم خالص. */
    var states = (model && model.pieceStates) || {};
    /* القطع بتيجي من الموديل الأول: قطعة مدمجة بتعلن المواضع اللي بتحل مكانها
       في replaces. المواضع دي بتتشال من الرسم، لكن مش من الطلب - القطعتين
       بتفضلوا موجودين في الكيت، الرسم بس بيوريهم كقطعة واحدة. */
    var own = (model && model.slots) || [];
    var SLOTS_ALL = own.concat(SLOTS);
    var replaced = {};
    own.forEach(function (s) { (s.replaces || []).forEach(function (id) { replaced[id] = 1; }); });
    function slotById(id) {
      for (var i = 0; i < SLOTS_ALL.length; i++) if (SLOTS_ALL[i].id === id) return SLOTS_ALL[i];
      return null;
    }
    function stateOf(id) {
      if (states[id]) return states[id];
      var sl = slotById(id);
      if (sl && sl.replaces && sl.replaces.length) {
        /* القطعة المدمجة بتاخد حالة أوضح عضو فيها */
        var sts = sl.replaces.map(function (x) {
          if (states[x]) return states[x];
          return missing.indexOf(x) !== -1 ? 'absent' : 'unconfirmed';
        });
        if (sts.indexOf('confirmed') !== -1) return 'confirmed';
        return sts.indexOf('unconfirmed') !== -1 ? 'unconfirmed' : 'absent';
      }
      if (missing.indexOf(id) !== -1) return 'absent';
      return 'unconfirmed';
    }
    /* القطع اللي بتترسم واللي بتاخد رقم بتيجي من الكيت اللي بيتـرسم (active)
       لما يكون موجود، ومش من قايمة القوالب. القالب مش بيبيع حاجة. */
    var activeSet = active || null;
    function inActive(s) {
      if (!activeSet) return true;
      if (activeSet.indexOf(s.id) !== -1) return true;
      return (s.replaces || []).some(function (x) { return activeSet.indexOf(x) !== -1; });
    }
    var visible = SLOTS_ALL.filter(function (s) {
      if (replaced[s.id]) return false;
      if (!inActive(s)) return false;
      return s.eligible !== false && stateOf(s.id) !== 'absent';
    });

    /* كل قطعة بتتحط في مستطيلها المقاس من صورة المرجع، بنفس نسب الصورة */
    var placed = visible.map(function (slot) {
      var box = slot.box;
      var shape = overrides[slot.id];
      var paths = shape ? (Array.isArray(shape) ? shape : [shape]) : slot.paths;
      var bb = bboxOf(paths.concat(slot.lines || []).concat(slot.holes || []), 0);
      var sc = Math.min(box[2] / bb[2], box[3] / bb[3]);
      var tx = box[0] + (box[2] - bb[2] * sc) / 2 - bb[0] * sc;
      var ty = box[1] + (box[3] - bb[3] * sc) / 2 - bb[1] * sc;
      return { slot: slot, paths: paths, shape: shape, sc: sc, tx: tx, ty: ty, box: box };
    });

    /* الإطار بيتقلّص على القطع الموجودة نفسها + هامش صغير */
    var ux0 = 1e9, uy0 = 1e9, ux1 = -1e9, uy1 = -1e9;
    placed.forEach(function (p) {
      ux0 = Math.min(ux0, p.box[0]); uy0 = Math.min(uy0, p.box[1]);
      ux1 = Math.max(ux1, p.box[0] + p.box[2]); uy1 = Math.max(uy1, p.box[1] + p.box[3]);
    });
    if (!plain) ZONES.forEach(function (z) {
      ux0 = Math.min(ux0, z.x); uy0 = Math.min(uy0, z.y);
      ux1 = Math.max(ux1, z.x + z.w); uy1 = Math.max(uy1, z.y + z.h);
    });
    if (!placed.length) { ux0 = 0; uy0 = 0; ux1 = 1000; uy1 = 1000; }
    var pad = sil ? Math.max(24, Math.round(Math.max(ux1 - ux0, uy1 - uy0) * 0.035))
      : Math.max(42, Math.round(Math.max(ux1 - ux0, uy1 - uy0) * 0.06));
    var vb = [Math.round(ux0 - pad), Math.round(uy0 - pad),
      Math.round((ux1 - ux0) + pad * 2), Math.round((uy1 - uy0) + pad * 2)];

    /* مكان اللوجو: ركن محجوز على الكانفس نفسه. بنوسّع الكانفس بمقداره،
       فالقطع كلها بتبقى بره المنطقة دي، ومحدش بيتقص ولا بيتغطى. */
    /* المنطقة المحجوزة للوجو هي مقاس اللوجو نفسه: عرضه × ارتفاعه زي ما بيترسم،
       من غير أي فراغ حواليه جوه منطقته. الكانفس بيتوسّع بعرض اللوجو + هامش صغير
       عشان الركن المدوّر للإطار ما يقصّش العلامة. نفس المقاس على كل رسم. */
    var markOn = !!opts.mark;
    var LOGO_W = 150;
    var LOGO_GUT = 14;
    /* العلامة كبيرة ورا الرسم في النص، مش في ركن: مش بنحجز لها مكان على الكانفس */
    /* كارت العرض: نوحّد نسبة الرسم نفسه عشان البلاطة تبقى بنفس النسبة،
       فمفيش شريط أسود ميت تحت الرسم ولا الرسم بيتكبس */
    if (plain) {
      var CARD_AR = 1.06;
      var cw = vb[2], chh = vb[3];
      if (cw / chh < CARD_AR) {
        var nw = chh * CARD_AR;
        vb[0] -= (nw - cw) / 2; vb[2] = nw;
      } else {
        var nh = cw / CARD_AR;
        vb[1] -= (nh - chh) / 2; vb[3] = nh;
      }
      vb = vb.map(function (v) { return Math.round(v); });
    }

    var markBox = null;
    var markBg = null;
    if (markOn) {
      var mw = Math.round(vb[2] * 0.66);
      markBg = { x: Math.round(vb[0] + (vb[2] - mw) / 2), y: Math.round(vb[1] + (vb[3] - mw) / 2), w: mw, h: mw };
    }

    var R = 21;
    function hitsOther(cx, cy, selfId) {
      for (var i = 0; i < placed.length; i++) {
        var b = placed[i].box;
        if (placed[i].slot.id === selfId) continue;
        if (cx > b[0] - R && cx < b[0] + b[2] + R && cy > b[1] - R && cy < b[1] + b[3] + R) return true;
      }
      return false;
    }
    function inFrame(cx, cy) {
      return cx - R > vb[0] && cx + R < vb[0] + vb[2] && cy - R > vb[1] && cy + R < vb[1] + vb[3];
    }
    function zoneClash(cx, cy) {
      if (markBox) {
        var mm = R + 4;
        if (cx > markBox.x - mm && cx < markBox.x + markBox.w + mm &&
            cy > markBox.y - mm && cy < markBox.y + markBox.h + mm) return true;
      }
      for (var i = 0; i < ZONES.length; i++) {
        var z = ZONES[i], m = R + 4;
        var x0 = z.x, x1 = z.x + z.w, y0 = z.y, y1 = z.y + z.h;
        if (cy > y0 - m && cy < y1 + m && Math.abs(cx - x0) < m) return true;
        if (cy > y0 - m && cy < y1 + m && Math.abs(cx - x1) < m) return true;
        if (cx > x0 - m && cx < x1 + m && Math.abs(cy - y0) < m) return true;
        if (cx > x0 - m && cx < x1 + m && Math.abs(cy - y1) < m) return true;
      }
      return false;
    }
    function clearOfZones(cx, cy, dx, dy) {
      var n = 0;
      while (zoneClash(cx, cy) && n < 24) { cx += dx * 4; cy += dy * 4; n++; }
      return [cx, cy];
    }
    /* مفيش بادج ولا سهم ولا ليبل بيدخل منطقة اللوجو: لو وقع جوّاها، بيطلع لأقرب حافة. */
    function outOfMark(p, r) {
      if (!markBox) return p;
      var cx = p[0], cy = p[1], gap = r + 3;
      var x0 = markBox.x - gap, x1 = markBox.x + markBox.w + gap;
      var y0 = markBox.y - gap, y1 = markBox.y + markBox.h + gap;
      if (!(cx > x0 && cx < x1 && cy > y0 && cy < y1)) return p;
      var moves = [
        [x0 - cx, 0], [x1 - cx, 0], [0, y0 - cy], [0, y1 - cy]
      ].sort(function (a, b) {
        return (Math.abs(a[0]) + Math.abs(a[1])) - (Math.abs(b[0]) + Math.abs(b[1]));
      });
      return [cx + moves[0][0], cy + moves[0][1]];
    }
    function badgePos(box, selfId) {
      var cx = box[0] + box[2] / 2, cy = box[1] + box[3] / 2;
      /* keep the piece itself visible: try just outside the shape before the centre */
      var cands = [
        [box[0] + box[2] + R + 8, cy], [box[0] - R - 8, cy],
        [cx, box[1] - R - 8], [cx, box[1] + box[3] + R + 8],
        [box[0] + box[2] + R + 8, box[1] - R - 8],
        [box[0] - R - 8, box[1] - R - 8],
        [cx, cy]
      ];
      var dirs = [[1, 0], [-1, 0], [0, -1], [0, 1], [1, -1], [-1, -1], [0, 0]];
      for (var i = 0; i < cands.length; i++) {
        var c = clearOfZones(cands[i][0], cands[i][1], dirs[i][0], dirs[i][1]);
        c = outOfMark(c, R);
        if (!hitsOther(c[0], c[1], selfId) && inFrame(c[0], c[1])) return c;
      }
      return outOfMark([cx, cy], R);
    }

    var parts = [];
    parts.push('<svg class="dg' + (plain ? ' dg--card' : '') + (sil ? ' dg--sil' : '') + (opts.big ? ' dg--big' : '') + '" viewBox="' + vb.join(' ') + '" role="img" ' +
      'aria-label="' + (lang === 'en' ? 'Kit diagram' : 'رسم الكيت') + '">');
    parts.push('<defs><filter id="dgGlow" x="-40%" y="-40%" width="180%" height="180%">' +
      '<feGaussianBlur stdDeviation="6" result="b"/><feMerge><feMergeNode in="b"/>' +
      '<feMergeNode in="SourceGraphic"/></feMerge></filter></defs>');

    if (sil) {
      /* كتلة خفيفة للتابلوه والكونسول والببان، عشان القطع تبان على حاجة مش في الفراغ */
      parts.push(ZONES.map(function (z) {
        return '<rect class="dg-mass" x="' + z.x + '" y="' + z.y + '" width="' + z.w +
          '" height="' + z.h + '" rx="' + z.rx + '"/>';
      }).join(''));
    } else if (!plain) parts.push(ZONES.map(function (z) {
      return '<rect class="dg-zone" x="' + z.x + '" y="' + z.y + '" width="' + z.w +
        '" height="' + z.h + '" rx="' + z.rx + '"/>';
    }).join(''));

    var nums = [];
    placed.forEach(function (p, pi) {
      var slot = p.slot;
      /* القطعة المدمجة بتولع لو أي عضو من اللي بتحل مكانهم مولّع:
         الكيت بيسمّي القطعتين (cluster, center-display)، والرسم بيعرض
         القطعة الواحدة اللي بتقصدهم. */
      var on = !active || active.indexOf(slot.id) !== -1 ||
        ((slot.replaces || []).some(function (x) { return active.indexOf(x) !== -1; }));
      var st = stateOf(slot.id);
      var photo = images[slot.id];
      /* data-box هو الصندوق المعلن للقطعة في إحداثيات القالب. بيطلع في الـDOM
         عشان check-ink-box.js يقدر يقيس عليه: هل حبر القطعة خرج عن صندوقها؟ */
      var g = ['<g class="dg-slot' + (on ? ' is-on' : ' is-off') + '" data-slot="' + slot.id +
        '" data-box="' + slot.box.join(',') +
        '" transform="translate(' + p.tx.toFixed(2) + ' ' + p.ty.toFixed(2) + ') scale(' + p.sc.toFixed(4) + ')">'];
      if (photo) {
        var b = p.box;
        var bb = bboxOf(p.paths, 0);
        g.push('<image class="dg-photo" href="' + esc(photo) + '" x="' + bb[0] + '" y="' + bb[1] +
          '" width="' + bb[2] + '" height="' + bb[3] + '" preserveAspectRatio="xMidYMid meet"/>');
      } else {
        p.paths.forEach(function (dd) { g.push('<path class="dg-piece" d="' + dd + '"/>'); });
        if (!sil && !p.shape && slot.holes) {
          slot.holes.forEach(function (dd) { g.push('<path class="dg-hole" d="' + dd + '"/>'); });
        }
        if (!sil && !p.shape && slot.lines) {
          slot.lines.forEach(function (dd) { g.push('<path class="dg-detail" d="' + dd + '"/>'); });
        }
      }
      g.push('</g>');
      parts.push(g.join(''));
      var pos = badgePos(p.box, slot.id);
      nums.push('<g class="dg-nums" data-slot="' + slot.id + '"><circle cx="' + pos[0].toFixed(0) + '" cy="' + pos[1].toFixed(0) +
        '" r="' + R + '"/><text x="' + pos[0].toFixed(0) + '" y="' + pos[1].toFixed(0) +
        '" text-anchor="middle" dy="0.34em">' + dgNum(pi + 1) + '</text></g>');
    });
    /* لافتة لكل قطعة: اسمها بالعربي وتحتها الإنجليزي، وخط رفيع بيوصلها بالقطعة.
       اللافتات بتترتب على عمودين وتتباعد عمودياً عشان ما تتلخبطش لما القطع تزيد. */
    if (opts.labels && !sil) {
      var labs = [];
      placed.forEach(function (p) {
        var lb = p.slot.label;
        if (!lb) return;
        var bb = bboxOf(p.paths.concat(p.slot.lines || []).concat(p.slot.holes || []), 0);
        var x0 = p.tx + bb[0] * p.sc, y0 = p.ty + bb[1] * p.sc;
        var x1 = p.tx + (bb[0] + bb[2]) * p.sc, y1 = p.ty + (bb[1] + bb[3]) * p.sc;
        var cx = (x0 + x1) / 2, cy = (y0 + y1) / 2;
        var side = lb.x >= cx ? 1 : -1;             /* اللافتة على اليمين ولا الشمال */
        labs.push({
          x: lb.x, y: lb.y, side: side,
          ax: side > 0 ? x1 : x0, ay: cy,
          ar: p.slot.ar || '', en: p.slot.en || ''
        });
      });
      /* تباعد عمودي: كل عمود لوحده، من فوق لتحت، بمسافة ثابتة */
      [1, -1].forEach(function (sd) {
        var col = labs.filter(function (l) { return l.side === sd; })
          .sort(function (a, b) { return a.y - b.y; });
        var minY = 40;
        col.forEach(function (l) {
          if (l.y < minY) l.y = minY;
          minY = l.y + 34;
        });
      });
      var g = ['<g class="dg-labels">'];
      labs.forEach(function (l) {
        var tx = l.side > 0 ? l.x : l.x;
        g.push('<line class="dg-leader" x1="' + l.ax.toFixed(1) + '" y1="' + l.ay.toFixed(1) +
          '" x2="' + (l.x + (l.side > 0 ? -6 : 6)).toFixed(1) + '" y2="' + l.y.toFixed(1) + '"/>');
        g.push('<text class="dg-lab-ar" x="' + tx + '" y="' + (l.y - 3) + '" text-anchor="' +
          (l.side > 0 ? 'start' : 'end') + '">' + esc(l.ar) + '</text>');
        g.push('<text class="dg-lab-en" x="' + tx + '" y="' + (l.y + 15) + '" text-anchor="' +
          (l.side > 0 ? 'start' : 'end') + '">' + esc(l.en) + '</text>');
      });
      g.push('</g>');
      parts.push(g.join(''));
    }

    if ((!plain || opts.badges) && !sil) parts.push(nums.join(''));

    /* العلامة واحدة بس: الدرع في الركن المحجوز، ومفيش ورد-مارك تاني جوه الرسم */

    if (markBg) {
      /* العلامة كبيرة وورا الرسم: بتتحط قبل كل حاجة عشان تبقى تحته */
      /* بعد <svg> و<defs> بالظبط، وقبل أي قطعة: كده بتبقى تحتها كلها */
      parts.splice(2, 0, '<image class="dg-mark-bg" href="/assets/img/mark-192.png" x="' + markBg.x + '" y="' + markBg.y +
        '" width="' + markBg.w + '" height="' + markBg.h + '" opacity="0.08"/>');
    }
    parts.push('</svg>');
    return parts.join('');
  }

  window.INSHIELD_DIAGRAM = { render: render, slots: SLOTS, size: VB };
})();
