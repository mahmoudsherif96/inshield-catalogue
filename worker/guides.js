/* صفحات الأدلة والصفحات التعريفية: نص مكتوب بإيد، مش متولد من الداتا، عشان كده
   مش بيتحط في الكتالوج. كل صفحة بتحيل لصفحات الكتالوج الحقيقية، ودي اللي بتشيل
   التفاصيل اللي بتتغير. البودي HTML جاهز، وبيتحط جوه #view-app في نفس الـshell،
   فالفوتر والهيدر واللينكات شغالين زي أي صفحة تانية. */

export const GUIDE_PATHS = ['/guides/interior-protection', '/guides/which-kit-fits', '/about', '/privacy', '/terms'];

export const GUIDES = {
  'guides/interior-protection': {
    title: 'فيلم حماية داخلي — إيه اللي بيحميه في عربيتك | إن شيلد',
    desc: 'الفيلم بيحمي الشاشات والعدادات والبيانو بلاك من الخدوش اليومية. إيه اللي بيعمله، وإيه اللي مش بيعمله، وبيركب إزاي.',
    titleEn: 'What the kit protects in your car | InShield',
    descEn: 'The film protects the screens, the cluster and the piano black from everyday scratches. What it does, what it does not do, and how it fits.',
    body: `<article class="guide">
<h1 data-i18n="guide.protect.h1">إيه اللي الكيت بيحميه في عربيتك؟</h1>
<p data-i18n="guide.protect.p1">أول حاجة بتتخربش في العربية مش بابها. الشاشة. وبعدها العدّاد. وبعدهم الكونسول اللامع اللي بينوّر من أول يوم.</p>
<p data-i18n="guide.protect.p2">والخدوش دي مش بتيجي من حاجة كبيرة. بتيجي من منديل ورق بتشيل بيه التراب، ومن خاتم، ومن مفتاح اترمى على الكونسول، ومن شمس القاهرة اللي قاعدة على العدادات طول النهار.</p>
<h2 data-i18n="guide.protect.h2parts">الأجزاء اللي بنحميها</h2>
<p><span data-i18n="guide.protect.p3a">الكيت مش قطعة واحدة. الكيت قطع مقصوصة، كل واحدة على جزء. الفيلم بيركب على الشاشات والعدادات والبيانو بلاك، وباقي القطع بتختلف من موديل لموديل — صفحة موديلك في</span> <a href="/brands" data-i18n="guide.protect.p3link">الكتالوج</a> <span data-i18n="guide.protect.p3b">بتقولك القطع اللي بتتركب على عربيتك بالظبط.</span></p>
<h2 data-i18n="guide.protect.h2film">الفيلم إيه بالظبط</h2>
<p><span data-i18n="guide.protect.p4a">TPU شفاف، بمعالجة ذاتية للخدوش السطحية: الخدش الخفيف بيرجع يختفي مع الوقت والحرارة. ومقصوص على الموديل والسنة، مش متر بيتقص عندك بالسكين. تفاصيل</span> <a href="/material" data-i18n="guide.protect.p4link">الفيلم هنا</a><span data-i18n="guide.protect.p4b">.</span></p>
<h2 data-i18n="guide.protect.h2not">واللي هو مش بيعمله</h2>
<ul>
<li data-i18n="guide.protect.li1">مش حماية خارجية للدهان. ده شغل تاني خالص.</li>
<li data-i18n="guide.protect.li2">مش سكرينة موبايل. الفيلم ده على أجزاء الكابينة، وسمكه وتركيبه مختلفين.</li>
<li data-i18n="guide.protect.li3">مش بيغيّر شكل الصالون: شفاف، من غير لمعة زيادة ومن غير حواف باينة.</li>
</ul>
<h2 data-i18n="guide.protect.h2fit">بيركب إزاي</h2>
<p data-i18n="guide.protect.p5">بيوصلك مقصوص وجاهز يتركب. بنركب قدام بيتك، وبنشحن لكل محافظات مصر، والضمان 5 سنين.</p>
<h2 data-i18n="guide.protect.h2next">الخطوة اللي بعدها</h2>
<p><span data-i18n="guide.protect.p6a">اختار ماركة عربيتك من</span> <a href="/brands" data-i18n="foot.catalogue">الكتالوج</a> <span data-i18n="guide.protect.p6b">وشوف القطع اللي بتتركب على موديلك بالظبط. ولو موديلك مش موجود، ابعتلنا على واتساب وإحنا نقولك.</span></p>
<p class="guide-links"><span data-i18n="see.also">شوف كمان:</span> <a href="/brands/bmw/x3-2026-2027">BMW X3 2026-2027</a> · <a href="/brands/byd/yuan-up-2024">BYD Yuan Up 2024</a> · <a href="/electric" data-i18n="guide.linkElectric">العربيات الكهربائية</a> · <a href="/work" data-i18n="guide.linkWork">شغلنا</a></p>
<h2 class="guide-en-h">In English</h2>
<p dir="ltr" class="guide-en">Interior protection film is a clear TPU layer cut to fit the surfaces you touch every day: the display, the instrument cluster and the gloss black console and trim. Each kit is pre-cut for a specific model and year, so it arrives ready to install, with a five-year warranty and delivery across Egypt. Pick your car in the catalogue to see the exact pieces for your model, or message us on WhatsApp.</p>
</article>`
  },
  'guides/which-kit-fits': {
    title: 'إزاي تعرف الكيت اللي على مقاس عربيتك؟ | إن شيلد',
    desc: 'الماركة والموديل والسنة والفئة: إيه اللي بيحدد الكيت، وإيه اللي تبعته على واتساب لو مش متأكد.',
    titleEn: 'How to find the kit that fits your car | InShield',
    descEn: 'Make, model, year and trim: what decides the kit, and what to send us on WhatsApp if you are not sure.',
    body: `<article class="guide">
<h1 data-i18n="guide.fit.h1">إزاي تعرف الكيت اللي على مقاس عربيتك؟</h1>
<p data-i18n="guide.fit.p1">أربع حاجات بتحدد الكيت: الماركة، والموديل، والسنة، والفئة. تلاتة منهم سهلة، والرابعة هي اللي بتوقف الناس عندنا على واتساب.</p>
<h2 data-i18n="guide.fit.h2make">الماركة والموديل</h2>
<p data-i18n="guide.fit.p2">كل ماركة ليها كيتات لوحدها، وكل موديل ليه قطعه. BMW X3 مش زي BMW 4 Series، ولا الشاشة ولا الكونسول. عشان كده الكتالوج ماشي بالماركة الأول، وبعدين الموديل.</p>
<h2 data-i18n="guide.fit.h2year">السنة</h2>
<p data-i18n="guide.fit.p3">نفس الموديل بيتغيّر من سنة لسنة، وأحياناً التغيير في الشاشة نفسها أو في الكونسول. عشان كده كل كيت في الكتالوج مكتوب عليه سنينه، زي 2026-2027، ومش بنعمم.</p>
<h2 data-i18n="guide.fit.h2trim">الفئة</h2>
<p data-i18n="guide.fit.p4">الفئة هي نسخة العربية. BMW X3 عندنا فيها 20 - xLine و30 xDrive. الفئات ممكن تختلف في الشاشة أو الكونسول، عشان كده بنكتب الفئات على صفحة الموديل. لو فئتك مش مكتوبة، مش معناها إن مفيش كيت، معناها إننا محتاجين نتأكد منك.</p>
<h2 data-i18n="guide.fit.h2minute">إزاي تتأكد في دقيقة</h2>
<ol>
<li><span data-i18n="guide.fit.li1a">افتح صفحة ماركتك من</span> <a href="/brands" data-i18n="foot.catalogue">الكتالوج</a>.</li>
<li data-i18n="guide.fit.li2">اختار الموديل والسنة.</li>
<li data-i18n="guide.fit.li3">بص على قطع الكيت اللي ظاهرة، وقارنها باللي في عربيتك.</li>
<li data-i18n="guide.fit.li4">لو الشاشة أو الكونسول مختلفين، ابعتلنا صورة قبل ما تطلب.</li>
</ol>
<h2 data-i18n="guide.fit.h2missing">لو موديلك مش موجود</h2>
<p data-i18n="guide.fit.p5">الكتالوج فيه 677 موديل لـ84 ماركة، من 2013 لـ2027، ولسه بيكبر. لو عربيتك مش موجودة، فيه حلين: تسألنا ونقولك لو الكيت متاح، أو «تفصيل كيت» لو محتاج مقاس مخصوص.</p>
<h2 data-i18n="guide.fit.h2send">إيه اللي تبعته على واتساب</h2>
<p data-i18n="guide.fit.p6">صورة للصالون من قدام، وصورة للشاشة وهي شغالة، واسم الفئة من الرخصة أو من كتالوج العربية. بالصورتين دول بنعرف الكيت من غير ما تتحرك.</p>
<p class="guide-links"><span data-i18n="see.also">شوف كمان:</span> <a href="/models" data-i18n="work.allModels">كل الموديلات</a> · <a href="/years/2026" data-i18n="guide.link2026">موديلات 2026</a> · <a href="/brands/bmw/x3-2026-2027">BMW X3 2026-2027</a> · <a href="/brands/byd/yuan-up-2024">BYD Yuan Up 2024</a></p>
<h2 class="guide-en-h">In English</h2>
<p dir="ltr" class="guide-en">Every kit is cut for one model, one year and one trim. Start from the brand page, pick your model and year, and the page shows the exact pieces included. If your trim is not listed, or the screen in your car looks different, send a photo of the interior on WhatsApp and we will confirm the right kit before you order.</p>
</article>`
  },
  about: {
    title: 'من نحن — إن شيلد',
    desc: 'إن شيلد بتعمل فيلم حماية داخلي للعربيات، مقصوص على مقاس الموديل بالظبط: الشاشة والعدادات والبيانو بلاك.',
    titleEn: 'About us | InShield',
    descEn: 'InShield makes interior protection film for cars, cut to fit the exact model: the screen, the instrument cluster and the piano black.',
    body: `<article class="guide">
<h1 data-i18n="about.h1">إحنا مين</h1>
<p data-i18n="about.p1">إن شيلد بتعمل حاجة واحدة: فيلم حماية داخلي للعربيات، مقصوص على مقاس الموديل بالظبط.</p>
<p data-i18n="about.p2">بنحمي الأجزاء اللي بتتخربش الأول — الشاشة، والعدادات، والبيانو بلاك — من غير ما نغيّر شكل الصالون.</p>
<p data-i18n="about.p3">بنشتغل على كل ماركة. الكتالوج فيه 677 موديل لـ84 ماركة، من 2013 لـ2027، وبيزيد كل شوية.</p>
<p data-i18n="about.p4">الفيلم TPU شفاف بمعالجة ذاتية للخدوش السطحية، وضمانه 5 سنين.</p>
<p data-i18n="about.p5">الكيت بيوصلك مقصوص وجاهز يتركب. بنركب قدام بيتك، وبنشحن لكل محافظات مصر.</p>
<p data-i18n="about.p6">مفيش أسعار على الموقع: اختار الكيت اللي محتاجه وابعتلنا على واتساب، وبنرد عليك بالسعر.</p>
<p data-i18n="about.p7">تليفون: 01147020100 — وكل لينكات التواصل في آخر الصفحة.</p>
<p><span data-i18n="see.also">شوف كمان:</span> <a href="/guides/interior-protection" data-i18n="guide.protection">إيه اللي الكيت بيحميه</a> · <a href="/guides/which-kit-fits" data-i18n="guide.whichKit">إزاي تعرف كيت عربيتك</a> · <a href="/models" data-i18n="work.allModels">كل الموديلات</a></p>
</article>`
  },
  privacy: {
    title: 'سياسة الخصوصية — إن شيلد',
    desc: 'إيه اللي الموقع بيعرفه عنك وإيه اللي بيعدّه: مفيش حساب، مفيش كوكيز للزائر، وتحليلات مجمّعة بس.',
    titleEn: 'Privacy policy | InShield',
    descEn: 'What the site knows about you and what it counts: no account, no cookies for visitors, aggregate analytics only.',
    body: `<article class="guide">
<h1 data-i18n="privacy.h1">سياسة الخصوصية</h1>
<p data-i18n="privacy.p1">إحنا مش بنطلب منك تسجّل ولا تعمل حساب عشان تشوف الموقع. بتفتح، بتشوف، وبتمشي.</p>
<h2 data-i18n="privacy.h2count">إيه اللي بنعدّه</h2>
<p data-i18n="privacy.p2">بنعدّ فتح الصفحات: الماركة، والموديل، واليوم. مفيش اسم، ومفيش رقم تليفون، ومفيش إيميل، ومش بنحتفظ بعنوان IP.</p>
<h2 data-i18n="privacy.h2cookies">الكوكيز</h2>
<p data-i18n="privacy.p3">الموقع مش بيحط كوكيز للزائر. الكوكي الوحيد في الموقع بتاع دخول لوحة الإدارة، ومش بيوصلك.</p>
<h2 data-i18n="privacy.h2device">اللي بيتخزن على جهازك</h2>
<p data-i18n="privacy.p4">تفضيلين وبس: اللغة، وشكل العرض (قائمة أو شبكة). دول على جهازك إنت، وبيتشالوا لو مسحت بيانات المتصفح.</p>
<h2 data-i18n="privacy.h2host">الاستضافة والتحليلات</h2>
<p data-i18n="privacy.p5">الموقع مستضاف على Cloudflare وبيستخدم Cloudflare Web Analytics. زي أي استضافة، Cloudflare بتشوف الطلبات اللي بتوصل للموقع عشان توصّله. التحليلات دي مش بتعمل بروفايل ليك ولا بتتبعك في مواقع تانية، ومفيش إعلانات ولا بيكسلات تتبع على الموقع.</p>
<h2 data-i18n="privacy.h2wa">واتساب</h2>
<p data-i18n="privacy.p6">لما تكلمنا على واتساب، الكلام ده على واتساب، وسياسة الخصوصية بتاعتهم هي اللي بتنطبق عليه.</p>
<h2 data-i18n="privacy.h2booking">لما تحجز أو نركّب كيت</h2>
<p data-i18n="privacy.p7">لما تحجز أو نركّب كيت — بنكتب اسمك، ورقم تليفونك، ورقم العربية، والقطع اللي اتركبت. وبنحتفظ بيهم عندنا للضمان.</p>
<h2 data-i18n="privacy.h2question">لو عندك سؤال</h2>
<p data-i18n="privacy.p8">كلمنا على واتساب، وإحنا نجاوبك.</p>
</article>`
  },
  terms: {
    title: 'الشروط والأحكام — إن شيلد',
    desc: 'شروط التعامل مع إن شيلد: الضمان خمس سنين، والشحن لكل محافظات مصر، والأسعار بتتأكد على واتساب.',
    titleEn: 'Terms & conditions | InShield',
    descEn: 'The terms for dealing with InShield: a five-year warranty, shipping to every governorate in Egypt, and prices confirmed on WhatsApp.',
    body: `<article class="guide">
<h1 data-i18n="terms.h1">الشروط والأحكام</h1>
<p data-i18n="terms.p1">دي شروط التعامل مع إن شيلد: الضمان، والشحن، والأسعار.</p>
<h2 data-i18n="terms.h2warranty">الضمان</h2>
<p data-i18n="terms.p2">الضمان خمس سنين، وبيغطي عيب في التركيب أو عيب في الخامة. والقطع التالفة بتتغير، واللي بتدفعه رسوم التركيب.</p>
<h2 data-i18n="terms.h2shipping">الشحن</h2>
<p data-i18n="terms.p3">بنشحن لكل محافظات مصر. بنشحن أول ما الطلب يتأكد، وميعاد الوصول بنأكده معاك على واتساب.</p>
<h2 data-i18n="terms.h2prices">الأسعار</h2>
<p data-i18n="terms.p4">مفيش أسعار على الموقع. اختار الكيت اللي محتاجه وابعتلنا على واتساب، وبنرد عليك بالسعر.</p>
<p data-i18n="terms.p5">لو عندك سؤال في أي بند من دول، كلمنا على واتساب قبل ما تطلب.</p>
</article>`
  }
};
