/* ============================================================
   InShield — app
   كل البيانات من assets/data/catalogue.json، وكل بيانات التواصل من
   assets/js/config.js. الملف ده مش فيه أي رقم أو لينك مكتوب بإيده.
   ============================================================ */
(function () {
  'use strict';

  /* الكتالوج اللي على الموقع مش الكتالوج المسوّى النهائي: الأرقام اللي بتتحسب منه
     (عدد الموديلات، عدد القطع في كل فئة) مش أرقامه. لحد ما الملف النهائي ييجي،
     بنشيل الأرقام بدل ما نطبع رقم غلط. */
  /* الكتالوج بقى تصدير المتجر نفسه (687 كيت في 80 ماركة)، فالعدد بيتقال زي ما هو */
  var CATALOGUE_STALE = false;

  var CFG = window.INSHIELD_CONFIG || {};
  var CAT = { brands: [], groups: [], material: [], yearWindow: [2020, 2027] };
  /* علامات الماركات: ملف واحد جانبه مصدر كل علامة. الماركة اللي ملهاش
     علامة متأكد منها بتفضل من غيرها، ما بنحطش علامة قريبة الشبه. */
  var BRAND_LOGOS = {};
  var CONTACT = CFG.contact || {};

  /* ---------------- i18n ---------------- */
  var I18N = {
    'nav.home': ['الرئيسية', 'Home'],
    'nav.brands': ['الماركات', 'Brands'],
    'nav.kits': ['الكيتات', 'Kits'],
    'nav.material': ['الماتريال', 'Material'],
    'nav.warranty': ['الضمان', 'Warranty'],
    'nav.garage': ['الجراج', 'Garage'],
    'nav.why': ['ليه إن شيلد', 'Why InShield'],
    'nav.contact': ['تواصل', 'Contact'],
    'cta.whatsapp': ['واتساب', 'WhatsApp'],
    'cta.call': ['اتصال', 'Call'],
    'cta.facebook': ['فيسبوك', 'Facebook'],
    'cta.pickCar': ['اختار ماركة عربيتك', 'Find your car'],
    'cta.allBrands': ['كل الماركات', 'All makes'],
    'hs1.h': ['\u062d\u0645\u0627\u064a\u0629 \u0645\u0634 \u0628\u062a\u0628\u0627\u0646. \u0648\u0644\u0645\u0639\u0627\u0646 \u0628\u064a\u0641\u0636\u0644.', 'Invisible protection. Lasting luxury.'],
    'hs1.p': ['', ''],
    'hs2.h': ['', ''],
    'hs2.p': ['', ''],
    'hs3.h': ['شحن لجميع المحافظات', 'Shipping to every governorate'],
    'hs4.h': ['بنركب قدام بيتك', 'We fit it at your home'],
    'hs3.p': ['اختار عربيتك واطلب اونلاين', 'Choose your car and order online'],
    'hs.cta': ['اختار عربيتك', 'Choose your car'],
    'hs3.cta': ['اختار عربيتك ومكان التوصيل', 'Choose your car and delivery location'],
    'hs4.cta': ['اختار عربيتك وقولنا المكان', 'Choose your car and tell us the place'],
    'hs5.h': ['قسم خاص بالسيارات الكهربائية', 'A section for electric cars'],
    'hs5.cta': ['اختار عربيتك', 'Choose your car'],
    'ev.h': ['قسم السيارات الكهربائية', 'Electric cars'],
    'ev.ph': ['دور في العربيات الكهربائية بس…', 'Search electric cars only…'],
    'ev.count': ['عربية كهربائية', 'electric cars'],
    'ev.none': ['مفيش عربية كهربائية بالاسم ده', 'No electric car matches that'],
    'ev.all': ['كل الماركات', 'All makes'],
    'ev.modelAll': ['كل الموديلات', 'All models'],
    'hero.eyebrow': ['كيتات حماية مقصوصة على مقاس عربيتك', 'Protection kits cut to your car\'s size'],
    /* كان فاضي، فالـi18n كان بيمسح نص الـh1 من الصفحة الرئيسية بعد الرسم. */
    'hero.h1': ['حماية مش بتبان.<br><span class="grad">ولمعان بيفضل.</span>', 'Protection you cannot see.<br><span class="grad">A shine that stays.</span>'],
    'hero.lede': ['فيلم TPU شفاف بيتلزق على الشاشات والعدادات والبيانو بلاك، بيحميها من الخدوش والدوائر اللي بتيجي مع الوقت. مقصوص على مقاس عربيتك بالظبط.', 'A clear TPU film that goes on the screens, the instrument cluster and the piano black, and protects them from scratches and the swirl marks that come with time. Cut to your car\'s exact size.'],
    'hero.lede2': ['بنشتغل على كل ماركة، وكل موديل ليه كيته المتقص.', 'We work on every make, and every model has its own cut kit.'],
    'hero.micro': ['مفيش أسعار على الموقع: اختار الكيت اللي محتاجه، وابعتلنا، ونرد عليك بالسعر على واتساب.', 'No prices on the site: pick the kit you need, send it to us, and we reply with the price on WhatsApp.'],
    'stats.note': ['دي اللي في المعرض دلوقتي. وعربيات تانية كتير بنفصّلها على الطلب.', 'That is what is in the showcase today. Plenty of other cars we make to order.'],
    'stats.models': ['موديل', 'models'],
    'stats.brands': ['ماركة', 'makes'],
    'stats.kits': ['مجموعة', 'groups'],
    'chip.clear': ['شفاف', 'Clear'],
    'chip.selfheal': ['معالجة ذاتية', 'Self-healing'],
    'why.p1': ['كل يوم بتتعرض الشاشات، والعدادات الرقمية، والـ <span class="nb" dir="ltr">Piano Black</span> للخدوش بسبب الاستخدام اليومي.',
      'Every day the screens, the digital clusters and the piano black are exposed to scratches from ordinary use.'],
    'why.p2': ['مع <span class="nb" dir="ltr">InShield</span> نوفر لك فيلم حماية شفاف مصمم خصيصًا للحفاظ على أكثر الأجزاء حساسية داخل سيارتك، بدون التأثير على شكلها أو تجربة استخدامها.',
      'With InShield you get a clear protective film made for the most sensitive parts inside your car, without affecting how it looks or how it feels to use.'],
    'why.g1': ['حماية للشاشات والعدادات الرقمية', 'Protection for screens and digital clusters'],
    'why.g2': ['حماية للـ <span class="nb" dir="ltr">Piano Black</span> والأسطح اللامعة', 'Protection for piano black and gloss surfaces'],
    'why.g3': ['تقنية المعالجة الذاتية للخدوش السطحية (<span class="nb" dir="ltr">Self-Healing</span>)', 'Self-healing technology for surface scratches'],
    'why.g4': ['قص مخصص لكل سيارة بدقة عالية', 'A custom cut for every car, with high precision'],
    'why.g5': ['ضمان لمدة 5 سنوات', 'A five-year warranty'],
    'why.g6': ['بنركب العربية في مكانك', 'We fit the car at your place'],
    'why.g7': ['فنيين على أعلى مستوى', 'Top-level fitters'],
    'why.close': ['سيارتك تستحق أفضل حماية… من الداخل.', 'Your car deserves the best protection… from the inside.'],
    'why.phone': ['للحجز والاستفسار: 01147020100', 'To book or ask: 01147020100'],
    'why.h2': ['ليه إن شيلد', 'Why InShield'],
    'foot.credits': ['\u0645\u0635\u0627\u062f\u0631 \u0627\u0644\u0635\u0648\u0631', 'Image credits'],
    'mat.h2': ['الماتريال', 'The material'],
    'mat.p': ['ده اللي بيدخل على عربيتك بالظبط، من غير ما نزوّد حاجة.', 'This is exactly what goes into your car, with nothing added.'],
    'mat.more': ['كل تفاصيل الماتريال', 'Full material details'],
    'mat.page.p': ['', ''],
    'mat.note': ['', ''],
    'years.label': ['أو دور بالسنة:', 'Or browse by year:'],
    'years.h1': ['', ''],
    'years.sub': ['', ''],
    'years.none': ['', ''],
    'nav.models': ['الموديلات', 'Models'],
    'search.ph': ['دور على ماركة أو موديل…', 'Search a make or model…'],
    'search.cancel': ['إلغاء', 'Cancel'],
    'brands.browse': ['أو اختار من القايمة', 'Or browse the catalogue'],
    'search.approx': ['نتائج تقريبية', 'Approximate matches'],
    'search.none': ['\u0645\u0641\u064a\u0634 \u0646\u062a\u0627\u0626\u062c', 'No results'],
    'search.h': ['نتائج البحث', 'Search results'],
    'search.count': ['نتيجة', 'results'],
    'foot.callwa': ['اتصال وواتساب', 'Call and WhatsApp'],
    'cats.h2': ['الأقسام', 'Categories'],
    'cats.more': ['شوف الباقي', 'Show more'],
    'search.sort': ['ترتيب', 'Sort by'],
    'search.rel': ['الأقرب', 'Relevance'],
    'ship.h2': ['التوصيل لكل محافظات مصر', 'Delivery to every governorate in Egypt'],
    'ship.sub': ['بنوصّل الكيت في 27 محافظة، من الإسكندرية لحد أسوان.', 'We deliver the kit to 27 governorates, from Alexandria to Aswan.'],
    'ship.pick': ['اختار محافظتك', 'Pick your governorate'],
    'ship.go': ['اختار عربيتك ومكان التوصيل', 'Pick your car and where it goes'],
    'ship.tool': ['شحن', 'Shipping'],
    'custom.t': ['', ''],
    'custom.ask': ['', ''],
    'custom.car.ph': ['', ''],
    'custom.pieces.ph': ['', ''],
    'custom.send': ['', ''],
    'ship.note': ['تكلفة الشحن بتتحدد على واتساب مع الكيت، حسب المحافظة. مفيش أسعار على الموقع، لأن السعر بيفرق من عربية لعربية ومن محافظة لمحافظة.', 'Shipping cost is set on WhatsApp together with the kit, by governorate. There are no prices on the site, because the price differs from one car to another and from one governorate to another.'],
    'ship.cta': ['اسأل على الشحن على واتساب', 'Ask about shipping on WhatsApp'],
    'ship.gov': ['محافظة', 'governorates'],
    'models.h1': ['كل الموديلات', 'All models'],
    'strip.text': ['', ''],
    'sel.h': ['اختار عربيتك', 'Choose your car'],
    'sel.go': ['اعرض الكيت', 'Show the kit'],
    'sel.brand': ['الماركة', 'Make'],
    'sel.model': ['الموديل', 'Model'],
    'grid.promise': ['', ''],
    'models.subStale': ['', 'The showcase counts are being updated. Pick the make and year, or type your car - and if it is not here, ask us about it.'],
    'models.sub': ['', ''],
    'pick.title': ['اختار عربيتك', 'Choose your car'],
    'pick.model': ['الموديل', 'Model'],
    'pick.year': ['السنة', 'Year'],
    'pick.trim': ['الفئة', 'Trim'],
    'pick.ph': ['اكتب ماركة أو موديل…', 'Type a make or model...'],
    'pick.anyYear': ['كل السنين', 'All years'],
    'pick.anyTrim': ['كل الفئات', 'All trims'],
    'pick.go': ['اعرض الكيت', 'Show the kit'],
    'models.view': ['شكل العرض', 'View'],
    'models.viewGrid': ['شبكة', 'Grid'],
    'models.viewList': ['قائمة', 'List'],
    'models.sort': ['', ''],
    'models.sortNew': ['الأحدث', 'Newest'],
    'models.sortAz': ['أبجدي', 'A to Z'],
    'nav.lang': ['اللغة', 'Language'],
    'models.brand': ['', ''],
    'models.allBrands': ['كل الماركات', 'All makes'],
    'models.year': ['', ''],
    'models.doc': ['', ''],
    'models.unc': ['', ''],
    'models.uncNote': ['', 'These models are listed, but we have no kit on record for them. Ask us on WhatsApp - the answer comes from us, not from the page.'],
    'models.docNote': ['', 'Every model here has a kit on record with its pieces. Where we have drawn it, the card shows it; where we have not, ask us on WhatsApp.'],
    'models.more': ['', ''],
    'models.none': ['', ''],
    'models.allYears': ['كل السنين', 'All years'],
    'tile.noPhoto': ['الصورة جاية', 'Photo coming'],
    'tile.noPhoto.hint': ['', 'Interior photos are being shot model by model'],
    'model.yearPick': ['سنة عربيتك', 'Your car\u2019s model year'],
    'model.yearPick.hint': ['', 'Pick the model year so the kit comes out the right size.'],
    'model.yearUnc': ['السنين دي لسه مش موثقة للموديل ده. الكيت اللي تحت هو كيت الموديل وجاهز يتركب. اللي بيتأكد معاك هو سنتك، ولو عايز نتأكد منها قبل التركيب كلمنا على واتساب.',
      'These years are not documented for this model yet. The kit below is the model kit, ready to fit. What we confirm with you is your year - message us on WhatsApp if you want it confirmed before fitting.'],
    'model.yearDoc': ['سنة {y} موثقة للموديل ده.', '{y} is documented for this model.'],
    'model.yearStdOnly': ['سنة {y} موثقة للموديل، بس الكيت اللي تحت هو القياسي بتاع الموديل، ومش مقصوص على السنة دي بالتحديد. ابعتلنا صورة الشاشة والكونسول على واتساب وهنأكدلك قطع سنتك.', 'Model year {y} is documented for this car, but the kit below is the standard one for the model, not cut for this year specifically. Send us a photo of the screen and console on WhatsApp and we will confirm your year\u2019s pieces.'],
    'askKit': ['الكيت محتاج تأكيد', 'kit needs confirming'],
    'model.yearPick.none': ['اختار السنة', 'Pick the year'],
    'year.doc': ['', ''],
    'year.unc': ['', ''],
    'model.trim': ['الفئة', 'Trim'],
    'model.trim.lab': ['', ''],
    'model.trim.hint': ['', ''],
    'model.trim.none': ['', ''],
    'model.trim.other': ['', ''],
    'model.trim.other.tag': ['', ''],
    'model.trim.other.ph': ['', ''],
    'model.trim.other.note': ['', ''],
    'trim.doc': ['', ''],
    'trim.unc': ['', ''],
    'order.s.trim': ['الفئة', 'Trim'],
    'order.need': ['', ''],
    'order.need.short': ['', ''],
    'pick.h': ['القطع اللي محتاجها', 'The pieces you need'],
    'pick.hint': ['علّم على القطع اللي عايزها. العدد بيتحسب لوحده، والرسم فوق بيوريك مكان كل قطعة في عربيتك.', 'Tick the pieces you want. The count follows, and the drawing shows where each piece sits in your car.'],
    'pick.count': ['مختار {n} قطعة', '{n} pieces picked'],
    'pick.none': ['مفيش قطع مختارة', 'No pieces picked'],
    'pick.all': ['اختار الطقم كامل', 'Pick the full set'],
    'piece.unc': ['', ''],
    'piece.trim': ['', ''],
    'kit.trimNote': ['',
      'Pieces vary by trim, so the card shows only the pieces every trim gets. Pick your trim and we confirm its pieces on WhatsApp.'],
    'filter.year': ['', ''],
    'filter.all': ['\u0627\u0644\u0643\u0644', 'All'],
    'pieces.h2': ['القطع', 'The pieces'],
    'pieces.p': ['', ''],
    'diagram.cap': ['', ''],
    'piece.ph': ['', ''],
    'piece.material': ['', ''],
    'brands.h2': ['اختار عربيتك', 'Choose your car'],
    'brands.p': ['دور على ماركة عربيتك، وبعدها هتلاقي الموديلات والسنين اللي بنجهزلها الكيتات.', 'Find your car\'s make, and you will find the models and years we make kits for.'],
    'search.ph': ['اكتب ماركة أو موديل', 'Type a make or model'],
    'how.h2': ['', ''],
    'how.s1.t': ['', ''],
    'how.s1.d': ['', ''],
    'how.s2.t': ['', ''],
    'how.s2.d': ['', ''],
    'how.s3.t': ['', ''],
    'how.s3.d': ['', ''],
    'contact.h2': ['تواصل معانا', 'Contact us'],
    'contact.p': ['الأسعار بتتقال على واتساب أو التليفون، لأنها بتختلف حسب العربية والكيت.', 'Prices are given on WhatsApp or by phone, because they differ by car and by kit.'],
    'foot.tag': ['', ''],
    'count.models': ['موديل', 'models'],
    'count.models1': ['موديل', 'model'],
    'count.parts1': ['قطعة', 'piece'],
    'count.kits1': ['قطعة', 'piece'],
    'count.parts': ['قطعة', 'pieces'],
    'count.kits': ['قطعة', 'pieces'],
    'crumb.home': ['الرئيسية', 'Home'],
    'crumb.brands': ['الماركات', 'Brands'],
    'brand.subStale': ['', 'The showcase counts are being updated.'],
    'brand.sub': ['', ''],
    'brand.modelSearch': ['دور على موديل في {b}', 'Search models in {b}'],
    'model.year': ['', ''],
    'model.year.hint': ['', ''],
    'model.kit': ['', ''],
    'model.kit.hint': ['', ''],
    'model.variant': ['', ''],
    'model.variant.hint': ['', ''],
    'variant.std': ['', ''],
    'variant.unverified': ['', ''],
    'variant.verified': ['', ''],
    'model.types': ['', ''],
    'model.types.hint': ['', ''],

    'model.variant.pending': ['', ''],

    'order.h': ['', ''],
    'order.sub': ['', ''],
    'order.s.year': ['السنة', 'Year'],
    'order.s.kits': ['القطع', 'Pieces'],
    'order.s.none': ['', ''],
    'order.note': ['', ''],
    'order.pickFirst': ['اختار الكيت الأول', 'Pick a kit first'],
    'contact.wa.sub': ['\u0648\u0627\u062a\u0633\u0627\u0628', 'WhatsApp'],
    'contact.call.sub': ['\u0627\u062a\u0635\u0627\u0644', 'Call'],
    'contact.fb.sub': ['\u0641\u064a\u0633\u0628\u0648\u0643', 'Facebook'],
    'contact.ig.sub': ['انستجرام', 'Instagram'],
    'contact.tt.sub': ['تيك توك', 'TikTok'],
    'see.also': ['شوف كمان:', 'See also:'],
    'nav.catalog': ['الكتالوج', 'Catalogue'],
    'guide.protection': ['إيه اللي الكيت بيحميه', 'What the kit protects'],
    'guide.whichKit': ['إزاي تعرف كيت عربيتك', "How to find your car's kit"],
    'garage.save': ['احفظ العربية في الجراج', 'Save this car to the garage'],
    'foot.fbLink': ['افتح صفحتنا', 'Open our page'],
    'contact.addr': ['العنوان', 'Address'],
    'contact.map': ['', ''],
    'contact.plus': ['', ''],
    'askYear': ['السنين: اسألنا', 'Years: ask us'],
    'ask.cta': ['اسألنا عنه', 'Ask us'],
    'ask.line': ['', ''],
    'ask.wa': ['', ''],
    'ask.years': ['', ''],
    'ask.back': ['', ''],
    'ask.more': ['', ''],
    'ask.artcap': ['', ''],
    'ask.spec': ['', ''],
    'ask.nophoto': ['', ''],
    'brands.showAll': ['', 'Show all {n} makes'],
    'noResults': ['\u0645\u0641\u064a\u0634 \u0646\u062a\u0627\u0626\u062c', 'No results'],
    'notFound': ['', 'This page does not exist.'],
    'wa.hi': ['', ''],
    'wa.for': ['لعربية', 'for'],
    'foot.shop': ['تسوّق', 'Shop'],
    'foot.guideKit': ['إيه اللي الكيت بيحميه', 'What the kit protects'],
    'foot.guideFit': ['إزاي تعرف كيت عربيتك', 'Find the kit for your car'],
    'foot.about': ['من نحن', 'About us'],
    'foot.privacy': ['سياسة الخصوصية', 'Privacy policy'],
    'foot.terms': ['الشروط والأحكام', 'Terms & conditions'],
    'work.h1': ['شغلنا — إن شيلد', 'Our work | InShield'],
    'work.p': ['صور من شغل إن شيلد: كيتات حماية داخلية على عربيات حقيقية.', "Photos of InShield's work: interior protection kits on real cars."],
    'work.allModels': ['كل الموديلات', 'All models'],
    'work.allMakes': ['كل الماركات', 'All makes'],
    'credits.sub': ['الصور اللي جاية من ويكيميديا، بأسماء أصحابها والترخيص بتاعها.', 'Photos from Wikimedia, with the photographers named and the licence stated.'],
    "guide.protect.h1": ["إيه اللي الكيت بيحميه في عربيتك؟", "What the kit protects in your car"],
    "guide.protect.p1": ["أول حاجة بتتخربش في العربية مش بابها. الشاشة. وبعدها العدّاد. وبعدهم الكونسول اللامع اللي بينوّر من أول يوم.", "The first thing that gets scratched in a car is not the door. It is the screen. Then the instrument cluster. Then the glossy console that catches the light from day one."],
    "guide.protect.p2": ["والخدوش دي مش بتيجي من حاجة كبيرة. بتيجي من منديل ورق بتشيل بيه التراب، ومن خاتم، ومن مفتاح اترمى على الكونسول، ومن شمس القاهرة اللي قاعدة على العدادات طول النهار.", "And those scratches do not come from anything dramatic. They come from a tissue you wipe the dust off with, from a ring, from keys thrown down on the console, and from the Cairo sun sitting on the dashboard all day."],
    "guide.protect.h2parts": ["الأجزاء اللي بنحميها", "The parts we protect"],
    "guide.protect.p3a": ["الكيت مش قطعة واحدة. الكيت قطع مقصوصة، كل واحدة على جزء. الفيلم بيركب على الشاشات والعدادات والبيانو بلاك، وباقي القطع بتختلف من موديل لموديل — صفحة موديلك في", "The kit is not one piece. It is a set of pre-cut pieces, one for each part. The film goes on the screens, the instrument cluster and the piano black, and the rest of the pieces differ from model to model. Your model's page in the"],
    "guide.protect.p3link": ["الكتالوج", "catalogue"],
    "guide.protect.p3b": ["بتقولك القطع اللي بتتركب على عربيتك بالظبط.", "tells you exactly which pieces go on your car."],
    "guide.protect.h2film": ["الفيلم إيه بالظبط", "What the film actually is"],
    "guide.protect.p4a": ["TPU شفاف، بمعالجة ذاتية للخدوش السطحية: الخدش الخفيف بيرجع يختفي مع الوقت والحرارة. ومقصوص على الموديل والسنة، مش متر بيتقص عندك بالسكين. تفاصيل", "Clear TPU with self-healing against surface scratches: a light scratch closes up again with time and heat. It is cut to the model and the year, not a metre of film trimmed with a knife at your door. Full details of the"],
    "guide.protect.p4link": ["الفيلم هنا", "film"],
    "guide.protect.p4b": [".", "are here."],
    "guide.protect.h2not": ["واللي هو مش بيعمله", "And what it does not do"],
    "guide.protect.li1": ["مش حماية خارجية للدهان. ده شغل تاني خالص.", "It is not exterior paint protection. That is a different job entirely."],
    "guide.protect.li2": ["مش سكرينة موبايل. الفيلم ده على أجزاء الكابينة، وسمكه وتركيبه مختلفين.", "It is not a phone screen protector. This film goes on the cabin parts, and both its thickness and its fitting are different."],
    "guide.protect.li3": ["مش بيغيّر شكل الصالون: شفاف، من غير لمعة زيادة ومن غير حواف باينة.", "It does not change how the interior looks: clear, with no extra gloss and no visible edges."],
    "guide.protect.h2fit": ["بيركب إزاي", "How it is fitted"],
    "guide.protect.p5": ["بيوصلك مقصوص وجاهز يتركب. بنركب قدام بيتك، وبنشحن لكل محافظات مصر، والضمان 5 سنين.", "It arrives cut and ready to fit. We fit it at your door, we ship to every governorate in Egypt, and the warranty is five years."],
    "guide.protect.h2next": ["الخطوة اللي بعدها", "The next step"],
    "guide.protect.p6a": ["اختار ماركة عربيتك من", "Pick your car's make in the"],
    "guide.protect.p6b": ["وشوف القطع اللي بتتركب على موديلك بالظبط. ولو موديلك مش موجود، ابعتلنا على واتساب وإحنا نقولك.", "and see exactly which pieces go on your model. If your model is not there, message us on WhatsApp and we will tell you."],
    "guide.fit.h1": ["إزاي تعرف الكيت اللي على مقاس عربيتك؟", "How to find the kit that fits your car"],
    "guide.fit.p1": ["أربع حاجات بتحدد الكيت: الماركة، والموديل، والسنة، والفئة. تلاتة منهم سهلة، والرابعة هي اللي بتوقف الناس عندنا على واتساب.", "Four things decide the kit: the make, the model, the year and the trim. Three of them are easy. The fourth is the one that stops people halfway and sends them to us on WhatsApp."],
    "guide.fit.h2make": ["الماركة والموديل", "Make and model"],
    "guide.fit.p2": ["كل ماركة ليها كيتات لوحدها، وكل موديل ليه قطعه. BMW X3 مش زي BMW 4 Series، ولا الشاشة ولا الكونسول. عشان كده الكتالوج ماشي بالماركة الأول، وبعدين الموديل.", "Every make has its own kits, and every model has its own pieces. A BMW X3 is not a BMW 4 Series, neither the screen nor the console. That is why the catalogue goes by make first, then model."],
    "guide.fit.h2year": ["السنة", "Year"],
    "guide.fit.p3": ["نفس الموديل بيتغيّر من سنة لسنة، وأحياناً التغيير في الشاشة نفسها أو في الكونسول. عشان كده كل كيت في الكتالوج مكتوب عليه سنينه، زي 2026-2027، ومش بنعمم.", "The same model changes from year to year, and sometimes the change is in the screen itself or in the console. That is why every kit in the catalogue carries its own years, like 2026-2027, and we do not generalise."],
    "guide.fit.h2trim": ["الفئة", "Trim"],
    "guide.fit.p4": ["الفئة هي نسخة العربية. BMW X3 عندنا فيها 20 - xLine و30 xDrive. الفئات ممكن تختلف في الشاشة أو الكونسول، عشان كده بنكتب الفئات على صفحة الموديل. لو فئتك مش مكتوبة، مش معناها إن مفيش كيت، معناها إننا محتاجين نتأكد منك.", "The trim is the version of the car. Our BMW X3 comes in 20 - xLine and 30 xDrive. Trims can differ in the screen or the console, so we list them on the model page. If your trim is not listed, that does not mean there is no kit. It means we need to check it with you."],
    "guide.fit.h2minute": ["إزاي تتأكد في دقيقة", "How to be sure in a minute"],
    "guide.fit.li1a": ["افتح صفحة ماركتك من", "Open your make's page in the"],
    "guide.fit.li2": ["اختار الموديل والسنة.", "Choose the model and the year."],
    "guide.fit.li3": ["بص على قطع الكيت اللي ظاهرة، وقارنها باللي في عربيتك.", "Look at the kit pieces shown and compare them with what is in your car."],
    "guide.fit.li4": ["لو الشاشة أو الكونسول مختلفين، ابعتلنا صورة قبل ما تطلب.", "If the screen or the console looks different, send us a photo before you order."],
    "guide.fit.h2missing": ["لو موديلك مش موجود", "If your model is not there"],
    "guide.fit.p5": ["الكتالوج فيه 677 موديل لـ84 ماركة، من 2013 لـ2027، ولسه بيكبر. لو عربيتك مش موجودة، فيه حلين: تسألنا ونقولك لو الكيت متاح، أو «تفصيل كيت» لو محتاج مقاس مخصوص.", "The catalogue holds 677 models across 84 makes, from 2013 to 2027, and it keeps growing. If your car is not in it, there are two ways: ask us and we will tell you whether the kit is available, or ask for a custom-cut kit if you need a one-off size."],
    "guide.fit.h2send": ["إيه اللي تبعته على واتساب", "What to send us on WhatsApp"],
    "guide.fit.p6": ["صورة للصالون من قدام، وصورة للشاشة وهي شغالة، واسم الفئة من الرخصة أو من كتالوج العربية. بالصورتين دول بنعرف الكيت من غير ما تتحرك.", "A photo of the interior from the front, a photo of the screen switched on, and the trim name from the licence or the car's brochure. With those two photos we can identify the kit without you going anywhere."],
    "about.h1": ["إحنا مين", "Who we are"],
    "about.p1": ["إن شيلد بتعمل حاجة واحدة: فيلم حماية داخلي للعربيات، مقصوص على مقاس الموديل بالظبط.", "InShield does one thing: interior protection film for cars, cut to the exact size of the model."],
    "about.p2": ["بنحمي الأجزاء اللي بتتخربش الأول — الشاشة، والعدادات، والبيانو بلاك — من غير ما نغيّر شكل الصالون.", "We protect the parts that get scratched first: the screen, the instrument cluster and the piano black. All without changing how the interior looks."],
    "about.p3": ["بنشتغل على كل ماركة. الكتالوج فيه 677 موديل لـ84 ماركة، من 2013 لـ2027، وبيزيد كل شوية.", "We work on every make. The catalogue holds 677 models across 84 makes, from 2013 to 2027, and it grows all the time."],
    "about.p4": ["الفيلم TPU شفاف بمعالجة ذاتية للخدوش السطحية، وضمانه 5 سنين.", "The film is clear TPU with self-healing against surface scratches, and it carries a five-year warranty."],
    "about.p5": ["الكيت بيوصلك مقصوص وجاهز يتركب. بنركب قدام بيتك، وبنشحن لكل محافظات مصر.", "The kit arrives cut and ready to fit. We fit it at your door, and we ship to every governorate in Egypt."],
    "about.p6": ["مفيش أسعار على الموقع: اختار الكيت اللي محتاجه وابعتلنا على واتساب، وبنرد عليك بالسعر.", "There are no prices on the site: pick the kit you need and send it to us on WhatsApp, and we reply with the price."],
    "about.p7": ["تليفون: 01147020100 — وكل لينكات التواصل في آخر الصفحة.", "Phone: 01147020100. Every contact link is at the bottom of the page."],
    "privacy.h1": ["سياسة الخصوصية", "Privacy policy"],
    "privacy.p1": ["إحنا مش بنطلب منك تسجّل ولا تعمل حساب عشان تشوف الموقع. بتفتح، بتشوف، وبتمشي.", "We do not ask you to sign up or create an account to look at the site. You open it, you look, you leave."],
    "privacy.h2count": ["إيه اللي بنعدّه", "What we count"],
    "privacy.p2": ["بنعدّ فتح الصفحات: الماركة، والموديل، واليوم. مفيش اسم، ومفيش رقم تليفون، ومفيش إيميل، ومش بنحتفظ بعنوان IP.", "We count page opens: the make, the model and the day. No name, no phone number, no email, and we do not keep your IP address."],
    "privacy.h2cookies": ["الكوكيز", "Cookies"],
    "privacy.p3": ["الموقع مش بيحط كوكيز للزائر. الكوكي الوحيد في الموقع بتاع دخول لوحة الإدارة، ومش بيوصلك.", "The site sets no cookies for visitors. The only cookie on the site is the one for signing in to the admin panel, and it never reaches you."],
    "privacy.h2device": ["اللي بيتخزن على جهازك", "What is stored on your device"],
    "privacy.p4": ["تفضيلين وبس: اللغة، وشكل العرض (قائمة أو شبكة). دول على جهازك إنت، وبيتشالوا لو مسحت بيانات المتصفح.", "Two preferences only: the language, and how the list is shown (list or grid). They stay on your device, and they are cleared if you clear your browser data."],
    "privacy.h2host": ["الاستضافة والتحليلات", "Hosting and analytics"],
    "privacy.p5": ["الموقع مستضاف على Cloudflare وبيستخدم Cloudflare Web Analytics. زي أي استضافة، Cloudflare بتشوف الطلبات اللي بتوصل للموقع عشان توصّله. التحليلات دي مش بتعمل بروفايل ليك ولا بتتبعك في مواقع تانية، ومفيش إعلانات ولا بيكسلات تتبع على الموقع.", "The site is hosted on Cloudflare and uses Cloudflare Web Analytics. Like any host, Cloudflare sees the requests that reach the site in order to deliver them. These analytics do not build a profile of you and do not follow you to other sites, and there are no ads or tracking pixels on the site."],
    "privacy.h2wa": ["واتساب", "WhatsApp"],
    "privacy.p6": ["لما تكلمنا على واتساب، الكلام ده على واتساب، وسياسة الخصوصية بتاعتهم هي اللي بتنطبق عليه.", "When you talk to us on WhatsApp, that conversation is on WhatsApp, and their privacy policy is the one that applies to it."],
    "privacy.h2booking": ["لما تحجز أو نركّب كيت", "When you book, or we fit a kit"],
    "privacy.p7": ["لما تحجز أو نركّب كيت — بنكتب اسمك، ورقم تليفونك، ورقم العربية، والقطع اللي اتركبت. وبنحتفظ بيهم عندنا للضمان.", "When you book, or we fit a kit, we write down your name, your phone number, your car plate and the pieces that were fitted. We keep them for the warranty."],
    "privacy.h2question": ["لو عندك سؤال", "If you have a question"],
    "privacy.p8": ["كلمنا على واتساب، وإحنا نجاوبك.", "Message us on WhatsApp and we will answer."],
    "terms.h1": ["الشروط والأحكام", "Terms & conditions"],
    "terms.p1": ["دي شروط التعامل مع إن شيلد: الضمان، والشحن، والأسعار.", "These are the terms you deal with InShield on: the warranty, shipping and prices."],
    "terms.h2warranty": ["الضمان", "Warranty"],
    "terms.p2": ["الضمان خمس سنين، وبيغطي عيب في التركيب أو عيب في الخامة. والقطع التالفة بتتغير، واللي بتدفعه رسوم التركيب.", "The warranty runs for five years and covers a fault in the fitting or a fault in the material. Damaged pieces are replaced, and the fitting fee is the only thing you pay."],
    "terms.h2shipping": ["الشحن", "Shipping"],
    "terms.p3": ["بنشحن لكل محافظات مصر. بنشحن أول ما الطلب يتأكد، وميعاد الوصول بنأكده معاك على واتساب.", "We ship to every governorate in Egypt. We ship as soon as the order is confirmed, and we confirm the arrival date with you on WhatsApp."],
    "terms.h2prices": ["الأسعار", "Prices"],
    "terms.p4": ["مفيش أسعار على الموقع. اختار الكيت اللي محتاجه وابعتلنا على واتساب، وبنرد عليك بالسعر.", "There are no prices on the site. Pick the kit you need and send it to us on WhatsApp, and we reply with the price."],
    "terms.p5": ["لو عندك سؤال في أي بند من دول، كلمنا على واتساب قبل ما تطلب.", "If you have a question about any of these, message us on WhatsApp before you order."],
    "guide.linkElectric": ["العربيات الكهربائية", "Electric cars"],
    "guide.linkWork": ["شغلنا", "Our work"],
    "guide.link2026": ["موديلات 2026", "2026 models"],
    'foot.contact': ['تواصل', 'Contact'],
    'foot.call': ['', ''],
    'foot.wa': ['واتساب', 'WhatsApp'],
    'foot.fb': ['فيسبوك', 'Facebook'],
    'foot.admin': ['دخول الإدارة', 'Admin sign-in'],
    'foot.loc': ['اللوكيشن', 'Location'],
    'foot.locLink': ['افتح على الخريطة', 'Open in Maps'],
    'foot.catalogue': ['الكتالوج', 'Catalogue'],
    'foot.search': ['ابحث عن عربيتك', 'Find your car'],
    'foot.faq': ['الأسئلة الشائعة', 'FAQ'],
    'foot.address': ['', ''],
    'faq.h': ['الأسئلة الشائعة', 'Frequently asked questions'],
    'فيه أسعار على الموقع؟': ['فيه أسعار على الموقع؟', 'Are there prices on the site?'],
    'مفيش. اختار الكيت اللي محتاجه وابعتلنا على واتساب، وبنرد عليك بالسعر.': ['مفيش. اختار الكيت اللي محتاجه وابعتلنا على واتساب، وبنرد عليك بالسعر.', 'There are none. Pick the kit you need and send it to us on WhatsApp, and we reply with the price.'],
    'الكيت بيجي جاهز ولا بيتركب عندكم؟': ['الكيت بيجي جاهز ولا بيتركب عندكم؟', 'Does the kit arrive ready to fit?'],
    'الكيت بيوصلك مقصوص على مقاس عربيتك وجاهز يتركب. بنشتغل بسيستم: كل قطعة بتتقص على الموديل.': ['الكيت بيوصلك مقصوص على مقاس عربيتك وجاهز يتركب. بنشتغل بسيستم: كل قطعة بتتقص على الموديل.', 'The kit arrives cut to your car\'s size and ready to fit. We work to a system: every piece is cut for the model.'],
    'بتشحنوا فين؟': ['بتشحنوا فين؟', 'Where do you ship?'],
    'بنشحن لكل محافظات مصر.': ['بنشحن لكل محافظات مصر.', 'We ship to every governorate in Egypt.'],
    'الماتريال إيه؟': ['الماتريال إيه؟', 'What is the material?'],
    'فيلم TPU شفاف بمعالجة ذاتية للخدوش السطحية، على الشاشات والعدادات والبيانو بلاك.': ['فيلم TPU شفاف بمعالجة ذاتية للخدوش السطحية، على الشاشات والعدادات والبيانو بلاك.', 'A clear TPU film with self-healing against surface scratches, on the screens, the instrument cluster and the piano black.'],
    'فيه ضمان؟': ['فيه ضمان؟', 'Is there a warranty?'],
    'ضمان 5 سنين.': ['ضمان 5 سنين.', 'Five-year warranty.'],
    'nav.work': ['سابقة الأعمال', 'Our work'],
    'work.h': ['سابقة الأعمال', 'Our work'],
    'work.p': ['', ''],
    'work.all': ['شوف كل الشغل', 'See all the work'],
    'work.empty': ['', ''],
    'work.open': ['شغّل الفيديو', 'Play the video'],
    'work.watchFb': ['', 'If the player does not load, watch it on Facebook'],
    'rv.h': ['', ''],
    'wa.kits': ['', ''],
    'wa.year': ['سنة', 'Year'],
    'close.line': ['خلي عربيتك بشكلها الجديد مع حماية الشاشات والعدادات والبيانو بلاك', 'Keep your car looking new, with protection for the screens, the instrument cluster and the piano black.'],
    'isr.h': ['تقييمات العملاء', 'Customer reviews'],
    'isr.sub': ['تقييمات <span class="isr-listing">Inshield protection</span> على خرائط Google.', 'Reviews of <span class="isr-listing">Inshield protection</span> on Google Maps.'],
    'isr.cta': ['شوف كل التقييمات على جوجل', 'See all reviews on Google'],
    'isr.count': ['تقييم على جوجل', 'reviews on Google'],
    'cred.h1': ['حقوق الصور', 'Image credits'],
    'cred.intro': ['الصور اللي على الموقع جاية من مصادر مختلفة، وده بيان بها.', 'The pictures on this site come from a number of sources, and this is the record of them.'],
    'cred.cabin.h': ['صور الكابينة', 'Cabin photos'],
    'cred.cabin.1': ['صور رسمية من المصنّعين ووكلائهم — ٢٥٢ صورة: صور مصنّعين رسمية من ألبومات Autohome (٨٨)، أودي (١٨)، BMW PressClub (١٥)، سبرا وكيل السعودية (٧)، كاديلاك الشرق الأوسط (٣)، لينك آند كو (٣)، جيتور (٣)، ستيلانتيس/بيجو (٣)، سيارات باي وكيل الإمارات (٣)، ومواقع مصنّعين ووكلاء تانية (١٠٠).', 'Official photographs from the manufacturers and their dealers — 252 photos: manufacturer studio images from Autohome albums (88), Audi (18), BMW PressClub (15), Sibra, the Saudi dealer (7), Cadillac Middle East (3), Lynk & Co (3), Jetour (3), Stellantis/Peugeot (3), Sayarat Bay, the UAE dealer (3), and other manufacturer and importer sites (100).'],
    'cred.cabin.2': ['صور من مواقع ومجلات سيارات — ١٢١ صورة: Autohome (٥٢)، كار واو (٥)، كار آند درايفر (٤)، أوتو بيلد (٤)، ZOL (٤)، زيج ويلز (٤)، موتور تريند (٤)، كوليسا (٤)، لارجوس (٣)، ميديا جنرال موتورز (٣)، وغيرها (٣٤).', 'Photographs from car sites and magazines — 121 photos: Autohome (52), Carwow (5), Car and Driver (4), Auto Bild (4), ZOL (4), Zigwheels (4), MotorTrend (4), Kolesa (4), L\'argus (3), GM Media (3), and others (34).'],
    'cred.cabin.3': ['صور من ويكيميديا كومنز — ١٨٦ صورة، منها <a href="https://creativecommons.org/licenses/by-sa/4.0/" target="_blank" rel="noopener noreferrer">CC BY-SA 4.0</a> (١٤٠)، وCC0 (١٤)، وCC BY 3.0 (١١)، وCC BY 4.0 (٨)، وCC BY 2.0 (٤)، وCC BY-SA 3.0 (٤)، وCC BY-SA 2.0 (٤)، وملكية عامة (١). أصحابها مذكورين في سجل الصور بتاعنا، ومنهم Tokumeigakarinoaoshima و Vauxford و User3204 و Ethan Llamas و Y.Leclercq و Aos.1905 و RL GNZLZ و M 93 و JustAnotherCarDesigner و CarsofGlasgow و Zoerides و Danjer و Trans-nyan.', 'Photographs from Wikimedia Commons — 186 photos, including <a href="https://creativecommons.org/licenses/by-sa/4.0/" target="_blank" rel="noopener noreferrer">CC BY-SA 4.0</a> (140), CC0 (14), CC BY 3.0 (11), CC BY 4.0 (8), CC BY 2.0 (4), CC BY-SA 3.0 (4), CC BY-SA 2.0 (4) and public domain (1). Their authors are recorded in our image log, among them Tokumeigakarinoaoshima, Vauxford, User3204, Ethan Llamas, Y.Leclercq, Aos.1905, RL GNZLZ, M 93, JustAnotherCarDesigner, CarsofGlasgow, Zoerides, Danjer and Trans-nyan.'],
    'cred.cabin.4': ['١٣٩ صورة مصدرها مش مسجل في السجل عندنا، ومش هنخمّن مصدرها. و٤ صور جاية من العميل نفسه. الباقي كله مصدره مكتوب في السجل — لو حابب تعرف مصدر صورة معينة، قولنا اسم العربية وهنقولك.', '139 photos have no source recorded in our log, and we will not guess one. 4 more were supplied by the client. Every other photo has its source written next to it in the log - if you want to know where a particular picture came from, tell us the car and we will tell you.'],
    'cred.draw.h': ['رسمة الكيت', 'The kit drawings'],
    'cred.draw.1': ['الرسمات اللي على صفحات العربيات شغل إن شيلد: بنرسمها على شيتات كيتات المورد Sphinx365 Egypt.', 'The drawings on the car pages are InShield’s own work: we draw them from the kit sheets of our supplier, Sphinx365 Egypt.'],
    'cred.draw.2': ['القطع والأرقام من شيت المورد زي ما هي، والرسم والتلوين والترتيب والتسميات شغل إن شيلد.', 'The pieces and their numbers are the supplier’s, exactly as they appear on the sheet. The drawing, the colouring, the layout and the labels are InShield’s.'],
    'cred.rev.h': ['تقييمات العملاء', 'Customer reviews'],
    'cred.rev.1': ['الآراء اللي على الموقع آراء عملاء حقيقيين على خرائط Google، منشورة زي ما كتبوها من غير تعديل ولا قص. بنعرض اللي منها فيه كلام مكتوب.', 'The reviews on this site are real customers’ reviews on Google Maps, printed as they wrote them, with no trimming or edits. We show the ones that came with words.'],
    'cred.mark.h': ['أسماء الماركات وشعاراتها', 'Brand names and logos'],
    'cred.mark.1': ['أسماء الماركات وشعاراتها ملك أصحابها، ومستعملة هنا للتعريف بالعربية اللي بنجهزلها الكيت بس.', 'Brand names and logos belong to their owners. They are used here only to identify the car a kit is made for.'],
    'cred.mark.2': ['مفيش بينا وبين أي ماركة علاقة رعاية أو اعتماد، ومفيش ماركة بتراجع أو بتقر الموقع ده.', 'No manufacturer sponsors or endorses us, and none of them reviews or approves this site.'],

    'rows.screen.h': ['الشاشة', 'The screen'],
    'rows.screen.p': ['مع إن شيلد يمكنك الحفاظ على شاشات اللمس والأسطح الداخلية لتبدو وكأنها جديدة وخالية من الخدوش ولا عيوب', 'With InShield you can keep the touch screens and the interior surfaces looking new, with no scratches and no defects.'],
    'rows.console.h': ['الكونسول الوسطى', 'The centre console'],
    'rows.console.p': ['بنعمل بروتكشن إن شيلد على حماية الكونسول وتحديد المناطق الأكثر احتكاكاً في سيارتك زي البيانو بلاك اللامع في الكونسول الوسطى لسيارتك', 'We apply InShield protection to the console and identify the areas with the most friction in your car, like the glossy piano black in your car\'s centre console.'],
    'rows.console.p2': ['مع إن شيلد احنا بنحافظ على الحماية الداخلية', 'With InShield, we keep the interior protected.'],
    'rows.doors.h': ['الأبواب', 'The doors'],
    'rows.doors.p': ['إن شيلد بتحمي أدوات التحكم الصغيرة في الأبواب زي مفاتيح النوافذ ومفاتيح تبديل المراية والبيانو بلاك اللي موجود في الأبواب', 'InShield protects the small controls in the doors, like the window switches, the mirror adjustment switches and the piano black in the doors.'],
    'feats.h': ['مميزات', 'Features'],
    'feats.i1': ['أحسن استجابة للمس', 'Better touch response'],
    'feats.i2': ['سهل التنظيف', 'Easy to clean'],
    'feats.i3': ['معالجة ذاتية ضد الخدوش', 'Self-healing against scratches'],
    'feats.i4': ['عالي الشفافية', 'High transparency'],
    'feats.i5': ['قابل للإزالة', 'Removable'],
    'feats.i6': ['مقاوم للاصفرار', 'Resistant to yellowing'],
    'feats.i7': ['بدون فقاعات', 'No bubbles'],
    'feats.i8': ['مقاوم للأشعة فوق البنفسجية', 'UV resistant'],
  };

  /* العربي هو لغة الموقع، والإنجليزي بيظهر تحته دايماً. مفيش تبديل. */
  /* مسار واحد للعلامة: لو الملف اتغيّر، بيتغيّر من هنا وبس */
  var MARK_SRC = '/assets/img/mark-192.png';
  /* اللغة بتتقرا من الكوكي الأول: الكوكي موجود في المستند من أول لحظة،
     والتخزين المحلي في المتصفحات البطيئة بيرجع فاضي في أول قراءة بعد فتح
     الصفحة، فالاختيار كان بيروح ويرجع عربي مع كل ريلود. */
  function cookieLang() {
    var m = ('; ' + document.cookie).match(/;\s*inshield_lang=(en|ar)(?:;|$)/);
    return m ? m[1] : '';
  }
  function storedLang() {
    try { var v = localStorage.getItem('inshield-lang'); return v === 'en' || v === 'ar' ? v : ''; }
    catch (e) { return ''; }
  }
  var LANG = (function () {
    var c = cookieLang();
    if (c) return c;
    var l = storedLang() === 'en' ? 'en' : 'ar';
    /* مصدر واحد للغة: لو الاختيار جاي من التخزين، الكوكي بتتكتب فورًا عشان
       صفحات السيرفر (about/credits/الضمان/الجراج) تقرا نفس اللغة. */
    try { document.cookie = 'inshield_lang=' + l + '; path=/; max-age=' + (365 * 24 * 3600) + '; samesite=lax'; } catch (e) {}
    return l;
  })();

  function t(key, vars) {
    var row = I18N[key];
    var s = row ? row[LANG === 'en' ? 1 : 0] : key;
    if (vars) {
      Object.keys(vars).forEach(function (k) {
        s = s.replace('{' + k + '}', vars[k]);
      });
    }
    return s;
  }

  function esc(s) {
    return String(s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }

  /* الأرقام الهندية في نص العميل بتتحوّل لاتيني وقت العرض، والملف بتاعه ما بيتلمسش:
     ٠١٢٣٤٥٦٧٨٩ و ۰۱۲۳۴۵۶۷۸۹ -> 0-9 */
  function foldDigits(s) {
    return String(s)
      .replace(/[\u0660-\u0669]/g, function (c) { return String(c.charCodeAt(0) - 0x0660); })
      .replace(/[\u06F0-\u06F9]/g, function (c) { return String(c.charCodeAt(0) - 0x06F0); });
  }
  function foldDeep(o) {
    if (typeof o === 'string') return foldDigits(o);
    if (Array.isArray(o)) { for (var i = 0; i < o.length; i++) o[i] = foldDeep(o[i]); return o; }
    if (o && typeof o === 'object') { Object.keys(o).forEach(function (k) { o[k] = foldDeep(o[k]); }); return o; }
    return o;
  }

  /* ---------------- الإنجليزي تحت العربي، في نفس المكان ----------------
     مفيش سويتش لغة: العربي هو الأساس، والإنجليزي سطر تحته أصغر وباهت.
     bi() بتاخد نص عادي (مش HTML) وبتعمل الاتنين. الأرقام في السطر الإنجليزي
     لاتينية عشان تتقرا صح، وفي العربي عربي-هندي. */
  function toLatin(s) {
    return String(s).replace(/[\u0660-\u0669]/g, function (d) {
      return String('\u0660\u0661\u0662\u0663\u0664\u0665\u0666\u0667\u0668\u0669'.indexOf(d));
    });
  }
  /* واجهة بلغة واحدة: اللي بيتكلم بيها العميل بس. السطر التاني بيفضل موجود
     في أسماء القطع (المتجر بيسميها بالعربي والإنجليزي)، مش في الواجهة. */
  function bi(ar, en) {
    var a = ar || en || '', e = en || ar || '';
    if (LANG === 'en') return '<span class="bi is-one"><span class="bi-en" dir="ltr">' + esc(toLatin(e)) + '</span></span>';
    return '<span class="bi is-one"><span class="bi-ar">' + esc(a) + '</span></span>';
  }

  /* الجدول ده بيحوّل أي نص عربي من I18N لسطر إنجليزي تحته، عشان كل
     الصفحات القديمة تبقى مزدوجة اللغة من غير ما نلمس كل سطر. */
  var BI_INDEX = {};
  function normBi(s) { return String(s).replace(/\s+/g, ' ').trim(); }
  function buildBiIndex() {
    BI_INDEX = {};
    Object.keys(I18N).forEach(function (k) {
      var r = I18N[k];
      if (!r || !r[0] || !r[1] || r[0] === r[1]) return;
      if (/[<{]/.test(r[0])) return;
      BI_INDEX[normBi(r[0])] = r[1];
    });
  }
  var BI_SKIP = { SCRIPT: 1, STYLE: 1, SVG: 1, TEXTAREA: 1, CODE: 1, OPTION: 1 };
  var biBusy = false;
  function bilingualize(root) {
    /* اتقفل: الواجهة بقت بلغة واحدة، واللي بيفضل مزدوج هو أسماء القطع */
    return;
    if (!root || root.nodeType !== 1) return;
    var walk = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, null);
    var hits = [], n;
    while ((n = walk.nextNode())) {
      var raw = n.nodeValue;
      if (!raw || !normBi(raw)) continue;
      var en = BI_INDEX[normBi(raw)];
      if (!en) continue;
      var bad = false;
      for (var el = n.parentNode; el && el.nodeType === 1; el = el.parentNode) {
        if (BI_SKIP[el.tagName] || el.hasAttribute('data-nobi') || (el.classList && el.classList.contains('bi'))) { bad = true; break; }
      }
      if (!bad) hits.push([n, en]);
    }
    hits.forEach(function (h) {
      var span = document.createElement('span');
      span.className = 'bi';
      var a = document.createElement('span'); a.className = 'bi-ar'; a.textContent = h[0].nodeValue;
      var e = document.createElement('span'); e.className = 'bi-en'; e.dir = 'ltr'; e.textContent = toLatin(h[1]);
      span.appendChild(a); span.appendChild(e);
      if (h[0].parentNode) h[0].parentNode.replaceChild(span, h[0]);
    });
  }
  var biFrame = null;
  function scheduleBi() {
    if (biFrame || biBusy) return;
    biFrame = (window.requestAnimationFrame || setTimeout)(function () {
      biFrame = null;
      if (biBusy) return;
      biBusy = true;
      try { bilingualize(document.body); } catch (e) {}
      biBusy = false;
    }, 16);
  }
  function watchBi() {
    if (!window.MutationObserver) return;
    var mo = new MutationObserver(function () { if (!biBusy) scheduleBi(); });
    mo.observe(document.body, { childList: true, characterData: true, subtree: true });
  }

  /* ---------------- contact links (all from config) ---------------- */
  function waNumber() { return (CONTACT.whatsapp || '').replace(/[^0-9]/g, ''); }
  function telHref() {
    var n = (CONTACT.phoneIntl || '').replace(/[^0-9+]/g, '');
    return n ? 'tel:' + n : '';
  }
  /* ---------------- سطر الطلب الواحد ----------------
     العربية بتتقرا من الصفحة اللي العميل واقف عليها، والمحافظة بتتحفظ للجلسة بس
     عشان تفضل منوّرة وهو بيتنقل بين الكيتات. مفيش عربية محفوظة ومستعادة. */
  /* المحافظات بتظهر بس لو العميل دخل من قسم الشحن.
     زرار الشحن بيولّع العلم، وزرار «اختار عربيتك» العادي بيطفيه. */
  var DELIVERY = false;
  try { DELIVERY = sessionStorage.getItem('inshield.delivery') === '1'; } catch (e) { DELIVERY = false; }
  function setDelivery(on) {
    DELIVERY = !!on;
    try {
      if (DELIVERY) sessionStorage.setItem('inshield.delivery', '1');
      else sessionStorage.removeItem('inshield.delivery');
    } catch (e) {}
  }

  var ORDER_GOV = null;
  try { ORDER_GOV = JSON.parse(sessionStorage.getItem('inshield.gov') || 'null'); } catch (e) { ORDER_GOV = null; }

  function govList() { return (CAT.shipping && CAT.shipping.governorates) || []; }

  /* طريقة الاستلام: شحن، وتركيب عند البيت. اتنين مستقلين، مش إجباريين،
     وكل واحد بيتفتح تحته اختيار محافظته. اللي مختار ومحافظته فاضية بنقول له. */
  function modeBlockHTML() {
    function one(key, labAr, labEn, govAr, govEn) {
      var K = key.charAt(0).toUpperCase() + key.slice(1);
      return '<div class="kp-mode-item">' +
        '<button type="button" class="kp-chip kp-mode-btn" data-mode="' + key + '" aria-pressed="false">' + bi(labAr, labEn) + '</button>' +
        '<div class="kp-gov" id="kpGovWrap' + K + '" hidden>' +
        '<span class="kp-gov-lab">' + bi(govAr, govEn) + '</span>' +
        '<div class="kp-gov-sel" data-mode-gov="' + key + '">' +
        '<button type="button" class="kp-gov-btn" aria-haspopup="listbox" aria-expanded="false">' +
        '<span class="kp-gov-val">' + bi('اختار المحافظة', 'Choose a governorate') + '</span>' +
        '<span class="kp-gov-arrow" aria-hidden="true">' + ICON.chev + '</span>' +
        '</button>' +
        '<ul class="kp-gov-list" role="listbox" hidden></ul>' +
        '</div></div></div>';
    }
    /* الحجز: نفس شكل التوجل، وتحته يوم ووقت. مدخلات المتصفح نفسها
       (type=date / type=time) عشان تشتغل على موبايل العميل من أول مرة. */
    var appt = '<div class="kp-mode-item">' +
      '<button type="button" class="kp-chip kp-mode-btn" data-mode="appt" aria-pressed="false">' + bi('حجز ميعاد', 'Book an appointment') + '</button>' +
      '<div class="kp-gov kp-appt" id="kpApptWrap" hidden>' +
      '<label class="kp-gov-lab" for="kpApptDay">' + bi('اليوم', 'Day') + '</label>' +
      '<input class="kp-appt-in" id="kpApptDay" type="date" />' +
      '<label class="kp-gov-lab" for="kpApptTime">' + bi('الوقت', 'Time') + '</label>' +
      '<input class="kp-appt-in" id="kpApptTime" type="time" />' +
      '</div></div>';
    return '<div class="kp-mode">' +
      one('ship', 'شحن', 'Shipping', 'محافظة الشحن', 'Shipping governorate') +
      one('install', 'تركيب عند البيت', 'Fitted at your place', 'محافظة التركيب', 'Fitting governorate') +
      appt +
      '<p class="kp-mode-warn" id="kpModeWarn" hidden></p>' +
      '</div>';
  }

  var modesOutsideBound = false;
  function bindModes(root, onChange) {
    var scope = root || document;
    function changed() { if (onChange) onChange(); }
    var MODES = {};
    try { MODES = JSON.parse(sessionStorage.getItem('inshield.modes') || '{}') || {}; } catch (e) { MODES = {}; }
    var keys = ['ship', 'install', 'appt'];
    function cap(k) { return k.charAt(0).toUpperCase() + k.slice(1); }
    function on(k) { return !!(MODES[k] && MODES[k].on); }
    function save() { try { sessionStorage.setItem('inshield.modes', JSON.stringify(MODES)); } catch (e) {} }
    function closeLists(except) {
      [].forEach.call(scope.querySelectorAll('.kp-gov-list'), function (l) {
        if (l !== except) {
          l.hidden = true;
          var b = l.parentNode.querySelector('.kp-gov-btn');
          if (b) b.setAttribute('aria-expanded', 'false');
        }
      });
    }
    if (!modesOutsideBound) {
      modesOutsideBound = true;
      document.addEventListener('click', function (e) {
        if (e.target.closest && e.target.closest('.kp-gov-sel')) return;
        [].forEach.call(document.querySelectorAll('.kp-gov-list'), function (l) {
          l.hidden = true;
          var b = l.parentNode.querySelector('.kp-gov-btn');
          if (b) b.setAttribute('aria-expanded', 'false');
        });
      });
    }
    keys.forEach(function (k) {
      var sel = scope.querySelector('.kp-gov-sel[data-mode-gov="' + k + '"]');
      if (!sel) return;
      var list = sel.querySelector('.kp-gov-list');
      /* التركيب المنزلي في القاهرة والجيزة بس: القايمة نفسها بتتضيّق،
         مش بنعرض محافظة ونرفضها بعدين. الشحن زي ما هو، كل المحافظات. */
      var govs = (k === 'install') ? govList().filter(function (g) {
        return g.ar === 'القاهرة' || g.ar === 'الجيزة';
      }) : govList();
      govs.forEach(function (g) {
        var li = document.createElement('li');
        li.className = 'kp-gov-opt';
        li.setAttribute('role', 'option');
        li.setAttribute('data-gov', g.ar);
        li.textContent = g.ar;
        list.appendChild(li);
      });
      sel.querySelector('.kp-gov-btn').addEventListener('click', function (e) {
        e.stopPropagation();
        var open = list.hidden;
        closeLists(null);
        list.hidden = !open;
        this.setAttribute('aria-expanded', open ? 'true' : 'false');
      });
      list.addEventListener('click', function (e) {
        var li = e.target.closest ? e.target.closest('.kp-gov-opt') : null;
        if (!li) return;
        e.stopPropagation();
        MODES[k] = MODES[k] || {};
        MODES[k].gov = li.getAttribute('data-gov');
        list.hidden = true;
        sel.querySelector('.kp-gov-btn').setAttribute('aria-expanded', 'false');
        save(); paint(); changed();
      });
    });
    var dayIn = scope.querySelector('#kpApptDay');
    var timeIn = scope.querySelector('#kpApptTime');
    if (dayIn) {
      /* مفيش يوم فات: الحد الأدنى هو تاريخ الجهاز نفسه */
      try {
        var d = new Date();
        var pad = function (n) { return (n < 10 ? '0' : '') + n; };
        dayIn.min = d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
      } catch (e) {}
      dayIn.value = (MODES.appt && MODES.appt.day) || '';
      dayIn.addEventListener('change', function () {
        MODES.appt = MODES.appt || {}; MODES.appt.day = dayIn.value; save(); paint(); changed();
      });
    }
    if (timeIn) {
      timeIn.value = (MODES.appt && MODES.appt.time) || '';
      timeIn.addEventListener('change', function () {
        MODES.appt = MODES.appt || {}; MODES.appt.time = timeIn.value; save(); paint(); changed();
      });
    }
    var wrap = scope.querySelector('.kp-mode');
    if (wrap) wrap.addEventListener('click', function (e) {
      var b = e.target.closest ? e.target.closest('.kp-mode-btn') : null;
      if (!b) return;
      e.preventDefault();
      var k = b.getAttribute('data-mode');
      MODES[k] = MODES[k] || {};
      MODES[k].on = !MODES[k].on;
      if (!MODES[k].on) closeLists(null);
      save(); paint(); changed();
    });
    function paint() {
      keys.forEach(function (k) {
        var b = scope.querySelector('.kp-mode-btn[data-mode="' + k + '"]');
        if (b) { b.classList.toggle('is-on', on(k)); b.setAttribute('aria-pressed', on(k) ? 'true' : 'false'); }
        var w = scope.querySelector(k === 'appt' ? '#kpApptWrap' : ('#kpGovWrap' + cap(k)));
        if (w) w.hidden = !on(k);
        if (k === 'appt') return;
        var sel = scope.querySelector('.kp-gov-sel[data-mode-gov="' + k + '"]');
        if (!sel) return;
        var v = (MODES[k] && MODES[k].gov) || '';
        var lab = sel.querySelector('.kp-gov-val');
        if (lab) {
          /* الوضع الإنجليزي بيعرض اسم المحافظة الإنجليزي زي شبكة الشحن نفسها. */
          var gEn = '';
          if (v && LANG === 'en') {
            var gl = (CAT.shipping && CAT.shipping.governorates) || [];
            for (var gi = 0; gi < gl.length; gi++) { if (gl[gi] && gl[gi].ar === v) { gEn = gl[gi].en || ''; break; } }
          }
          lab.innerHTML = v ? esc(gEn || v) : bi('اختار المحافظة', 'Choose a governorate');
        }
        sel.classList.toggle('has-val', !!v);
        [].forEach.call(sel.querySelectorAll('.kp-gov-opt'), function (li) {
          var isOn = li.getAttribute('data-gov') === v;
          li.classList.toggle('is-on', isOn);
          li.setAttribute('aria-selected', isOn ? 'true' : 'false');
        });
      });
      var missGov = keys.filter(function (k) { return k !== 'appt' && on(k) && !(MODES[k] && MODES[k].gov); });
      var apptMissing = on('appt') && (!(MODES.appt && MODES.appt.day) || !(MODES.appt && MODES.appt.time));
      var warn = scope.querySelector('#kpModeWarn');
      if (warn) {
        var msg = '';
        if (missGov.length) msg = LANG === 'en' ? 'Choose the governorate' : 'اختار المحافظة';
        else if (apptMissing) msg = LANG === 'en' ? 'Choose the day and the time' : 'اختار اليوم والوقت';
        warn.hidden = !msg;
        warn.textContent = msg;
      }
    }
    function lines() {
      var out = [];
      keys.forEach(function (k) {
        if (!on(k)) return;
        if (k === 'appt') {
          var dy = MODES.appt.day || '', tm = MODES.appt.time || '';
          var dparts = dy.split('-');
          var shown = dparts.length === 3 ? dparts[2] + '/' + dparts[1] + '/' + dparts[0] : dy;
          out.push('حجز ميعاد · ' + shown + (tm ? ' · ' + tm : ''));
          return;
        }
        var head = k === 'install' ? 'تركيب عند البيت' : 'شحن';
        var g = MODES[k].gov;
        out.push(g ? head + ' · ' + g : head);
      });
      return out;
    }
    function ready() {
      if (keys.some(function (k) { return k !== 'appt' && on(k) && !(MODES[k] && MODES[k].gov); })) return false;
      if (on('appt') && (!(MODES.appt && MODES.appt.day) || !(MODES.appt && MODES.appt.time))) return false;
      return true;
    }
    paint();
    return { paint: paint, lines: lines, ready: ready };
  }

  /* رسالة التفصيل: نفس شكل رسالة الكيت، والعنوان بيقول منين الطلب جاي. */
  function customMessage(car, pieces, kind) {
    var lines = ['السلام عليكم، عايز أفصّل كيت لعربيتي'];
    if (car) lines.push(car);
    if (pieces) lines.push(pieces);
    return lines.join('\n');
  }

  function emptyCustomHTML(msg) {
    /* حالة فاضية = جملة حالة واحدة. مفيش فورم ليه ليفل فاضي */
    return '<div class="sr-empty-wrap"><p class="sr-empty">' + esc(msg) + '</p></div>';
  }

  function setGov(ar) {
    var g = null;
    for (var i = 0; i < govList().length; i++) if (govList()[i].ar === ar) { g = govList()[i]; break; }
    ORDER_GOV = (g && ORDER_GOV && ORDER_GOV.ar === g.ar) ? null : g;   /* دوسة تانية بتطفي */
    try {
      if (ORDER_GOV) sessionStorage.setItem('inshield.gov', JSON.stringify(ORDER_GOV));
      else sessionStorage.removeItem('inshield.gov');
    } catch (e) {}
    paintGov();
  }

  function govButtons() {
    return '<div class="gov-chips">' + govList().map(function (g) {
      return '<button type="button" class="gov-chip" data-gov="' + esc(g.ar) + '" aria-pressed="false">' +
        esc(g.ar) + '</button>';
    }).join('') + '</div>';
  }

  function paintGov() {
    [].forEach.call(document.querySelectorAll('[data-gov]'), function (b) {
      var on = !!ORDER_GOV && b.getAttribute('data-gov') === ORDER_GOV.ar;
      b.classList.toggle('is-on', on);
      b.setAttribute('aria-pressed', on ? 'true' : 'false');
    });
    var sw = document.getElementById('shipWa');
    if (sw) {
      sw.setAttribute('data-wa-live', '1');
      var h = waHref(['السلام عليكم، عايز أعرف الشحن']
        .concat(ORDER_GOV ? [ORDER_GOV.ar] : []).join('\n'));
      if (h) sw.setAttribute('href', h);
    }
  }

  /* برّه المأزق: رسالة واتساب جاهزة بما الصفحة عارفاه (ماركة الفلتر + اللي اتكتب في البحث) */
  function escapeMessage(brandAr, q) {
    var lines = ['\u0627\u0644\u0633\u0644\u0627\u0645 \u0639\u0644\u064a\u0643\u0645\u060c \u0639\u0631\u0628\u064a\u062a\u064a \u0645\u0634 \u0645\u0648\u062c\u0648\u062f\u0629 \u0641\u064a \u0627\u0644\u0645\u0648\u0642\u0639 \u0648\u0639\u0627\u064a\u0632 \u0643\u064a\u062a'];
    if (brandAr) lines.push('\u0627\u0644\u0645\u0627\u0631\u0643\u0629: ' + brandAr);
    if (q) lines.push('\u0627\u0644\u0644\u064a \u062f\u0648\u0631\u062a \u0639\u0644\u064a\u0647: ' + q);
    lines.push('\u0627\u0644\u0645\u0648\u062f\u064a\u0644: ');
    lines.push('\u0627\u0644\u0633\u0646\u0629: ');
    return lines.join('\n');
  }

  function waHref(text) {
    var n = waNumber();
    if (!n) return '';
    return 'https://wa.me/' + n + (text ? '?text=' + encodeURIComponent(text) : '');
  }

  /* سطر الواتساب اللي بيجهز نفسه: بيقول الزائر كان واقف على أنهي صفحة،
     بكلامه هو مش بكلام محل. صفحة موديل = اسم العربية زي ما عنوان الصفحة
     بيكتبه بالحرف. ماركة = اسم الماركة بس. أي صفحة تانية = سطر عام،
     من غير ما نخترع عربية الزائر مطلبش عنها. مفيش سعر ومفيش وعد. */
  /* الفئة من العنوان نفسه: waPageLine بتتنادى قبل ما الحالة تتقرا، فـurlState
     لسه فاضي وقتها. */
  function trimFromUrl() {
    try {
      var src = (location.search || '') + '&' + ((location.hash || '').split('?')[1] || '');
      var m = src.match(/[?&]t=([^&]*)/);
      return m ? decodeURIComponent(m[1]) : '';
    } catch (e) { return ''; }
  }

  function waPageLine() {
    var parts = ((location.hash && location.hash.indexOf('#/') === 0) ? location.hash : hashForPath(location.pathname, location.search)).split('?')[0].replace(/^#\/?/, '').split('/').filter(Boolean);
    var brand = null, model = null;
    if (parts[0] === 'kit' && parts[1] && parts[2]) {
      brand = brandById[decodeURIComponent(parts[1])] || null;
      if (brand) {
        var id = decodeURIComponent(parts[2]);
        model = (brand.models || []).filter(function (x) { return x.id === id; })[0] || null;
      }
    } else if ((parts[0] === 'brand' || parts[0] === 'models') && parts[1]) {
      brand = brandById[decodeURIComponent(parts[1])] || null;
    } else if (parts[0] === 'search' && urlState && urlState.b) {
      brand = brandById[urlState.b] || null;
    }
    if (LANG === 'en') {
      /* على صفحة عربية: الرسالة بتاعة الكيت نفسها — العربية والسنة والقصد في
         سطرين، مش اسم الموديل لوحده. الزائر اللي بيدوس واتساب مش عايز يكتب
         السنة بنفسه، والسنة هي اللي بتحدد الكيت. */
      if (brand && model) return kitWaText(brand, model, true, trimFromUrl());
      if (brand) return 'Hello, I would like to see the ' + brand.name + ' kits';
      return 'Hello, I would like to know more about the protection kits';
    }
    if (brand && model) return kitWaText(brand, model, true, trimFromUrl());
    if (brand) return 'السلام عليكم، عايز أشوف كيتات ' + brand.ar;
    return 'السلام عليكم، عايز أعرف أكتر عن كيتات الحماية';
  }
  function fbHref() { return CONTACT.facebook || ''; }
  /* لينك اللوكيشن: اللينك اللي صاحب المحل بعته بنفسه وبس.
     مفيش بحث على الخريطة بالاسم، لأن ده تخمين بيوصل الناس مكان غلط. */
  function mapsHref() {
    return (CONTACT.mapsUrl || '').trim();
  }

  function addressText() {
    var a = CONTACT.address || {};
    return LANG === 'en' ? (a.en || a.ar || '') : (a.ar || a.en || '');
  }

  var currentWaText = null;

  function bindContactLinks(root) {
    paintGov();
    var scope = root || document;
    [].forEach.call(scope.querySelectorAll('[data-wa]'), function (el) {
      /* الأزرار اللي رسالتها بتتبني في الكود (اختيار القطع، الشحن بالمحافظة)
         بتفضل بإيدها، والسطر العام مابيمسهاش. */
      if (el.hasAttribute('data-wa-live')) return;
      var href = waHref(el.getAttribute('data-wa-text') || currentWaText || waPageLine());
      if (href) { el.setAttribute('href', href); el.setAttribute('target', '_blank'); }
      else { el.classList.add('is-off'); }
    });
    [].forEach.call(scope.querySelectorAll('[data-tel]'), function (el) {
      var href = telHref();
      if (href) el.setAttribute('href', href);
      else el.classList.add('is-off');
    });
    [].forEach.call(scope.querySelectorAll('[data-phone]'), function (el) {
      el.textContent = CONTACT.phoneDisplay || '';
    });
    [].forEach.call(scope.querySelectorAll('[data-fb-text]'), function (el) {
      el.textContent = String(CONTACT.facebook || '').replace(/^https?:\/\//, '').replace(/\/$/, '');
    });
    var locRow = document.getElementById('footLoc');
    if (locRow) {
      var mh = mapsHref();
      locRow.hidden = !mh;
      var la = locRow.querySelector('[data-maps]');
      if (la && mh) la.setAttribute('href', mh);
    }
    [].forEach.call(scope.querySelectorAll('[data-maps]'), function (el) {
      var href = mapsHref();
      if (href) { el.setAttribute('href', href); el.setAttribute('target', '_blank'); el.setAttribute('rel', 'noopener'); }
      else { el.classList.add('is-off'); }
    });
    [].forEach.call(scope.querySelectorAll('[data-fb]'), function (el) {
      var href = fbHref();
      if (href) { el.setAttribute('href', href); el.setAttribute('target', '_blank'); }
      else el.classList.add('is-off');
    });
  }

  /* ---------------- helpers ---------------- */
  var ICON = {
    wa: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2a10 10 0 0 0-8.6 15.1L2 22l5-1.3A10 10 0 1 0 12 2Zm0 18a8 8 0 0 1-4.1-1.1l-.3-.2-3 .8.8-2.9-.2-.3A8 8 0 1 1 12 20Zm4.5-5.9c-.2-.1-1.4-.7-1.6-.8-.2-.1-.4-.1-.5.1l-.7.9c-.1.2-.3.2-.5.1a6.5 6.5 0 0 1-3.2-2.8c-.1-.2 0-.4.1-.5l.5-.6c.1-.2.1-.3 0-.5l-.7-1.7c-.1-.3-.3-.3-.5-.3h-.5c-.2 0-.5.1-.7.4-.3.3-.9 1-.9 2.3s1 2.7 1.1 2.9c.1.2 1.9 3 4.7 4.1 2.3.9 2.8.8 3.3.7.5-.1 1.5-.6 1.7-1.2.2-.6.2-1.1.2-1.2-.1-.2-.3-.2-.5-.3Z"/></svg>',
    call: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6.6 10.8a15.1 15.1 0 0 0 6.6 6.6l2.2-2.2a1 1 0 0 1 1-.2 11.4 11.4 0 0 0 3.6.6 1 1 0 0 1 1 1V20a1 1 0 0 1-1 1A17 17 0 0 1 3 4a1 1 0 0 1 1-1h3.5a1 1 0 0 1 1 1 11.4 11.4 0 0 0 .6 3.6 1 1 0 0 1-.2 1Z"/></svg>',
    fb: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M13.5 22v-8h2.7l.4-3.2h-3.1V8.7c0-.9.2-1.5 1.6-1.5h1.6V4.3A21 21 0 0 0 14.4 4c-2.3 0-3.9 1.4-3.9 4v2.8H7.8V14h2.7v8Z"/></svg>',
    pin: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2a7 7 0 0 0-7 7c0 5 7 13 7 13s7-8 7-13a7 7 0 0 0-7-7Zm0 9.5A2.5 2.5 0 1 1 12 6.5a2.5 2.5 0 0 1 0 5Z"/></svg>',
    ig: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2.2c3.2 0 3.6 0 4.9.1 1.2.1 1.8.2 2.2.4.6.2 1 .5 1.4.9.4.4.7.8.9 1.4.2.4.4 1 .4 2.2.1 1.3.1 1.7.1 4.9s0 3.6-.1 4.9c-.1 1.2-.2 1.8-.4 2.2-.2.6-.5 1-.9 1.4-.4.4-.8.7-1.4.9-.4.2-1 .4-2.2.4-1.3.1-1.7.1-4.9.1s-3.6 0-4.9-.1c-1.2-.1-1.8-.2-2.2-.4-.6-.2-1-.5-1.4-.9-.4-.4-.7-.8-.9-1.4-.2-.4-.4-1-.4-2.2-.1-1.3-.1-1.7-.1-4.9s0-3.6.1-4.9c.1-1.2.2-1.8.4-2.2.2-.6.5-1 .9-1.4.4-.4.8-.7 1.4-.9.4-.2 1-.4 2.2-.4 1.3-.1 1.7-.1 4.8-.1Zm0 1.8c-3.1 0-3.5 0-4.8.1-1.1.1-1.5.2-1.8.3-.4.2-.7.3-1 .6-.3.3-.5.6-.6 1-.1.3-.3.7-.3 1.8-.1 1.3-.1 1.7-.1 4.8s0 3.5.1 4.8c.1 1.1.2 1.5.3 1.8.2.4.3.7.6 1 .3.3.6.5 1 .6.3.1.7.3 1.8.3 1.3.1 1.7.1 4.8.1s3.5 0 4.8-.1c1.1-.1 1.5-.2 1.8-.3.4-.2.7-.3 1-.6.3-.3.5-.6.6-1 .1-.3.3-.7.3-1.8.1-1.3.1-1.7.1-4.8s0-3.5-.1-4.8c-.1-1.1-.2-1.5-.3-1.8-.2-.4-.3-.7-.6-1-.3-.3-.6-.5-1-.6-.3-.1-.7-.3-1.8-.3-1.3-.1-1.7-.1-4.8-.1Zm0 3.1a4.9 4.9 0 1 1 0 9.8 4.9 4.9 0 0 1 0-9.8Zm0 8.1a3.2 3.2 0 1 0 0-6.4 3.2 3.2 0 0 0 0 6.4Zm6.2-8.3a1.15 1.15 0 1 1-2.3 0 1.15 1.15 0 0 1 2.3 0Z"/></svg>',
    tt: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M16.5 2h-2.6v12.4a2.4 2.4 0 1 1-1.8-2.3V9.4a5.1 5.1 0 1 0 4.4 5V8.7a6.6 6.6 0 0 0 3.8 1.2V7.3a4 4 0 0 1-3.8-4V2Z"/></svg>',
    chev: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 9.5 12 15l6-5.5" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg>'
  };

  /* اسم القطعة الإنجليزي المعتمد من جدول المفاتيح، والليمالوش مفتاح بيفضل بكلام المورد. */
  var CANON = {};
  function canonOf(ar) { return CANON[String(ar || '').replace(/\s+/g, ' ').trim()] || ''; }

  var brandById = {};
  var modelsFlat = [];
  var GROUPS = [];
  var pendingVariant = null;
  var groupById = {};
  /* الترتيب الأبجدي: Intl.Collator بالعربي، لأنه ترتيب الحروف اللي القارئ
     العربي بيعرفه. الترتيب بكود النقطة بيحط الحروف في ترتيب محدش بيقراه.
     المفتاح هو السطر اللي القارئ شايفه: العربي في الوضع العربي، اللاتيني في الإنجليزي. */
  var SORT_COLL = (function () {
    try { return new Intl.Collator('ar', { numeric: true, sensitivity: 'base' }); }
    catch (e) { return null; }
  })();
  function modelSortKey(b, m) {
    var brand = LANG === 'en' ? (b.name || '') : (b.ar || b.name || '');
    return (brand + ' ' + (m.name || '')).replace(/\s+/g, ' ').trim();
  }
  function sortModels(rows) {
    rows.sort(function (x, y) {
      var a = modelSortKey(x.b, x.m), c = modelSortKey(y.b, y.m);
      if (SORT_COLL) {
        var r = SORT_COLL.compare(a, c);
        if (r) return r;
      }
      return a < c ? -1 : (a > c ? 1 : 0);
    });
    return rows;
  }
  function buildIndex() {
    brandById = {};
    modelsFlat = [];
    GROUPS = CAT.groups || [];
    groupById = {};
    (CAT.brands || []).forEach(function (b) {
      brandById[b.id] = b;
      /* كل ماركة بترتب موديلاتها أبجدياً مرة واحدة، فكل قايمة في الموقع
         (شريط الاختيار، صفحة الماركة، صفحة الموديلات، نتائج البحث) بتطلع مرتبة */
      var sorted = sortModels(b.models.map(function (m) { return { b: b, m: m }; }));
      b.models = sorted.map(function (r) { return r.m; });
      sorted.forEach(function (r) { modelsFlat.push(r); });
    });
    GROUPS.forEach(function (k) { groupById[k.id] = k; });
  }

  /* عدد القطع بالعربي الصح: قطعة واحدة / قطعتين / 3 قطع / 13 قطعة */
  /* رقم كل قطعة على الرسم، بنفس ترتيب قائمة القطع */
  function slotNumbers(slots) {
    var all = (window.INSHIELD_DIAGRAM ? window.INSHIELD_DIAGRAM.slots : []).filter(function (s) {
      return s.eligible !== false;
    });
    var out = [];
    (slots || []).forEach(function (id) {
      for (var i = 0; i < all.length; i++) {
        if (all[i].id === id) { out.push(i + 1); return; }
      }
    });
    out.sort(function (a, b) { return a - b; });
    return out;
  }

  /* نظام أرقام واحد في اللغتين: لاتيني. رقم التليفون لازم يفضل لاتيني،
     فأي تحويل للأرقام العربية-الهندية بيعمل نظامين في نفس الصفحة.
     الأرقام اللي جاية جوه اقتباس (وصف صاحب الصورة) بتفضل زي ما هي. */
  function num(n) {
    return String(n);
  }
  function numsList(list) { return list.map(num).join('، '); }
  /* الأرقام المتتالية بتتكتب كمدى، لأن القايمة الطويلة بتلتف وتبان غلط.
     بنعدّد بس لما الأرقام تكون متقطعة، لأن ساعتها هي اللي بتنقل المعلومة. */
  function numsLabel(list) {
    var n = list.length;
    if (!n) return '';
    var sorted = list.slice().sort(function (x, y) { return x - y; });
    var contiguous = sorted.every(function (v, i) { return i === 0 || v === sorted[i - 1] + 1; });
    if (contiguous && n > 2) {
      return LANG === 'en'
        ? 'from ' + sorted[0] + ' to ' + sorted[n - 1]
        : 'من ' + num(sorted[0]) + ' لـ ' + num(sorted[n - 1]);
    }
    /* تصاعدي دايماً، بنفس ترتيب أرقام الرسم وترتيب الرسالة */
    return numsList(sorted);
  }

  /* عدد القطع اللي العميل بياخدها = عدد الأرقام المطبوعة على الرسم، مش عدد
     صفوف القايمة. صف واحد زي «6-9» أربع قطع، وعدّه كواحد بيوعد العميل بأقل
     من اللي في العلبة. */
  function pieceTotal(pieces) {
    var seen = {};
    (pieces || []).forEach(function (p) {
      String((p && p.n) || '').replace(/[\u2013\u2014]/g, '-').split(/[,\s]+/).forEach(function (part) {
        part = part.trim();
        if (!part) return;
        var m = /^(\d+)-(\d+)$/.exec(part);
        if (m) {
          var a = +m[1], b = +m[2];
          if (a > 0 && b >= a && b <= 99) { for (var i = a; i <= b; i++) seen[i] = 1; }
        } else if (/^\d+$/.test(part)) { seen[+part] = 1; }
      });
    });
    return Object.keys(seen).length;
  }

  function piecesCount(n) {
    if (LANG === 'en') return n + (n === 1 ? ' piece' : ' pieces');
    if (n === 1) return 'قطعة واحدة';
    if (n === 2) return 'قطعتين';
    if (n >= 3 && n <= 10) return num(n) + ' قطع';
    return num(n) + ' قطعة';
  }

  function groupName(k) { return LANG === 'en' ? (k.en || k.ar) : (k.ar || k.en); }
  function groupTag(k) { return LANG === 'en' ? (k.taglineEn || '') : (k.taglineAr || ''); }

  function isNarrow() {
    return (window.matchMedia ? window.matchMedia('(max-width:760px)').matches : window.innerWidth <= 760);
  }

  function diagram(model, activeSlots) {
    return (window.INSHIELD_DIAGRAM || { render: function () { return ''; } })
      .render(model || {}, { lang: LANG, active: activeSlots, compact: isNarrow() });
  }

  function diagramCard(model, activeSlots) {
    return (window.INSHIELD_DIAGRAM || { render: function () { return ''; } })
      .render(model || {}, { lang: LANG, active: activeSlots, plain: true, mark: true });
  }

  /* القطع المؤهلة: شاشة، عداد، زراير، بيانو بلاك. الباقي مش بيرسم ولا بيتباع. */
  function eligibleSlotIds() {
    return (window.INSHIELD_DIAGRAM ? window.INSHIELD_DIAGRAM.slots : [])
      .filter(function (s) { return s.eligible !== false; })
      .map(function (s) { return s.id; });
  }
  /* قطع الفئة: slots بتاعتها لو متسجلة، وإلا كل المؤهل للموديل */
  /* حالة القطعة على الموديل: مؤكدة / محتاجة تأكيد / مش في العربية.
     بتيجي من ملف الكيتات (pieceStates)، ولو مفيش بيانات بنرجع للقايمة القديمة. */
  function slotState(m, id) {
    var st = (m && m.pieceStates) || null;
    if (st && st[id]) return st[id];
    var miss = (m && m.missing) || [];
    /* مفيش كيت مسجل: القطعة موجودة كخريطة، بس مش مؤكدة للعربية دي */
    return miss.indexOf(id) === -1 ? 'unconfirmed' : 'absent';
  }

  function variantSlots(m, v) {
    if (!hasKit(m)) return [];
    var elig = eligibleSlotIds();
    if (v && v.slots && v.slots.length) {
      return v.slots.filter(function (id) { return elig.indexOf(id) !== -1; });
    }
    return elig.filter(function (id) { return slotState(m, id) !== 'absent'; });
  }
  function brandName(b) { return LANG === 'en' ? b.name : b.ar; }
  /* الواحد مش جمع: «1 موديل» و«1 model»، مش «1 models». */
  function countT(key, n) { return t(Number(n) === 1 ? key + '1' : key); }

  /* كل عربية بتتسمى بسطرين: العربي فوق واللاتيني تحته.
     العربي = اسم الماركة بالعربي + اسم الموديل زي ما هو في الشيت
     (مفيش اسم موديل عربي بيتألف). اللاتيني = الماركة والموديل بحروفهم. */
  function arLine(b, m) {
    return (((b && b.ar) || '') + ' ' + (m ? (m.nameAr || m.name) : '')).replace(/\s+/g, ' ').trim();
  }
  function latLine(b, m) {
    return (((b && b.name) || '') + ' ' + (m ? m.name : '')).replace(/\s+/g, ' ').trim();
  }
  function twoLine(b, m, cls) {
    var c = 'nm' + (cls ? ' ' + cls : '');
    if (LANG === 'en') return '<span class="' + c + '"><bdi dir="ltr">' + esc(latLine(b, m)) + '</bdi></span>';
    return '<span class="' + c + '"><span class="nm-ar">' + esc(arLine(b, m)) + '</span>' +
      '<span class="nm-lat" dir="ltr">' + esc(latLine(b, m)) + '</span></span>';
  }

  var WINDOW = (CAT.yearWindow && CAT.yearWindow.length === 2) ? CAT.yearWindow : [2020, 2027];

  function windowYears(m) {
    return allYears(m).filter(function (y) { return y >= WINDOW[0] && y <= WINDOW[1]; });
  }

  function openEndedLabel(m) {
    if (!(m && m.openEnded && m.openFrom)) return '';
    return LANG === 'en' ? (m.openFrom + ' and up')
      : ('\u0645\u0646 ' + num(m.openFrom) + ' \u0648\u0637\u0627\u0644\u0639');
  }

  function windowLabel(m) {
    var oe = openEndedLabel(m);
    if (oe) return oe;
    var ys = windowYears(m);
    if (!ys.length) return '';
    return rangesLabel(ys);
  }

  function rangesLabel(list) {
    var out = [];
    var start = list[0], prev = list[0];
    for (var i = 1; i < list.length; i++) {
      if (list[i] === prev + 1) { prev = list[i]; continue; }
      out.push([start, prev]); start = prev = list[i];
    }
    out.push([start, prev]);
    return out.map(function (r) { return r[0] === r[1] ? String(r[0]) : '\u2066' + r[0] + '–' + r[1] + '\u2069'; }).join(', ');
  }

  function coversYear(m, y) {
    return allYears(m).indexOf(y) !== -1;
  }

  /* سنة الموديل = اتحاد سنين كيتاته. النهارده بترجّع m.years زي ما هي،
     وبكرة لما اليونيفرس يوصل بيتغيّر هنا وبس. */
  function modelYearsOf(m) {
    if (m && m.years && m.years.length) return m.years;
    var out = [];
    ((m && m.kitRows) || []).forEach(function (r) {
      var a = parseInt(r && r.yf, 10), b = parseInt(r && r.yt, 10);
      if (!isNaN(a)) out.push([a, isNaN(b) ? (WINDOW[1] || a) : b]);
    });
    return out;
  }

  function yearsLabel(m) {
    var oe = openEndedLabel(m);
    if (oe) return oe;
    var ys = modelYearsOf(m);
    if (!ys.length) return '';
    return ys.map(function (r) {
      return r[0] === r[1] ? String(r[0]) : '\u2066' + r[0] + '–' + r[1] + '\u2069';
    }).join(', ');
  }

  function allYears(m) {
    var out = [];
    var ranges = modelYearsOf(m).slice();
    ((m && m.variants) || []).forEach(function (v) {
      (v.years || []).forEach(function (r) { if (Array.isArray(r)) ranges.push(r); });
    });
    ranges.forEach(function (r) {
      var a = Array.isArray(r) ? Number(r[0]) : Number(r);
      var b = Array.isArray(r) && r[1] ? Number(r[1]) : a;
      for (var y = a; y <= b; y++) if (out.indexOf(y) === -1) out.push(y);
    });
    out.sort(function (a, b) { return a - b; });
    return out;
  }

  /* أسماء البياعة فيها أخطاء إملائية، واسم الموديل على الصفحة هو اللي بيظهر
     للعميل. الجدول ده بيوحّد الطرفين قبل المطابقة بس، فالبحث بالاسمين يوصل
     لنفس العربية والعرض ما بيتغيرش. زوّد الزوج اللي يتلاقى، مفيش حالة خاصة. */
  var SPELL_SAME = [
    ['crozz', 'corzz']   /* Volkswagen: البيان بيقول crozz والاسم في المتجر corzz */
  ];
  function spellFix(t) {
    for (var i = 0; i < SPELL_SAME.length; i++) {
      var canon = SPELL_SAME[i][0];
      for (var j = 1; j < SPELL_SAME[i].length; j++) {
        if (t.indexOf(SPELL_SAME[i][j]) !== -1) t = t.split(SPELL_SAME[i][j]).join(canon);
      }
    }
    return t;
  }
  function norm(s) {
    return spellFix(foldDigits(s || '')
      .normalize('NFKC')
      .toLowerCase()
      .replace(/[أإآٱءؤئ]/g, 'ا')
      .replace(/\p{M}|\u0640/gu, '')
      .replace(/ى/g, 'ي')
      .replace(/ة/g, 'ه')
      .replace(/[^a-z0-9\u0621-\u063a\u0641-\u064a ]/g, ' ')
      .replace(/\s+/g, ' ')
      .trim());
  }
  /* كلمة واحدة أو أكتر، وكمان من غير مسافات: «id4» لازم توصل لـ«ID.4» */
  function textHit(hay, q) {
    if (!q) return true;
    var words = q.split(' ').filter(Boolean);
    if (words.every(function (w) { return hay.indexOf(w) !== -1; })) return true;
    var flatQ = q.replace(/ /g, '');
    return !!flatQ && hay.replace(/ /g, '').indexOf(flatQ) !== -1;
  }

  /* ---------------- home ---------------- */
  /* ================= آراء العملاء =================
     التقييم من ملف محلي (assets/data/reviews.json) مش من جوجل: مفيش Places API
     ولا حساب فوترة. طول ما مفيش تقييم بنقوله «كن أول من يقيّم»، وطول ما مفيش
     لينك الزرار بيقف مكانه مقفول بدل ما يودي على بحث جوجل. */
  var STAR_PATH = 'M12 2.6l2.9 5.9 6.5.9-4.7 4.6 1.1 6.5L12 17.4 6.2 20.5l1.1-6.5L2.6 9.4l6.5-.9z';

  function starsHTML(rating) {
    var out = '';
    for (var i = 0; i < 5; i++) {
      var f = Math.max(0, Math.min(1, (rating || 0) - i));
      var id = 'stargrad' + i;
      out += '<svg class="rv-star" viewBox="0 0 24 24" aria-hidden="true">' +
        '<defs><linearGradient id="' + id + '" x1="1" y1="0" x2="0" y2="0">' +
        '<stop offset="' + f + '" stop-color="#f0a92a"/><stop offset="' + f + '" stop-color="#d5ded9"/></linearGradient></defs>' +
        '<path fill="url(#' + id + ')" d="' + STAR_PATH + '"/></svg>';
    }
    return out;
  }

  var RV = null;
  function renderReviews(rv) {
    var el = document.getElementById('rvBody');
    if (!el) return;
    rv = rv || {};
    RV = rv;
    var rating = (typeof rv.rating === 'number' && isFinite(rv.rating)) ? Math.max(0, Math.min(5, rv.rating)) : null;
    var count = (typeof rv.count === 'number' && isFinite(rv.count)) ? Math.max(0, Math.round(rv.count)) : 0;
    var url = String(rv.url || '').trim();
    /* مفيش تقييم حقيقي ومفيش لينك: البلوك كله بيتشال. نجوم فاضية و«كن أول من
       يقيم» على موقع عميل بتبان كأن حاجة باظت، مش كأنها حالة مقصودة. */
    var wrap = document.getElementById('reviews');
    if (rating === null && !url) { if (wrap) wrap.style.display = 'none'; return; }
    if (wrap) wrap.style.display = '';
    var label = bi('\u0642\u064a\u0651\u0645\u0646\u0627 \u0639\u0644\u0649 \u062c\u0648\u062c\u0644', 'Review us on Google');
    var icon = '<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="#f0a92a" d="' + STAR_PATH + '"/></svg>';
    var btn = url
      ? '<a class="btn rv-btn" href="' + esc(url) + '" target="_blank" rel="noopener">' + icon + label + '</a>'
      : '<span class="btn rv-btn is-off" role="link" aria-disabled="true">' + icon + label + '</span>';
    var score;
    if (rating === null) {
      score = '<span class="rv-stars">' + starsHTML(0) + '</span>' +
        '<span class="rv-meta">' + bi('\u0643\u0646 \u0623\u0648\u0644 \u0645\u0646 \u064a\u0642\u064a\u0651\u0645', 'Be the first to review') + '</span>';
    } else {
      var rt = rating.toFixed(1).replace(/\.0$/, '');
      var cntAr = count === 1 ? '\u062a\u0642\u064a\u064a\u0645 \u0648\u0627\u062d\u062f' : num(count) + ' \u062a\u0642\u064a\u064a\u0645';
      var cntEn = count === 1 ? '1 review' : count + ' reviews';
      score = '<span class="rv-num" dir="ltr">' + rt + '</span>' +
        '<span class="rv-of">' + bi('\u0645\u0646 \u0665', 'out of 5') + '</span>' +
        '<span class="rv-stars">' + starsHTML(rating) + '</span>' +
        '<span class="rv-meta">' + bi(cntAr + ' \u0639\u0644\u0649 \u062c\u0648\u062c\u0644', cntEn + ' on Google') + '</span>';
    }
    el.innerHTML = '<div class="rv-line">' + score + '</div>' + btn;
  }

  /* ================= سابقة الأعمال =================
     المصدر الوحيد: assets/data/gallery.json، واللوحة (/admin) هي اللي بتكتبه.
     الشيت اللي كان مسار تاني اتشال. كل صف بايظ بيتشال لوحده من غير ما يوقع
     الصفحة. مفيش تشغيل تلقائي لأي فيديو في أي مكان. */
  var GALLERY = { items: [] };


  // الفيديوهات بتيجي من صفحة الفيس بوك. بنحوّل لينك الفيديو لصفحة المشغّل
  // بتاعة فيسبوك، والطلب ده مش بيتبعت غير لما حد يفتح الفيديو.
  function fbEmbed(url) {
    var u = String(url || '');
    if (!/(^https?:\/\/)?([a-z0-9-]+\.)?(facebook\.com|fb\.watch)\//i.test(u)) return '';
    if (/^\/\//.test(u)) u = 'https:' + u;
    if (!/^https?:/i.test(u)) u = 'https://' + u;
    return 'https://www.facebook.com/plugins/video.php?href=' + encodeURIComponent(u) +
      '&show_text=false&width=720&autoplay=1';
  }

  /* قص الصورة لكل مقاس، بيتظبط من اللوحة. القيم نسبة مئوية جوه الإطار
     (٠-١٠٠) وزوم من ١ لـ٢.٥. لو مش موجودة، الصورة زي ما هي. */
  function normCrop(c) {
    if (!c || typeof c !== 'object') return null;
    var num = function (v, def, lo, hi) {
      v = Number(v);
      if (!isFinite(v)) return def;
      return Math.max(lo, Math.min(hi, v));
    };
    var one = function (o) {
      if (!o || typeof o !== 'object') return { x: 50, y: 50, z: 1 };
      return { x: num(o.x, 50, 0, 100), y: num(o.y, 50, 0, 100), z: num(o.z, 1, 1, 2.5) };
    };
    var m = one(c.m), d = one(c.d);
    if (m.x === 50 && m.y === 50 && m.z === 1 && d.x === 50 && d.y === 50 && d.z === 1) return null;
    return { m: m, d: d };
  }
  function cropStyle(c) {
    if (!c) return '';
    var m = c.m, d = c.d;
    return ' style="--cxm:' + m.x + '%;--cym:' + m.y + '%;--czm:' + m.z +
      ';--cxd:' + d.x + '%;--cyd:' + d.y + '%;--czd:' + d.z + '"';
  }

  function normItem(row) {
    if (!row) return null;
    var type = String(row.type || '').toLowerCase().trim();
    var src = String(row.src || '').trim();
    /* نوع تالت: فيديو من صفحة المحل على فيسبوك، بيتعرض بمشغّل فيسبوك نفسه.
       مفيش تحميل ولا رفع: الإطار بيتقري من فيسبوك مباشرة. */
    if (type === 'fb') {
      if (!/facebook\.com\//i.test(src)) return null;
      return { type: 'fb', src: src, poster: '', fit: '',
        capAr: String(row.capAr || row.caption_ar || '').trim(),
        capEn: String(row.capEn || row.caption_en || '').trim(),
        model: '', placeholder: false };
    }
    if ((type !== 'photo' && type !== 'video') || !src) return null;
    // صف الفيديو لازم يكون معاه صورة غلاف، لأن صورة فيديو الفيس بوك مش بتيجي
    // من غير صلاحيات صفحة. صف فيديو من غير غلاف بيتشال، مش بيتعرض مربع فاضي.
    var poster = String(row.poster || '').trim();
    if (type === 'video' && !poster) return null;
    var model = String(row.model || '').trim();
    var ph = row.placeholder;
    return {
      type: type, src: src, poster: poster,
      capAr: String(row.capAr || row.caption_ar || '').trim(),
      capEn: String(row.capEn || row.caption_en || '').trim(),
      fit: String(row.fit || '').trim().toLowerCase(),
      crop: normCrop(row.crop),
      model: model,
      placeholder: (ph === true || String(ph).toLowerCase() === 'true')
    };
  }

  // صفوف مؤقتة للعرض على جهازنا بس. أول ما الموقع يبقى على النت (أي هوست مش
  // localhost) الصفوف دي بتتشال لوحدها، فمستحيل تتنشر بالغلط.
  function isLocalPreview() {
    var h = location.hostname;
    return location.protocol === 'file:' ||
      h === 'localhost' || h === '127.0.0.1' || h === '[::1]' || h === '0.0.0.0' || h === '';
  }

  function dropPlaceholders(items) {
    var allow = isLocalPreview() || (CFG.gallery && CFG.gallery.showPlaceholders === true);
    if (allow) return items;
    return items.filter(function (it) { return !it.placeholder; });
  }

  /* صفحة الكيت = صفحة مركّبة من الباك. مفيش صفحة مركّبة = مفيش رسم على الموقع. */
  var PAGES = [];
  var LEGENDS = {};
  /* مكان صور الصفحات، بمفتاح واحد:
     'sprite' = شبكة مضغوطة في كام ملف (اللي بيشحن على استضافة بعدد ملفات محدود)
     'file'   = ملف WebP لكل صفحة بحجمها الكامل (اللانش)
     'remote' = درايف، لما الفولدر يبقى متشارك بلينك
     الصورة اللي ما بتحملش بتتشال، وقايمة القطع بتفضل زي ما هي. */
  var PAGES_MODE = 'file';
  function normName(x) { return String(x || '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim(); }
  function pageFor(b, m, row) {
    var handle = (row && row.handle) || m.handle || b.handle || '';
    var hit = null;
    /* مطابقة الـhandle بالظبط. كان هنا شرط ownPageOnly بيمنع المطابقة، وكان
       ده سبب إن 55 موديل عندهم صفحة ورسم مايعرضوش الرسم خالص. الشرط اتشال:
       الـhandle بتاعهم بيطابق صفحتهم هم، مش صفحة عربية تانية. */
    if (handle) hit = PAGES.filter(function (p) { return p.handle === handle; })[0] || null;
    /* الصفحة بتيجي بحاجة واحدة من اتنين: مطابقة الـhandle بالظبط، أو alias
       مسجّل على الصف نفسه (pageAlias). مفيش مطابقة بالاسم: الاسم كان بيجيب
       صفحة عربية تانية بسنين تانية، والرسم يبقى مش رسم العربية دي.
       */
    if (!hit && m.pageAlias) {
      hit = PAGES.filter(function (p) { return p.handle === m.pageAlias; })[0] || null;
    }
    /* الصفحة اللي ملفها مش موجود أصلاً ما تتعدّش صفحة: الكارت بيروح
       للصورة أو للرسم المسجّل بدل ما يقف على مربع فاضي. */
    if (hit && hit.missingFile) hit = null;
    if (!hit && m.pageAlias) {
      hit = PAGES.filter(function (p) { return p.handle === m.pageAlias && !p.missingFile; })[0] || null;
    }
    if (!hit) return null;
    if (hit.legend ? hit.legend !== 'complete' : hit.legend_complete === false) return null;
    var items = LEGENDS[hit.handle] || hit.items || null;
    /* الصفحة المركّبة بتحمل ليجندها المطبوع جوه الصورة نفسها، فغياب سجل قطع
       منفصل مش سبب يمنع عرضها. القطع بتتعرض من السجل لما يكون موجود. */
    if (!hit.png && (!items || !items.length)) return null;
    /* مكان صور الصفحات: ملفات محلية في الموقع (الافتراضي)، أو درايف لما
       الفولدر يكون متشارك بلينك. مفتاح واحد بيقلب الاتنين. */
    var png = hit.png ? ('/assets/img/pages/' + hit.png) : (hit.png_path || null);
    if (PAGES_MODE === 'remote' && hit.file_id) {
      png = 'https://drive.google.com/thumbnail?id=' + encodeURIComponent(hit.file_id) + '&sz=w1200';
    }
    var sprite = (PAGES_MODE === 'sprite' && hit.sprite)
      ? { file: hit.sprite, cx: hit.cx || 0, cy: hit.cy || 0, cols: hit.cols || 1, rows: hit.rows || 1 }
      : null;
    if (sprite) png = '/assets/img/pages/' + sprite.file;
    return { entry: hit, items: items, png: png, sprite: sprite };
  }
  /* كل مسار صورة جوه البيانات لازم يبدأ بـ/ . الصفحة بقت على
     /brands/<ماركة>/<slug>، والمسار النسبي بيتحسب من مكان الصفحة فبيبقى
     /brands/bmw/assets/... ويرجع 404: صور الصالون والكروت كلها بتقع على أي
     مسار عميق. التعديل هنا مرة واحدة على البيانات وقت التحميل، مش على 105
     سطر بيرسم صور. أي قيمة بتبدأ بـassets/ بتاخد / قدامها. */
  function absAssets(v) {
    if (typeof v === 'string') return v.indexOf('assets/') === 0 ? '/' + v : v;
    if (Array.isArray(v)) { for (var i = 0; i < v.length; i++) v[i] = absAssets(v[i]); return v; }
    if (v && typeof v === 'object') {
      for (var k in v) if (Object.prototype.hasOwnProperty.call(v, k)) v[k] = absAssets(v[k]);
      return v;
    }
    return v;
  }

  function loadPages() {
    function get(u) {
      return fetch(u, { cache: 'no-cache' }).then(function (r) { return r.ok ? r.json() : { entries: [] }; })
        .catch(function () { return { entries: [] }; });
    }
    return Promise.all([get('/assets/data/pages-manifest.json'), get('/assets/data/legends-index.json')])
      .then(function (res) {
        PAGES = absAssets((res[0] && (res[0].pages || res[0].entries)) || []);
        /* جدول المفاتيح: الاسم العربي للقطعة -> اسمها الإنجليزي المعتمد.
           الليجند هو اللي بيحدد القطع، والجدول بيدّي كل قطعة اسم واحد بس،
           فمستحيل قطعتين مختلفتين ياخدوا نفس الاسم الإنجليزي. */
        CANON = {};
        ((res[1] && res[1].entries) || []).forEach(function (e) {
          if (e.items && e.items.length) {
            LEGENDS[e.handle] = e.items;
            e.items.forEach(function (it) {
              var ar = String(it.ar || '').replace(/\s+/g, ' ').trim();
              var en = String(it.en || '').trim();
              if (ar && en && !CANON[ar]) CANON[ar] = en;
            });
          }
        });
        /* قطع الكيت المسجلة على صف الكيت نفسه (من سجلات ليجند حزمة الرسم)
           بتغلب الملف القديم: ده اللي بيتكتب في catalogue.json */
        /* القاموس المعتمد لأسماء القطع: أي اسم مطبوع على الشيت بيتحول للاسم
           المعتمد هنا. اللي مش موجود بيتعرض بالاسم الإنجليزي المطبوع، مش فاضي. */
        var CANON_LIST = [
          ['Display Screen', '\u0627\u0644\u0634\u0627\u0634\u0629 \u0627\u0644\u0631\u0626\u064a\u0633\u064a\u0629', ['main screen', 'display screen', 'screen']],
          ['Dashboard', '\u0627\u0644\u0639\u062f\u0627\u062f\u0627\u062a', ['dashboard', 'gauges']],
          ['Dashboard Trim', '\u0627\u0644\u062a\u0627\u0628\u0644\u0648\u0647', ['dashboard trim']],
          ['Center Console', '\u0627\u0644\u0643\u0648\u0646\u0633\u0648\u0644 \u0627\u0644\u0648\u0633\u0637\u064a', ['center console', 'centre console']],
          ['Console Arch', '\u0642\u0648\u0633 \u0627\u0644\u0643\u0648\u0646\u0633\u0648\u0644', ['console arch']],
          ['Frame Of Console', '\u0641\u0631\u064a\u0645 \u0627\u0644\u0643\u0648\u0646\u0633\u0648\u0644', ['frame of console']],
          ['Frame Screen', '\u0641\u0631\u064a\u0645 \u0627\u0644\u0634\u0627\u0634\u0629', ['frame screen', 'frame of display screen']],
          ['AC Control', '\u0643\u0646\u062a\u0631\u0648\u0644 \u0627\u0644\u0645\u0643\u064a\u0641', ['ac control', 'ac control display', 'ac button']],
          ['AC Screen', '\u0634\u0627\u0634\u0629 \u0627\u0644\u0645\u0643\u064a\u0641', ['ac screen']],
          ['Rear AC', '\u0627\u0644\u062a\u0643\u064a\u064a\u0641 \u0627\u0644\u062e\u0644\u0641\u064a', ['rear ac', 'rear ac trim']],
          ['Rear AC Control', '\u0643\u0646\u062a\u0631\u0648\u0644 \u0627\u0644\u062a\u0643\u064a\u064a\u0641 \u0627\u0644\u062e\u0644\u0641\u064a', ['rear ac control']],
          ['Rear AC Display', '\u0627\u0644\u0645\u0643\u064a\u0641 \u0627\u0644\u062e\u0644\u0641\u064a', ['rear ac display']],
          ['Gearbox Trim', '\u0645\u0646\u0637\u0642\u0629 \u0627\u0644\u0641\u062a\u064a\u0633', ['gearbox trim']],
          ['Frame of Dashboard', '\u0641\u0631\u064a\u0645 \u0627\u0644\u0639\u062f\u0627\u062f\u0627\u062a', ['frame of dashboard']],
          ['Passenger Display', '\u0634\u0627\u0634\u0629 \u0627\u0644\u0631\u0627\u0643\u0628', ['passenger display']],
          ['Left Air Ventilation Trim', '\u0641\u062a\u062d\u0629 \u0627\u0644\u062a\u0647\u0648\u064a\u0629 \u0627\u0644\u0634\u0645\u0627\u0644', ['left air ventilation trim']],
          ['Rear AC Screen', '\u0634\u0627\u0634\u0629 \u0627\u0644\u062a\u0643\u064a\u064a\u0641 \u0627\u0644\u062e\u0644\u0641\u064a', ['rear ac screen']],
          ['Rear Console', '\u0627\u0644\u0643\u0648\u0646\u0633\u0648\u0644 \u0627\u0644\u062e\u0644\u0641\u064a', ['rear console', 'back console']],
          ['Rear Screen', '\u0627\u0644\u0634\u0627\u0634\u0629 \u0627\u0644\u062e\u0644\u0641\u064a\u0629', ['rear screen', 'back screen']],
          ['Door Trim', '\u0627\u0644\u0623\u0628\u0648\u0627\u0628', ['door trim', 'doors']],
          ['Steering Wheel', '\u0639\u062c\u0644\u0629 \u0627\u0644\u0642\u064a\u0627\u062f\u0629'],

          ['Steering Wheel Trim', '\u062a\u0631\u064a\u0645 \u0627\u0644\u0637\u0627\u0631\u0629', ['steering wheel trim', 'steering trim', 'streeing wheel trim']],
          ['Gear Shift Trim', '\u0646\u0627\u0642\u0644 \u0627\u0644\u062d\u0631\u0643\u0629', ['gear shift trim', 'shift trim']],
          ['Seats Trim', '\u0627\u0644\u0645\u0642\u0627\u0639\u062f', ['seats trim', 'seat trim', 'seat', 'seating']],
          ['Seats Control', '\u0627\u0644\u062a\u062d\u0643\u0645 \u0641\u064a \u0627\u0644\u0645\u0642\u0627\u0639\u062f', ['seats control', 'seat control']],
          ['LED Reading', '\u0625\u0636\u0627\u0621\u0629 \u0627\u0644\u0635\u0627\u0644\u0648\u0646', ['led reading', 'reading led', 'reading light', 'lead reading', 'front led', 'reading led trim']],
          ['Rear Reading LED', '\u0625\u0636\u0627\u0621\u0629 \u0627\u0644\u0635\u0627\u0644\u0648\u0646 \u0627\u0644\u062e\u0644\u0641\u064a', ['rear reading led', 'rear led reading', 'back reading led']],
          ['LED Trim', '\u0627\u0644\u0625\u0636\u0627\u0621\u0629', ['led trim']],
          ['Door Handle Trim', '\u0645\u0642\u0628\u0636 \u0627\u0644\u0628\u0627\u0628', ['door handle trim']],
          ['Cup Holder', '\u062d\u0627\u0645\u0644 \u0627\u0644\u0627\u0643\u0648\u0627\u0628', ['cup holder']],
          ['Sunglasses Pocket', '\u0646\u0638\u0627\u0631\u0629', ['sunglasses pocket']],
          ['The Clock', '\u0627\u0644\u0633\u0627\u0639\u0629', ['the clock', 'clock']],
          ['Left Mirror Control', '\u062a\u062d\u0643\u0645 \u0627\u0644\u0645\u0631\u0627\u0629', ['left mirror control']],
          ['Rear AC Vent', '\u0641\u062a\u062d\u0629 \u0627\u0644\u062a\u0647\u0648\u064a\u0629 \u0627\u0644\u062e\u0644\u0641\u064a\u0629', ['rear ac vent']],
          ['Dashboard Frame', '\u0641\u0631\u064a\u0645 \u0627\u0644\u0639\u062f\u0627\u062f\u0627\u062a'],
          ['LED Lighting', '\u0625\u0636\u0627\u0621\u0629 LED'],
          ['Door Sill', '\u0639\u062a\u0628\u0629 \u0627\u0644\u0628\u0627\u0628'],
          ['Key Fob', '\u0631\u064a\u0645\u0648\u062a \u0627\u0644\u0645\u0641\u062a\u0627\u062d'],
          ['Front Seats Trim', '\u062a\u0631\u064a\u0645 \u0627\u0644\u0645\u0642\u0627\u0639\u062f \u0627\u0644\u0623\u0645\u0627\u0645\u064a\u0629'],
          ['AC Control Panel', '\u0644\u0648\u062d\u0629 \u0643\u0646\u062a\u0631\u0648\u0644 \u0627\u0644\u062a\u0643\u064a\u064a\u0641'],
          ['Control Panel', '\u0644\u0648\u062d\u0629 \u0627\u0644\u062a\u062d\u0643\u0645'],
          ['Air Vents', '\u0641\u062a\u062d\u0627\u062a \u0627\u0644\u062a\u0647\u0648\u064a\u0629'],
          ['Air Ventilation Trim', '\u062a\u0631\u064a\u0645 \u0641\u062a\u062d\u0629 \u0627\u0644\u062a\u0647\u0648\u064a\u0629', ['air vent trim', 'air ventiltion trim', 'air ventilation trim']],
        ];
        var CANON_BY_AR = {}, CANON_BY_EN = {};
        CANON_LIST.forEach(function (row) {
          CANON_BY_AR[row[1]] = { ar: row[1], en: row[0] };
          CANON_BY_EN[row[0].toLowerCase()] = { ar: row[1], en: row[0] };
          (row[2] || []).forEach(function (v) { CANON_BY_EN[v] = { ar: row[1], en: row[0] }; });
        });
        window.INSHIELD_CANON_PIECE = function (p) {
          if (!p) return { ar: '', en: '' };
          var ar = String(p.ar || '').replace(/\s+/g, ' ').trim();
          var en = String(p.en || '').replace(/\s+/g, ' ').trim();
          var hit = CANON_BY_AR[ar] || CANON_BY_EN[en.toLowerCase()] || null;
          if (hit) return { ar: hit.ar, en: hit.en };
          return { ar: ar || en, en: en || ar };
        };
        (CAT.brands || []).forEach(function (b) {
          (b.models || []).forEach(function (m) {
            if (!m.handle) return;
            var out = [];
            (m.kitRows || []).forEach(function (r) {
              (r.pieces || []).forEach(function (p2) {
                var ar = String(p2.ar || '').replace(/\s+/g, ' ').trim();
                var cp = (window.INSHIELD_CANON_PIECE ? window.INSHIELD_CANON_PIECE(p2) : { ar: p2.ar, en: canonOf(ar) || p2.en });
                out.push({ nums: [p2.n], en: cp.en, ar: cp.ar, n: p2.n });
              });
            });
            if (out.length) LEGENDS[m.handle] = out;
          });
        });
      });
  }

  function loadGallery() {
    /* المصدر الوحيد: assets/data/gallery.json. اللوحة (/admin) هي اللي بتكتبه.
       الشيت اللي كان مسار تاني اتشال عشان ما يبقاش فيه كاتبين لملف واحد. */
    return fetch('/assets/data/gallery.json', { cache: 'no-cache' })
      .then(function (r) { return r.ok ? r.json() : { items: [] }; })
      .then(function (j) { GALLERY.items = absAssets(foldDeep(dropPlaceholders((j.items || []).map(normItem).filter(Boolean)))); })
      .catch(function () { GALLERY.items = []; });
  }

  /* مشغّل فيسبوك: الإطار بيتحط فاضي، والسكربت بيتحمّل لما القسم يقرب من
     الشاشة. الصفحة كلها ما بتدفعش تمن السكربت على الموبايل. */
  var FB_SDK_SRC = 'https://connect.facebook.net/ar_AR/sdk.js#xfbml=1&version=v27.0';
  var fbQueue = [], fbLoading = false, fbRootDone = false;
  function loadFb(cb) {
    if (window.FB && window.FB.XFBML) { cb(); return; }
    fbQueue.push(cb);
    if (fbLoading) return;
    fbLoading = true;
    if (!fbRootDone) {
      fbRootDone = true;
      var root = document.createElement('div'); root.id = 'fb-root'; document.body.appendChild(root);
    }
    var sc = document.createElement('script');
    sc.async = true; sc.defer = true; sc.crossOrigin = 'anonymous'; sc.src = FB_SDK_SRC;
    sc.onload = function () {
      var q = fbQueue; fbQueue = [];
      q.forEach(function (f) { try { f(); } catch (e) {} });
    };
    document.body.appendChild(sc);
  }
  function fbParse(el) { loadFb(function () { try { window.FB.XFBML.parse(el); } catch (e) {} }); }
  /* فيديو واحد بس بيشتغل: أول ما واحد يتشغّل، الباقي بيقف */
  function initWorkVideos(root) {
    var vids = [].slice.call((root || document).querySelectorAll('video.wt-video'));
    vids.forEach(function (v) {
      if (v.getAttribute('data-wired')) return;
      v.setAttribute('data-wired', '1');
      v.addEventListener('play', function () {
        vids.forEach(function (o) {
          if (o === v || o.paused) return;
          o.pause();
          var t = o.closest ? o.closest('.work-tile') : null;
          if (t) t.classList.remove('is-playing');
        });
      });
      v.addEventListener('pause', function () {
        var t = v.closest ? v.closest('.work-tile') : null;
        if (t) t.classList.remove('is-playing');
      });
    });
  }

  function initFbVideos(root) {
    var boxes = [].slice.call((root || document).querySelectorAll('.fb-video[data-href]'));
    if (!boxes.length) return;
    if (!('IntersectionObserver' in window)) { boxes.forEach(fbParse); return; }
    var io = new IntersectionObserver(function (es) {
      es.forEach(function (e) {
        if (!e.isIntersecting) return;
        io.unobserve(e.target); fbParse(e.target);
      });
    }, { rootMargin: '600px 0px' });
    boxes.forEach(function (b) { io.observe(b); });
  }

  function tileHTML(it, i) {
    if (it.type === 'fb') {
      var capFb = bi(it.capAr || it.capEn || '', it.capEn || it.capAr || '');
      return '<figure class="work-tile is-fb" data-i="' + i + '">' +
        '<div class="fb-video" data-href="' + esc(it.src) + '" data-width="500" data-show-text="false" ' +
        'data-lazy="true"></div>' +
        (capFb ? '<figcaption class="wt-cap">' + capFb + '</figcaption>' : '') +
        '<a class="wt-fblink" href="' + esc(it.src) + '" target="_blank" rel="noopener">' + t('work.watchFb') + '</a>' +
        '</figure>';
    }
    var isVid = it.type === 'video';
    /* فيديو محلي: بيتعرض في مكانه بنفسه، بغلاف بس ومن غير أي تحميل
       (preload=none). مفيش تشغيل تلقائي ومفيش صوت لحد ما حد يدوس. */
    if (isVid && /\.mp4($|\?)/i.test(it.src || '')) {
      var capV = bi(it.capAr || it.capEn || '', it.capEn || it.capAr || '');
      return '<figure class="work-tile is-vid is-vert">' +
        /* من غير controls بتاعة المتصفح: شريط التشغيل فيه قائمة تنزيل بتسلّم
           ملفاته لأي حد. بدالها غلاف وصورة، ودوسة واحدة تشغّل بالصوت. */
        '<video class="wt-video" src="' + esc(it.src) + '" poster="' + esc(it.poster || '') + '"' +
        ' preload="none" playsinline' + (capV ? ' aria-label="' + esc(it.capAr || it.capEn || '') + '"' : '') + '></video>' +
        '<span class="wt-play" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="M8 5v14l11-7z"/></svg></span>' +
        (capV ? '<figcaption class="wt-cap">' + capV + '</figcaption>' : '') +
        '</figure>';
    }
    // الفيديو بيبان بصورته الغلاف، والصورة العادية هي بنفسها الصورة
    var shot = isVid ? (it.poster || '') : (it.src || '');
    var cap = bi(it.capAr || it.capEn || '', it.capEn || it.capAr || '');
    var inner = shot
      ? '<img decoding="async" src="' + esc(shot) + '" alt="' + esc(it.capAr || it.capEn || '') + '">'
      : '<span class="wt-noimg"></span>';
    return '<button type="button" class="work-tile ' + (isVid ? 'is-vid' : 'is-photo') + (it.fit === 'contain' ? ' is-contain' : '') + (it.crop ? ' has-crop' : '') + '" data-i="' + i + '"' + (it.crop ? cropStyle(it.crop) : '') + ' aria-label="' +
      esc(isVid ? t('work.open') : (it.capAr || it.capEn || '')) + '">' + inner +
      (isVid ? '<span class="wt-play"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5v14l11-7z"/></svg></span>' : '') +
      (cap ? '<span class="wt-cap">' + cap + '</span>' : '') + '</button>';
  }

  function openLightbox(i) {
    var it = GALLERY.items[i];
    if (!it) return;
    var lb = document.getElementById('lightbox');
    var body = document.getElementById('lbBody');
    if (!lb || !body) return;
    if (it.type === 'video') {
      var embed = fbEmbed(it.src);
      var direct = esc(it.src);
      var fallback = '<div class="lb-fallback" hidden>' +
        (it.poster ? '<img src="' + esc(it.poster) + '" alt="">' : '') +
        '<a class="btn btn-primary" href="' + direct + '" target="_blank" rel="noopener">' + t('work.watchFb') + '</a></div>';
      var link = '<a class="lb-fblink" href="' + direct + '" target="_blank" rel="noopener">' + t('work.watchFb') + '</a>';
      if (embed) {
        body.innerHTML = '<div class="lb-video"><iframe src="' + esc(embed) + '" title="" scrolling="no" frameborder="0" allow="autoplay; encrypted-media; picture-in-picture; fullscreen" allowfullscreen></iframe></div>' + fallback + link;
        // لو المشغّل اتحظر أو الشبكة ضعيفة، بنبدّل المربع الأسود بلينك عادي
        var fr = body.querySelector('iframe');
        var box = body.querySelector('.lb-video');
        var fb = body.querySelector('.lb-fallback');
        var ok = false;
        if (fr) fr.addEventListener('load', function () { ok = true; });
        setTimeout(function () {
          if (ok || !box || !fb || !box.isConnected) return;
          box.hidden = true;
          fb.hidden = false;
        }, 6000);
      } else {
        body.innerHTML = '<div class="lb-video"><video src="' + direct + '" controls autoplay playsinline preload="metadata"' +
          (it.poster ? ' poster="' + esc(it.poster) + '"' : '') + '></video></div>';
      }
    } else {
      body.innerHTML = '<img src="' + esc(it.src) + '" alt="' + esc(it.capAr || it.capEn || '') + '">';
    }
    lb.hidden = false;
    document.documentElement.style.overflow = 'hidden';
  }
  function closeLightbox() {
    var lb = document.getElementById('lightbox');
    var body = document.getElementById('lbBody');
    if (!lb || lb.hidden) return;
    lb.hidden = true;
    lb.classList.remove('is-zoom');
    if (body) body.innerHTML = '';
    document.documentElement.style.overflow = '';
  }

  /* عارض اللوحة: نفس اللايت بوكس لكن بمقاس مقروء. الليجند مطبوع جوه الصورة،
     فتكبيرها في نفس الشاشة هو الحل الوحيد من غير ما نلمس ملفات الرسم. */
  function openPlateZoom(src, alt) {
    var lb = document.getElementById('lightbox');
    var body = document.getElementById('lbBody');
    if (!lb || !body || !src) return;
    lb.classList.add('is-zoom');
    body.innerHTML = '<img src="' + esc(src) + '" alt="' + esc(alt || '') + '">';
    lb.hidden = false;
    document.documentElement.style.overflow = 'hidden';
    var img = body.querySelector('img');
    if (img) {
      img.addEventListener('load', function () { body.scrollTop = 0; body.scrollLeft = 0; });
    }
    body.scrollTop = 0;
    body.scrollLeft = 0;
  }

  function bindTiles(root) {
    if (!root) return;
    root.addEventListener('click', function (e) {
      var b = e.target.closest ? e.target.closest('.work-tile') : null;
      if (!b) return;
      /* فيديو الشغل: دوسة تشغّل في مكانه بالصوت، ودوسة تانية توقف. */
      if (b.classList.contains('is-vid')) {
        var v = b.querySelector('video');
        if (!v) return;
        if (v.paused) {
          var p = v.play();
          if (p && p.catch) p.catch(function () {});
          b.classList.add('is-playing');
        } else {
          v.pause();
          b.classList.remove('is-playing');
        }
        return;
      }
      openLightbox(Number(b.getAttribute('data-i')));
    });
  }

  // على الموبايل الشريط بيمشي بالعرض ويبان منه شريحة زيادة، وعلى الديسكتوب
  // تلات كروت وبس، والباقي في صفحة «سابقة الأعمال».
  function stripCount() {
    return (window.matchMedia && window.matchMedia('(min-width: 760px)').matches) ? 3 : 6;
  }

  function renderWorkStrip() {
    var sec = document.getElementById('workStrip');
    var grid = document.getElementById('workStripGrid');
    if (!sec || !grid) return;
    if (!GALLERY.items.length) { sec.hidden = true; return; }
    sec.hidden = false;
    grid.innerHTML = GALLERY.items.slice(0, stripCount()).map(tileHTML).join('');
    initFbVideos(grid);
    initWorkVideos(grid);
  }

  function renderWork() {
    var host = document.getElementById('view-work');
    var appEl2 = document.getElementById('view-app');
    var home = document.getElementById('view-home');
    if (!host) return;
    if (home) home.hidden = true;
    if (appEl2) appEl2.hidden = true;
    host.hidden = false;
    var items = GALLERY.items;
    host.innerHTML = '<div class="wrap page">' +
      '<header class="page-head"><h1>' + bi('سابقة الأعمال', 'Our work') + '</h1>' +
      '<p class="sub">' + bi('شغل حقيقي على عربيات حقيقية.', 'Real work on real cars.') + '</p></header>' +
      (items.length
        ? '<div class="work-grid' + (items.length <= 2 ? ' is-two' : '') + '" id="workGrid">' + items.map(tileHTML).join('') + '</div>'
        : '<p class="note">' + bi('مفيش شغل منشور لسه.', 'No work published yet.') + '</p>') +
      '</div>';
    bindTiles(document.getElementById('workGrid'));
    initFbVideos(host);
    initWorkVideos(host);
    window.scrollTo(0, 0);
  }

  /* كارت اختيار العربية على الرئيسية: موديل بالكتابة (بيلاقي) + فئة + سنة + اعرض الكيت */
  function bindPickCard() {
    var inp = document.getElementById('pickModel');
    var dl = document.getElementById('pickModelList');
    var trim = document.getElementById('pickTrim');
    var year = document.getElementById('pickYear');
    var go = document.getElementById('pickGo');
    if (!inp || !dl || !trim || !year || !go) return;
  /* اللغة بتتبدّل من غير ما الصفحة تتبني من الأول، فالقوايم بتتبني تاني ولازم ما تتكررش */
  if (inp.getAttribute('data-bound')) return;
  inp.setAttribute('data-bound', '1');
    var rows = [];
    CAT.brands.forEach(function (b) {
      (b.models || []).forEach(function (m) {
        rows.push({ b: b, m: m, label: (LANG === 'en' ? b.name : b.ar) + ' — ' + m.name });
      });
    });
    dl.innerHTML = rows.map(function (r) {
      return '<option value="' + esc(r.label) + '"></option>';
    }).join('');
    var chosen = null;
    function pickRow() {
      var v = norm(inp.value);
      if (!v) return null;
      for (var i = 0; i < rows.length; i++) {
        if (norm(rows[i].label) === v || norm(rows[i].m.name) === v) return rows[i];
      }
      return chosen;
    }
    function fillTrims(r) {
      var out = ['<option value="">' + t('pick.anyTrim') + '</option>'];
      ((r && r.m.kitRows) || []).forEach(function (x) {
        if (x && x.v) out.push('<option value="' + esc(x.v) + '">' + esc(x.v) + '</option>');
      });
      trim.innerHTML = out.join('');
    }
    function fillYears(r) {
      var known = !!(r && modelYearsOf(r.m).length);
      /* «كل السنين» اختيار حقيقي مش إجابة على سؤال: اللي مش عارف السنة ما يحسّش إن الفورم بيستجوبه */
      var out = ['<option value="">' + t('pick.anyYear') + '</option>'];
      var list = [];
      modelYearsOf(r && r.m).forEach(function (y) { for (var k = y[0]; k <= y[1]; k++) list.push(k); });
      /* موديل من غير سنين موثقة: «مش متأكد» بدل ما نخترع سنين، والسؤال بيمشي مع الطلب */
      var unsure = !!(r && !list.length);
      if (unsure) list.push('');
      list.sort(function (a, b) { return b - a; });
      list.forEach(function (y) { out.push('<option value="' + y + '">' + y + '</option>'); });
      year.innerHTML = out.join('');
    }
    function needsTrim(r) {
      return !!(r && ((r.m.kitRows || []).length > 1));
    }
    function sync() {
      var r = pickRow();
      chosen = r;
      if (r) inp.value = r.m.name;   /* بعد ما يتختار: اسم الموديل لوحده، والماركة مكانها في القايمة */
      fillTrims(r); fillYears(r);
      go.disabled = !(r && (year.value || !modelYearsOf(r.m).length) && (!needsTrim(r) || trim.value));
    }
    inp.addEventListener('input', sync);
    inp.addEventListener('change', sync);
    /* السنة بتفتح الزرار بس، ومش بتعيد بناء القوايم عشان الاختيار ما يضيعش */
    trim.addEventListener('change', function () {
      var r = pickRow();
      go.disabled = !(r && (year.value || !modelYearsOf(r.m).length) && (!needsTrim(r) || trim.value));
    });
    year.addEventListener('change', function () {
      var r = pickRow();
      go.disabled = !(r && (year.value || !modelYearsOf(r.m).length) && (!needsTrim(r) || trim.value));
    });
    go.addEventListener('click', function () {
      var r = pickRow();
      if (!r || !year.value) return;
      var qs = ['y=' + encodeURIComponent(year.value)];
      if (trim.value) qs.push('t=' + encodeURIComponent(trim.value));
      /* الاختيار بيفتح صفحة الموديل بالشبكة، مش صفحة كيت واحدة: العميل
         بيشوف كل الكيتات اللي طلعت من اختياره، ولو واحد بس يبقى شبكة بكارت واحد
         ومعاها العدد والفلتر. */
      goHash('#/kit/' + r.b.id + '/' + r.m.id + '?' + qs.join('&'));
    });
    sync();
  }

  /* أول كروت الصفحة والكارت المميز بيتحملوا فوراً، عشان ما يبقاش فيه
     كارت فاضي لحظة وهو بيتفرج. الباقي بيفضل lazy. */
  function eagerFirst() {
    var cards = document.querySelectorAll('#view-app .model-card, #view-app .sp-card, #view-app .fc, #view-app .cat-tile');
    var n = 0;
    for (var i = 0; i < cards.length && n < 8; i++) {
      var img = cards[i].querySelector('img');
      if (!img || img.getAttribute('loading') !== 'lazy') continue;
      img.setAttribute('loading', 'eager');
      img.setAttribute('fetchpriority', 'high');
      n++;
    }
    var feat = document.querySelectorAll('#view-app .is-feat img, #view-app .fc-img img');
    [].forEach.call(feat, function (img) { img.setAttribute('loading', 'eager'); });
  }
  var _eagerT = null;
  function scheduleEager() { clearTimeout(_eagerT); _eagerT = setTimeout(eagerFirst, 60); }

  function renderHome() {
    var modelCount = modelsFlat.length;
    [].forEach.call(document.querySelectorAll('[data-stat="models"]'), function (el) {
      el.textContent = modelCount;
    });
    [].forEach.call(document.querySelectorAll('[data-stat="brands"]'), function (el) {
      el.textContent = CAT.brands.length;
    });
    [].forEach.call(document.querySelectorAll('[data-stat="kits"]'), function (el) {
      el.textContent = GROUPS.length;
    });

    var kitGrid = document.getElementById('kitGrid');
    if (kitGrid) {
      /* الرسم في الرئيسية بيوري كيت مسجل بجد، وقطعه هي قطعه. مش كل القطع عشان تبان مليانة. */
      var demo = modelsFlat.filter(function (r) { return orderableKitCount(r.m) && modelYearsOf(r.m).length; })[0];
      var demoIds = [];
      if (demo) orderableKits(demo.m).forEach(function (k) {
        (k.slots || []).forEach(function (id) { if (demoIds.indexOf(id) === -1) demoIds.push(id); });
      });
      /* القطع على الرئيسية تلات أصناف بس، بكلامه هو: الشاشات، العدادات، البيانو بلاك.
         التفصيل الكامل لكل قطعة بيفضل في صفحة الكيت، وهي اللي بيتقص عليها وبيتبعت في الطلب. */
      var HOME_PIECES = [
        { ar: 'الشاشات', en: 'Screens' },
        { ar: 'العدادات', en: 'Cluster' },
        { ar: 'البيانو بلاك', en: 'Piano black' }
      ];
      /* صورة القطع بتاعة العميل نفسه، زي ما بعتها: مش بنرسمها ولا بنعيد تلوينها.
         هي اللي بتعرض الشكل، والتلات أصناف تحتها بنفس اللغة (أبيض وأخضر). */
  /* الصورة المرجعية على الموبايل: مش مصغّرة ومفيش حاجة تتكبّر.
     الضغط بيفتحها على الشاشة كلها، وفيها لينك للصورة الأصلية لو حب يزوّم بنفسه. */
  function openPiecesLb() {
    var old = document.getElementById('piecesLb');
    if (old) old.parentNode.removeChild(old);
    var lb = document.createElement('div');
    lb.className = 'pieces-lb'; lb.id = 'piecesLb';
    lb.innerHTML = '<div class="pieces-lb-bar">' +
      '<a href="/assets/img/pieces/interior-pieces.jpg?v=2" target="_blank" rel="noopener">' + bi('افتح الصورة بالحجم الكامل','Open the full-size picture') + '</a>' +
      '<button type="button" class="pieces-lb-x" data-pieces-close aria-label="' + (LANG === 'en' ? 'Close' : 'اقفل') + '">' + bi('اقفل','Close') + '</button>' +
      '</div>' +
      '<img src="/assets/img/pieces/interior-pieces.jpg?v=2" alt="" width="1072" height="960">';
    document.body.appendChild(lb);
    document.documentElement.style.overflow = 'hidden';
    lb.addEventListener('click', function (e) {
      if (e.target.closest('[data-pieces-close]') || e.target === lb) closePiecesLb();
    });
    document.addEventListener('keydown', piecesLbEsc);
  }
  function closePiecesLb() {
    var lb = document.getElementById('piecesLb');
    if (lb) lb.parentNode.removeChild(lb);
    document.documentElement.style.overflow = '';
    document.removeEventListener('keydown', piecesLbEsc);
  }
  function piecesLbEsc(e) { if (e.key === 'Escape') closePiecesLb(); }

      kitGrid.innerHTML =
        '<div class="pieces-ref-wrap">' +
        '<button type="button" class="pieces-ref-btn" data-pieces-open aria-label="' + (LANG === 'en' ? 'Tap to zoom' : 'دوس للتكبير') + '">' +
        '<img class="pieces-ref" src="/assets/img/pieces/interior-pieces.jpg?v=2" alt="" width="1072" height="960" decoding="async">' +
        '<span class="pieces-zoom">' + bi('دوس للتكبير','Tap to zoom') + '</span>' +
        '</button>' +
        '</div>' +
        '<div class="group-list is-three">' + HOME_PIECES.map(function (k) {
          /* في العربي: العنوان عربي والإنجليزي تحته. في الإنجليزي: الإنجليزي بس،
             عشان الصفحة الإنجليزي ميبقاش فيها سطر عربي. */
          if (LANG === 'en') return '<article class="group-card"><h3>' + esc(k.en) + '</h3></article>';
          return '<article class="group-card"><h3>' + esc(k.ar) + '</h3>' +
            '<p class="en">' + esc(k.en) + '</p></article>';
        }).join('') + '</div>';
      var pbtn = kitGrid.querySelector('[data-pieces-open]');
      if (pbtn) pbtn.addEventListener('click', openPiecesLb);
    }

    bindPickCard();

    var ych = document.getElementById('yearChipsHome');
    if (ych) {
      /* سنة من غير أي موديل موثق مش بتتعرض، عشان مفيش لينك يودي على صفحة فاضية. */
      var ys = [];
      for (var y = WINDOW[0]; y <= WINDOW[1]; y++) {
        var n = modelsFlat.filter(function (r) { return coversYear(r.m, y); }).length;
        if (n) ys.push([y, n]);
      }
      var yrow = ych.closest ? ych.closest('.year-row') : null;
      if (yrow) yrow.hidden = !ys.length;
      ych.innerHTML = ys.map(function (p) {
        return '<a class="chip chip-year" href="#/models/' + p[0] + '">' + p[0] +
          (CATALOGUE_STALE ? '' : '<span class="chip-n">' + p[1] + '</span>') + '</a>';
      }).join('');
    }

    var teaser = document.getElementById('specTeaser');
    if (teaser) {
      var mat = CAT.material || [];
      /* اللينك بيتشال من مكانه جوه الشبكة، فلازم نمسكه قبل ما نفضّي الشبكة،
         وإلا بيتشال خالص أول ما الصفحة تتبني تاني (تبديل اللغة مثلاً) */
      var moreSpec = document.querySelector('#material .spec-more');
      teaser.innerHTML = mat.map(function (row) {
        return '<div class="spec-row"><span class="spec-dot"></span><span>' +
          esc(LANG === 'en' ? row.en : row.ar) + '</span></div>';
      }).join('');
      /* لينك «كل تفاصيل الماتريال» بيدخل جوه الشبكة، عشان يسدّ الفراغ في آخر صف */
      if (moreSpec) teaser.appendChild(moreSpec);
    }

    /* الأكثر مبيعاً: قايمة مختارة بإيد العميل، بالترتيب اللي كتبها بيه */
    var featWrap = document.getElementById('featured');
    var featGrid = document.getElementById('featuredGrid');
    if (featWrap && featGrid) {
      var list = (CAT.featured || []).map(function (key) {
        var parts = String(key).split('/');
        var bb = brandById[parts[0]];
        /* موديل من غير سجل في الكتالوج: الكارت بيفضل زي ما العميل اختاره،
           وبيروح لصفحة الماركة بدل ما يودي على صفحة مش موجودة */
        if (bb && !parts[1]) return { b: bb, m: null };
        var mm = bb && bb.models.filter(function (x) { return x.id === parts[1]; })[0];
        return (bb && mm) ? { b: bb, m: mm } : null;
      }).filter(Boolean).filter(function (r) {
        /* كل كارت في الأكثر مبيعاً لازم يكون معاه صورة: رسم الكيت، أو صورة
           المتجر. اللي مفيش فيه ولا واحدة بيتشال من الصف بدل ما يظهر فاضي. */
        if (!r || !r.m) return false;
        var pg = pageFor(r.b, r.m, null);
        return !!modelPhoto(r.m) || !!(pg && pg.png);
      });
      featWrap.hidden = !list.length;
      if (list.length) {
        var ft = CAT.featuredTitle || {};
        var ftEl = document.getElementById('featuredTitle');
        if (ftEl) ftEl.textContent = LANG === 'en' ? (ft.en || '') : (ft.ar || '');
        /* كارت الأكثر مبيعاً: صورة داخلية العربية في الراحة، ورسم الكيت بتاعها
           لما يتحط عليها الماوس أو تتلمس - بس لو الموديل عنده رسم بتاعه.
           موديل من غير صورة = تايل «اسألنا» بيفتح صفحته. مفيش رسم بديل. */
        featGrid.innerHTML = list.map(function (r) {
          var href = r.m ? ('#/kit/' + r.b.id + '/' + r.m.id) : ('#/brand/' + r.b.id);
          var lab = r.m ? (windowLabel(r.m) || yearsLabel(r.m)) : '';
          var nm = r.m ? (LANG === 'en' ? latLine(r.b, r.m) : arLine(r.b, r.m)) : (LANG === 'en' ? (r.b.name || '') : (r.b.ar || ''));
          var lat = r.m ? latLine(r.b, r.m) : (r.b.name || '');
          var src = r.m ? modelPhoto(r.m) : '';
          var ownDraw = !!(r.m && r.m.slots && r.m.slots.length);
          if (!src) {
            /* مفيش صورة متجر: الكارت بيعرض رسم الكيت نفسه، مش فاضي. */
            var pgF = pageFor(r.b, r.m, null);
            return '<article class="feat-card is-photo">' +
              '<a class="fc-img" href="' + href + '">' + pageFullImg(pgF) + '</a>' +
              '<div class="fc-body">' +
              '<a class="fc-name" href="' + href + '">' + esc(nm) + '</a>' +
              (LANG === 'en' ? '' : '<span class="fc-ar" dir="ltr">' + esc(lat) + '</span>') +
              (lab ? '<span class="fc-years">' + esc(lab) + '</span>' : '') +
              '</div></article>';
          }
          return '<article class="feat-card is-photo">' +
            '<a class="fc-img' + (ownDraw ? ' has-swap' : '') + '" href="' + href + '">' +
            '<img loading="lazy" decoding="async" src="' + esc(src) + '" alt="' + esc(nm) + '">' +
            (ownDraw ? '<span class="fc-draw" aria-hidden="true">' + kitTileArt(r.m) + '</span>' : '') +
            '<span class="ph-mark" aria-hidden="true"><img src="' + MARK_SRC + '" alt=""></span>' +
            '</a>' +
            '<div class="fc-body">' +
            '<a class="fc-name" href="' + href + '">' + esc(nm) + '</a>' +
            (LANG === 'en' ? '' : '<span class="fc-ar" dir="ltr">' + esc(lat) + '</span>') +
            (lab ? '<span class="fc-years">' + esc(lab) + '</span>' : '') +
            '</div></article>';
        }).join('');
      }
    }

    var selRowEl = document.getElementById('selRow');
    if (selRowEl) { selRowEl.innerHTML = chooserMarkup('sel'); initChooser('sel'); }

    buildCats();

    var grid = document.getElementById('brandGrid');
    if (grid) {
      /* الترتيب على حسب الحضور في مصر: الماركات المعلّمة popular الأول (دي الماركات اللي بنشتغل عليها)،
         وبعدين اللي عندها سنين موثقة، وبعدين حجم القايمة. الأبجدي مش ترتيب مفيد لقايمة عربيات. */
      function docCount(b) {
        return (b.models || []).filter(function (m) { return modelYearsOf(m).length; }).length;
      }
      /* أبجدي عربي، زي قايمة الماركات في صفحة الموديلات بالحرف - عشان القايمتين
         يقولوا نفس الترتيب. (كان مرتب بالحضور في مصر، والترتيب ده لسه في
         صفحة الموديلات لو رجعنا له.) */
      var brandOrder = CAT.brands.slice().sort(function (x, y) {
        return String(x.ar || x.name || '').localeCompare(String(y.ar || y.name || ''), 'ar');
      });
      grid.innerHTML = brandOrder.map(function (b) {
        return '<a class="brand-card" href="#/brand/' + b.id + '">' +
          brandMark(b.id) +
          (LANG === 'en' ? '' : '<span class="ar">' + esc(b.ar) + '</span>') +
          '<span class="en">' + esc(b.name) + '</span>' +
          '<span class="cnt">' + b.models.length + ' ' + countT('count.models', b.models.length) + '</span>' +
          '</a>';
      }).join('');
    }

    var more = document.getElementById('brandMore');
    if (more) {
      more.innerHTML = '';
      if (grid && grid.querySelectorAll('.brand-card').length > 18) {
        var btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'btn btn-ghost btn-sm';
        btn.textContent = t('brands.showAll', { n: CAT.brands.length });
        btn.addEventListener('click', function () {
          grid.classList.add('show-all');
          more.hidden = true;
        });
        more.appendChild(btn);
      }
    }

    var note = document.getElementById('brandNote');
    if (note) {
      note.textContent = LANG === 'en'
        ? 'Not seeing your model? Message us on WhatsApp with the make, model and year, and we will confirm the kit.'
        : '';
    }

    var cg = document.getElementById('contactGrid');
    if (cg) {
      var addr = addressText();
      var a = CONTACT.address || {};
      var pending = /هيتبعت|to be added/i.test(addr);
      cg.innerHTML =
        '<a class="contact-card cc-wa cc-phone" data-wa href="#" rel="noopener" target="_blank">' +
        '<span class="cc-ico">' + ICON.wa + '</span><span class="cc-body">' +
        '<span class="cc-label">' + t('contact.wa.sub') + '</span>' +
        '<span class="cc-value" dir="ltr">' + esc(CONTACT.phoneDisplay || '') + '</span></span></a>' +
        '<a class="contact-card cc-call cc-phone" data-tel href="#">' +
        '<span class="cc-ico">' + ICON.call + '</span><span class="cc-body">' +
        '<span class="cc-label">' + t('contact.call.sub') + '</span>' +
        '<span class="cc-value" dir="ltr">' + esc(CONTACT.phoneDisplay || '') + '</span></span></a>' +
        '<a class="contact-card cc-fb" data-fb href="#" rel="noopener" target="_blank">' +
        '<span class="cc-ico">' + ICON.fb + '</span><span class="cc-body">' +
        '<span class="cc-label">' + t('contact.fb.sub') + '</span>' +
        '<span class="cc-value">' + esc(CFG.brand ? CFG.brand.nameAr : 'InShield') + '</span></span></a>' +
        '<a class="contact-card cc-ig" href="https://www.instagram.com/inshield_auto/" rel="noopener" target="_blank">' +
        '<span class="cc-ico">' + ICON.ig + '</span><span class="cc-body">' +
        '<span class="cc-label">' + t('contact.ig.sub') + '</span>' +
        '<span class="cc-value" dir="ltr">@inshield_auto</span></span></a>' +
        '<a class="contact-card cc-tt" href="https://www.tiktok.com/@inshield3" rel="noopener" target="_blank">' +
        '<span class="cc-ico">' + ICON.tt + '</span><span class="cc-body">' +
        '<span class="cc-label">' + t('contact.tt.sub') + '</span>' +
        '<span class="cc-value" dir="ltr">@inshield3</span></span></a>' +
        (mapsHref()
          ? '<a class="contact-card wide cc-loc" href="' + esc(mapsHref()) + '" target="_blank" rel="noopener">' +
            '<span class="cc-ico">' + ICON.pin + '</span><span class="cc-body">' +
            '<span class="cc-label">' + t('foot.loc') + '</span>' +
            '<span class="cc-value">' + t('foot.locLink') + '</span></span></a>'
          : '');
      bindContactLinks(cg);
    }
    renderShipping();
    bindContactLinks(document);
  }

  document.addEventListener('click', function (e) {
    var st = e.target.closest ? e.target.closest('[data-ship-toggle]') : null;
    if (st) {
      e.preventDefault();
      setDelivery(!DELIVERY);
      route();
      return;
    }
    var cu = e.target.closest ? e.target.closest('[data-custom]') : null;
    if (cu) {
      var box = cu.closest ? cu.closest('.mk-custom') : null;
      var carEl = box ? box.querySelector('[data-custom-car]') : null;
      var pcEl = box ? box.querySelector('[data-custom-pieces]') : null;
      var h = waHref(customMessage(carEl ? carEl.value.trim() : '', pcEl ? pcEl.value.trim() : '', 'miss'));
      if (h) cu.setAttribute('href', h); else e.preventDefault();
      return;
    }
    var d = e.target.closest ? e.target.closest('[data-delivery]') : null;
    if (d) setDelivery(true);
    var n = e.target.closest ? e.target.closest('[data-clear-delivery]') : null;
    if (n) setDelivery(false);
  });

  document.addEventListener('click', function (e) {
    var b = e.target.closest ? e.target.closest('[data-gov]') : null;
    if (!b) return;
    e.preventDefault();
    setGov(b.getAttribute('data-gov'));
  });

  /* ---------------- shipping ---------------- */
  function renderShipping() {
    var grid = document.getElementById('govGrid');
    if (!grid) return;
    var ship = CAT.shipping || {};
    var list = ship.governorates || [];
    grid.innerHTML = list.map(function (g) {
      return '<button type="button" class="gov" data-gov="' + esc(g.ar) + '" aria-pressed="false">' +
        (LANG === 'en'
          ? '<span class="gov-en" dir="ltr">' + esc(g.en || g.ar) + '</span>'
          : '<span class="gov-ar">' + esc(g.ar) + '</span>' +
            '<span class="gov-en" dir="ltr">' + esc(g.en) + '</span>') + '</button>';
    }).join('');
    paintGov();
  }

  /* ---------------- search ---------------- */
  /* العربي بيتكتب زي ما بيتنطق: بنحوّله لحروف لاتينية، بنشيل الحروف اللي مش بتتسمع،
     وبعدين بنقارن كل كلمة لوحدها. «صني» توصل لـ Sunny و«كورولا» لـ Corolla من غير ما نخترع أسماء عربية. */
  var AR_LAT = { 'ا': 'a', 'أ': 'a', 'إ': 'a', 'آ': 'a', 'ب': 'b', 'ت': 't', 'ث': 't', 'ج': 'g', 'ح': 'h',
    'خ': 'k', 'د': 'd', 'ذ': 'd', 'ر': 'r', 'ز': 'z', 'س': 's', 'ش': 'x', 'ص': 's', 'ض': 'd', 'ط': 't',
    'ظ': 'z', 'ع': '', 'غ': 'g', 'ف': 'f', 'ق': 'k', 'ك': 'k', 'ل': 'l', 'م': 'm', 'ن': 'n', 'ه': 'h',
    'و': 'o', 'ي': 'y', 'ى': 'a', 'ة': 'a', 'ء': '', 'ئ': 'y', 'ؤ': 'o' };

  function skelWord(w) {
    var lat = String(w || '').toLowerCase().replace(/[\u0621-\u064A]/g, function (ch) {
      return AR_LAT[ch] !== undefined ? AR_LAT[ch] : '';
    });
    return lat
      .replace(/ch/g, 'k').replace(/sh/g, 'x').replace(/ph/g, 'f').replace(/th/g, 't')
      .replace(/c(?=[ei])/g, 's').replace(/c/g, 'k')
      .replace(/q/g, 'k').replace(/x/g, 'ks').replace(/v/g, 'f').replace(/p/g, 'b').replace(/j/g, 'g')
      .replace(/[aeiouy]/g, '')
      .replace(/(.)\1+/g, '$1');
  }

  function searchText(value) {
    return norm(value)
      .replace(/(^| )اكس ?(?=[0-9]{1,3}(?: |$))/g, '$1x')
      .replace(/(^| )([a-z]{1,3}) ([0-9]{1,3})(?= |$)/g, '$1$2$3');
  }

  var searchIndex = new WeakMap();
  function searchTerms(row) {
    var m = row.m;
    var cached = searchIndex.get(m);
    if (cached) return cached;
    var names = new Set();
    var pieces = new Set();
    function add(target, value, isPiece) {
      var phrase = searchText(value);
      if (!phrase) return;
      phrase.split(' ').forEach(function (w) {
        target.add(w);
        if (isPiece && /^ال[\u0621-\u064a]{2,}$/.test(w)) target.add(w.slice(2));
      });
    }
    var brands = [searchText(row.b.name), searchText(row.b.ar)];
    var title = searchText(m.ar);
    [row.b.name, row.b.ar, m.name].concat(m.alias || []).forEach(function (v) { add(names, v); });
    /* Titles can be whole sales sentences, and may contain stale years. Only the
       Arabic model words are useful here; actual coverage comes from allYears. */
    var ignored = /^(?:طقم|حمايه|الحمايه|داخليه|الداخليه|سياره|السياره|لسياره|موديل|موديلات|من|الي|سنه|سنوات)$/;
    title.split(' ').forEach(function (w) {
      if (/^[\u0621-\u064a]+$/.test(w) && !ignored.test(w)) names.add(w);
    });
    searchText(m.kw).split(' ').forEach(function (w) {
      if (w && !/^\d{4}$/.test(w)) names.add(w);
    });
    var years = new Set(allYears(m).map(String));
    var records = (kitPieceItems(m) || []).concat(m.pieces || []);
    records.forEach(function (piece) {
      [piece.ar, piece.en, piece.canonical].forEach(function (v) { add(pieces, v, true); });
    });
    if (pieces.has('شاشه') || pieces.has('screen')) {
      ['شاشه', 'الشاشه', 'شاشات', 'الشاشات', 'screen', 'screens'].forEach(function (w) { pieces.add(w); });
    }
    cached = { brands: brands, names: names, pieces: pieces, years: years, title: title };
    searchIndex.set(m, cached);
    return cached;
  }

  /* Exact results always win. Approximation is limited to word prefixes or
     equal phonetic keys, never shared subsequences or partial year/model codes. */
  function searchAll(q, rows, allowEmpty) {
    rows = rows || modelsFlat;
    var nq = searchText(q);
    if (!nq) return { rows: allowEmpty ? rows : [], approximate: false };
    var words = nq.split(' ');
    var isBrand = CAT.brands.some(function (b) { return searchText(b.name) === nq || searchText(b.ar) === nq; });
    function exact(terms, w) {
      if (terms.names.has(w) || terms.years.has(w) || terms.pieces.has(w)) return true;
      return /^ال[\u0621-\u064a]{2,}$/.test(w) && terms.pieces.has(w.slice(2));
    }
    var hits = rows.filter(function (r) {
      var terms = searchTerms(r);
      if (isBrand) return terms.brands.indexOf(nq) !== -1;
      return terms.title === nq || words.every(function (w) { return exact(terms, w); });
    });
    if (hits.length || isBrand) return { rows: hits, approximate: false };

    var specs = words.map(function (w) {
      return { word: w, key: skelWord(w.replace(/^ال/, '')) };
    });
    var best = Infinity;
    var approximate = [];
    rows.forEach(function (r) {
      var terms = searchTerms(r);
      var rank = 0;
      for (var i = 0; i < specs.length; i++) {
        var w = specs[i].word, key = specs[i].key;
        if (exact(terms, w)) continue;
        if (w.length < 3 || /[0-9]/.test(w)) return;
        var score = Infinity;
        terms.names.forEach(function (name) {
          if (/[0-9]/.test(name)) return;
          if (name.indexOf(w) === 0) score = 1;
          else if (score > 1 && key.length >= 2 && key === skelWord(name.replace(/^ال/, ''))) score = 2;
        });
        if (!isFinite(score)) return;
        rank += score;
      }
      if (rank < best) { best = rank; approximate = []; }
      if (rank === best) approximate.push(r);
    });
    return { rows: approximate, approximate: approximate.length > 0 };
  }


  /* ---------- صفحة نتائج البحث: خانة، عدد، سطر ترتيب، وشبكة العربيات ---------- */
  /* ---------- شريط الاختيار: الموديل، الماركة، السنة (اختيارية)، «شوف الكيت» ----------
     الحقل التاني قايمته ماركات، فعنوانه «الماركة» مش «الفئة»: «الفئة» في الموقع
     معناها الفئة بتاعة الكيت (Elite / Luxury)، وكان العنوان بيخلط الاتنين. */
  function chooserMarkup(p) {
    /* الترتيب: الماركة الأول، بعدها الموديل، بعدها السنة. العميل بيدوّر على
       الشركة الأول وبعدين العربية؛ والموديل قبل الماركة كان بيخلي أول حاجة
       تفتح قايمة 690 عربية من كل ماركة. */
    /* الماركة والموديل والسنة بقوا خانات بيكتب فيها، مش قوايم بيتختار منها بس.
       الـselect نفسه قاعد في الصفحة زي ما هو (مخفي) ولسه هو اللي شايل القيمة،
       فأي كود بيقرا value أو بيسمع change بيفضل شغال زي ما هو. */
    function combo(id, label) {
      /* label جاي من bi() ومعاه وسم <span> للعرض؛ الـaria-label لازم نص عادي
         عشان قارئ الشاشة ما يقراش الوسم. */
      var plain = String(label).replace(/<[^>]*>/g, '');
      /* الماركة بس ليها شريط حروف: القايمة بتبقى شبكة كروت صغيرة، وعلى جنبها
         عمود A-Z بيفلتر نفس الشبكة من غير ما يسيب الخانة. */
      var body = id === 'Brand'
        ? '<div class="sel-pop is-brand" id="' + p + id + 'Pop" hidden>' +
            '<ul class="sel-list" id="' + p + id + 'List" role="listbox" aria-label="' + esc(plain) + '"></ul>' +
            '<div class="sel-rail" id="' + p + id + 'Rail" role="group" aria-label="' + esc(LANG === 'en' ? 'Make letters' : 'حروف الماركات') + '"></div>' +
          '</div>'
        : '<ul class="sel-list" id="' + p + id + 'List" role="listbox" aria-label="' + esc(plain) + '" hidden></ul>';
      return '<span class="sel-lbl">' + label + '</span>' +
        '<input class="sel-inp" id="' + p + id + 'Inp" type="text" role="combobox" autocomplete="off"' +
        ' aria-expanded="false" aria-controls="' + p + id + 'List" aria-autocomplete="list"' +
        ' aria-label="' + esc(plain) + '" data-sel="' + p + id + '">' +
        '<select id="' + p + id + '" aria-label="' + esc(plain) + '" tabindex="-1" aria-hidden="true"></select>' +
        body;
    }
    return '<div class="sel-row">' +
      '<label class="sel-f">' + combo('Brand', bi('الماركة', 'Make')) + '</label>' +
      '<label class="sel-f">' + combo('Model', bi('الموديل', 'Model')) + '</label>' +
      '<label class="sel-f">' + combo('Trim', bi('الفئة', 'Trim')) + '</label>' +
      '<label class="sel-f">' + combo('Year', bi('السنة', 'Year')) + '</label>' +
      '<button class="btn btn-primary" id="' + p + 'Go" type="button">' + bi('شوف الكيت', 'See the kit') + '</button>' +
      '</div>';
  }

  /* علامة الماركة: صورة واحدة بمقاس واحد لكل الماركات، والبلاطة اللي وراها
     هي اللي بتتغيّر - غامقة للعلامات الفاتحة زي Alpine، وبيضا لغيرها.
     الماركة اللي ملهاش علامة مسجّلة بتاخد مكان فاضي بنفس المقاس عشان
     السطور تفضل مستوية. */
  function brandMark(id) {
    var L = BRAND_LOGOS[id];
    if (!L || !L.file) return '<span class="bl is-empty" aria-hidden="true"></span>';
    return '<span class="bl' + (L.plate === 'dark' ? ' is-dark' : '') + '">' +
      '<img src="' + esc(L.file) + '" alt="" width="192" height="192" loading="lazy" decoding="async">' +
      '</span>';
  }

  function chooserHits(st) {
    return modelsFlat.filter(function (r) {
      return (!st.m || r.m.id === st.m) && (!st.b || r.b.id === st.b) &&
        (!st.y || coversYear(r.m, Number(st.y)));
    });
  }

  function searchHash(st) {
    var keys = ['b', 'm', 'y', 'c', 'q', 'delivery'];
    var params = keys.filter(function (key) { return st[key]; }).map(function (key) {
      return key + '=' + encodeURIComponent(st[key]);
    });
    return '#/search' + (params.length ? '?' + params.join('&') : '');
  }

  /* مدى السنين جوه كل اختيار: «3 Series» كانت بتتكرر 3 مرات بنفس النص
     و«X3» 4 مرات، فالاختيار كان أعمى. */
  function yearsLabel(m) {
    var ys = allYears(m);
    if (!ys || !ys.length) return '';
    var lo = Math.min.apply(null, ys), hi = Math.max.apply(null, ys);
    return lo === hi ? String(lo) : (lo + '\u2013' + hi);
  }

  function initChooser(p, sel, searchContext) {
    sel = sel || {};
    var sb = document.getElementById(p + 'Brand');
    var sm = document.getElementById(p + 'Model');
    var st = document.getElementById(p + 'Trim');
    var sy = document.getElementById(p + 'Year');
    var sg = document.getElementById(p + 'Go');
    if (!sb || !sm || !sy || !sg) return;
    /* الفئة اختيارية: بتظهر من بيانات الموديل (m.trims)، وبتتبعت مع لينك
       الكيت ?t= اللي الصفحة بتقراه أصلاً. موديل من غير فئات = الخانة مقفولة. */
    var rows = modelsFlat;
    /* الماركات أبجدي بترتيب عربي: الترتيب الافتراضي بيرتّب بكود الحرف،
       والعربي بيطلع بيه ترتيب يبان عشوائي للقارئ. */
    var coll = new Intl.Collator('ar', { sensitivity: 'base', numeric: true });
    var brands = CAT.brands.slice().sort(function (a, b) { return coll.compare(brandName(a), brandName(b)); });
    /* الماركة ليها برومبت بتاعها: الأول كانت أول أوبشن فاضية، والفراغ ده كان
       بيبان كصندوق أبيض تحت «الماركة»، والبرومبت الوحيد اللي على الشاشة كان
       بتاع الموديل فكان بيقول «اختار الماركة الأول» تحت الموديل. */
    sb.innerHTML = '<option value="">' + bi('اختار الماركة', 'Choose the make') + '</option>' + brands.map(function (b) {
      return '<option value="' + b.id + '">' + esc(brandName(b)) + '</option>';
    }).join('');
    sb.value = sel.b || '';
    function rowsNow() {
      return rows.filter(function (r) { return !sb.value || r.b.id === sb.value; });
    }
    function fillModels() {
      /* الموديل مقفول لحد ما الماركة تتختار: قايمة 690 عربية من كل ماركة
         مش اختيار، وبعد اختيار الماركة بتيجي موديلاتها هي بس. */
      if (!sb.value) {
        sm.innerHTML = '<option value="">' + bi('اختار الموديل', 'Choose the model') + '</option>';
        sm.value = '';
        sm.disabled = true;
        return;
      }
      sm.disabled = false;
      /* قايمة موديلات مسطّحة: اسم الماركة مع الموديل في نفس السطر.
         من غير optgroup، لأن عناوين المجموعات كانت هي أول اللي بيتقري
         في القايمة، فيبقى اللي فاتح «الموديل» شايف ماركات. */
      var list = rowsNow();
      var html = '<option value=""></option>' + list.map(function (r) {
        /* اسم الموديل الأول والسنين بعده: تكرار الماركة في كل سطر كان بيقص
           اسم الموديل على الموبايل (الخانة 117px والنص 171px). */
        return '<option value="' + r.m.id + '">' + esc(r.m.name + (yearsLabel(r.m) ? ' \u00b7 ' + yearsLabel(r.m) : '')) + '</option>';
      }).join('');
      sm.innerHTML = html;
      sm.value = sel.m || '';
      if (sm.value !== (sel.m || '')) sm.value = '';
    }
    function fillTrims() {
      if (!st) return;
      if (!sm.value) {
        st.innerHTML = '<option value="">' + bi('اختار الموديل الأول', 'Choose the model first') + '</option>';
        st.disabled = true; st.value = '';
        return;
      }
      var pick = rows.filter(function (r) { return r.m.id === sm.value; })[0];
      var trims = (pick && pick.m.trims) || [];
      st.disabled = !trims.length;
      st.innerHTML = '<option value="">' +
        (trims.length ? bi('كل الفئات', 'All trims') : bi('مفيش فئات مسجلة', 'No trims recorded')) +
        '</option>' + trims.map(function (tr) {
          return '<option value="' + esc(tr) + '">' + esc(tr) + '</option>';
        }).join('');
      st.value = (sel.t && trims.indexOf(sel.t) > -1) ? sel.t : '';
    }
    function fillYears() {
      var yearRows = rowsNow().filter(function (r) { return !sm.value || r.m.id === sm.value; });
      var counts = new Map();
      if (searchContext) yearRows = searchAll(searchContext.query(), yearRows, true).rows;
      yearRows.forEach(function (r) {
        allYears(r.m).forEach(function (y) { counts.set(y, (counts.get(y) || 0) + 1); });
      });
      var html = '<option value="">' + (searchContext ? esc(t('models.allYears')) : '') + '</option>';
      /* Keep an active year selectable even when the typed query makes its count zero. */
      if (sel.y && !counts.has(Number(sel.y))) counts.set(Number(sel.y), 0);
      Array.from(counts.keys()).sort(function (x, y) { return y - x; }).forEach(function (y) {
        html += '<option value="' + y + '"' + (searchContext && !CATALOGUE_STALE ? ' data-count="' + counts.get(y) + '"' : '') + '>' + y + '</option>';
      });
      sy.innerHTML = html;
      sy.value = sel.y || '';
      if (sy.value !== (sel.y || '')) sy.value = '';
    }
    fillModels(); fillTrims(); fillYears();
    sb.addEventListener('change', function () { sel = {}; fillModels(); fillTrims(); fillYears(); syncCombos(); });
    sm.addEventListener('change', function () { sel.y = ''; sel.t = ''; fillTrims(); fillYears(); syncCombos(); });
    if (st) st.addEventListener('change', function () { sel.t = st.value; syncCombos(); });
    sy.addEventListener('change', function () { sel.y = sy.value; });

    /* ---------- خانة بتكتب فيها بدل قايمة بتختار منها ---------- */
    function comboFor(selEl) {
      var inp = document.getElementById(selEl.id + 'Inp');
      var list = document.getElementById(selEl.id + 'List');
      if (!inp || !list) return null;
      /* الماركة قايمتها جوه صندوق فيه عمود الحروف؛ الصندوق هو اللي بيتفتح ويقفل */
      return { sel: selEl, inp: inp, list: list,
        pop: document.getElementById(selEl.id + 'Pop') || list, at: -1 };
    }
    var combos = [comboFor(sb), comboFor(sm), comboFor(st), comboFor(sy)].filter(Boolean);
    function labelFor(selEl, v) {
      for (var i = 0; i < selEl.options.length; i++) if (selEl.options[i].value === v) return (searchContext && selEl === sy && !v) ? '' : selEl.options[i].textContent;
      return '';
    }
    function syncCombos() {
      combos.forEach(function (c) {
        /* اختيار فاضي = قيمة فاضية + placeholder. «اختار الماركة» كانت بتتحط
           كقيمة، فأول حرف بيكتبه العميل كان بيلزق وراها. */
        if (document.activeElement !== c.inp) c.inp.value = c.sel.value ? labelFor(c.sel, c.sel.value) : '';
        c.inp.disabled = !!c.sel.disabled;
        /* السنة اختيارية: الخانة فاضية معناها «كل السنين»، والتلميح بيقول كده
           بنفس النص اللي التطبيق مستخدمه أصلاً، مش نص جديد. */
        /* الخانة الفاضية لازم تبقى placeholder مش قيمة: «اختار الماركة» كانت
           قيمة حقيقية، فأول حرف بيكتبه العميل كان بيلزق وراها. */
        var prompt = labelFor(c.sel, '');
        if (!prompt && /Brand$/.test(c.sel.id)) prompt = bi('اختار الماركة', 'Choose the make');
        if (!prompt && /Model$/.test(c.sel.id)) prompt = bi('اختار الموديل', 'Choose the model');
        c.inp.placeholder = c.sel.disabled ? (labelFor(c.sel, '') || prompt)
          : (/Year$/.test(c.sel.id) ? t(searchContext ? 'models.allYears' : 'pick.anyYear') : prompt);
        closeList(c);
      });
    }
    function closeList(c) {
      c.pop.hidden = true; c.inp.setAttribute('aria-expanded', 'false');
      c.inp.removeAttribute('aria-activedescendant'); c.at = -1;
    }
    function optsOf(c) {
      var out = [];
      for (var i = 0; i < c.sel.options.length; i++) {
        var o = c.sel.options[i];
        if (o.value || (searchContext && c.sel === sy)) out.push({ v: o.value, t: o.textContent, count: o.getAttribute('data-count') });
      }
      return out;
    }

    /* ---------- شريط الحروف على خانة الماركة ----------
       الحروف لاتينية لأن أسامي الماركات نفسها لاتينية، والاسم العربي لسه
       مكتوب جوه كل كارت. الحرف اللي مفيش وراه ماركة بيتقفل وبيبان باهت،
       مش بيتشال، عشان العميل يشوف إن الحرف ده موجود في الأبجدية ومش موجود
       في الكتالوج. */
    var railLetter = '';
    var brandLatin = CAT.brands.slice().sort(function (a, b) {
      return String(a.name || '').localeCompare(String(b.name || ''), 'en', { sensitivity: 'base', numeric: true });
    });
    function initialOf(b) {
      var m = String((b && b.name) || '').trim().charAt(0).toUpperCase();
      return /[A-Z]/.test(m) ? m : '';
    }
    function paintRail(c, typed) {
      var rail = document.getElementById(c.sel.id + 'Rail');
      if (!rail) return;
      var have = {};
      typed.forEach(function (b) { var k = initialOf(b); if (k) have[k] = (have[k] || 0) + 1; });
      var out = '<button type="button" class="sr-all' + (railLetter ? '' : ' is-on') + '" data-letter=""' +
        ' aria-pressed="' + (railLetter ? 'false' : 'true') + '">' + (LANG === 'en' ? 'ALL' : 'كل') + '</button>';
      for (var i = 65; i <= 90; i++) {
        var L = String.fromCharCode(i), n = have[L] || 0;
        out += '<button type="button" class="sr-l' + (n ? '' : ' is-off') + (railLetter === L ? ' is-on' : '') +
          '" data-letter="' + L + '"' + (n ? '' : ' disabled') +
          ' aria-pressed="' + (railLetter === L ? 'true' : 'false') + '">' + L + '</button>';
      }
      rail.innerHTML = out;
    }
    /* البانل أعرض من الخانة وأطول منها، فلازم يتظبط جوه الشاشة:
       يتزحزح أفقيًا عشان عمود الحروف ما يتقصش، وياخد ارتفاع ثابت
       عشان الحروف تبقى بنفس الطول على كل ماركة، والشبكة هي اللي
       بتعمل سكرول جواه. والارتفاع محسوب كمان على شريط الواتساب
       اللي قاعد تحت، عشان البانل ما يختفيش وراه. */
    function barHeight() {
      var bar = document.querySelector('.mobile-bar');
      if (!bar || bar.hidden) return 0;
      var cs = window.getComputedStyle(bar);
      if (cs.display === 'none' || cs.visibility === 'hidden') return 0;
      var r = bar.getBoundingClientRect();
      return r.height ? Math.round(r.height) : 0;
    }
    function placePop(c, need) {
      var pop = c.pop, inp = c.inp;
      if (!pop || pop === c.list) return;
      var r = inp.getBoundingClientRect();
      var vw = document.documentElement.clientWidth || 360;
      var vh = window.innerHeight || 700;
      var M = 12;
      var w = Math.min(420, vw - 2 * M);
      var rtl = (document.documentElement.getAttribute('dir') || 'rtl') === 'rtl';
      var base = rtl ? r.right : r.left;
      var left = rtl ? base - w : base;
      if (left < M) left = M;
      if (left + w > vw - M) left = vw - M - w;
      pop.style.width = Math.round(w) + 'px';
      pop.style.left = 'auto'; pop.style.right = 'auto';
      if (rtl) pop.style.right = Math.round(base - (left + w)) + 'px';
      else pop.style.left = Math.round(left - base) + 'px';

      /* الارتفاع: قد اللي الشبكة محتاجاه، بس مش أقل من ٤٣٠ عشان ٢٦ حرف
         و«كل» يبقى كل واحد فيهم ١٥ بكسل على الأقل، ومش أطول من ٥٢٠
         ولا من ٦٢٪ من الشاشة. */
      var want = Math.min(Math.round(vh * 0.62), 520);
      want = Math.max(Math.min(want, Math.max(430, Math.round(need || 0))), 430);
      want = Math.min(want, 520);
      var below = vh - r.bottom - M - barHeight();
      var above = r.top - M;
      var h, up = false;
      if (below >= want || below >= above) h = Math.min(want, Math.max(300, below));
      else { up = true; h = Math.min(want, Math.max(300, above)); }
      pop.style.height = Math.round(h) + 'px';
      pop.style.maxHeight = 'none';
      if (up) { pop.style.top = 'auto'; pop.style.bottom = 'calc(100% - 2px)'; }
      else { pop.style.top = ''; pop.style.bottom = 'auto'; }

      /* تصحيح أخير بالمقاس الحقيقي. الحساب فوق بيفترض إن الصندوق بيتقاس من
         الخانة نفسها، وده مش مضمون لو الخانة جوه حاوية متحركة أو ليها إزاحة:
         الصندوق بيخرج من الشاشة من ناحية الشمال وتتقص منه الكروت وأرقام
         الموديلات. فبنقيس الصندوق بعد ما اتحط، وبنزحزحه لحد ما يبقى جوه
         الشاشة بهامش M من الناحيتين. */
      var pr = pop.getBoundingClientRect();
      var dx = 0;
      if (pr.left < M) dx = M - pr.left;
      else if (pr.right > vw - M) dx = (vw - M) - pr.right;
      if (dx) {
        var cur = parseFloat(rtl ? pop.style.right : pop.style.left) || 0;
        var next = rtl ? cur - dx : cur + dx;
        if (rtl) pop.style.right = Math.round(next) + 'px';
        else pop.style.left = Math.round(next) + 'px';
      }
      /* وعموديًا: لو لسه بيخرج من تحت، نقصّ الطول بدل ما نطلعه فوق الخانة. */
      pr = pop.getBoundingClientRect();
      if (pr.bottom > vh - M && pr.top > M) {
        pop.style.height = Math.round(Math.max(220, vh - M - pr.top)) + 'px';
      }
    }

    /* الصندوق مثبّت على الخانة، فلازم يتعاد حسابه مع السكرول والريزن،
       وإلا بيفضل في مكانه القديم بعد ما الصفحة تتحرك. */
    function replaceOpenPops() {
      combos.forEach(function (c) {
        if (c.pop && c.pop !== c.list && !c.pop.hidden) placePop(c, c.list.scrollHeight + 14);
      });
    }
    window.addEventListener('scroll', replaceOpenPops, { passive: true });
    window.addEventListener('resize', replaceOpenPops);

    function openBrand(c, filter) {
      var nq = norm(filter || '');
      var typed = brandLatin.filter(function (b) {
        return !nq || norm(b.name).indexOf(nq) >= 0 || norm(b.ar || '').indexOf(nq) >= 0;
      });
      var shown = railLetter ? typed.filter(function (b) { return initialOf(b) === railLetter; }) : typed;
      if (!shown.length) {
        c.list.innerHTML = '<li class="sel-none">' + esc(t('search.none')) + '</li>';
      } else {
        c.list.innerHTML = shown.map(function (b, i) {
          var n = (b.models || []).length;
          return '<li role="option" id="' + c.sel.id + 'Opt' + i + '" data-v="' + esc(b.id) + '"' +
            (b.id === c.sel.value ? ' aria-selected="true" class="is-on"' : '') + '>' +
            brandMark(b.id) +
            '<span class="t-txt">' +
            '<span class="t-en" dir="ltr">' + esc(b.name) + '</span>' +
            '<span class="t-ar">' + esc(b.ar || '') + '</span>' +
            (n ? '<span class="t-n">' + n + ' ' + countT('count.models', n) + '</span>' : '') +
            '</span></li>';
        }).join('');
      }
      paintRail(c, typed);
      c.pop.hidden = false;
      placePop(c, c.list.scrollHeight + 14);
      c.inp.setAttribute('aria-expanded', 'true'); c.at = -1;
    }
    function openList(c, filter) {
      if (c.sel === sb) { openBrand(c, filter); return; }
      var nq = norm(filter || '');
      var opts = optsOf(c).filter(function (o) { return !nq || norm(o.t).indexOf(nq) >= 0 || norm(o.v).indexOf(nq) >= 0; });
      if (!opts.length) { c.list.innerHTML = '<li class="sel-none">' + esc(t('search.none')) + '</li>'; }
      else {
        c.list.innerHTML = opts.slice(0, 200).map(function (o, i) {
          return '<li role="option" id="' + c.sel.id + 'Opt' + i + '" data-v="' + esc(o.v) + '"' +
            (o.v === c.sel.value ? ' aria-selected="true" class="is-on"' : '') + '>' + esc(o.t) + (o.count === null ? '' : ' <span class="chip-n">' + o.count + '</span>') + '</li>';
        }).join('');
      }
      c.pop.hidden = false; c.inp.setAttribute('aria-expanded', 'true'); c.at = -1;
    }
    /* الاختيار بيكتب الحالة في العنوان زي ما الزرار بيعمل، فالصفحة بترسم
       الشبكة والعدد على طول، واللينك بيفضل قابل للمشاركة زي الأول. */
    function pushSearchHash() {
      var h = searchHash({ b: sb.value, m: sm.value, y: sy.value,
        q: searchContext.query(), c: searchContext.piece, delivery: searchContext.delivery });
      if (hashForPath(location.pathname, location.search) !== h) goHash(h);
    }
    function pick(c, v) {
      c.sel.value = v;
      c.sel.dispatchEvent(new Event('change', { bubbles: true }));
      c.inp.value = labelFor(c.sel, v);
      railLetter = '';   /* القايمة تفتح تاني من أول الأبجدية */
      closeList(c);
      c.inp.blur();
      if (searchContext) pushSearchHash();
    }
    combos.forEach(function (c) {
      var cleared = false;
      c.inp.addEventListener('focus', function () { if (!c.sel.disabled) openList(c, ''); });
      c.inp.addEventListener('input', function () {
        if (c.sel.disabled) return;
        /* الكتابة أقرب من الحرف، فهي بتشيل فلتر الحرف وبتفلتر هي */
        railLetter = '';
        /* لو النص اتغيّر عن الاختيار الحالي، الاختيار بيتشال لحد ما يختار تاني */
        if (c.sel.value && norm(c.inp.value) !== norm(labelFor(c.sel, c.sel.value))) {
          cleared = true;
          c.sel.value = '';
          c.sel.dispatchEvent(new Event('change', { bubbles: true }));
          if (searchContext) searchContext.refresh();
        }
        openList(c, c.inp.value);
      });
      c.inp.addEventListener('keydown', function (e) {
        var items = [].slice.call(c.list.querySelectorAll('[role=option]'));
        if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
          if (c.list.hidden) openList(c, c.inp.value);
          items = [].slice.call(c.list.querySelectorAll('[role=option]'));
          if (!items.length) return;
          e.preventDefault();
          c.at = e.key === 'ArrowDown' ? Math.min(items.length - 1, c.at + 1) : Math.max(0, c.at - 1);
          items.forEach(function (el, i) { el.classList.toggle('is-on', i === c.at); });
          c.inp.setAttribute('aria-activedescendant', items[c.at].id);
          items[c.at].scrollIntoView({ block: 'nearest' });
        } else if (e.key === 'Enter') {
          if (!c.list.hidden) {
            var pickEl = c.at >= 0 ? items[c.at] : items[0];
            if (pickEl) { e.preventDefault(); pick(c, pickEl.getAttribute('data-v')); }
          }
        } else if (e.key === 'Escape') {
          closeList(c); c.inp.value = labelFor(c.sel, c.sel.value);
        }
      });
      var rail = document.getElementById(c.sel.id + 'Rail');
      if (rail) {
        /* mousedown بيمنع الخانة إنها تفقد التركيز، فالكتابة تفضل شغالة
           بعد ما تدوس حرف، والقايمة ما تقفلش. */
        rail.addEventListener('mousedown', function (e) { e.preventDefault(); });
        rail.addEventListener('click', function (e) {
          var btn = e.target.closest ? e.target.closest('button[data-letter]') : null;
          if (!btn || btn.disabled) return;
          var L = btn.getAttribute('data-letter') || '';
          /* نفس الحرف تاني، أو «كل» = رجوع لكل الماركات */
          railLetter = (L && L !== railLetter) ? L : '';
          c.inp.value = '';
          openList(c, '');
          if (!c.pop.hidden) c.inp.focus();
        });
      }
      c.list.addEventListener('mousedown', function (e) {
        var li = e.target.closest('[role=option]');
        if (!li) return;
        e.preventDefault();
        pick(c, li.getAttribute('data-v'));
      });
      c.inp.addEventListener('blur', function () {
        if (searchContext && cleared) pushSearchHash();
        cleared = false;
        setTimeout(function () { closeList(c); c.inp.value = c.sel.value ? labelFor(c.sel, c.sel.value) : ''; }, 120);
      });
    });
    syncCombos();
    /* السنة اختيارية: من غيرها الزرار بيروح لنتائج الموديل زي ما هي */
    sg.addEventListener('click', function () {
      if (searchContext && !sm.value && (sb.value || sy.value)) { pushSearchHash(); return; }
      if (!sb.value && !sm.value) { sb.focus(); return; }
      /* موديل متختار: الزرار بيفتح صفحة الموديل بالشبكة على طول.
         قبل كده كان بيروح لصفحة نتائج فيها كارت واحد للموديل، والعميل
         بيدوّر على الشبكة فمش بيلاقيها. */
      if (sm.value) {
        var pick = rows.filter(function (r) { return r.m.id === sm.value; })[0];
        if (pick) {
          var qs = [];
          if (st && st.value) qs.push('t=' + encodeURIComponent(st.value));
          if (sy.value) qs.push('y=' + sy.value);
          goPath(kitPathFor(pick.b.id, pick.m.id) + (qs.length ? '?' + qs.join('&') : ''));
          return;
        }
      }
      var q = [];
      if (sb.value) q.push('b=' + sb.value);
      if (sy.value) q.push('y=' + sy.value);
      goHash('#/search' + (q.length ? '?' + q.join('&') : ''));
    });
    return fillYears;
  }

  function searchModels(q) {
    var result = searchAll(q);
    return { rows: result.rows.slice(0, 40), approximate: result.approximate };
  }

  /* طريقة الاستلام اللي جاية من لينك السلايدر: بنثبتها في حالة الجلسة
     قبل ما صفحة البحث تترسم، فصفحة الكيت بتفتح والاختيار مطبوع عليه.
     delivery=none معناها «من غير شحن»: بنطفّي الاتنين. */
  function applyDeliveryParam(v) {
    if (v === undefined || v === null || v === '') return;
    var m = { ship: { on: false }, install: { on: false }, appt: { on: false } };
    if (v === 'ship' || v === 'install') { m[v] = { on: true }; setDelivery(true); }
    else { setDelivery(false); }
    try { sessionStorage.setItem('inshield.modes', JSON.stringify(m)); } catch (e) {}
  }

  /* رسمة الكيت: القطعة السبعة في مكانها زي رسمة العميل.
     فوق التلات كروت في صفحة القطع، على البلاتة الغامقة.
     ١٢٨٠: أسماء كاملة. تحت ٧٦٠: أرقام على القطع وليجند تحتها. */
  function kitFigure() {
    var ar = LANG !== 'en';
    /* رسمة العميل نفسها، زي ما بعتها: واحدة للغتين، من غير أي تعديل عليها.
       كانت هنا رسمة SVG بالعربي مرسومة بالإيد، وهي اللي كانت بتظهر في صفحة
       القطع بعد ما اتبدلت رسمة الرئيسية. */
    return '<figure class="kit-figure">' +
      '<img src="/assets/img/pieces/interior-pieces.jpg?v=2" width="1072" height="960"' +
        ' alt="' + (ar ? 'قطع الكيت السبعة في مكانها في العربية' : 'The seven kit pieces in place in the car') + '" decoding="async">' +
      '</figure>';
  }

  function renderSearch(q, st) {
    var host = document.getElementById('view-app');
    st = st || {};
    var piece = st.c ? pieceById(st.c) : null;
    host.innerHTML = '<div class="wrap page search-page">' +
      '<h1 class="sp-h"></h1>' +
      '<div class="chooser chooser-inline" id="spChooser">' + chooserMarkup('r') + '</div>' +
      '<form class="hero-search sp-form" id="spForm" role="search">' +
        '<input id="spInput" type="search" dir="auto" autocomplete="off" value="' + esc(q || '') + '" placeholder="' + esc(t('search.ph')) + '" aria-label="' + esc(t('search.ph')) + '">' +
        '<button type="submit" class="hs-go" aria-label="' + esc(t('search.ph')) + '"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M10 4a6 6 0 1 1 0 12 6 6 0 0 1 0-12Zm0-2a8 8 0 1 0 4.9 14.3l4.4 4.4 1.4-1.4-4.4-4.4A8 8 0 0 0 10 2Z"/></svg></button>' +
      '</form><div id="spResults"></div></div>';
    var spInput = document.getElementById('spInput');
    var brand = document.getElementById('rBrand');
    var model = document.getElementById('rModel');
    var year = document.getElementById('rYear');
    var box = document.getElementById('spResults');
    var title = host.querySelector('.sp-h');
    function state() {
      return { b: brand.value, m: model.value, y: year.value, c: st.c,
        q: spInput.value.trim(), delivery: st.delivery };
    }
    var refreshYears = initChooser('r', { b: st.b || '', m: st.m || '', y: st.y || '' }, {
      query: function () { return spInput.value.trim(); },
      refresh: paintResults,
      piece: st.c,
      delivery: st.delivery
    });

    /* كارت النتائج هو كارت الكتالوج نفسه: نفس الدالة، نفس صورة الكابينة،
       نفس العنوان والسنين والهوفر. مفيش ماركب تاني بيتكتب هنا عشان الصفحتين
       ما يختلفوش أبداً. */
    /* الترتيب والطريقة (شبكة/قايمة) بيتحكموا من هنا، والاختيار بيفضل مع الجلسة. */
    var SORT = (function () {
      try { return sessionStorage.getItem('inshield-sort') || 'az'; } catch (e) { return 'az'; }
    })();
    var VIEW = (function () {
      try { return localStorage.getItem('inshield-view') === 'list' ? 'list' : 'grid'; } catch (e) { return 'grid'; }
    })();
    function sortList(list) {
      var coll = new Intl.Collator(LANG === 'en' ? 'en' : 'ar', { sensitivity: 'base', numeric: true });
      var out = list.slice();
      if (SORT === 'za') out.sort(function (x, y) { return coll.compare(y.m.name || '', x.m.name || ''); });
      else if (SORT === 'new') out.sort(function (x, y) { return (Number((y.m.years || [[0]])[0][1]) || 0) - (Number((x.m.years || [[0]])[0][1]) || 0); });
      else out.sort(function (x, y) { return coll.compare(x.m.name || '', y.m.name || ''); });
      return out;
    }
    function paintResults() {
      var filters = state();
      var picked = !!(filters.b || filters.m || filters.y);
      var active = picked || !!filters.q || !!piece;
      title.textContent = piece ? pieceName(piece) : t(active ? 'search.h' : 'nav.kits');
      if (!active) {
        box.innerHTML = kitFigure() + '<div class="sp-cats">' + PIECES.map(function (p) {
          return '<a class="cat-tile" href="#/search?c=' + p.id + '">' +
            '<span class="cat-art" aria-hidden="true">' + catArt(p) + '</span>' +
            '<span class="cat-name">' + esc(pieceName(p)) + '</span>' +
            (LANG === 'en' ? '' : '<span class="cat-lat" dir="ltr">' + esc(p.en) + '</span>') +
            '</a>';
        }).join('') + '</div>';
        return;
      }
      var base = chooserHits({ b: filters.b, m: filters.m });
      var result = searchAll(filters.q, base, true);
      var list = filters.y ? result.rows.filter(function (r) { return coversYear(r.m, Number(filters.y)); }) : result.rows;
      var pickedBrand = brandById[filters.b];
      var activeFilters = [pickedBrand ? brandName(pickedBrand) : '', filters.y].filter(Boolean);
      box.innerHTML = '<div class="sp-bar"><span class="sp-count" role="status"><b>' + list.length + '</b> ' +
          (LANG === 'en' && list.length === 1 ? 'result' : t('search.count')) +
          (activeFilters.length ? ' · ' + esc(activeFilters.join(' · ')) : '') +
          (list.length && result.approximate ? ' · ' + esc(t('search.approx')) : '') + '</span>' +
          (list.length ? '<span class="sp-tools">' +
            '<select id="spSort" class="sp-sort" aria-label="' + esc(LANG === 'en' ? 'Sort' : 'ترتيب') + '">' +
              '<option value="az"' + (SORT === 'az' ? ' selected' : '') + '>' + esc(LANG === 'en' ? 'A – Z' : 'أ – ي') + '</option>' +
              '<option value="za"' + (SORT === 'za' ? ' selected' : '') + '>' + esc(LANG === 'en' ? 'Z – A' : 'ي – أ') + '</option>' +
              '<option value="new"' + (SORT === 'new' ? ' selected' : '') + '>' + esc(LANG === 'en' ? 'Newest' : 'الأحدث') + '</option>' +
            '</select>' +
            '<span class="view-toggle" role="group" aria-label="' + esc(t('models.view')) + '">' +
              '<button class="vt-btn' + (VIEW === 'grid' ? ' is-on' : '') + '" type="button" data-sp-view="grid" aria-label="' + esc(t('models.viewGrid')) + '">' +
                '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 3h8v8H3zM13 3h8v8h-8zM3 13h8v8H3zM13 13h8v8h-8z"/></svg></button>' +
              '<button class="vt-btn' + (VIEW === 'list' ? ' is-on' : '') + '" type="button" data-sp-view="list" aria-label="' + esc(t('models.viewList')) + '">' +
                '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 5h18v2H3zM3 11h18v2H3zM3 17h18v2H3z"/></svg></button>' +
            '</span></span>' : '') + '</div>' +
        (list.length
          ? '<div class="model-grid' + (VIEW === 'list' ? ' is-list' : '') + '" id="spGrid">' +
            sortList(list).slice(0, 60).map(function (r) { return modelTile(r); }).join('') + '</div>'
          : '<div class="sp-none-wrap"><p class="sp-none">' + esc(t('search.none')) + '</p>' +
            '<div class="nudge"><p>' + (LANG === 'en'
              ? 'Not seeing your car? Send us the make, model and year and we will confirm the kit.'
              : 'عربيتك مش موجودة؟ ابعتلنا الماركة والموديل والسنة ونأكدلك الكيت.') + '</p>' +
            '<a class="btn btn-wa btn-sm" data-wa href="#" rel="noopener" target="_blank">' + ICON.wa +
            '<span>' + t('cta.whatsapp') + '</span></a></div></div>') +
        (list.length > 60 ? '<div class="sp-more-wrap"><button type="button" class="btn btn-ghost sp-more" id="spMore">' +
          t('cats.more') + '</button></div>' : '');
      var more = document.getElementById('spMore');
      if (more) more.addEventListener('click', function () {
        var grid = document.getElementById('spGrid');
        var from = grid.children.length;
        grid.insertAdjacentHTML('beforeend', sortList(list).slice(from, from + 60).map(function (r) { return modelTile(r); }).join(''));
        if (grid.children.length >= list.length) more.parentNode.remove();
      });
      var sortSel = document.getElementById('spSort');
      if (sortSel) sortSel.addEventListener('change', function () {
        SORT = sortSel.value;
        try { sessionStorage.setItem('inshield-sort', SORT); } catch (e) {}
        paintResults();
      });
      [].forEach.call(document.querySelectorAll('[data-sp-view]'), function (b) {
        b.addEventListener('click', function () {
          VIEW = b.getAttribute('data-sp-view');
          try { localStorage.setItem('inshield-view', VIEW); } catch (e) {}
          paintResults();
        });
      });
    }
    paintResults();
    var liveTimer;
    function refresh() {
      refreshYears();
      paintResults();
    }
    spInput.addEventListener('input', function () {
      clearTimeout(liveTimer);
      liveTimer = setTimeout(refresh, 90);
    });
    spInput.addEventListener('keydown', function (e) {
      if (e.key === 'Escape') { clearTimeout(liveTimer); spInput.value = ''; refresh(); }
    });
    document.getElementById('spForm').addEventListener('submit', function (e) {
      e.preventDefault();
      clearTimeout(liveTimer);
      var h = searchHash(state());
      if (hashForPath(location.pathname, location.search) !== h) goHash(h);
      else refresh();
    });
  }

  /* ================= قسم السيارات الكهربائية =================
     القايمة نفسها في assets/data/catalogue.json تحت electric.models، بنفس شكل
     مفاتيح featured («ماركة/موديل»). الصفحة ما بتستنتجش الكهربا من اسم الموديل،
     فمفيش عربية ببنزين تقدر تطلع هنا. البحث والفرز شغالين جوّه القايمة دي بس. */
  function electricRows() {
    var out = [];
    ((CAT.electric && CAT.electric.models) || []).forEach(function (key) {
      var parts = String(key).split('/');
      var b = brandById[parts[0]];
      if (!b || !parts[1]) return;
      var m = b.models.filter(function (x) { return x.id === parts[1]; })[0];
      if (m) out.push({ b: b, m: m });
    });
    /* ترتيب الصفحة زي ترتيب شبكة الماركات: ماركاتنا المعلّمة popular الأول
       (دي اللي بتدخل الورشة فعلاً)، وبعدها بالاسم العربي. جوه الماركة
       الترتيب زي ما هو في الكتالوج. */
    var coll = new Intl.Collator('ar', { sensitivity: 'base', numeric: true });
    var n = {};
    out.forEach(function (r) { n[r.b.id] = (n[r.b.id] || 0) + 1; });
    out.sort(function (x, y) {
      var px = x.b.popular ? 1 : 0, py = y.b.popular ? 1 : 0;
      if (px !== py) return py - px;
      if (n[x.b.id] !== n[y.b.id]) return n[y.b.id] - n[x.b.id];
      return coll.compare(x.b.ar || x.b.name, y.b.ar || y.b.name);
    });
    return out;
  }

  function renderElectric(q, st) {
    var host = document.getElementById('view-app');
    st = st || {};
    var all = electricRows();
    host.innerHTML = '<div class="wrap page search-page">' +
      '<h1 class="sp-h">' + esc(t('ev.h')) + '</h1>' +
      '<form class="hero-search sp-form" id="evForm" role="search">' +
        '<input id="evInput" type="search" dir="auto" autocomplete="off" value="' + esc(q || '') + '" placeholder="' + esc(t('ev.ph')) + '" aria-label="' + esc(t('ev.ph')) + '">' +
        '<button type="submit" class="hs-go" aria-label="' + esc(t('ev.ph')) + '"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M10 4a6 6 0 1 1 0 12 6 6 0 0 1 0-12Zm0-2a8 8 0 1 0 4.9 14.3l4.4 4.4 1.4-1.4-4.4-4.4A8 8 0 0 0 10 2Z"/></svg></button>' +
      '</form>' +
      '<div class="chooser chooser-inline ev-filters">' +
        '<div class="sel-row">' +
          '<label class="sel-f"><span class="sel-lbl">' + bi('الماركة', 'Make') + '</span><select id="evBrand" aria-label="' + esc(plain('الماركة', 'Make')) + '"></select></label>' +
          '<label class="sel-f"><span class="sel-lbl">' + bi('الموديل', 'Model') + '</span><select id="evModel" aria-label="' + esc(plain('الموديل', 'Model')) + '" disabled></select></label>' +
        '</div>' +
      '</div>' +
      '<div class="sp-bar"><span class="sp-count" id="evCount"></span></div>' +
      '<div class="sp-grid" id="evGrid"></div>' +
      '<p class="sp-none" id="evNone" hidden>' + esc(t('ev.none')) + '</p>' +
      '</div>';

    var inp = document.getElementById('evInput');
    var sb = document.getElementById('evBrand');
    var sm = document.getElementById('evModel');
    var grid = document.getElementById('evGrid');
    var cnt = document.getElementById('evCount');
    var none = document.getElementById('evNone');
    var coll = new Intl.Collator(LANG === 'en' ? 'en' : 'ar', { sensitivity: 'base', numeric: true });

    /* ماركات القسم بس، مرة واحدة لكل ماركة، وبالترتيب العربي */
    var seen = {}, brands = [];
    all.forEach(function (r) { if (!seen[r.b.id]) { seen[r.b.id] = 1; brands.push(r.b); } });
    brands.sort(function (x, y) { return coll.compare(brandName(x), brandName(y)); });
    sb.innerHTML = '<option value="">' + esc(t('ev.all')) + '</option>' + brands.map(function (b) {
      return '<option value="' + b.id + '">' + esc(brandName(b)) + '</option>';
    }).join('');
    sb.value = st.b || '';

    function fillModels() {
      if (!sb.value) {
        sm.innerHTML = '<option value="">' + esc(t('ev.modelAll')) + '</option>';
        sm.value = '';
        sm.disabled = true;
        return;
      }
      sm.disabled = false;
      sm.innerHTML = '<option value="">' + esc(t('ev.modelAll')) + '</option>' +
        all.filter(function (r) { return r.b.id === sb.value; }).map(function (r) {
          return '<option value="' + r.m.id + '">' + esc(r.m.name) + '</option>';
        }).join('');
      sm.value = st.m || '';
      if (sm.value !== (st.m || '')) sm.value = '';
    }

    function paint() {
      var word = norm((inp.value || '').trim());
      var hits = all.filter(function (r) {
        if (sb.value && r.b.id !== sb.value) return false;
        if (sm.value && r.m.id !== sm.value) return false;
        if (!word) return true;
        return textHit(norm([brandName(r.b), r.b.name, r.b.ar, r.m.name, r.m.ar].join(' ')), word);
      });
      cnt.innerHTML = '<b>' + hits.length + '</b> ' + esc(t('ev.count'));
      grid.innerHTML = hits.map(function (r) {
        return '<a class="sp-card" href="#/kit/' + r.b.id + '/' + r.m.id + '">' +
          twoLine(r.b, r.m, 'sp-name') +
          '<span class="sp-years" dir="ltr">' + esc(windowLabel(r.m) || yearsLabel(r.m) || '') + '</span></a>';
      }).join('');
      grid.hidden = !hits.length;
      none.hidden = !!hits.length;
    }

    sb.addEventListener('change', function () { st.m = ''; fillModels(); paint(); });
    sm.addEventListener('change', paint);
    inp.addEventListener('input', paint);
    var f = document.getElementById('evForm');
    if (f) f.addEventListener('submit', function (e) { e.preventDefault(); paint(); });
    fillModels();
    paint();
  }

  function searchResultsHTML(q) {
    var result = searchModels(q);
    if (!result.rows.length) return emptyCustomHTML(t('search.none'), q);
    return (result.approximate ? '<p class="sr-empty" role="status">' + esc(t('search.approx')) + '</p>' : '') + result.rows.map(function (r) {
      return '<a class="sr-item" href="#/kit/' + r.b.id + '/' + r.m.id + '">' +
        '<span>' + twoLine(r.b, r.m, 'sr-name') + '</span>' +
        '<span class="sr-years">' + esc(windowLabel(r.m) || yearsLabel(r.m) || t('askYear')) + '</span></a>';
    }).join('');
  }

  /* البحث في الهيدر: خانة على الديسكتوب وزر بيفتح شيت على الموبايل */
  function bindHeadSearch() {
    var input = document.getElementById('headSearch');
    var box = document.getElementById('headSearchResults');
    var btn = document.getElementById('headSearchBtn');
    var sheet = document.getElementById('searchSheet');
    var sInput = document.getElementById('sheetSearch');
    var sRes = document.getElementById('sheetResults');
    var sClose = document.getElementById('sheetClose');

    function close() {
      if (!sheet) return;
      sheet.hidden = true;
      document.body.classList.remove('sheet-open');
    }

    function wire(inp, out) {
      if (!inp || !out) return;
      inp.addEventListener('input', function () {
        var q = inp.value.trim();
        if (!q) { out.hidden = true; out.innerHTML = ''; return; }
        out.innerHTML = searchResultsHTML(q);
        out.hidden = false;
      });
      inp.addEventListener('keydown', function (e) {
        if (e.key !== 'Enter') return;
        var first = out.querySelector('.sr-item');
        if (first) {
          goPath(first.getAttribute('href'));
          out.hidden = true;
          inp.value = '';
          close();
        }
      });
    }
    wire(input, box);
    wire(sInput, sRes);

    if (btn) btn.addEventListener('click', function () {
      /* The home brands section is hidden. The icon must reach the real form. */
      var h = searchHash({ q: (input && input.value || '').trim() });
      if (hashForPath(location.pathname, location.search) !== h) goHash(h);
      else {
        var field = document.getElementById('spInput');
        if (field) field.focus();
      }
    });
    [].slice.call(document.querySelectorAll('.js-pick')).forEach(function (p) {
      p.addEventListener('click', function (e) { e.preventDefault(); goPath('/brands'); });
    });
    /* زرار سلايد الشحن: نفس زرار «شوف الكيت» في شريط الاختيار بالظبط */
    function hsGoKit() {
      var selGo = document.getElementById('selGo');
      if (selGo) { selGo.click(); return; }
      goPath('/search');
    }
    /* أزرار السلايدر بقت لينكات لصفحة البحث نفسها: كل واحد بيفتح البحث
       وهو محدد طريقة الاستلام اللي السلايد وعد بيها. مفيش مستمع كليك هنا:
       اللينك نفسه هو اللي بيمشي. */
    if (sClose) sClose.addEventListener('click', close);
    if (sRes) sRes.addEventListener('click', function (e) { if (e.target.closest('.sr-item')) close(); });
    document.addEventListener('keydown', function (e) { if (e.key === 'Escape') { close(); if (box) box.hidden = true; } });
    document.addEventListener('click', function (e) {
      if (box && !box.hidden && !e.target.closest('#headSearchWrap')) box.hidden = true;
    });
  }

  /* لينك القسم اللي اتشال نصه (مفيش مصدر) ميسيبش سهم لوحده */
  function hideEmptyLinks() {
    [].slice.call(document.querySelectorAll('.sec-link, .grid-promise, .chip')).forEach(function (a) {
      var txt = (a.textContent || '').replace(/\s+/g, '');
      a.style.display = txt ? '' : 'none';
    });
  }

  function bindSearch() {
    var input = document.getElementById('search');
    var box = document.getElementById('searchResults');
    var grid = document.getElementById('brandGrid');
    if (!input || !box || !grid) return;

    input.addEventListener('input', function () {
      var q = input.value.trim();
      if (!q) {
        box.hidden = true;
        box.innerHTML = '';
        grid.hidden = false;
        return;
      }
      grid.hidden = true;
      box.hidden = false;
      box.innerHTML = searchResultsHTML(q);
    });
  }

  function diagSlots() {
    return (window.INSHIELD_DIAGRAM ? window.INSHIELD_DIAGRAM.slots : []).filter(function (s) { return s.eligible !== false; });
  }
  function slotName(id) {
    var all = diagSlots();
    for (var i = 0; i < all.length; i++) if (all[i].id === id) return LANG === 'en' ? all[i].en : all[i].ar;
    return '';
  }
  function slotNo(id) {
    var all = diagSlots();
    for (var i = 0; i < all.length; i++) if (all[i].id === id) return i + 1;
    return 0;
  }

  /* كارت الموديل: صورة جوه العربية وبعدها بوكس البيانات تحتها.
     الموديل اللي ملهوش صورة بياخد مكان فاضي واضح - مش صورة عربية تانية. */
  /* حالة الكارت: عندنا كيت مسجل للعربية دي ولا لأ. الحالتين دول بس،
     والفرق بينهم باين من غير دوسة: كيت = صورة أو رسم على خلفية غامقة،
     مفيش كيت = كارت بالحروف على ورقة فاتحة و«اسألنا». */
  function tileState(m) { return orderableKitCount(m) ? 'kit' : 'ask'; }

  /* الرسم على الكارت بس لما فيه كيت مسجل. مفيش كيت = مفيش رسم خالص.
     مفاتيح القطع وأرقامها مكانها صفحة الكيت، مش على كارت بحجم إيد. */
  function kitTileArt(m) {
    if (!drawModel(m)) return '';
    /* الكارت بيرسم الكيت اللي بنقصه فعلاً: اتحاد قطع صفوف الكيت المسجلة.
       مفيش صفوف (رسم من طابور الرسم) = خريطة القطع كلها. */
    var ids = [];
    orderableKits(m).forEach(function (k) {
      if (k.drawingOff) return;          /* فئة مالهاش رسم، حتى لو الموديل ليه */
      (k.slots || []).forEach(function (id) { if (ids.indexOf(id) === -1) ids.push(id); });
    });
    if (!ids.length) {
      ids = diagSlots().filter(function (s) { return slotState(m, s.id) !== 'absent'; })
        .map(function (s) { return s.id; });
    }
    var art = (window.INSHIELD_DIAGRAM || { render: function () { return ''; } })
      .render(m || {}, { lang: LANG, active: ids, plain: true, mark: true });
    return '<span class="mc-kit-art">' + art + '</span>';
  }

  /* آخر الكارت مش سعر: طرق التواصل الأربعة اللي صاحب المحل سمّاها.
     صغيرة وهادية، عشان الاسم والرسم يفضلوا هم اللي بيتقروا الأول. */
  /* اتشالت من الكروت: كل كارت موديل كان بيكرر «WhatsApp · Facebook · الرقم» كنص
     تحت الصورة، ٦٧٧ مرة في شبكة الموديلات. القاعدة اللي اتفقنا عليها: وسيلة
     التواصل أيقونات بس، ومكانها ثابت في الشريط السفلي. الكارت بيرجّع فاضي،
     والنداءات زي ما هي. */
  function contactRow() {
    return '';
    /* eslint-disable no-unreachable */
    var c = (window.INSHIELD_CONFIG && window.INSHIELD_CONFIG.contact) || {};
    var wa = c.whatsapp ? '<a class="mc-c" href="https://wa.me/' + esc(c.whatsapp) + '" target="_blank" rel="noopener" aria-label="WhatsApp">WhatsApp</a>' : '';
    var tel = c.phoneIntl ? '<a class="mc-c" href="tel:' + esc(c.phoneIntl) + '" aria-label="' + esc(c.phoneDisplay) + '" dir="ltr">' + esc(c.phoneDisplay) + '</a>' : '';
    var fb = c.facebook ? '<a class="mc-c" href="' + esc(c.facebook) + '" target="_blank" rel="noopener" aria-label="Facebook">Facebook</a>' : '';
    if (!wa && !tel && !fb) return '';
    return '<span class="mc-contacts">' +
      '<img class="mc-logo" src="' + MARK_SRC + '" alt="" aria-hidden="true">' +
      wa + fb + tel + '</span>';
  }

  /* مفيش صورة ومفيش كيت: كارت بالحروف. الاسم هو الصورة، و«اسألنا» هي اللي بيقوله.
     مفيش رسم بديل ومفيش صورة عربية تانية. */
  function typeBody(r, lab, noteKey, noAsk, noBrand) {
    return '<span class="mc-type">' +
      twoLine(r.b, r.m, 'mt-name') +
      (noteKey ? '<span class="mt-note">' + t(noteKey) + '</span>' : '') +
      '<span class="mt-foot">' + (noAsk ? '' : '<span class="mt-ask">' + t('ask.cta') + '</span>') +
      (lab ? '<span class="mt-years"><bdi dir="ltr">' + esc(lab) + '</bdi></span>' : '') +
      '</span></span>';
  }

  /* صورة الفئة صورة للموديل برضه: لو مفيش صورة على الموديل نفسه نستخدم صورة الفئة */
  /* الرسم بتاع الموديل نفسه بس: القطع اللي جوه سجله.
     مفيش قطع = مفيش رسم، والكارت بيقول «اسألنا» بدل رسم مش بتاعه. */
  function hasOwnDrawing(m) {
    return !!(m && m.slots && m.slots.length);
  }

  /* قص صورة الصالون لكل مقاس، بيتظبط من اللوحة. نفس متغيرات قص الجاليري. */
  function photoCropOf(m) {
    var c = m && m.interiorCrop;
    if (!c || typeof c !== 'object') return null;
    var n = function (v, d) { v = Number(v); return isFinite(v) ? v : d; };
    var one = function (o) {
      o = o && typeof o === 'object' ? o : {};
      return { x: Math.max(0, Math.min(100, n(o.x, 50))), y: Math.max(0, Math.min(100, n(o.y, 50))), z: Math.max(1, Math.min(2.5, n(o.z, 1))) };
    };
    var a = one(c.m), b = one(c.d);
    if (a.x === 50 && a.y === 50 && a.z === 1 && b.x === 50 && b.y === 50 && b.z === 1) return null;
    return ' style="--cxm:' + a.x + '%;--cym:' + a.y + '%;--czm:' + a.z + ';--cxd:' + b.x + '%;--cyd:' + b.y + '%;--czd:' + b.z + '"';
  }

  function modelPhoto(m) {
    /* photoUnusable حكم على الصورة نفسها: الكارت بيطيعه حتى لو الملف موجود،
       عشان أي حد يرفع الصورة تاني ما يلغيش الحكم من غير ما يعرف. */
    if (m && m.photoUnusable) return '';
    if (m && m.interior) return m.interior;
    /* مفيش صورة صالون: صورة العربية من برّه هي اللي بتتعرض، ومكتوب تحتها
       «العربية» مش «الصالون». */
    if (m && m.exterior) return m.exterior;
    var vs = (m && m.variants) || [];
    for (var i = 0; i < vs.length; i++) if (vs[i] && vs[i].interior) return vs[i].interior;
    return '';
  }

  /* كارت الشبكة بياخد نسخة ٤٠٠ بكسل (webp) بدل صورة الكابينة الكبيرة:
     نفس الصورة بنفس النسبة، بس ٣٠-٦٠ كيلو بدل ٢٠٠. صفحة الكيت بتفضل
     على الملف الكبير لأنها بتتعرض بحجم أكبر. */
  function cardPhoto(src) {
    if (!src) return '';
    /* الرابط ممكن ييجي بـ?v=N عشان الكاش. النسخة تفضل على المصغّرة كمان،
       وإلا الكارت بيرجع للصورة الكبيرة وبيتقل. */
    var q = '', base = src, qi = src.indexOf('?');
    if (qi > -1) { q = src.slice(qi); base = src.slice(0, qi); }
    var m = /^assets\/img\/interiors\/([^\/]+)\.(?:jpe?g|png|webp)$/i.exec(base);
    if (!m) return src;
    return '/assets/img/interiors/s/' + m[1] + '.webp' + q;
  }
  var CARD_SEQ = 0;

  /* معالج فشل صورة الكارت. كان inline onerror على الصورة نفسها، والسياسة
     script-src 'self' بتمنع أي inline handler، فالكود ده ما كانش بيتنفّذ
     خالص في الإنتاج: كارت صورته 404 كان بيسيب مربع فاضي.
     الترتيب: نعيد المصغّرة مرة واحدة بكويري جديد، وبعدها بس نرجع للـ JPEG
     الكامل (حوالي 20 ضعف البايتات)، ولو الاتنين فشلوا الكارت يبقى كارت فهرس. */
  document.addEventListener('error', function (e) {
    var img = e.target;
    if (!img || img.tagName !== 'IMG') return;
    if (img.hasAttribute('data-pgfail')) {
      img.style.display = 'none';
      var pp = img.parentNode;
      if (pp) pp.classList.add('is-nofig');
      return;
    }
    if (!img.hasAttribute('data-full')) return;
    var full = img.getAttribute('data-full') || '';
    if (img.getAttribute('data-retried')) {
      if (full) { img.src = full; }
      else {
        img.style.visibility = 'hidden';
        var c1 = img.closest('.model-card');
        if (c1 && !c1.querySelector('.mc-draw')) c1.classList.add('is-nocard');
      }
      return;
    }
    if (full && String(img.src).indexOf('/interiors/s/') > -1) {
      img.setAttribute('data-retried', '1');
      img.src = img.src + (img.src.indexOf('?') > -1 ? '&' : '?') + 'r=' + Date.now();
      return;
    }
    img.style.visibility = 'hidden';
    var c2 = img.closest('.model-card');
    if (c2 && !c2.querySelector('.mc-draw')) c2.classList.add('is-nocard');
  }, true);

  function modelTile(r, label, noBrand) {
    var src = modelPhoto(r.m);
    var cardSrc = cardPhoto(src);
    var eager = (CARD_SEQ++ < 4);
    var lab = label === undefined ? (windowLabel(r.m) || yearsLabel(r.m)) : label;
    var st = tileState(r.m);
    /* صف المتجر: الكارت حروف، وفوقه الصفحة المركّبة لو اللجنة ودّعتها.
       مفيش رسم بديل بيتولّد من غير قطع موثّقة. */
    var pgTile = pageFor(r.b, r.m, null);
    /* الصورة أولاً: المدير طلب صورة كابينة على كارت كل عربية، فالرسم بيلزم
       صفحة الموديل بس. الصورة بتغلب الرسم، والرسم بيغلب «اسألنا». */
    if (!src && r.m.handle && pgTile && pgTile.png) {
      var pg = pgTile;
      /* في وضع الشبكة المضغوطة، png هو ملف الشبكة نفسه: الكارت لازم يعرض
         خليته هو، مش الصفحة كلها. pageMediaHTML بيعمل ده للصورة والخلية. */
      return '<div class="model-card is-kit">' +
        '<a class="mc-hit" href="#/kit/' + r.b.id + '/' + r.m.id + '" aria-label="' + esc(r.b.ar + ' ' + (r.m.nameAr || r.m.name)) + '"></a>' +
        '<span class="mc-photo is-pg">' + pageFullImg(pg) + '</span>' +
        typeBody(r, lab, '', true, noBrand) + contactRow() + '</div>';
    }
    /* photoUnusable بيمنع الصورة بس. الرسم بيفضل لأنه بيوصف كيت مسجل، مش صورة كابينة.
       اللي بيمنع الرسم حاجة تانية: فئة بتحمل drawingOff. */
    /* صفحة الماركة: الرسم هو اللي بيملا الكارت. لغاية ما يوصل رسم الموديل،
       الكارت بيقول حالته بدل ما يعرض رسم عام مش بتاعه. */
    var own = hasOwnDrawing(r.m);
    var art = cardSrc
      ? '<img width="558" height="370" ' + (eager ? 'loading="eager" fetchpriority="high"' : 'loading="lazy"') + ' decoding="async" src="' + esc(cardSrc) + '" data-full="' + esc(src) + '" alt="' + esc(r.b.ar + ' ' + (r.m.nameAr || r.m.name)) + '">' +
        (own ? '<span class="mc-draw" aria-hidden="true">' + kitTileArt(r.m) + '</span>' : '') +
        '<span class="ph-mark" aria-hidden="true"><img src="' + MARK_SRC + '" alt=""></span>'
      : (noBrand || !own ? '' : kitTileArt(r.m));
    /* مفيش صورة ومفيش رسم (المدير شال الموديل من الرسم): كارت فهرس، مش فراغ */
    if (!art) {
      /* مفيش رسم ومفيش صورة: كارت مقصود، مش سطر في جدول.
         الاسم والسنين وحالة واحدة صريحة: الرسم بيتجهز. */
      return '<div class="model-card is-drawing">' +
        '<a class="mc-hit" href="#/kit/' + r.b.id + '/' + r.m.id + '" aria-label="' + esc(r.b.ar + ' ' + (r.m.nameAr || r.m.name)) + '"></a>' +
        '<span class="mc-draw" aria-hidden="true"><img src="/assets/img/hero/mark-96.png" alt=""></span>' +
        '<span class="mc-body">' +
        twoLine(r.b, r.m, 'mc-nm') +
        (lab ? '<span class="m-years">' + esc(lab) + '</span>' : '') +
        '<span class="m-ask">' + t('ask.cta') + '</span>' +
        '</span>' + contactRow() + '</div>';
    }
    return '<div class="model-card is-' + st + '">' +
      '<a class="mc-hit" href="#/kit/' + r.b.id + '/' + r.m.id + '" aria-label="' + esc(r.b.ar + ' ' + (r.m.nameAr || r.m.name)) + '"></a>' +
      '<span class="mc-photo' + (src ? (own ? ' has-swap' : '') : ' mc-kit') + '">' + art + '</span>' +
      '<span class="mc-body">' +
      twoLine(r.b, r.m, 'mc-nm') +
      (st === 'ask'
        ? '<span class="m-ask">' + t('ask.cta') + '</span>' +
          (lab ? '<span class="m-years is-ask">' + esc(lab) + '</span>' : '')
        : (lab ? '<span class="m-years is-kit">' + esc(lab) + '</span>' : '')) +
      '</span>' + contactRow() + '</div>';
  }

  /* ---------------- brand page ---------------- */
  /* صفحة الماركات: كل الماركات في كروت، وكل كارت فيه لوجو الماركة نفسها.
     اللينك في الناف كان بيقفز لقسم في الصفحة الرئيسية، والقفزة كانت بتفشل
     (بتتنفذ قبل الرسم) فالزائر ما كانش بيشوف حاجة. صفحة حقيقية مش محتاجة قفزة. */
  function renderBrands() {
    var host = document.getElementById('view-app');
    var list = CAT.brands.slice().sort(function (x, y) {
      return String(x.ar || x.name || '').localeCompare(String(y.ar || y.name || ''), 'ar');
    });
    host.innerHTML =
      '<div class="wrap page page-brands">' +
      '<nav class="crumb"><a href="#/">' + t('crumb.home') + '</a><span>›</span><span>' + esc(t('nav.brands')) + '</span></nav>' +
      '<header class="page-head"><h1>' + esc(t('brands.h2')) + '</h1>' +
      '<p class="page-sub">' + esc(t('brands.p')) + '</p></header>' +
      /* show-all: القاعدة العامة بتخفي الكروت بعد الـ18 في الصفحة الرئيسية
         لحد ما الزائر يدوس «كل الماركات». صفحة الماركات كلها ماركات. */
      '<div class="brand-grid show-all">' + list.map(function (b) {
        return '<a class="brand-card" href="#/brand/' + b.id + '">' +
          brandMark(b.id) +
          (LANG === 'en' ? '' : '<span class="ar">' + esc(b.ar) + '</span>') +
          '<span class="en">' + esc(b.name) + '</span>' +
          '<span class="cnt">' + b.models.length + ' ' + countT('count.models', b.models.length) + '</span>' +
          '</a>';
      }).join('') + '</div>' +
      '</div>';
    document.title = t('nav.brands') + ' · InShield';
    window.scrollTo(0, 0);
  }

  function renderBrand(id) {
    var b = brandById[id];
    var host = document.getElementById('view-app');
    if (!b) { host.innerHTML = notFound(); return; }
    var sub = CATALOGUE_STALE ? t('brand.subStale') : t('brand.sub', { n: b.models.length });

    host.innerHTML =
      '<div class="wrap page">' +
      '<nav class="crumb"><a href="#/">' + t('crumb.home') + '</a><span>›</span>' +
      (t('crumb.brands') ? '<a href="#/brands">' + t('crumb.brands') + '</a><span>›</span>' : '') + '<span>' + esc(brandName(b)) + '</span></nav>' +
      /* 53 ماركة في التصدير اسمها العربي هو نفسه اللاتيني. لما يكونوا نفس الحاجة بنكتبه مرة واحدة. */
      '<header class="page-head is-brand-page"><div class="page-mark">' + brandMark(b.id) + '</div><h1>' + esc(b.ar) + (b.ar === b.name ? ''
        : ' <span style="color:#8ea79a;font-weight:700;font-size:.6em">' + esc(b.name) + '</span>') + '</h1>' +
      '<p class="sub">' + esc(sub) + '</p></header>' +
      '<div class="search-wrap"><svg class="search-ico" viewBox="0 0 24 24" aria-hidden="true"><path d="M10 4a6 6 0 1 1 0 12 6 6 0 0 1 0-12Zm0-2a8 8 0 1 0 4.9 14.3l4.4 4.4 1.4-1.4-4.4-4.4A8 8 0 0 0 10 2Z"/></svg>' +
      '<input id="modelSearch" type="search" autocomplete="off" placeholder="' + esc(t('brand.modelSearch', { b: brandName(b) })) + '" aria-label="' + esc(t('brand.modelSearch', { b: brandName(b) })) + '"></div>' +
      (function () {
        var counts = {};
        b.models.forEach(function (m) {
          for (var y = WINDOW[0]; y <= WINDOW[1]; y++) if (coversYear(m, y)) counts[y] = (counts[y] || 0) + 1;
        });
        var keys = Object.keys(counts).sort(function (x, y) { return y - x; });
        if (!keys.length) return '';
        /* السنين ورا بعضها من الأحدث، و«الكل» في الآخر، والأعمدة متساوية
           عشان الصفوف تنزل مستوية على الموبايل. */
        var n = keys.length + 1;
        var cols = n <= 4 ? n : (n % 3 === 0 ? 3 : (n % 4 === 0 ? 4 : 3));
        return '<div class="chips" id="brandYearFilter" style="--ycols:' + cols + '">' +
          '<button type="button" class="chip is-on" data-year="all">' + t('filter.all') + '</button>' +
          keys.map(function (y) {
            return '<button type="button" class="chip" data-year="' + y + '">' + y +
              (CATALOGUE_STALE ? '' : '<span class="chip-n">' + counts[y] + '</span>') + '</button>';
          }).join('') + '</div>';
      })() +
      '<p class="grid-promise">' + t('grid.promise') + '</p>' +
      '<div class="model-grid" id="modelGrid"></div>' +
      '<div id="modelSentinel" aria-hidden="true"></div>' +
      /* مفيش باب زيادة على صفحة الماركة: كل كارت فيها بيوصل لبابه، والباب
         المتكرر على كل صفحة بيفقد معناه. */
      '</div>';

    bindContactLinks(host);

    /* الكروت بتترسم على دفعات: أول شاشة بتتحمل الأول، والباقي بيوصل وانت بتنزل.
       الترتيب والمنظر زي ما هما، بس الصفحة بتفتح أسرع. */
    /* أبجدي زي ما طلب: b.models مرتبة مرة واحدة في buildIndex بمقارن عربي،
       والترتيب ده بيتحافظ عليه هنا. */
    var ordered = b.models.slice();
    var shownTiles = 0, CHUNK = 24, io = null;
    function growTiles(all) {
      var grid = document.getElementById('modelGrid');
      if (!grid) return;
      var next = all ? ordered.slice(shownTiles) : ordered.slice(shownTiles, shownTiles + CHUNK);
      if (!next.length) { if (io) { io.disconnect(); io = null; } return; }
      grid.insertAdjacentHTML('beforeend', next.map(function (m) { return modelTile({ b: b, m: m }, undefined, true); }).join(''));
      shownTiles += next.length;
      if (shownTiles >= ordered.length && io) { io.disconnect(); io = null; }
    }
    growTiles(false);
    var sentinel = document.getElementById('modelSentinel');
    if (sentinel && 'IntersectionObserver' in window && ordered.length > CHUNK) {
      io = new IntersectionObserver(function (es) {
        for (var i = 0; i < es.length; i++) if (es[i].isIntersecting) growTiles(false);
      }, { rootMargin: '700px 0px' });
      io.observe(sentinel);
    }

    var yf = document.getElementById('brandYearFilter');
    var ms = document.getElementById('modelSearch');
    var activeYear = 0;
    var status = host.querySelector('.page-head .sub');
    status.setAttribute('role', 'status');
    var brandRows = ordered.map(function (m) { return { b: b, m: m }; });
    function paintBrand() {
      growTiles(true);
      var result = searchAll(ms.value, brandRows, true);
      var matching = new Set(result.rows.map(function (r) { return r.m; }));
      var counts = new Map();
      result.rows.forEach(function (r) {
        windowYears(r.m).forEach(function (y) { counts.set(y, (counts.get(y) || 0) + 1); });
      });
      if (yf) [].forEach.call(yf.querySelectorAll('.chip'), function (chip) {
        var y = Number(chip.getAttribute('data-year')) || 0;
        chip.classList.toggle('is-on', activeYear === y);
        var count = chip.querySelector('.chip-n');
        if (count) count.textContent = counts.get(y) || 0;
      });
      var n = 0;
      [].forEach.call(host.querySelectorAll('#modelGrid .model-card'), function (card, i) {
        var m = ordered[i];
        var visible = matching.has(m) && (!activeYear || coversYear(m, activeYear));
        card.style.display = visible ? '' : 'none';
        if (visible) n++;
      });
      status.textContent = CATALOGUE_STALE ? sub : (activeYear || ms.value.trim() ?
        n + ' ' + (LANG === 'en' && n === 1 ? 'result' : t('search.count')) : sub);
      if (n && result.approximate) status.textContent += ' · ' + t('search.approx');
    }
    if (yf) yf.addEventListener('click', function (e) {
      var btn = e.target.closest('.chip');
      if (!btn) return;
      activeYear = Number(btn.getAttribute('data-year')) || 0;
      paintBrand();
    });
    ms.addEventListener('input', paintBrand);
  }

  /* ---------------- model page ---------------- */
  /* ================= موديل من غير كيت مسجل =================
     الصفحة بتقول اللي نعرفه وبس: الاسم، الصورة لو عندنا واحدة، السنين لو
     متوثقة، وباب «اسألنا» اللي بيفتح واتساب باللي الصفحة عارفاه.
     مفيش رسم، ومفيش كيت، ومفيش وعد إننا بنعمل العربية دي. */
  function askMessage(b, m) {
    var lines = ['السلام عليكم، عايز أسأل على كيت حماية داخلية'];
    lines.push(((b.ar || '') + ' ' + (m.ar || '')).replace(/\s+/g, ' ').trim() + ' ' + (m.nameAr || m.name));
    var ys = modelYearsOf(m);
    if (ys.length) lines.push('السنة: ' + rangesBi(ys).ar);
    return lines.join('\n');
  }

  function askPage(b, m) {
    var nameAr = ((b.ar || '') + ' ' + (m.ar || '')).replace(/\s+/g, ' ').trim();
    var photo = modelPhoto(m);
    var ys = modelYearsOf(m);
    var yearsTxt = ys.length ? rangesBi(ys) : null;
    /* نفس الماركة، واللي عندنا كيت مسجل ليها الأول: باب تاني بدل صفحة فاضية */
    var sibs = modelsFlat.filter(function (x) { return x.b.id === b.id && x.m.id !== m.id; })
      .sort(function (x, y) { return orderableKitCount(y.m) - orderableKitCount(x.m); })
      .slice(0, 8);
    return '<div class="wrap page">' +
      '<nav class="crumb"><a href="#/">' + t('crumb.home') + '</a><span>\u203a</span>' +
      '<a href="#/brand/' + b.id + '">' + esc(brandName(b)) + '</a><span>\u203a</span>' +
      '<span dir="ltr">' + esc(m.name) + '</span></nav>' +
      '<section class="ask-panel' + (photo || !drawModel(m) ? ' is-solo' : '') + '">' +
      '<div class="ap-txt">' +
      '<h1 class="ap-name">' +
      (LANG === 'en'
        ? '<span class="ap-en" dir="ltr">' + esc(latLine(b, m)) + '</span>'
        : '<span class="ap-ar">' + esc(arLine(b, m)) + '</span>' +
          '<span class="ap-en" dir="ltr">' + esc(latLine(b, m)) + '</span>') + '</h1>' +
      '<p class="ap-years">' + (yearsTxt ? bi(yearsTxt.ar, yearsTxt.en) : t('ask.years')) + '</p>' +
      '<p class="ap-line">' + t('ask.line') + '</p>' +
      '<div class="ap-acts">' +
      '<a class="btn btn-wa ap-go" href="' + esc(waHref(askMessage(b, m))) + '" rel="noopener" target="_blank">' +
      ICON.wa + '<span>' + t('ask.wa') + '</span></a>' +
      '<a class="ki-act" data-tel href="#" aria-label="' + esc(t('cta.call')) + '">' + ICON.call + '</a>' +
      '<a class="ki-act" data-fb href="#" rel="noopener" target="_blank" aria-label="' + esc(t('cta.facebook')) + '">' + ICON.fb + '</a>' +
      '</div>' +
      '<p class="ap-back"><a href="#/brand/' + b.id + '">' + t('ask.back', { b: b.ar }) + '</a></p>' +
      '</div>' +
      (photo
        ? '<div class="ap-photo"><img src="' + esc(photo) + '" alt="' + esc(nameAr + ' ' + m.name) + '"></div>'
        : (drawModel(m)
            ? '<figure class="ap-art">' + kitTileArt(m) +
              '<figcaption>' + t('ask.artcap') + '</figcaption></figure>'
            : '<p class="ap-note">' + bi('الرسم لسه مش منشور للموديل ده، اسألنا عليه على واتساب.',
                'No drawing is published for this model yet. Ask us on WhatsApp.') + '</p>')) +
      '</section>' +
      (sibs.length
        ? '<section class="block"><div class="m-head"><h2>' + t('ask.more', { b: b.ar }) + '</h2></div>' +
          '<div class="model-grid">' + sibs.map(function (r) { return modelTile(r, undefined, true); }).join('') + '</div></section>'
        : '') +
      '</div>';
  }

  /* ================= صفحة النتيجة: كارت لكل كيت =================
     الكيت = أمر القص. الفئة اللي بتغير القطع = كيت لوحده. الموديل اللي
     مفيهوش فئات مسجلة = كيت واحد بيغطي كل الفئات. */

  function rangesBi(list) {
    var en = list.map(function (r) {
      if (r[1] == null) return 'From ' + r[0];
      return r[0] === r[1] ? String(r[0]) : r[0] + '\u2013' + r[1];
    }).join(', ');
    var ar = list.map(function (r) {
      if (r[1] == null) return '\u0645\u0646 ' + String(r[0]) + ' \u0648\u0637\u0627\u0644\u0639';
      return r[0] === r[1] ? String(r[0]) : '\u2066' + String(r[0]) + '\u2013' + String(r[1]) + '\u2069';
    }).join('\u060c ');
    return { ar: ar, en: en };
  }

  /* الكيت = صف حقيقي في جدول الكيتات، للفئة والسنة بتاعته.
     مفيش صف = مفيش كيت، ومفيش رسم. مفيش كيت قياسي ومفيش «كل الفئات» بديل. */
  function hasKit(m) { return !!((m && m.kitRows) || []).length; }

  /* صف الكيت بيتـرسم بس لو قطعه متأكدة. الصف اللي قطعه مش متأكدة كيت موجود
     من ناحية الورق، بس مش بنعرف قطعه، فرسمه يبقى اختراع. */
  function kitDrawable(k) { return !!(k && k.conf && k.conf.length); }

  function kitsFor(m) {
    return ((m && m.kitRows) || []).map(function (r, i) {
      var yf = Number(r.yf);
      var yt = (r.yt === 'unconfirmed' || r.yt === '' || r.yt == null) ? null : Number(r.yt);
      return {
        id: r.v || ('kit-' + (i + 1)),
        ar: r.v || '', en: r.v || '',
        slots: (r.draw || []).slice(),
        conf: (r.conf || []).slice(),
        years: [yf, yt],
        openEnded: !yt,
        drawingOff: r.drawingOff || '',
        merge: (r.merge || []).map(function (g) { return g.slice(); }),
        verified: true,
        interior: r.interior || null,
        row: r
      };
    });
  }

  /* علمين منفصلين، وبيتقروا من مكانين مختلفين:
     drawModel   = نرسم الموديل. الرسم صورة للعربية وأماكن القطع، مش وعد بكيت.
     isOrderable = فيه صف كيت حقيقي للفئة والسنة دي. الزرار والطلب بس عليه.
     لو المدير شال صف كيت، الزرار بيمشي والرسم بيفضل. لو شال الموديل نفسه
     (أو حطّ noDraw)، الكارت بيبقى كارت فهرس ومش بيسيب فراغ في الشبكة. */
  function drawModel(m) {
    if (!m || m.noDraw) return false;
    /* رسم عربية من طابور الرسم (مش كيت) بيتفعّل من الداتا بعلامة واحدة */
    if (m.drawing === true) return true;
    /* الرسم الوحيد اللي عندنا هو رسم كيت مسجل، فبيظهر بس للموديل اللي ليه كيت */
    return orderableKitCount(m) > 0;
  }
  /* صف المتجر: الكيت موجود من ناحية الورق (handle)، حتى لو الرسم لسه ما اتركّبش.
     kitDrawable بيفضل شرط الرسم نفسه، مش شرط وجود الكيت. */
  function isOrderable(k) { return kitDrawable(k) || !!(k.row && k.row.handle); }
  function orderableKits(m) { return kitsFor(m).filter(isOrderable); }
  function orderableKitCount(m) { return orderableKits(m).length; }

  function kpStageHTML(m) {
    /* الصورة بديل مؤقت: مفيش دبابيس على عربية مش بتاعت الموديل.
       أسماء القطع بكلماته تحت الصورة، والدبابيس بتيجي مع الرسم الحقيقي.
       ولو العربية ليها صورة حقيقية (صالون، أو من برّه لو مفيش صالون) هي
       اللي بتقف في المكان، والمسرح يبقى آخر حل. */
    var ph = modelPhoto(m);
    if (ph) {
      return '<img class="km-page is-full" src="' + esc(ph) + '" alt="' +
        esc(((m && m.name) || '')) + '" width="1200" height="800" loading="lazy" decoding="async">';
    }
    var PIECES = [
      ['\u0634\u0627\u0634\u0627\u062a', 'Screens'],
      ['\u0639\u062f\u0627\u062f\u0627\u062a', 'Gauges'],
      ['\u0628\u064a\u0627\u0646\u0648 \u0628\u0644\u0627\u0643', 'Piano black']
    ];
    return '<div class="kp-stage">' +
      '<img class="kp-stage-img" src="/assets/img/hero/car-1.jpg" alt="" width="1080" height="1920">' +
      '</div>';
  }

  /* تفصيل الكيت: القطع التلاتة كشريط كامل العرض تحت الصورة */
  function kpBreakHTML() {
    return '<div class="kp-break">' +
      '<p class="kp-break-h">' + bi('\u062a\u0641\u0635\u064a\u0644 \u0627\u0644\u0643\u064a\u062a', 'What the kit covers') + '</p>' +
      '<div class="kp-break-grid">' +
      PIECES_ALL.map(function (p3) {
        return '<a class="kp-piece" href="#/search?c=' + p3.id + '">' +
          '<span class="kp-piece-art" aria-hidden="true">' + pieceArt(p3) + '</span>' +
          '<span class="kp-piece-n">' + esc(pieceName(p3)) + '</span>' +
          (LANG === 'en' ? '' : '<span class="kp-piece-l" dir="ltr">' + esc(p3.en) + '</span>') +
          '</a>';
      }).join('') +
      '</div></div>';
  }

  /* نص الواتساب: اسم الكيت زي ما هو في الشيت، من غير أي زيادة */
  function kitWaText(b, m, withPieces, trim) {
    /* علامات الاتجاه الخفية (U+2066..U+2069) بتتحط في العرض على الصفحة، ومكانها
       مش في نص رسالة واتساب: الزائر بيشوفها مربع فاضي أو حرف غريب، ومش عارف
       يمسحها. الرسالة بتاخد السنة بأرقامها وبس. */
    var yrs = yearsLabel(m).replace(/[\u2066-\u2069]/g, '');
    /* withPieces: الأزرار اللي برّه شبكة القطع (زي زر واتساب اللي جنب الحفظ)
       بتبعت قايمة القطع معاها. شبكة القطع نفسها بتبعت المختار بس. */
    var extra = '';
    /* الفئة جزء من الكيت: بتتبعت مع الرسالة زي السنة. */
    if (trim) extra += '\n' + (LANG === 'en' ? 'Trim: ' : 'الفئة: ') + trim;
    if (withPieces) {
      var ls = kitPieceLinesAll(m);
      if (ls.length) extra += '\n' + (LANG === 'en' ? 'Pieces:' : 'القطع:') + '\n' + ls.join('\n');
    }
    if (LANG === 'en') return 'Hello, I would like the interior protection kit\n' + b.name + ' ' + m.name + (yrs ? ' \u00b7 ' + yrs : '') + extra;
    return '\u0627\u0644\u0633\u0644\u0627\u0645 \u0639\u0644\u064a\u0643\u0645\u060c \u0639\u0627\u064a\u0632 \u0643\u064a\u062a \u062d\u0645\u0627\u064a\u0629 \u062f\u0627\u062e\u0644\u064a\u0629\n' +
      (b.ar + ' ' + (m.nameAr || m.name)).replace(/\s+/g, ' ').trim() + (yrs ? ' \u00b7 ' + yrs : '') + extra;
  }

  /* القطع اللي في الكيت ده بالتحديد، من تفصيل الشيت بتاعه.
     الكيت اللي مالوش تفصيل مسجل بيتعرض كالحاجة الواحدة اللي هو عليها -
     مفيش قطع بتتألف ومفيش اسم بيتخترع. */
  /* القطع بتتقرا من سجل الكيت بتاع الموديل نفسه، مش من قايمة مكتوبة بإيد:
     الأول من القطع المسجلة على صفوف الكيت (draw/conf)، وبعدها من تفصيل الشيت
     اللي اترجم لصفوف الكيت. الكيت اللي مالوش أي حاجة مسجلة = مفيش قايمة. */
  function kitPieceItems(m) {
    if (!m) return null;
    /* الأول: القطع المسجلة على صف الكيت (من ليجند الحزمة)، وبرقمها على الرسم */
    var own = [];
    (m.kitRows || []).forEach(function (r) {
      (r.pieces || []).forEach(function (p2) {
        var ar = (p2.ar || '').trim(), en = (p2.en || '').trim();
        if (ar || en) own.push({ n: p2.n || '', ar: ar, en: en });
      });
    });
    if (own.length) return own;
    var ids = [];
    (m.kitRows || []).forEach(function (r) {
      (r.draw || []).concat(r.conf || []).forEach(function (id) { if (ids.indexOf(id) === -1) ids.push(id); });
    });
    if (ids.length) {
      var all = (window.INSHIELD_DIAGRAM && window.INSHIELD_DIAGRAM.slots) || [];
      var out = [];
      ids.forEach(function (id) {
        all.forEach(function (sl) { if (sl.id === id) out.push({ ar: sl.ar, en: sl.en }); });
      });
      if (out.length) return out;
    }
    var items = LEGENDS[m.handle] || null;
    if (!items || !items.length) return null;
    return items.filter(function (it) { return (it.ar || it.en || '').trim(); });
  }

  /* شبكة القطع: خلية لكل قطعة، ورقمها زي ما هو مرسوم على الرسم فوقها */
  function kpPickHTML(m) {
    var items = kitPieceItems(m);
    if (!items || !items.length) return '';
    return '<div class="kp-pick" id="kpPick">' +
      '<div class="kp-pick-head">' +
        '<button type="button" class="kp-all" id="kpAll" aria-pressed="false">' + bi('\u0627\u062e\u062a\u0627\u0631 \u0627\u0644\u0643\u0644', 'Select all') + '</button>' +
      '</div>' +
      '<div class="kp-pick-list" role="group" aria-label="' + esc(plain('قطع الكيت', 'Kit pieces')) + '">' +
      items.map(function (it) {
        var ar = (it.ar || '').trim(), en = (it.en || '').trim();
        return '<button type="button" class="kp-chip kp-cell" data-piece="' + esc((ar || en).replace(/\s+/g, ' ')) + '" aria-pressed="false">' +
          '<span class="kp-cell-n" dir="ltr">' + esc(it.n || '') + '</span>' +
          (LANG === 'en' ? '' : '<span class="kp-chip-ar">' + esc(ar || en) + '</span>') +
          '<span class="kp-chip-en" dir="ltr">' + esc(en || ar) + '</span>' +
          '</button>';
      }).join('') +
      '</div></div>';
  }

  /* الدواير بتاعت التواصل في آخر صفحة الكيت: الواتساب بيطلع بالكيت
     وبالقطع اللي العميل داس عليها، ولو مفيش حاجة متعلمة بيطلع بالكيت بس. */
  /* اختيار القطع: العميل بيدوس على القطعة، والشريط تحت بيقول اختار كام
     وبيبعت الاختيار على واتساب. مفيش أي حفظ: اللي بيعمل ريفريش بيبدأ من
     الأول، والرسالة نفسها هي اللي بتوصل، مش سيرفر. */
  /* كل قطع الكيت كسطور (الاسم + الرقم) من صفوف الموديل نفسه. بتتستخدم في
     رسالة واتساب لما مفيش اختيار: الصفحة اللي فيها شبكة قطع بتبعت المختار
     بس، واللي مفيش فيها شبكة بتبعت الكيت كامل بدل رسالة من غير قطع. */
  function kitPieceLinesAll(m) {
    var items = kitPieceItems(m) || [];
    var out = [];
    for (var i = 0; i < items.length && i < 24; i++) {
      var p2 = items[i];
      var nm = (LANG === 'en' ? (p2.en || p2.ar) : (p2.ar || p2.en)) || '';
      if (!nm) continue;
      out.push((p2.n ? p2.n + ' — ' : '') + nm);
    }
    return out;
  }

  function bindKitPick(host, b, m, baseText) {
    var box = host.querySelector('#kpPick');
    var wa = host.querySelector('.ki-contacts .ki-act.is-wa');
    if (wa) wa.setAttribute('data-wa-live', '1');
    var allBtn = host.querySelector('#kpAll');
    var bar = document.getElementById('kpBar');
    if (!bar) {
      bar = document.createElement('div');
      bar.id = 'kpBar';
      bar.className = 'kp-bar';
      bar.hidden = true;
      bar.innerHTML = '<span class="kp-bar-n" id="kpBarN"></span>' +
        '<a class="kp-bar-go" id="kpBarGo" href="#" rel="noopener" target="_blank">' +
        bi('\u0627\u0628\u0639\u062a \u0627\u062e\u062a\u064a\u0627\u0631\u0643 \u0639\u0644\u0649 \u0648\u0627\u062a\u0633\u0627\u0628', 'Send your selection on WhatsApp') + '</a>';
      document.body.appendChild(bar);
    }
    var barN = document.getElementById('kpBarN');
    var barGo = document.getElementById('kpBarGo');

    function pickedChips() {
      if (!box) return [];
      return [].slice.call(box.querySelectorAll('.kp-chip.is-on'));
    }
    /* رقم القطعة واسمها العربي، سطر لكل قطعة */
    function pieceLines() {
      return pickedChips().map(function (c) {
        var n = (c.querySelector('.kp-cell-n') || {}).textContent || '';
        var ar = (c.querySelector('.kp-chip-ar') || {}).textContent || '';
        n = n.replace(/\s+/g, ' ').trim(); ar = ar.replace(/\s+/g, ' ').trim();
        return (n ? n + ' - ' : '') + ar;
      }).filter(Boolean);
    }
    function countLabel(n) {
      if (LANG === 'en') return n === 1 ? '1 piece selected' : n + ' pieces selected';
      if (n === 1) return '\u0642\u0637\u0639\u0629 \u0648\u0627\u062d\u062f\u0629 \u0645\u062e\u062a\u0627\u0631\u0629';
      if (n === 2) return '\u0642\u0637\u0639\u062a\u064a\u0646 \u0645\u062e\u062a\u0627\u0631\u062a\u064a\u0646';
      return n + ' \u0642\u0637\u0639 \u0645\u062e\u062a\u0627\u0631\u0629';
    }
    var modes = bindModes(host, function () { paint(); });
    function paint() {
      /* من غير اختيار توصيل، الرسالة بتتبني من القطع المختارة برضه: كان
         فيه return هنا فالنص ما كانش بيتحدّث خالص والرسالة تفضل زي ما هي. */
      var lines = pieceLines();
      var parts = [];
      var ml = modes ? modes.lines() : [];
      if (ml.length) parts.push(ml.join('\n'));
      /* الفئة المختارة بتتبعت مع الرسالة من أي مكان بتبنيها. */
      var trm = trimFromUrl();
      if (trm) parts.push((LANG === 'en' ? 'Trim: ' : 'الفئة: ') + trm);
      if (lines.length) parts.push(lines.join('\n'));
      else {
        var allLines = kitPieceLinesAll(m);
        if (allLines.length) parts.push((LANG === 'en' ? 'Pieces:' : 'القطع:') + '\n' + allLines.join('\n'));
      }
      parts.push(location.href);
      var msg = baseText + '\n\n' + parts.join('\n\n');
      if (modes) modes.paint();
      var ready = lines.length > 0 && (!modes || modes.ready());
      if (wa) {
        wa.setAttribute('data-wa-text', msg);
        wa.setAttribute('href', ready ? waHref(msg) : '#');
        wa.classList.toggle('is-off', !ready);
      }
      if (bar) {
        bar.hidden = !lines.length;
        if (barN) barN.textContent = countLabel(lines.length);
        if (barGo) {
          barGo.setAttribute('href', ready ? waHref(msg) : '#');
          barGo.classList.toggle('is-off', !ready);
        }
      }
      if (allBtn) {
        var chips = box ? box.querySelectorAll('.kp-chip') : [];
        var allOn = !!chips.length && lines.length === chips.length;
        allBtn.classList.toggle('is-on', allOn);
        allBtn.setAttribute('aria-pressed', allOn ? 'true' : 'false');
      }
    }
    if (box) {
      box.addEventListener('click', function (e) {
        var c = e.target.closest ? e.target.closest('.kp-chip') : null;
        if (!c) return;
        var on = c.classList.toggle('is-on');
        c.setAttribute('aria-pressed', on ? 'true' : 'false');
        paint();
      });
    }
    if (allBtn) {
      allBtn.addEventListener('click', function () {
        var chips = [].slice.call(box ? box.querySelectorAll('.kp-chip') : []);
        var turnOn = chips.some(function (c) { return !c.classList.contains('is-on'); });
        chips.forEach(function (c) {
          c.classList.toggle('is-on', turnOn);
          c.setAttribute('aria-pressed', turnOn ? 'true' : 'false');
        });
        paint();
      });
    }
    paint();
  }

  /* صورة الصفحة كاملة على الكارت: ملف الموديل نفسه، من غير أي قص من شبكة.
     الخلية كانت بتعرض عربية تانية باسم عربية تانية - الكارت مش مكانها. */
  /* عارض الرسم: صورة البلاطة 1116 بكسل، وعرضها على الموبايل 350. التكبير هو
     الطريقة الوحيدة إن العميل يقرا الأرقام والليجند المطبوع عليها من غير ما
     نلمس رسم صاحب الموقع نفسه. الصورة بتتفتح بحجم مقروء، وتتزحلق وتتكبر. */
  function openZoom(src, alt) {
    if (!src || document.getElementById('kmZoom')) return;
    var box = document.createElement('div');
    box.id = 'kmZoom';
    box.className = 'km-zoom';
    box.setAttribute('role', 'dialog');
    box.setAttribute('aria-modal', 'true');
    box.innerHTML = '<div class="km-zoom-bar">' +
      '<button type="button" data-z="out" aria-label="' + (LANG === 'en' ? 'Zoom out' : 'تصغير') + '">−</button>' +
      '<button type="button" data-z="in" aria-label="' + (LANG === 'en' ? 'Zoom in' : 'تكبير') + '">+</button>' +
      '<button type="button" data-z="close" aria-label="' + (LANG === 'en' ? 'Close' : 'إغلاق') + '">✕</button>' +
      '</div><div class="km-zoom-pan"><img src="' + esc(src) + '" alt="' + esc(alt || '') + '"></div>';
    document.body.appendChild(box);
    var pan = box.querySelector('.km-zoom-pan');
    var im = box.querySelector('img');
    var w = Math.max(760, Math.round((window.innerWidth || 390) * 2));
    function setW(nw) {
      w = Math.min(Math.max(320, nw), 2600);
      im.style.width = w + 'px';
    }
    setW(w);
    function close() {
      box.remove();
      document.documentElement.classList.remove('km-zoom-open');
      document.removeEventListener('keydown', onKey);
    }
    function onKey(e) { if (e.key === 'Escape') close(); }
    box.querySelector('[data-z=in]').addEventListener('click', function () { setW(w * 1.3); });
    box.querySelector('[data-z=out]').addEventListener('click', function () { setW(w / 1.3); });
    box.querySelector('[data-z=close]').addEventListener('click', close);
    pan.addEventListener('click', function (e) { if (e.target === pan) close(); });
    document.addEventListener('keydown', onKey);
    document.documentElement.classList.add('km-zoom-open');
  }

  function bindZoom(host) {
    var img = host.querySelector('img');
    if (!img) return;
    host.classList.add('is-zoomable');
    host.setAttribute('role', 'button');
    host.setAttribute('tabindex', '0');
    host.setAttribute('aria-label', LANG === 'en' ? 'Open the drawing larger' : 'افتح الرسمة أكبر');
    function open() { openZoom(img.getAttribute('src'), img.getAttribute('alt') || ''); }
    host.addEventListener('click', open);
    host.addEventListener('keydown', function (e) {
      if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); open(); }
    });
  }

  /* خلفية الصفحة: عربية الصفحة نفسها، أو مفيش عربية خالص.
     كانت صورة مرسيدس واحدة ورا كل الصفحات، فصفحة بي إم دبليو وصفحة شانجان
     كان وراها مرسيدس. ممنوع عربية تتحط مكان عربية تانية، فبنستخدم صورة
     الموديل نفسه لو عنده صورة، ولو مفيش بنشيل الصورة ونخلي الخلفية سادة. */
  function setPageBg(m) {
    var box = document.querySelector('.page-bg');
    if (!box) return;
    var pic = box.querySelector('picture');
    var img = box.querySelector('.page-bg-photo');
    var src = m ? modelPhoto(m) : '';
    if (!src) {
      if (pic) pic.style.display = 'none';
      if (img) img.removeAttribute('src');
      return;
    }
    if (pic) {
      pic.style.display = '';
      var so = pic.querySelector('source');
      if (so) so.remove();          /* نسخة واحدة: صورة الموديل نفسه */
    }
    if (img && img.getAttribute('src') !== src) img.src = src;
  }

  function pageFullImg(pg, extra, forceFull, alt) {
    if (!pg || !pg.png) return '';
    var altAttr = ' alt="' + esc(alt || '') + '"';
    /* كارت مقصوص وقت البناء: ملف منفصل فيه الرسم بس، من غير شريط الليجند
       المطبوع. الليجند بيتبني من صورة الصفحة الكاملة (ab محسوب لكل صفحة). */
    var ent = pg.entry || pg;
    var cardH = ent.handle || String(pg.png).replace(/\.webp$/i, '');
    if (!forceFull && ent.card && cardH) {
      return '<img class="km-page is-full' + (extra ? ' ' + extra : '') + '" src="/assets/img/cards/' + esc(cardH) +
        '.webp?v=6"' + altAttr + ' loading="lazy" decoding="async" data-pgfail="1">';
    }
    if (ent.cardFail) return '';
    /* الكارت بيوري الرسم بس: حدود الرسم محسوبة لكل صفحة (ab = من فوق،
       ارتفاع)، فشريط الليجند المطبوع بيتقص والرسم بيكبر في نفس المربع.
       من غير أي إعادة تصدير: نفس الملف، والصورة بتتزحزح جوه الكادر. */
    var ab = pg.entry && pg.entry.ab;
    var st = '';
    if (ab && ab.length === 2 && ab[1] > 0.3) {
      var y0 = ab[0], h = ab[1];
      /* object-position بالنسبة المئوية: 0% = أعلى الصورة، 100% = أسفلها.
         عشان نبدأ من y0 ونعرض ارتفاع h، النسبة = y0 / (1 - h). */
      /* الكادر نسبة ثابتة (1.45 = بيعرض 69% من ارتفاع الصورة)، فبنزحزح
         الصورة جوه الكادر لأول الرسم: النسبة = y0 / (1 - 0.69). */
      var band = 1 / 1.45;
      var posY = Math.max(0, Math.min(100, (y0 / (1 - band)) * 100));
      st = ' style="object-position:center ' + posY.toFixed(1) + '%"';
    }
    return '<img class="km-page is-full' + (extra ? ' ' + extra : '') + '" src="' + esc(pg.png) +
      '"' + altAttr + ' loading="lazy" decoding="async" data-pgfail="1"' + st + '>';
  }

  /* موديل من غير رسم صح: كارت «اسألنا» بدل أي بلاطة. نفس اللي السيرفر بيحطه. */
  /* bi() بيرجّع HTML (سبان للعربي وسبان للإنجليزي)، فاستخدامه جوه esc()
     كان بيطبع الوسوم نفسها على الشاشة. النص العادي هنا. */
  function plain(ar, en) { return LANG === 'en' ? en : ar; }

  function askArtHTML() {
    var wa = (window.INSHIELD_CONFIG && window.INSHIELD_CONFIG.contact && window.INSHIELD_CONFIG.contact.whatsapp) || '';
    return '<figure class="ap-ask"><div class="ap-ask-in">' +
      '<span class="ap-ask-ico" aria-hidden="true">؟</span>' +
      '<p class="ap-ask-h">' + esc(plain('الرسم لسه مش منشور للموديل ده', 'The drawing for this model is not published yet')) + '</p>' +
      '<p class="ap-ask-p">' + esc(plain('الكيت بيتركب على المقاس، والقطع بنأكدها معاك على واتساب قبل الطلب.', 'The kit is cut to fit, and we confirm every piece with you on WhatsApp before the order.')) + '</p>' +
      (wa ? '<a class="btn btn-wa ap-go" href="https://wa.me/' + esc(wa) + '" rel="noopener" target="_blank"><span>' + esc(plain('اسألنا على واتساب', 'Ask us on WhatsApp')) + '</span></a>' : '') +
      '</div></figure>';
  }

  /* alt الرسمة: اسم العربية وعدد القطع، بالعربي والإنجليزي، بدل alt فاضي.
     نفس شكل النص اللي السيرفر بيحطه في figure.ap-art. */
  function kitArtAlt(b, m) {
    var nm = ((b && b.ar) || '') + ' ' + ((m && (m.nameAr || m.name)) || '');
    nm = nm.replace(/\s+/g, ' ').trim();
    /* نفس نص السيرفر بالحرف: السنين + العدد الصح من pieceTotal.
       قبل كده كان بيستبدل alt الـSSR الصح بعدد قطع ناقص ومن غير سنين. */
    var n = pieceTotal(m && m.pieces);
    var yrs = yearsLabel(m);
    var lat = ((b && b.name) || '') + ' ' + ((m && m.name) || '');
    lat = lat.replace(/\s+/g, ' ').trim();
    if (!n) return 'إن شيلد — ' + nm + ' ' + lat;
    return 'رسم كيت حماية إن شيلد لـ ' + nm + (yrs ? ' ' + yrs : '') + ' — ' + n + ' قطعة' +
      ' / InShield protection kit drawing for ' + lat + (yrs ? ' ' + yrs : '') + ', ' + n + ' pieces';
  }

  function pageMediaHTML(pg, extra) {
    /* الكارت وصفحة الكيت بيعرضوا ملف الموديل نفسه. مفيش خلية من شبكة
       مضغوطة، فمفيش كارت بيعرض رسم عربية تانية. */
    return pageFullImg(pg, extra, true);
  }

  /* كارت الصالون: صورة الكابينة + سطرين تحتها (نوع الصورة واسم العربية)
     + سطر الكابشن لو الصف عنده واحد. نفس الكارت بيتستخدم في صفحة الكيت
     وفي صفحة «مفيش رسم»، عشان الصورة والكابشن يبانوا في الحالتين. */
  function cabinCardHTML(b, m) {
    if (!modelPhoto(m)) return '';
    var pcs = photoCropOf(m);
    return '<figure class="km-cabin-card">' +
      '<img' + (pcs ? ' class="crop-img"' + pcs : '') + ' src="' + esc(modelPhoto(m)) + '" alt="' + esc((b.ar + ' ' + (m.nameAr || m.name)).trim()) + '" loading="lazy" decoding="async">' +
      '<figcaption>' + ((!m.interior && m.exterior) || m.interiorKind === 'car'
        ? bi('\u0627\u0644\u0639\u0631\u0628\u064a\u0629', 'The car')
        : bi('\u0627\u0644\u062f\u0627\u062e\u0644\u064a\u0629', 'The interior') +
          (m.interiorKind === 'studio' ? ' \u00b7 ' + bi('\u0635\u0648\u0631\u0629 \u0627\u0633\u062a\u0648\u062f\u064a\u0648', 'studio image') : '')) +
      ' <span class="km-cabin-m" dir="ltr">' + esc(latLine(b, m)) + '</span></figcaption>' +
      (m.interiorCaption && (m.interiorCaption.ar || m.interiorCaption.en)
        ? '<span class="km-cabin-cap">' + esc(LANG === 'en' ? (m.interiorCaption.en || m.interiorCaption.ar) : (m.interiorCaption.ar || m.interiorCaption.en)) + '</span>'
        : '') +
      /* سطر حقوق الصورة مع الصورة نفسها: رخصة CC BY-SA 4.0 بتطلب الإسناد
         في مكان الصورة، مش في الفوتر. */
      (m.photoCredit && (m.photoCredit.ar || m.photoCredit.en)
        ? '<a class="km-cabin-credit" href="' + esc(m.photoCredit.url || '') + '" target="_blank" rel="noopener nofollow">' +
          esc(LANG === 'en' ? (m.photoCredit.en || m.photoCredit.ar) : (m.photoCredit.ar || m.photoCredit.en)) + '</a>'
        : '') +
      '</figure>';
  }

  function kitNoSheetHTML(b, m) {
    var yrs = yearsLabel(m);
    var nameAr = (b.ar + ' ' + (m.nameAr || m.name)).replace(/\s+/g, ' ').trim();
    var hasSheet = m.status !== 'no_diagram';
    /* الصفحة بتقول اللي عندنا: اسم العربية، فئاتها، وحاجة واحدة يعملها العميل.
       غياب الرسم سطر تحتها، مش عنوان فوقها. */
    var note = hasSheet
      ? ''
      : bi('\u0627\u0644\u0645\u0648\u0631\u062f \u0645\u0634 \u0646\u0627\u0634\u0631 \u0631\u0633\u0645 \u0643\u064a\u062a \u0644\u0644\u0645\u0648\u062f\u064a\u0644 \u062f\u0647\u060c \u0648\u0628\u0646\u0623\u0643\u062f\u0644\u0643 \u0627\u0644\u0642\u0637\u0639 \u0639\u0644\u0649 \u0648\u0627\u062a\u0633\u0627\u0628.',
          'The supplier publishes no kit sheet for this model. We confirm every piece with you on WhatsApp.');
    var trimUniq = [];
    (m.trims || []).forEach(function (t2) { var v = (t2 || '').trim(); if (v && trimUniq.indexOf(v) === -1) trimUniq.push(v); });
    var trimList = trimUniq.length ? esc(trimUniq.join(' \u00b7 ')) : '';
    var chosenTrim = (urlState.t || '').trim();
    var waText = kitWaText(b, m, false, chosenTrim);
    var pg = pageFor(b, m, null);
    return '<div class="wrap page kit-empty kit-solo">' +
      '<nav class="crumb"><a href="#/">' + t('crumb.home') + '</a><span>\u203a</span>' +
      (t('crumb.brands') ? '<a href="#/brands">' + t('crumb.brands') + '</a><span>\u203a</span>' : '') +
      '<a href="#/brand/' + b.id + '">' + esc(brandName(b)) + '</a><span>\u203a</span>' +
      '<span dir="ltr">' + esc(m.name) + '</span></nav>' +
      '<div class="kit-head">' +
      '<h1 class="ki-name">' + (LANG === 'en'
        ? '<span class="ki-en" dir="ltr">' + esc(latLine(b, m)) + '</span>'
        : '<span class="ki-ar">' + esc(arLine(b, m)) + '</span>' +
          '<span class="ki-lat" dir="ltr">' + esc(latLine(b, m)) + '</span>') + '</h1>' +
      (note ? '<p class="ki-note">' + note + '</p>' : '') +
      '<p class="ki-meta">' + (yrs ? '<span dir="ltr">' + esc(yrs) + '</span>'
        : bi('\u0627\u0644\u0633\u0646\u0629: \u0645\u0634 \u0645\u0648\u062b\u0642\u0629', 'Year: not documented')) + '</p>' +
      (trimList ? '<p class="ki-meta">' + bi('\u0627\u0644\u0641\u0626\u0627\u062a:\u00a0', 'Trims:\u00a0') +
        '<span dir="ltr">' + trimList + '</span></p>' : '') +
      '</div>' +
      '<div class="ki-stage">' + (m && m.status === 'no_diagram' ? askArtHTML() : (pg ? pageFullImg(pg, '', true, kitArtAlt(b, m)) : (modelPhoto(m) ? cabinCardHTML(b, m) : kpStageHTML(m)))) + '</div>' +
      kpPickHTML(m) +
      modeBlockHTML() +
      '<div class="ki-contacts">' +
      '<a class="ki-act is-wa" data-wa data-wa-text="' + esc(waText) + '" href="#" rel="noopener" target="_blank" aria-label="WhatsApp">' + ICON.wa + '</a>' +
      '<a class="ki-act is-tel" data-tel href="#" aria-label="' + esc(t('cta.call')) + '">' + ICON.call + '</a>' +
      '<a class="ki-act is-fb" data-fb href="#" rel="noopener" target="_blank" aria-label="' + esc(t('cta.facebook')) + '">' + ICON.fb + '</a>' +
      '</div>' +
      /* نفس بلوك الإنجليزي اللي السيرفر بيبعته. من غيره الصفحة اللي جوجل
         بيرسمها بالجافاسكريبت بتفقد النص الإنجليزي، لأن الراوتر بيستبدل
         صفحة السيرفر بالكامل بالـview ده. */
      kitEnBlock(b, m, pieceTotal(m.pieces), yrs) +
      '</div>';
  }

  /* المانيفست بيذكر صفحة وملفها مش موجود في الموقع: مفيش صورة نعرضها. */
  function pageMissingFile(m) {
    var h = (m && m.handle) || '';
    if (!h) return false;
    for (var i = 0; i < PAGES.length; i++) if (PAGES[i].handle === h && PAGES[i].missingFile) return true;
    return false;
  }

  function renderModel(brandId, modelId) {
    var b = brandById[brandId];
    var host = document.getElementById('view-app');
    var m = b && b.models.filter(function (x) { return x.id === modelId; })[0];
    if (!b || !m) { goPath('/models', true); return; }

    setPageBg(m);
    var kits = orderableKits(m);
    /* مفيش كيت مسجل للفئة دي = مفيش صفحة كيت. الصفحة بترجع لباب «اسألنا». */
    if (!kits.length) { host.innerHTML = askPage(b, m); bindContactLinks(host); return; }
    /* الكيت ليه صفحة مركّبة بس لسه ما وصلتش: صفحة صادقة من غير رسم. */
    if (!pageFor(b, m, null)) {
      /* الصفحة مذكورة في المانيفست وملفها مش موجود: باب «اسألنا» بدل صورة مكسورة. */
      /* مفيش شيت للموديل ده أصلاً: باب «اسألنا» وقائمة قطع مفيهاش ولا قطعة مخترعة */
      if (pageMissingFile(m) || m.sheetMissing) { host.innerHTML = askPage(b, m); bindContactLinks(host); return; }
      host.innerHTML = kitNoSheetHTML(b, m); bindContactLinks(host);
      bindKitPick(host, b, m, kitWaText(b, m)); return; }
    var vId = urlState.v || '';
    var kit = kits.filter(function (k) { return k.id === vId; })[0] || kits[0];

    /* الفئات: لو الموديل قطعته بتختلف من فئة لفئة، القايمة والرسم بيمشوا
       ورا الفئة اللي الزائر اختارها. من غير اختيار، بيشوف أوسع شكل للموديل. */
    var kitRows = (m.kitRows && m.kitRows.length > 1) ? m.kitRows : null;
    var eligIds = eligibleSlotIds();
    var rowPick = null;
    if (kitRows) {
      var wantT = (urlState.t || '').trim();
      if (wantT) rowPick = kitRows.filter(function (r) { return r.v === wantT; })[0] || null;
    }
    var varyIds = [];
    if (kitRows) {
      kitRows.forEach(function (r) {
        r.draw.forEach(function (id) { if (varyIds.indexOf(id) === -1) varyIds.push(id); });
      });
    }
    function trimHref(label) {
      var qs = [];
      if (kit.id && kit.id !== 'std' && kit.id !== 'demo-2') qs.push('v=' + encodeURIComponent(kit.id));
      qs.push('t=' + encodeURIComponent(label));
      return '#/kit/' + b.id + '/' + m.id + '?' + qs.join('&');
    }
    var slots = rowPick
      ? rowPick.draw.filter(function (id) { return eligIds.indexOf(id) !== -1; })
      : variantSlots(m, (kit.id === 'std') ? null : kit);
    var page = pageFor(b, m, rowPick);
    /* الموبايل: كارت الرسم (ملف فيه الرسم بس، من غير شريط الليجند المطبوع)
       بدل البلاطة الكاملة. البلاطة عند ٣٥٠px بتخلي سطر الليجند المطبوع ~٣ بكسل
       وبيبان مقصوص عند حد الكارت، وفوقه علامة التكبير. الكارت هو نفسه اللي
       السيرفر بيرسله قبل ما الجافاسكريبت يشتغل، والليجند المقروء تحته. */
    var kmCard = !!(page && page.entry && page.entry.card && page.entry.handle) &&
      !!(window.matchMedia && window.matchMedia('(max-width: 788px)').matches);
    /* عنوان الكارت ولوحته: نفس سطر البلاطة (الاسم اللاتيني + السنين) واللوجو.
       الاتنين HTML فوق الصورة، فمش محتاجين نعيد توليد ٦٥٧ كارت. */
    var kmCardTitle = (latLine(b, m) + ' ' + (yearsLabel(m) || '')).replace(/\s+/g, ' ').trim();
    var all = diagSlots();
    var number = {};
    all.forEach(function (sl, i) { number[sl.id] = i + 1; });

    var yearsText = (kit.years && kit.years.length) ? rangesBi([kit.years])
      : (modelYearsOf(m).length ? rangesBi(modelYearsOf(m)) : null);
    var trimAr = (rowPick && rowPick.v) ? rowPick.v
      : ((m.trims && m.trims.length) ? m.trims.join('\u060c ') : '\u0643\u0644 \u0627\u0644\u0641\u0626\u0627\u062a');
    var trimEn = (rowPick && rowPick.v) ? rowPick.v
      : ((m.trims && m.trims.length) ? m.trims.join(' \u00b7 ') : 'All trims');
    /* الفئات لاتينية ومفصولة بفاصلة عربية (محايدة)، فالترتيب كان بيتقلب والسنين
       بتقع في نص القائمة. bdi بيخليها كتلة واحدة شمال-يمين، والسنين تفضل بعدها. */
    /* كل فئة في صندوق منع الكسر، عشان الفئة ما تتقسمش على سطرين والسنين ما تدخلش وسطها. */
    var trimSpansAr = (m.trims && m.trims.length && !(rowPick && rowPick.v))
      ? m.trims.map(function (t2) { return '<span class="trm">' + esc(t2) + '</span>'; }).join('\u060c ')
      : esc(trimAr);
    var trimSpansEn = (m.trims && m.trims.length && !(rowPick && rowPick.v))
      ? m.trims.map(function (t2) { return '<span class="trm">' + esc(t2) + '</span>'; }).join(' \u00b7 ')
      : esc(trimEn);
    var nameAr = (b.ar + ' ' + (m.nameAr || m.name)).replace(/\s+/g, ' ').trim();
    var fullSet = groupById['full-set'] || { ar: '\u0627\u0644\u0637\u0642\u0645 \u0627\u0644\u0643\u0627\u0645\u0644', en: 'Full set' };
    var photo = kit.interior || m.interior || '';
    var yearAr = yearsText ? yearsText.ar : '\u0627\u0644\u0633\u0646\u0629: \u0645\u0634 \u0645\u0648\u062b\u0642\u0629';
    var yearEn = yearsText ? yearsText.en : 'Year: not documented';

    /* الليجند المطبوع على البلاطة بيكرر الاسم لما القطعة تيجي على مجموعتين
       أرقام (التابلوه 3 و8-10). العميل ما يشوفش نفس الكلمة مرتين: سطر واحد
       بياخد المجموعتين، ومفيش قطعة بتتشال ومفيش اسم بيتغيّر. */
    function mergeSameName(items) {
      var out = [], by = {};
      items.forEach(function (it) {
        var nums = ((it.nums && it.nums.length) ? it.nums.join('') : '').replace(/(\d)\s*,\s*(\d)/g, '$1-$2');
        var key = String((it.ar || '') + '|' + (it.en || '')).replace(/\s+/g, ' ').trim().toLowerCase();
        var hit = by[key];
        if (hit) { hit.nums = hit.nums ? hit.nums + (LANG === 'en' ? ' & ' : ' و') + nums : nums; return; }
        var row = { nums: nums, ar: it.ar, en: it.en };
        by[key] = row;
        out.push(row);
      });
      return out;
    }

    function slotName(id, lang) {
      for (var i = 0; i < all.length; i++) if (all[i].id === id) return all[i][lang] || all[i].ar;
      return '';
    }

    var hasUnc = false, hasVary = false;
    /* قايمة القطع من سجل الموديل نفسه لو موجود (سجلات الشيت)، وإلا من ليجند
       الصفحة المركّبة. مفيش قايمة مخترعة من خريطة المواضع. */
    var recItems = (LEGENDS[m.handle] && LEGENDS[m.handle].length) ? LEGENDS[m.handle]
      : ((page && page.items && page.items.length) ? page.items : null);
    var sheetRows = recItems ? recItems.map(function (it) {
      var nums = (it.nums && it.nums.length) ? it.nums.join('') : '';
      return '<li class="kp-row"><span class="kp-num" dir="ltr">' + esc(nums) + '</span>' +
        '<span class="kp-names">' + (LANG === 'en' ? '' : '<span class="kp-ar">' + esc(it.ar || it.en || '') + '</span>') +
        '<span class="kp-en" dir="ltr">' + esc(it.en || it.ar || '') + '</span>' +
        '</span>' +
        '<input class="kp-check" type="checkbox" checked data-slot="' + esc(nums) + '" aria-label="' +
        esc(it.ar || it.en || '') + '"></li>';
    }).join('') : null;
    /* ليجند البلاطة مطبوع جوه الصورة: على 350 بكسل بيطلع 6 بكسل ومش بيتقري.
       الرسم نفسه مش بتاعنا نعيد رسمه، فبنحط نفس الليجند كنص مقروء تحت الرسمة
       على الموبايل بس - نفس الأرقام ونفس الأسماء اللي على البلاطة. */
    var legendHTML = (page && page.png && recItems) ? mergeSameName(recItems).map(function (it) {
      /* عربي وإنجليزي مع بعض زي اللجند المطبوع على البلاطة: اللغة الواحدة كانت
         بتخلي العربي يختفي على الموبايل لما الصفحة تبقى إنجليزي والعكس. */
      return '<li><span class="kml-n" dir="ltr">' + esc(it.nums) + '</span>' +
        '<span class="kml-t"><span class="kml-ar">' + esc(it.ar || it.en || '') + '</span>' +
        '<span class="kml-en" dir="ltr">' + esc(it.en || it.ar || '') + '</span></span></li>';
    }).join('') : '';
    var rows = slots.map(function (id) {
      var unc = slotState(m, id) === 'unconfirmed';
      var varies = kitRows && varyIds.indexOf(id) !== -1 && !kitRows.every(function (r) {
        return r.draw.indexOf(id) !== -1;
      });
      if (unc) hasUnc = true;
      if (varies) hasVary = true;
      return '<li class="kp-row"><span class="kp-num" dir="ltr">' + number[id] + '</span>' +
        '<span class="kp-names"><span class="kp-ar">' + esc(slotName(id, 'ar')) +
        (unc ? '<span class="kp-dot" title="' + esc(t('piece.unc')) + '" aria-label="' + esc(t('piece.unc')) + '"></span>' : '') +
        (varies ? '<span class="kp-dot is-trim" title="' + esc(t('piece.trim')) + '" aria-label="' + esc(t('piece.trim')) + '"></span>' : '') +
        '</span>' +
        '<span class="kp-en" dir="ltr">' + esc(slotName(id, 'en')) + '</span></span>' +
        '<input class="kp-check" type="checkbox" checked data-slot="' + esc(id) + '" aria-label="' + esc(slotName(id, 'ar')) + '"></li>';
    }).join('');

    /* فئة بتحمل drawingOff: الرسم بتاع الموديل مش بتاعها، فبيتشال ويقعد مكانه
       سطر بيقول السبب. القطع والطلب بيفضلوا زي ما هما. */
    /* ليجند الصفحة المركّبة هو اللي بيتعرض: النقاط بتاعة خريطة المواضع مالهاش لازمة هنا */
    if (sheetRows) { rows = sheetRows; hasUnc = false; hasVary = false; }
    /* صفحة مركّبة من غير سجل قطع: الرسم نفسه شايل ليجنده المطبوع، فقايمة
       من خريطة المواضع هتطلع أسماء وأرقام مش اللي على الرسم. مفيش قايمة
       أحسن من قايمة غلط. */
    var noPieceRecord = !!(page && page.png && !(page.items && page.items.length));
    var drawOff = (rowPick && rowPick.drawingOff) ? rowPick.drawingOff : '';
    var art = drawOff
      ? '<div class="kp-nodraw"><p>' + bi(
          '\u0627\u0644\u0631\u0633\u0645 \u062f\u0647 \u0645\u0634 \u0628\u062a\u0627\u0639 \u0627\u0644\u0641\u0626\u0629 \u062f\u064a\u060c \u0641\u0645\u0634 \u0628\u0646\u0639\u0631\u0636\u0647. \u0627\u0644\u0642\u0637\u0639 \u0627\u0644\u0644\u064a \u062a\u062d\u062a \u0647\u064a \u0627\u0644\u0644\u064a \u0628\u0646\u0623\u0643\u062f\u0647\u0627 \u0645\u0639\u0627\u0643.',
          'This drawing is not this trim\u2019s, so we do not show it. The pieces below are the ones we confirm with you.') + '</p></div>'
      : (window.INSHIELD_DIAGRAM || { render: function () { return ''; } })
        .render(m || {}, { lang: 'ar', active: slots, badges: true, big: true, mark: true });

    if (page && page.png) art = pageFullImg(page, '', !kmCard, kitArtAlt(b, m));
    var stagePins = false;
    /* مفيش بلاطة للعربية دي: صورتها الحقيقية (صالون، أو من برّه لو مفيش صالون)
       هي اللي بتقف في المكان، والمسرح بييجي آخر حاجة. */
    var photoIsArt = false;
    /* موديل اتعلّم «no_diagram»: مفيش بلاطة خالص. كارت اسألنا، عشان ما تطلعش
       مساحة فاضية ولا صورة عربية تانية. */
    if (m && m.status === 'no_diagram') {
      art = askArtHTML();
    } else if (!(page && page.png) && modelPhoto(m)) {
      var pcrop = photoCropOf(m);
      art = '<img class="km-page is-full' + (pcrop ? ' crop-img' : '') + '"' + (pcrop || '') + ' src="' + esc(modelPhoto(m)) + '" alt="' +
        esc((b.ar + ' ' + (m.nameAr || m.name)).trim()) + '" width="1200" height="800" loading="lazy" decoding="async">';
      photoIsArt = true;
    } else if (!(page && page.png)) {
      var PIN = function (n, x, y) {
        return '<span class="kp-pin" style="--x:' + x + '%;--y:' + y + '%">' + n + '</span>';
      };
      var PIECES = [
        ['\u0634\u0627\u0634\u0627\u062a', 'Screens'],
        ['\u0639\u062f\u0627\u062f\u0627\u062a', 'Gauges'],
        ['\u0628\u064a\u0627\u0646\u0648 \u0628\u0644\u0627\u0643', 'Piano black']
      ];
      art = '<div class="kp-stage">' +
        '<img class="kp-stage-img" src="/assets/img/hero/car-1.jpg" alt="" width="1080" height="1920">' +
        PIN(1, 68, 28) + PIN(2, 35, 25) + PIN(3, 55, 50) +
        '</div>' +
        '<ol class="kp-legend3">' +
        PIECES.map(function (p2, k) {
          return '<li><span class="kpn">' + (k + 1) + '</span>' + bi(p2[0], p2[1]) + '</li>';
        }).join('') +
        '</ol>';
      stagePins = true;
    }
    /* صفحة مركّبة من غير سجل قطع: الرسم شايل ليجنده المطبوع، وقايمة من
       خريطة المواضع هتطلع أسماء وأرقام مش اللي على الرسم. مفيش قايمة أحسن. */
    /* صفحة مركّبة من غير سجل قطع: القايمة ما تبقاش فاضية. الخيار الوحيد
       هو الطقم الكامل، والعميل يقدر يبني رسالته ويبعتها بدل ما يقف على
       صفحة مفيش فيها حاجة تتختار. القطع الحقيقية بتيجي بعد كده من الليجند. */
    /* القطع المشتركة: هي اللي بتتباع في كل عربية تقريباً. بتتعرض من غير
       أرقام، لأن الرقم اللي مش مقروء من ليجند الصفحة دي بيشاور على حاجة
       مش موجودة على رسمها. الأرقام بتفضل بس للصفحات اللي ليجلندها مقروء. */
    /* الطقم الكامل فوق القايمة في كل صفحة: تحديده بيحدد كل القطع، وأي قطعة
       تتشال بتشيله هو. مش حالة تالتة مستقلة. */
    var fullSetRow = '<li class="kp-row is-full"><span class="kp-num" dir="ltr"></span>' +
      '<span class="kp-names">' + (LANG === 'en' ? '' : '<span class="kp-ar">' + esc(fullSet.ar) + '</span>') +
      '<span class="kp-en" dir="ltr">' + esc(fullSet.en || fullSet.ar) + '</span></span>' +
      '<input class="kp-check" type="checkbox" checked data-slot="full-set" aria-label="' + esc(fullSet.ar) + '"></li>';
    var piecesBlock = noPieceRecord ? '' :
      '<ul class="kp-list" id="kpList">' + fullSetRow + rows + '</ul>' +
      ((hasUnc || hasVary) ? '<p class="kp-legend">' +
        (hasUnc ? '<span><i class="kp-dot"></i>' + bi('', 'confirmed with you on WhatsApp') + '</span>' : '') +
        (hasVary ? '<span><i class="kp-dot is-trim"></i>' + bi('حسب الفئة', 'depends on the trim') + '</span>' : '') +
        '</p>' : '') +
      '<p class="kp-count" id="kpCount"></p>' +
      '<p class="kp-warn" id="kpWarn" hidden>' + bi('\u0627\u062e\u062a\u0627\u0631 \u0642\u0637\u0639\u0629 \u0648\u0627\u062d\u062f\u0629 \u0639\u0644\u0649 \u0627\u0644\u0623\u0642\u0644.', 'Tick at least one piece.') + '</p>';


    host.innerHTML =
      '<div class="wrap page">' +
      '<nav class="crumb"><a href="#/">' + t('crumb.home') + '</a><span>\u203a</span>' +
      '<span>' + esc((LANG === 'en' ? b.name : b.ar) + ' ' + m.name) + '</span><span>\u203a</span>' +
      '<span>' + bi('\u0627\u0644\u0643\u064a\u062a', 'The kit') + '</span></nav>' +
      (kitRows ? '<div class="kp-trims"><label class="kpt-lab" for="kpTrim">' + bi('\u0627\u0644\u0641\u0626\u0629', 'Trim') + '</label>' +
        '<span class="kp-trim-pick"><select id="kpTrim">' +
        '<option value="">' + '\u0643\u0644 \u0627\u0644\u0641\u0626\u0627\u062a \u00b7 All trims' + '</option>' +
        kitRows.map(function (r) {
          var on = rowPick && rowPick.v === r.v;
          return '<option value="' + esc(r.v) + '"' + (on ? ' selected' : '') + '>' + esc(r.v) + '</option>';
        }).join('') + '</select><span class="kpt-chev" aria-hidden="true">\u25be</span></span></div>' : '') +
      '<div class="kit-layout">' +

      '<div class="kit-media">' +
      '<div class="km-main' + (drawOff ? ' is-nodraw' : '') + (kmCard ? ' has-card' : '') + '" id="kmMain">' +
      (kmCard ? '<div class="km-card-head"><span class="km-card-title" dir="ltr">' + esc(kmCardTitle) + '</span>' +
        '<img class="km-card-logo" src="/assets/img/logo.webp" alt="InShield" width="386" height="138" loading="lazy" decoding="async"></div>' : '') +
      (kmCard ? '<span class="km-card-body">' + art + '</span>' : art) + '</div>' +
      (legendHTML ? '<ul class="km-legend" aria-label="' + (LANG === 'en' ? 'Pieces on the drawing' : 'القطع على الرسمة') + '">' + legendHTML + '</ul>' : '') +
      /* كارت الصالون تحت الرسمة بنفس العرض ونفس البلاطة، ومش بيظهر لو مفيش صورة */
      (photoIsArt ? '' : cabinCardHTML(b, m)) +
      ((page && page.png) ? '' : '<p class="km-note">' + (stagePins ? bi('\u0645\u0646 \u0641\u064a\u0644\u0645 \u0625\u0646 \u0634\u064a\u0644\u062f \u00b7 \u0627\u0644\u0631\u0633\u0645 \u0642\u064a\u062f \u0627\u0644\u062a\u062c\u0647\u064a\u0632', 'From the InShield film \u00b7 drawing in preparation') : bi('\u0627\u0644\u0631\u0633\u0645 \u0642\u064a\u062f \u0627\u0644\u062a\u062c\u0647\u064a\u0632', 'Drawing in preparation')) + '</p>') +
      '</div>' +

      '<div class="kit-info">' +
      '<h1 class="ki-name">' + (LANG === 'en'
        ? '<span class="ki-en" dir="ltr">' + esc(latLine(b, m)) + '</span>'
        : '<span class="ki-ar">' + esc(arLine(b, m)) + '</span>' +
          '<span class="ki-lat" dir="ltr">' + esc(latLine(b, m)) + '</span>') + '</h1>' +
      /* موديل في القايمة ومش قادرين نأكده: الباب هو واتساب جاهز باسمه، مش ليبل «اسألنا» */
      (!modelYearsOf(m).length
        ? '<div class="escape escape-kit"><span class="escape-t">' + bi(
            '\u0627\u0644\u0633\u0646\u0629 \u062f\u064a \u0644\u0633\u0647 \u0645\u0634 \u0645\u0648\u062b\u0642\u0629 \u0639\u0646\u062f\u0646\u0627\u060c \u0648\u0627\u0628\u0639\u062a\u0644\u0646\u0627 \u0648\u0628\u0646\u0623\u0643\u062f\u0644\u0643 \u0627\u0644\u0643\u064a\u062a',
            'This year is not documented yet. Send it to us and we will confirm the kit') +
            '</span><a class="btn btn-wa btn-sm" href="' + esc(waHref(
              '\u0627\u0644\u0633\u0644\u0627\u0645 \u0639\u0644\u064a\u0643\u0645\u060c \u0639\u0627\u064a\u0632 \u0623\u0623\u0643\u062f \u0643\u064a\u062a ' +
              nameAr + ' ' + m.name + ' \u00b7 \u0627\u0644\u0633\u0646\u0629: ')) +
            '" rel="noopener" target="_blank">' + bi('\u0627\u0628\u0639\u062a\u0647\u0627 \u0639\u0644\u0649 \u0648\u0627\u062a\u0633\u0627\u0628', 'Send it on WhatsApp') + '</a></div>'
        : '') +
      /* السنين أرقام: لازم تتحاط في سطر شمال-يمين، وإلا الشرطة بتقلب الترتيب */
      '<p class="ki-meta">' +
      (LANG === 'en'
        ? esc((fullSet.en || 'Full set')) + ' \u00b7 <span dir="ltr">' + esc(yearEn) + ' \u00b7 ' + trimSpansEn + '</span>'
        : (m.trims && m.trims.length
            ? esc(fullSet.ar) + ' \u00b7 <span dir="ltr">' + esc(yearAr) + ' \u00b7 ' + trimSpansAr + '</span>'
            : esc(fullSet.ar) + ' \u00b7 <span dir="ltr">' + esc(yearAr) + '</span> \u00b7 ' + esc(trimAr))) +
      '</p>' +
      piecesBlock +
      modeBlockHTML() +
      '<div class="ki-contacts">' +
      '<a class="ki-act is-wa" id="kiWa" href="#" rel="noopener" target="_blank" aria-label="' + esc(t('cta.whatsapp')) + '">' + ICON.wa + '</a>' +
      '<a class="ki-act" id="kiTel" data-tel href="#" aria-label="' + esc(t('cta.call')) + '">' + ICON.call + '</a>' +
      '<a class="ki-act" id="kiFb" data-fb href="#" rel="noopener" target="_blank" aria-label="' + esc(t('cta.facebook')) + '">' + ICON.fb + '</a>' +
      '</div>' +
      kitEnBlock(b, m, pieceTotal(m.pieces), yearsLabel(m)) +
      '</div></div></div>';

    /* ---- عدد القطع المختارة + رسالة واتساب من الاختيار لحظة الضغط ---- */
    var trimSel = document.getElementById('kpTrim');
    if (trimSel) trimSel.addEventListener('change', function () {
      goHash('#/kit/' + b.id + '/' + m.id + (this.value ? '?v=' + encodeURIComponent(this.value) : ''));
    });

    var list = document.getElementById('kpList');
    var countEl = document.getElementById('kpCount');
    var warnEl = document.getElementById('kpWarn');
    var waBtn = document.getElementById('kiWa');
    if (waBtn) waBtn.setAttribute('data-wa-live', '1');
    var main = document.getElementById('kmMain');
    if (main && page && page.png) bindZoom(main);
    var thumbs = document.getElementById('kmThumbs');
    var modes = bindModes(host, function () { paintCount(); });

    function picked() {
      if (!list) return [];
      return [].slice.call(list.querySelectorAll('.kp-check')).filter(function (c) { return c.checked; })
        .map(function (c) { return c.getAttribute('data-slot'); });
    }
    /* القطعة اللي رقمها «3-4» قطعتين مش صف واحد. العداد كان بيعدّ الصفوف،
       فالصفحة تقول 7 قطع والرسمة فيها 13 بادج. بنفك المدى ونجمع القطع. */
    function piecesInRow(row) {
      if (!row) return 1;
      var t = ((row.querySelector('.kp-num') || {}).textContent || '').replace(/\s+/g, ' ').trim();
      var r = t.match(/^(\d+)\s*[-\u2013]\s*(\d+)$/);
      if (r) { var a = +r[1], z = +r[2]; if (z >= a) return z - a + 1; }
      var nums = t.match(/\d+/g);
      return nums && nums.length ? nums.length : 1;
    }
    function paintCount() {
      if (!countEl || !warnEl || !waBtn) return;
      syncFullSet();
      var reals = realChecks();
      var n = reals.length ? reals.filter(function (c) { return c.checked; }).reduce(function (sum, c) {
        return sum + piecesInRow(c.closest ? c.closest('.kp-row') : null);
      }, 0) : picked().length;
      countEl.innerHTML = bi(n === 1 ? '\u0642\u0637\u0639\u0629 \u0648\u0627\u062d\u062f\u0629 \u0645\u062e\u062a\u0627\u0631\u0629'
        : (n === 0 ? '\u0645\u0641\u064a\u0634 \u0642\u0637\u0639 \u0645\u062e\u062a\u0627\u0631\u0629' : String(n) + ' \u0642\u0637\u0639 \u0645\u062e\u062a\u0627\u0631\u0629'),
        n === 1 ? '1 piece selected' : (n === 0 ? 'No pieces selected' : n + ' pieces selected'));
      if (modes) modes.paint();
      warnEl.hidden = n > 0;
      var ready = n > 0 && (!modes || modes.ready());
      /* زرار واتساب بيتبني من الاختيار نفسه: كان href="#" ومفيش حاجة بتحطه،
         فالزرار ما كانش بيعمل حاجة على أي صفحة كيت. */
      waBtn.setAttribute('href', ready ? (waHref(buildMessage()) || '#') : '#');
      waBtn.classList.toggle('is-off', !ready);
    }
    /* رسالة واتساب: سطر لكل حقيقة، من غير عناوين ولا نقطتين ولا أقواس ولا إيموجي.
       القطع بأسمائها وأرقامها من القايمة نفسها، واللي اختاره من شحن/تركيب بمحافظته. */
    /* الطقم الكامل بيتظبط من القطع، والقطع بتتظبط منه */
    function syncFullSet() {
      if (!list) return;
      var full = list.querySelector('.kp-check[data-slot="full-set"]');
      if (!full) return;
      var reals = realChecks();
      if (!reals.length) return;
      full.checked = reals.every(function (c) { return c.checked; });
    }
    function realChecks() {
      return list ? [].slice.call(list.querySelectorAll('.kp-check')).filter(function (c) {
        return c.getAttribute('data-slot') !== 'full-set';
      }) : [];
    }
    function pickedRows() {
      if (!list) return [];
      var reals = realChecks();
      return [].slice.call(list.querySelectorAll('.kp-row')).filter(function (row) {
        var c = row.querySelector('.kp-check');
        if (!c || !c.checked) return false;
        /* الطقم الكامل بيوصف الاختيار، مش قطعة تتحسب لوحدها - إلا في صفحة
           مفيهاش قطع أصلاً، فساعتها هو الاختيار نفسه. */
        if (c.getAttribute('data-slot') === 'full-set' && reals.length) return false;
        return true;
      }).map(function (row) {
        var c = row.querySelector('.kp-check');
        var ar = ((row.querySelector('.kp-ar') || {}).textContent || '').trim();
        var nu = ((row.querySelector('.kp-num') || {}).textContent || '').trim();
        return { id: c.getAttribute('data-slot'), ar: ar, num: nu };
      });
    }
    function buildMessage() {
      var rows = pickedRows();
      var reals = realChecks();
      var total = reals.length ? reals.length : rows.length;
      /* الهيدر: العربية والسنين بس. الفئة بتوصل من سطر «كيت فئة»، والكيت الكامل
         ليه سطره، فمفيش «كل الفئات» فوق قايمة قطع. */
      var lines = [
        'السلام عليكم، عايز كيت حماية داخلية',
        nameAr + ' · ' + yearAr
      ];
      if (kitRows && kitRows.length > 1) lines.push('كيت فئة ' + trimAr);
      if (rows.length && rows.length === total) lines.push('الكيت كامل');
      rows.forEach(function (r) {
        if (!r.num) { lines.push(r.ar); return; }
        var lab = (r.num.replace(/[^0-9]/g, '').length > 1) ? 'أرقام' : 'رقم';
        lines.push(r.ar + ' · ' + lab + ' ' + r.num);
      });
      modes.lines().forEach(function (l) { lines.push(l); });
      lines.push(location.href);
      /* علامات الاتجاه الخفية بتتبعت في واتساب كحروف غريبة، فبتتشال من النص. */
      return lines.join('\n').replace(/[\u200e\u200f\u2066\u2067\u2068\u2069]/g, '');
    }
    /* ---- الاختيار على الرسم نفسه ----
       كل قطعة على الرسم هدف دوسة: دوسة بتولّعها، دوسة تانية بتطفيها.
       الحركة أكتر من ٨ بكسل تبقى سكرول مش اختيار، عشان الصفحة تفضل بتتزحلق. */
    var svgMain = null;
    function boxOf(id) { return list.querySelector('.kp-check[data-slot="' + id + '"]'); }
    function paintSel() {
      if (!list) return;
      [].forEach.call(list.querySelectorAll('.kp-row'), function (row) {
        var c = row.querySelector('.kp-check');
        row.classList.toggle('is-off', !c.checked);
      });
      if (svgMain) {
        [].forEach.call(svgMain.querySelectorAll('.dg-slot[data-slot]'), function (g) {
          var c = boxOf(g.getAttribute('data-slot'));
          var on = c ? c.checked : true;
          g.classList.toggle('is-on', on);
          g.classList.toggle('is-off', !on);
        });
      }
      paintCount();
    }
    function bindArt() {
      svgMain = main ? main.querySelector('svg.dg') : null;
      /* الصفحة المركّبة صورة مش SVG: العدّاد لازم يتلوّن برضه */
      if (!svgMain) { paintSel(); return; }
      var down = null;
      svgMain.addEventListener('pointerdown', function (e) {
        var g = e.target.closest ? e.target.closest('.dg-slot[data-slot]') : null;
        down = g ? { g: g, x: e.clientX, y: e.clientY } : null;
      });
      svgMain.addEventListener('pointerup', function (e) {
        if (!down) return;
        var g = e.target.closest ? e.target.closest('.dg-slot[data-slot]') : null;
        var moved = Math.abs(e.clientX - down.x) + Math.abs(e.clientY - down.y);
        if (g && g === down.g && moved < 8) {
          var c = boxOf(g.getAttribute('data-slot'));
          if (c) { c.checked = !c.checked; paintSel(); }
        }
        down = null;
      });
      svgMain.addEventListener('pointercancel', function () { down = null; });
      paintSel();
    }
    /* السطر كله هدف دوسة، مش المربع الصغير بس.
       صفحة من غير سجل قطع مالهاش قايمة أصلاً، فمفيش حاجة نربط عليها. */
    if (list) {
      list.addEventListener('click', function (e) {
        var row = e.target.closest ? e.target.closest('.kp-row') : null;
        if (!row) return;
        var c = row.querySelector('.kp-check');
        if (!c || e.target === c) return;
        c.checked = !c.checked;
        /* الطقم الكامل بيولّع ويطفي الكل. القطعة لوحدها بتغيّر نفسها بس،
           والطقم الكامل بعدها بيعكس حالة القطع، مش بيفرضها. */
        if (c.getAttribute('data-slot') === 'full-set') {
          var on = c.checked;
          realChecks().forEach(function (x) { x.checked = on; });
        }
        paintSel();
      });
      list.addEventListener('change', function (e) {
        var t2 = e.target;
        if (t2 && t2.getAttribute && t2.getAttribute('data-slot') === 'full-set') {
          var on = t2.checked;
          realChecks().forEach(function (c) { c.checked = on; });
        }
        /* قطعة لوحدها: الطقم الكامل بيتبع القطع */
        paintSel();
      });
    }
    bindArt();

    var customBtn = document.getElementById('kiCustom');
    if (customBtn) {
      customBtn.addEventListener('click', function (e) {
        var names = picked().map(function (id) { return slotName(id, 'ar'); });
        var h = waHref(customMessage(nameAr + ' ' + m.name + ' · ' + trimAr + ' · ' + yearAr,
          names.length ? names.join('، ') : 'الكيت كامل', 'fit'));
        if (h) customBtn.setAttribute('href', h); else e.preventDefault();
      });
    }

    waBtn.addEventListener('click', function (e) {
      if (!picked().length || !modes.ready()) { e.preventDefault(); return; }
      var href = waHref(buildMessage());
      if (href) { waBtn.setAttribute('href', href); } else { e.preventDefault(); }
    });

    /* ---- تبديل الصورة الكبيرة بين الرسم وصورة الانتروور ---- */
    if (thumbs && main) {
      var artHTML = art;  /* العلامة بقت جوه الرسم نفسه، في الركن المحجوز */
      thumbs.addEventListener('click', function (e) {
        var btn = e.target.closest ? e.target.closest('.km-thumb') : null;
        if (!btn) return;
        [].forEach.call(thumbs.querySelectorAll('.km-thumb'), function (x) { x.classList.remove('is-on'); });
        btn.classList.add('is-on');
        if (btn.getAttribute('data-view') === 'photo') {
          main.innerHTML = '<img src="' + esc(photo) + '" alt="' + esc(nameAr + ' ' + m.name) + '">';
        } else {
          main.innerHTML = artHTML;
          bindArt();
        }
      });
    }

    bindContactLinks(host);
  }

  /* الصفحة دي هي «الكتالوج»: الفلتر والسنين وشكل العرض والبحث.
     evOnly معناها نفس الصفحة بالظبط، بس على القايمة اللي في
     catalogue.json تحت electric.models — مفيش استنتاج من الاسم. */
  function renderModels(yearSel, evOnly) {
    var host = document.getElementById('view-app');
    var evKeys = null;
    if (evOnly) {
      evKeys = {};
      ((CAT.electric && CAT.electric.models) || []).forEach(function (k) { evKeys[k] = 1; });
    }
    var pageTitle = evOnly ? t('ev.h') : t('models.h1');
    var years = [];
    for (var yy = WINDOW[0]; yy <= WINDOW[1]; yy++) years.push(yy);

    host.innerHTML =
      '<div class="wrap page">' +
      '<nav class="crumb"><a href="#/">' + t('crumb.home') + '</a><span>›</span>' +
      (t('crumb.brands') ? '<a href="#/brands">' + t('crumb.brands') + '</a><span>›</span>' : '') + '<span>' + esc(pageTitle) + '</span></nav>' +
      '<header class="page-head"><h1>' + esc(pageTitle) + '</h1>' +
      '<p class="sub">' + esc(CATALOGUE_STALE ? t('models.subStale') : t('models.sub', { n: modelsFlat.length })) + '</p></header>' +
      '<div class="models-bar">' +
      '<button class="rb-btn" type="button" id="mFilter" aria-expanded="false">' + bi('\u0641\u0644\u062a\u0631 \u0648\u062a\u0631\u062a\u064a\u0628', 'Filter & Sort') + '</button>' +
      '<span class="rb-count" id="mCount"></span>' +
      '<div class="view-toggle" role="group" aria-label="' + esc(t('models.view')) + '">' +
      '<button class="vt-btn is-on" type="button" data-view="grid" aria-label="' + esc(t('models.viewGrid')) + '">' +
      '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 3h8v8H3zM13 3h8v8h-8zM3 13h8v8H3zM13 13h8v8h-8z"/></svg></button>' +
      '<button class="vt-btn" type="button" data-view="list" aria-label="' + esc(t('models.viewList')) + '">' +
      '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 5h18v2H3zM3 11h18v2H3zM3 17h18v2H3z"/></svg></button>' +
      '</div></div>' +
      '<div class="models-controls">' +
      '<div class="search-wrap"><svg class="search-ico" viewBox="0 0 24 24" aria-hidden="true"><path d="M10 4a6 6 0 1 1 0 12 6 6 0 0 1 0-12Zm0-2a8 8 0 1 0 4.9 14.3l4.4 4.4 1.4-1.4-4.4-4.4A8 8 0 0 0 10 2Z"/></svg>' +
      '<input id="mSearch" type="search" autocomplete="off" placeholder="' + esc(t('search.ph')) + '" aria-label="' + esc(t('search.ph')) + '"></div>' +
      '<div class="m-panel" id="mFilterPanel" hidden>' +
      '<div class="m-row"><label class="m-lab" for="mBrand">' + t('models.brand') + '</label>' +
      '<select id="mBrand" class="m-select"><option value="">' + t('models.allBrands') + '</option>' +
      CAT.brands.filter(function (b) {
        if (!evOnly) return true;
        return (b.models || []).some(function (m) { return evKeys[b.id + '/' + m.id]; });
      }).sort(function (x, y) { return x.ar.localeCompare(y.ar, 'ar'); }).map(function (b) {
        return '<option value="' + b.id + '">' + esc(b.ar) + (b.ar === b.name ? '' : ' · ' + esc(b.name)) + '</option>';
      }).join('') + '</select></div>' +
      '<div class="m-row"><span class="m-lab">' + t('models.year') + '</span>' +
      '<div class="chips" id="mYears">' +
      '<button type="button" class="chip is-on" data-year="">' + t('models.allYears') + '</button>' +
      years.slice().reverse().map(function (y) {
        var n = modelsFlat.filter(function (r) { return coversYear(r.m, y); }).length;
        return '<button type="button" class="chip" data-year="' + y + '">' + y +
          (n && !CATALOGUE_STALE ? '<span class="chip-n">' + n + '</span>' : '') + '</button>';
      }).join('') + '</div></div>' +
      '<div class="m-row"><span class="m-lab">' + t('models.sort') + '</span>' +
      '<div class="chips" id="mSort">' +
      '<button type="button" class="chip is-on" data-sort="az">' + t('models.sortAz') + '</button>' +
      '<button type="button" class="chip" data-sort="new">' + t('models.sortNew') + '</button>' +
      '</div></div></div>' +
      '<div class="escape" id="mEscapeBox"><span class="escape-t">' + (LANG === 'en'
        ? 'Your car is not here? Send it to us and we will confirm the kit.'
        : '\u0639\u0631\u0628\u064a\u062a\u0643 \u0645\u0634 \u0645\u0648\u062c\u0648\u062f\u0629\u061f \u0627\u0628\u0639\u062a\u0647\u0627\u0644\u0646\u0627 \u0648\u0628\u0646\u0623\u0643\u062f\u0644\u0643 \u0627\u0644\u0643\u064a\u062a.') +
        '</span><a class="btn btn-wa btn-sm" id="mEscape" href="#" rel="noopener" target="_blank">' +
        (LANG === 'en' ? 'Send it on WhatsApp' : '\u0627\u0628\u0639\u062a\u0647\u0627 \u0639\u0644\u0649 \u0648\u0627\u062a\u0633\u0627\u0628') + '</a></div>' +
      '</div>' +
      '<section class="block" id="mDocSec"><div class="m-head"><h2>' + t('models.doc') + '</h2></div>' +
      '<p class="m-unc-note" id="mDocNote">' + t('models.docNote') + '</p>' +
      '<div class="model-grid" id="mDocGrid"></div></section>' +
      '<section class="block" id="mUncSec"><div class="m-head"><h2>' + t('models.unc') + '</h2></div>' +
      '<p class="m-unc-note">' + t('models.uncNote') + '</p>' +
      '<div class="model-grid" id="mUncGrid"></div>' +
      '<div class="brand-more" id="mUncMore"></div></section>' +
      '<div class="nudge"><p>' + (LANG === 'en'
        ? 'Not seeing your car? Send us the make, model and year and we will confirm the kit.'
        : '') + '</p>' +
      '<a class="btn btn-wa btn-sm" data-wa href="#" rel="noopener" target="_blank">' + ICON.wa +
      '<span>' + t('cta.whatsapp') + '</span></a></div>' +
      '</div>';

    bindContactLinks(host);

    var state = { q: '', brand: '', year: yearSel ? String(yearSel) : '', shown: 48,
      sort: 'az', view: (function () { try { return localStorage.getItem('inshield-view') === 'list' ? 'list' : 'grid'; } catch (e) { return 'grid'; } })() };

    function syncEscape() {
      var a = document.getElementById('mEscape');
      if (!a) return;
      var b = state.brand ? brandById[state.brand] : null;
      a.setAttribute('href', waHref(escapeMessage(b ? b.ar : '', state.q)) || '#');
    }

    function tile(r, label) { return modelTile(r, label); }

    /* الترتيب: الأحدث سنةً الأول (آخر سنة في مدى الموديل)، أو أبجدي على اسم الموديل */
    function lastYear(m) {
      var ys = modelYearsOf(m), out = 0;
      ys.forEach(function (r) { if (r[1] > out) out = r[1]; });
      return out;
    }
    function sorted(list) {
      var out = list.slice();
      if (state.sort === 'az') out.sort(function (x, y) {
        var kx = String((x.b && x.b.name) || '') + ' ' + String(x.m.name || '');
        var ky = String((y.b && y.b.name) || '') + ' ' + String(y.m.name || '');
        return kx.localeCompare(ky, 'en');
      });
      else out.sort(function (x, y) { return lastYear(y.m) - lastYear(x.m); });
      return out;
    }
    function paintView() {
      [].forEach.call(document.querySelectorAll('#mDocGrid, #mUncGrid'), function (g) {
        g.classList.toggle('is-list', state.view === 'list');
      });
      [].forEach.call(document.querySelectorAll('.vt-btn'), function (b) {
        b.classList.toggle('is-on', b.getAttribute('data-view') === state.view);
      });
    }

    /* عدّاد كل سنة بيتحسب من اللي فلترته دلوقتي (الماركة والبحث)، مش من
       الكتالوج كله: الرقم اللي على الشريحة لازم يطابق اللي هتلاقيه لما تدوسها. */
    function paintYearCounts(base) {
      var box = document.getElementById('mYears');
      if (!box || CATALOGUE_STALE) return;
      [].forEach.call(box.querySelectorAll('.chip[data-year]'), function (c) {
        var y = c.getAttribute('data-year');
        if (!y) return;
        var n = base.filter(function (r) { return coversYear(r.m, Number(y)); }).length;
        var sp = c.querySelector('.chip-n');
        if (n) {
          if (!sp) { sp = document.createElement('span'); sp.className = 'chip-n'; c.appendChild(sp); }
          sp.textContent = n;
        } else if (sp) { sp.parentNode.removeChild(sp); }
      });
    }

    function paint() {
      syncEscape();
      var result = searchAll(state.q, chooserHits({ b: state.brand }), true);
      var base = result.rows;
      if (evOnly) base = base.filter(function (r) { return !!evKeys[r.b.id + '/' + r.m.id]; });
      paintYearCounts(base);
      if (state.year) base = base.filter(function (r) { return coversYear(r.m, Number(state.year)); });
      var doc = base.filter(function (r) { return hasKit(r.m); });
      var unc = base.filter(function (r) { return !hasKit(r.m); });

      var dg = document.getElementById('mDocGrid');
      var ug = document.getElementById('mUncGrid');
      doc = sorted(doc); unc = sorted(unc);
      var cnt = document.getElementById('mCount');
      /* أرقام غربية زي باقي الموقع */
      /* رقم واحد على الصفحة: اللي معروض دلوقتي، بيتغيّر مع الفلتر */
      if (cnt) cnt.innerHTML = bi((doc.length + unc.length) + ' \u0645\u0648\u062f\u064a\u0644',
        (doc.length + unc.length) + (doc.length + unc.length === 1 ? ' model' : ' models'));
      if (cnt && base.length && result.approximate) cnt.append(' · ' + t('search.approx'));
      document.getElementById('mUncSec').hidden = !unc.length;
      document.getElementById('mDocSec').hidden = !doc.length && !unc.length;
      document.getElementById('mDocNote').hidden = !doc.length && !state.year;
      /* عنوان ونوتة القسم فاضيين في القايمة الحالية: ما ياخدوش مساحة فوق الكروت */
      (function () {
        var head = document.querySelector('#mDocSec .m-head');
        if (head) head.hidden = !head.textContent.replace(/\s+/g, '');
        var note = document.getElementById('mDocNote');
        if (note && !note.textContent.replace(/\s+/g, '')) note.hidden = true;
      })();
      /* نتيجة فاضية: صندوق "ابعتلنا عربيتك" اللي فوق بيتشال، لأن صندوق آخر الصفحة بيقول نفس الكلام */
      var eb = document.getElementById('mEscapeBox');
      if (eb) eb.hidden = !(doc.length + unc.length);
      dg.innerHTML = doc.length ? doc.map(function (r) { return tile(r, state.year ? String(state.year) : undefined); }).join('')
        : '<p class="m-unc-note" id="mDocEmpty">' + (state.year
            ? (LANG === 'en' ? 'No model has a documented ' + state.year + ' yet.' : 'مفيش موديل سنة ' + state.year + ' موثقة عندنا لسه.')
            : t('models.none')) + '</p>';
      ug.innerHTML = unc.length ? unc.slice(0, state.shown).map(function (r) { return tile(r, ''); }).join('')
        : '<p class="m-unc-note">' + t('models.none') + '</p>';
      /* الكروت المركّبة بتحتاج تتقاس بعد ما تتحط في الصفحة، وإلا خلية الرسم
         تفضل 0x0 والكارت يطلع مربع أسود. صفحة الماركة بتعمل ده في growTiles،
         وصفحة الموديلات كانت ناسياه. */
      var more = document.getElementById('mUncMore');
      more.innerHTML = '';
      if (unc.length > state.shown) {
        var b = document.createElement('button');
        b.type = 'button';
        b.className = 'btn btn-ghost btn-sm';
        b.textContent = t('models.more', { n: Math.min(48, unc.length - state.shown) });
        b.addEventListener('click', function () { state.shown += 48; paint(); });
        more.appendChild(b);
      }
      paintView();
    }

    var ys = document.getElementById('mYears');
    if (ys) {
      ys.addEventListener('click', function (e) {
        var b = e.target.closest('.chip');
        if (!b) return;
        [].forEach.call(ys.querySelectorAll('.chip'), function (c) { c.classList.remove('is-on'); });
        b.classList.add('is-on');
        state.year = b.getAttribute('data-year') || '';
        state.shown = 48;
        paint();
      });
    }
    var bs = document.getElementById('mBrand');
    if (bs) bs.addEventListener('change', function () { state.brand = bs.value; state.shown = 48; paint(); });
    var fb = document.getElementById('mFilter'), fp = document.getElementById('mFilterPanel');
    if (fb && fp) fb.addEventListener('click', function () {
      var open = fp.hidden;
      fp.hidden = !open;
      fb.setAttribute('aria-expanded', open ? 'true' : 'false');
    });
    var so = document.getElementById('mSort');
    if (so) so.addEventListener('click', function (e) {
      var b = e.target.closest('.chip');
      if (!b) return;
      [].forEach.call(so.querySelectorAll('.chip'), function (c) { c.classList.remove('is-on'); });
      b.classList.add('is-on');
      state.sort = b.getAttribute('data-sort') || 'new';
      paint();
    });
    [].forEach.call(document.querySelectorAll('.vt-btn'), function (b) {
      b.addEventListener('click', function () {
        state.view = b.getAttribute('data-view') === 'list' ? 'list' : 'grid';
        try { localStorage.setItem('inshield-view', state.view); } catch (e) {}
        paintView();
      });
    });
    var ms = document.getElementById('mSearch');
    if (ms) ms.addEventListener('input', function () { state.q = ms.value; state.shown = 48; paint(); });

    if (state.year) {
      var on = document.querySelector('#mYears .chip[data-year="' + state.year + '"]');
      if (on) {
        [].forEach.call(document.querySelectorAll('#mYears .chip'), function (c) { c.classList.remove('is-on'); });
        on.classList.add('is-on');
      }
    }
    paint();
  }

  /* ---------------- year page ---------------- */
  function renderYear(y) {
    var host = document.getElementById('view-app');
    var rows = modelsFlat.filter(function (r) { return coversYear(r.m, y); });
    host.innerHTML =
      '<div class="wrap page">' +
      '<nav class="crumb"><a href="#/">' + t('crumb.home') + '</a><span>›</span>' +
      (t('crumb.brands') ? '<a href="#/brands">' + t('crumb.brands') + '</a><span>›</span>' : '') + '<span>' + y + '</span></nav>' +
      /* سنة فاضية: سطر واحد بيقول الحقيقة. العدّاد "0 موديل" فوقه كان بيكرر نفس الكلام. */
      '<header class="page-head"><h1>' + esc(t('years.h1', { y: y })) + '</h1>' +
      (rows.length ? '<p class="sub">' + esc(t('years.sub', { n: rows.length, y: y })) + '</p>' : '') + '</header>' +
      (rows.length
        ? '<div class="model-grid">' + rows.map(function (r) { return modelTile(r, String(y)); }).join('') + '</div>'
        : '<p class="note">' + t('years.none') + '</p>') +
      '<div class="nudge"><p>' + (LANG === 'en'
        ? 'Model not listed? Send us the make, model and year and we will confirm the kit.'
        : '') + '</p>' +
      '<a class="btn btn-wa btn-sm" data-wa href="#" rel="noopener" target="_blank">' + ICON.wa +
      '<span>' + t('cta.whatsapp') + '</span></a></div>' +
      '</div>';
    bindContactLinks(host);
  }

  /* ---------------- material page ---------------- */
  function renderMaterial() {
    var host = document.getElementById('view-app');
    var mat = CAT.material || [];
    host.innerHTML =
      '<div class="wrap page">' +
      '<nav class="crumb"><a href="#/">' + t('crumb.home') + '</a><span>›</span>' +
      '<span>' + t('mat.h2') + '</span></nav>' +
      '<header class="page-head"><h1>' + t('mat.h2') + '</h1>' +
      '<p class="sub">' + t('mat.page.p') + '</p></header>' +
      '<ol class="spec-list">' + mat.map(function (row, i) {
        return '<li><span class="spec-n">' + (i + 1) + '</span>' +
          '<span class="spec-text">' + esc(LANG === 'en' ? row.en : row.ar) + '</span></li>';
      }).join('') + '</ol>' +
      '<p class="note spec-note">' + t('mat.note') + '</p>' +
      '<div class="nudge"><p>' + (LANG === 'en'
        ? 'Want to know if it fits your car? Send us the make, model and year.'
        : '') + '</p>' +
      '<a class="btn btn-wa btn-sm" data-wa href="#" rel="noopener" target="_blank">' + ICON.wa +
      '<span>' + t('cta.whatsapp') + '</span></a></div>' +
      '</div>';
    bindContactLinks(host);
  }

  function notFound() {
    return '<div class="wrap page"><header class="page-head"><h1>' + t('notFound') + '</h1>' +
      '<p class="sub"><a href="#/">' + t('crumb.home') + '</a></p></header></div>';
  }

  /* حالة الصفحة في الرابط: السنة، الفئة، والقطع المختارة */
  var urlState = {};
  function parseHashState() {
    /* الحالة بقت في المسار نفسه (?q=، ?v=، ?t=، ?b=) مش في الـhash.
       القراءة من الـhash كانت بتخلي أي مسار حقيقي يفتح بحالة فاضية: الزائر
       بيكتب بحث، الموقع بيوصل لـ/search?q=x، والـhash فاضي فالصفحة تطلع
       من غير نتائج. الـhash لسه بيتقرا للينكات القديمة #/... بس. */
    var h = (location.hash && location.hash.indexOf('#/') === 0) ? location.hash : '';
    var src = h || (location.search || '');
    var i = src.indexOf('?');
    var out = {};
    if (i === -1) return out;
    src.slice(i + 1).split('&').forEach(function (kv) {
      var p = kv.split('=');
      if (p[0]) out[decodeURIComponent(p[0])] = decodeURIComponent(p[1] || '');
    });
    return out;
  }

  /* ---------------- routing ---------------- */
  var homeEl = document.getElementById('view-home');
  var appEl = document.getElementById('view-app');

  /* h1 واحد ظاهر في الصفحة: عنوان الهيرو h1 على الرئيسية، ولما تتعرض صفحة
     تانية (كيت/ماركة/بحث) بنحوّله لـdiv عشان مايبقاش فيه h1 مخفي مع h1
     الصفحة الظاهر، ولما نرجع للرئيسية بنرجّعه. */
  var HOME_H1_HTML = null;
  function setHomeH1(on) {
    /* عنوان الهيرو المخفي: بيفضل div دايمًا، عشان مايبقاش h1 مخفي في الصفحة. */
    var hero = document.querySelector('#view-home .hero h1, #view-home .hero-h1');
    if (hero && hero.tagName === 'H1') {
      HOME_H1_HTML = hero.innerHTML;
      var d = document.createElement('div');
      d.className = 'hero-h1';
      d.setAttribute('data-i18n-html', hero.getAttribute('data-i18n-html') || '');
      d.innerHTML = hero.innerHTML;
      hero.parentNode.replaceChild(d, hero);
    }
    /* عنوان الشريحة الظاهر هو الـh1 الوحيد على الرئيسية. */
    var titles = [].slice.call(document.querySelectorAll('#view-home .hs-h'));
    var done = false;
    titles.forEach(function (t) {
      var visible = !!(t.offsetWidth || t.offsetHeight);
      var wantH1 = on && visible && !done;
      if (wantH1) done = true;
      var tag = wantH1 ? 'H1' : 'H2';
      if (t.tagName !== tag) {
        var el = document.createElement(tag);
        el.className = t.className;
        el.innerHTML = t.innerHTML;
        if (t.getAttribute('data-i18n-html')) el.setAttribute('data-i18n-html', t.getAttribute('data-i18n-html'));
        t.parentNode.replaceChild(el, t);
      }
    });
  }

  function showHome() {
    setHomeH1(true);
    currentWaText = null;
    document.body.classList.add('is-home');
    bindContactLinks(document.querySelector('.mobile-bar'));
    appEl.hidden = true;
    var wk = document.getElementById('view-work');
    if (wk) wk.hidden = true;
    homeEl.hidden = false;
    /* الشريحة بتترسم بعد كده: بنعيد المحاولة بعد الرسم. */
    setTimeout(function () { setHomeH1(true); }, 60);
    setTimeout(function () { setHomeH1(true); }, 600);
  }

  /* المنيو والهيدر من مصدر واحد: المنيو بياخد نفس لينكات الهيدر بالظبط،
     فمستحيل يختلفوا عن بعض. */
  function cloneNavIntoPanel() {
    var src = document.querySelector('.site-head .nav');
    var dst = document.querySelector('.nav-panel-in');
    if (!src || !dst || dst.getAttribute('data-cloned')) return;
    dst.innerHTML = src.innerHTML;
    dst.setAttribute('data-cloned', '1');
  }

  /* عنوان صفحة اتشالت: بيتقرا من الكتالوج نفسه، من unpublished[].redirectTo،
     مش من خريطة مكتوبة بالإيد - عشان أي صف بيتشال في المستقبل يجيب معاه تحويله
     ومحدش يفتكر يضيف سطر في الكود. المفتاح هو id الصف مش الـhandle، لأن لينك
     الصفحة في الموقع #/kit/<brand>/<row id> والـhandle للصورة بس. */
  function kitRedirect(id) {
    var un = (typeof CAT !== 'undefined' && CAT && CAT.unpublished) || [];
    for (var i = 0; i < un.length; i++) {
      if (un[i] && un[i].id === id && un[i].redirectTo) return un[i].redirectTo;
    }
    return null;
  }

  /* ---------- عنوان الصفحة ووصفها من المسار ----------
     كل مسار بياخد عنوان ووصف خاصين بيه، عربي افتراضي وإنجليزي مع التوجل.
     الكلام مكتوب زي ما واحد بيدور عليه فعلاً: الماركة والموديل والسنين وكلمة
     حماية، مش قايمة كلمات محشورة. نفس الدالة بتشتغل مع تغيير اللغة لأن
     setLang بينده route(). */
  var SITE_ORIGIN = 'https://inshield-catalogue.inshield-eg.workers.dev';
  function setMetaName(name, val) {
    var el = document.querySelector('meta[name="' + name + '"]');
    if (el) el.setAttribute('content', val);
  }
  function setMetaProp(prop, val) {
    var el = document.querySelector('meta[property="' + prop + '"]');
    if (el) el.setAttribute('content', val);
  }
  /* نفس قواعد piecesPhrase في السيرفر: «قطعة واحدة»، «قطعتين»، «٣ إلى ١٠ قطع»،
     وبعد كده «قطعة». الاتنين لازم يقولوا نفس الكلام، وإلا العنوان بيتغيّر
     في المتصفح بعد ما السيرفر بعته. */
  function piecesPhraseJs(n) {
    var k = Number(n) || 0;
    if (k === 1) return 'قطعة واحدة مقصوصة';
    if (k === 2) return 'قطعتين مقصوصتين';
    if (k >= 3 && k <= 10) return k + ' قطع مقصوصة';
    return k + ' قطعة مقصوصة';
  }

  /* بلوك «In English» في آخر صفحة الكيت — نفس نص السيرفر بالحرف. */
  function kitEnBlock(b, m, n, yrs) {
    var nm = b.name + ' ' + m.name;
    var title = 'Interior protection kit for ' + nm + (yrs ? ' ' + yrs : '') + (n ? ' — ' + n + ' pieces' : '');
    var some = (m.pieces || []).slice(0, 3).map(function (pc) { return pc.en || ''; }).filter(Boolean).join(', ');
    return '<section class="ap-en-foot" lang="en"><h2>In English</h2><p>' +
      esc(title) + (some ? ': ' + esc(some) + '.' : '.') + ' ' +
      'Pre-cut TPU film, clear and self-healing, cut to the exact model and year. Shipped across Egypt and fitted at your door. Ask for your kit on WhatsApp.</p></section>';
  }

  /* بلوكات JSON-LD بتيجي من السيرفر في <head>. الراوتر بيعيد رسم #view-app،
     وكانت البلوكات بتتمسح فجوجل مش بيشوف أي structured data. بناخد نسخة عند
     أول تحميل ونرجّعها بعد أي رسم لو اختفت. */
  var LD_BLOCKS = [];
  try {
    [].forEach.call(document.querySelectorAll('script[type="application/ld+json"]'), function (sc) {
      LD_BLOCKS.push(sc.textContent);
    });
  } catch (e) {}
  function restoreLdJson() {
    if (!LD_BLOCKS.length) return;
    var now = document.querySelectorAll('script[type="application/ld+json"]').length;
    if (now >= LD_BLOCKS.length) return;
    LD_BLOCKS.forEach(function (txt) {
      var sc = document.createElement('script');
      sc.type = 'application/ld+json';
      sc.textContent = txt;
      document.head.appendChild(sc);
    });
  }

  function setPageMeta() {
    var EN = LANG === 'en';
    /* نفس الحقيقة اللي الراوتر بيمشي عليها: الـhash لو اللينك قديم،
       والمسار الحقيقي لو الزائر على /brands/<ماركة>/<slug>. القراءة من
       الـhash بس كانت بتمسح عنوان الصفحة اللي السيرفر كتبه وترجع العنوان
       العام على كل صفحة عربية. */
    var h = ((location.hash && location.hash.indexOf('#/') === 0) ? location.hash : hashForPath(location.pathname, location.search)).split('?')[0];
    var parts = h.replace(/^#\/?/, '').split('/').filter(Boolean);
    var title = EN ? 'InShield — car interior protection film, cut to fit'
                   : 'إن شيلد InShield — حماية سيارات بفيلم TPU مقصوص على المقاس';
    var desc = EN ? 'Clear TPU interior protection film pre-cut for your exact car model. Choose your car and see every protected piece.'
                  : 'فيلم حماية داخلي TPU شفاف مقصوص على مقاس عربيتك بالظبط. اختار عربيتك وشوف كل قطعة حماية بتتركب فين.';
    var kind = parts[0] || '';
    if (kind === 'kit' && parts[1] && parts[2]) {
      var b = brandById[decodeURIComponent(parts[1])];
      var m = b && (b.models || []).filter(function (x) { return x.id === decodeURIComponent(parts[2]); })[0];
      if (b && m) {
        var nm = EN ? (b.name + ' ' + m.name) : ((b.ar || b.name) + ' ' + (m.nameAr || m.name));
        var yrs = windowLabel(m) || yearsLabel(m) || '';
        var n = pieceTotal(m.pieces);
        var some = (m.pieces || []).slice(0, 3).map(function (pc) { return pieceName(pc); }).filter(Boolean).join(EN ? ', ' : '، ');
        /* نفس عنوان السيرفر بالحرف. قبل كده الكود ده كان بيرجّع الصيغة القديمة
           («حماية … | إن شيلد») فوق العنوان الجديد اللي السيرفر بعته، وجوجل
           بيشغّل الجافاسكريبت، فالتغيير كان بيضيع في القراءة اللي فيها JS. */
        title = !n
          ? (EN ? ('Interior protection kit for ' + nm + (yrs ? ' ' + yrs : '') + ' — pre-cut to fit')
                : ('فيلم حماية داخلي ' + nm + (yrs ? ' ' + yrs : '') + ' — كيت مقصوص على المقاس'))
          : (EN ? ('Interior protection kit for ' + nm + (yrs ? ' ' + yrs : '') + ' — ' + n + ' pieces')
                : ('فيلم حماية داخلي ' + nm + (yrs ? ' ' + yrs : '') + ' — كيت من ' + piecesPhraseJs(n)));
        desc = EN ? ('Pre-cut TPU interior protector for ' + nm + (yrs ? ' ' + yrs : '') + ': ' + n + ' pieces' + (some ? ' including ' + some : '') + '. Cut to fit, clear, no trimming.')
                  : ('كيت حماية داخلية لـ ' + nm + (yrs ? ' ' + yrs : '') + ': كيت من ' + n + ' قطع مقصوصة على المقاس' + (some ? ' زي ' + some : '') + '. فيلم TPU شفاف بيحمي من الخدوش.');
      }
    } else if (kind === 'brand' && parts[1]) {
      var bb = brandById[decodeURIComponent(parts[1])];
      if (bb) {
        var bnm = EN ? bb.name : (bb.ar || bb.name);
        var cnt = (bb.models || []).length;
        title = EN ? ('Interior protection kits for ' + bnm + ' — ' + cnt + ' models | InShield')
                   : ('حماية سيارات ' + bnm + ' — ' + cnt + ' موديل بكيتات مقصوصة | إن شيلد');
        desc = EN ? ('Every ' + bnm + ' model we cut a TPU interior protection kit for, ' + cnt + ' models in all. Pick your model and see the pieces.')
                  : ('كل موديلات ' + bnm + ' اللي بنقصّ لها كيت حماية داخلي، ' + cnt + ' موديل. اختار موديلك وشوف القطع.');
      }
    } else if (kind === 'brands') {
      title = EN ? 'Car brands we cut protection kits for | InShield' : 'ماركات العربيات — كيتات حماية مقصوصة | إن شيلد';
      desc = EN ? 'Browse every car brand we cut an interior protection kit for and find your model.' : 'اتفرج على كل ماركة بنقصّ لها كيت حماية داخلي، ووصل لموديل عربيتك.';
    } else if (kind === 'models' || kind === 'electric' || kind === 'search') {
      var label = kind === 'electric' ? (EN ? 'Electric cars' : 'العربيات الكهربائية')
        : kind === 'search' ? (EN ? 'Search protection pieces' : 'بحث قطع الحماية')
        : (EN ? 'All car models' : 'كل موديلات العربيات');
      title = label + (EN ? ' — interior protection kits | InShield' : ' — كيتات حماية داخلية | إن شيلد');
      desc = EN ? (label + ': pre-cut TPU interior protector for every model we cover. Search by car or piece.')
                : (label + ': حماية داخلية TPU مقصوصة على المقاس لكل موديل عندنا. دوّر بالعربية أو بالقطعة.');
    } else if (kind === 'work' || kind === 'credits' || kind === 'material') {
      /* الصفحات دي السيرفر بيدّيها عنوانها الصح، وبعدين الأبلكيشن كان بيرجّع
         عنوان الموقع العام عليها لما بياخد المسار. نفس عناوين السيرفر هنا. */
      var sec = {
        work: ['شغلنا — إن شيلد', 'Our work | InShield',
               'صور من شغل إن شيلد: كيتات حماية داخلية على عربيات حقيقية.',
               "Photos of InShield's work: interior protection kits on real cars."],
        credits: ['حقوق الصور — إن شيلد', 'Image credits | InShield',
                  'مصادر صور الكابينة، ورسمات الكيت، وتقييمات العملاء، وأسماء الماركات وشعاراتها.',
                  'Where the cabin photos, kit drawings, customer reviews and brand names and logos come from.'],
        material: ['الفيلم — حماية إن شيلد', 'The film | InShield',
                   'الفيلم اللي بنقصّه على مقاس عربيتك: TPU شفاف بيحمي من الخدوش.',
                   'The film we cut to your car: clear TPU that guards against scratches.']
      }[kind];
      if (sec) { title = EN ? sec[1] : sec[0]; desc = EN ? sec[3] : sec[2]; }
    }
    /* علامات العزل ثنائي الاتجاه اللي بتحطها windowLabel مش مكانها في عنوان
       جوجل ولا في الوصف؛ بتتشال هنا عشان العنوان يطلع نص نضيف. */
    var clean = function (x) { return String(x).replace(/[\u2066-\u2069\u200e\u200f]/g, '').replace(/\s+/g, ' ').trim(); };
    title = clean(title); desc = clean(desc);
    /* الفئة المختارة جزء من هوية الكيت، فبتظهر في عنوان التاب كمان. */
    var tr = (urlState.t || '').trim();
    if (tr && title.indexOf(tr) === -1) title = title + ' \u00b7 ' + tr;
    document.title = title;
    setMetaName('description', desc);
    setMetaProp('og:title', title);
    setMetaProp('og:description', desc);
    setMetaProp('og:url', SITE_ORIGIN + (location.pathname || '/'));
    setMetaName('twitter:title', title);
    setMetaName('twitter:description', desc);
  }

  /* ---------- المسار الحقيقي <-> الحالة اللي الراوتر بيفهمها ----------
     المسار بقى /brands/<ماركة>/<slug>، والراوتر الداخلي لسه بيفكر بالشكل
     القديم (#/kit/...). الدالتين دول هما الحقيقة الواحدة اللي بتحوّل بين
     الاتنين: كل لينك على الصفحة بيطلع مسار حقيقي، وكل مسار بيتحول لحالة
     قبل الرسم. عشان كده الصفحة بتفتح على مسار حقيقي من غير ما نعيد كتابة
     كل الراوتر. */
  var ROUTE_MAP = (function () {
    try { return JSON.parse((document.getElementById('route-map') || {}).textContent || '{}'); }
    catch (e) { return {}; }
  })();
  var BY_PATH = (function () {
    var out = {};
    var m = ROUTE_MAP.models || {};
    for (var id in m) if (m.hasOwnProperty(id)) out[m[id]] = id;
    return out;
  })();
  function brandPathOf(id) {
    return (ROUTE_MAP.brands || {})[id] || ('/brands/' + id);
  }
  /* مسار صفحة الكيت من (ماركة، id موديل): خريطة المسارات الأول، ولو مش
     موجودة (صفحة مفيهاش الخريطة) بنشيل بادئة الماركة والزيادة من الـid.
     من غير ده كان اللينك بيتكتب بالـid ويرجع 404 على الريفريش. */
  function kitPathFor(brandId, modelId) {
    var p = (ROUTE_MAP.models || {})[modelId];
    if (p) return p;
    var s = String(modelId || '');
    var b = String(brandId || '');
    if (b && s.indexOf(b + '-') === 0) s = s.slice(b.length + 1);
    s = s.replace(/-interior-protection-kit-pre-cut-film|-interior-protection-kit|-interior-protection-pre-cut-film|-interior-protection|-protection-kit-pre-cut-film|-protection-kit|-pre-cut-film/g, '');
    s = s.replace(/\b((?:19|20)\d{2})-\1\b/g, '$1');
    return '/brands/' + b + '/' + s.toLowerCase().replace(/[^a-z0-9-]+/g, '-').replace(/-+/g, '-').replace(/^-|-$/g, '');
  }
  function pathForHash(h) {
    if (!h || h.charAt(0) !== '#') return h || '/';
    var raw = h.slice(1);
    var qi = raw.indexOf('?');
    var q = qi > -1 ? raw.slice(qi) : '';
    var parts = (qi > -1 ? raw.slice(0, qi) : raw).replace(/^\//, '').split('/').filter(Boolean);
    var k = parts[0] || '';
    if (k === 'kit' && parts[1] && parts[2]) return kitPathFor(parts[1], parts[2]) + q;
    if (k === 'brand' && parts[1]) return brandPathOf(parts[1]) + q;
    if (k === 'brands') return '/brands' + q;
    if (k === 'models' && parts[1]) return '/years/' + parts[1] + q;
    if (k === 'models') return '/models' + q;
    if (k === 'electric') return '/electric' + q;
    if (k === 'material') return '/material' + q;
    if (k === 'work') return '/work' + q;
    if (k === 'search') return '/search' + q;
    if (k === 'year' && parts[1]) return '/years/' + parts[1] + q;
    if (k === 'model' && parts[1] && parts[2]) return '/brands/' + parts[1] + '/' + parts[2] + q;
    return '/' + q;
  }
  /* المسارات اللي السيرفر بيبنيها كاملة: /credits و/about و/privacy و/terms
     وصفحات الأدلة. العميل مالوش نسخة منها، فأي تنقّل ليها لازم يبقى تنقّل
     حقيقي في المتصفح، مش pushState. */
  function isServerPath(p0) {
    var p = String(p0 || '/').split('?')[0].split('#')[0].replace(/\/+$/, '') || '/';
    return p === '/credits' || p === '/about' || p === '/privacy' || p === '/terms' || p === '/warranty' || p === '/garage' || p === '/admin' || p.indexOf('/admin/') === 0 || p.indexOf('/guides/') === 0;
  }

  function hashForPath(path, search) {
    var p = String(path || '/').replace(/\/+$/, '') || '/';
    var q = search || '';
    if (p === '/') return '#/' + (q ? q : '');
    if (p === '/brands') return '#/brands' + q;
    if (p === '/models') return '#/models' + q;
    if (p === '/electric') return '#/electric' + q;
    if (p === '/material') return '#/material' + q;
    if (p === '/work') return '#/work' + q;
    if (p === '/search') return '#/search' + q;
    /* /credits صفحة بيبنيها السيرفر، والعميل مالوش نسخة منها. من غير السطر
       ده كان أي مسار مش معروف بيرجع '#/models'، فصفحة الحقوق كانت بتتبدل
       بقايمة الموديلات (677 موديل) قبل ما الزائر يقراها. */
    /* نفس الحكاية لصفحات الأدلة والصفحات التعريفية: السيرفر بيبنيها كاملة،
       والعميل مالوش نسخة منها. من غير السطر ده كانت بتتبدل بقايمة الموديلات. */
    if (isServerPath(p)) return '';
    var m = p.match(/^\/years\/(\d{4})$/);
    if (m) return '#/models/' + m[1] + q;
    var b = p.match(/^\/brands\/([^\/]+)$/);
    if (b) return '#/brand/' + b[1] + q;
    var k = p.match(/^\/brands\/([^\/]+)\/(.+)$/);
    if (k) {
      var id = BY_PATH[p] || k[2];
      return '#/kit/' + k[1] + '/' + id + q;
    }
    return '#/models';
  }

  /* مفتاح الصفحة الحالية: ماركة وموديل، بنفس الطريقة اللي عدّاد الفتح بيستخدمها،
     عشان نقرة واتساب وفتحة الصفحة يتقروا على نفس الصف. المسارات على الموقع
     بقت /brands/b/m من غير هاش، فالقراءة من الهاش لوحدها كانت بتسيب المفتاح فاضي. */
  window.INSHIELD_KITKEY = function () {
    try {
      var h = ((location.hash && location.hash.indexOf('#/') === 0) ? location.hash : hashForPath(location.pathname, location.search)).split('?')[0];
      var km = h.match(/^#\/kit\/([A-Za-z0-9-]+)\/([A-Za-z0-9-]+)$/);
      return km ? { b: km[1], m: km[2] } : null;
    } catch (e) { return null; }
  };
  /* كل لينك داخلي بيتكتب على الصفحة بيتحول لمساره الحقيقي بعد الرسم. */
  function rewriteLinks(root) {
    var as = (root || document).querySelectorAll('a[href^="#/"]');
    for (var i = 0; i < as.length; i++) {
      var h = as[i].getAttribute('href');
      as[i].setAttribute('href', pathForHash(h));
    }
  }
  function goPath(path, replace) {
    if (replace) history.replaceState({}, '', path);
    else if (path !== location.pathname + location.search) history.pushState({}, '', path);
    route();
  }
  function goHash(h, replace) { goPath(pathForHash(h), replace); }

  function route() {
    currentWaText = null;
    pendingVariant = null;
    /* أي رسم بيمسح بلوكات JSON-LD اللي السيرفر بعتها: بنرجّعها بعد الرسم. */
    setTimeout(restoreLdJson, 0);
    document.body.classList.remove('is-home');
    bindContactLinks(document.querySelector('.mobile-bar'));
    var h = (location.hash && location.hash.indexOf('#/') === 0) ? location.hash
      : hashForPath(location.pathname, location.search);
    /* أنكور عادي في الصفحة الرئيسية (#why، #contact): الـhash ده مش مسار،
       وكان بيتحسب من المسار فبيرجع '#/'، فالصفحة تفضل واقفة فوق والعنوان
       يقول إنها نزلت. بناخده زي ما هو، والفرع اللي تحت بينزل على القسم. */
    if (location.hash && location.hash.length > 1 && location.hash.indexOf('#/') !== 0 &&
        (location.pathname === '/' || location.pathname === '/index.html')) {
      h = location.hash;
    }
    /* مسار السيرفر بيعرضه لوحده (زي /credits): مفيش hash، فنسيب الصفحة
       اللي جاية من السيرفر زي ما هي بدل ما نستبدلها بصفحة تانية. */
    /* صفحة السيرفر: عنوانها ووصفها اتكتبوا في الهيد خلاص. setPageMeta هنا
       كانت بترجّع عنوان الرئيسية على صفحة الدليل. */
    if (!h) return;
    urlState = parseHashState();
    /* أي صفحة مش صفحة عربية: مفيش عربية في الخلفية */
    setPageBg(null);
    if (h.indexOf('#/') === 0) {
      var parts = h.split('?')[0].slice(2).split('/').filter(Boolean);
      homeEl.hidden = true;
      /* صفحة تانية ظاهرة: عنوان الهيرو مايفضلش h1 مخفي. */
      setHomeH1(false);
      var wk = document.getElementById('view-work');
      if (wk && parts[0] !== 'work') wk.hidden = true;
      appEl.hidden = false;
      if (parts[0] === 'brands') renderBrands();
      else if (parts[0] === 'brand' && parts[1]) renderBrand(decodeURIComponent(parts[1]));
      else if (parts[0] === 'search') { applyDeliveryParam(urlState.delivery); renderSearch(urlState.q || '', urlState); }
      /* قسم الكهربائية بقى نفس صفحة الكتالوج على قايمة electric.models:
         كروت بصورة الكابينة، ونفس السنين وشكل العرض والبحث. */
      else if (parts[0] === 'electric') renderModels('', true);
      else if (parts[0] === 'models') renderModels(parts[1] ? decodeURIComponent(parts[1]) : '');
      else if (parts[0] === 'year' && parts[1]) renderYear(decodeURIComponent(parts[1]));
      else if (parts[0] === 'material') renderMaterial();
      else if (parts[0] === 'work') renderWork();
      /* صفحة /model/ كانت نصّها مبني: الكارت وصفحة الكيت هما المكانين.
         أي لينك قديم لسه شغال، بيحوّل على صفحة الكيت. */
      else if (parts[0] === 'model' && parts[1] && parts[2]) {
        goHash('#/kit/' + parts[1] + '/' + parts[2] + (h.indexOf('?') > -1 ? h.slice(h.indexOf('?')) : ''), true);
        return;
      }
      else if (parts[0] === 'kit' && parts[1] && parts[2]) {
        /* الهاش ممكن يوصل بالslug (زي /brands/bmw/x3-2026-2027) أو بالـid القديم.
           الاتنين بيتحوّلوا لـid واحد من خريطة المسارات، وrenderModel بيشتغل بالـid.
           من غير التحويل ده كان بيرجع /models على أي لينك بالslug. */
        var kBrand = decodeURIComponent(parts[1]).toLowerCase();
        var kTok = decodeURIComponent(parts[2]);
        var kId = BY_PATH['/brands/' + kBrand + '/' + kTok] || '';
        if (!kId && (ROUTE_MAP.models || {})[kTok]) kId = kTok;
        if (kId) kTok = kId;
        /* صفحة اتشالت: بيتحوّل على اللي ورثتها، بنفس شكل لينك الـmodel القديم فوق. */
        var aliasTo = kitRedirect(kTok);
        if (aliasTo) { goHash('#/kit/' + kBrand + '/' + aliasTo + (h.indexOf('?') > -1 ? h.slice(h.indexOf('?')) : ''), true); return; }
        renderModel(kBrand, kTok);
      }
      else if (!parts.length) { showHome(); }
      /* عنوان مش معروف (موديل اتشال، أو لينك قديم مكتوب بالإيد): العميل
         بيتبعت لقايمة الموديلات بدل صفحة فاضية، لأن عنوان «مش موجود»
         بالعربي لسه من غير كلام منه والعنصر الفاضي بيتشال من العرض. */
      else if (location.pathname !== '/models') { goPath('/models', true); return; }
      else { appEl.innerHTML = notFound(); }
      window.scrollTo(0, 0);
    } else {
      showHome();
      /* الناف بيوعد بقسم جاهز، فالقفلة لازم تحصل بعد الرسم. كانت smooth وبتنفّذ
         قبل ما الهوم يترسم، فالزائر بيدوس الماركات ويلاقي نفسه فوق الصفحة -
         أو في مكان فاضي. دورين rAF بعد showHome، وبنجيب العنصر تاني جوه
         الفريم لأنه ممكن يكون اتعاد بناؤه. */
      (function landOnSection() {
        var id = h.slice(1);
        var tries = 0;
        function go() {
          var t = document.getElementById(id);
          if (!t) return;
          t.scrollIntoView({ block: 'start' });
          /* الرسم بيكمل بعد أول قفلة (صور بتوصل وبتطوّل الصفحة)، فبنتأكد
             إننا لسه عند القسم ونعيد المحاولة لو رجعنا لفوق. */
          if (tries++ < 2) {
            setTimeout(function () {
              var r = document.getElementById(id);
              if (r && Math.abs(r.getBoundingClientRect().top) > 8) go();
            }, 350);
          }
        }
        requestAnimationFrame(function () {
          requestAnimationFrame(go);
        });
      })();
    }
    /* العنوان والوصف بيتحسبوا بعد الرسم، لأنهم بيقروا اسم العربية اللي اتفتحت. */
    setPageMeta();
    rewriteLinks(document);
    /* أزرار الواتساب في الهيدر والفوتر بتاخد سطر الصفحة اللي الزائر واقف عليها.
       بعد الرسم، عشان السطر يبقى فيه اسم العربية اللي اتفتحت. */
    bindContactLinks(document);
  }

  /* ---------------- language ---------------- */
  function applyLang() {
    document.documentElement.lang = LANG;
    document.documentElement.dir = LANG === 'en' ? 'ltr' : 'rtl';
    [].forEach.call(document.querySelectorAll('[data-i18n]'), function (el) {
      var v = t(el.getAttribute('data-i18n'));
      /* قاموس ناقص ما بيمسحش نص مكتوب: القيمة الفاضية بتسيب النص اللي في
         الصفحة زي ما هو. العنصر بيتشال بس لو هو فاضي أصلاً - عشان مفيش
         عنصر بيفتح فاضي (زي سؤال في الأسئلة الشائعة من غير جواب). */
      if (String(v).trim() !== '') { el.textContent = v; el.style.display = ''; }
      else if (String(el.textContent || '').trim() === '') { el.style.display = 'none'; }
      else { el.style.display = ''; }
    });
    [].forEach.call(document.querySelectorAll('[data-i18n-html]'), function (el) {
      el.innerHTML = t(el.getAttribute('data-i18n-html'));
    });
    [].forEach.call(document.querySelectorAll('[data-i18n-ph]'), function (el) {
      el.setAttribute('placeholder', t(el.getAttribute('data-i18n-ph')));
    });
    /* شرائح السلايدر بقت بيانات في slides.json، فالنصين (عربي/إنجليزي) جايين مع
       الشريحة نفسها بدل قاموس الترجمة. الإنجليزي لو فاضي، العربي بيفضل زي ما هو. */
    [].forEach.call(document.querySelectorAll('[data-slide-h],[data-slide-cta]'), function (el) {
      var v = el.getAttribute(LANG === 'en' ? 'data-en' : 'data-ar');
      if (String(v == null ? '' : v).trim() !== '') el.textContent = v;
    });
    /* القايمتين بيعيدوا بناء نفسهم من الكود، فالسطر الأول بيتكتب هنا كمان */
    var ysel = document.getElementById('pickYear');
    if (ysel && ysel.options[0]) ysel.options[0].textContent = t('pick.anyYear');
    var tsel = document.getElementById('pickTrim');
    if (tsel && tsel.options[0]) tsel.options[0].textContent = t('pick.anyTrim');
    var lt = document.getElementById('langToggle');
    if (lt) { lt.textContent = LANG === 'en' ? 'ع' : 'EN'; lt.setAttribute('data-lang', LANG); }
    var lt2 = document.getElementById('langToggle2');
    if (lt2) lt2.textContent = LANG === 'en' ? 'ع' : 'EN';
    /* بلوك التقييم بيتبني بالجافاسكريبت عند التحميل، فلازم يتبني تاني مع تغيير اللغة */
    if (RV !== null) renderReviews(RV);
    /* الشاشة الأولى بتتبني بالجافاسكريبت كمان */
    if (STAGE && STAGE.row) stagePick(STAGE.row);
  }

  /* اللغة اختيار العميل، ومحفوظ: القايمة والعناوين والاتجاه كلهم بيتبنوا من LANG */
  function setLang(l) {
    LANG = (l === 'en') ? 'en' : 'ar';
    try { localStorage.setItem('inshield-lang', LANG); } catch (e) {}
    /* الكوكي مرآة للتخزين، عشان القراءة الجاية تبقى من أول لحظة. */
    try { document.cookie = 'inshield_lang=' + LANG + '; path=/; max-age=' + (365 * 24 * 3600) + '; samesite=lax'; } catch (e) {}
    applyLang();
    route();
    /* اللي بيتبني بالجافاسكريبت (الماتريال، الأكثر مبيعاً، الماركات، التواصل) لازم يتبني
       تاني باللغة الجديدة، وإلا نص الصفحة بيفضل بلغة قديمة */
    renderHome();
    bindContactLinks(document);
    scheduleBi();
  }

  /* ---------------- hero slider ---------------- */
  function initSlider() {
    var root = document.getElementById('hslider');
    if (!root) return;
    var slides = [].slice.call(root.querySelectorAll('.hs-slide'));
    var dots = [].slice.call(root.querySelectorAll('.hs-dot'));
    if (slides.length < 2) return;

    var i = 0, timer = null, holding = false;
    /* السلايدر بيقلب لوحده كل ٣ ثواني، بس مش وهو مش ظاهر، ولا وهو بيتسحب،
       ومش خالص لو النظام طالب تقليل الحركة. الأسهم والسحب شغالين زي ما هما. */
    var DWELL = 3000;
    var reduce = false;
    try { reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches; } catch (e) {}

    function show(n) {
      i = (n + slides.length) % slides.length;
      slides.forEach(function (s, k) {
        s.classList.toggle('is-on', k === i);
        s.setAttribute('aria-hidden', k === i ? 'false' : 'true');
      });
      /* الحلقة بتقفل: أول سلايد بياخد الأخير على شماله، وآخر سلايد بياخد الأول على يمينه */
      slides.forEach(function (s) { s.classList.remove('is-left', 'is-right'); });
      if (slides.length > 2) {
        if (i === 0) slides[slides.length - 1].classList.add('is-left');
        if (i === slides.length - 1) slides[0].classList.add('is-right');
      }
      dots.forEach(function (d, k) {
        d.classList.toggle('is-on', k === i);
        d.setAttribute('aria-selected', k === i ? 'true' : 'false');
      });
    }
    function stop() { if (timer) { clearInterval(timer); timer = null; } }
    function start() {
      stop();
      /* اللي طالب تقليل الحركة مايتحركش لوحده خالص */
      if (reduce) return;
      timer = setInterval(function () {
        /* التاب المخفي مايتحركش، عشان الرجوع ما يلاقيش السلايدر جري عشر مرات */
        if (document.hidden || holding) return;
        show(i + 1);
      }, DWELL);
    }
    try {
      var mq = window.matchMedia('(prefers-reduced-motion: reduce)');
      var onMq = function (e) { reduce = e.matches; if (reduce) stop(); else start(); };
      if (mq.addEventListener) mq.addEventListener('change', onMq); else if (mq.addListener) mq.addListener(onMq);
    } catch (e) {}

    dots.forEach(function (d, k) {
      d.addEventListener('click', function () { show(k); start(); });
    });
    /* إيده على السلايدر بس هي اللي بتوقفه، وترجع لوحدها لما يسيبها.
       الوقوف بمجرد إن الماوس فوقه كان بيخليه يبان واقف. */
    root.addEventListener('pointerdown', function () { holding = true; stop(); });
    document.addEventListener('pointerup', function () { if (holding) { holding = false; start(); } });
    document.addEventListener('pointercancel', function () { if (holding) { holding = false; start(); } });
    root.addEventListener('focusin', stop);
    root.addEventListener('focusout', start);
    root.addEventListener('keydown', function (e) {
      if (e.key === 'ArrowLeft') { show(i + 1); start(); }
      else if (e.key === 'ArrowRight') { show(i - 1); start(); }
    });
    document.addEventListener('visibilitychange', function () { if (document.hidden) stop(); else start(); });

    show(0);
    if (/[?&]still=1/.test(location.href)) return;
    start();
  }

  /* قراءة تانية بعد ما الصفحة تخلص: لو التخزين ما كانش جاهز في أول لحظة
     وظهر فيه اختيار مختلف، الاختيار بيكسب. */
  function resyncLang() {
    var want = cookieLang() || storedLang();
    if (want && want !== LANG) setLang(want);
  }

  /* ---- زرار القائمة: مكوّن واحد في الهيدر، وبيتظبط على كل الصفحات ----
     كان جوه init()، وinit مش بيشتغل على الصفحات اللي بيبنيها السيرفر
     (الضمان والجراج)، فزرار القائمة كان بيبقى ميت هناك. */
  var closeMenu = function () {};
  var menuBound = false;
  function bindMenu() {
    if (menuBound) return;
    var menuBtn = document.getElementById('menuBtn');
    var panel = document.getElementById('navPanel');
    if (!menuBtn || !panel) return;
    menuBound = true;
    /* الدرج بيفتح على قد الشاشة، والهيدر عليه backdrop-filter وده بيعمل حاوية
       للعناصر الـfixed اللي جواه، فبنطلعه بره الهيدر عشان ياخد الشاشة كلها. */
    if (panel.parentNode !== document.body) document.body.appendChild(panel);
    var head = document.createElement('div');
    head.className = 'nav-head';
    var navClose = document.createElement('button');
    navClose.type = 'button';
    navClose.id = 'navClose';
    navClose.className = 'menu-btn nav-close';
    navClose.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 7l10 10M17 7L7 17"/></svg>';
    head.appendChild(navClose);
    panel.insertBefore(head, panel.firstChild);
    function setMenu(open) {
      panel.hidden = !open;
      menuBtn.setAttribute('aria-expanded', open ? 'true' : 'false');
      navClose.setAttribute('aria-label', LANG === 'en' ? 'Close the menu' : 'إغلاق القائمة');
      if (open) {
        document.documentElement.classList.add('nav-open');
        panel.scrollTop = 0;
      } else {
        document.documentElement.classList.remove('nav-open');
      }
    }
    closeMenu = function () { if (!panel.hidden) setMenu(false); };
    menuBtn.addEventListener('click', function () { setMenu(panel.hidden); });
    navClose.addEventListener('click', function () { closeMenu(); });
    panel.addEventListener('click', function (e) {
      if (e.target.closest && e.target.closest('a')) closeMenu();
    });
    document.addEventListener('click', function (e) {
      if (panel.hidden) return;
      if (menuBtn.contains(e.target) || panel.contains(e.target)) return;
      closeMenu();
    });
    document.addEventListener('keydown', function (e) { if (e.key === 'Escape') closeMenu(); });
    /* الرجوع من الـbfcache أو تكبير الشاشة فوق 1200: الدرج يتقفل وقفل
       التمرير يتشال، عشان الصفحة ترد على الدوس زي الأول. */
    window.addEventListener('pageshow', function () { closeMenu(); });
    window.addEventListener('resize', function () { if (window.innerWidth >= 1200) closeMenu(); });
  }

  /* ---------------- init ---------------- */
  function init() {
    buildIndex();
    buildBiIndex();
    document.getElementById('year').textContent = new Date().getFullYear();
    applyLang();
    initSlider();
    renderHome();
    bindSearch();
    hideEmptyLinks();
    bindHeadSearch();
    bindContactLinks(document);
    /* زرار الرجوع في المتصفح وإيماءة الرجوع في الموبايل: من غير المستمع ده
       الزائر بيخرج من الموقع بدل ما يرجع صفحة. */
    window.addEventListener('popstate', function () { route(); });
    /* كل لينك داخلي بيتنقل بـpushState، فالموقع بيفضل سريع زي الأول
       والURL بيفضل مسار حقيقي. */
    document.addEventListener('click', function (e) {
      if (e.defaultPrevented || e.button || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      var a = e.target && e.target.closest ? e.target.closest('a') : null;
      if (!a) return;
      if (a.target && a.target !== '_self') return;
      if (a.hasAttribute('download')) return;
      var href = a.getAttribute('href') || '';
      if (href.charAt(0) !== '/' || href.indexOf('//') === 0) return;
      /* صفحة بيبنيها السيرفر: بنسيب المتصفح ينقل بنفسه. قبل كده كنا بنعمل
         preventDefault وpushState، والـrouter مالوش نسخة من الصفحة، فالعنوان
         في الشريط كان بيتغيّر والصفحة تفضل زي ما هي — لمسة تعمل صفر حاجة
         والعنوان يقول إنها عملت. */
      if (isServerPath(href)) return;
      e.preventDefault();
      goPath(href);
    });
    route();

    var lb = document.getElementById('lightbox');
    if (lb) {
      lb.addEventListener('click', function (e) { if (e.target === lb) closeLightbox(); });
      /* الضغط على اللوحة في صفحة الكيت بيفتحها مكبّرة. */
      document.addEventListener('click', function (e) {
        var img = e.target && e.target.closest ? e.target.closest('#kmMain img, .ki-stage img, .km-main img') : null;
        if (!img) return;
        e.preventDefault();
        openPlateZoom(img.currentSrc || img.src, img.getAttribute('alt') || '');
      });
      var lc = document.getElementById('lbClose');
      if (lc) lc.addEventListener('click', closeLightbox);
      document.addEventListener('keydown', function (e) { if (e.key === 'Escape') closeLightbox(); });
    }
    var strip = document.getElementById('workStripGrid');
    bindTiles(strip);
    var stripN = stripCount();
    window.addEventListener('resize', function () {
      var n = stripCount();
      if (n === stripN) return;
      stripN = n;
      renderWorkStrip();
    });
    watchBi();
    bilingualize(document.body);
    /* الرسم بيتكبّر بلمسة: نفس خلية الشبكة في طبقة فوق الشاشة بعرضها،
       واللمسة أو Esc بتقفلها. مفيش أصل جديد ولا صورة تانية. */
    document.addEventListener('click', function (e) {
      var t = e.target && e.target.closest ? e.target.closest('.km-page') : null;
      if (!t) return;
      var ov = document.createElement('div');
      ov.className = 'km-zoom';
      var box = document.createElement('div');
      var st = t.style || {};
      box.style.backgroundImage = st.backgroundImage || ('url("' + (t.getAttribute('src') || '') + '")');
      box.style.backgroundSize = st.backgroundSize || 'contain';
      box.style.backgroundPosition = st.backgroundPosition || 'center';
      box.style.backgroundRepeat = 'no-repeat';
      ov.appendChild(box);
      function close() { if (ov.parentNode) ov.parentNode.removeChild(ov); document.removeEventListener('keydown', onKey); }
      function onKey(ev) { if (ev.key === 'Escape') close(); }
      ov.addEventListener('click', close);
      document.addEventListener('keydown', onKey);
      document.body.appendChild(ov);
    });
    window.addEventListener('hashchange', function () { route(); scheduleBi(); countCarView(); });
    countCarView();   /* لينك متشير على عربية معينة: أول فتحة بتتحسب من غير hashchange */
    /* وقراءة اللغة تاني بعد ما كل حاجة جاهزة، لو التخزين كان لسه بيصحى */
    resyncLang();
    window.addEventListener('load', resyncLang);

    /* ---- عدّاد فتح صفحات العربيات ----
       نبضة واحدة كل ما المسار يبقى صفحة عربية. بتتبعت بعد ما الصفحة تبقى جاهزة،
       ولو فشلت مفيش حاجة على الصفحة بتحس. مش بتعد مرتين لنفس العربية في نفس
       الفتحة، ومش بتعد لمسة الصورة في الرئيسية لأنها مش بتغير المسار. */
    /* مصدر الزيارة: بيتقرا مرة واحدة وقت التحميل، لأن الموقع بيغيّر اللينك بعد كده
       والزيارة بتتنسسب للّي وصلت منه. المُحيل كامل بيتبعت والسيرفر بياخد الهوست بس. */
    var LANDING = (function () {
      var o = { r: '', us: '', um: '', uc: '' };
      try { o.r = document.referrer || ''; } catch (e) {}
      try {
        var sp = new URLSearchParams(location.search || '');
        o.us = sp.get('utm_source') || '';
        o.um = sp.get('utm_medium') || '';
        o.uc = sp.get('utm_campaign') || '';
      } catch (e2) {}
      return o;
    })();
    var lastViewKey = '';
    function countCarView() {
      try {
        var h = ((location.hash && location.hash.indexOf('#/') === 0) ? location.hash : hashForPath(location.pathname, location.search)).split('?')[0];
        var m = h.match(/^#\/kit\/([A-Za-z0-9-]+)\/([A-Za-z0-9-]+)$/);
        if (!m) return;
        var key = m[1].toLowerCase() + '/' + m[2].toLowerCase();
        if (key === lastViewKey) return;
        lastViewKey = key;
        var body = JSON.stringify({ b: m[1], m: m[2], r: LANDING.r, us: LANDING.us, um: LANDING.um, uc: LANDING.uc });
        var fire = function () {
          try {
            if (navigator.sendBeacon) {
              navigator.sendBeacon('/api/view', new Blob([body], { type: 'application/json' }));
            } else if (window.fetch) {
              fetch('/api/view', { method: 'POST', body: body, headers: { 'content-type': 'application/json' }, keepalive: true })['catch'](function () {});
            }
          } catch (e) {}
        };
        if (window.requestIdleCallback) window.requestIdleCallback(fire, { timeout: 2000 });
        else window.setTimeout(fire, 700);
      } catch (e) {}
    }

    /* ---- زرار القائمة + سويتش اللغة: مكوّن واحد في الهيدر، على كل صفحة ---- */
    bindMenu();
    function bindLangBtn(el) {
      if (!el) return;
      el.addEventListener('click', function () {
        setLang(LANG === 'en' ? 'ar' : 'en');
        closeMenu();
      });
    }
    bindLangBtn(document.getElementById('langToggle'));
    bindLangBtn(document.getElementById('langToggle2'));
  }


  /* ============================================================
     الشاشة الأولى: العربية هي الكتالوج.
     رسمة واحدة كبيرة، أرقامها هي الواجهة، والرسم بيلف باللمس.
     ============================================================ */
  var STAGE = { row: null, focus: null, turn: 0 };

  function stageSlotName(id) {
    var all = (window.INSHIELD_DIAGRAM && window.INSHIELD_DIAGRAM.slots) || [];
    for (var i = 0; i < all.length; i++) if (all[i].id === id) return LANG === 'en' ? (all[i].en || all[i].ar) : (all[i].ar || all[i].en);
    return id;
  }
  function stageRows() {
    var rows = [];
    (CAT && CAT.brands ? CAT.brands : []).forEach(function (b) {
      (b.models || []).forEach(function (m) { rows.push({ b: b, m: m }); });
    });
    return rows;
  }
  function stageDefault() {
    var rows = stageRows();
    for (var i = 0; i < rows.length; i++) if (rows[i].m.status === 'has_diagram') return rows[i];
    return rows[0] || null;
  }
  function stageTurn(v) {
    STAGE.turn = Math.max(-20, Math.min(20, v));
    var t = document.querySelector('.stage-turn');
    if (t) t.style.setProperty('--turn', STAGE.turn.toFixed(1) + 'deg');
  }
  function stageFocus(id) {
    var host = document.getElementById('stageCar');
    if (!host) return;
    STAGE.focus = (STAGE.focus === id) ? null : id;
    host.classList.toggle('is-focus', !!STAGE.focus);
    [].forEach.call(host.querySelectorAll('.dg-slot'), function (g) {
      g.classList.toggle('is-focus', g.getAttribute('data-slot') === STAGE.focus);
    });
    [].forEach.call(host.querySelectorAll('.dg-nums'), function (g) {
      g.classList.toggle('is-focus', g.getAttribute('data-slot') === STAGE.focus);
    });
    [].forEach.call(document.querySelectorAll('#stagePieces li'), function (li) {
      li.classList.toggle('is-on', li.getAttribute('data-slot') === STAGE.focus);
    });
  }
  function stagePick(row) {
    var host = document.getElementById('stageCar');
    if (!host || !row) return;
    STAGE.row = row; STAGE.focus = null;
    var ids = variantSlots(row.m, null);
    var svg = (window.INSHIELD_DIAGRAM || { render: function () { return ''; } })
      .render(row.m || {}, { lang: LANG, active: ids, big: true });
    host.classList.remove('is-focus');
    host.innerHTML = '<div class="stage-turn">' + svg + '</div>';
    stageTurn(STAGE.turn);
    var nm = document.getElementById('stageName');
    if (nm) nm.textContent = (LANG === 'en' ? row.b.name : (row.b.ar || row.b.name)) + ' ' + row.m.name;
    var list = document.getElementById('stagePieces');
    var slots = [].slice.call(host.querySelectorAll('.dg-slot'));
    if (list) list.innerHTML = slots.map(function (g, i) {
      var id = g.getAttribute('data-slot');
      return '<li data-slot="' + esc(id) + '"><span class="sp-n">' + (i + 1) + '</span>' + esc(stageSlotName(id)) + '</li>';
    }).join('');
    [].forEach.call(host.querySelectorAll('.dg-nums'), function (g) {
      g.addEventListener('click', function () { stageFocus(g.getAttribute('data-slot')); });
    });
    [].forEach.call(host.querySelectorAll('.dg-slot'), function (g) {
      g.addEventListener('click', function () { stageFocus(g.getAttribute('data-slot')); });
    });
    if (list) [].forEach.call(list.querySelectorAll('li'), function (li) {
      li.addEventListener('click', function () { stageFocus(li.getAttribute('data-slot')); });
    });
    bindContactLinks(document.querySelector('.stage'));
  }
  function bindStage() {
    var host = document.getElementById('stageCar');
    var inp = document.getElementById('stageSearch');
    var hits = document.getElementById('stageHits');
    if (!host) return;
    if (!host.getAttribute('data-bound')) {
      host.setAttribute('data-bound', '1');
      var sx = null, base = 0;
      host.addEventListener('pointerdown', function (e) { sx = e.clientX; base = STAGE.turn; });
      host.addEventListener('pointermove', function (e) {
        if (sx === null) return;
        stageTurn(base + (e.clientX - sx) * 0.16);
      });
      host.addEventListener('pointerup', function () { sx = null; });
      host.addEventListener('pointercancel', function () { sx = null; });
    }
    if (inp && hits && !inp.getAttribute('data-bound')) {
      inp.setAttribute('data-bound', '1');
      inp.addEventListener('input', function () {
        var q = inp.value.trim();
        if (!q) { hits.hidden = true; hits.innerHTML = ''; return; }
        var result = searchModels(q);
        var found = result.rows;
        if (!found.length) {
          hits.innerHTML = '<div class="sr-empty">' + esc(t('search.none')) + '</div>';
          hits.hidden = false;
          return;
        }
        hits.innerHTML = (result.approximate ? '<p class="sr-empty" role="status">' + esc(t('search.approx')) + '</p>' : '') + found.slice(0, 6).map(function (r) {
          return '<a class="sr-item" data-i="' + stageRows().indexOf(r) + '" href="#">' +
            '<span><span class="sr-name">' + esc(r.b.ar || r.b.name) + ' ' + esc(r.m.name) + '</span>' +
            '<span class="sr-brand">' + esc(r.b.name) + '</span></span>' +
            '<span class="sr-years">' + esc(windowLabel(r.m) || yearsLabel(r.m) || t('askYear')) + '</span></a>';
        }).join('');
        hits.hidden = false;
        [].forEach.call(hits.querySelectorAll('.sr-item'), function (a) {
          a.addEventListener('click', function (ev) {
            ev.preventDefault();
            var r = stageRows()[Number(a.getAttribute('data-i'))];
            if (r) { stagePick(r); hits.hidden = true; inp.value = ''; stageTurn(0); }
          });
        });
      });
      inp.addEventListener('keydown', function (e) {
        if (e.key !== 'Enter') return;
        var q = inp.value.trim();
        var found = q ? searchModels(q).rows : [];
        if (found.length) { stagePick(found[0]); hits.hidden = true; inp.value = ''; }
      });
    }
    stagePick(STAGE.row || stageDefault());
  }

  /* الأقسام: تلات قطع بس، بكلام العميل نفسه: الشاشات والعدادات والبيانو بلاك.
     مفيش قسم رابع ومفيش قسم من عندنا. كل قسم بيفتح النتائج. */
  var PIECES = [
    { id: 'screens', ar: 'الشاشات', en: 'Screens', slots: ['center-display'], anchor: 'center-display' },
    { id: 'cluster', ar: 'العدادات', en: 'Instrument clusters', slots: ['cluster'], anchor: 'cluster' },
    { id: 'piano', ar: 'البيانو بلاك', en: 'Piano black', slots: ['dash-panel', 'ac-panel', 'gear-shift'], anchor: 'dash-panel' }
  ];
  function pieceById(id) {
    for (var i = 0; i < PIECES.length; i++) if (PIECES[i].id === id) return PIECES[i];
    return null;
  }
  function pieceName(p) { return LANG === 'en' ? p.en : p.ar; }

  /* صورة القسم: نفس رسمة الكيت، مقصوصة على القطعة نفسها */
  /* رسمة القطعة نفسها: كل قطعة بشكلها هي، مش مربع.
     من لغة رسمة العميل: مساحة خضرا كاملة، حد غامق واحد، والفتحات فتحات
     في الشكل نفسه (evenodd) فبتبان بلون البلاتة الغامق. */
  /* كل قطعة = نفس المسارات المرسومة في رسمة الكيت، مش نسخة مبسطة منها:
     إطار الشاشة والشرايط اللي تحته، كابوني العدادات والدش الطالع منه. */
  var PIECE_SIL = {
    screens: { vb: '452 146 270 210', paths: [
      { c: 'p', d: 'M470,164 L700,156 L704,286 L466,294 Z' },
      { c: 'd', d: 'M496,182 L676,176 L678,266 L494,272 Z' },
      { c: 'p', d: 'M478,302 L640,298 L640,334 L478,338 Z' }] },
    /* العدادت: مفيش قطعة عدادات في رسمة الكيت (السبعة كلها تابلوه وشاشة وكونسول وأربع فرش أبواب)،
       فالكارت بيرسم الكابوني بشكله، مش بياخد قطعة تانية ويسماها عدادات. */
    cluster: { vb: '0 0 240 170', paths: [
      { c: 'p', d: 'M20,150 C20,50 62,20 120,20 C178,20 220,50 220,150 Z' },
      { c: 'd', d: 'M48,140 C48,64 78,44 120,44 C162,44 192,64 192,140 Z' }] },
    piano: { vb: '500 350 180 330', paths: [
      { c: 'p', d: 'M534,382 L652,376 L656,486 L636,494 L638,660 L604,662 L600,500 L582,500 L578,662 L544,660 L542,494 L530,486 Z' },
      { c: 'd', d: 'M566,412 L616,408 L618,456 L568,460 Z' }] }
  };
  function pieceSilhouette(id) {
    var p = PIECE_SIL[id];
    if (!p) return '';
    var body = '';
    (p.paths || []).forEach(function (s) {
      body += '<path class="' + (s.c === 'd' ? 'dg-detail' : 'dg-piece') + '" d="' + s.d + '"></path>';
    });
    return '<svg class="dg-sil" viewBox="' + p.vb + '" preserveAspectRatio="xMidYMid meet" focusable="false" aria-hidden="true">' +
      body + '</svg>';
  }

  function pieceArt(p) {
    if (p && PIECE_SIL[p.id]) return pieceSilhouette(p.id);
    var dg = window.INSHIELD_DIAGRAM;
    if (!dg || !dg.render) return '';
    /* الرسمة كاملة، مقصوصة على القطعة: القطعة في النص واللي حواليها بيبان،
       عشان المربعات ما تبقاش شكلين متطابقين. */
    /* القطعة بتاعة المربع هي اللي مولّعة، والباقي خفيف حواليها: عشان المربع
       يقول «دي القطعة» بدل ما يبقى زحمة خطوط كلها بنفس القوة. */
    var mine = p.anchor ? [p.anchor] : [];
    var all = (dg.slots || []).filter(function (x) { return x.eligible !== false; }).map(function (x) { return x.id; });
    var svg = dg.render({}, { lang: LANG, active: mine.length ? mine : (all.length ? all : null), plain: true });
    var box = null;
    (dg.slots || []).forEach(function (x) { if (x.id === p.anchor && x.box) box = x.box; });
    if (box && svg.indexOf('viewBox=') > -1) {
      var padX = box[2] * 0.18, padY = box[3] * 0.30;
      svg = svg.replace(/viewBox="[^"]*"/, 'viewBox="' + Math.round(box[0] - padX) + ' ' + Math.round(box[1] - padY) + ' ' +
        Math.round(box[2] + padX * 2) + ' ' + Math.round(box[3] + padY * 2) + '"');
    }
    return svg;
  }

  /* كارت البيانو بلاك: صورة الكونسول نفسها، مش رسمة */
  var CAT_PHOTO = {
    screens: 'piece-screen.jpg',
    cluster: 'piece-cluster.jpg',
    console: 'piece-console.jpg',
    door:    'piece-door.jpg',
    piano:   'piece-piano-black.jpg'
  };
  function catArt(p) {
    var f = p && CAT_PHOTO[p.id];
    if (f) {
      return '<img class="cat-photo-art" src="/assets/img/kit/' + f + '?v=1" width="700" height="405" alt="" loading="lazy" decoding="async">';
    }
    return pieceArt(p);
  }

  /* كل صفحة بتترسم في #view-app، فالمراقب بيلحق أول كروت أي صفحة */
  (function () {
    var host = document.getElementById('view-app');
    if (!host || !window.MutationObserver) return;
    new MutationObserver(scheduleEager).observe(host, { childList: true, subtree: true });
  })();

  var PIECES_ALL = PIECES;

  /* الأقسام على الرئيسية: أربع خدمات بكلامه هو، وكل واحدة بصورة تدل عليها.
     صور الخدمات هي نفس صور السلايدر (نفس الملفات، مفيش صور جديدة).
     القطع التلاتة (الشاشات/العدادات/البيانو بلاك) مكانها صفحة القطع زي ما هي. */
  var SERVICES = [
    { ar: 'سيارات', en: 'nav.brands', href: '#/models',
      m: '/assets/img/hero/car-1.jpg', d: '/assets/img/hero/car-1.jpg' },
    { ar: 'سيارات كهربائية', en: 'ev.h', href: '#/electric',
      m: '/assets/img/hero/ev-m.jpg', d: '/assets/img/hero/ev-d.jpg' },
    { ar: 'شحن لجميع المحافظات', en: 'hs3.h', href: '#/models',
      m: '/assets/img/hero/ship-m.jpg', d: '/assets/img/hero/ship-d.jpg' },
    { ar: 'التركيب عند المنزل', en: 'hs4.h', href: '#/models',
      m: '/assets/img/hero/home-m.jpg', d: '/assets/img/hero/home-d.jpg' }
  ];

  function buildCats() {
    var host = document.getElementById('catGrid');
    if (!host) return;
    host.innerHTML = SERVICES.map(function (s) {
      var label = LANG === 'en' ? t(s.en) : s.ar;
      return '<a class="cat-tile cat-tile--svc" href="' + s.href + '">' +
        '<span class="cat-photo">' +
          '<img src="' + s.d + '" alt="" loading="lazy" decoding="async">' +
        '</span>' +
        '<span class="cat-name">' + esc(label) + '</span>' +
        '</a>';
    }).join('');
  }

  /* الصفحات اللي مالهاش نسخة من السيرفر (زي /search) كانت بتتعرض فاضية:
     الهيدر والسلايدر وفوق وفوق وفجأة الفوتر، والزائر مش عارف فيه إيه.
     بنحط سطر تحميل في نفس اللحظة اللي الصفحة بتفتح فيها، وبيتشال أول ما
     الصفحة الحقيقية ترسم. الرئيسية ليها محتواها، فمش بنلمسه. */
  var BOOTED = false;
  function showBootState() {
    var el = document.getElementById('view-app');
    if (!el || BOOTED) return;
    if ((el.innerHTML || '').trim()) return;
    if (location.pathname === '/' || location.pathname === '') return;
    el.hidden = false;
    el.innerHTML = '<div class="wrap page boot-state"><p>' +
      (LANG === 'en' ? 'Loading the page…' : 'بنجهّز الصفحة…') + '</p></div>';
  }

  /* صفحة بيبنيها السيرفر (الضمان، الجراج، صفحات الأقسام): الأبلكيشن ما بيبدلش
     محتواها، بس الهيدر والفوتر وزرار اللغة ليهم لغة العميل. السيرفر بيكتب
     الاتجاه والقوايم، والزرار بيعيد تحميل الصفحة بالكوكي الجديد عشان البودي
     كمان يتكتب باللغة الصح. */
  function staticShell() {
    applyLang();
    bindMenu();
    ['langToggle', 'langToggle2'].forEach(function (id) {
      var el = document.getElementById(id);
      if (!el) return;
      el.addEventListener('click', function () {
        var next = LANG === 'en' ? 'ar' : 'en';
        try { localStorage.setItem('inshield-lang', next); } catch (e) {}
        try { document.cookie = 'inshield_lang=' + next + '; path=/; max-age=' + (365 * 24 * 3600) + '; samesite=lax'; } catch (e) {}
        location.reload();
      });
    });
  }

  function boot() {
    /* صفحة بيبنيها السيرفر بالكامل (قسم من اللوحة): الأبلكيشن ميفتحهاش وميبدلش
       محتواها. لو دخل هنا كان بيمسح القسم ويحط «مش موجود». */
    if (document.documentElement.getAttribute('data-static-page') === '1') { staticShell(); return; }
    showBootState();
    cloneNavIntoPanel();
    loadGallery().then(function () { renderWorkStrip(); });
    fetch('/assets/data/reviews.json', { cache: 'no-cache' })
      .then(function (r) { return r.ok ? r.json() : {}; })
      .then(function (rv) { renderReviews(rv); })
      .catch(function () { renderReviews({}); });
    var logosReady = fetch('/assets/data/brand-logos.json', { cache: 'no-cache' })
      .then(function (r) { return r.ok ? r.json() : {}; })
      .then(function (j) { BRAND_LOGOS = absAssets((j && j.brands) || {}); })
      .catch(function () { BRAND_LOGOS = {}; });
    /* الكتالوج كان بيستنى اللوجوهات تخلص الأول، وده كان بيضيف دورة شبكة كاملة
       قبل ما أي صفحة داخلية ترسم. الاتنين مستقلين، فبيتبعتوا مع بعض. */
    var catReady = fetch('/assets/data/catalogue.json', { cache: 'no-cache' })
      .then(function (r) { if (!r.ok) throw new Error('catalogue ' + r.status); return r.json(); });
    Promise.all([logosReady, catReady])
      .then(function (both) { return both[1]; })
      .then(function (data) { CAT = absAssets(foldDeep(data));
        if (CAT.yearWindow && CAT.yearWindow.length === 2) WINDOW = CAT.yearWindow;
        return loadPages(); })
      .then(function () { BOOTED = true; init(); bindStage(); })
      .catch(function (err) {
        var el = document.getElementById('view-app');
        if (el) { el.hidden = false; el.innerHTML = '<div class="wrap" style="padding:48px 0"><p>' +
          (LANG === 'en' ? 'The catalogue could not load.' : 'الكتالوج مافتحش.') + '</p></div>'; }
        if (window.console) console.error(err);
      });
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
})();

  /* خانة البحث اللي تحت السلايدر: بتودّي لصفحة النتائج */
  (function () {
    var f = document.getElementById('heroSearchForm');
    if (!f) return;
    f.addEventListener('submit', function (e) {
      e.preventDefault();
      var v = (document.getElementById('heroSearch').value || '').trim();
      location.href = '/search?q=' + encodeURIComponent(v);
    });
  })();

/* كارت الأكثر مبيعاً على الموبايل: أول لمسة بتقلب على رسم الكيت، والتانية بتفتح الصفحة.
   مفيش رسم للموديل = مفيش has-swap، فاللمسة بتروح للصفحة على طول. */
document.addEventListener('click', function (e) {
  var a = e.target && e.target.closest ? e.target.closest('.fc-img.has-swap') : null;
  if (!a) return;
  if (!a.classList.contains('is-swapped')) { e.preventDefault(); a.classList.add('is-swapped'); }
}, false);

/* شريط التواصل الثابت تحت على الموبايل بيقع تحت شريط الاستضافة،
   فيغطّي الواتساب والاتصال. لو الشريط ده موجود بنرفع شريطنا فوقه،
   ولو مش موجود مفيش أي حاجة بتتغير. */
(function () {
  var tries = 0;
  function lift() {
    if (document.querySelector('ship-page-badge') || document.querySelector('[class*="ship-badge"]')) {
      document.body.classList.add('has-host-badge');
      return true;
    }
    return false;
  }
  if (lift()) return;
  var iv = setInterval(function () {
    tries++;
    if (lift() || tries > 20) clearInterval(iv);
  }, 500);

  /* نقرة واتساب: بنعدّها عندنا. مفيش أي حاجة عن الشخص — ماركة الصفحة وموديلها
     وبس، زي عدّاد الفتح. وأي فشل هنا بيتبلع: النقرة لازم تكمل. */
  document.addEventListener('click', function (ev) {
    try {
      var a = ev.target && ev.target.closest ? ev.target.closest('a[href^="https://wa.me/"]') : null;
      if (!a) return;
      var b = '', m = '';
      try { var kk = window.INSHIELD_KITKEY ? window.INSHIELD_KITKEY() : null; if (kk) { b = kk.b; m = kk.m; } } catch (e2) {}
      var body = 'b=' + encodeURIComponent(b) + '&m=' + encodeURIComponent(m);
      if (navigator.sendBeacon) { navigator.sendBeacon('/api/tap', body); }
      else { fetch('/api/tap', { method: 'POST', body: body, keepalive: true }).catch(function () {}); }
    } catch (e) { /* ignore */ }
  }, true);
})();
