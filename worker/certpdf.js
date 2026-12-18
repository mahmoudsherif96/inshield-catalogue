/* شهادة الضمان كـPDF حقيقي.
   العربية في PDF محتاجة خط مدمج وتشكيل حروف، وده مش حاجة تتبني في سطرين. فالطريق
   التاني: الشهادة بتترسم على canvas في المتصفح - المتصفح هو اللي بيشكّل العربي
   صح - وبعدين الصورة بتتحط في PDF صفحة واحدة A4. الـPDF مالوش أي نص، صورة واحدة،
   فمفيش خط يتنسي ولا حرف يطلع مربع. الملف بيفتح على أي موبايل وبيطبع A4.

   مفيش أي مكتبة: كاتب PDF صغير تحت، بيكتب صفحة واحدة + XObject صورة JPEG. */

export const CERT_PDF_JS = String.raw`(function(){
  var A4W = 1240, A4H = 1754;          /* A4 بـ150 نقطة في البوصة */

  function roundRect(c,x,y,w,h,r){c.beginPath();c.moveTo(x+r,y);c.arcTo(x+w,y,x+w,y+h,r);c.arcTo(x+w,y+h,x,y+h,r);c.arcTo(x,y+h,x,y,r);c.arcTo(x,y,x+w,y,r);c.closePath();}

  function fit(c,text,maxW){var t=String(text||'');if(c.measureText(t).width<=maxW)return t;while(t.length>1&&c.measureText(t+'…').width>maxW)t=t.slice(0,-1);return t+'…';}

  /* الشهادة نفسها: نفس ترتيب الصفحة اللي على الموقع، بمقاس الورقة. */
  function draw(cv, d, logo){
    var c = cv.getContext('2d');
    var W = A4W, H = A4H, M = 78;
    c.fillStyle = '#ffffff'; c.fillRect(0,0,W,H);
    c.textBaseline = 'alphabetic';

    /* الشريط الغامق واللوجو */
    c.fillStyle = '#0a0f0c'; c.fillRect(0,0,W,190);
    if (logo && logo.width) {
      var lh = 92, lw = logo.width * (lh / logo.height);
      c.drawImage(logo, (W-lw)/2, (190-lh)/2, lw, lh);
    }
    /* بادج الضمان */
    c.font = '600 30px "IBM Plex Sans Arabic",system-ui,Tahoma,sans-serif';
    var pill = 'ضمان 5 سنين', pw = c.measureText(pill).width + 48;
    c.fillStyle = '#17301f'; roundRect(c, M, 62, pw, 66, 33); c.fill();
    c.strokeStyle = '#2b5c3c'; c.lineWidth = 2; c.stroke();
    c.fillStyle = '#7ee2a1'; c.textAlign = 'right'; c.direction = 'rtl';
    c.fillText(pill, M + pw - 24, 105);

    /* العنوان */
    var y = 330;
    c.textAlign = 'right'; c.direction = 'rtl';
    c.fillStyle = '#12211a'; c.font = '800 76px "IBM Plex Sans Arabic",system-ui,Tahoma,sans-serif';
    c.fillText('شهادة ضمان', W-M, y);
    y += 52;
    c.fillStyle = '#4c6a58'; c.font = '400 32px "IBM Plex Sans Arabic",system-ui,Tahoma,sans-serif';
    c.fillText('فيلم حماية داخلية — كيت مقصوص على مقاس العربية', W-M, y);

    /* رقم الضمان */
    y += 56;
    var boxH = 168;
    c.strokeStyle = '#c9d9cf'; c.lineWidth = 3; c.setLineDash([12,9]);
    roundRect(c, M, y, W-2*M, boxH, 26); c.stroke(); c.setLineDash([]);
    c.textAlign = 'left'; c.direction = 'ltr';
    c.fillStyle = '#1f8b45'; c.font = '800 78px "IBM Plex Sans Arabic",system-ui,Tahoma,sans-serif';
    c.fillText(String(d.num||''), M+40, y+108);
    c.textAlign = 'right'; c.direction = 'rtl';
    c.fillStyle = '#4c6a58'; c.font = '400 32px "IBM Plex Sans Arabic",system-ui,Tahoma,sans-serif';
    c.fillText('رقم الضمان', W-M-40, y+104);
    y += boxH + 40;

    /* صفوف البيانات */
    c.font = '700 40px "IBM Plex Sans Arabic",system-ui,Tahoma,sans-serif';
    var rows = d.rows || [];
    for (var i=0;i<rows.length;i++){
      var r = rows[i];
      c.textAlign = 'right'; c.direction = 'rtl';
      c.fillStyle = '#4c6a58'; c.font = '400 34px "IBM Plex Sans Arabic",system-ui,Tahoma,sans-serif';
      c.fillText(r[0], W-M, y+38);
      c.textAlign = 'left'; c.direction = r[2]==='ltr' ? 'ltr' : 'rtl';
      c.fillStyle = '#12211a'; c.font = '700 40px "IBM Plex Sans Arabic",system-ui,Tahoma,sans-serif';
      var val = fit(c, r[1], (W-2*M)-260);
      c.fillText(val, r[2]==='ltr' ? M : M, y+38);
      if (r[2]==='ltr') { c.textAlign = 'left'; c.fillText(val, M, y+38); }
      y += 84;
      c.strokeStyle = '#e8efe9'; c.lineWidth = 2;
      c.beginPath(); c.moveTo(M, y-24); c.lineTo(W-M, y-24); c.stroke();
    }

    /* القطع */
    if ((d.chips||[]).length) {
      y += 12;
      var pad = 26, gap = 14, cx = W-M, lineH = 66;
      c.font = '400 30px "IBM Plex Sans Arabic",system-ui,Tahoma,sans-serif';
      c.textAlign = 'right'; c.direction = 'rtl';
      c.fillStyle = '#22392e'; c.fillText('القطع اللي اتركبت', W-M, y+16);
      y += 42;
      for (var k=0;k<d.chips.length;k++){
        var t = String(d.chips[k]);
        var w = c.measureText(t).width + pad*2;
        if (cx - w < M) { cx = W-M; y += lineH; }
        c.strokeStyle = '#dbe7df'; c.lineWidth = 2; c.fillStyle = '#ffffff';
        roundRect(c, cx-w, y, w, 52, 26); c.fill(); c.stroke();
        c.fillStyle = '#1d3527'; c.textAlign = 'right'; c.direction = 'rtl';
        c.fillText(t, cx-pad, y+36);
        cx -= w + gap;
      }
      y += 66 + 18;
    }

    /* المتبقي من الضمان */
    if (d.left) {
      y += 16;
      var bh = 200;
      c.fillStyle = '#1f8b45'; roundRect(c, M, y, W-2*M, bh, 26); c.fill();
      c.fillStyle = '#ffffff';
      c.textAlign = 'right'; c.direction = 'rtl';
      c.font = '400 30px "IBM Plex Sans Arabic",system-ui,Tahoma,sans-serif';
      c.fillText('باقي من 5 سنين', W-M-36, y+50);
      c.font = '800 80px "IBM Plex Sans Arabic",system-ui,Tahoma,sans-serif';
      c.fillText(d.left.pct + '%', W-M-36, y+140);
      c.textAlign = 'left'; c.direction = 'rtl';
      c.font = '400 30px "IBM Plex Sans Arabic",system-ui,Tahoma,sans-serif';
      c.fillText('فاضل من الضمان', M+36, y+50);
      c.font = '800 52px "IBM Plex Sans Arabic",system-ui,Tahoma,sans-serif';
      c.fillText(d.left.y + ' سنين و ' + d.left.m + ' شهر', M+36, y+132);
      y += bh;
    }

    /* التذييل */
    c.textAlign = 'right'; c.direction = 'rtl';
    c.fillStyle = '#12211a'; c.font = '700 32px "IBM Plex Sans Arabic",system-ui,Tahoma,sans-serif';
    c.fillText('InShield · إن شيلد', W-M, H-96);
    c.fillStyle = '#4c6a58'; c.font = '400 28px "IBM Plex Sans Arabic",system-ui,Tahoma,sans-serif';
    c.fillText('الضمان بيغطي عيب التركيب أو عيب الخامة.', W-M, H-56);
    return cv;
  }

  /* ---------- كاتب PDF صغير: صفحة واحدة + صورة JPEG ---------- */
  function u8(s){var a=new Uint8Array(s.length);for(var i=0;i<s.length;i++)a[i]=s.charCodeAt(i)&255;return a;}
  function cat(list){var n=0,i;for(i=0;i<list.length;i++)n+=list[i].length;var out=new Uint8Array(n),o=0;for(i=0;i<list.length;i++){out.set(list[i],o);o+=list[i].length;}return out;}

  function buildPdf(jpeg, w, h){
    var out = [];
    var offsets = [];
    var pos = 0;
    function push(x){ var b = (x instanceof Uint8Array) ? x : u8(x); out.push(b); pos += b.length; }
    push('%PDF-1.4\n');
    offsets[1] = pos; push('1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n');
    offsets[2] = pos; push('2 0 obj\n<< /Type /Pages /Kids [3 0 R] /Count 1 >>\nendobj\n');
    offsets[3] = pos; push('3 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595.276 841.890] /Resources << /XObject << /Im0 4 0 R >> >> /Contents 5 0 R >>\nendobj\n');
    offsets[4] = pos;
    push('4 0 obj\n<< /Type /XObject /Subtype /Image /Width ' + w + ' /Height ' + h +
         ' /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ' + jpeg.length + ' >>\nstream\n');
    push(jpeg);
    push('\nendstream\nendobj\n');
    var content = 'q\n595.276 0 0 841.890 0 0 cm\n/Im0 Do\nQ\n';
    offsets[5] = pos;
    push('5 0 obj\n<< /Length ' + content.length + ' >>\nstream\n' + content + 'endstream\nendobj\n');
    var xref = pos;
    var head = 'xref\n0 6\n0000000000 65535 f \n';
    for (var i=1;i<=5;i++) head += ('0000000000' + offsets[i]).slice(-10) + ' 00000 n \n';
    push(head);
    push('trailer\n<< /Size 6 /Root 1 0 R >>\nstartxref\n' + xref + '\n%%EOF\n');
    return cat(out);
  }

  function download(bytes, name){
    var blob = new Blob([bytes], {type:'application/pdf'});
    var a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = name;
    document.body.appendChild(a); a.click();
    setTimeout(function(){ URL.revokeObjectURL(a.href); a.remove(); }, 4000);
  }

  /* اللوجو بيتحمّل مرة واحدة وقت فتح الصفحة، مش وقت الضغط: التنزيل لازم يحصل
     جوه نفس الضغطة، لأن موبايلات كتير بتمنع أي تنزيل جاي بعد انتظار. */
  var LOGO = null, LOGO_OK = false;
  function preload(){
    var i = new Image();
    i.onload = function(){ LOGO = i; LOGO_OK = true; };
    i.src = '/assets/img/logo-lock.png';
  }

  /* نسخة متزامنة: بترسم وتبني الـPDF وترجّع البايتات على طول، من غير أي انتظار. */
  window.inShieldCertPDFSync = function(data){
    var cv = document.createElement('canvas');
    cv.width = A4W; cv.height = A4H;
    draw(cv, data, LOGO);
    var b64 = cv.toDataURL('image/jpeg', 0.92).split(',')[1];
    var bin = atob(b64);
    var jpeg = new Uint8Array(bin.length);
    for (var i=0;i<bin.length;i++) jpeg[i] = bin.charCodeAt(i);
    return buildPdf(jpeg, A4W, A4H);
  };
  window.inShieldCertPDFReady = function(){ return LOGO_OK; };
  /* رابط جاهز للملف: الصفحة بتحضّره وقت التحميل، فالضغطة بتبقى رابط عادي
     بينزّل على طول - مفيش انتظار ولا سكربت بيتحمّل وقت الضغط. */
  window.inShieldCertPdfUrl = function(data, logoEl){
    var cv = document.createElement('canvas');
    cv.width = A4W; cv.height = A4H;
    draw(cv, data, (logoEl && logoEl.complete && logoEl.naturalWidth) ? logoEl : LOGO);
    var b64 = cv.toDataURL('image/jpeg', 0.92).split(',')[1];
    var bin = atob(b64);
    var jpeg = new Uint8Array(bin.length);
    for (var i=0;i<bin.length;i++) jpeg[i] = bin.charCodeAt(i);
    var pdf = buildPdf(jpeg, A4W, A4H);
    var blob = new Blob([pdf], {type:'application/pdf'});
    return { url: URL.createObjectURL(blob), bytes: pdf.length };
  };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', preload);
  else preload();

  /* نقطة الدخول: الصفحة بتبعت بيانات السجل، والدالة بترجّع وعد بينتهي لما الملف ينزل. */
  window.inShieldCertPDF = function(data, opts){
    opts = opts || {};
    return new Promise(function(resolve, reject){
      var cv = document.createElement('canvas');
      cv.width = A4W; cv.height = A4H;
      var logo = new Image();
      var done = function(){
        try {
          draw(cv, data, logo);
          var dataUrl = cv.toDataURL('image/jpeg', 0.92);
          var b64 = dataUrl.split(',')[1];
          var bin = atob(b64);
          var jpeg = new Uint8Array(bin.length);
          for (var i=0;i<bin.length;i++) jpeg[i] = bin.charCodeAt(i);
          var pdf = buildPdf(jpeg, A4W, A4H);
          if (opts.returnBytes) { resolve(pdf); return; }
          download(pdf, 'warranty-' + String(data.num||'') + '.pdf');
          resolve(pdf.length);
        } catch (e) { reject(e); }
      };
      logo.onload = done; logo.onerror = function(){ done(); };
      logo.src = '/assets/img/logo-lock.png';
    });
  };
})();`;
