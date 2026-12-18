/* شهادة الضمان كـPDF من السيرفر.
   المتصفح بيرسم الشهادة (هو اللي بيشكّل العربي صح) ويبعت الصورة، والسيرفر
   بيلفّها في PDF صفحة واحدة A4 وبيخدمها على لينك عادي. الموبايل بينزّل ملف من
   لينك عادي على طول - اللي بيمنعه إن الصفحة تصنع الملف بنفسها. */

/* سكربت الشهادة: ملف خارجي، لأن سياسة المحتوى على الموقع بتمنع أي سكربت
   جوّه الصفحة. الأول كان inline، فمكانش بيتنفذ أصلاً - وده سبب إن الزرار
   كان بيقف على «بنجهز الملف» ومبيكملش. */
export const CERT_BOOT_JS = String.raw`(function(){
  var A4W = 1240, A4H = 1754;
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



  function bytesToB64(u8){var s='';for(var i=0;i<u8.length;i++)s+=String.fromCharCode(u8[i]);return btoa(s);}
  function fail(n,msg){if(n)n.textContent=msg;}

  function start(){
    var a=document.getElementById('pdflink'), n=document.getElementById('pdfnote');
    if(!a) return;
    var id=a.getAttribute('data-cert-id')||'';
    if(!id){fail(n,'مفيش سجل');return;}
    var cv=document.createElement('canvas');
    cv.width=A4W;cv.height=A4H;
    var logo=document.querySelector('.band img');
    function go(logo){
      fetch('/api/admin/warranty/cert-data?id='+encodeURIComponent(id),{headers:{'x-inshield':'1'}})
        .then(function(r){return r.json();})
        .then(function(j){
          if(!j||!j.ok||!j.data) throw new Error((j&&j.error)||'مفيش بيانات');
          draw(cv, j.data, logo);
          var jpeg=cv.toDataURL('image/jpeg',0.92).split(',')[1];
          return fetch('/api/admin/warranty/cert-image?id='+encodeURIComponent(id),{method:'POST',headers:{'content-type':'application/json','x-inshield':'1'},body:JSON.stringify({jpeg:jpeg})}).then(function(r){return r.json();}).then(function(k){
            if(!k||!k.ok) throw new Error((k&&k.error)||'التخزين فشل');
            a.href='/api/cert.pdf?id='+encodeURIComponent(id)+'&t='+encodeURIComponent(j.token);
            a.setAttribute('download','warranty-'+id+'.pdf');
            a.hidden=false;
            fail(n,'ملف PDF جاهز - دوس الزرار الغامق ينزّل على طول، أو اطبع من الزرار الأخضر.');
          });
        })
        .catch(function(e){
          fail(n,'المتصفح ده مش قادر يجهّز الملف ('+((e&&e.message)||e)+'). استخدم زرار «حفظ الشهادة PDF» الأخضر - بيفتح شاشة الطباعة وتختار حفظ PDF.');
        });
    }
    /* اللوجو لازم يكون اتحمّل قبل الرسم، وإلا الشريط يطلع فاضي */
    if(!logo||logo.complete){go(logo&&logo.naturalWidth?logo:null);return;}
    var done=false;
    function once(v){if(done)return;done=true;go(v);}
    logo.addEventListener('load',function(){once(logo);});
    logo.addEventListener('error',function(){once(null);});
    setTimeout(function(){once(logo&&logo.naturalWidth?logo:null);},1500);
  }
  if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',start);else start();
})();`;

export const CERT_IMG_JS = CERT_BOOT_JS;

export function buildPdfFromJpeg(jpeg, w, h) {
  const out = [];
  const off = [];
  let pos = 0;
  const u8 = (s) => { const a = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) a[i] = s.charCodeAt(i) & 255; return a; };
  const push = (x) => { const b = typeof x === 'string' ? u8(x) : x; out.push(b); pos += b.length; };
  push('%PDF-1.4\n');
  off[1] = pos; push('1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n');
  off[2] = pos; push('2 0 obj\n<< /Type /Pages /Kids [3 0 R] /Count 1 >>\nendobj\n');
  off[3] = pos; push('3 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595.276 841.890] /Resources << /XObject << /Im0 4 0 R >> >> /Contents 5 0 R >>\nendobj\n');
  off[4] = pos;
  push('4 0 obj\n<< /Type /XObject /Subtype /Image /Width ' + w + ' /Height ' + h + ' /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ' + jpeg.length + ' >>\nstream\n');
  push(jpeg);
  push('\nendstream\nendobj\n');
  const content = 'q\n595.276 0 0 841.890 0 0 cm\n/Im0 Do\nQ\n';
  off[5] = pos;
  push('5 0 obj\n<< /Length ' + content.length + ' >>\nstream\n' + content + 'endstream\nendobj\n');
  const xref = pos;
  let head = 'xref\n0 6\n0000000000 65535 f \n';
  for (let i = 1; i <= 5; i++) head += ('0000000000' + off[i]).slice(-10) + ' 00000 n \n';
  push(head);
  push('trailer\n<< /Size 6 /Root 1 0 R >>\nstartxref\n' + xref + '\n%%EOF\n');
  const n = out.reduce((s, b) => s + b.length, 0);
  const all = new Uint8Array(n);
  let o = 0;
  for (const b of out) { all.set(b, o); o += b.length; }
  return all;
}
