/* Admin UI for the InShield catalogue. Two pages: sign-in and panel.
   Both are plain HTML strings with inline CSS/JS so the worker stays one bundle. */

const BASE_CSS = `
:root{--ink:#050f0a;--panel:#0a1a11;--panel2:#0d2117;--line:rgba(149,203,115,.20);--line2:rgba(149,203,115,.34);
--green:#95CB73;--green-deep:#2fb45a;--txt:#e9f3ec;--muted:#93a89b;--bad:#ff8a7a}
*{box-sizing:border-box}
[hidden]{display:none!important}
html,body{margin:0;padding:0}
body{background:radial-gradient(120% 90% at 50% -10%,#0d2417 0%,var(--ink) 60%);color:var(--txt);
font-family:"Segoe UI",Tahoma,"Noto Naskh Arabic",Arial,sans-serif;min-height:100vh;-webkit-text-size-adjust:100%}
a{color:var(--green);text-decoration:none}
.wrap{max-width:960px;margin:0 auto;padding:18px}
.brand{display:flex;align-items:center;gap:10px}
.brand b{font:700 19px/1 "Segoe UI",Arial,sans-serif;letter-spacing:.5px;color:#fff}
.brand i{display:block;font-style:normal;font-size:12px;color:var(--muted);margin-top:4px}
.mark{width:30px;height:30px;border-radius:9px;background:linear-gradient(160deg,var(--green),var(--green-deep));
display:grid;place-items:center;color:#04120b;font-weight:800;font-size:15px}
.card{background:linear-gradient(180deg,var(--panel2),var(--panel));border:1px solid var(--line);border-radius:16px;padding:18px}
h1,h2,h3{margin:0}
h1{font-size:20px}
h2{font-size:16px;margin-bottom:12px}
label{display:block;font-size:13px;color:var(--muted);margin:0 0 6px}
input,select,button,textarea{font:inherit}
input,select{width:100%;padding:11px 12px;border-radius:11px;border:1px solid var(--line);background:#07160e;color:var(--txt)}
input:focus,select:focus{outline:none;border-color:var(--green);box-shadow:0 0 0 3px rgba(149,203,115,.14)}
/* شريط الحجم كان بلون المتصفح الأزرق وسط لوحة خضرا. */
input[type=range]{accent-color:var(--green)}
button{cursor:pointer;border-radius:11px;border:1px solid var(--line2);background:#0e2417;color:var(--txt);padding:11px 16px}
button.primary{background:linear-gradient(160deg,var(--green),var(--green-deep));color:#04120b;border:0;font-weight:700}
button.ghost{background:transparent}
button:disabled{opacity:.5;cursor:default}
.row{display:grid;gap:12px}
.g2{grid-template-columns:1fr 1fr}
.g3{grid-template-columns:1fr 1fr 1fr}
@media(max-width:640px){.g2,.g3{grid-template-columns:1fr}.wrap{padding:12px}}
.muted{color:var(--muted);font-size:13px}
.err{color:var(--bad);font-size:13px;min-height:18px}
.ok{color:var(--green);font-size:13px}
.pill{display:inline-block;font-size:11px;padding:3px 8px;border-radius:999px;border:1px solid var(--line2);color:var(--green)}
`;

/* سكربت الصفحتين بقى ملف لوحده: سياسة الموقع بتمنع السكربت اللي جوه الصفحة،
   واللوحة كانت بتتقفل كلها بسببها. الملفين بيتخدموا من /admin-login.js
   و/admin-panel.js، وسياسة الموقع تفضل ضيقة زي ما هي. */
export const LOGIN_JS = String.raw`var f=document.getElementById('f'),e=document.getElementById('e'),go=document.getElementById('go');
var pw=document.getElementById('p'),eye=document.getElementById('eye');
eye.addEventListener('click',function(){
  var on=pw.type==='password';
  pw.type=on?'text':'password';
  eye.textContent=on?'إخفاء':'إظهار';
  eye.setAttribute('aria-label',on?'إخفاء كلمة المرور':'إظهار كلمة المرور');
});
f.addEventListener('submit',async function(ev){
  ev.preventDefault();e.textContent='';go.disabled=true;
  try{
    var r=await fetch('/api/admin/login',{method:'POST',headers:{'content-type':'application/json','x-inshield':'1'},
      body:JSON.stringify({u:document.getElementById('u').value,p:document.getElementById('p').value.trim()})});
    var j=await r.json();
    if(j.ok){location.replace('/admin');return;}
    e.textContent=j.error||'مش عارف أدخلك';
  }catch(err){e.textContent='الشبكة مش راضية';}
  go.disabled=false;
});`;

export const PANEL_JS = String.raw`var S={state:null,models:[],file:null};
function h(s){return String(s==null?'':s).replace(/[&<>"']/g,function(c){return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c];});}

/* صناديق الصور فيها input[type=file] جواها. أي كتابة textContent على الصندوق
   بتمسح الـinput نفسه، فالزر بيفضل شكله شغال وهو ميت ومحدش يقدر يختار صورة.
   الدالة دي بتغيّر النص وترجّع نفس الـinput مكانه، فاللي متوصّل عليه بيفضل متوصّل. */
function setDropHtml(host, html){
  if(!host) return null;
  var inp = host.querySelector('input[type=file]');
  host.innerHTML = html;
  if (inp) host.appendChild(inp);
  return inp;
}
function setDropText(host, text){
  if(!host) return null;
  var inp = host.querySelector('input[type=file]');
  host.textContent = text;
  if (inp) host.appendChild(inp);
  return inp;
}
function toast(m){var t=document.getElementById('toast');t.innerHTML='<div>'+h(m)+'</div>';setTimeout(function(){t.innerHTML='';},3200);}
async function api(p,o){o=o||{};o.headers=Object.assign({'x-inshield':'1'},o.headers||{});
  var r=await fetch('/api/admin/'+p,o);var j={};try{j=await r.json();}catch(e){}
  if(r.status===401){location.replace('/admin');throw new Error('401');}
  if(r.status===403&&j.code==='no_perm'){showNoPerm();throw new Error('403');}
  if(r.status===403&&j.code==='must_change'){showForceChange();throw new Error('403');}
  /* شبكة أمان: أي رد فيه فشل كوميت لازم يبان في وشه، حتى لو الشاشة اللي
     استدعته ما بترسمش النتيجة بنفسها. */
  if(j&&j.commitError&&!j.__savewarned){j.__savewarned=1;
    saveWarn('التغيير نزل على الموقع بس مش محفوظ. أول ديبلوي جديد هيرجّعه زي ما كان — احفظه من هنا تاني أو قول لنا.');}
  return j;}

async function load(){
  var s=await api('state');
  if(!s||!s.ok){return null;}
  S.state=s;
  document.getElementById('s1').textContent=(s.staticCount+s.liveCount);
  var s1b=document.getElementById('s1b');
  if(s1b){s1b.textContent=(typeof s.platedCount==='number'?'منهم '+s.platedCount+' عليهم رسمة':'');}
  document.getElementById('s2').textContent=s.liveCount;
  /* الرقم ده كان بيعد نشر الكتالوج بس ومكتوب عليه «نشر». بقى بيعد كل نشر:
     موديلات، صور، سابقة أعمال، شرائح، ألوان، خطوط. وتحته آخر نشر اتنشر إيه. */
  var KIND_AR={catalogue:'الموديلات',theme:'الألوان',fonts:'الخطوط',gallery:'سابقة الأعمال',slides:'الشرائح'};
  document.getElementById('s3').textContent=(typeof s.publishCount==='number'?s.publishCount:'—');
  var s3b=document.getElementById('s3b');
  if(s3b){
    var pl=s.publishLast;
    s3b.textContent=pl&&pl.at
      ?('آخر نشر: '+(KIND_AR[pl.kind]||pl.kind)+' · '+new Date(pl.at).toLocaleString('ar-EG',{dateStyle:'short',timeStyle:'short'}))
      :'لسه مفيش نشر من اللوحة';
  }
  var sel=document.getElementById('brand');
  sel.innerHTML='<option value="">— اختار ماركة —</option>'+s.brands.map(function(b){
    return '<option value="'+h(b.id)+'" data-n="'+h(b.name)+'" data-a="'+h(b.ar||b.name)+'">'+h(b.name)+(b.ar&&b.ar!==b.name?' · '+h(b.ar):'')+'</option>';}).join('')
    +'<option value="__new">＋ ماركة جديدة</option>';
  var cu=document.getElementById('cuser'); if(cu) cu.textContent=s.user||'—';
  /* التعديلات اللي على الموقع ومش في الريبو لازم تبان له، مش تفضل مستورة:
     توكن جيتهاب بايظ يعني مفيش كوميت، والتعديل بيفضل شغّال في التخزين. */
  var ov=document.getElementById('ovline');
  if(ov){
    var o=s.overrides||{total:0,unpushed:0,conflicts:[]};
    if(!o.total){ov.textContent='مفيش تعديلات من اللوحة على الموقع دلوقتي.';ov.className='muted';}
    else if(o.conflicts&&o.conflicts.length){
      ov.className='err';
      /* تحذير أحمر لازم يقول الحل بالعربي ويفتح الشاشة اللي فيها الحل.
         من غيره هو مجرد خوف من غير خطوة تانية. */
      var nm={gallery:'سابقة الأعمال',slides:'السلايدر',reviews:'التقييمات',featured:'الأكثر مبيعاً',pieces:'قطع الكيت',photos:'صور الداخلية'};
      var ar={gallery:'gallery',slides:'slider',reviews:'reviews',featured:'featured',pieces:'cars',photos:'cars'};
      var first=o.conflicts[0];
      var label=nm[first.field]||first.field;
      ov.innerHTML='تعديل من اللوحة مش نازل على الموقع دلوقتي: <b>'+h(label)+'</b>.'+
        ' معناها إن الملف اللي على الموقع اتغير بعد ما حفظت التعديل، فاللوحة وقفت التعديل بدل ما تكتب فوق التغيير.'+
        ' تعديلك محفوظ ومش ضايع: افتح '+h(label)+' ودوس «انشر على الموقع» تاني، وبكده ينزل.'+
        ' <button class="ghost" id="ovgo" type="button" style="margin-top:8px">افتح '+h(label)+'</button>';
      var go=document.getElementById('ovgo');
      if(go)go.addEventListener('click',function(){showArea(ar[first.field]||'gallery');window.scrollTo(0,0);});
    } else if(o.unpushed){
      ov.className='muted';
      ov.textContent=o.unpushed+' تعديل لسه مش متسجل في الريبو، وشغّال على الموقع.';
    } else {
      ov.className='muted';
      ov.textContent='كل تعديلات اللوحة اتسجلت في الريبو.';
    }
  }
  renderDraft(s.draft);
  renderLive(s.live);
  var pb=document.getElementById('pub');
  if(pb)pb.disabled=!s.draftCount;
  return s;
}
function renderDraft(rows){
  var d=document.getElementById('dlist'),n=document.getElementById('dnote');
  if(!rows||!rows.length){d.innerHTML='';n.hidden=false;return;}
  n.hidden=true;
  d.innerHTML=rows.map(function(r){
    return '<div class="draft"><img src="'+h(r.url||'')+'" alt=""><div class="n"><b>'+h(r.ar||r.name)+'</b>'+
      '<span>'+h(r.brandName)+' · '+h(r.name)+' · '+h((r.years||[]).map(function(y){return y.join('-');}).join(', '))+'</span></div>'+
      '<button class="ghost" data-del="'+h(r.id)+'">احذف</button></div>';
  }).join('');
  [].forEach.call(d.querySelectorAll('[data-del]'),function(b){
    b.addEventListener('click',async function(){
      b.disabled=true;
      var j=await api('delete',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({id:b.getAttribute('data-del')})});
      if(j.ok){toast('اتشال من المسودة');load();}else{toast(j.error||'مش عارف أشيله');b.disabled=false;}
    });
  });
}
function renderLive(rows){
  var d=document.getElementById('llist'),n=document.getElementById('lnote');
  if(!rows||!rows.length){d.innerHTML='';n.hidden=false;return;}
  n.hidden=true;
  d.innerHTML=rows.map(function(r){
    return '<div class="draft"><img src="'+h(r.url||'')+'" alt=""><div class="n"><b>'+h(r.name)+'</b>'+
      '<span>'+h(r.brandId)+' · '+h(r.handle)+'</span></div>'+
      '<a href="/#/kit/'+encodeURIComponent(r.brandId)+'/'+encodeURIComponent(r.handle)+'" target="_blank" rel="noopener" style="padding:0 8px">افتح</a>'+
      '<button class="ghost" data-unpub="'+h(r.handle)+'">شيله</button></div>';
  }).join('');
  [].forEach.call(d.querySelectorAll('[data-unpub]'),function(b){
    b.addEventListener('click',async function(){
      if(b.dataset.armed!=='1'){b.dataset.armed='1';b.textContent='متأكد؟';setTimeout(function(){if(b.isConnected){b.dataset.armed='0';b.textContent='شيله';}},4000);return;}
      b.disabled=true;
      var j=await api('unpublish',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({handle:b.getAttribute('data-unpub')})});
      if(j.ok){toast('اتشال من الموقع');S.models=[];load();loadModels();}else{toast(j.error||'مش عارف أشيله');b.disabled=false;}
    });
  });
}
async function loadModels(){
  if(S.models.length)return;
  var j=await api('models');
  S.models=j.rows||[];
  document.getElementById('mtotal').textContent=S.models.length+' موديل';
  paintModels();
}
function paintModels(){
  var q=document.getElementById('q').value.trim().toLowerCase();
  var rows=S.models.filter(function(r){return !q||(r.brand+' '+r.model+' '+r.brandAr+' '+r.ar).toLowerCase().indexOf(q)>-1;});
  document.getElementById('mtb').innerHTML=rows.slice(0,300).map(function(r){
    return '<tr><td>'+h(r.brand)+'</td><td>'+h(r.model)+(r.admin?' <span class="badge">من اللوحة</span>':'')+'</td><td dir="ltr" class="yr">'+h(r.years)+'</td><td>'+(r.img?'✓':'—')+'</td><td>'+priceCell(r.handle||'')+'</td></tr>';
  }).join('')||'<tr><td colspan="5" class="muted">مفيش نتائج</td></tr>';
  [].forEach.call(document.querySelectorAll('[data-price]'),function(inp){
    inp.addEventListener('change',function(){
      savePrice(inp.getAttribute('data-price'),inp.value);
    });
  });
  [].forEach.call(document.querySelectorAll('[data-priceshow]'),function(c){
    c.addEventListener('change',function(){
      var hd=c.getAttribute('data-priceshow');
      var v=(document.querySelector('[data-price="'+hd+'"]')||{}).value||'';
      savePrice(hd,v,c.checked);
    });
  });
}

document.getElementById('brand').addEventListener('change',function(){
  document.getElementById('newbrand').hidden=this.value!=='__new';
});
var drop=document.getElementById('drop'),fileIn=document.getElementById('file');
drop.addEventListener('click',function(){fileIn.click();});
fileIn.addEventListener('change',async function(){
  var f=fileIn.files&&fileIn.files[0];if(!f)return;
  setDropText(drop,'بجهّز الصورة...');
  try{
    var out=await prep(f);
    S.file=out;
    var url=URL.createObjectURL(out);
    drop.className='drop has';
    setDropHtml(drop,'<img src="'+url+'" alt=""><span>'+h(f.name)+' · '+Math.round(out.size/1024)+' ك.ب — دوس تغيّرها</span>');
  }catch(e){drop.className='drop';setDropText(drop,'الصورة مش مقروءة، جرّب غيرها');S.file=null;}
});
async function prep(f){
  if(f.type==='image/svg+xml')return f;
  var bmp=await createImageBitmap(f);
  var maxW=1600,sc=Math.min(1,maxW/bmp.width);
  var w=Math.round(bmp.width*sc),ht=Math.round(bmp.height*sc);
  var c=document.createElement('canvas');c.width=w;c.height=ht;
  c.getContext('2d').drawImage(bmp,0,0,w,ht);
  var blob=await new Promise(function(res){c.toBlob(res,'image/webp',0.92);});
  return blob||f;
}
document.getElementById('add').addEventListener('submit',async function(ev){
  ev.preventDefault();
  var e=document.getElementById('ae'),btn=document.getElementById('addbtn');
  e.textContent='';
  var sel=document.getElementById('brand');
  var isNew=sel.value==='__new';
  var brandId=isNew?'':sel.value;
  var brandName=isNew?document.getElementById('bn').value.trim():(sel.options[sel.selectedIndex]?sel.options[sel.selectedIndex].getAttribute('data-n'):'');
  var brandAr=isNew?document.getElementById('ba').value.trim():(sel.options[sel.selectedIndex]?sel.options[sel.selectedIndex].getAttribute('data-a'):'');
  var body={brandId:brandId,brandName:brandName,brandAr:brandAr,
    name:document.getElementById('model').value.trim(),ar:document.getElementById('ar').value.trim(),
    yearFrom:document.getElementById('yf').value,yearTo:document.getElementById('yt').value};
  if(!body.name||!body.ar||!body.brandName){e.textContent='لازم الماركة واسم الموديل والعنوان';return;}
  if(!S.file){e.textContent='لازم ترفع رسمة الكيت';return;}
  btn.disabled=true;e.textContent='';
  try{
    var up=await fetch('/api/admin/upload',{method:'POST',headers:{'content-type':S.file.type||'application/octet-stream','x-inshield':'1'},body:S.file});
    var uj=await up.json();
    if(!uj.ok){e.textContent=uj.error||'الرفع فشل';btn.disabled=false;return;}
    body.file=uj.file;
    var j=await api('models',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(body)});
    if(!j.ok){e.textContent=j.error||'مش عارف أضيفه';btn.disabled=false;return;}
    toast('اتضاف للمسودة — اضغط «انشر على الموقع»');
    document.getElementById('add').reset();
    document.getElementById('newbrand').hidden=true;
    S.file=null;drop.className='drop';drop.innerHTML='دوس هنا واختار صورة الرسمة (PNG / JPG / WebP)<input id="file" type="file" accept="image/*" hidden>';
    bindFile();
    S.models=[];load();loadModels();
  }catch(err){e.textContent='حصلت مشكلة في الشبكة';}
  btn.disabled=false;
});
function bindFile(){
  var d=document.getElementById('drop'),f=document.getElementById('file');
  d.addEventListener('click',function(){f.click();});
  f.addEventListener('change',async function(){
    var x=f.files&&f.files[0];if(!x)return;
    d.textContent='بجهّز الصورة...';
    try{var out=await prep(x);S.file=out;var url=URL.createObjectURL(out);
      d.className='drop has';setDropHtml(d,'<img src="'+url+'" alt=""><span>'+h(x.name)+' · '+Math.round(out.size/1024)+' ك.ب — دوس تغيّرها</span>');
    }catch(e){d.className='drop';setDropText(d,'الصورة مش مقروءة، جرّب غيرها');S.file=null;}
  });
}
document.getElementById('pub').addEventListener('click',async function(){
  var b=this,note=document.getElementById('pubbusy');
  b.disabled=true;note.textContent='بنشر...';
  var j=await api('publish',{method:'POST',headers:{'content-type':'application/json'},body:'{}'});
  note.textContent='';
  if(!j.ok){toast(j.error||'النشر فشل');b.disabled=false;return;}
  var out=document.getElementById('pubout');
  out.className='pub on';
  out.innerHTML=pubOk(j,'اتحفظ في الريبو واتنشر. اضغط على الموديل تشوف كارتة لايف:','اتنشر على الموقع. اضغط على الموديل تشوف كارتة لايف:')+
    (j.links||[]).map(function(l){return '<a href="'+h(l.url)+'" target="_blank" rel="noopener">افتح كارت '+h(l.ar||l.name)+' ←</a>';}).join('<br>')+
    (j.commit&&j.commit.url?'<p style="margin:8px 0 0"><a href="'+h(j.commit.url)+'" target="_blank" rel="noopener">شوف الكوميت في جيتهاب ←</a></p>':'')+
    '<p class="muted" style="margin-top:8px">وقت النشر: '+new Date(j.publishedAt).toLocaleString('ar-EG',{dateStyle:'short',timeStyle:'short'})+' · الكارت بيظهر لكل الناس بعد ما الديبلوي يخلص (حوالي دقيقة)</p>';
  S.models=[];load();loadModels();
  b.disabled=true;
});
document.getElementById('unf').addEventListener('submit',async function(ev){
  ev.preventDefault();
  var e=document.getElementById('une'),b=document.getElementById('unbtn');
  e.textContent='';b.disabled=true;
  var j=await api('username',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({
    user:document.getElementById('un').value,
    current:document.getElementById('unc').value
  })});
  if(j.ok){
    toast('اتغير اسم المستخدم. أي جهاز تاني اتعمله خروج.');
    document.getElementById('unf').reset();
    load();
  } else { e.textContent=j.error||'مش عارف أغيّره'; }
  b.disabled=false;
});
document.getElementById('pwf').addEventListener('submit',async function(ev){
  ev.preventDefault();
  var e=document.getElementById('pwe'),b=document.getElementById('pwbtn');
  e.textContent='';b.disabled=true;
  var j=await api('password',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({
    current:document.getElementById('pwc').value,
    next:document.getElementById('pwn').value,
    again:document.getElementById('pwn2').value
  })});
  if(j.ok){
    e.textContent='';
    toast('اتغيرت. أي جهاز تاني اتعمله خروج.');
    document.getElementById('pwf').reset();
  } else { e.textContent=j.error||'مش عارف أغيّرها'; }
  b.disabled=false;
});
/* ---- ألوان الموقع ----
   T.local هي اللي في الشاشة. T.effective هي اللي الموقع شايفها دلوقتي.
   الحفظ بيروح للمسودة في KV، والنشر هو اللي بيكتب في الريبو. */
var T={groups:[],defaults:null,effective:null,local:null};
var T_HEX=/^#[0-9a-f]{6}$/;
function tDirty(){
  if(!T.local||!T.effective)return false;
  var k=Object.keys(T.local);
  for(var i=0;i<k.length;i++){if(T.local[k[i]]!==T.effective[k[i]])return true;}
  return false;
}
function tState(){
  var el=document.getElementById('tstate');if(!el)return;
  var d=tDirty();
  el.className='tstate'+(d?' dirty':'');
  el.textContent=d?'فيه تغييرات لسه ما نزلتش على الموقع':'الألوان اللي على الموقع هي اللي شايفها';
}
function tLum(hex){
  var n=parseInt(String(hex).slice(1),16);
  var r=((n>>16)&255)/255,g=((n>>8)&255)/255,b=(n&255)/255;
  function f(c){return c<=0.03928?c/12.92:Math.pow((c+0.055)/1.055,2.4);}
  return 0.2126*f(r)+0.7152*f(g)+0.0722*f(b);
}
function tRatio(a,b){
  if(!T_HEX.test(String(a||''))||!T_HEX.test(String(b||'')))return null;
  var la=tLum(a),lb=tLum(b),hi=Math.max(la,lb),lo=Math.min(la,lb);
  return (hi+0.05)/(lo+0.05);
}
function tContrast(){
  var host=document.getElementById('tcontrast');if(!host||!T.pairs)return;
  var rows=T.pairs.map(function(p){
    var r=tRatio(T.local[p.fg],T.local[p.bg]);
    if(r===null)return '';
    var bad=r<4.5;
    return '<div class="row2"><span>'+h(p.label)+'</span><span class="r '+(bad?'warn':'ok')+'">'+r.toFixed(1)+':1 '+(bad?'· صعب يتقرأ':'· تمام')+'</span></div>';
  }).join('');
  host.innerHTML='<h3>التباين</h3>'+rows+'<div class="note">النسبة دي بتتحسب من الألوان اللي في الشاشة دلوقتي، على الخلفية اللي الكلام ده بيقعد عليها فعلاً. 4.5:1 هو الحد اللي النص العادي بيتقرأ عنده كويس؛ تحت كده النص بيتعب العين على الموبايل وفي الشمس. ده تنبيه مش منع — القرار قرارك.</div>';
}
function tPrev(){
  var p=document.getElementById('tprev');if(!p||!T.local)return;
  var card=p.querySelector('.pcard'),b=card.querySelector('b'),t=card.querySelector('p');
  var chip=card.querySelector('.pchip'),link=card.querySelector('.plink'),meta=p.querySelector('.pmeta');
  p.style.background=T.local['--bg'];p.style.borderColor=T.local['--line-2'];
  card.style.background=T.local['--panel'];card.style.borderColor=T.local['--line'];
  b.style.color=T.local['--text'];t.style.color=T.local['--muted'];meta.style.color=T.local['--muted'];
  chip.style.background=T.local['--accent'];chip.style.color=T.local['--text'];
  link.style.color=T.local['--green-deep'];
}
function tSet(token,val){
  T.local[token]=val;
  var cell=document.querySelector('[data-tok="'+token+'"]');
  if(cell){cell.querySelector('input[type=color]').value=val;cell.querySelector('input.hex').value=val;}
  tPrev();tState();tContrast();
}
function tBind(scope,token){
  var cell=scope.querySelector('[data-tok="'+token+'"]');
  var col=cell.querySelector('input[type=color]'),hex=cell.querySelector('input.hex');
  col.addEventListener('input',function(){tSet(token,col.value);});
  hex.addEventListener('change',function(){
    var v=String(hex.value||'').trim().toLowerCase();
    if(v&&v.charAt(0)!=='#')v='#'+v;
    if(!T_HEX.test(v)){toast('اللون لازم ٦ خانات زي #2fb45a');hex.value=T.local[token];return;}
    tSet(token,v);
  });
}
function tPaint(){
  var host=document.getElementById('tgroups');
  host.innerHTML='';
  T.groups.forEach(function(g){
    if(g.rows){
      var wrap=document.createElement('div');
      wrap.innerHTML='<div class="themegrid">'+g.tokens.filter(function(t){return !t.hidden;}).map(function(t){
        return '<div class="themerow" data-tok="'+h(t.token)+'">'+
          '<input type="color" value="'+h(T.local[t.token]||'#000000')+'" aria-label="'+h(t.label)+'">'+
          '<div class="lbl">'+h(t.label)+'<small>'+h(t.token)+'</small></div>'+
          '<input class="hex" dir="ltr" spellcheck="false" autocapitalize="none" value="'+h(T.local[t.token]||'')+'">'+
          '</div>';
      }).join('')+'</div>';
      var grid=wrap.firstChild;
      host.appendChild(grid);
      g.tokens.filter(function(t){return !t.hidden;}).forEach(function(t){tBind(grid,t.token);});
      // التباين بيقعد جنب صفوف الكلام نفسها، مش في آخر الصفحة
      var cbox=document.getElementById('tcontrast');
      if(cbox)host.appendChild(cbox);
    }else{
      var box=document.createElement('div');
      box.className='tgroup';
      var list=g.tokens.map(function(t){return typeof t==='string'?{token:t,label:''}:t;});
      box.innerHTML='<h3>'+h(g.label)+' <span class="cnt">'+list.length+'</span></h3>'+
        '<div class="tsw">'+list.map(function(it){
          return '<div class="cell" data-tok="'+h(it.token)+'">'+
            '<span class="lb">'+h(it.label||'')+'</span>'+
            '<input type="color" value="'+h(T.local[it.token]||'#000000')+'" aria-label="'+h(it.label||it.token)+'">'+
            '<input class="hex" dir="ltr" spellcheck="false" autocapitalize="none" value="'+h(T.local[it.token]||'')+'">'+
            '</div>';
        }).join('')+'</div>';
      host.appendChild(box);
      list.forEach(function(it){tBind(box,it.token);});
    }
  });
  tPrev();tState();tContrast();
}
async function loadTheme(){
  var e=document.getElementById('terr');
  var j=await api('theme');
  if(!j.ok){e.textContent=j.error||'مش عارف أقرا الألوان';return;}
  T.groups=j.groups||[];T.pairs=j.pairs||[];T.defaults=j.defaults;T.effective=j.effective;
  T.local=Object.assign({},j.draft||j.effective||j.defaults||{});
  document.getElementById('tpublish').disabled=!j.canPublish;
  tPaint();
}
document.getElementById('tsave').addEventListener('click',async function(){
  var b=this,e=document.getElementById('terr');e.textContent='';b.disabled=true;
  var j=await api('theme',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({tokens:T.local})});
  b.disabled=false;
  if(!j.ok){e.textContent=j.error||'مش عارف أحفظ';return;}
  toast('اتحفظت في المسودة — الموقع لسه زي ما هو لحد ما تنشر');
  tState();
});
document.getElementById('treset').addEventListener('click',async function(){
  var b=this,e=document.getElementById('terr');e.textContent='';b.disabled=true;
  var j=await api('theme/reset',{method:'POST',headers:{'content-type':'application/json'},body:'{}'});
  b.disabled=false;
  if(!j.ok){e.textContent=j.error||'مش عارف أرجّعها';return;}
  T.local=Object.assign({},j.tokens);
  toast('رجعت لألوان الموقع الأصلية — لسه في المسودة، انشر لو عايز تثبتها');
  tPaint();
});
document.getElementById('tdiscard').addEventListener('click',async function(){
  await api('theme/discard',{method:'POST',headers:{'content-type':'application/json'},body:'{}'});
  T.local=Object.assign({},T.effective);
  toast('اتمسحت تعديلاتك، رجعنا للي على الموقع');
  tPaint();
});
document.getElementById('tpublish').addEventListener('click',async function(){
  var b=this,e=document.getElementById('terr');e.textContent='';
  b.disabled=true;tState();
  var j=await api('theme/publish',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({tokens:T.local})});
  if(!j.ok){e.textContent=j.error||'النشر فشل';b.disabled=false;return;}
  var out=document.getElementById('tpubout');
  out.className='pub on';
  out.innerHTML=pubOk(j,'الألوان اتحفظت في الريبو واتنشرت.','الألوان اتنشرت على الموقع.')+
    (j.commit&&j.commit.url?'<p style="margin:6px 0 0"><a href="'+h(j.commit.url)+'" target="_blank" rel="noopener">شوف الكوميت في جيتهاب ←</a></p>':'')+
    '<p class="muted" style="margin-top:8px">وقت النشر: '+new Date(j.publishedAt).toLocaleString('ar-EG',{dateStyle:'short',timeStyle:'short'})+' · الألوان بتبان لكل الناس بعد ما الديبلوي يخلص (حوالي دقيقة).</p>';
  T.effective=Object.assign({},j.tokens);
  tState();
  b.disabled=false;
});

/* ---- السيارات الأكثر فتحاً ---- */
var VW={days:7};
async function loadViews(days){
  VW.days=days;
  document.getElementById('vw7').className=days===7?'primary':'ghost';
  document.getElementById('vw30').className=days===30?'primary':'ghost';
  var tb=document.getElementById('vwtb'),note=document.getElementById('vwnote'),tot=document.getElementById('vwtotal');
  tb.innerHTML='<tr><td colspan="3" class="muted">بقرا…</td></tr>';
  var j=await api('views?days='+days);
  if(!j.ok){tb.innerHTML='<tr><td colspan="3" class="muted">'+h(j.error||'مش عارف أقرا العدّاد')+'</td></tr>';tot.textContent='';return;}
  tot.textContent=(j.total||0)+' فتحة في الفترة';
  if(!j.rows||!j.rows.length){
    tb.innerHTML='<tr><td colspan="3" class="muted">مفيش ولا فتحة متسجلة في الفترة دي.</td></tr>';
  }else{
    tb.innerHTML=j.rows.map(function(r,i){
      return '<tr><td dir="ltr">'+(i+1)+'</td><td>'+h(r.label)+(r.known?'':' <span class="badge">مش في الكتالوج</span>')+'</td><td dir="ltr">'+r.n+'</td></tr>';
    }).join('');
  }
  var line='من '+j.since+' لحد النهاردة. اليوم هنا بيتحسب بتوقيت UTC، يعني بيقفل الساعة ٢ أو ٣ الفجر بتوقيت القاهرة — فلو حد فتح عربية الساعة ١ بعد نص الليل عندك، بتتحسب على اليوم اللي قبله. والفتحة بتتحسب من جديد مع كل تحديث للصفحة: لو نفس الشخص عمل ريفريش خمس مرات، الرقم بيزيد خمسة.';
  if(j.last){
    var d=new Date(j.last);
    var hh=('0'+d.getUTCHours()).slice(-2)+':'+('0'+d.getUTCMinutes()).slice(-2);
    line+=' آخر فتحة اتسجلت: '+d.toISOString().slice(0,10)+' الساعة '+hh+' UTC.';
  }else{
    line+=' مفيش ولا فتحة اتسجلت في الفترة دي.';
  }
  note.textContent=line;
}

/* ---- أرقام كلاودفلير (Web Analytics) ---- */
function analyticsList(title, rows, empty){
  var list=(rows||[]).filter(function(r){ return r && r.n; });
  var body = list.length
    ? '<div class="tbox" style="margin-top:6px"><table><tbody>'
      + list.map(function(r){ return '<tr><td>'+(r.k?h(r.k):'<span class="muted">مفيش مُحيل</span>')+'</td><td dir="ltr" style="text-align:left">'+fmt(r.n)+'</td></tr>'; }).join('')
      + '</tbody></table></div>'
    : '<p class="muted" style="margin:6px 0 0">'+h(empty)+'</p>';
  return '<h3 style="margin:16px 0 0;font-size:15px">'+h(title)+'</h3>'+body;
}

/* ---- الحد اليومي: الموقع هيقف ولا لأ، وإحنا فين من الحد ---- */
function fmt(n){ return (n||0).toLocaleString('en-US'); }
async function loadQuota(){
  var box=document.getElementById('qbody');
  if(!box) return;
  box.innerHTML='<p class="muted">بقرا…</p>';
  var j=await api('quota');
  /* أرقام كلاودفلير نفسها: بتيجي من البيكون. لو وقعت، الكارت بيقول كده
     وبيستخدم عدّادنا كخط تاني — مش بيعرض صفر ولا رقم قديم على إنه حالي. */
  var aToday=null, aWeek=null;
  try { aToday=await api('analytics?days=1'); } catch(e) { aToday=null; }
  try { aWeek=await api('analytics?days=7'); } catch(e) { aWeek=null; }
  if(!j||!j.ok){ box.innerHTML='<p class="muted">'+h((j&&j.error)||'مش عارف أقرا الاستهلاك دلوقتي')+'</p>'; return; }
  var lim=j.limits||{}, pv=j.perView||{}, u=j.usage||{};
  var cap=function(k){ return (lim[k]&&lim[k].day)||0; };
  var todayOk=j.todayKnown!==false;
  var opens=j.opens||0, taps=j.taps||0;
  var y=j.yesterday||{}, w=j.week||{}, a=j.allTime||{};
  var rate=opens>0? (taps/opens*100) : 0;
  var src=j.sources||{};
  var srcTotal=(src.facebook||0)+(src.google||0)+(src.ads||0)+(src.whatsapp||0);
  var srcRow=function(label,n,note){
    var pct=srcTotal>0?(n/srcTotal*100):0;
    return '<tr><td>'+h(label)+(note?' <span class="muted" style="font-size:11px">'+h(note)+'</span>':'')+'</td>'
      +'<td dir="ltr" style="white-space:nowrap;text-align:left">'+fmt(n)
      +(srcTotal>0?' <span class="muted">('+pct.toFixed(0)+'%)</span>':'')+'</td></tr>';
  };
  var list=function(rows,unit,empty){
    if(!rows||!rows.length) return '<p class="muted" style="margin:6px 0 0">'+h(empty)+'</p>';
    return '<div class="tbox" style="margin-top:6px"><table><thead><tr><th>#</th><th>العربية</th><th>'+h(unit)+'</th></tr></thead><tbody>'
      +rows.map(function(r,i){ return '<tr><td class="muted">'+(i+1)+'</td><td>'+h(r.label||'—')+'</td><td dir="ltr">'+fmt(r.n||0)+'</td></tr>'; }).join('')
      +'</tbody></table></div>';
  };
  var head=function(label,used,c){
    var pct=c? Math.min(100,used/c*100):0;
    var left=c? Math.max(0,c-used):0;
    return '<div style="margin:12px 0 0">'
      +'<div style="display:flex;justify-content:space-between;gap:10px;align-items:baseline">'
      +'<span>'+h(label)+'</span><span class="muted" dir="ltr">'+fmt(used)+' / '+fmt(c)+' — '+pct.toFixed(1)+'%</span></div>'
      +'<div style="height:10px;border-radius:6px;background:rgba(255,255,255,.10);overflow:hidden;margin-top:4px">'
      +'<div style="height:100%;width:'+Math.max(1,pct).toFixed(2)+'%;background:'+(pct>=80?'#e0533d':pct>=50?'#e0a53d':'#95cb73')+'"></div></div>'
      +'<p class="muted" style="margin:4px 0 0">فاضل '+fmt(left)+'</p>'
      +'</div>';
  };
  var lastTxt='—';
  try {
    if(j.last){
      var d=new Date(j.last);
      lastTxt=d.toLocaleString('ar-EG',{timeZone:'Africa/Cairo',day:'2-digit',month:'2-digit',hour:'2-digit',minute:'2-digit'});
    }
  } catch(e){}
  var stat=function(label,val){
    return '<div style="flex:1 1 40%;min-width:120px;background:rgba(255,255,255,.04);border:1px solid var(--line);border-radius:10px;padding:8px 10px">'
      +'<div class="muted" style="font-size:12px">'+h(label)+'</div>'
      +'<div style="font-size:18px;font-weight:700" dir="ltr">'+fmt(val)+'</div></div>';
  };
  var hosts=(src.hosts||[]).slice(0,5).map(function(x){ return h(x.host)+' ('+fmt(x.n)+')'; }).join(' · ');
  var workerCap=cap('worker_requests'), viewsCeiling=workerCap? Math.floor(workerCap/(pv.worker||11)) : 0;
  var viewsLeft=Math.max(0,viewsCeiling-opens);
  var analyticsBlock = function(){
    var a = (aToday && aToday.ok) ? aToday : null;
    var w = (aWeek && aWeek.ok) ? aWeek : null;
    var head = '<h3 style="margin:20px 0 0;font-size:15px">أرقام كلاودفلير (Web Analytics)</h3>';
    if(!a){
      return head
        +'<p style="margin:6px 0 0;color:#e0a53d">التحليلات مش راجية ترد دلوقتي'
        +(aToday && aToday.error ? ' ('+h(aToday.error)+')' : '')
        +' — الأرقام اللي تحت من عدّادنا إحنا، مش من كلاودفلير.</p>';
    }
    var line = '<p style="margin:6px 0 0">زيارات النهاردة: <b dir="ltr">'+fmt(a.visits||0)+'</b>'
      +' &nbsp;·&nbsp; صفحات اتفتحت: <b dir="ltr">'+fmt(a.pageViews||0)+'</b>'
      +(w ? ' &nbsp;·&nbsp; آخر ٧ أيام: <b dir="ltr">'+fmt(w.visits||0)+'</b> زيارة و<b dir="ltr">'+fmt(w.pageViews||0)+'</b> صفحة' : '')
      +'</p>'
      +'<p class="muted" style="margin:4px 0 0">دي من البيكون بتاع كلاودفلير: متصفحات حقيقية بس والبوتس مستبعدة. اللي بيمنع البيكون مش بيتحسب هنا — والعدّاد بتاعنا تحت بيمسكه.</p>';
    return head + line
      +analyticsList('جه منين (المصادر)', a.referers, 'مفيش مصادر متسجلة النهاردة لسه.')
      +analyticsList('أكتر الصفحات', a.paths, 'مفيش صفحات متسجلة النهاردة لسه.')
      +analyticsList('الدول', a.countries, 'لسه مفيش دول.')
      +analyticsList('الأجهزة', a.devices, 'لسه مفيش أجهزة.')
      +analyticsList('المتصفحات', a.browsers, 'لسه مفيش متصفحات.')
      +vitalsBlock(a)
      +'<p class="muted" style="margin:6px 0 0">آخر قراءة من كلاودفلير: <bdi dir="ltr">'+h((a.asOf||'').slice(11,16))+'</bdi> UTC، وبتتأخر دقيقتين–خمسة عن اللحظة.</p>';
  };
  var vitalsBlock = function(a){
    var v = a && a.vitals;
    /* كلاودفلير بترجع الميلي ثانية ميكرو (768000 = 768ms)، و-1 معناها مفيش قياس. */
    var ms = function(x){
      if(x==null || x<0) return '—';
      var v = x>5000 ? x/1000 : x;
      return (Math.round(v)+' ms');
    };
    var tr = function(label,val){ return '<tr><td>'+h(label)+'</td><td dir="ltr" style="text-align:left">'+h(String(val))+'</td></tr>'; };
    var head = '<h3 style="margin:16px 0 0;font-size:15px">السرعة والـWeb Vitals</h3>';
    if(!v || !(v.samples>0)){
      return head + '<p class="muted" style="margin:6px 0 0">لسه مفيش قياسات سرعة متسجلة من كلاودفلير في الفترة دي — ببتدي تظهر أول ما يبقى فيه زيارات كفاية من متصفحات حقيقية.</p>';
    }
    return head
      +'<div class="tbox" style="margin-top:6px"><table><tbody>'
      +tr('أول رسم للمحتوى الأساسي (LCP)', ms(v.lcp))
      +tr('تأخير التفاعل (INP)', ms(v.inp))
      +tr('انزياح التصميم (CLS)', v.cls==null ? '—' : (Math.round(v.cls*1000)/1000))
      +tr('وقت تحميل الصفحة كامل', v.load==null ? 'مش في الداتا دي' : ms(v.load))
      +'</tbody></table></div>'
      +'<p class="muted" style="margin:6px 0 0">الأرقام دي P75 — يعني ٧٥٪ من الزيارات كانت أسرع — على '+fmt(v.samples||0)+' قياس.</p>';
  };

  box.innerHTML=
     '<div style="display:flex;gap:12px;align-items:baseline;flex-wrap:wrap">'
      +'<div><div class="muted" style="font-size:13px">فاضل لك النهاردة</div>'
      +(todayOk
        ? '<div style="display:flex;align-items:baseline;gap:10px"><div style="font-size:44px;font-weight:800;line-height:1.05" dir="ltr">'+fmt(viewsLeft)+'</div>'
          +'<div class="muted" style="font-size:13px">فتحة صفحة</div></div>'
        : '<div style="font-size:20px;font-weight:700;color:#e0a53d">مش عارف أقرا أرقام النهاردة</div>')
      +'</div>'
      +(todayOk? '<div class="muted">من حد '+fmt(viewsCeiling)+' فتحة في اليوم — استخدمت <bdi dir="ltr">'+fmt(opens)+'</bdi> ('+(viewsCeiling>0?(opens/viewsCeiling*100):0).toFixed(1)+'%)</div>' : '')
     +'</div>'
     +'<p class="muted" style="margin:4px 0 0">النقرة أقرب حاجة للطلب اللي الموقع يقدر يشوفها: الطلب نفسه بيتم على واتساب عندك، والموقع مش بيعرف حصل طلب ولا لأ.</p>'
     +'<div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:12px">'
      +'<div style="flex:1 1 40%;min-width:120px;background:rgba(255,255,255,.04);border:1px solid var(--line);border-radius:10px;padding:8px 10px">'
        +'<div class="muted" style="font-size:12px">فتحات النهاردة</div>'
        +'<div style="font-size:18px;font-weight:700" dir="ltr">'+(todayOk?fmt(opens):'—')+'</div></div>'
      +stat('نقرات واتساب النهاردة',taps)+stat('امبارح',y.opens||0)+stat('آخر '+fmt(w.days||7)+' يوم',w.opens||0)+stat('من أول ما العدّاد اشتغل',a.opens||0)
     +'</div>'
     +'<p class="muted" style="margin:6px 0 0">دي فتحات صفحات مش زوار: نفس الشخص لو فتح الصفحة خمس مرات بتتحسب خمسة. مفيش كوكيز ولا IP ولا أي حاجة عن الشخص بتتخزن.</p>'
     +analyticsBlock()
     +'<h3 style="margin:18px 0 0;font-size:15px">أكتر ١٠ عربيات بتتفتح</h3>'
     +list(j.topOpens,'مرات الفتح','مفيش فتحات في آخر أسبوع.')
     +'<h3 style="margin:18px 0 0;font-size:15px">أكتر ١٠ عربيات بتاخد نقرة واتساب</h3>'
     +list(j.topTaps,'نقرات','مفيش نقرات واتساب في آخر أسبوع.')
     +'<h3 style="margin:18px 0 0;font-size:15px">فاضل كام في الحد اليومي</h3>'
     +'<p class="muted" style="margin:6px 0 0">الموقع بيقف لو تعدّى حد كلاودفلير المجاني في اليوم. أول حد بيتمس هو طلبات الوركر: كل صفحة عربية بتكلّف حوالي '+(pv.worker||11)+' طلب، يعني حوالي '+fmt(viewsCeiling)+' فتحة صفحة في اليوم.</p>'
     +head('طلبات الوركر',u.worker||0,workerCap)
     +head('قرايات قاعدة البيانات (KV)',u.kv_read||0,cap('kv_reads'))
     +head('كتابات قاعدة البيانات (KV)',u.kv_write||0,cap('kv_writes'))
     +head('طلبات العدّاد (Durable Object)',opens,cap('do_requests'))
     +'<p class="muted" style="margin:10px 0 0">الرقم ده قياس بتاعنا إحنا مش فاتورة كلاودفلير: إحنا بنعدّ اللي الكود بيطلبه، وكلاودفلير بتحسب اللي بتتنفذه. ممكن رقمنا يطلع أعلى من الحقيقة، ومستحيل أقل — فخُده كحد أقصى واتجاه، مش كفاتورة.</p>'
     +'<p class="muted" style="margin:10px 0 0">آخر تحديث للأرقام: <bdi dir="ltr">'+h(lastTxt)+'</bdi> (بتوقيت القاهرة). الكارت بيقرا من العدّاد كل ما تفتحه، فلو الرقم قديم يبقى مفيش زيارات جديدة من الوقت ده.</p>';
}
document.getElementById('vw7').addEventListener('click',function(){loadViews(7);});
document.getElementById('vw30').addEventListener('click',function(){loadViews(30);});

document.getElementById('q').addEventListener('input',paintModels);
document.getElementById('out').addEventListener('click',async function(){
  await api('logout',{method:'POST',headers:{'content-type':'application/json'},body:'{}'});
  location.replace('/admin');
});
/* ---- السلايدر ---- */
var SL={list:[],shipped:[],kinds:[],max:8,edit:null,imgM:'',imgD:'',wM:0,hM:0,wD:0,hD:0,crop:null};
async function loadSlides(){
  var j=await api('slides');
  if(!j||!j.ok)return;
  SL.kinds=j.kinds||[];
  SL.max=j.max||8;
  SL.shipped=j.shipped||[];
  SL.list=(j.draft||j.shipped||[]).map(function(x){return Object.assign({},x);});
  var sel=document.getElementById('skind');
  if(sel&&!sel.options.length){
    sel.innerHTML=SL.kinds.map(function(k){return '<option value="'+h(k.id)+'">'+h(k.ar)+'</option>';}).join('');
  }
  paintSlides(j);
}
function slideKindAr(id){for(var i=0;i<SL.kinds.length;i++)if(SL.kinds[i].id===id)return SL.kinds[i].ar;return id;}
function paintSlides(j){
  var d=document.getElementById('slist');
  if(!d)return;
  d.innerHTML=SL.list.map(function(x,i){
    return '<div class="srow" data-i="'+i+'">'+
      '<img src="'+h(x.img)+'" alt="">'+
      '<div class="sn"><b>'+h(x.arH)+'</b><span>'+h(slideKindAr(x.kind))+' · '+h(x.href)+'</span></div>'+
      '<div class="sb">'+
        '<button class="ghost" data-up="'+i+'"'+(i===0?' disabled':'')+'>↑</button>'+
        '<button class="ghost" data-down="'+i+'"'+(i===SL.list.length-1?' disabled':'')+'>↓</button>'+
        '<button class="ghost" data-edit="'+i+'">تعديل</button>'+
        '<button class="ghost" data-del="'+i+'">حذف</button>'+
      '</div></div>';
  }).join('')||'<p class="muted">مفيش شرائح.</p>';
  [].forEach.call(d.querySelectorAll('[data-up]'),function(b){b.addEventListener('click',function(){
    var i=+b.getAttribute('data-up');if(i<1)return;var a=SL.list.slice();var t=a[i-1];a[i-1]=a[i];a[i]=t;SL.list=a;paintSlides();});});
  [].forEach.call(d.querySelectorAll('[data-down]'),function(b){b.addEventListener('click',function(){
    var i=+b.getAttribute('data-down');if(i>=SL.list.length-1)return;var a=SL.list.slice();var t=a[i+1];a[i+1]=a[i];a[i]=t;SL.list=a;paintSlides();});});
  [].forEach.call(d.querySelectorAll('[data-edit]'),function(b){b.addEventListener('click',function(){startEdit(+b.getAttribute('data-edit'));});});
  [].forEach.call(d.querySelectorAll('[data-del]'),function(b){b.addEventListener('click',function(){
    if(b.dataset.armed!=='1'){b.dataset.armed='1';b.textContent='متأكد؟';setTimeout(function(){if(b.isConnected){b.dataset.armed='0';b.textContent='حذف';}},4000);return;}
    SL.list.splice(+b.getAttribute('data-del'),1);paintSlides();});});
  var st=document.getElementById('sst');
  if(st){
    if(j&&j.differs){st.textContent='فيه تعديلات مش منشورة';st.className='tstate dirty';}
    else if(j&&j.hasDraft){st.textContent='المسودة زي المنشور';st.className='tstate';}
    else{st.textContent='مفيش تعديلات';st.className='tstate';}
  }
  var note=document.getElementById('sstate');
  if(note)note.textContent=(j&&j.draftUpdatedAt)?('آخر حفظ للمسودة: '+new Date(j.draftUpdatedAt).toLocaleString('ar-EG',{dateStyle:'short',timeStyle:'short'})):'مفيش مسودة محفوظة.';
}
function sFormReset(){
  SL.edit=null;SL.imgM='';SL.imgD='';SL.wM=0;SL.hM=0;SL.wD=0;SL.hD=0;SL.crop=sCropDefault();
  document.getElementById('sform').reset();
  document.getElementById('sformtitle').textContent='شريحة جديدة';
  document.getElementById('saddbtn').textContent='أضف الشريحة';
  document.getElementById('scancel').hidden=true;
  document.getElementById('serr').textContent='';
  document.getElementById('sdropM').className='drop2';setDropText(document.getElementById('sdropM'),'دوس واختار صورة');
  document.getElementById('sdropD').className='drop2';setDropText(document.getElementById('sdropD'),'دوس واختار صورة');
  bindSlideFiles();
}
function startEdit(i){
  var x=SL.list[i];if(!x)return;
  SL.edit=i;SL.imgM=x.img;SL.imgD=x.imgD||'';SL.wM=x.w;SL.hM=x.h;SL.wD=x.w;SL.hD=x.h;
  SL.crop=x.crop?JSON.parse(JSON.stringify(x.crop)):sCropDefault();
  document.getElementById('skind').value=x.kind;
  document.getElementById('shref').value=x.href;
  document.getElementById('sarh').value=x.arH;
  document.getElementById('senh').value=x.enH||'';
  document.getElementById('sarcta').value=x.arCta;
  document.getElementById('sencta').value=x.enCta||'';
  document.getElementById('sformtitle').textContent='تعديل شريحة';
  document.getElementById('saddbtn').textContent='احفظ التعديل';
  document.getElementById('scancel').hidden=false;
  var m=document.getElementById('sdropM'),dd=document.getElementById('sdropD');
  m.className='drop2 has';setDropHtml(m,'<img src="'+h(x.img)+'" alt=""><span>'+h(x.img.split('/').pop())+' — دوس تغيّرها</span>');
  if(x.imgD){dd.className='drop2 has';setDropHtml(dd,'<img src="'+h(x.imgD)+'" alt=""><span>'+h(x.imgD.split('/').pop())+' — دوس تغيّرها</span>');}
  document.getElementById('sform').scrollIntoView({block:'center'});
}
async function slideUpload(f){
  var bmp=await createImageBitmap(f);
  var maxW=1800,sc=Math.min(1,maxW/bmp.width);
  var w=Math.round(bmp.width*sc),ht=Math.round(bmp.height*sc);
  var c=document.createElement('canvas');c.width=w;c.height=ht;
  c.getContext('2d').drawImage(bmp,0,0,w,ht);
  var blob=await new Promise(function(r){c.toBlob(r,'image/webp',0.9);});
  var r=await fetch('/api/admin/upload?dest=hero',{method:'POST',headers:{'content-type':'image/webp','x-inshield':'1'},body:blob||f});
  var j=await r.json();
  if(!j.ok)throw new Error(j.error||'الرفع فشل');
  return {path:j.path,w:w,h:ht};
}
function bindSlideFiles(){
  var pairs=[['sdropM','sfileM','M'],['sdropD','sfileD','D']];
  pairs.forEach(function(pp){
    var drop=document.getElementById(pp[0]),inp=document.getElementById(pp[1]);
    if(!drop||!inp||drop.dataset.bound==='1')return;
    drop.dataset.bound='1';
    drop.addEventListener('click',function(){inp.click();});
    inp.addEventListener('change',async function(){
      var f=inp.files&&inp.files[0];if(!f)return;
      setDropText(drop,'بجهّز الصورة...');
      try{
        var up=await slideUpload(f);
        if(pp[2]==='M'){SL.imgM=up.path;SL.wM=up.w;SL.hM=up.h;}else{SL.imgD=up.path;SL.wD=up.w;SL.hD=up.h;}
        drop.className='drop2 has';
        setDropHtml(drop,'<img src="'+h(up.path)+'" alt=""><span>'+h(up.path.split('/').pop())+' — دوس تغيّرها</span>');
      }catch(e){drop.className='drop2';setDropText(drop,'الصورة مش مقروءة، جرّب غيرها');}
    });
  });
}
document.getElementById('scancel').addEventListener('click',function(){sFormReset();});
/* الشريحة اللي في الفورم دلوقتي. دالة واحدة بيستخدمها «احفظ التعديل» و
   «انشر على الموقع»، عشان النشر ما ينشرش قايمة قديمة وتسيب شغله في الفورم.
   بترجّع {slide} أو {error} باللي ناقص. */
/* قص الشريحة: نفس محرر الجاليري على صورتين - موبايل وديسكتوب. */
function sCropDefault(){return {m:{x:50,y:50,z:1},d:{x:50,y:50,z:1}};}
function sCropShot(bp){
  if(bp==='d')return SL.imgD||SL.imgM||'';
  return SL.imgM||'';
}
function sCropPaint(){
  var c=SL.crop||sCropDefault();
  ['m','d'].forEach(function(bp){
    var fr=document.getElementById(bp==='m'?'scropM':'scropD');if(!fr)return;
    var v=c[bp]||{x:50,y:50,z:1};
    var img=fr.querySelector('img'),dot=fr.querySelector('.cropdot'),shot=sCropShot(bp);
    if(shot&&img.getAttribute('src')!==shot)img.src=shot;
    img.style.objectPosition=v.x+'% '+v.y+'%';
    img.style.transform='scale('+v.z+')';
    img.style.transformOrigin=v.x+'% '+v.y+'%';
    dot.style.left=v.x+'%';dot.style.top=v.y+'%';
    var sl=document.getElementById(bp==='m'?'szoomM':'szoomD');if(sl)sl.value=v.z;
  });
}
function sCropBind(){
  ['scropM','scropD'].forEach(function(id){
    var fr=document.getElementById(id);if(!fr||fr.dataset.bound==='1')return;
    fr.dataset.bound='1';
    var bp=fr.getAttribute('data-bp');
    var set=function(ev){
      var r=fr.getBoundingClientRect();if(!r.width||!r.height)return;
      SL.crop=SL.crop||sCropDefault();
      SL.crop[bp].x=Math.round(Math.max(0,Math.min(100,((ev.clientX-r.left)/r.width)*100)));
      SL.crop[bp].y=Math.round(Math.max(0,Math.min(100,((ev.clientY-r.top)/r.height)*100)));
      sCropPaint();
    };
    fr.addEventListener('pointerdown',function(ev){ev.preventDefault();try{fr.setPointerCapture(ev.pointerId);}catch(e){}set(ev);});
    fr.addEventListener('pointermove',function(ev){if(fr.hasPointerCapture&&fr.hasPointerCapture(ev.pointerId))set(ev);});
  });
  ['szoomM','szoomD'].forEach(function(id){
    var sl=document.getElementById(id);if(!sl||sl.dataset.bound==='1')return;
    sl.dataset.bound='1';
    var bp=id==='szoomM'?'m':'d';
    sl.addEventListener('input',function(){SL.crop=SL.crop||sCropDefault();SL.crop[bp].z=+sl.value;sCropPaint();});
  });
  var rb=document.getElementById('scropReset');
  if(rb&&rb.dataset.bound!=='1'){rb.dataset.bound='1';rb.addEventListener('click',function(){SL.crop=sCropDefault();sCropPaint();});}
}
function slideFromForm(){
  var kind=document.getElementById('skind').value||'photo';
  /* الشريحة اللي بتتعدّل بتبدأ من نفسها: الفورم بيملك العنوان واللينك والصور،
     وأي حقل تاني (زي alt و clearDelivery) بيفضل زي ما هو. من غير كده تعديل
     عنوان كان بيمسح نص الصورة البديل وسلوك اللينك من غير ما حد ياخد باله. */
  var prev=(SL.edit!==null&&SL.list[SL.edit])?SL.list[SL.edit]:null;
  var arh=document.getElementById('sarh').value.trim();
  var x=Object.assign({}, prev||{}, {
    id:prev?prev.id:('s'+Date.now().toString(36)),
    kind:kind,
    img:SL.imgM,imgD:(kind==='plain'?'':SL.imgD),
    alt:(prev&&prev.alt)?prev.alt:'',
    w:SL.wM||1080,h:SL.hM||1920,
    href:document.getElementById('shref').value.trim(),
    arH:arh,
    enH:document.getElementById('senh').value.trim(),
    arCta:document.getElementById('sarcta').value.trim(),
    enCta:document.getElementById('sencta').value.trim()
  });
  if(prev&&typeof prev.clearDelivery==='boolean')x.clearDelivery=prev.clearDelivery;
  var sc=SL.crop||{m:{x:50,y:50,z:1},d:{x:50,y:50,z:1}};
  if(sc.m.x===50&&sc.m.y===50&&sc.m.z===1&&sc.d.x===50&&sc.d.y===50&&sc.d.z===1)delete x.crop;
  else x.crop={m:sc.m,d:sc.d};
  if(!x.img)return {error:'لازم صورة الموبايل'};
  if(kind!=='plain'&&!x.imgD)return {error:'النوع ده محتاج صورة ديسكتوب كمان'};
  if(!x.arH)return {error:'العنوان العربي مطلوب'};
  if(!x.arCta)return {error:'نص الزرار العربي مطلوب'};
  if(!x.href)return {error:'اللينك مطلوب'};
  if(kind!=='plain'&&SL.wD){x.w=SL.wD;x.h=SL.hD;}
  return {slide:x};
}
/* فيه حاجة في الفورم لسه ما اتحفظتش؟ */
function slideFormDirty(){
  if(SL.edit!==null)return true;
  if(SL.imgM||SL.imgD)return true;
  var ids=['shref','sarh','senh','sarcta','sencta'];
  for(var i=0;i<ids.length;i++){
    var el=document.getElementById(ids[i]);
    if(el&&String(el.value||'').trim())return true;
  }
  return false;
}
function applySlideFromForm(x){
  if(SL.edit!==null)SL.list[SL.edit]=x;else SL.list.push(x);
  sFormReset();
  paintSlides();
}
document.getElementById('sform').addEventListener('submit',function(ev){
  ev.preventDefault();
  var e=document.getElementById('serr');e.textContent='';
  var r=slideFromForm();
  if(r.error){e.textContent=r.error;return;}
  applySlideFromForm(r.slide);
  toast('اتحفظت في الشاشة — دوس «احفظ في المسودة»');
});
document.getElementById('ssave').addEventListener('click',async function(){
  var b=this;b.disabled=true;
  var j=await api('slides/draft',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({slides:SL.list})});
  b.disabled=false;
  if(j&&j.ok){toast('المسودة اتحفظت');loadSlides();}
  else toast((j&&j.error)||'مش عارف أحفظ');
});
document.getElementById('sreset').addEventListener('click',async function(){
  var j=await api('slides/reset',{method:'POST',headers:{'content-type':'application/json'},body:'{}'});
  if(j&&j.ok){toast('رجعت للشرائح المنشورة');loadSlides();}else toast((j&&j.error)||'مش عارف');
});
document.getElementById('sdiscard').addEventListener('click',async function(){
  var j=await api('slides/discard',{method:'POST',headers:{'content-type':'application/json'},body:'{}'});
  if(j&&j.ok){toast('اتمسحت التعديلات');loadSlides();}else toast((j&&j.error)||'مش عارف');
});
document.getElementById('spublish').addEventListener('click',async function(){
  var b=this,e=document.getElementById('spubout');
  /* تعديل في الفورم ولسه محدش داس «احفظ التعديل»: بيتحط في القايمة قبل النشر.
     النشر كان بينشر القايمة القديمة ويسيب اختياره في الفورم من غير أي رسالة،
     فيفتكر إن الصورة اتنشرت والموقع بيفضل على القديمة. لو الفورم ناقص بنقول
     له إيه الناقص ومش بننشر حاجة. */
  if(slideFormDirty()){
    var r=slideFromForm();
    if(r.error){
      var fe=document.getElementById('serr');if(fe)fe.textContent=r.error;
      e.className='pub on';e.innerHTML='<p class="err">في تعديل في الفورم مش محفوظ: '+h(r.error)+'</p>';
      return;
    }
    applySlideFromForm(r.slide);
  }
  b.disabled=true;
  var j=await api('slides/publish',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({slides:SL.list})});
  b.disabled=false;
  if(!j||!j.ok){e.className='pub on';e.innerHTML='<p class="err">'+h((j&&j.error)||'النشر فشل')+'</p>';return;}
  e.className='pub on';
  e.innerHTML=pubOk(j,'الشرائح اتحفظت في الريبو واتنشرت.','الشرائح اتنشرت على الموقع.')+
    (j.commit&&j.commit.url?'<p style="margin:6px 0 0"><a href="'+h(j.commit.url)+'" target="_blank" rel="noopener">شوف الكوميت في جيتهاب ←</a></p>':'')+
    '<p class="muted" style="margin-top:8px">وقت النشر: '+new Date(j.publishedAt).toLocaleString('ar-EG',{dateStyle:'short',timeStyle:'short'})+' · الصفحة بتتغير بعد ما الديبلوي يخلص (حوالي دقيقة).</p>';
  loadSlides();
});

/* ---- الأسئلة الشائعة ----
   صف واحد بيتفتح في المرة. السؤال بس هو اللي ظاهر في القايمة؛ الجواب جوه.
   الصف الفاضي ما بيتحفظش: اللوحة بتقول إيه الناقص والسيرفر بيرفضه كمان. */
var FQ={items:[],effective:null,shipped:null,published:null,open:null};
function fqDirty(){
  if(!FQ.effective)return false;
  return JSON.stringify(FQ.items)!==JSON.stringify(FQ.effective);
}
function fqState(){
  var el=document.getElementById('fqstate');if(!el)return;
  var d=fqDirty();
  el.className='tstate'+(d?' dirty':'');
  el.textContent=d?'فيه تغييرات لسه ما نزلتش على الموقع':'الأسئلة اللي على الموقع هي اللي شايفها';
}
function fqEsc(v){return h(v==null?'':String(v));}
function paintFaq(){
  var d=document.getElementById('fqlist');if(!d)return;
  if(!FQ.items.length){
    d.innerHTML='<p class="muted">مفيش أسئلة. دوس «ضيف سؤال».</p>';
  }else{
    d.innerHTML=FQ.items.map(function(x,i){
      var open=(FQ.open===i);
      var q=String(x.q||'').trim();
      return '<div class="fqrow'+(open?' on':'')+'">'+
        '<button type="button" class="fqhead" data-toggle="'+i+'">'+
          '<span class="fqnum">'+(i+1)+'</span>'+
          '<span class="fqt">'+(q?fqEsc(q):'<em class="muted">سؤال من غير كلام</em>')+'</span>'+
          '<span class="fqcar">'+(open?'▲':'▼')+'</span>'+
        '</button>'+
        (open?'<div class="fqbody">'+
          '<label>السؤال</label><input data-q="'+i+'" maxlength="160" value="'+fqEsc(x.q)+'">'+
          '<label style="margin-top:8px">الجواب</label><textarea data-a="'+i+'" rows="3" maxlength="700">'+fqEsc(x.a)+'</textarea>'+
          '<div class="fqacts">'+
            '<button type="button" class="ghost" data-up="'+i+'"'+(i===0?' disabled':'')+'>↑ فوق</button>'+
            '<button type="button" class="ghost" data-down="'+i+'"'+(i===FQ.items.length-1?' disabled':'')+'>↓ تحت</button>'+
            '<button type="button" class="danger" data-del="'+i+'">شيل السؤال</button>'+
          '</div>'+
        '</div>':'')+
      '</div>';
    }).join('');
  }
  var c=document.getElementById('fqcount');
  if(c)c.textContent=FQ.items.length?('الأسئلة: '+FQ.items.length):'';
  [].forEach.call(d.querySelectorAll('[data-toggle]'),function(b){
    b.addEventListener('click',function(){
      var i=+b.getAttribute('data-toggle');
      FQ.open=(FQ.open===i?null:i);
      paintFaq();
    });
  });
  [].forEach.call(d.querySelectorAll('[data-q]'),function(el){
    el.addEventListener('input',function(){
      var i=+el.getAttribute('data-q');
      if(FQ.items[i]){FQ.items[i].q=el.value;fqState();
        var t=el.closest('.fqrow').querySelector('.fqt');
        if(t)t.textContent=el.value.trim()||'سؤال من غير كلام';}
    });
  });
  [].forEach.call(d.querySelectorAll('[data-a]'),function(el){
    el.addEventListener('input',function(){
      var i=+el.getAttribute('data-a');
      if(FQ.items[i]){FQ.items[i].a=el.value;fqState();}
    });
  });
  [].forEach.call(d.querySelectorAll('[data-up]'),function(b){
    b.addEventListener('click',function(){
      var i=+b.getAttribute('data-up');if(i<1)return;
      var a=FQ.items.slice();var t=a[i-1];a[i-1]=a[i];a[i]=t;FQ.items=a;FQ.open=i-1;paintFaq();fqState();
    });
  });
  [].forEach.call(d.querySelectorAll('[data-down]'),function(b){
    b.addEventListener('click',function(){
      var i=+b.getAttribute('data-down');if(i>=FQ.items.length-1)return;
      var a=FQ.items.slice();var t=a[i+1];a[i+1]=a[i];a[i]=t;FQ.items=a;FQ.open=i+1;paintFaq();fqState();
    });
  });
  [].forEach.call(d.querySelectorAll('[data-del]'),function(b){
    b.addEventListener('click',function(){
      var i=+b.getAttribute('data-del');
      if(b.dataset.armed!=='1'){
        b.dataset.armed='1';b.textContent='متأكد؟ شيل السؤال';
        setTimeout(function(){if(b.isConnected){b.dataset.armed='0';b.textContent='شيل السؤال';}},4000);
        return;
      }
      FQ.items.splice(i,1);FQ.open=null;paintFaq();fqState();
      toast('اتشال من الشاشة — احفظ أو انشر عشان يتمسح من الموقع');
    });
  });
  fqState();
}
async function loadFaq(){
  var j=await api('faq');
  if(!j||!j.ok)return;
  FQ.shipped=j.shipped||[];FQ.published=j.published||null;
  FQ.effective=j.published||j.shipped||[];
  FQ.items=(j.draft||j.effective||j.shipped||[]).map(function(x){return {id:x.id,q:x.q,a:x.a};});
  FQ.open=null;
  paintFaq();
}
document.getElementById('fqadd').addEventListener('click',function(){
  FQ.items.push({id:'faq-'+Date.now().toString(36),q:'',a:''});
  FQ.open=FQ.items.length-1;
  paintFaq();
});
document.getElementById('fqsave').addEventListener('click',async function(){
  var b=this,err=document.getElementById('fqerr');err.textContent='';b.disabled=true;
  var j=await api('faq/draft',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({items:FQ.items})});
  b.disabled=false;
  if(j&&j.ok){toast('الأسئلة اتحفظت في المسودة');loadFaq();}
  else err.textContent=(j&&j.error)||'مش عارف أحفظ';
});
document.getElementById('fqreset').addEventListener('click',async function(){
  var j=await api('faq/reset',{method:'POST',headers:{'content-type':'application/json'},body:'{}'});
  if(j&&j.ok){toast('رجعت للأسئلة اللي على الموقع — لسه في المسودة، انشر لو عايز تثبتها');loadFaq();}
  else toast((j&&j.error)||'مش عارف');
});
document.getElementById('fqdiscard').addEventListener('click',async function(){
  var j=await api('faq/discard',{method:'POST',headers:{'content-type':'application/json'},body:'{}'});
  if(j&&j.ok){toast('اتمسحت التعديلات');loadFaq();}
  else toast((j&&j.error)||'مش عارف');
});
document.getElementById('fqpublish').addEventListener('click',async function(){
  var b=this,e=document.getElementById('fqpubout'),err=document.getElementById('fqerr');
  err.textContent='';b.disabled=true;
  var j=await api('faq/publish',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({items:FQ.items})});
  b.disabled=false;
  if(!j||!j.ok){e.className='pub on';e.innerHTML='<p class="err">'+h((j&&j.error)||'النشر فشل')+'</p>';return;}
  e.className='pub on';
  e.innerHTML=pubOk(j,'الأسئلة اتحفظت في الريبو واتنشرت.','الأسئلة اتنشرت على الموقع.')+
    '<p class="muted" style="margin-top:8px">وقت النشر: '+new Date(j.publishedAt).toLocaleDateString('ar-EG',{dateStyle:'short'})+' · الصفحة بتتغير بعد الديبلوي أو بعد دقيقة، اعمل ريفريش.</p>';
  loadFaq();
});

/* ---- الماركات ----
   BR.live هي اللي على الموقع، BR.rows هي اللي في الشاشة. الحفظ بيروح
   للمسودة، والنشر هو اللي بيغيّر أسماء الماركات وترتيبها على الموقع.
   الـid ما بيتبعتش للخادم كحاجة تتغير: الاسم والترتيب والعلامة بس. */
var BR={rows:[],live:[],marks:{},orig:{},filter:''};
function brLive(id){
  for(var i=0;i<BR.live.length;i++)if(BR.live[i].id===id)return BR.live[i];
  return null;
}
function brNames(){
  var out={};
  for(var i=0;i<BR.rows.length;i++){
    var r=BR.rows[i],l=brLive(r.id);
    if(!l)continue;
    if(String(r.ar||'')!==String(l.ar||'')||String(r.name||'')!==String(l.name||''))
      out[r.id]={ar:String(r.ar||'').trim(),name:String(r.name||'').trim()};
  }
  return out;
}
function brMarksDirty(){
  var ids={},i;
  for(i=0;i<BR.rows.length;i++)ids[BR.rows[i].id]=1;
  var a=Object.keys(BR.marks).sort(),b=Object.keys(BR.orig).sort();
  for(i=0;i<a.length;i++)if(String(BR.marks[a[i]]||'')!==String(BR.orig[a[i]]||''))return true;
  for(i=0;i<b.length;i++)if(String(BR.marks[b[i]]||'')!==String(BR.orig[b[i]]||''))return true;
  return false;
}
function brDirty(){
  return Object.keys(brNames()).length>0||brMarksDirty();
}
function brState(){
  var el=document.getElementById('brstate');if(!el)return;
  var d=brDirty();
  el.className='tstate'+(d?' dirty':'');
  el.textContent=d?'فيه تغييرات لسه ما نزلتش على الموقع':'الماركات اللي على الموقع هي اللي شايفها';
}
function brMarkUrl(id){
  var f=BR.marks[id]||BR.orig[id]||'';
  return f?'/'+String(f).replace(/^\/+/,''):'';
}
function brMarkPrev(){
  var d=document.getElementById('brmarkprev');if(!d)return;
  var sel=document.getElementById('brmarksel');
  var id=sel?sel.value:'';
  if(!id){d.innerHTML='';return;}
  var u=brMarkUrl(id);
  var changed=String(BR.marks[id]||'')!==String(BR.orig[id]||'');
  d.innerHTML=(u?'<img src="'+h(u)+'" alt="" style="width:44px;height:44px;object-fit:contain;border:1px solid var(--line);border-radius:8px;background:#fff">':'<span class="muted">مفيش علامة</span>')+
    '<span class="muted">'+(changed?'علامة جديدة — لسه في المسودة':'العلامة الأصلية')+'</span>';
}
function paintBrands(){
  var d=document.getElementById('brlist');if(!d)return;
  var q=BR.filter.toLowerCase();
  var html='';
  for(var i=0;i<BR.rows.length;i++){
    var r=BR.rows[i];
    var hay=(String(r.ar||'')+' '+String(r.name||'')+' '+r.id).toLowerCase();
    if(q&&hay.indexOf(q)===-1)continue;
    html+='<div class="brrow">'+
      '<span class="brn">'+(i+1)+'</span>'+
      '<input data-ar="'+i+'" maxlength="60" value="'+h(r.ar||'')+'" aria-label="الاسم العربي">'+
      '<input data-lat="'+i+'" maxlength="60" dir="ltr" value="'+h(r.name||'')+'" aria-label="الاسم اللاتيني">'+
    '</div>';
  }
  d.innerHTML=html||'<p class="muted">مفيش ماركة بالاسم ده.</p>';
  [].forEach.call(d.querySelectorAll('[data-ar]'),function(el){
    el.addEventListener('input',function(){
      var i=+el.getAttribute('data-ar');
      if(BR.rows[i]){BR.rows[i].ar=el.value;brState();brFillMarkSel();}
    });
  });
  [].forEach.call(d.querySelectorAll('[data-lat]'),function(el){
    el.addEventListener('input',function(){
      var i=+el.getAttribute('data-lat');
      if(BR.rows[i]){BR.rows[i].name=el.value;brState();brFillMarkSel();}
    });
  });
}
function brFillMarkSel(){
  var sel=document.getElementById('brmarksel');if(!sel)return;
  var keep=sel.value;
  sel.innerHTML=BR.rows.map(function(r){return '<option value="'+h(r.id)+'">'+h(r.ar||r.name||r.id)+'</option>';}).join('');
  if(keep){for(var i=0;i<sel.options.length;i++)if(sel.options[i].value===keep){sel.value=keep;break;}}
  brMarkPrev();
}
async function loadBrands(){
  var j=await api('brands');
  if(!j||!j.ok)return;
  BR.live=(j.live||[]).map(function(x){return {id:x.id,ar:x.ar,name:x.name};});
  BR.rows=(j.rows||[]).map(function(x){return {id:x.id,ar:x.ar,name:x.name};});
  BR.marks=j.marks||{};
  BR.orig=j.origMarks||{};
  paintBrands();brFillMarkSel();brState();
}
document.getElementById('brsearch').addEventListener('input',function(){
  BR.filter=this.value||'';paintBrands();
});
document.getElementById('brmarksel').addEventListener('change',brMarkPrev);
document.getElementById('brmarkfile').addEventListener('change',async function(){
  var f=this.files&&this.files[0];if(!f)return;
  var sel=document.getElementById('brmarksel');var id=sel?sel.value:'';if(!id)return;
  var err=document.getElementById('brerr');err.textContent='';
  var r=await fetch('/api/admin/upload?dest=brand',{method:'POST',headers:{'content-type':f.type||'application/octet-stream','x-inshield':'1'},body:f});
  var j=null;try{j=await r.json();}catch(e){}
  if(j&&j.ok){BR.marks[id]=j.path;brMarkPrev();brState();toast('العلامة اترفعت — لسه في المسودة');}
  else err.textContent=(j&&j.error)||'مش عارف أرفع الصورة';
  this.value='';
});
document.getElementById('brmarkreset').addEventListener('click',function(){
  var sel=document.getElementById('brmarksel');var id=sel?sel.value:'';if(!id)return;
  if(BR.orig[id])BR.marks[id]=BR.orig[id];else delete BR.marks[id];
  brMarkPrev();brState();
  toast('رجعت للعلامة الأصلية — لسه في المسودة');
});
document.getElementById('brsave').addEventListener('click',async function(){
  var b=this,err=document.getElementById('brerr');err.textContent='';b.disabled=true;
  var j=await api('brands/draft',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({names:brNames(),order:[],marks:BR.marks})});
  b.disabled=false;
  if(j&&j.ok){toast('الماركات اتحفظت في المسودة');loadBrands();}
  else err.textContent=(j&&j.error)||'مش عارف أحفظ';
});
document.getElementById('brreset').addEventListener('click',async function(){
  var j=await api('brands/reset',{method:'POST',headers:{'content-type':'application/json'},body:'{}'});
  if(j&&j.ok){toast('رجعت للماركات اللي على الموقع — لسه في المسودة، انشر لو عايز تثبتها');loadBrands();}
  else toast((j&&j.error)||'مش عارف');
});
document.getElementById('brdiscard').addEventListener('click',async function(){
  var j=await api('brands/discard',{method:'POST',headers:{'content-type':'application/json'},body:'{}'});
  if(j&&j.ok){toast('اتمسحت التعديلات');loadBrands();}
  else toast((j&&j.error)||'مش عارف');
});
document.getElementById('brpublish').addEventListener('click',async function(){
  var b=this,e=document.getElementById('brpubout'),err=document.getElementById('brerr');
  err.textContent='';b.disabled=true;
  var body={names:brNames(),order:[],marks:BR.marks};
  var j=await api('brands/publish',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(body)});
  b.disabled=false;
  if(!j||!j.ok){e.className='pub on';e.innerHTML='<p class="err">'+h((j&&j.error)||'النشر فشل')+'</p>';return;}
  e.className='pub on';
  e.innerHTML=pubOk(j,'الماركات اتحفظت في الريبو واتنشرت.','الماركات اتنشرت على الموقع.')+
    '<p class="muted" style="margin-top:8px">وقت النشر: '+new Date(j.publishedAt).toLocaleDateString('ar-EG',{dateStyle:'short'})+' · الموقع بيتغير بعد دقيقة، اعمل ريفريش.</p>';
  loadBrands();
});

/* ---- الخطوط ----
   FN.local هي اللي في الشاشة، FN.effective هي اللي الموقع شايفها دلوقتي.
   الحفظ بيروح للمسودة، والنشر هو اللي بيغيّر /fonts.css على الموقع. */
var FN={families:[],weights:[],lines:[],defaults:null,effective:null,local:null};
function fnStack(id){
  for(var i=0;i<FN.families.length;i++)if(FN.families[i].id===id)return FN.families[i].stack;
  return FN.families[0]?FN.families[0].stack:'';
}
function fnDirty(){
  if(!FN.local||!FN.effective)return false;
  var k=['family','scale','headWeight','lineHeight'];
  for(var i=0;i<k.length;i++)if(FN.local[k[i]]!==FN.effective[k[i]])return true;
  return false;
}
function fnState(){
  var el=document.getElementById('fnstate');if(!el)return;
  var d=fnDirty();
  el.className='tstate'+(d?' dirty':'');
  el.textContent=d?'فيه تغييرات لسه ما نزلتش على الموقع':'الخطوط اللي على الموقع هي اللي شايفها';
}
function fnPreview(){
  var f=FN.local;if(!f)return;
  var stack=fnStack(f.family),scale=Number(f.scale)||1;
  var box=document.getElementById('fnprev');
  if(box)box.style.fontFamily=stack;
  var head=document.getElementById('fnpvhead');
  if(head){head.style.fontFamily=stack;head.style.fontWeight=String(f.headWeight||700);head.style.fontSize=(26*scale).toFixed(1)+'px';head.style.lineHeight=String(f.lineHeight||1.5);}
  var body=document.getElementById('fnpvbody');
  if(body){body.style.fontFamily=stack;body.style.fontSize=(16*scale).toFixed(1)+'px';body.style.lineHeight=String(f.lineHeight||1.5);}
  var meta=document.getElementById('fnpvmeta');
  if(meta){meta.style.fontFamily=stack;meta.style.fontSize=(12*scale).toFixed(1)+'px';}
  var lab=document.getElementById('fnscalev');
  if(lab)lab.textContent='(' + Math.round(scale*100) + '%)';
}
function paintFonts(){
  var fam=document.getElementById('fnfam');
  if(fam&&!fam.options.length){
    fam.innerHTML=FN.families.map(function(x){return '<option value="'+h(x.id)+'">'+h(x.ar)+'</option>';}).join('');
  }
  var w=document.getElementById('fnw');
  if(w&&!w.options.length){
    w.innerHTML=FN.weights.map(function(x){return '<option value="'+x+'">'+x+'</option>';}).join('');
  }
  var ln=document.getElementById('fnline');
  if(ln&&!ln.options.length){
    ln.innerHTML=FN.lines.map(function(x){return '<option value="'+x+'">'+x+'</option>';}).join('');
  }
  var f=FN.local;if(!f)return;
  if(fam)fam.value=f.family;
  if(w)w.value=String(f.headWeight);
  if(ln)ln.value=String(f.lineHeight);
  var sc=document.getElementById('fnscale');
  if(sc)sc.value=String(f.scale);
  fnPreview();
  fnState();
}
async function loadFonts(){
  var j=await api('fonts');
  if(!j||!j.ok)return;
  FN.families=j.families||[];FN.weights=j.weights||[];FN.lines=j.lines||[];
  FN.defaults=j.defaults;FN.effective=j.effective;
  FN.local=Object.assign({},j.draft||j.effective||j.defaults);
  paintFonts();
}
function fnRead(){
  FN.local={
    family:document.getElementById('fnfam').value,
    scale:Number(document.getElementById('fnscale').value),
    headWeight:Number(document.getElementById('fnw').value),
    lineHeight:Number(document.getElementById('fnline').value)
  };
  fnPreview();fnState();
}
['fnfam','fnw','fnline'].forEach(function(id){
  var el=document.getElementById(id);
  if(el)el.addEventListener('change',fnRead);
});
(function(){
  var sc=document.getElementById('fnscale');
  if(sc)sc.addEventListener('input',fnRead);
})();
document.getElementById('fnsave').addEventListener('click',async function(){
  var b=this,err=document.getElementById('fnerr');err.textContent='';
  fnRead();b.disabled=true;
  var j=await api('fonts',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({fonts:FN.local})});
  b.disabled=false;
  if(j&&j.ok){toast('الخطوط اتحفظت في المسودة');loadFonts();}
  else err.textContent=(j&&j.error)||'مش عارف أحفظ';
});
document.getElementById('fnreset').addEventListener('click',async function(){
  var j=await api('fonts/reset',{method:'POST',headers:{'content-type':'application/json'},body:'{}'});
  if(j&&j.ok){toast('رجعت لخطوط الموقع الأصلية — لسه في المسودة، انشر لو عايز تثبتها');loadFonts();}
  else toast((j&&j.error)||'مش عارف');
});
document.getElementById('fndiscard').addEventListener('click',async function(){
  var j=await api('fonts/discard',{method:'POST',headers:{'content-type':'application/json'},body:'{}'});
  if(j&&j.ok){toast('اتمسحت التعديلات');loadFonts();}
  else toast((j&&j.error)||'مش عارف');
});
document.getElementById('fnpublish').addEventListener('click',async function(){
  var b=this,e=document.getElementById('fnpubout'),err=document.getElementById('fnerr');
  err.textContent='';fnRead();b.disabled=true;
  var j=await api('fonts/publish',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({fonts:FN.local})});
  b.disabled=false;
  if(!j||!j.ok){e.className='pub on';e.innerHTML='<p class="err">'+h((j&&j.error)||'النشر فشل')+'</p>';return;}
  e.className='pub on';
  e.innerHTML=pubOk(j,'الخطوط اتحفظت في الريبو واتنشرت.','الخطوط اتنشرت على الموقع.')+
    '<p class="muted" style="margin-top:8px">وقت النشر: '+new Date(j.publishedAt).toLocaleString('ar-EG',{dateStyle:'short',timeStyle:'short'})+' · الصفحة بتتغير بعد الديبلوي أو بعد دقيقة، اعمل ريفريش.</p>';
  loadFonts();
});

/* ---- سابقة الأعمال ---- */
var GA={list:[],shipped:[],max:24,edit:null,src:'',poster:''};
async function loadGalleryPanel(){
  var j=await api('gallery');
  if(!j||!j.ok)return;
  GA.max=j.max||24;
  GA.shipped=j.shipped||[];
  GA.list=(j.items||[]).map(function(x){return Object.assign({},x);});
  paintGallery(j);
}
function gTypeAr(t){return t==='video'?'فيديو':t==='fb'?'فيديو فيسبوك':'صورة';}
function gThumb(x){return x.type==='video'?(x.poster||''):(x.type==='fb'?'':x.src);}
function paintGallery(j){
  var d=document.getElementById('glist');
  if(!d)return;
  d.innerHTML=GA.list.map(function(x,i){
    var th=gThumb(x);
    return '<div class="srow" data-i="'+i+'">'+
      (th?'<img src="'+h(th)+'" alt="">':'<div style="width:86px;height:56px;border-radius:8px;background:#000;display:grid;place-items:center;font-size:11px;color:var(--muted)">فيسبوك</div>')+
      '<div class="sn"><b>'+h(x.capAr||x.capEn||x.src)+'</b><span>'+h(gTypeAr(x.type))+' · '+h(x.src)+'</span></div>'+
      '<div class="sb">'+
        '<button class="ghost" data-gup="'+i+'"'+(i===0?' disabled':'')+'>↑</button>'+
        '<button class="ghost" data-gdown="'+i+'"'+(i===GA.list.length-1?' disabled':'')+'>↓</button>'+
        '<button class="ghost" data-gedit="'+i+'">تعديل</button>'+
        '<button class="ghost" data-gdel="'+i+'">حذف</button>'+
      '</div></div>';
  }).join('')||'<p class="muted">مفيش بنود.</p>';
  [].forEach.call(d.querySelectorAll('[data-gup]'),function(b){b.addEventListener('click',function(){
    var i=+b.getAttribute('data-gup');if(i<1)return;var a=GA.list.slice();var t=a[i-1];a[i-1]=a[i];a[i]=t;GA.list=a;paintGallery();});});
  [].forEach.call(d.querySelectorAll('[data-gdown]'),function(b){b.addEventListener('click',function(){
    var i=+b.getAttribute('data-gdown');if(i>=GA.list.length-1)return;var a=GA.list.slice();var t=a[i+1];a[i+1]=a[i];a[i]=t;GA.list=a;paintGallery();});});
  [].forEach.call(d.querySelectorAll('[data-gedit]'),function(b){b.addEventListener('click',function(){gStartEdit(+b.getAttribute('data-gedit'));});});
  [].forEach.call(d.querySelectorAll('[data-gdel]'),function(b){b.addEventListener('click',function(){
    if(b.dataset.armed!=='1'){b.dataset.armed='1';b.textContent='متأكد؟';setTimeout(function(){if(b.isConnected){b.dataset.armed='0';b.textContent='حذف';}},4000);return;}
    GA.list.splice(+b.getAttribute('data-gdel'),1);paintGallery();});});
  var st=document.getElementById('gst');
  if(st){if(j&&j.differs){st.textContent='فيه تعديلات مش منشورة';st.className='tstate dirty';}else{st.textContent='مفيش تعديلات';st.className='tstate';}}
  var note=document.getElementById('gstate');
  if(note)note.textContent=(j&&j.draftUpdatedAt)?('آخر حفظ للمسودة: '+new Date(j.draftUpdatedAt).toLocaleString('ar-EG',{dateStyle:'short',timeStyle:'short'})):'مفيش مسودة محفوظة.';
}
function gTypeSync(){
  var t=document.getElementById('gtype').value;
  document.getElementById('gposterRow').hidden=(t!=='video');
  document.getElementById('gfileLabel').textContent=(t==='photo')?'الصورة':'صورة الغلاف';
  var src=document.getElementById('gsrc');
  src.placeholder=(t==='fb')?'https://www.facebook.com/.../videos/...':(t==='video'?'assets/video/work-6.mp4':'اتركه فاضي لو رفعت صورة');
  if(typeof gCropPaint==='function')gCropPaint();
}
function gFormReset(){
  GA.edit=null;GA.src='';GA.poster='';GA.crop=gCropDefault();
  document.getElementById('gform').reset();
  document.getElementById('gformtitle').textContent='بند جديد';
  document.getElementById('gaddbtn').textContent='أضف البند';
  document.getElementById('gcancel').hidden=true;
  document.getElementById('gerr').textContent='';
  var dd=document.getElementById('gdrop');dd.className='drop2';setDropText(dd,'دوس واختار صورة');
  var dp=document.getElementById('gdropP');dp.className='drop2';setDropText(dp,'دوس واختار صورة الغلاف');
  gTypeSync();bindGalleryFiles();
  if(typeof gCropBind==='function'){gCropBind();gCropPaint();}
}
function gStartEdit(i){
  var x=GA.list[i];if(!x)return;
  GA.edit=i;GA.src=x.src||'';GA.poster=x.poster||'';
  GA.crop=x.crop?JSON.parse(JSON.stringify(x.crop)):gCropDefault();
  document.getElementById('gtype').value=x.type;
  document.getElementById('gsrc').value=x.src||'';
  document.getElementById('gcapar').value=x.capAr||'';
  document.getElementById('gcapen').value=x.capEn||'';
  document.getElementById('gmodel').value=x.model||'';
  document.getElementById('gformtitle').textContent='تعديل بند';
  document.getElementById('gaddbtn').textContent='احفظ التعديل';
  document.getElementById('gcancel').hidden=false;
  gTypeSync();
  var th=gThumb(x);
  if(th){var dd=document.getElementById('gdrop');dd.className='drop2 has';setDropHtml(dd,'<img src="'+h(th)+'" alt="">');}
  gCropBind();gCropPaint();
  document.getElementById('gform').scrollIntoView({block:'center'});
}
async function gUpload(f){
  var bmp=await createImageBitmap(f);
  var maxW=1600,sc=Math.min(1,maxW/bmp.width);
  var w=Math.round(bmp.width*sc),ht=Math.round(bmp.height*sc);
  var c=document.createElement('canvas');c.width=w;c.height=ht;
  c.getContext('2d').drawImage(bmp,0,0,w,ht);
  var blob=await new Promise(function(r){c.toBlob(r,'image/webp',0.9);});
  var r=await fetch('/api/admin/upload?dest=gallery',{method:'POST',headers:{'content-type':'image/webp','x-inshield':'1'},body:blob||f});
  var j=await r.json();
  if(!j.ok)throw new Error(j.error||'الرفع فشل');
  return j.path;
}
function bindGalleryFiles(){
  var pairs=[['gdrop','gfile','src'],['gdropP','gfileP','poster']];
  pairs.forEach(function(pp){
    var drop=document.getElementById(pp[0]),inp=document.getElementById(pp[1]);
    if(!drop||!inp||drop.dataset.bound==='1')return;
    drop.dataset.bound='1';
    drop.addEventListener('click',function(){inp.click();});
    inp.addEventListener('change',async function(){
      var f=inp.files&&inp.files[0];if(!f)return;
      setDropText(drop,'بجهّز الصورة...');
      try{
        var p=await gUpload(f);
        if(pp[2]==='src'){GA.src=p;if(document.getElementById('gtype').value==='photo')document.getElementById('gsrc').value=p;}
        else{GA.poster=p;}
        drop.className='drop2 has';
        setDropHtml(drop,'<img src="'+h(p)+'" alt=""><span>'+h(p.split('/').pop())+'</span>');
      }catch(e){drop.className='drop2';setDropText(drop,'الصورة مش مقروءة، جرّب غيرها');}
    });
  });
}
/* قص الصورة لكل مقاس. النقطة والزوم بيتحفظوا مع البند نفسه (crop) في
   gallery.json، والموقع بيقريهم: موبايل تحت ٦٤٠px وديسكتوب فوقها. */
GA.crop=null;
function gCropDefault(){return {m:{x:50,y:50,z:1},d:{x:50,y:50,z:1}};}
function gCropShot(){
  var t=document.getElementById('gtype').value;
  var src=(document.getElementById('gsrc').value||'').trim()||GA.src;
  if(t==='video'||t==='fb')return GA.poster||'';
  return GA.src||src||'';
}
function gCropPaint(){
  var c=GA.crop||gCropDefault(),shot=gCropShot();
  var t=document.getElementById('gtype').value;
  /* إطار واحد بالمقاس اللي الموقع بيرسمه فعلًا: فيديو 9:16 وصورة 4:3.
     المقاس مش بيتغير مع عرض الشاشة على /work، فإطارين مش هيفرقوا في حاجة - */
  var fr=document.getElementById('gcropM');
  if(fr)fr.style.aspectRatio=(t==='photo')?'4 / 3':'9 / 16';
  ['m','d'].forEach(function(bp){
    var f=document.getElementById(bp==='m'?'gcropM':'gcropD');if(!f)return;
    var v=c[bp]||{x:50,y:50,z:1};
    var img=f.querySelector('img'),dot=f.querySelector('.cropdot');
    if(shot){if(img.getAttribute('src')!==shot)img.src=shot;}
    img.style.objectPosition=v.x+'% '+v.y+'%';
    img.style.transform='scale('+v.z+')';
    img.style.transformOrigin=v.x+'% '+v.y+'%';
    dot.style.left=v.x+'%';dot.style.top=v.y+'%';
    var sl=document.getElementById(bp==='m'?'gzoomM':'gzoomD');if(sl)sl.value=v.z;
  });
}
function gCropBind(){
  ['gcropM','gcropD'].forEach(function(id){
    var fr=document.getElementById(id);if(!fr||fr.dataset.bound==='1')return;
    fr.dataset.bound='1';
    var bp=fr.getAttribute('data-bp');
    var set=function(ev){
      var r=fr.getBoundingClientRect();if(!r.width||!r.height)return;
      GA.crop=GA.crop||gCropDefault();
      GA.crop[bp].x=Math.round(Math.max(0,Math.min(100,((ev.clientX-r.left)/r.width)*100)));
      GA.crop[bp].y=Math.round(Math.max(0,Math.min(100,((ev.clientY-r.top)/r.height)*100)));
      /* الموقع بيرسم المقاسين بنفس الشكل، فالضبط واحد للاتنين. */
      GA.crop.d=JSON.parse(JSON.stringify(GA.crop.m));
      gCropPaint();
    };
    fr.addEventListener('pointerdown',function(ev){ev.preventDefault();try{fr.setPointerCapture(ev.pointerId);}catch(e){}set(ev);});
    fr.addEventListener('pointermove',function(ev){if(fr.hasPointerCapture&&fr.hasPointerCapture(ev.pointerId))set(ev);});
  });
  ['gzoomM','gzoomD'].forEach(function(id){
    var sl=document.getElementById(id);if(!sl||sl.dataset.bound==='1')return;
    sl.dataset.bound='1';
    var bp=id==='gzoomM'?'m':'d';
    sl.addEventListener('input',function(){GA.crop=GA.crop||gCropDefault();GA.crop[bp].z=+sl.value;GA.crop.d=JSON.parse(JSON.stringify(GA.crop.m));gCropPaint();});
  });
  var rb=document.getElementById('gcropReset');
  if(rb&&rb.dataset.bound!=='1'){rb.dataset.bound='1';rb.addEventListener('click',function(){GA.crop=gCropDefault();gCropPaint();});}
}
document.getElementById('gtype').addEventListener('change',gTypeSync);
document.getElementById('gcancel').addEventListener('click',function(){gFormReset();});
document.getElementById('gform').addEventListener('submit',function(ev){
  ev.preventDefault();
  var e=document.getElementById('gerr');e.textContent='';
  var type=document.getElementById('gtype').value;
  var src=document.getElementById('gsrc').value.trim()||GA.src;
  var poster=GA.poster||'';
  if(type!=='photo'&&!src){e.textContent='اكتب مسار الفيديو أو اللينك';return;}
  if(type==='video'&&!poster){e.textContent='الفيديو لازم معاه صورة غلاف';return;}
  if(type==='photo'&&!src){e.textContent='لازم ترفع صورة';return;}
  var x={type:type,src:src,capAr:document.getElementById('gcapar').value.trim(),capEn:document.getElementById('gcapen').value.trim()};
  if(type==='video')x.poster=poster;
  var m=document.getElementById('gmodel').value.trim();if(m)x.model=m;
  var cr=GA.crop||gCropDefault();
  var isDef=(cr.m.x===50&&cr.m.y===50&&cr.m.z===1&&cr.d.x===50&&cr.d.y===50&&cr.d.z===1);
  if(!isDef)x.crop={m:{x:cr.m.x,y:cr.m.y,z:cr.m.z},d:{x:cr.d.x,y:cr.d.y,z:cr.d.z}};
  if(GA.edit!==null)GA.list[GA.edit]=x;else GA.list.push(x);
  gFormReset();paintGallery();
  toast('اتحفظ في الشاشة — دوس «احفظ في المسودة»');
});
document.getElementById('gsave').addEventListener('click',async function(){
  var b=this;b.disabled=true;
  var j=await api('gallery/draft',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({items:GA.list})});
  b.disabled=false;
  if(j&&j.ok){toast('المسودة اتحفظت');loadGalleryPanel();}else toast((j&&j.error)||'مش عارف أحفظ');
});
document.getElementById('greset').addEventListener('click',async function(){
  var j=await api('gallery/reset',{method:'POST',headers:{'content-type':'application/json'},body:'{}'});
  if(j&&j.ok){toast('رجعت للمنشور');loadGalleryPanel();}else toast((j&&j.error)||'مش عارف');
});
document.getElementById('gdiscard').addEventListener('click',async function(){
  var j=await api('gallery/discard',{method:'POST',headers:{'content-type':'application/json'},body:'{}'});
  if(j&&j.ok){toast('اتمسحت التعديلات');loadGalleryPanel();}else toast((j&&j.error)||'مش عارف');
});
document.getElementById('gpublish').addEventListener('click',async function(){
  var b=this,e=document.getElementById('gpubout');b.disabled=true;
  var j=await api('gallery/publish',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({items:GA.list})});
  b.disabled=false;
  if(!j||!j.ok){e.className='pub on';e.innerHTML='<p class="err">'+h((j&&j.error)||'النشر فشل')+'</p>';return;}
  e.className='pub on';
  e.innerHTML=pubOk(j,'سابقة الأعمال اتحفظت في الريبو واتنشرت.','سابقة الأعمال اتنشرت على الموقع.')+
    (j.commit&&j.commit.url?'<p style="margin:6px 0 0"><a href="'+h(j.commit.url)+'" target="_blank" rel="noopener">شوف الكوميت في جيتهاب ←</a></p>':'')+
    '<p class="muted" style="margin-top:8px">وقت النشر: '+new Date(j.publishedAt).toLocaleString('ar-EG',{dateStyle:'short',timeStyle:'short'})+' · القسم بيتغير بعد ما الديبلوي يخلص (حوالي دقيقة).</p>';
  loadGalleryPanel();
});

/* ---- العربيات: اختيار عربية ---- */
var CAR={rows:[],pieces:null,photo:null,pending:null};
async function carSearch(q,hostId,onPick){
  var host=document.getElementById(hostId);
  if(!host)return;
  var j=await api('cars/rows?q='+encodeURIComponent(q||''));
  if(!j||!j.ok){host.innerHTML='<p class="muted">'+(j&&j.error||'مش عارف أقرا')+'</p>';return;}
  CAR.rows=j.rows||[];
  host.innerHTML='<p class="muted" style="margin:0 0 6px">'+j.total+' نتيجة'+(j.total>CAR.rows.length?' — أول '+CAR.rows.length+' بس، ضيّق البحث':'')+'</p>'+
    CAR.rows.map(function(r,i){
      return '<button type="button" class="ghost" data-pick="'+i+'" style="text-align:start;justify-content:flex-start;display:flex;gap:8px;align-items:center;width:100%">'+
        '<b style="font-weight:600">'+h(r.ar||r.name)+'</b><span class="muted" dir="ltr" style="font-size:11px">'+h(r.id)+'</span></button>';
    }).join('');
  [].forEach.call(host.querySelectorAll('[data-pick]'),function(b){
    b.addEventListener('click',function(){onPick(CAR.rows[+b.getAttribute('data-pick')]);});
  });
}
/* ---- قطع الكيت ---- */
function paintPieces(){
  var d=document.getElementById('pclist');
  if(!d)return;
  var list=CAR.pieces||[];
  d.innerHTML=list.map(function(p,i){
    return '<div class="srow" data-pi="'+i+'" style="grid-template-columns:1fr auto">'+
      '<div style="display:grid;grid-template-columns:1fr 1fr 70px;gap:8px">'+
        '<input data-f="ar" value="'+h(p.ar||'')+'" placeholder="الاسم بالعربي">'+
        '<input data-f="en" dir="ltr" value="'+h(p.en||'')+'" placeholder="English">'+
        '<input data-f="n" dir="ltr" value="'+h(p.n||'')+'" placeholder="رقم">'+
      '</div>'+
      '<div class="sb">'+
        '<button class="ghost" data-pup="'+i+'"'+(i===0?' disabled':'')+'>↑</button>'+
        '<button class="ghost" data-pdown="'+i+'"'+(i===list.length-1?' disabled':'')+'>↓</button>'+
        '<button class="ghost" data-pdel="'+i+'">حذف</button>'+
      '</div></div>';
  }).join('')||'<p class="muted">مفيش قطع.</p>';
  [].forEach.call(d.querySelectorAll('input[data-f]'),function(inp){
    inp.addEventListener('input',function(){
      var row=inp.closest('[data-pi]'),i=+row.getAttribute('data-pi');
      CAR.pieces[i][inp.getAttribute('data-f')]=inp.value;
    });
  });
  [].forEach.call(d.querySelectorAll('[data-pup]'),function(b){b.addEventListener('click',function(){
    var i=+b.getAttribute('data-pup');if(i<1)return;var a=CAR.pieces.slice();var t=a[i-1];a[i-1]=a[i];a[i]=t;CAR.pieces=a;paintPieces();});});
  [].forEach.call(d.querySelectorAll('[data-pdown]'),function(b){b.addEventListener('click',function(){
    var i=+b.getAttribute('data-pdown');if(i>=CAR.pieces.length-1)return;var a=CAR.pieces.slice();var t=a[i+1];a[i+1]=a[i];a[i]=t;CAR.pieces=a;paintPieces();});});
  [].forEach.call(d.querySelectorAll('[data-pdel]'),function(b){b.addEventListener('click',function(){
    if(b.dataset.armed!=='1'){b.dataset.armed='1';b.textContent='متأكد؟';setTimeout(function(){if(b.isConnected){b.dataset.armed='0';b.textContent='حذف';}},4000);return;}
    CAR.pieces.splice(+b.getAttribute('data-pdel'),1);paintPieces();});});
}

/* شيت المورد: بنقرا حالة الشيت للعربية المفتوحة، وبعدين بنرفع الملف لو حب.
   الرسالة بعد الرفع بالنص: الشيت وصل والبلاطة بتتجهز - مفيش وعد إن الرسمة
   هتظهر لوحدها. */
async function loadSheetState(id){
  var st=document.getElementById('shstate');
  var er=document.getElementById('sherr');
  if(er)er.textContent='';
  if(!st)return;
  st.textContent='بقرا…';
  var j;
  try{j=await api('sheet?id='+encodeURIComponent(id));}catch(e){j=null;}
  if(j&&j.ok&&j.sheet){
    st.textContent='وصل شيت: '+j.sheet.filename+' · '+new Date(j.sheet.at).toLocaleString('ar-EG',{dateStyle:'short',timeStyle:'short'})+' · البلاطة بتتجهز';
  }else{
    st.textContent='مفيش شيت مرفوع للعربية دي.';
  }
}
document.getElementById('shsend').addEventListener('click',async function(){
  var b=this;
  var f=document.getElementById('shfile');
  var busy=document.getElementById('shbusy');
  var er=document.getElementById('sherr');
  var st=document.getElementById('shstate');
  er.textContent='';
  if(!CAR.pending||!CAR.pending.id){er.textContent='اختار عربية الأول من البحث فوق.';return;}
  if(!f||!f.files||!f.files[0]){er.textContent='اختار ملف الشيت الأول.';return;}
  var file=f.files[0];
  b.disabled=true;busy.textContent='برفع…';
  var data;
  try{
    data=await new Promise(function(res,rej){
      var rd=new FileReader();
      rd.onload=function(){res(String(rd.result||'').split(',')[1]||'');};
      rd.onerror=function(){rej(new Error('read'));};
      rd.readAsDataURL(file);
    });
  }catch(e){b.disabled=false;busy.textContent='';er.textContent='مش قادر أقرا الملف ده.';return;}
  var j;
  try{j=await api('sheet',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({id:CAR.pending.id,filename:file.name,data:data})});}
  catch(e){j=null;}
  b.disabled=false;busy.textContent='';
  if(!j||!j.ok){er.textContent=(j&&j.error)||'الرفع فشل. جرّب تاني.';return;}
  st.textContent='الشيت وصل — البلاطة بتتجهز ('+file.name+')';
  toast('الشيت وصل — البلاطة بتتجهز');
});

async function pickForPieces(r){
  var j=await api('cars/pieces?id='+encodeURIComponent(r.id));
  if(!j||!j.ok){toast((j&&j.error)||'مش عارف أقرا القطع');return;}
  CAR.pieces=(j.pieces||[]).map(function(p){return {n:p.n||'',en:p.en||'',ar:p.ar||''};});
  CAR.pending=r;
  document.getElementById('pcedit').hidden=false;
  document.getElementById('pctitle').textContent=r.ar||r.name;
  document.getElementById('pcerr').textContent='';
  document.getElementById('pcpubout').className='pub';
  paintPieces();
  loadSheetState(r.id);
  document.getElementById('pcedit').scrollIntoView({block:'start'});
}
document.getElementById('pcq').addEventListener('input',function(){
  var q=this.value.trim();
  clearTimeout(CAR.t);
  CAR.t=setTimeout(function(){carSearch(q,'pcres',pickForPieces);},220);
});
document.getElementById('pcadd').addEventListener('click',function(){
  if(!CAR.pieces)return;
  CAR.pieces.push({n:'',en:'',ar:''});
  paintPieces();
});
document.getElementById('pcback').addEventListener('click',function(){
  if(CAR.pending)pickForPieces(CAR.pending);
});
document.getElementById('pcsave').addEventListener('click',async function(){
  if(!CAR.pending)return;
  var b=this;b.disabled=true;
  var j=await api('cars/pieces/draft',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({id:CAR.pending.id,pieces:CAR.pieces})});
  b.disabled=false;
  var e=document.getElementById('pcerr');
  if(j&&j.ok){e.textContent='';toast('المسودة اتحفظت');}
  else e.textContent=(j&&j.error)||'مش عارف أحفظ';
});
document.getElementById('pcpublish').addEventListener('click',async function(){
  if(!CAR.pending)return;
  var b=this,out=document.getElementById('pcpubout');b.disabled=true;
  var j=await api('cars/pieces/publish',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({items:[{id:CAR.pending.id,pieces:CAR.pieces}]})});
  b.disabled=false;
  out.className='pub on';
  if(!j||!j.ok){out.innerHTML='<p class="err">'+h((j&&j.error)||'النشر فشل')+'</p>';return;}
  out.innerHTML=pubOk(j,'القطع اتحفظت في الريبو واتنشرت.','القطع اتنشرت على الموقع.')+
    (j.commit&&j.commit.url?'<p style="margin:6px 0 0"><a href="'+h(j.commit.url)+'" target="_blank" rel="noopener">شوف الكوميت في جيتهاب ←</a></p>':'')+
    '<p class="muted" style="margin-top:8px">الموقع بيتغير بعد ما الديبلوي يخلص (حوالي دقيقة).</p>';
});
/* ---- صور الصالون ---- */
var PH={sel:null,file:'',clear:false};
function paintPhoto(j){
  var host=document.getElementById('phcur');
  var cur=j&&j.interior?j.interior:'';
  var pend=j&&j.draft?j.draft:null;
  var show=PH.file||(pend&&!pend.clear?pend.file:'')||(pend&&pend.clear?'':cur);
  host.innerHTML=(show?'<img src="'+h(show)+'" alt="" style="max-width:260px;border-radius:10px;display:block">':'<p class="muted" style="margin:0">مفيش صورة للعربية دي.</p>')+
    '<p class="muted" style="margin:8px 0 0">'+(PH.clear||(pend&&pend.clear)?'هتتشال لما تنشر.':(pend?'فيه صورة في المسودة لسه ما اتنشرتش.':(cur?'دي الصورة المنشورة دلوقتي.':'—')))+'</p>';
}
async function pickForPhoto(r){
  var j=await api('cars/photo?id='+encodeURIComponent(r.id));
  if(!j||!j.ok){toast((j&&j.error)||'مش عارف أقرا الصورة');return;}
  PH.sel=r;PH.file='';PH.clear=false;
  PH.crop=(r&&r.crop)?JSON.parse(JSON.stringify(r.crop)):phCropDefault();
  document.getElementById('phedit').hidden=false;
  document.getElementById('phtitle').textContent=r.ar||r.name;
  document.getElementById('pherr').textContent='';
  document.getElementById('phpubout').className='pub';
  paintPhoto(j);
  if(typeof phCropBind==='function'){phCropBind();phCropPaint();}
  document.getElementById('phedit').scrollIntoView({block:'start'});
}
document.getElementById('phq').addEventListener('input',function(){
  var q=this.value.trim();
  clearTimeout(PH.t);
  PH.t=setTimeout(function(){carSearch(q,'phres',pickForPhoto);},220);
});
document.getElementById('phdrop').addEventListener('click',function(){document.getElementById('phfile').click();});
/* قص صورة الصالون لكل مقاس - نفس محرر الجاليري، على صورة العربية. */
PH.crop=null;
function phCropDefault(){return {m:{x:50,y:50,z:1},d:{x:50,y:50,z:1}};}
function phCropPaint(){
  var c=PH.crop||phCropDefault(),shot=PH.file||'';
  ['m','d'].forEach(function(bp){
    var fr=document.getElementById(bp==='m'?'phcropM':'phcropD');if(!fr)return;
    var v=c[bp]||{x:50,y:50,z:1};
    var img=fr.querySelector('img'),dot=fr.querySelector('.cropdot');
    if(shot&&img.getAttribute('src')!==shot)img.src=shot;
    img.style.objectPosition=v.x+'% '+v.y+'%';
    img.style.transform='scale('+v.z+')';
    img.style.transformOrigin=v.x+'% '+v.y+'%';
    dot.style.left=v.x+'%';dot.style.top=v.y+'%';
    var sl=document.getElementById(bp==='m'?'phzoomM':'phzoomD');if(sl)sl.value=v.z;
  });
}
function phCropBind(){
  ['phcropM','phcropD'].forEach(function(id){
    var fr=document.getElementById(id);if(!fr||fr.dataset.bound==='1')return;
    fr.dataset.bound='1';
    var bp=fr.getAttribute('data-bp');
    var set=function(ev){
      var r=fr.getBoundingClientRect();if(!r.width||!r.height)return;
      PH.crop=PH.crop||phCropDefault();
      PH.crop[bp].x=Math.round(Math.max(0,Math.min(100,((ev.clientX-r.left)/r.width)*100)));
      PH.crop[bp].y=Math.round(Math.max(0,Math.min(100,((ev.clientY-r.top)/r.height)*100)));
      phCropPaint();
    };
    fr.addEventListener('pointerdown',function(ev){ev.preventDefault();try{fr.setPointerCapture(ev.pointerId);}catch(e){}set(ev);});
    fr.addEventListener('pointermove',function(ev){if(fr.hasPointerCapture&&fr.hasPointerCapture(ev.pointerId))set(ev);});
  });
  ['phzoomM','phzoomD'].forEach(function(id){
    var sl=document.getElementById(id);if(!sl||sl.dataset.bound==='1')return;
    sl.dataset.bound='1';
    var bp=id==='phzoomM'?'m':'d';
    sl.addEventListener('input',function(){PH.crop=PH.crop||phCropDefault();PH.crop[bp].z=+sl.value;phCropPaint();});
  });
  var rb=document.getElementById('phcropReset');
  if(rb&&rb.dataset.bound!=='1'){rb.dataset.bound='1';rb.addEventListener('click',function(){PH.crop=phCropDefault();phCropPaint();});}
}
document.getElementById('phfile').addEventListener('change',async function(){
  var f=this.files&&this.files[0];if(!f)return;
  var drop=document.getElementById('phdrop');
  setDropText(drop,'بجهّز الصورة...');
  try{
    var bmp=await createImageBitmap(f);
    var maxW=1600,sc=Math.min(1,maxW/bmp.width);
    var w=Math.round(bmp.width*sc),ht=Math.round(bmp.height*sc);
    var c=document.createElement('canvas');c.width=w;c.height=ht;
    c.getContext('2d').drawImage(bmp,0,0,w,ht);
    var blob=await new Promise(function(r){c.toBlob(r,'image/webp',0.9);});
    var res=await fetch('/api/admin/upload?dest=interior',{method:'POST',headers:{'content-type':'image/webp','x-inshield':'1'},body:blob||f});
    var j=await res.json();
    if(!j.ok)throw new Error(j.error||'الرفع فشل');
    PH.file=j.path;PH.clear=false;PH.crop=phCropDefault();
    drop.className='drop2 has';
    setDropHtml(drop,'<img src="'+h(j.path)+'" alt=""><span>'+h(j.path.split('/').pop())+' — دوس تغيّرها</span>');
    paintPhoto({interior:'',draft:null});
  }catch(e){drop.className='drop2';setDropText(drop,'الصورة مش مقروءة، جرّب غيرها');}
});
document.getElementById('phclear').addEventListener('click',function(){
  PH.file='';PH.clear=true;
  document.getElementById('phdrop').className='drop2';
  setDropText(document.getElementById('phdrop'),'دوس واختار صورة الداخلية');
  paintPhoto({interior:'',draft:null});
});
document.getElementById('phback').addEventListener('click',function(){PH.file='';PH.clear=false;if(PH.sel)pickForPhoto(PH.sel);});
/* تعديل اللوحة لو بقى مكرر مع الريبو، ده بيمسحه: الصورة اللي في الريبو هي اللي تظهر. */
document.getElementById('phrevert').addEventListener('click',async function(){
  if(!PH.sel)return;
  var out=document.getElementById('phpubout'),b=this;
  /* دوسة تأكيد بدل نافذة confirm: النافذة بتتقفل لوحدها في بعض المتصفحات،
     والتأكيد هنا على الزرار نفسه أوضح. */
  if(b.getAttribute('data-armed')!=='1'){
    b.setAttribute('data-armed','1');b.textContent='متأكد؟ دوس تاني';
    setTimeout(function(){b.removeAttribute('data-armed');b.textContent='رجّع نسخة الريبو';},6000);
    return;
  }
  b.removeAttribute('data-armed');b.textContent='رجّع نسخة الريبو';
  b.disabled=true;
  var j=await api('cars/photo/publish',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({items:[{id:PH.sel.id,revert:true}]})});
  b.disabled=false;
  out.className='pub on';
  out.innerHTML=(j&&j.ok)?'<p class="ok">اتمسح تعديل اللوحة، والصورة اللي في الريبو هي اللي بتظهر دلوقتي.</p>'+pubOk(j,'',''):'<p class="err">'+h((j&&j.error)||'مش عارف')+'</p>';
});
document.getElementById('phsave').addEventListener('click',async function(){
  if(!PH.sel)return;
  var b=this;b.disabled=true;
  var body=PH.clear?{id:PH.sel.id,clear:true}:{id:PH.sel.id,file:PH.file};
  if(!PH.clear&&!PH.file){document.getElementById('pherr').textContent='اختار صورة الأول';b.disabled=false;return;}
  var j=await api('cars/photo/draft',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(body)});
  b.disabled=false;
  var e=document.getElementById('pherr');
  if(j&&j.ok){e.textContent='';toast('المسودة اتحفظت');}
  else e.textContent=(j&&j.error)||'مش عارف أحفظ';
});
document.getElementById('phpublish').addEventListener('click',async function(){
  if(!PH.sel)return;
  var b=this,out=document.getElementById('phpubout');b.disabled=true;
  var body=PH.clear?{id:PH.sel.id,clear:true}:{id:PH.sel.id,file:PH.file};
  if(!PH.clear&&!PH.file){document.getElementById('pherr').textContent='اختار صورة الأول';b.disabled=false;return;}
  var pc=PH.crop||phCropDefault();
  var pcDef=(pc.m.x===50&&pc.m.y===50&&pc.m.z===1&&pc.d.x===50&&pc.d.y===50&&pc.d.z===1);
  if(!PH.clear&&!pcDef)body.crop={m:pc.m,d:pc.d};
  var j=await api('cars/photo/publish',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({items:[body]})});
  b.disabled=false;
  out.className='pub on';
  if(!j||!j.ok){out.innerHTML='<p class="err">'+h((j&&j.error)||'النشر فشل')+'</p>';return;}
  out.innerHTML=pubOk(j,'الصورة اتحفظت في الريبو واتنشرت.','الصورة اتنشرت على الموقع.')+
    (j.commit&&j.commit.url?'<p style="margin:6px 0 0"><a href="'+h(j.commit.url)+'" target="_blank" rel="noopener">شوف الكوميت في جيتهاب ←</a></p>':'')+
    '<p class="muted" style="margin-top:8px">الصورة بتظهر بعد ما الديبلوي يخلص (حوالي دقيقة).</p>';
});

/* ---- سجل الضمان ---- */
var W={items:[],edit:null};
async function loadWarranty(){
  var j=await api('warranty');
  if(!j||!j.ok)return;
  W.items=j.items||[];
  paintWarranty();
}

/* أسعار الموديلات في شاشة العربيات: كل صف فيه خانة سعر ومفتاح عرض. السعر
   بيتحفظ لحاله (نداء واحد لكل تعديل)، والقيمة بتفضل متخزنة لو المفتاح اتقفل. */
var PR={};var PRICE_OFF=false;
async function loadPrices(){
  var j;try{j=await api('prices');}catch(e){j=null;}
  PR=(j&&j.ok&&j.prices)?j.prices:{};
  PRICE_OFF=!!(j&&j.allOff);
  var st=document.getElementById('pricesState');if(st)st.textContent=PRICE_OFF?'كل الأسعار مقفولة على الموقع':'الأسعار بتظهر حسب كل صف';
  var st2=document.getElementById('spricesState');if(st2)st2.textContent=st?st.textContent:'';
  paintModelTable();
  if(document.getElementById('cxtb'))paintCatalogue();
}
async function savePrice(handle,value,show){
  if(!handle)return;
  var cur=PR[handle]||{};
  var body={handle:handle,value:value,show:(show===undefined)?(cur.show!==false):!!show};
  var j;try{j=await api('prices/save',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(body)});}catch(e){j=null;}
  if(j&&j.ok){PR=j.prices||PR;toast('السعر اتحفظ');}else{toast('مش عارف أحفظ السعر');}
}
async function masterPrices(off,btn){
  var msg=off?'متأكد؟ هتقفل أسعار كل الموديلات':'متأكد؟ هتفتح أسعار كل الموديلات';
  if(btn&&btn.dataset.armed!=='1'){btn.dataset.armed='1';var t=btn.textContent;btn.textContent=msg;setTimeout(function(){if(btn.isConnected){btn.dataset.armed='0';btn.textContent=t;}},5000);return;}
  var j;try{j=await api('prices/off',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({allOff:off})});}catch(e){j=null;}
  if(!j||!j.ok){toast('مش عارف أغيّر الأسعار');return;}
  if(j.prices){PR=j.prices;PRICE_OFF=!!j.allOff;paintModels();
    var st=document.getElementById('pricesState');if(st)st.textContent=PRICE_OFF?'كل الأسعار مقفولة على الموقع':'الأسعار بتظهر حسب كل صف';
    var st2=document.getElementById('spricesState');if(st2)st2.textContent=st?st.textContent:'';
  }
  toast((off?'اتقفلت':'اتفتحت')+' · '+j.count+' موديل عليه سعر');
  loadPrices();
}
document.getElementById('pricesOff').addEventListener('click',function(){masterPrices(true,this);});
document.getElementById('pricesOn').addEventListener('click',function(){masterPrices(false,this);});
document.getElementById('spricesOff').addEventListener('click',function(){masterPrices(true,this);});
document.getElementById('spricesOn').addEventListener('click',function(){masterPrices(false,this);});
function priceCell(handle){
  var p=PR[handle]||{};
  var shown=PRICE_OFF?false:(p.show!==false);
  return '<input data-price="'+h(handle)+'" maxlength="60" value="'+h(p.v||'')+'" placeholder="—" style="width:90px;padding:5px 8px;font-size:12px">'+
    '<label style="display:flex;gap:4px;align-items:center;margin-top:4px;font-size:11px" class="muted"><input type="checkbox" data-priceshow="'+h(handle)+'" '+(shown?'checked':'')+' style="width:auto"> اعرض';
}

function wById(id){for(var i=0;i<W.items.length;i++){if(String(W.items[i].id)===String(id))return W.items[i];}return null;}
function paintWarranty(){
  var tb=document.getElementById('wtb');if(!tb)return;
  var c=document.getElementById('wcount');if(c)c.textContent=W.items.length+' سجل';
  var qEl=document.getElementById('wsearch');
  var q=(qEl&&qEl.value?qEl.value:'').trim().toLowerCase();
  var list=q?W.items.filter(function(x){
    return [x.num,x.plate,x.phone,x.name].some(function(v){return String(v==null?'':v).toLowerCase().indexOf(q)>-1;});
  }):W.items;
  var f=document.getElementById('wfound');
  if(f)f.textContent=q?(list.length+' من '+W.items.length):'';
  if(!list.length){tb.innerHTML='<tr><td colspan="8" class="muted">'+(W.items.length?'مفيش سجل بالبحث ده.':'مفيش سجلات لسه.')+'</td></tr>';return;}
  tb.innerHTML=list.map(function(x){
    var d=x.at?new Date(x.at).toLocaleDateString('ar-EG'):'—';
    var cert=x.cert||('/api/admin/warranty/cert?id='+encodeURIComponent(x.id));
    return '<tr><td dir="ltr" style="font-weight:700">'+h(x.num||'')+'</td><td dir="ltr">'+h(d)+'</td><td>'+h(x.name||'')+'</td><td dir="ltr">'+h(x.phone||'')+'</td><td>'+h(x.plate||'')+'</td><td>'+h(x.model||'')+'</td><td class="muted">'+h(x.pieces||'')+'</td>'+
      '<td style="white-space:nowrap"><a class="ghost" href="'+h(cert)+'" target="_blank" rel="noopener" style="text-decoration:none;padding:6px 10px;border:1px solid var(--line2);border-radius:8px;font-size:12px">الشهادة</a>  <button class="ghost" data-wedit="'+h(x.id)+'" type="button">تعديل</button> <button class="ghost" data-wdel="'+h(x.id)+'" type="button">حذف</button></td></tr>';
  }).join('');
  [].forEach.call(tb.querySelectorAll('[data-wedit]'),function(b){b.addEventListener('click',function(){
    var x=wById(b.getAttribute('data-wedit'));if(!x)return;
    W.edit=x.id;
    document.getElementById('wname').value=x.name||'';
    document.getElementById('wphone').value=x.phone||'';
    document.getElementById('wplate').value=x.plate||'';
    document.getElementById('wmodel').value=x.model||'';
    document.getElementById('wpieces').value=x.pieces||'';
    var setv=function(id,v){var el=document.getElementById(id);if(el)el.value=v||'';};
    setv('wyear',x.year);setv('wvin',x.vin);setv('wkit',x.kit);setv('winstaller',x.installer);
    /* تاريخ التركيب بيتعرض في التعديل زي ما هو متخزن: لو الخانة فضلت فاضية
       حد ممكن يفتكر السجل من غير تاريخ، ولو كتب تاريخ تاني لازم يتغير فعلاً. */
    if(x.at){var dd=new Date(x.at);if(!isNaN(dd.getTime()))setv('wat',dd.toISOString().slice(0,10));}
    var nl=document.getElementById('wnumline');
    if(nl){nl.hidden=false;nl.textContent='رقم الضمان '+String(x.num||'')+' — الرقم ده مبيتغيّرش بعد الطباعة.';}
    document.getElementById('wadd').textContent='احفظ التعديل';
    document.getElementById('wcancel').hidden=false;
  });});
  [].forEach.call(tb.querySelectorAll('[data-wdel]'),function(b){b.addEventListener('click',async function(){
    var x=wById(b.getAttribute('data-wdel'));if(!x)return;
    if(b.getAttribute('data-armed')!=='1'){b.setAttribute('data-armed','1');b.textContent='متأكد؟';setTimeout(function(){b.removeAttribute('data-armed');b.textContent='حذف';},6000);return;}
    var j=await api('warranty/delete',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({id:x.id})});
    if(j&&j.ok){toast('اتحذف');loadWarranty();}else toast((j&&j.error)||'مش عارف أحذف');
  });});
}
document.getElementById('wform').addEventListener('submit',async function(ev){
  ev.preventDefault();
  var e=document.getElementById('werr');e.textContent='';
  var item={
    name:document.getElementById('wname').value.trim(),
    phone:document.getElementById('wphone').value.trim(),
    plate:document.getElementById('wplate').value.trim(),
    model:document.getElementById('wmodel').value.trim(),
    pieces:document.getElementById('wpieces').value.trim(),
    year:((document.getElementById('wyear')||{}).value||'').trim(),
    vin:((document.getElementById('wvin')||{}).value||'').trim(),
    kit:((document.getElementById('wkit')||{}).value||'').trim(),
    installer:((document.getElementById('winstaller')||{}).value||'').trim()
  };
  var atEl=document.getElementById('wat');
  var atVal=atEl?atEl.value.trim():'';
  if(!item.name||!item.phone||!item.plate||!item.model){e.textContent='الاسم والتليفون واللوحة والعربية مطلوبين';return;}
  var b=document.getElementById('wadd');b.disabled=true;
  var j=await api('warranty/save',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({id:W.edit||undefined,item:item,at:atVal||undefined})});
  b.disabled=false;
  if(!j||!j.ok){e.textContent=(j&&j.error)||'مش عارف أحفظ';return;}
  var mir=j.mirror||{};
  /* الحفظ نفسه ناجح، والسجل في التخزين. أي نسخة تانية بتحصل في الخلفية،
     وفشلها مش خطأ على الشاشة بعد حفظ سليم: الراجل بيسجّل ضمان، مش بيصلّح
     سيرفر. اللي محتاجه عنده على طول هو «نزّل الشيت». */
  toast('السجل اتحفظ');
  var ml=document.getElementById('wmirror');
  if(ml){
    ml.className='muted';
    ml.textContent=mir.ok
      ? 'فيه نسخة في الريبو الخاص '+mir.repo+' — بتتحدّث مع كل حفظ وكل ٦ ساعات.'
      : 'السجل محفوظ هنا. نزّل الشيت عشان يبقى عندك نسخة على جهازك.';
  }
  document.getElementById('wform').reset();
  document.getElementById('wnumline').hidden=true;
  W.edit=null;b.textContent='أضف السجل';document.getElementById('wcancel').hidden=true;
  toast('السجل اتحفظ');
  loadWarranty();
});
document.getElementById('wcancel').addEventListener('click',function(){
  W.edit=null;document.getElementById('wform').reset();
  document.getElementById('wnumline').hidden=true;
  document.getElementById('wadd').textContent='أضف السجل';
  this.hidden=true;
});
/* البحث في السجلات: برقم الضمان أو اللوحة أو التليفون أو الاسم */
var wsq=document.getElementById('wsearch');
if(wsq)wsq.addEventListener('input',function(){paintWarranty();});

/* ---- التقييمات ---- */
var RV={agg:null,cards:[]};
async function loadReviews(){
  var j=await api('reviews');
  if(!j||!j.ok)return;
  RV.agg=Object.assign({},j.aggregate||{});
  RV.cards=(j.cards||[]).map(function(c){return Object.assign({},c);});
  document.getElementById('rvrating').value=RV.agg.rating==null?'':RV.agg.rating;
  document.getElementById('rvcount').value=RV.agg.count==null?'':RV.agg.count;
  document.getElementById('rvlisting').value=RV.agg.listing||'';
  document.getElementById('rvurl').value=RV.agg.url||'';
  document.getElementById('rvread').textContent=RV.agg.readAt?('آخر قراءة من جوجل: '+RV.agg.readAt+' — هيتحدث لوحده لما تنشر.'):'مفيش تاريخ قراءة محفوظ.';
  var st=document.getElementById('rvst');
  if(st){if(j.differs){st.textContent='فيه تعديلات مش منشورة';st.className='tstate dirty';}else{st.textContent='مفيش تعديلات';st.className='tstate';}}
  paintCards();
}
function paintCards(){
  var d=document.getElementById('rvlist');
  if(!d)return;
  d.innerHTML=RV.cards.map(function(c,i){
    return '<div class="srow" data-ci="'+i+'" style="grid-template-columns:1fr auto">'+
      '<div style="display:grid;gap:6px">'+
        '<div style="display:grid;grid-template-columns:1fr 90px 110px;gap:8px">'+
          '<input data-cf="name" value="'+h(c.name||'')+'" placeholder="الاسم">'+
          '<select data-cf="rating">'+[5,4,3,2,1].map(function(n){return '<option value="'+n+'"'+(String(c.rating)===String(n)?' selected':'')+'>'+n+' ★</option>';}).join('')+'</select>'+
          '<input data-cf="date" value="'+h(c.date||'')+'" placeholder="قبل أسبوعين">'+
        '</div>'+
        '<textarea data-cf="text" rows="2" placeholder="الكلام (سيبه فاضي لو تقييم من غير كلام)">'+h(c.text||'')+'</textarea>'+
      '</div>'+
      '<div class="sb"><button class="ghost" data-cup="'+i+'"'+(i===0?' disabled':'')+'>↑</button>'+
        '<button class="ghost" data-cdown="'+i+'"'+(i===RV.cards.length-1?' disabled':'')+'>↓</button>'+
        '<button class="ghost" data-cdel="'+i+'">حذف</button></div></div>';
  }).join('')||'<p class="muted">مفيش كروت.</p>';
  [].forEach.call(d.querySelectorAll('[data-cf]'),function(inp){
    inp.addEventListener('input',function(){
      var row=inp.closest('[data-ci]'),i=+row.getAttribute('data-ci');
      RV.cards[i][inp.getAttribute('data-cf')]=inp.value;
    });
    inp.addEventListener('change',function(){
      var row=inp.closest('[data-ci]'),i=+row.getAttribute('data-ci');
      RV.cards[i][inp.getAttribute('data-cf')]=inp.value;
    });
  });
  [].forEach.call(d.querySelectorAll('[data-cup]'),function(b){b.addEventListener('click',function(){
    var i=+b.getAttribute('data-cup');if(i<1)return;var a=RV.cards.slice();var t=a[i-1];a[i-1]=a[i];a[i]=t;RV.cards=a;paintCards();});});
  [].forEach.call(d.querySelectorAll('[data-cdown]'),function(b){b.addEventListener('click',function(){
    var i=+b.getAttribute('data-cdown');if(i>=RV.cards.length-1)return;var a=RV.cards.slice();var t=a[i+1];a[i+1]=a[i];a[i]=t;RV.cards=a;paintCards();});});
  [].forEach.call(d.querySelectorAll('[data-cdel]'),function(b){b.addEventListener('click',function(){
    if(b.dataset.armed!=='1'){b.dataset.armed='1';b.textContent='متأكد؟';setTimeout(function(){if(b.isConnected){b.dataset.armed='0';b.textContent='حذف';}},4000);return;}
    RV.cards.splice(+b.getAttribute('data-cdel'),1);paintCards();});});
}
function rvPayload(){
  return {
    aggregate:{
      rating:document.getElementById('rvrating').value,
      count:document.getElementById('rvcount').value,
      listing:document.getElementById('rvlisting').value,
      url:document.getElementById('rvurl').value,
      readAt:(RV.agg&&RV.agg.readAt)||''
    },
    cards:RV.cards.map(function(c){return {id:c.id||'',name:c.name||'',rating:c.rating,date:c.date||'',text:c.text||''};})
  };
}
document.getElementById('rvadd').addEventListener('click',function(){
  RV.cards.push({name:'',rating:5,date:'',text:''});paintCards();
});
document.getElementById('rvsave').addEventListener('click',async function(){
  var b=this,e=document.getElementById('rverr');e.textContent='';b.disabled=true;
  var j=await api('reviews/draft',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(rvPayload())});
  b.disabled=false;
  if(j&&j.ok){toast('المسودة اتحفظت');loadReviews();}else e.textContent=(j&&j.error)||'مش عارف أحفظ';
});
document.getElementById('rvreset').addEventListener('click',async function(){
  var j=await api('reviews/reset',{method:'POST',headers:{'content-type':'application/json'},body:'{}'});
  if(j&&j.ok){toast('رجعت للمنشور');loadReviews();}else toast((j&&j.error)||'مش عارف');
});
document.getElementById('rvpublish').addEventListener('click',async function(){
  var b=this,e=document.getElementById('rvpubout');b.disabled=true;
  var j=await api('reviews/publish',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(rvPayload())});
  b.disabled=false;
  e.className='pub on';
  if(!j||!j.ok){e.innerHTML='<p class="err">'+h((j&&j.error)||'النشر فشل')+'</p>';return;}
  e.innerHTML=pubOk(j,'الملفين اتكتبوا في كوميت واحد واتنشروا.','الملفين اتنشروا على الموقع.')+
    (j.commit&&j.commit.url?'<p style="margin:6px 0 0"><a href="'+h(j.commit.url)+'" target="_blank" rel="noopener">شوف الكوميت في جيتهاب ←</a></p>':'')+
    '<p class="muted" style="margin-top:8px">الموقع بيتغير بعد ما الديبلوي يخلص (حوالي دقيقة).</p>';
  loadReviews();
});

/* ---- الأكثر مبيعاً وقسم الكهربا ---- */
/* النشر بيكتب في التخزين (published:v1) عشان الموقع يتغير فورًا، وبيعمل كوميت في
   الريبو عشان التغيير يفضل. الاتنين مش زيهم: الديبلوي بيعيد تعبئة التخزين من
   الريبو وبيمسح live:v1 (شوف .github/workflows/deploy-worker.yml، خطوة
   «Seed KV from the repo»). يعني التغيير اللي ما اتسجلش في الريبو بيتشال مع أول
   ديبلوي جديد. الكلام ده لازم يوصله في وشه، مش في باراجراف ملايكد في الآخر. */
function saveWarn(msg){
  var el=document.getElementById('savewarn');
  if(!el){
    el=document.createElement('div');el.id='savewarn';
    el.style.cssText='position:fixed;inset-inline:0;top:0;z-index:99999;background:#8a1c1c;color:#fff;padding:14px 16px;font:600 15px/1.6 system-ui,sans-serif;box-shadow:0 4px 16px rgba(0,0,0,.4);display:flex;gap:12px;align-items:flex-start';
    document.body.appendChild(el);
  }
  el.innerHTML='<span style="flex:1">'+h(msg)+'</span>'+
    '<button type="button" style="background:#fff;color:#8a1c1c;border:0;border-radius:8px;padding:7px 12px;font:inherit;cursor:pointer">فهمت</button>';
  el.querySelector('button').onclick=function(){el.remove();};
}
function commitReason(err){
  var m=String(err||'');
  if(/guard-shrink/.test(m)){
    var p=m.replace(/^.*guard-shrink\s*/,'').trim();
    return 'الكوميت اترفض قبل ما يتعمل: التغيير ده كان هيشيل جزء كبير من الملف ('+p+'). ده مش تعديل عادي، فمتحفظش.';
  }
  return 'سبب فشل الكوميت: '+m;
}
function pubOk(j,repoText,liveText){
  var failed=!!(j&&j.commitError);
  if(!failed){
    return '<p class="ok">'+repoText+'</p>'+
      (j&&j.commit&&j.commit.url?'<p style="margin:6px 0 0"><a href="'+h(j.commit.url)+'" target="_blank" rel="noopener">شوف الكوميت في جيتهاب ←</a></p>':'');
  }
  saveWarn('التغيير نزل على الموقع بس مش محفوظ. أول ديبلوي جديد هيرجّعه زي ما كان — احفظه من هنا تاني أو قول لنا.');
  toast('نزل على الموقع، مش محفوظ');
  return '<p class="ok">التغيير نزل على الموقع وشغّال دلوقتي.</p>'+
    '<p class="err" style="margin:6px 0 0">بس مش محفوظ. الديبلوي بيعيد بناء الموقع من الريبو، فأول ديبلوي جديد هيرجّع الصفحة زي ما كانت والتغيير ده هيضيع.</p>'+
    '<p class="muted" style="margin:6px 0 0">'+h(commitReason(j.commitError))+'</p>'+
    '<p class="muted" style="margin:6px 0 0">سطر «تعديلات مش متسجلة» فوق في اللوحة بيوريك كام تعديل في نفس الحالة.</p>';
}
var FT={featured:[],electric:[],title:{ar:'',en:''}};
function paintKeyList(hostId,arr,attr){
  var d=document.getElementById(hostId);
  if(!d)return;
  d.innerHTML=arr.map(function(x,i){
    return '<div class="srow" data-k="'+i+'" style="grid-template-columns:1fr auto">'+
      '<div class="sn"><b>'+h(x.ar||x.key)+(x.known?'':' <span class="badge">مش في الكتالوج</span>')+'</b><span dir="ltr">'+h(x.key)+'</span></div>'+
      '<div class="sb"><button class="ghost" data-'+attr+'up="'+i+'"'+(i===0?' disabled':'')+'>↑</button>'+
      '<button class="ghost" data-'+attr+'down="'+i+'"'+(i===arr.length-1?' disabled':'')+'>↓</button>'+
      '<button class="ghost" data-'+attr+'del="'+i+'">شيل</button></div></div>';
  }).join('')||'<p class="muted">فاضي.</p>';
  [].forEach.call(d.querySelectorAll('[data-'+attr+'up]'),function(b){b.addEventListener('click',function(){
    var i=+b.getAttribute('data-'+attr+'up');if(i<1)return;var a=arr.slice();var t=a[i-1];a[i-1]=a[i];a[i]=t;arr.splice(0,arr.length);Array.prototype.push.apply(arr,a);paintFeatured();});});
  [].forEach.call(d.querySelectorAll('[data-'+attr+'down]'),function(b){b.addEventListener('click',function(){
    var i=+b.getAttribute('data-'+attr+'down');if(i>=arr.length-1)return;var a=arr.slice();var t=a[i+1];a[i+1]=a[i];a[i]=t;arr.splice(0,arr.length);Array.prototype.push.apply(arr,a);paintFeatured();});});
  [].forEach.call(d.querySelectorAll('[data-'+attr+'del]'),function(b){b.addEventListener('click',function(){
    arr.splice(+b.getAttribute('data-'+attr+'del'),1);paintFeatured();});});
}
function paintFeatured(){
  paintKeyList('ftlist',FT.featured,'ft');
  paintKeyList('evlist',FT.electric,'ev');
  var c=document.getElementById('evcount');
  if(c)c.textContent=FT.electric.length+' عربية';
}
async function loadFeatured(){
  var j=await api('featured');
  if(!j||!j.ok)return;
  FT.featured=(j.featured||[]).map(function(x){return Object.assign({},x);});
  FT.electric=(j.electric||[]).map(function(x){return Object.assign({},x);});
  FT.title=Object.assign({ar:'',en:''},j.title||{});
  document.getElementById('ftar').value=FT.title.ar||'';
  document.getElementById('ften').value=FT.title.en||'';
  var st=document.getElementById('ftst');
  if(st){if(j.differs){st.textContent='فيه تعديلات مش منشورة';st.className='tstate dirty';}else{st.textContent='مفيش تعديلات';st.className='tstate';}}
  paintFeatured();
}
async function ftSearch(q,hostId,onPick){
  var host=document.getElementById(hostId);
  if(!host)return;
  if(!q){host.innerHTML='';return;}
  var j=await api('cars/rows?q='+encodeURIComponent(q));
  if(!j||!j.ok)return;
  host.innerHTML=(j.rows||[]).slice(0,8).map(function(r,i){
    return '<button type="button" class="ghost" data-ftpick="'+i+'" style="width:100%;text-align:start">'+h(r.ar||r.name)+' <span class="muted" dir="ltr" style="font-size:11px">'+h(r.brandId+'/'+r.id)+'</span></button>';
  }).join('')||'<p class="muted">مفيش نتائج.</p>';
  var rows=j.rows||[];
  [].forEach.call(host.querySelectorAll('[data-ftpick]'),function(b){
    b.addEventListener('click',function(){
      var r=rows[+b.getAttribute('data-ftpick')];
      onPick({key:r.brandId+'/'+r.id,ar:r.ar||r.name,known:true});
      host.innerHTML='';
    });
  });
}
document.getElementById('ftq').addEventListener('input',function(){
  var v=this.value.trim();
  ftSearch(v,'ftres',function(x){FT.featured.push(x);document.getElementById('ftq').value='';paintFeatured();});
});
document.getElementById('evq').addEventListener('input',function(){
  var v=this.value.trim();
  ftSearch(v,'evres',function(x){FT.electric.push(x);document.getElementById('evq').value='';paintFeatured();});
});
function ftPayload(){
  return {
    featured:FT.featured.map(function(x){return x.key;}),
    electric:FT.electric.map(function(x){return x.key;}),
    title:{ar:document.getElementById('ftar').value,en:document.getElementById('ften').value}
  };
}
document.getElementById('ftsave').addEventListener('click',async function(){
  var b=this,e=document.getElementById('fterr');e.textContent='';b.disabled=true;
  var j=await api('featured/draft',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(ftPayload())});
  b.disabled=false;
  if(j&&j.ok){toast('المسودة اتحفظت');loadFeatured();}else e.textContent=(j&&j.error)||'مش عارف أحفظ';
});
document.getElementById('ftreset').addEventListener('click',async function(){
  var j=await api('featured/reset',{method:'POST',headers:{'content-type':'application/json'},body:'{}'});
  if(j&&j.ok){toast('رجعت للمنشور');loadFeatured();}else toast((j&&j.error)||'مش عارف');
});
document.getElementById('ftpublish').addEventListener('click',async function(){
  var b=this,e=document.getElementById('ftpubout');b.disabled=true;
  var j=await api('featured/publish',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(ftPayload())});
  b.disabled=false;
  e.className='pub on';
  if(!j||!j.ok){e.innerHTML='<p class="err">'+h((j&&j.error)||'النشر فشل')+'</p>';return;}
  e.innerHTML=pubOk(j,'الشريط وقسم الكهربا اتحفظوا في الريبو واتنشروا.','الشريط وقسم الكهربا اتنشروا على الموقع.')+
    (j.commit&&j.commit.url?'<p style="margin:6px 0 0"><a href="'+h(j.commit.url)+'" target="_blank" rel="noopener">شوف الكوميت في جيتهاب ←</a></p>':'')+
    '<p class="muted" style="margin-top:8px">الموقع بيتغير بعد ما الديبلوي يخلص (حوالي دقيقة).</p>';
  loadFeatured();
});

/* ---- أقسام الرئيسية ---- */
var HOME={sections:{},shipped:{}};
async function loadHome(){
  var j=await api('home');
  if(!j||!j.ok)return;
  HOME=j;
  var cur=(j.sections&&j.sections.material&&j.sections.material.fields)||null;
  var base=(j.shipped&&j.shipped.material&&j.shipped.material.fields)||{};
  var f=cur||base;
  document.getElementById('hmh2').value=(f.h2&&f.h2.ar)||'';
  document.getElementById('hmh2en').value=(f.h2&&f.h2.en)||'';
  document.getElementById('hmp').value=(f.p&&f.p.ar)||'';
  document.getElementById('hmpen').value=(f.p&&f.p.en)||'';
  document.getElementById('hmmore').value=(f.more&&f.more.ar)||'';
  var st=document.getElementById('hmst');
  if(st){st.textContent=(j.sections&&j.sections.material)?'فيه تعديل منشور':'زي الملف';st.className='tstate'+((j.sections&&j.sections.material)?' dirty':'');}
  loadHomeHealth();
}
async function loadHomeHealth(){
  var host=document.getElementById('hmhealth');
  if(!host)return;
  var j=await api('home/health');
  if(!j||!j.ok){host.innerHTML='<p class="muted">مش عارف أقرا السجل.</p>';return;}
  var ev=(j.fallbacks||[]).slice(0,8);
  if(!ev.length){host.innerHTML='<p class="muted">مفيش حاجة مسجلة.</p>';return;}
  host.innerHTML=ev.map(function(e){
    return '<div class="srow" style="grid-template-columns:1fr"><div class="sn"><b>'+h(e.at||'')+'</b><span>'+h(e.reason||'')+'</span><span class="muted">اتخدم: '+(e.served==='last-good'?'آخر نسخة ناجحة':'ملف الصفحة')+'</span></div></div>';
  }).join('');
}
document.getElementById('hmreload').addEventListener('click',function(){loadHome();});
document.getElementById('hmpublish').addEventListener('click',async function(){
  var b=this,e=document.getElementById('hmerr'),out=document.getElementById('hmpubout');
  e.textContent='';out.innerHTML='';b.disabled=true;
  var payload={sections:{material:{kind:'material',order:1,visible:true,fields:{
    h2:{ar:document.getElementById('hmh2').value,en:document.getElementById('hmh2en').value},
    p:{ar:document.getElementById('hmp').value,en:document.getElementById('hmpen').value},
    more:{ar:document.getElementById('hmmore').value,en:document.getElementById('hmmore').value}
  }}}};
  var j=await api('home/publish',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(payload)});
  b.disabled=false;
  if(!j||!j.ok){e.textContent=(j&&j.error)||'النشر فشل';return;}
  out.innerHTML=pubOk(j,'القسم اتحفظ في الريبو واتنشر.','القسم اتنشر على الموقع.')+'<p class="muted" style="margin-top:8px">الصفحة بتتغير على طول، مفيش ديبلوي مستني.</p>';
  loadHome();
});

/* ---- الصلاحيات ---- */
function myPerms(){return (S.state&&S.state.me&&S.state.me.perms)||[];}
function isOwner(){return myPerms().indexOf('*')>-1;}
function has(p){return isOwner()||myPerms().indexOf(p)>-1;}
function permLabel(id){
  var list=(S.state&&S.state.perms)||[];
  for(var i=0;i<list.length;i++)if(list[i].id===id)return list[i].ar;
  return id;
}
var AREA_LABEL={index:'فهرس الموقع',cars:'العربيات',pieces:'قطع الكيت',photos:'صور الداخلية',featured:'الأكثر مبيعاً',reviews:'التقييمات',home:'أقسام الرئيسية',theme:'ألوان الموقع',fonts:'الخطوط',faq:'الأسئلة الشائعة',brands:'الماركات',slider:'السلايدر',gallery:'سابقة الأعمال',views:'العدّاد',numbers:'الأرقام',banners:'البانرات',sections:'الأقسام',account:'حسابي',team:'الفريق'};

/* صفحة الأرقام: نداء واحد بيجيب كل حاجة، وكل رقم بيتحط في مكانه. */
var NUMBERS_LOADED=false;
async function loadNumbers(){
  if(NUMBERS_LOADED)return;
  NUMBERS_LOADED=true;
  var set=function(id,v){var e=document.getElementById(id);if(e)e.textContent=v;};
  var j;
  try{j=await api('numbers');}catch(e){j=null;}
  if(!j||!j.ok){
    set('nnote','مش قادر أقرا الأرقام دلوقتي. جرّب تحديث الصفحة.');
    ['n7','n30','nm','nw'].forEach(function(id){set(id,'—');});
    return;
  }
  if(j.views){
    set('n7',j.views.week.opens);
    set('n30',j.views.month.opens);
    set('n7d','على '+j.views.week.days+' يوم فيه بيانات');
    set('n30d','على '+j.views.month.days+' يوم فيه بيانات');
  }else{
    set('n7','—');set('n30','—');
    set('n7d',j.viewsError||'العدّاد مش متاح');
  }
  set('nm',j.models.catalogue);
  set('nmb',(typeof j.models.plated==='number'?'منهم '+j.models.plated+' عليهم رسمة':'')+(j.models.panel?' · '+j.models.panel+' من اللوحة':''));
  set('nw',(typeof j.warranty==='number'?j.warranty:'—'));
  set('nnote','مرات النشر من اللوحة: '+(j.publish&&typeof j.publish.count==='number'?j.publish.count:'—')+' · النهاردة '+j.day);
}


/* ---------- البانرات ---------- */
var B={items:[],positions:[],pages:[],allOff:false,edit:null,file:null,crop:{x:50,y:50}};
async function loadBanners(){
  var j;try{j=await api('banners');}catch(e){j=null;}
  if(!j||!j.ok){var st=document.getElementById('ballstate');if(st)st.textContent='مش قادر أقرا البانرات دلوقتي';return;}
  B.items=j.items||[];B.positions=j.positions||[];B.pages=j.pages||[];B.allOff=!!j.allOff;
  var pos=document.getElementById('bpos');
  if(pos&&!pos.options.length)pos.innerHTML=B.positions.map(function(p){return '<option value="'+h(p.id)+'">'+h(p.ar)+'</option>';}).join('');
  var pg=document.getElementById('bpage');
  if(pg&&!pg.options.length)pg.innerHTML=B.pages.map(function(p){return '<option value="'+h(p[0])+'">'+h(p[1])+'</option>';}).join('');
  var box=document.getElementById('bpages');
  if(box)box.innerHTML=B.pages.map(function(p){
    return '<label style="display:flex;gap:8px;align-items:center;padding:6px 0"><input type="checkbox" data-bpage="'+h(p[0])+'" style="width:auto"> '+h(p[1])+'</label>';
  }).join('');
  paintBanners();
}
function paintBanners(){
  var st=document.getElementById('ballstate');
  if(st)st.textContent=B.allOff?'كل البانرات مقفولة دلوقتي - مفيش حاجة بتظهر على الموقع':'البانرات شغالة حسب كل بانر';
  var l=document.getElementById('blist');if(!l)return;
  if(!B.items.length){l.innerHTML='<p class="muted">مفيش بانرات لسه.</p>';return;}
  var posAr={};(B.positions||[]).forEach(function(p){posAr[p.id]=p.ar;});
  var pageAr={};(B.pages||[]).forEach(function(p){pageAr[p[0]]=p[1];});
  l.innerHTML=B.items.map(function(b,i){
    var sc=b.scope||{type:'all'};
    var scTxt=sc.type==='all'?'كل الصفحات':sc.type==='one'?('صفحة: '+(pageAr[sc.page]||sc.page)):('صفحات: '+((sc.pages||[]).map(function(x){return pageAr[x]||x;}).join('، ')));
    return '<div class="srow" style="display:flex;gap:10px;align-items:center;justify-content:space-between;flex-wrap:wrap;padding:10px 0;border-bottom:1px solid var(--line2)">'+
      '<div style="display:flex;gap:10px;align-items:center;min-width:0">'+
      '<img src="/assets/img/banners/'+h(b.file)+'" alt="" style="width:64px;height:40px;object-fit:cover;border-radius:6px">'+
      '<div style="min-width:0"><b style="display:block">'+h(b.title||b.file)+'</b>'+
      '<span class="muted" style="font-size:12px">'+h(posAr[b.pos]||b.pos)+' · '+h(scTxt)+' · '+(b.on?'شغّال':'مقفول')+'</span></div></div>'+
      '<div style="display:flex;gap:6px;flex-wrap:wrap">'+
      '<button class="ghost" data-btoggle="'+i+'" type="button">'+(b.on?'اقفله':'شغّله')+'</button>'+
      '<button class="ghost" data-bedit="'+i+'" type="button">تعديل</button>'+
      '<button class="ghost" data-bdel="'+i+'" type="button">حذف</button></div></div>';
  }).join('');
  [].forEach.call(l.querySelectorAll('[data-btoggle]'),function(b){b.addEventListener('click',async function(){
    var it=Object.assign({},B.items[+b.getAttribute('data-btoggle')]);it.on=!it.on;
    await api('banners/save',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({item:it})});
    loadBanners();
  });});
  [].forEach.call(l.querySelectorAll('[data-bedit]'),function(b){b.addEventListener('click',function(){
    var it=B.items[+b.getAttribute('data-bedit')];if(!it)return;
    B.edit=it;document.getElementById('bpos').value=it.pos;
    document.getElementById('blink').value=it.link||'';
    document.getElementById('btitle').value=it.title||'';
    var sc=it.scope||{type:'all'};document.getElementById('bscope').value=sc.type;
    document.getElementById('bonepage').hidden=sc.type!=='one';
    document.getElementById('bsomepages').hidden=sc.type!=='some';
    if(sc.type==='one')document.getElementById('bpage').value=sc.page||'';
    if(sc.type==='some')[].forEach.call(document.querySelectorAll('[data-bpage]'),function(c){c.checked=(sc.pages||[]).indexOf(c.getAttribute('data-bpage'))>-1;});
    B.file=it.file;B.crop=it.crop||{x:50,y:50};
    var im=document.getElementById('bcropimg');im.src='/assets/img/banners/'+it.file;
    document.getElementById('bcrop').hidden=false;
    document.getElementById('bcropdot').style.left=B.crop.x+'%';
    document.getElementById('bcropdot').style.top=B.crop.y+'%';
    document.getElementById('bcancel').hidden=false;
    document.getElementById('bpos').scrollIntoView({block:'center'});
  });});
  [].forEach.call(l.querySelectorAll('[data-bdel]'),function(b){b.addEventListener('click',async function(){
    if(b.dataset.armed!=='1'){b.dataset.armed='1';b.textContent='متأكد؟';setTimeout(function(){if(b.isConnected){b.dataset.armed='0';b.textContent='حذف';}},4000);return;}
    await api('banners/delete',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({id:B.items[+b.getAttribute('data-bdel')].id})});
    loadBanners();
  });});
}
document.getElementById('bscope').addEventListener('change',function(){
  document.getElementById('bonepage').hidden=this.value!=='one';
  document.getElementById('bsomepages').hidden=this.value!=='some';
});
document.getElementById('bdrop').addEventListener('click',function(){document.getElementById('bfile').click();});
document.getElementById('bfile').addEventListener('change',async function(){
  var f=this.files&&this.files[0];if(!f)return;
  var isVid=/^video\//.test(f.type||'');
  var busy=document.getElementById('bbusy');busy.textContent=isVid?'برفع الفيديو…':'برفع الصورة…';
  var r,j;
  try{r=await fetch('/api/admin/upload?dest=banner',{method:'POST',headers:{'x-inshield':'1','content-type':f.type||'image/png'},body:f});j=await r.json();}catch(e){j=null;}
  busy.textContent='';
  if(!j||!j.ok){document.getElementById('berr').textContent=(j&&j.error)||'الرفع فشل';return;}
  B.file=j.file;B.isVideo=isVid;
  var vp=document.getElementById('bvidprev'),cr=document.getElementById('bcrop');
  if(isVid){cr.hidden=true;if(vp){vp.hidden=false;vp.src=j.url;}}
  else{if(vp){vp.hidden=true;vp.removeAttribute('src');}document.getElementById('bcropimg').src=j.url;cr.hidden=false;}
  document.getElementById('berr').textContent='';
});
document.getElementById('bposterfile').addEventListener('change',async function(){
  var f=this.files&&this.files[0];if(!f)return;
  var busy=document.getElementById('bbusy');busy.textContent='برفع صورة الغلاف…';
  var r,j;
  try{r=await fetch('/api/admin/upload?dest=banner',{method:'POST',headers:{'x-inshield':'1','content-type':f.type||'image/png'},body:f});j=await r.json();}catch(e){j=null;}
  busy.textContent='';
  if(!j||!j.ok){document.getElementById('berr').textContent=(j&&j.error)||'رفع الغلاف فشل';return;}
  B.poster=j.file;
  var vp=document.getElementById('bvidprev');if(vp)vp.poster=j.url;
  document.getElementById('berr').textContent='';
});
document.getElementById('bcrop').addEventListener('click',function(ev){
  var r=this.getBoundingClientRect();
  var x=Math.max(0,Math.min(100,Math.round((ev.clientX-r.left)/r.width*100)));
  var y=Math.max(0,Math.min(100,Math.round((ev.clientY-r.top)/r.height*100)));
  B.crop={x:x,y:y};
  document.getElementById('bcropdot').style.left=x+'%';
  document.getElementById('bcropdot').style.top=y+'%';
});
document.getElementById('bcancel').addEventListener('click',function(){
  B.edit=null;B.file=null;B.crop={x:50,y:50};
  document.getElementById('blink').value='';document.getElementById('btitle').value='';
  B.poster=null;B.isVideo=false;
  document.getElementById('bcrop').hidden=true;document.getElementById('bfile').value='';
  var vp0=document.getElementById('bvidprev');if(vp0){vp0.hidden=true;vp0.removeAttribute('src');vp0.removeAttribute('poster');}
  var pf0=document.getElementById('bposterfile');if(pf0)pf0.value='';
  this.hidden=true;document.getElementById('berr').textContent='';
});
document.getElementById('bsave').addEventListener('click',async function(){
  var err=document.getElementById('berr'),busy=document.getElementById('bbusy');
  err.textContent='';
  if(!B.file){err.textContent='ارفع صورة البانر الأول.';return;}
  var sc={type:document.getElementById('bscope').value};
  if(sc.type==='one')sc.page=document.getElementById('bpage').value;
  if(sc.type==='some')sc.pages=[].slice.call(document.querySelectorAll('[data-bpage]')).filter(function(c){return c.checked;}).map(function(c){return c.getAttribute('data-bpage');});
  var item={id:B.edit?B.edit.id:undefined,title:document.getElementById('btitle').value.trim(),
    file:B.file,poster:B.poster||'',link:document.getElementById('blink').value.trim(),
    pos:document.getElementById('bpos').value,scope:sc,on:B.edit?!!B.edit.on:true,crop:B.crop};
  busy.textContent='بحفظ…';
  var j;try{j=await api('banners/save',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({item:item})});}catch(e){j=null;}
  busy.textContent='';
  if(!j||!j.ok){err.textContent=(j&&j.error)||'الحفظ فشل';return;}
  toast(B.edit?'البانر اتحدّث':'البانر اتضاف — شغّله من القايمة لو مش شغّال');
  document.getElementById('bcancel').click();
  loadBanners();
});
document.getElementById('balloff').addEventListener('click',async function(){
  var j;try{j=await api('banners/off',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({allOff:!B.allOff})});}catch(e){j=null;}
  if(j&&j.ok)loadBanners();
});


/* ---------- الأقسام ---------- */
var SE={items:[],edit:null,imgs:[]};
/* الكتالوج: كل موديل في شاشة واحدة، بحث محلي فوري، سعر وحالة على الصف. */
var CX={rows:[],cap:200};
async function loadCatalogue(){
  var tb=document.getElementById('cxtb');if(!tb)return;
  var j;try{j=await api('catalogue');}catch(e){j=null;}
  if(!j||!j.ok){tb.innerHTML='<tr><td colspan="6" class="muted">'+h((j&&j.error)||'مش عارف أقرا الكتالوج')+'</td></tr>';return;}
  CX.rows=j.rows||[];
  paintCatalogue();
}
function paintCatalogue(){
  var tb=document.getElementById('cxtb');if(!tb)return;
  var q=String((document.getElementById('cxq')||{}).value||'').trim().toLowerCase();
  var all=CX.rows.filter(function(r){
    if(!q)return true;
    return (r.id+' '+r.name+' '+r.ar+' '+r.brand+' '+r.brandAr+' '+r.years).toLowerCase().indexOf(q)>-1;
  });
  var hid=CX.rows.filter(function(r){return r.hidden;}).length;
  var cnt=document.getElementById('cxcount');if(cnt)cnt.textContent=all.length+' من '+CX.rows.length;
  var note=document.getElementById('cxnote');
  if(note)note.textContent=(hid?hid+' موديل مخفي · ':'')+(all.length>CX.cap?'بيبان أول '+CX.cap+' - ضيّق البحث':'كل النتايج بتبان');
  var rows=all.slice(0,CX.cap);
  if(!rows.length){tb.innerHTML='<tr><td colspan="6" class="muted">مفيش نتايج.</td></tr>';return;}
  tb.innerHTML=rows.map(function(r,i){
    return '<tr'+(r.hidden?' style="opacity:.55"':'')+'><td>'+h(r.brandAr||r.brand)+'</td><td><b>'+h(r.name)+'</b>'+
      '<div class="muted" dir="ltr" style="font-size:11px">'+h(r.id)+'</div></td>'+
      '<td dir="ltr">'+h(r.years||'—')+'</td><td>'+(r.plate?'✓':'<span class="muted">اسألنا</span>')+'</td>'+
      '<td>'+priceCell(r.handle||r.id)+'</td>'+
      '<td style="white-space:nowrap">'+(r.hidden?'<span class="muted">مخفي</span> ':'')+
      '<button class="ghost" data-cxhide="'+i+'" type="button">'+(r.hidden?'رجّعه':'اخفيه')+'</button></td></tr>';
  }).join('');
  [].forEach.call(tb.querySelectorAll('input[data-price]'),function(inp){
    inp.addEventListener('change',function(){savePrice(inp.getAttribute('data-price'),inp.value);});
  });
  [].forEach.call(tb.querySelectorAll('input[data-priceshow]'),function(cb){
    cb.addEventListener('change',function(){var hh=cb.getAttribute('data-priceshow');savePrice(hh,(PR[hh]||{}).v||'',cb.checked);});
  });
  [].forEach.call(tb.querySelectorAll('[data-cxhide]'),function(b){b.addEventListener('click',async function(){
    var r=rows[+b.getAttribute('data-cxhide')];if(!r)return;
    b.disabled=true;
    var j;try{j=await api('catalogue/hide',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({id:r.id,hidden:!r.hidden})});}catch(e){j=null;}
    b.disabled=false;
    if(!j||!j.ok){toast((j&&j.error)||'مش عارف أغيّر حالة الموديل');return;}
    r.hidden=!!j.hidden;
    toast(r.hidden?'اتشال من الكتالوج':'رجع للكتالوج');
    paintCatalogue();
  });});
}
document.getElementById('cxq').addEventListener('input',paintCatalogue);
document.getElementById('cxadd').addEventListener('click',function(){
  var f=document.getElementById('add');if(f){showArea('cars');f.scrollIntoView({block:'center'});var b=document.getElementById('brand');if(b)b.focus();}
});

/* فهرس الموقع: قايمة واحدة لكل قسم، والصف بيفتح شاشة تعديله. */
var IX={rows:[]};
async function loadIndex(){
  var tb=document.getElementById('ixtb');if(!tb)return;
  var j;try{j=await api('index');}catch(e){j=null;}
  if(!j||!j.ok){tb.innerHTML='<tr><td colspan="4" class="muted">'+h((j&&j.error)||'مش عارف أقرا الفهرس')+'</td></tr>';return;}
  IX.rows=j.rows||[];
  tb.innerHTML=IX.rows.map(function(r,i){
    var act=r.go?'<button class="ghost" data-ixgo="'+i+'" type="button">'+h(r.edit||AREA_LABEL[r.go]||'افتح')+'</button>':'<span class="muted">مفيش شاشة تعديل</span>';
    return '<tr><td><b>'+h(r.name)+'</b></td><td dir="ltr">'+h(r.path)+'</td><td>'+h(r.state||'')+'</td><td>'+act+'</td></tr>';
  }).join('');
  var c=document.getElementById('ixcount');if(c)c.textContent=IX.rows.length+' قسم';
  [].forEach.call(tb.querySelectorAll('[data-ixgo]'),function(b){b.addEventListener('click',function(){
    var r=IX.rows[+b.getAttribute('data-ixgo')];if(!r||!r.go)return;
    showArea(r.go);window.scrollTo(0,0);
    if(r.slug)openSectionBySlug(r.slug);
  });});
}
async function openSectionBySlug(slug){
  if(!SE.items.length)await loadSections();
  var i=-1;for(var k=0;k<SE.items.length;k++)if(SE.items[k].slug===slug)i=k;
  if(i<0){toast('القسم مش موجود في القايمة');return;}
  var b=document.querySelector('#selist [data-seedit="'+i+'"]');
  if(b)b.click();
}
async function loadSections(){
  var j;try{j=await api('sections');}catch(e){j=null;}
  if(!j||!j.ok)return;
  SE.items=(j.items||[]).slice().sort(function(a,b){return (a.order||0)-(b.order||0);});
  paintSections();
}
function paintSections(){
  var l=document.getElementById('selist');if(!l)return;
  if(!SE.items.length){l.innerHTML='<p class="muted">مفيش أقسام لسه. أول قسم بتضيفه هو اللي هيفتح الباب.</p>';return;}
  l.innerHTML=SE.items.map(function(x,i){
    var has=!!((x.body&&(String(x.body.textAr||'').trim()||(x.body.images||[]).length)));
    var st=x.on?(has?'شغّال':'مقفول - مفيهوش محتوى'):'مقفول';
    return '<div class="srow" style="display:flex;gap:10px;align-items:center;justify-content:space-between;flex-wrap:wrap;padding:10px 0;border-bottom:1px solid var(--line2)">'+
      '<div style="min-width:0"><b style="display:block">'+h(x.titleAr||x.slug)+'</b>'+
      '<span class="muted" style="font-size:12px" dir="ltr">/'+h(x.slug)+'</span> <span class="muted" style="font-size:12px"> · ترتيب '+h(String(x.order||''))+' · '+h(st)+'</span></div>'+
      '<div style="display:flex;gap:6px;flex-wrap:wrap">'+
      '<button class="ghost" data-semove="'+i+'" data-dir="-1" type="button">↑</button>'+
      '<button class="ghost" data-semove="'+i+'" data-dir="1" type="button">↓</button>'+
      '<button class="ghost" data-setoggle="'+i+'" type="button">'+(x.on?'اقفله':'شغّله')+'</button>'+
      '<button class="ghost" data-seedit="'+i+'" type="button">تعديل</button>'+
      '<button class="ghost" data-sedel="'+i+'" type="button">حذف</button></div></div>';
  }).join('');
  [].forEach.call(l.querySelectorAll('[data-seedit]'),function(b){b.addEventListener('click',function(){
    var x=SE.items[+b.getAttribute('data-seedit')];if(!x)return;
    SE.edit=x;SE.imgs=((x.body&&x.body.images)||[]).slice();
    SEI=(x.items||[]).map(function(v){return Object.assign({},v);});
    document.getElementById('seprice').value=x.price||'';
    document.getElementById('seshowprice').checked=x.showPrice!==false;
    paintSeItems();
    document.getElementById('setitle').textContent='تعديل: '+(x.titleAr||x.slug);
    document.getElementById('seta').value=x.titleAr||'';
    document.getElementById('sete').value=x.titleEn||'';
    document.getElementById('seslug').value=x.slug||'';
    document.getElementById('seorder').value=x.order||1;
    document.getElementById('setxta').value=(x.body&&x.body.textAr)||'';
    document.getElementById('setxte').value=(x.body&&x.body.textEn)||'';
    document.getElementById('seon').checked=!!x.on;
    document.getElementById('sewa').checked=x.wa!==false;
    paintSeImgs();
    document.getElementById('secancel').hidden=false;
    document.getElementById('setitle').scrollIntoView({block:'center'});
  });});
  [].forEach.call(l.querySelectorAll('[data-setoggle]'),function(b){b.addEventListener('click',async function(){
    var x=SE.items[+b.getAttribute('data-setoggle')];
    var item=Object.assign({},x);item.on=!x.on;
    var j;try{j=await api('sections/save',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({item:item})});}catch(e){j=null;}
    if(!j||!j.ok){toast((j&&j.error)||'مش عارف أغيّر حالة القسم');return;}
    loadSections();
  });});
  [].forEach.call(l.querySelectorAll('[data-sedel]'),function(b){b.addEventListener('click',async function(){
    if(b.dataset.armed!=='1'){b.dataset.armed='1';b.textContent='متأكد؟';setTimeout(function(){if(b.isConnected){b.dataset.armed='0';b.textContent='حذف';}},4000);return;}
    var x=SE.items[+b.getAttribute('data-sedel')];
    await api('sections/delete',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({id:x.id})});
    loadSections();
  });});
  [].forEach.call(l.querySelectorAll('[data-semove]'),function(b){b.addEventListener('click',async function(){
    var i=+b.getAttribute('data-semove'),dir=+b.getAttribute('data-dir');
    var j=i+dir;if(j<0||j>=SE.items.length)return;
    var a=SE.items.slice();var t=a[i];a[i]=a[j];a[j]=t;
    await api('sections/order',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({ids:a.map(function(x){return x.id;})})});
    loadSections();
  });});
}

/* عناصر القسم: كل عنصر عنوان + سطر + صورة + سعر اختياري. مفيش ماركة ولا موديل
   ولا سنة - دي حاجات مش عربيات. */
var SEI=[];
function paintSeItems(){
  var l=document.getElementById('seitems');if(!l)return;
  if(!SEI.length){l.innerHTML='<p class="muted">مفيش عناصر. القسم ممكن يبقى نص وصور بس.</p>';return;}
  l.innerHTML=SEI.map(function(it,i){
    return '<div style="border:1px solid var(--line2);border-radius:10px;padding:10px;margin:8px 0">'+
      '<div class="row g2"><div><label>العنوان</label><input data-sei="'+i+'" data-f="titleAr" maxlength="120" value="'+h(it.titleAr||'')+'"></div>'+
      '<div><label>السطر</label><input data-sei="'+i+'" data-f="lineAr" maxlength="300" value="'+h(it.lineAr||'')+'"></div></div>'+
      '<div class="row g2" style="margin-top:6px"><div><label>سعر العنصر (اختياري)</label><input data-sei="'+i+'" data-f="price" maxlength="60" value="'+h(it.price||'')+'">'+
      '<label style="display:flex;gap:8px;align-items:center;margin-top:6px"><input type="checkbox" data-sei="'+i+'" data-f="showPrice" '+(it.showPrice!==false?'checked':'')+' style="width:auto"> اعرض سعر العنصر</label></div>'+
      '<div><label>صورة العنصر</label><div class="drop2" data-seiimg="'+i+'">'+(it.image?'<img src="/assets/img/banners/'+h(it.image)+'" alt="">':'دوس واختار صورة')+'</div></div></div>'+
      '<p class="muted" style="margin:6px 0 0;font-size:12px">صفحة العنصر: /'+(document.getElementById('seslug')&&document.getElementById('seslug').value||'…')+'/'+(it.slug||'…')+'</p>'+
      '<button class="ghost" data-seidel="'+i+'" type="button" style="margin-top:8px">شيل العنصر</button></div>';
  }).join('');
  [].forEach.call(l.querySelectorAll('[data-sei]'),function(inp){
    var h2=function(){
      var i=+inp.getAttribute('data-sei'),f=inp.getAttribute('data-f');
      SEI[i][f]=(inp.type==='checkbox')?inp.checked:inp.value;
    };
    inp.addEventListener('input',h2);inp.addEventListener('change',h2);});
  [].forEach.call(l.querySelectorAll('[data-seidel]'),function(b){b.addEventListener('click',function(){
    SEI.splice(+b.getAttribute('data-seidel'),1);paintSeItems();});});
  [].forEach.call(l.querySelectorAll('[data-seiimg]'),function(b){b.addEventListener('click',function(){
    var i=+b.getAttribute('data-seiimg');
    var f=document.createElement('input');f.type='file';f.accept='image/*';
    f.addEventListener('change',async function(){
      var file=f.files&&f.files[0];if(!file)return;
      var busy=document.getElementById('sebusy');busy.textContent='برفع صورة العنصر…';
      var r,j;try{r=await fetch('/api/admin/upload?dest=banner',{method:'POST',headers:{'x-inshield':'1','content-type':file.type||'image/png'},body:file});j=await r.json();}catch(e){j=null;}
      busy.textContent='';
      if(!j||!j.ok){document.getElementById('seerr').textContent=(j&&j.error)||'الرفع فشل';return;}
      SEI[i].image=j.file;paintSeItems();
    });
    f.click();
  });});
}
document.getElementById('seadditem').addEventListener('click',function(){
  SEI.push({titleAr:'',lineAr:'',price:'',image:''});paintSeItems();
});

function paintSeImgs(){
  var l=document.getElementById('seimgs');if(!l)return;
  l.innerHTML=SE.imgs.map(function(f,i){
    return '<div style="display:flex;gap:8px;align-items:center;padding:6px 0"><img src="/assets/img/banners/'+h(f)+'" alt="" style="width:72px;height:44px;object-fit:cover;border-radius:6px">'+
      '<button class="ghost" data-seimgdel="'+i+'" type="button">شيل</button></div>';
  }).join('')||'<p class="muted">مفيش صور.</p>';
  [].forEach.call(l.querySelectorAll('[data-seimgdel]'),function(b){b.addEventListener('click',function(){
    SE.imgs.splice(+b.getAttribute('data-seimgdel'),1);paintSeImgs();});});
}
document.getElementById('sedrop').addEventListener('click',function(){document.getElementById('sefile').click();});
document.getElementById('sefile').addEventListener('change',async function(){
  var f=this.files&&this.files[0];if(!f)return;
  var busy=document.getElementById('sebusy');busy.textContent='برفع الصورة…';
  var r,j;
  try{r=await fetch('/api/admin/upload?dest=banner',{method:'POST',headers:{'x-inshield':'1','content-type':f.type||'image/png'},body:f});j=await r.json();}catch(e){j=null;}
  busy.textContent='';
  if(!j||!j.ok){document.getElementById('seerr').textContent=(j&&j.error)||'الرفع فشل';return;}
  SE.imgs.push(j.file);paintSeImgs();
  document.getElementById('seerr').textContent='';
});
document.getElementById('secancel').addEventListener('click',function(){
  SE.edit=null;SE.imgs=[];SEI=[];paintSeItems();
  document.getElementById('seprice').value='';
  document.getElementById('seshowprice').checked=true;
  ['seta','sete','seslug','seorder','setxta','setxte'].forEach(function(id){document.getElementById(id).value='';});
  document.getElementById('seon').checked=false;
  document.getElementById('sewa').checked=true;
  document.getElementById('setitle').textContent='قسم جديد';
  this.hidden=true;paintSeImgs();
  document.getElementById('seerr').textContent='';
});
document.getElementById('sesave').addEventListener('click',async function(){
  var err=document.getElementById('seerr'),busy=document.getElementById('sebusy');
  err.textContent='';
  var item={
    id:SE.edit?SE.edit.id:undefined,
    titleAr:document.getElementById('seta').value.trim(),
    titleEn:document.getElementById('sete').value.trim(),
    slug:document.getElementById('seslug').value.trim(),
    order:Number(document.getElementById('seorder').value)||undefined,
    on:document.getElementById('seon').checked,
    wa:document.getElementById('sewa').checked,
    price:document.getElementById('seprice').value.trim(),
    showPrice:document.getElementById('seshowprice').checked,
    items:SEI.slice(),
    body:{textAr:document.getElementById('setxta').value,textEn:document.getElementById('setxte').value,images:SE.imgs.slice()}
  };
  busy.textContent='بحفظ…';
  var j;try{j=await api('sections/save',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({item:item})});}catch(e){j=null;}
  busy.textContent='';
  if(!j||!j.ok){err.textContent=(j&&j.error)||'الحفظ فشل';return;}
  toast('القسم اتحفظ');
  document.getElementById('secancel').click();
  loadSections();
});

function showArea(id){
  if(id==='numbers')loadNumbers();
  if(id==='banners')loadBanners();
  if(id==='sections')loadSections();
  if(id==='cars'){loadPrices();loadCatalogue();}
  [].forEach.call(document.querySelectorAll('.area'),function(a){a.classList.toggle('on',a.getAttribute('data-area')===id);});
  [].forEach.call(document.querySelectorAll('#anav [data-go]'),function(b){b.classList.toggle('on',b.getAttribute('data-go')===id);});
}
function buildNav(){
  var nav=document.getElementById('anav');
  if(!nav)return;
  var areas=[].filter.call(document.querySelectorAll('.area'),function(a){
    return !!a.querySelector('section.card[data-perm]:not([hidden]), #credcard:not([hidden])');
  });
  nav.innerHTML=areas.map(function(a){
    var id=a.getAttribute('data-area');
    return '<button type="button" data-go="'+id+'">'+h(AREA_LABEL[id]||id)+'</button>';
  }).join('');
  [].forEach.call(nav.querySelectorAll('[data-go]'),function(b){
    b.addEventListener('click',function(){showArea(b.getAttribute('data-go'));window.scrollTo(0,0);});
  });
  nav.hidden=!areas.length;
  if(areas.length)showArea(areas[0].getAttribute('data-area'));
}
function applyPerms(){
  var cards=document.querySelectorAll('section.card[data-perm]');
  [].forEach.call(cards,function(c){
    var need=String(c.getAttribute('data-perm')||'').split(',').filter(Boolean);
    if(need.indexOf('*')>-1){c.hidden=false;return;}
    c.hidden=!(need.length&&need.some(has));
  });
  var gates=document.querySelectorAll('[data-need-perm]');
  [].forEach.call(gates,function(el){
    var need=String(el.getAttribute('data-need-perm')||'').split(',').filter(Boolean);
    el.hidden=!(need.length&&need.some(has));
  });
  buildNav();
  var any=document.querySelector('.area.on section.card:not([hidden])');
  if(!any)showNoPerm();
}
function showNoPerm(){
  var box=document.getElementById('noperm');
  if(!box)return;
  box.hidden=false;
  var mine=document.getElementById('npmine');
  var list=myPerms().filter(function(p){return p!=='*';});
  mine.innerHTML=list.length?list.map(function(p){return '<span class="uchip">'+h(permLabel(p))+'</span>';}).join(''):'<span class="muted">مفيش ولا قسم.</span>';
  window.scrollTo(0,0);
}
function showForceChange(){
  var b=document.getElementById('mcbanner');
  if(b)b.hidden=false;
  [].forEach.call(document.querySelectorAll('section.card[data-perm]'),function(c){c.hidden=true;});
  [].forEach.call(document.querySelectorAll('.area'),function(a){a.classList.remove('on');});
  var nv=document.getElementById('anav');
  if(nv)nv.hidden=true;
  var c=document.getElementById('credcard');
  var ac=document.querySelector('.area[data-area="account"]');
  if(ac)ac.classList.add('on');
  if(c){c.hidden=false;c.scrollIntoView({block:'start'});}
}

/* ---- المستخدمين والصلاحيات ---- */
var U={users:[],perms:[]};
function genTemp(){
  var a=new Uint8Array(9);crypto.getRandomValues(a);
  var t='';for(var i=0;i<a.length;i++)t+=('0'+a[i].toString(36)).slice(-2);
  return t.slice(0,12);
}
function permBoxes(host,selected){
  var list=(S.state&&S.state.perms)||[];
  host.innerHTML=list.filter(function(p){return !p.ownerOnly;}).map(function(p){
    return '<label title="'+h(p.desc||'')+'"><input type="checkbox" data-pid="'+h(p.id)+'"'+
      ((selected||[]).indexOf(p.id)>-1?' checked':'')+'> '+h(p.ar)+'</label>';
  }).join('');
}
function checkedPerms(host){
  return [].map.call(host.querySelectorAll('input[data-pid]:checked'),function(i){return i.getAttribute('data-pid');});
}
async function loadUsers(){
  var j=await api('users');
  if(!j||!j.ok)return;
  U.users=j.users||[];U.perms=j.perms||[];
  if(S.state)S.state.perms=j.perms||S.state.perms;
  var add=document.getElementById('unperm');
  if(add&&!add.children.length)permBoxes(add,[]);
  paintUsers();
}
function paintUsers(){
  var d=document.getElementById('ulist');
  if(!d)return;
  var byId={};
  U.perms.forEach(function(p){byId[p.id]=p.ar;});
  d.innerHTML=U.users.map(function(u){
    var chips=(u.perms.indexOf('*')>-1)?'<span class="uchip own">كل الصلاحيات</span>':
      u.perms.map(function(id){return '<span class="uchip">'+h(byId[id]||id)+'</span>';}).join('');
    var isMe=!!(S.state&&S.state.me&&S.state.me.id===u.id);
    var bits='<div class="un"><b dir="ltr">'+h(u.user)+'</b>'+
      (u.owner?' <span class="badge">صاحب الحساب</span>':'')+
      (isMe&&!u.owner?' <span class="badge">انت</span>':'')+
      (u.mustChange?' <span class="badge">لسه ما غيّرش كلمة المرور</span>':'')+
      '<div class="uchips">'+chips+'</div></div>';
    /* صاحب حساب تاني: بيتشالش من هنا. انت ما تقدرش تشيل نفسك، وآخر صاحب حساب
       في اللوحة ما بيتشالش — السيرفر بيرفض الحالتين. من غير الزرار ده مفيش
       طريقة تشيل صاحب حساب زيادة غير إنك تدخل بحسابه. */
    if(u.owner){
      if(isMe)return '<div class="urow">'+bits+'</div>';
      return '<div class="urow" data-uid="'+h(u.id)+'">'+bits+
        '<div class="ubtns"><button class="ghost" data-rm="'+h(u.id)+'">شيله</button></div>'+
        '<div class="uout"></div></div>';
    }
    return '<div class="urow" data-uid="'+h(u.id)+'">'+bits+
      '<div class="ubtns">'+
        '<button class="ghost" data-edit="'+h(u.id)+'">الصلاحيات</button>'+
        '<button class="ghost" data-temp="'+h(u.id)+'">كلمة مرور مؤقتة</button>'+
        '<button class="ghost" data-rm="'+h(u.id)+'">شيله</button>'+
      '</div>'+
      '<div class="uedit" hidden><div class="pchecks"></div>'+
        '<div style="margin-top:10px"><button class="primary" data-save="'+h(u.id)+'">احفظ الصلاحيات</button></div></div>'+
      '<div class="uout"></div></div>';
  }).join('')||'<p class="muted">مفيش حد غيرك.</p>';
  [].forEach.call(d.querySelectorAll('[data-edit]'),function(b){
    b.addEventListener('click',function(){
      var row=b.closest('.urow'),box=row.querySelector('.uedit'),uid=b.getAttribute('data-edit');
      var u=U.users.filter(function(x){return x.id===uid;})[0];
      if(box.hidden){permBoxes(box.querySelector('.pchecks'),u?u.perms:[]);box.hidden=false;}
      else box.hidden=true;
    });
  });
  [].forEach.call(d.querySelectorAll('[data-save]'),function(b){
    b.addEventListener('click',async function(){
      var row=b.closest('.urow'),uid=b.getAttribute('data-save');
      var perms=checkedPerms(row.querySelector('.uedit'));
      b.disabled=true;
      var j=await api('users/update',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({id:uid,perms:perms})});
      b.disabled=false;
      if(j&&j.ok){toast('الصلاحيات اتغيرت');loadUsers();}
      else toast((j&&j.error)||'مش عارف أحفظ');
    });
  });
  [].forEach.call(d.querySelectorAll('[data-temp]'),function(b){
    b.addEventListener('click',async function(){
      var row=b.closest('.urow'),uid=b.getAttribute('data-temp'),out=row.querySelector('.uout');
      var t=genTemp();
      b.disabled=true;
      var j=await api('users/password',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({id:uid,temp:t})});
      b.disabled=false;
      if(!j||!j.ok){toast((j&&j.error)||'مش عارف أعمل كلمة مرور');return;}
      out.innerHTML='<p class="ok">كلمة المرور المؤقتة: <b dir="ltr">'+h(t)+'</b></p>'+
        '<p class="muted" style="margin:6px 0 0">دي بتظهر مرة واحدة ومش بتتخزن في أي حتة تقدر تشوفها تاني. ابعتها له، وأول ما يدخل هيطلب منه يغيّرها. وأي جهاز كان داخل بحسابه خرج.</p>';
      loadUsers();
    });
  });
  [].forEach.call(d.querySelectorAll('[data-rm]'),function(b){
    b.addEventListener('click',async function(){
      var uid=b.getAttribute('data-rm');
      var who=(U.users.filter(function(x){return x.id===uid;})[0]||{}).user||uid;
      /* الشيل بيسأل الأول وباسم الحساب. الدوسة التانية هي اللي بتنفّذ، ومفيش
         دوسة افتراضية بـ«أيوه»: لو ما دُستش تاني في ٤ ثواني بيرجع زي ما كان. */
      if(b.dataset.armed!=='1'){
        b.dataset.armed='1';b.textContent='متأكد؟ شيل '+who;
        setTimeout(function(){if(b.isConnected){b.dataset.armed='0';b.textContent='شيله';}},4000);
        return;
      }
      b.disabled=true;
      var j=await api('users/remove',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({id:uid})});
      var msg=document.getElementById('umsg');
      if(j&&j.ok){
        if(msg){msg.className='tstate';msg.textContent='اتشال حساب '+who+' خلاص. مبقاش يقدر يدخل اللوحة، ومبقى ليه أي صلاحية.';}
        toast('اتشال حساب '+who);
        loadUsers();
      }else{
        if(msg){msg.className='tstate';msg.textContent='ما اتحذفش حساب '+who+': '+((j&&j.error)||'حصلت مشكلة')+'. لسه زي ما هو.';}
        toast((j&&j.error)||'مش عارف أشيله');
        b.disabled=false;b.dataset.armed='0';b.textContent='شيله';
      }
    });
  });
}
document.getElementById('ugen').addEventListener('click',function(){
  document.getElementById('unp').value=genTemp();
});
document.getElementById('uadd').addEventListener('submit',async function(ev){
  ev.preventDefault();
  var e=document.getElementById('uadderr'),b=document.getElementById('uaddbtn'),out=document.getElementById('uaddout');
  e.textContent='';out.className='pub';out.innerHTML='';
  var user=document.getElementById('unu').value.trim();
  var temp=document.getElementById('unp').value;
  var perms=checkedPerms(document.getElementById('unperm'));
  if(!user){e.textContent='اكتب اسم المستخدم';return;}
  if(temp.length<8){e.textContent='كلمة المرور المؤقتة ٨ حروف على الأقل';return;}
  if(!perms.length){e.textContent='اختار له قسم واحد على الأقل';return;}
  b.disabled=true;
  var j=await api('users/add',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({user:user,temp:temp,perms:perms})});
  b.disabled=false;
  if(!j||!j.ok){e.textContent=(j&&j.error)||'مش عارف أضيفه';return;}
  out.className='pub on';
  out.innerHTML='<p class="ok">اتضاف. كلمة المرور المؤقتة: <b dir="ltr">'+h(temp)+'</b></p>'+
    '<p class="muted" style="margin:6px 0 0">دي بتظهر مرة واحدة. ابعتها له، وأول ما يدخل هيطلب منه يغيّرها.</p>';
  document.getElementById('uadd').reset();
  permBoxes(document.getElementById('unperm'),[]);
  loadUsers();
});

/* ---- التشغيل ---- */
(async function boot(){
  var s=null;
  try{s=await load();}catch(err){return;}
  if(!s)return;
  /* الصلاحيات الأول حتى في حالة كلمة المرور المؤقتة: الفورم اللي مش من صلاحياته
     ما يظهرش، وإلا بيبقى فيه زرار بيترفض لما تدوسه. */
  applyPerms();
  if(s.mustChange){showForceChange();return;}
  loadIndex();
  if(has('cars.add')||has('cars.edit')||has('cars.media')||has('cars.pieces'))loadModels();
  if(has('cars.edit'))loadCatalogue();
  if(has('theme.edit')||has('theme.publish'))loadTheme();
  if(has('fonts.edit')||has('fonts.publish'))loadFonts();
  if(has('faq.edit')||has('faq.publish'))loadFaq();
  if(has('brands.edit')||has('brands.publish'))loadBrands();
  if(has('slider.edit')||has('slider.publish')){loadSlides();bindSlideFiles();}
  if(has('gallery.edit')||has('gallery.publish')){loadGalleryPanel();bindGalleryFiles();gTypeSync();}
  if(has('reviews.edit'))loadReviews();
  if(has('featured.edit'))loadFeatured();
  if(has('home.edit')||has('home.publish'))loadHome();
  if(has('cars.pieces')||has('cars.edit'))carSearch('','pcres',pickForPieces);
  if(has('cars.media')||has('cars.edit'))carSearch('','phres',pickForPhoto);
  if(has('views.read')){loadViews(7);loadQuota();}
  if(has('cars.edit'))loadWarranty();
  if(has('team.manage'))loadUsers();
})();`;

/* سكربت فحص الضمان: نداء واحد، ونتيجة واحدة. مفيش أي تخمين ولا اقتراح قريب -
   الرد إما سجل العميل نفسه أو «مفيش». */
/* الجراج: عربيات العميل محفوظة في متصفحه هو. مفيش حساب، مفيش رفع، ومفيش أي
   بيانات بتسيب الجهاز. بنحفظ العنوان واللينك وقت الحفظ، فالصفحة بتشتغل من غير
   ما تحتاج الكتالوج. وعلى صفحة أي عربية فيه زرار بيحفظها هنا. */
export const GARAGE_JS = String.raw`(function(){
  var KEY='inshield-garage';
  var EN = document.documentElement.lang === 'en';
  function L(ar,en){return EN?en:ar;}
  function h(s){return String(s==null?'':s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');}
  /* القراية بتحصّن نفسها: مدخل قديم أو تالف أو مش مصفوفة بيتجاهل، والصفوف
     الناقصة بتتشال بدل ما الصفحة تقع. */
  function read(){
    try{
      var raw=JSON.parse(localStorage.getItem(KEY)||'[]');
      if(!Array.isArray(raw))return [];
      return raw.filter(function(x){return x&&typeof x==='object'&&typeof x.href==='string'&&x.href;})
        .map(function(x){return {href:String(x.href),title:String(x.title||x.href),at:String(x.at||'')};})
        .slice(0,60);
    }catch(e){return [];}
  }
  function write(a){try{localStorage.setItem(KEY,JSON.stringify(a));return true;}catch(e){return false;}}
  function same(a,b){return a&&b&&a.href===b.href;}
  function isCarPage(){return /^\/brands\/[^\/]+\/[^\/]+/.test(location.pathname);}
  function tidy(s){return String(s==null?'':s).replace(/\s+/g,' ')
    .replace(/([\u0600-\u06FF])([A-Za-z0-9])/g,'$1 $2')
    .replace(/([A-Za-z0-9])([\u0600-\u06FF])/g,'$1 $2')
    .replace(/\s+/g,' ').trim();}
  function carFromPage(){
    var arEl=document.querySelector('.ki-ar')||document.querySelector('.ap-name .ap-ar');
    var latEl=document.querySelector('.ki-lat')||document.querySelector('.ki-en')||document.querySelector('.ap-name .ap-en');
    var ar=arEl?tidy(arEl.textContent):'';
    var lat=latEl?tidy(latEl.textContent):'';
    var t=(ar&&lat)?ar+' \u00b7 '+lat:(ar||lat);
    if(!t){
      var el=document.querySelector('.ap-name')||document.querySelector('#view-app h1');
      t=tidy(el?el.textContent:document.title);
    }
    return {href:location.pathname,title:t,at:new Date().toISOString()};
  }
  /* رسالة فوق الشاشة، مش تغيير نص الزرار بس: الزرار ممكن يتعاد بناؤه بعد
     رسم الصفحة، وكان العميل بيدوس ومش شايف أي حاجة. */
  function toast(msg,bad){
    var el=document.getElementById('garageToast');
    if(!el){
      el=document.createElement('div');
      el.id='garageToast';
      el.setAttribute('role','status');
      el.setAttribute('aria-live','polite');
      el.style.cssText='position:fixed;inset-inline:16px;bottom:calc(78px + env(safe-area-inset-bottom));z-index:9999;'
        +'max-width:420px;margin:0 auto;padding:13px 16px;border-radius:12px;font-weight:700;font-size:15px;'
        +'box-shadow:0 10px 30px rgba(0,0,0,.18);text-align:center;transition:opacity .2s ease;';
      document.body.appendChild(el);
    }
    el.style.background=bad?'#7a1f1f':'#12211a';
    el.style.color='#fff';
    el.textContent=msg;
    el.style.opacity='1';
    el.style.display='block';
    clearTimeout(el._t);
    el._t=setTimeout(function(){el.style.opacity='0';setTimeout(function(){el.style.display='none';},220);},3200);
  }
  function artSrc(){
    var sel=['.km-main img','.ki-stage img','.ap-art img','figure.ap-art img','#view-app .km-main img'];
    for(var i=0;i<sel.length;i++){
      var im=document.querySelector(sel[i]);
      if(im&&(im.currentSrc||im.src))return im.currentSrc||im.src;
    }
    return '';
  }
  /* الرسمة بتتفتح فوق الصفحة، ومعاها لينك تحميل. الزرار بيعمل الاتنين:
     يحفظ العربية في الجراج، ويعرض الرسمة. */
  function showArt(){
    var src=artSrc();
    if(!src)return false;
    var ov=document.getElementById('garageArt');
    if(!ov){
      ov=document.createElement('div');
      ov.id='garageArt';
      ov.style.cssText='position:fixed;inset:0;z-index:10000;background:rgba(8,16,12,.88);display:none;align-items:center;justify-content:center;padding:14px;';
      var box=document.createElement('div');
      box.style.cssText='max-width:min(94vw,760px);width:100%;max-height:92vh;overflow:auto;background:#fff;border-radius:16px;padding:12px;position:relative;';
      box.innerHTML='<button type="button" id="garageArtClose" aria-label="'+L('إغلاق','Close')+'" style="position:absolute;inset-inline-end:8px;top:8px;z-index:2;width:38px;height:38px;border-radius:50%;border:1px solid #e3ece6;background:#fff;font-size:20px;line-height:1;cursor:pointer">\u00d7</button>'
        +'<img id="garageArtImg" alt="" style="width:100%;height:auto;border-radius:10px;display:block">'
        +'<a id="garageArtDl" download style="display:block;margin-top:10px;padding:13px 18px;border-radius:12px;background:#12211a;color:#fff;font-weight:700;text-align:center;text-decoration:none">'+L('حمّل الرسمة','Download the drawing')+'</a>';
      ov.appendChild(box);
      document.body.appendChild(ov);
      ov.addEventListener('click',function(e){
        if(e.target===ov||(e.target.closest&&e.target.closest('#garageArtClose'))){ov.style.display='none';}
      });
    }
    var img=ov.querySelector('#garageArtImg');
    img.src=src;
    var srcImg=document.querySelector('.km-main img')||document.querySelector('.ap-art img')||document.querySelector('figure.ap-art img');
    img.alt=srcImg?String(srcImg.alt||''):'';
    var dl=ov.querySelector('#garageArtDl');
    dl.href=src;
    dl.setAttribute('download',src.split('/').pop().split('?')[0]||'inshield-drawing.webp');
    ov.style.display='flex';
    return true;
  }
  function saveCar(btn){
    var car=carFromPage();
    var list=read().filter(function(x){return !same(x,car);});
    list.unshift(car);
    if(!write(list.slice(0,60))){
      toast(L('المتصفح مش سامح بالحفظ هنا. افتح الموقع في نافذة عادية وجرّب.','This browser is not letting the site save. Open the site in a normal window and try again.'),true);
      showArt();
      return;
    }
    if(btn){
      btn.textContent=L('محفوظة في الجراج ✓','Saved to your garage ✓');
      setTimeout(function(){btn.textContent=L('احفظ العربية في الجراج','Save this car to your garage');},2500);
    }
    toast(L('العربية اتحفظت في الجراج','Saved to your garage'),false);
    showArt();
  }
  /* الدوس بيتقرا من على المستند كله: الزرار بيتعاد بناؤه لما الصفحة تترسم
     تاني، فمستمع مربوط بالزرار نفسه كان بيضيع مع أول إعادة رسم. */
  document.addEventListener('click',function(e){
    var t=e.target;
    var b=(t&&t.closest)?t.closest('#garageSave'):null;
    if(!b)return;
    e.preventDefault();
    saveCar(b);
  },true);
  function addSaveButton(){
    if(!isCarPage()||document.getElementById('garageSave'))return;
    var host=document.querySelector('.ap-acts');
    if(!host){
      var h1=document.querySelector('.ap-name')||document.querySelector('#view-app h1');
      if(!h1||!h1.parentNode)return;
      host=document.createElement('div');
      host.className='ap-acts';
      h1.parentNode.insertBefore(host,h1.nextSibling);
    }
    var b=document.createElement('button');
    b.type='button';b.id='garageSave';b.className='btn btn-ghost btn-sm';
    b.style.marginInlineStart='8px';
    /* العربية المحفوظة بتفضل باينة «محفوظة» بعد الريفريش، مش بترجع لحالتها الأولى. */
    var saved=read().some(function(x){return x.href===location.pathname;});
    b.textContent=saved?L('محفوظة في الجراج ✓','Saved to your garage ✓'):L('احفظ العربية في الجراج','Save this car to your garage');
    host.appendChild(b);
  }
  function paintGarage(){
    var box=document.getElementById('garageList');if(!box)return;
    var a=read();
    if(!a.length){box.innerHTML='<p class="muted">'+L('الجراج فاضي. افتح صفحة عربيتك ودوس «احفظ العربية في الجراج».','Your garage is empty. Open your car\u2019s page and tap \u00abSave this car to your garage\u00bb.')+'</p>';return;}
    box.innerHTML='<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(240px,1fr));gap:12px">'+
      a.map(function(c){
        return '<div style="border:1px solid #e3ece6;border-radius:14px;padding:14px;background:#fff;display:flex;flex-direction:column;gap:10px">'+
          '<a href="'+h(c.href)+'" style="font-weight:700;text-decoration:none;color:#12211a">'+h(c.title)+'</a>'+
          '<div style="display:flex;gap:8px"><a class="btn btn-sm" href="'+h(c.href)+'">'+L('افتح صفحة الكيت','Open the kit page')+'</a>'+
          '<button class="btn btn-ghost btn-sm" data-gdel="'+h(c.href)+'" type="button">'+L('شيل','Remove')+'</button></div></div>';
      }).join('')+'</div>';
    [].forEach.call(box.querySelectorAll('[data-gdel]'),function(b){b.addEventListener('click',function(){
      var list=read().filter(function(x){return x.href!==b.getAttribute('data-gdel');});
      write(list);paintGarage();});});
  }
  function start(){addSaveButton();paintGarage();}
  /* الصفحة بتترسم تاني بعد ما الكتالوج يوصل، فالزرار بيرجع يتضاف كل ما
     المحتوى يتغير، وبعد ثانية كمان احتياطي. */
  try{
    var mo=new MutationObserver(function(){if(isCarPage()&&!document.getElementById('garageSave'))addSaveButton();});
    mo.observe(document.body,{childList:true,subtree:true});
  }catch(e){}
  if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',start);else start();
  setTimeout(start,1200);
  setTimeout(start,3000);
})();`;

export const WARRANTY_JS = String.raw`(function(){
  var f=document.getElementById('wc'),q=document.getElementById('wcq'),
      e=document.getElementById('wcerr'),r=document.getElementById('wcres'),b=document.getElementById('wcgo');
  if(!f)return;
  /* الصفحة نفسها بقت بتتكتب بلغة العميل على السيرفر، والنتيجة بتتبني هنا،
     فلازم نفس اللغة تتطبّق على الكارت والزرار والرسايل. */
  var EN = document.documentElement.lang === 'en';
  function L(ar,en){return EN?en:ar;}
  function h(s){return String(s==null?'':s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');}
  function d(x){if(!x)return '';var t=new Date(x);return t.toLocaleDateString('ar-EG',{day:'2-digit',month:'long',year:'numeric'});}
  f.addEventListener('submit',async function(ev){
    ev.preventDefault();
    e.textContent='';r.innerHTML='';
    var v=q.value.trim();
    if(v.length<4){e.textContent=L('اكتب رقم اللوحة أو التليفون كامل.','Type the full plate or phone number.');return;}
    b.disabled=true;
    var j=null;
    try{var res=await fetch('/api/warranty/check',{method:'POST',headers:{'content-type':'application/json','x-inshield':'1'},body:JSON.stringify({q:v})});j=await res.json();}catch(x){j=null;}
    b.disabled=false;
    if(!j||!j.ok){e.textContent=(j&&j.error)||L('مش قادر أفحص دلوقتي. جرّب تاني بعد شوية.','Cannot check right now. Try again in a moment.');return;}
    if(!j.found){
      r.innerHTML='<div style="border:1px solid #e3ece6;border-radius:14px;padding:16px;background:#fff"><b>'+L('مفيش سجل بالرقم ده','No record with this number')+'</b>'+
        '<p class="muted" style="margin:8px 0 0">'+L('اتأكد من الرقم، أو كلّمنا على واتساب وإحنا نشوفه معاك.','Check the number, or message us on WhatsApp and we will look it up with you.')+'</p></div>';
      return;
    }
    var x=j.rec;
    var rows='';
    function row(k,v,ltr){if(!v)return '';return '<div style="display:flex;justify-content:space-between;gap:12px;padding:10px 0;border-bottom:1px solid #e8efe9"><span style="color:#4c6a58;font-size:13.5px">'+h(k)+'</span><b'+(ltr?' dir="ltr"':'')+' style="font-size:15px">'+h(v)+'</b></div>';}
    rows+=row(L('رقم الضمان','Certificate no.'),x.num,true);
    rows+=row(L('الاسم','Name'),x.name);
    rows+=row(L('العربية','Car'),x.model);
    rows+=row(L('رقم اللوحة','Plate'),x.plate);
    rows+=row(L('القطع اللي اتركبت','Pieces fitted'),x.pieces);
    rows+=row(L('تاريخ التركيب','Fitted on'),d(x.at));
    rows+=row(L('الضمان لحد','Warranty until'),d(x.end));
    r.innerHTML='<div style="border:1px solid #e3ece6;border-radius:14px;padding:16px;background:#fff">'+
      '<b style="font-size:17px;display:block;margin-bottom:6px">'+L('سجل الضمان','Warranty record')+'</b>'+rows+
      (j.cert?'<a href="'+h(j.cert)+'" download style="display:block;margin-top:14px;padding:13px 20px;border-radius:12px;background:#12211a;color:#fff;font-weight:700;text-align:center;text-decoration:none">'+L('نزّل شهادة الضمان PDF','Download the warranty PDF')+'</a>':'')+
      '<p style="margin:14px 0 0;color:#4c6a58;font-size:13px">'+L('الضمان بيغطي عيب التركيب أو عيب الخامة، وخمس سنين من تاريخ التركيب.','The warranty covers a fitting fault or a material fault, for five years from the fitting date.')+'</p></div>';
  });
})();`;

export function loginPage() {
  return `<!doctype html><html lang="ar" dir="rtl"><head>
<meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>دخول الإدارة — InShield</title><meta name="robots" content="noindex,nofollow">
<style>${BASE_CSS}
.login{min-height:100vh;display:grid;place-items:center;padding:18px}
.login .card{width:100%;max-width:380px}
.login .brand{margin-bottom:18px}
.login button{width:100%;margin-top:6px}
</style></head><body>
<div class="login"><div class="card">
  <div class="brand"><span class="mark">IS</span><div><b>InShield</b><i>لوحة الإدارة</i></div></div>
  <form id="f">
    <div style="margin-bottom:12px"><label for="u">اسم المستخدم</label><input id="u" name="u" autocomplete="username" dir="ltr" required></div>
    <div style="margin-bottom:6px"><label for="p">كلمة المرور</label>
      <div style="position:relative">
        <input id="p" name="p" type="password" autocomplete="current-password" dir="ltr" required
               autocapitalize="none" autocorrect="off" spellcheck="false" style="padding-inline-end:64px">
        <button type="button" id="eye" aria-label="إظهار كلمة المرور"
                style="position:absolute;inset-inline-end:6px;top:50%;transform:translateY(-50%);padding:6px 10px;font-size:12px;background:transparent;border:1px solid var(--line)">إظهار</button>
      </div></div>
    <p class="err" id="e"></p>
    <button class="primary" id="go" type="submit">دخول</button>
  </form>
  <p class="muted" style="margin:14px 0 0;text-align:center"><a href="/">رجوع للموقع</a></p>
</div></div>
<script src="/admin-login.js" defer></script></body></html>`;
}

export function panelPage() {
  return `<!doctype html><html lang="ar" dir="rtl"><head>
<meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>لوحة الإدارة — InShield</title><meta name="robots" content="noindex,nofollow">
<style>${BASE_CSS}
header.top{position:sticky;top:0;z-index:5;background:rgba(5,15,10,.92);backdrop-filter:blur(8px);border-bottom:1px solid var(--line)}
header.top .wrap{display:flex;align-items:center;justify-content:space-between;gap:12px;padding-top:12px;padding-bottom:12px}
.stats{display:grid;grid-template-columns:repeat(3,1fr);gap:10px;margin:16px 0}
@media(max-width:640px){.stats{grid-template-columns:1fr}}
.stat{background:var(--panel);border:1px solid var(--line);border-radius:14px;padding:14px}
.stat b{display:block;font-size:22px;color:#fff}
.stat span{font-size:12px;color:var(--muted);display:block;line-height:1.6;overflow-wrap:anywhere}
.stat span em{display:block;font-style:normal;font-size:11px;color:var(--muted);opacity:.8;margin-top:2px}
/* السنوات عمود ضيق على الموبايل: لو اتكسرت عند الشَرطة كل صف يبقى "2026-" و"2027"
   تحت بعض والجدول يبان مكسور. الفاصل غير القابل للكسر بيسيبها توكن واحد،
   والخط بيصغر شوية على 360 عشان ما تطلعش بره العمود. */
.yr{white-space:nowrap;font-variant-numeric:tabular-nums}
@media(max-width:400px){.yr{font-size:11px}}
section{margin:18px 0}
.drop{border:1px dashed var(--line2);border-radius:14px;padding:16px;text-align:center;color:var(--muted);cursor:pointer;background:#07160e}
.drop.has{border-style:solid;border-color:var(--green);color:var(--txt)}
.drop img{max-width:100%;max-height:180px;border-radius:10px;display:block;margin:0 auto 8px}
.fqrow{border:1px solid var(--line);border-radius:12px;background:var(--panel);margin-bottom:8px;overflow:hidden}
#brlist{max-height:520px;overflow:auto;border:1px solid var(--line);border-radius:12px;padding:8px;background:var(--panel)}
.brrow{display:flex;gap:6px;align-items:center;margin-bottom:6px}
.brrow .brn{min-width:26px;text-align:center;color:var(--muted);font-size:12px}
.brrow input{flex:1;min-width:0}
.brrow .brbt{padding:2px 8px;min-width:0}
.fqrow.on{border-color:var(--accent)}
.fqhead{display:flex;align-items:center;gap:10px;width:100%;text-align:right;background:none;border:0;color:var(--txt);padding:12px 14px;font:inherit;cursor:pointer}
.fqnum{flex:0 0 auto;width:24px;height:24px;border-radius:8px;background:rgba(47,180,90,.14);color:var(--accent);display:flex;align-items:center;justify-content:center;font-size:12px;font-weight:700}
.fqt{flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-size:14px}
.fqcar{flex:0 0 auto;color:var(--muted);font-size:11px}
.fqbody{padding:0 14px 14px;border-top:1px solid var(--line)}
.fqbody label{display:block;font-size:12px;color:var(--muted);margin:10px 0 4px}
.fqbody input,.fqbody textarea{width:100%;background:#04120b;border:1px solid var(--line);border-radius:8px;color:var(--txt);padding:8px 10px;font:inherit;font-size:14px}
.fqbody textarea{resize:vertical}
.fqacts{display:flex;gap:8px;flex-wrap:wrap;margin-top:10px}
.fqacts .danger{margin-inline-start:auto;background:rgba(255,86,86,.12);border:1px solid rgba(255,86,86,.45);color:#ff9b9b;border-radius:10px;padding:8px 14px;font:inherit;cursor:pointer}
.fqacts .danger[data-armed="1"]{background:rgba(255,86,86,.24);color:#fff}
.draft{display:flex;gap:12px;align-items:center;border:1px solid var(--line);border-radius:12px;padding:10px;background:var(--panel)}
.draft img{width:74px;height:52px;object-fit:cover;border-radius:8px;background:#000}
.draft .n{flex:1;min-width:0}
.draft .n b{display:block;font-size:14px;color:#fff;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.draft .n span{font-size:12px;color:var(--muted);display:block;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.list{display:grid;gap:8px}
table{width:100%;border-collapse:collapse;font-size:13px}
th,td{text-align:right;padding:8px 6px;border-bottom:1px solid var(--line)}
th{color:var(--muted);font-weight:600;position:sticky;top:0;background:#08170f}
.tbox{max-height:420px;overflow:auto;border:1px solid var(--line);border-radius:12px;margin-top:10px}
.toast{position:fixed;inset-inline:0;bottom:18px;display:flex;justify-content:center;pointer-events:none;z-index:9}
.toast div{background:#0e2a19;border:1px solid var(--green);color:#fff;padding:11px 16px;border-radius:12px;font-size:14px;max-width:92vw}
.pub{display:none;margin-top:12px}
.pub.on{display:block}
.pub a{display:inline-block;margin-top:6px}
.badge{font-size:11px;padding:2px 7px;border-radius:999px;background:rgba(149,203,115,.14);color:var(--green)}
.themerow{display:flex;align-items:center;gap:10px;border:1px solid var(--line);border-radius:12px;padding:8px 10px;background:#07160e}
.themerow .lbl{flex:1;min-width:0;font-size:13px;color:var(--txt)}
.themerow .lbl small{display:block;color:var(--muted);font-size:11px;direction:ltr;text-align:right;margin-top:2px;font-family:ui-monospace,Menlo,Consolas,monospace}
.themerow input[type=color]{width:38px;height:34px;padding:2px;border-radius:9px;border:1px solid var(--line2);background:#07160e;flex:0 0 auto;cursor:pointer}
.themerow input.hex{width:96px;flex:0 0 auto;padding:8px 10px;font-family:ui-monospace,Menlo,Consolas,monospace;font-size:12px;direction:ltr;text-align:center}
.themegrid{display:grid;grid-template-columns:1fr 1fr;gap:8px}
@media(max-width:640px){.themegrid{grid-template-columns:1fr}}
.tgroup{margin-top:16px}
.tgroup h3{font-size:13px;color:var(--muted);font-weight:600;margin:0 0 8px}
.tgroup .cnt{color:var(--muted);font-size:11px;font-weight:400}
.tsw{display:grid;grid-template-columns:repeat(auto-fill,minmax(82px,1fr));gap:8px}
.tsw .cell{border:1px solid var(--line);border-radius:10px;padding:6px;background:#07160e;display:flex;flex-direction:column;gap:5px}
.tsw .cell .lb{font-size:10px;color:var(--muted);text-align:center;line-height:1.3;min-height:13px}
.tsw input[type=color]{width:100%;height:30px;padding:0;border:0;border-radius:7px;background:transparent;cursor:pointer}
.tsw input.hex{width:100%;padding:3px 4px;font-size:10px;font-family:ui-monospace,Menlo,Consolas,monospace;direction:ltr;text-align:center;border-radius:6px;background:#04120b;border:1px solid var(--line);color:var(--txt)}
.tprev{margin-top:14px;border-radius:14px;padding:16px;border:1px solid var(--line);background:#fafaf8}
.tprev .pcard{background:#ffffff;border:1px solid #e6e4df;border-radius:6px;padding:14px}
.tprev .pcard b{color:#0b0f0c;font-size:15px}
.tprev .pcard p{color:#6b6f6a;font-size:12px;margin:6px 0 12px}
.tprev .pchip{display:inline-block;background:#2fb45a;color:#04150a;font-weight:700;font-size:12px;padding:6px 12px;border-radius:4px}
.tprev .plink{color:#0b7a37;font-weight:700;font-size:12px;margin-inline-start:10px}
.tprev .pmeta{margin-top:12px;color:#6b6f6a;font-size:11px}
.tcontrast{margin-top:14px;border:1px solid var(--line);border-radius:12px;padding:10px 12px;background:#07160e}
.tcontrast h3{font-size:12px;color:var(--muted);margin:0 0 8px;font-weight:600}
.tcontrast .row2{display:flex;justify-content:space-between;gap:10px;font-size:12px;padding:4px 0;border-top:1px solid rgba(149,203,115,.10)}
.tcontrast .row2:first-of-type{border-top:0}
.tcontrast .r{font-variant-numeric:tabular-nums;direction:ltr;flex:0 0 auto}
.tcontrast .ok{color:var(--green)}
.tcontrast .warn{color:#ffb4a2}
.tcontrast .note{color:var(--muted);font-size:11px;margin-top:8px;line-height:1.6}
.tstate{font-size:12px;padding:3px 9px;border-radius:999px;border:1px solid var(--line2);color:var(--muted)}
.tstate.dirty{color:#ffd479;border-color:#7a5c1e}
.pchecks{display:flex;flex-wrap:wrap;gap:8px}
.pchecks label{display:flex;align-items:center;gap:6px;font-size:12.5px;white-space:nowrap;color:var(--txt);
border:1px solid var(--line);border-radius:10px;padding:6px 10px;background:rgba(255,255,255,.02);cursor:pointer}
.pchecks input{accent-color:var(--green);margin:0}
.uchips{display:flex;flex-wrap:wrap;gap:6px;margin-top:7px}
.uchip{font-size:11px;padding:3px 9px;border-radius:999px;border:1px solid var(--line2);color:var(--txt)}
.uchip.own{background:rgba(149,203,115,.16);color:var(--green);border-color:transparent}
.urow{border:1px solid var(--line);border-radius:12px;padding:12px;background:var(--panel);display:grid;gap:10px}
.urow .un b{font-size:14px;color:#fff}
.urow .ubtns{display:flex;gap:8px;flex-wrap:wrap}
.urow .uout .ok{color:var(--green);margin:0}
.urow .uout{font-size:13px}
.banner{border-color:#7a5c1e;background:linear-gradient(180deg,#1d1608,#141006)}
.banner b{color:#ffd479}
.anav{display:flex;gap:8px;flex-wrap:wrap;margin:16px 0 6px}
.anav button{font:inherit;font-size:13px;padding:8px 14px;border-radius:999px;border:1px solid var(--line2);
background:transparent;color:var(--muted);cursor:pointer}
.anav button.on{background:linear-gradient(160deg,var(--green),var(--green-deep));color:#04120b;border-color:transparent;font-weight:700}
.srow{display:grid;grid-template-columns:86px 1fr auto;gap:12px;align-items:center;border:1px solid var(--line);
border-radius:12px;padding:10px;background:var(--panel)}
.srow img{width:86px;height:56px;object-fit:cover;border-radius:8px;background:#000;display:block}
.srow .sn{min-width:0}
.srow .sn b{display:block;font-size:14px;color:#fff;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.srow .sn span{font-size:12px;color:var(--muted);display:block;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.srow .sb{display:flex;gap:6px;flex-wrap:wrap;justify-content:flex-end}
.srow button{font:inherit;font-size:12px;padding:5px 9px}
.drop2{border:1px dashed var(--line2);border-radius:10px;padding:10px;text-align:center;color:var(--muted);font-size:12.5px;cursor:pointer}
/* إطار القص: كل إطار بنفس مقاس العرض الحقيقي (موبايل 9:16، ديسكتوب 16:9)
   عشان اللي يشوفه هنا هو اللي هيشوفه العميل، مش تقريب. */
.cropframe{position:relative;overflow:hidden;border:1px solid var(--line2);border-radius:10px;background:#111;cursor:crosshair;touch-action:none;aspect-ratio:9/16;max-height:320px;margin-inline:auto}
.cropframe.is-d{aspect-ratio:16/9;max-height:220px}
.cropframe img{width:100%;height:100%;object-fit:cover;display:block;pointer-events:none}
.cropframe .cropdot{position:absolute;width:18px;height:18px;margin:-9px 0 0 -9px;border-radius:50%;border:2px solid #fff;background:rgba(0,0,0,.35);box-shadow:0 0 0 1px rgba(0,0,0,.6);pointer-events:none}
.cropframe::after{content:'';position:absolute;inset:0;border:1px solid rgba(255,255,255,.14);border-radius:10px;pointer-events:none}
.drop2.has{color:var(--txt);border-style:solid}
.drop2 img{width:100%;height:64px;object-fit:cover;border-radius:6px;margin-top:6px}
.area{display:none}
.area.on{display:block}
</style></head><body>
<header class="top"><div class="wrap">
  <div class="brand"><span class="mark">IS</span><div><b>InShield</b><i>لوحة الإدارة</i></div></div>
  <div style="display:flex;gap:8px;align-items:center">
    <a class="muted" href="/" target="_blank" rel="noopener">الموقع</a>
    <button class="ghost" id="out">خروج</button>
  </div>
</div></header>

<div class="wrap">
  <div class="card banner" id="mcbanner" hidden>
    <h2><b>كلمة المرور اللي معاك مؤقتة</b></h2>
    <p class="muted" style="margin:8px 0 0">لازم تغيّرها قبل ما تقدر تستعمل أي قسم تاني. الفورم تحت في «بيانات الدخول».</p>
  </div>
  <div class="card" id="noperm" hidden>
    <h2>القسم ده مش من صلاحياتك</h2>
    <p class="muted" style="margin:8px 0 10px">انت داخل، بس القسم اللي فتحته مش من الأقسام اللي عليك. دي الأقسام اللي تقدر تدخلها:</p>
    <div class="uchips" id="npmine"></div>
    <p class="muted" style="margin:12px 0 0">لو محتاج قسم تاني، كلّم صاحب الحساب.</p>
  </div>
  <div class="stats">
    <div class="stat"><b id="s1">—</b><span>موديل في الكتالوج<em id="s1b"></em></span></div>
    <div class="stat"><b id="s2">—</b><span>ضفتها من اللوحة<em id="s2b">الرقم ده يزيد أول ما تضيف موديل</em></span></div>
    <div class="stat"><b id="s3">—</b><span>مرة نشر من اللوحة<em id="s3b">بيعد كل أنواع النشر: الموديلات، الصور، سابقة الأعمال، الشرائح، الألوان، الخطوط</em></span></div>
  </div>
  <nav class="anav" id="anav" hidden></nav>
  <div class="area" data-area="index">
    <section class="card" data-perm="*">
      <h2>فهرس الموقع</h2>
      <p class="muted" style="margin:0 0 12px">كل قسم على الموقع في قايمة واحدة، من أول الرئيسية لآخر قسم ضفته انت. زرار الصف بيفتح الشاشة اللي بتعدّل القسم. اللي مكتوب جنبه «مفيش شاشة تعديل» ملوش شاشة في اللوحة دلوقتي.</p>
      <div class="tbox"><table><thead><tr><th>القسم</th><th>اللينك</th><th>الحالة</th><th>التعديل</th></tr></thead><tbody id="ixtb"></tbody></table></div>
      <p class="muted" id="ixcount" style="margin:10px 0 0">—</p>
    </section>
  </div>
  <div class="area" data-area="cars">
    <section class="card" data-perm="cars.edit">
      <h2>الكتالوج <span class="badge" id="cxcount"></span></h2>
      <p class="muted" style="margin:0 0 10px">كل موديل على الموقع في شاشة واحدة. ابحث بالماركة أو الموديل أو السنة، حدّد السعر، أو اخفي الموديل. الإخفاء بيشيل الصف من الكتالوج ومن البحث ومن السايت ماب، وصفحته بترجع «مش موجودة»، والرجوع بنفس الزرار - من غير كوميت ولا ديبلوي.</p>
      <div style="display:flex;gap:8px;flex-wrap:wrap;align-items:center;margin:0 0 10px">
        <input id="cxq" placeholder="دوّر باسم الماركة أو الموديل أو السنة" style="flex:1;min-width:220px">
        <button class="ghost" id="cxadd" data-need-perm="cars.add" type="button">＋ أضف موديل</button>
      </div>
      <p class="muted" id="cxnote" style="margin:0 0 8px">—</p>
      <div class="tbox"><table><thead><tr><th>الماركة</th><th>الموديل</th><th>السنين</th><th>رسمة</th><th>السعر</th><th>الحالة</th></tr></thead><tbody id="cxtb"></tbody></table></div>
    </section>
    <section class="card" data-perm="cars.add">
      <h2>أضف موديل</h2>
      <form id="add" class="row">
        <div class="row g2">
          <div><label for="brand">الماركة</label><select id="brand"></select></div>
          <div><label for="model">اسم الموديل (إنجليزي)</label><input id="model" placeholder="X3" dir="ltr"></div>
        </div>
        <div id="newbrand" class="row g2" hidden>
          <div><label for="bn">اسم الماركة (إنجليزي)</label><input id="bn" dir="ltr" placeholder="BMW"></div>
          <div><label for="ba">اسم الماركة (عربي)</label><input id="ba" placeholder="بي إم دبليو"></div>
        </div>
        <div><label for="ar">عنوان الكارت بالعربي</label><input id="ar" placeholder="طقم الحماية الداخلي BMW X3 2025"></div>
        <div class="row g3">
          <div><label for="yf">من سنة</label><input id="yf" type="number" inputmode="numeric" min="1990" max="2100" dir="ltr"></div>
          <div><label for="yt">إلى سنة</label><input id="yt" type="number" inputmode="numeric" min="1990" max="2100" dir="ltr"></div>
          <div><label>&nbsp;</label><div class="muted" id="yhint" style="padding-top:11px">السنين تتحط زي ما هي على الكارت</div></div>
        </div>
        <div>
          <label>رسمة الكيت</label>
          <div class="drop" id="drop">دوس هنا واختار صورة الرسمة (PNG / JPG / WebP)<input id="file" type="file" accept="image/*" hidden></div>
        </div>
        <p class="err" id="ae"></p>
        <div><button class="primary" id="addbtn" type="submit">أضف للمسودة</button></div>
      </form>
    </section>
    <section class="card" data-perm="cars.add">
      <h2>المسودة (لسه مش على الموقع)</h2>
      <p class="muted" id="dnote">مفيش حاجة في المسودة.</p>
      <div class="list" id="dlist"></div>
      <div style="margin-top:14px;display:flex;gap:10px;flex-wrap:wrap">
        <button class="primary" id="pub" data-need-perm="cars.publish" disabled>انشر على الموقع</button>
        <p class="muted" style="margin:8px 0 0">التغيير بيبان على الموقع خلال دقيقتين على الأكثر. استنى شوية واعمل ريفريش للصفحة، مش تدوس «انشر» تاني.</p>
        <span class="muted" id="pubbusy"></span>
      </div>
      <div class="pub" id="pubout"></div>
    </section>
    <section class="card" data-perm="cars.publish">
      <h2>المنشور من اللوحة</h2>
      <p class="muted" id="lnote">مفيش موديلات مضافة من اللوحة.</p>
      <div class="list" id="llist"></div>
    </section>
    <section class="card" data-perm="cars.add,cars.edit,cars.media,cars.pieces">
      <h2>الموديلات على الموقع <span class="badge" id="mtotal"></span></h2>
      <input id="q" placeholder="دوّر باسم الماركة أو الموديل" style="margin-top:6px">
      <div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:8px;align-items:center">
        <button class="ghost" id="pricesOff" type="button">اقفل كل الأسعار</button>
        <button class="ghost" id="pricesOn" type="button">افتح كل الأسعار</button>
        <span class="muted" id="pricesState">—</span>
      </div>
      <div class="tbox"><table><thead><tr><th>الماركة</th><th>الموديل</th><th>السنين</th><th>رسمة</th><th>السعر</th></tr></thead><tbody id="mtb"></tbody></table></div>
    </section>
  </div>
  <div class="area" data-area="pieces">
  <section class="card" data-perm="cars.pieces,cars.edit">
    <h2>قطع الكيت</h2>
    <p class="muted" style="margin:0 0 12px">اختار عربية، وعدّل قايمة القطع اللي بتظهر على صفحتها. التعديل بيتحفظ في مسودة الأول — الموقع ما بيتغيرش غير لما حد ينشر.</p>
    <input id="pcq" placeholder="دوّر باسم العربية أو الماركة" style="margin-bottom:10px">
    <div class="list" id="pcres"></div>
    <div id="pcedit" hidden>
      <h2 style="margin-top:20px" id="pctitle">—</h2>
      <div class="list" id="pclist"></div>
      <div style="margin-top:10px;display:flex;gap:8px;flex-wrap:wrap">
        <button class="ghost" id="pcadd" type="button">＋ زوّد قطعة</button>
        <button class="primary" id="pcsave" type="button">احفظ في المسودة</button>
        <button id="pcpublish" data-need-perm="cars.publish" type="button">انشر على الموقع</button>
        <p class="muted" style="margin:8px 0 0">التغيير بيبان على الموقع خلال دقيقتين على الأكثر. استنى شوية واعمل ريفريش للصفحة، مش تدوس «انشر» تاني.</p>
        <button class="ghost" id="pcback" type="button">رجّع المحفوظ</button>
      </div>
      <p class="err" id="pcerr"></p>
      <div class="pub" id="pcpubout"></div>
      <div style="margin-top:22px;border-top:1px solid var(--line2);padding-top:16px">
        <h2>شيت المورد</h2>
        <p class="muted" style="margin:0 0 10px">لو الرسمة دي جاية من شيت المورد، ارفع الشيت هنا. بيتخزن مع العربية على السيرفر، ووصل إشعار إنه اتسلّم. البلاطة نفسها مش بتتعمل لوحدها — حد بياخد الشيت ويعملها، وبعدها بتظهر على الموقع.</p>
        <input id="shfile" type="file" accept=".xlsx,.xls,.csv,.pdf,.png,.jpg,.jpeg" style="margin-bottom:8px">
        <div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap">
          <button class="primary" id="shsend" type="button">ارفع الشيت</button>
          <span class="muted" id="shbusy"></span>
        </div>
        <p class="muted" id="shstate" style="margin-top:8px"></p>
        <p class="err" id="sherr"></p>
      </div>
    </div>
  </section>
  </div>

  <div class="area" data-area="photos">
  <section class="card" data-perm="cars.media,cars.edit">
    <h2>صور الداخلية</h2>
    <p class="muted" style="margin:0 0 12px">اختار عربية، وحدّد صورتها. الصورة بتتحفظ في مسودة الأول، والنشر بيخليها تبان على الموقع في نفس اللحظة. النسخة اللي في الريبو بتتكتب كمان لما التوكن يشتغل، و merge-interiors بيربطها بالعربية وقت الديبلوي.</p>
    <input id="phq" placeholder="دوّر باسم العربية أو الماركة" style="margin-bottom:10px">
    <div class="list" id="phres"></div>
    <div id="phedit" hidden>
      <h2 style="margin-top:20px" id="phtitle">—</h2>
      <div id="phcur" style="margin-bottom:12px"></div>
      <div class="drop2" id="phdrop">دوس واختار صورة الداخلية<input id="phfile" type="file" accept="image/*" hidden></div>
      <div id="phcropBlock">
        <label>شكل الصورة على الموبايل وعلى الديسكتوب</label>
        <p class="muted" style="margin:0 0 8px">اسحب النقطة على الصورة تحدد الجزء اللي يفضل ظاهر، والشريط يكبّر ويصغّر. الضبط ده للصورة دي بس.</p>
        <div class="row g2">
          <div>
            <div class="cropframe" id="phcropM" data-bp="m"><img alt=""><span class="cropdot"></span></div>
            <label for="phzoomM">تكبير الموبايل</label>
            <input id="phzoomM" type="range" min="1" max="2.5" step="0.05" value="1">
          </div>
          <div>
            <div class="cropframe is-d" id="phcropD" data-bp="d"><img alt=""><span class="cropdot"></span></div>
            <label for="phzoomD">تكبير الديسكتوب</label>
            <input id="phzoomD" type="range" min="1" max="2.5" step="0.05" value="1">
          </div>
        </div>
        <button class="ghost" id="phcropReset" type="button">رجّع الصورة زي ما هي</button>
      </div>
      <p class="err" id="pherr"></p>
      <div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:12px">
        <button class="primary" id="phsave" type="button">احفظ في المسودة</button>
        <button id="phpublish" data-need-perm="cars.publish" type="button">انشر على الموقع</button>
        <p class="muted" style="margin:8px 0 0">الصورة بتظهر على الموقع خلال دقيقة على الأكثر. استنى شوية واعمل ريفريش للصفحة، مش تدوس «انشر» تاني.</p>
        <button class="ghost" id="phclear" type="button">شيل الصورة</button>
        <button class="ghost" id="phrevert" type="button" title="يمسح تعديل اللوحة ويرجّع الصورة اللي في الريبو">رجّع نسخة الريبو</button>
        <button class="ghost" id="phback" type="button">إلغاء</button>
      </div>
      <div class="pub" id="phpubout"></div>
    </div>
  </section>
  </div>

  <div class="area" data-area="reviews">
  <section class="card" data-perm="reviews.edit">
    <h2>التقييمات</h2>
    <p class="muted" style="margin:0 0 12px">الرقم والعدد واسم المكان بيتكتبوا هنا مرة واحدة، والنشر بيحطهم في الملفين اللي الموقع بيقرا منهم — ملف الهيدر وملف السلايدر — في كوميت واحد. الكروت تحت بتتعدل لوحدها، ومفيهاش أي خانة للرقم ولا للعدد.</p>
    <div class="row g2">
      <div><label for="rvrating">التقييم (من ٥)</label><input id="rvrating" dir="ltr" inputmode="decimal" placeholder="4.9"></div>
      <div><label for="rvcount">عدد التقييمات</label><input id="rvcount" dir="ltr" inputmode="numeric" placeholder="27"></div>
    </div>
    <div class="row g2">
      <div><label for="rvlisting">اسم المكان على جوجل</label><input id="rvlisting" placeholder="Inshield protection"></div>
      <div><label for="rvurl">لينك «اكتب تقييم»</label><input id="rvurl" dir="ltr" placeholder="https://search.google.com/..."></div>
    </div>
    <p class="muted" id="rvread" style="margin:6px 0 0">—</p>
    <p class="err" id="rverr"></p>
    <div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:10px">
      <button class="primary" id="rvsave" type="button">احفظ في المسودة</button>
      <button id="rvpublish" data-need-perm="reviews.publish" type="button">انشر على الموقع</button>
      <p class="muted" style="margin:8px 0 0">التغيير بيبان على الموقع خلال دقيقتين على الأكثر. استنى شوية واعمل ريفريش للصفحة، مش تدوس «انشر» تاني.</p>
      <button class="ghost" id="rvreset" type="button">رجّع المنشور</button>
      <span class="tstate" id="rvst">—</span>
    </div>
    <div class="pub" id="rvpubout"></div>
  </section>
  <section class="card" data-perm="reviews.edit">
    <h2>كروت آراء العملاء</h2>
    <p class="muted" style="margin:0 0 12px">دي الكروت اللي بتلف في السلايدر. الترتيب هنا هو الترتيب على الموقع.</p>
    <div class="list" id="rvlist"></div>
    <div style="margin-top:10px"><button class="ghost" id="rvadd" type="button">＋ زوّد كارت</button></div>
  </section>
  </div>

  <div class="area" data-area="featured">
  <section class="card" data-perm="featured.edit">
    <h2>الأكثر مبيعاً</h2>
    <p class="muted" style="margin:0 0 12px">العربيات اللي في الشريط، بالترتيب. الكارت لازم يكون معاه صورة، فالعربيات اللي من غير صورة بتتشال من الصف على الموقع لوحدها.</p>
    <div class="row g2">
      <div><label for="ftar">عنوان الشريط بالعربي</label><input id="ftar" maxlength="40"></div>
      <div><label for="ften">عنوان الشريط بالإنجليزي</label><input id="ften" dir="ltr" maxlength="40"></div>
    </div>
    <div class="list" id="ftlist" style="margin-top:10px"></div>
    <input id="ftq" placeholder="زوّد عربية: اكتب اسمها" style="margin-top:10px">
    <div class="list" id="ftres"></div>
    <details style="margin-top:22px">
    <summary style="cursor:pointer;font-weight:700;font-size:16px;color:#fff">قسم الكهربا <span class="badge" id="evcount">—</span></summary>
    <p class="muted" style="margin:8px 0 10px">قايمة العربيات الكهربائية. نفس القاعدة: الترتيب هنا هو الترتيب على الموقع.</p>
    <div class="list" id="evlist"></div>
    <input id="evq" placeholder="زوّد عربية كهربا: اكتب اسمها" style="margin-top:10px">
    <div class="list" id="evres"></div>
    </details>
    <p class="err" id="fterr"></p>
    <div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:12px">
      <button class="primary" id="ftsave" type="button">احفظ في المسودة</button>
      <button id="ftpublish" data-need-perm="featured.publish" type="button">انشر على الموقع</button>
      <p class="muted" style="margin:8px 0 0">التغيير بيبان على الموقع خلال دقيقتين على الأكثر. استنى شوية واعمل ريفريش للصفحة، مش تدوس «انشر» تاني.</p>
      <button class="ghost" id="ftreset" type="button">رجّع المنشور</button>
      <span class="tstate" id="ftst">—</span>
    </div>
    <div class="pub" id="ftpubout"></div>
  </section>
  </div>

  <div class="area" data-area="home">
  <section class="card" data-perm="home.edit">
    <h2>أقسام الصفحة الرئيسية</h2>
    <p class="muted" style="margin:0 0 12px">قسم واحد بس من أقسام الرئيسية على اللوحة لحد دلوقتي: الماتريال. باقي الأقسام (السلايدر، الأكثر مبيعاً، الماركات، الأسئلة الشائعة…) لسه في مكانها في الصفحة وبتتعدل من مكانها القديم، وهتيجي هنا واحدة واحدة. اللي مش على اللوحة مش ناقص: هو زي ما هو على الموقع.</p>
    <div class="row g2">
      <div><label for="hmh2">عنوان القسم بالعربي</label><input id="hmh2" maxlength="120"></div>
      <div><label for="hmh2en">عنوان القسم بالإنجليزي</label><input id="hmh2en" dir="ltr" maxlength="120"></div>
    </div>
    <div style="margin-top:10px"><label for="hmp">نص القسم بالعربي</label><input id="hmp" maxlength="300"></div>
    <div style="margin-top:10px"><label for="hmpen">نص القسم بالإنجليزي</label><input id="hmpen" dir="ltr" maxlength="300"></div>
    <div style="margin-top:10px"><label for="hmmore">نص اللينك</label><input id="hmmore" maxlength="60"></div>
    <p class="err" id="hmerr"></p>
    <div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:12px">
      <button class="primary" id="hmpublish" data-need-perm="home.publish" type="button">انشر على الموقع</button>
      <button class="ghost" id="hmreload" type="button">رجّع المنشور</button>
      <span class="tstate" id="hmst">—</span>
    </div>
    <div class="pub" id="hmpubout"></div>
    <details style="margin-top:22px">
      <summary style="cursor:pointer;font-weight:700;font-size:16px;color:#fff">لو الصفحة رجعت لنسخة قديمة</summary>
      <p class="muted" style="margin:8px 0 10px">لو القايمة باظت، الموقع بيخدم آخر نسخة ناجحة بدل ما يقف. كل مرة يحصل ده بتتسجل هنا.</p>
      <div class="list" id="hmhealth"><p class="muted">مفيش حاجة مسجلة.</p></div>
    </details>
  </section>
  </div>

  <div class="area" data-area="theme">
    <section class="card" data-perm="theme.edit,theme.publish">
      <h2>ألوان الموقع</h2>
      <p class="muted" style="margin:0 0 12px">دي ألوان الموقع كلها، مقسّمة: الألوان الأساسية، وخلفيات فاتحة وغامقة، ودرجات الأخضر. بتتعدل هنا، وبتتحفظ في مسودة الأول — الموقع ما بيتغيرش غير لما تدوس «انشر على الموقع».</p>
      <div id="tgroups"></div>
      <div class="tcontrast" id="tcontrast"></div>
      <div class="tprev" id="tprev">
        <div class="pcard">
          <b>شكل الكارت على الموقع</b>
          <p>ده مثال صغير بيتغير معاك وانت بتختار، من غير ما تنشر حاجة.</p>
          <span class="pchip">اختيار</span><span class="plink">لينك أخضر</span>
        </div>
        <div class="pmeta">الخط الفاصل، الكلام الثانوي، والخلفية بيتغيروا كلهم مع نفس الألوان دي.</div>
      </div>
      <p class="err" id="terr"></p>
      <div style="display:flex;gap:10px;flex-wrap:wrap;align-items:center;margin-top:12px">
        <button class="primary" id="tsave" type="button">احفظ في المسودة</button>
        <button id="tpublish" data-need-perm="theme.publish" type="button">انشر على الموقع</button>
        <p class="muted" style="margin:8px 0 0">التغيير بيبان على الموقع خلال دقيقتين على الأكثر. استنى شوية واعمل ريفريش للصفحة، مش تدوس «انشر» تاني.</p>
        <button class="ghost" id="treset" data-need-perm="theme.edit" type="button">رجّع الألوان الأصلية</button>
        <button class="ghost" id="tdiscard" type="button">امسح تعديلاتي</button>
        <span class="tstate" id="tstate">—</span>
      </div>
      <div class="pub" id="tpubout"></div>
    </section>
  </div>
  <div class="area" data-area="faq">
  <section class="card" data-perm="faq.edit,faq.publish">
    <h2>الأسئلة الشائعة</h2>
    <p class="muted" style="margin:0 0 12px">التعديل بيتحفظ في مسودة لحد ما تدوس «انشر على الموقع».</p>
    <div id="fqlist"></div>
    <div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:12px">
      <button class="ghost" id="fqadd" type="button">ضيف سؤال</button>
      <span class="muted" id="fqcount"></span>
    </div>
    <p class="err" id="fqerr"></p>
    <div style="display:flex;gap:10px;flex-wrap:wrap;align-items:center;margin-top:12px">
      <button class="primary" id="fqsave" type="button">احفظ في المسودة</button>
      <button id="fqpublish" data-need-perm="faq.publish" type="button">انشر على الموقع</button>
      <p class="muted" style="margin:8px 0 0">التغيير بيبان على الموقع خلال دقيقتين على الأكثر. استنى شوية واعمل ريفريش للصفحة، مش تدوس «انشر» تاني.</p>
      <button class="ghost" id="fqreset" data-need-perm="faq.edit" type="button">رجّع المنشور</button>
      <p class="muted" style="margin:0;flex-basis:100%">«رجّع المنشور» بيرجّع اللي على الموقع دلوقتي، مش اللي في الريبو — وبيسيبه في المسودة لحد ما تنشر.</p>
      <button class="ghost" id="fqdiscard" type="button">امسح تعديلاتي</button>
      <span class="tstate" id="fqstate">—</span>
    </div>
    <div class="pub" id="fqpubout"></div>
  </section>
  </div>

  <div class="area" data-area="brands">
  <section class="card" data-perm="brands.edit,brands.publish">
    <h2>الماركات</h2>
    <p class="muted" style="margin:0 0 12px">اسم الماركة بالعربي واللاتيني. الموقع بيرتّب الماركات على الاسم العربي، فالاسم اللي بتصلحه هو اللي بيحدد مكانها. التعديل بيتحفظ في مسودة لحد ما تدوس «انشر على الموقع».</p>
    <input id="brsearch" type="search" placeholder="دوّر على ماركة…" style="width:100%;margin-bottom:10px">
    <div id="brlist"></div>
    <p class="err" id="brerr"></p>
    <div style="display:flex;gap:10px;flex-wrap:wrap;align-items:center;margin-top:12px">
      <button class="primary" id="brsave" type="button">احفظ في المسودة</button>
      <button id="brpublish" data-need-perm="brands.publish" type="button">انشر على الموقع</button>
      <p class="muted" style="margin:8px 0 0">التغيير بيبان على الموقع خلال دقيقتين على الأكثر. استنى شوية واعمل ريفريش للصفحة، مش تدوس «انشر» تاني.</p>
      <button class="ghost" id="brreset" data-need-perm="brands.edit" type="button">رجّع المنشور</button>
      <p class="muted" style="margin:0;flex-basis:100%">«رجّع المنشور» بيرجّع اللي على الموقع دلوقتي، مش اللي في الريبو — وبيسيبه في المسودة لحد ما تنشر.</p>
      <button class="ghost" id="brdiscard" type="button">امسح تعديلاتي</button>
      <span class="tstate" id="brstate">—</span>
    </div>
    <div class="pub" id="brpubout"></div>
    <details id="brmark" style="margin-top:14px">
      <summary style="cursor:pointer">تغيير علامة ماركة (اختياري)</summary>
      <div class="row g2" style="margin-top:10px">
        <div><label for="brmarksel">الماركة</label><select id="brmarksel"></select></div>
        <div><label for="brmarkfile">صورة العلامة</label><input id="brmarkfile" type="file" accept="image/png,image/jpeg,image/webp,image/svg+xml"></div>
      </div>
      <div id="brmarkprev" style="margin-top:10px;display:flex;align-items:center;gap:10px;flex-wrap:wrap"></div>
      <button class="ghost" id="brmarkreset" type="button" style="margin-top:8px">رجّع العلامة الأصلية</button>
    </details>
  </section>
  </div>

  <div class="area" data-area="fonts">
  <section class="card" data-perm="fonts.edit,fonts.publish">
    <h2>الخطوط</h2>
    <p class="muted" style="margin:0 0 12px">خط الموقع كله، وحجم النص، ووزن العناوين، وتباعد السطور. بيتحفظ في مسودة الأول — الموقع ما بيتغيرش غير لما تدوس «انشر على الموقع».</p>
    <div class="row g2">
      <div><label for="fnfam">الخط</label><select id="fnfam"></select></div>
      <div><label for="fnw">وزن العناوين</label><select id="fnw"></select></div>
    </div>
    <div class="row g2" style="margin-top:10px">
      <div><label for="fnscale">حجم النص <span class="muted" id="fnscalev"></span></label><input id="fnscale" type="range" min="0.9" max="1.15" step="0.05" style="width:100%"></div>
      <div><label for="fnline">تباعد السطور</label><select id="fnline"></select></div>
    </div>
    <div class="tprev" id="fnprev">
      <div class="pcard">
        <b id="fnpvhead">حماية مش بتبان. ولمعان بيفضل.</b>
        <p id="fnpvbody">ده نص تجريبي بيتغير معاك وانت بتختار، من غير ما تنشر حاجة. نفس اللي هتشوفه على الموقع.</p>
      </div>
      <div class="pmeta" id="fnpvmeta">ده شكل النص الصغير: تفاصيل، أسعار، وسطور تحت الصور.</div>
    </div>
    <p class="err" id="fnerr"></p>
    <div style="display:flex;gap:10px;flex-wrap:wrap;align-items:center;margin-top:12px">
      <button class="primary" id="fnsave" type="button">احفظ في المسودة</button>
      <button id="fnpublish" data-need-perm="fonts.publish" type="button">انشر على الموقع</button>
      <p class="muted" style="margin:8px 0 0">التغيير بيبان على الموقع خلال دقيقتين على الأكثر. استنى شوية واعمل ريفريش للصفحة، مش تدوس «انشر» تاني.</p>
      <button class="ghost" id="fnreset" data-need-perm="fonts.edit" type="button">رجّع الخطوط الأصلية</button>
      <button class="ghost" id="fndiscard" type="button">امسح تعديلاتي</button>
      <span class="tstate" id="fnstate">—</span>
    </div>
    <div class="pub" id="fnpubout"></div>
  </section>
  </div>

  <div class="area" data-area="slider">
  <section class="card" data-perm="slider.edit,slider.publish">
    <h2>السلايدر</h2>
    <p class="muted" style="margin:0 0 12px">الشرائح اللي فوق في الرئيسية، بالترتيب اللي تحت. التعديل بيتحفظ في مسودة الأول — الموقع ما بيتغيرش غير لما تدوس «انشر على الموقع».</p>
    <div class="list" id="slist"></div>
    <p class="muted" id="sstate" style="margin:10px 0 0">—</p>
    <div style="display:flex;gap:10px;flex-wrap:wrap;margin-top:12px">
      <button class="primary" id="ssave" data-need-perm="slider.edit" type="button">احفظ في المسودة</button>
      <button id="spublish" data-need-perm="slider.publish" type="button">انشر على الموقع</button>
      <p class="muted" style="margin:8px 0 0">التغيير بيبان على الموقع خلال دقيقتين على الأكثر. استنى شوية واعمل ريفريش للصفحة، مش تدوس «انشر» تاني.</p>
      <button class="ghost" id="sreset" data-need-perm="slider.edit" type="button">رجّع الشرائح المنشورة</button>
      <button class="ghost" id="sdiscard" data-need-perm="slider.edit" type="button">امسح تعديلاتي</button>
      <span class="tstate" id="sst">—</span>
    </div>
    <div class="pub" id="spubout"></div>
    <h2 style="margin-top:22px" id="sformtitle">شريحة جديدة</h2>
    <form id="sform" class="row">
      <div class="row g2">
        <div><label for="skind">نوع الشريحة</label><select id="skind"></select></div>
        <div><label for="shref">اللينك اللي بتفتحه</label><input id="shref" dir="ltr" placeholder="#/search?delivery=ship"></div>
      </div>
      <div class="row g2">
        <div><label for="sarh">العنوان بالعربي</label><input id="sarh" maxlength="120"></div>
        <div><label for="senh">العنوان بالإنجليزي</label><input id="senh" dir="ltr" maxlength="120"></div>
      </div>
      <div class="row g2">
        <div><label for="sarcta">نص الزرار بالعربي</label><input id="sarcta" maxlength="60"></div>
        <div><label for="sencta">نص الزرار بالإنجليزي</label><input id="sencta" dir="ltr" maxlength="60"></div>
      </div>
      <div class="row g2">
        <div><label>صورة الموبايل</label><div class="drop2" id="sdropM">دوس واختار صورة<input id="sfileM" type="file" accept="image/*" hidden></div></div>
        <div><label>صورة الديسكتوب</label><div class="drop2" id="sdropD">دوس واختار صورة<input id="sfileD" type="file" accept="image/*" hidden></div></div>
      </div>
      <div id="scropBlock">
        <label>شكل الصورة على الموبايل وعلى الديسكتوب</label>
        <p class="muted" style="margin:0 0 8px">اسحب النقطة تحدد الجزء اللي يفضل ظاهر، والشريط يكبّر ويصغّر. التبديل بين الاتنين على الموقع عند ٧٦٠ بكسل.</p>
        <div class="row g2">
          <div>
            <div class="cropframe" id="scropM" data-bp="m"><img alt=""><span class="cropdot"></span></div>
            <label for="szoomM">تكبير الموبايل</label>
            <input id="szoomM" type="range" min="1" max="2.5" step="0.05" value="1">
          </div>
          <div>
            <div class="cropframe is-d" id="scropD" data-bp="d"><img alt=""><span class="cropdot"></span></div>
            <label for="szoomD">تكبير الديسكتوب</label>
            <input id="szoomD" type="range" min="1" max="2.5" step="0.05" value="1">
          </div>
        </div>
        <button class="ghost" id="scropReset" type="button">رجّع الصورة زي ما هي</button>
      </div>
      <p class="err" id="serr"></p>
      <div style="display:flex;gap:8px;flex-wrap:wrap">
        <button class="primary" id="saddbtn" type="submit">أضف الشريحة</button>
        <button class="ghost" id="scancel" type="button" hidden>إلغاء التعديل</button>
      </div>
    </form>
  </section>
  </div>

  <div class="area" data-area="gallery">
  <section class="card" data-perm="gallery.edit,gallery.publish">
    <h2>سابقة الأعمال</h2>
    <p class="muted" style="margin:0 0 12px">الصور والفيديوهات اللي في قسم سابقة الأعمال، بالترتيب اللي تحت. التعديل بيتحفظ في مسودة الأول — الموقع ما بيتغيرش غير لما تدوس «انشر على الموقع».</p>
    <div class="list" id="glist"></div>
    <p class="muted" id="gstate" style="margin:10px 0 0">—</p>
    <div style="display:flex;gap:10px;flex-wrap:wrap;margin-top:12px">
      <button class="primary" id="gsave" data-need-perm="gallery.edit" type="button">احفظ في المسودة</button>
      <button id="gpublish" data-need-perm="gallery.publish" type="button">انشر على الموقع</button>
      <p class="muted" style="margin:8px 0 0">التغيير بيبان على الموقع خلال دقيقتين على الأكثر. استنى شوية واعمل ريفريش للصفحة، مش تدوس «انشر» تاني.</p>
      <button class="ghost" id="greset" data-need-perm="gallery.edit" type="button">رجّع المنشور</button>
      <button class="ghost" id="gdiscard" data-need-perm="gallery.edit" type="button">امسح تعديلاتي</button>
      <span class="tstate" id="gst">—</span>
    </div>
    <div class="pub" id="gpubout"></div>
    <h2 style="margin-top:22px" id="gformtitle">بند جديد</h2>
    <form id="gform" class="row">
      <div class="row g2">
        <div><label for="gtype">النوع</label><select id="gtype">
          <option value="photo">صورة</option>
          <option value="video">فيديو في الموقع</option>
          <option value="fb">فيديو على فيسبوك</option>
        </select></div>
        <div><label for="gcapar">الكلام العربي (اختياري)</label><input id="gcapar" maxlength="140"></div>
      </div>
      <div class="row g2">
        <div><label for="gcapen">الكلام الإنجليزي (اختياري)</label><input id="gcapen" dir="ltr" maxlength="140"></div>
        <div><label for="gmodel">الموديل (اختياري)</label><input id="gmodel" dir="ltr" maxlength="80"></div>
      </div>
      <div class="row g2" id="gfileRow">
        <div><label id="gfileLabel">الصورة</label><div class="drop2" id="gdrop">دوس واختار صورة<input id="gfile" type="file" accept="image/*" hidden></div></div>
        <div><label for="gsrc">مسار أو لينك</label><input id="gsrc" dir="ltr" placeholder="assets/video/work-6.mp4 أو لينك فيسبوك"></div>
      </div>
      <div id="gposterRow" hidden>
        <label>صورة الغلاف (لازم للفيديو)</label>
        <div class="drop2" id="gdropP">دوس واختار صورة الغلاف<input id="gfileP" type="file" accept="image/*" hidden></div>
      </div>
      <div id="gcropBlock">
        <label>شكل الصورة على الموبايل وعلى الديسكتوب</label>
        <p class="muted" style="margin:0 0 8px">اسحب النقطة على الصورة تحدد الجزء اللي يفضل ظاهر، والشريط اللي تحتها يكبّر ويصغّر. كل مقاس ليه ضبطه لوحده، والتغيير بيبان على الموقع بعد النشر.</p>
        <div class="row g2">
          <div>
            <div class="cropframe" id="gcropM" data-bp="m"><img alt=""><span class="cropdot"></span></div>
            <label for="gzoomM">التكبير</label>
            <input id="gzoomM" type="range" min="1" max="2.5" step="0.05" value="1">
          </div>
          <div id="gcropDWrap" hidden>
            <div class="cropframe is-d" id="gcropD" data-bp="d"><img alt=""><span class="cropdot"></span></div>
            <label for="gzoomD">تكبير الديسكتوب</label>
            <input id="gzoomD" type="range" min="1" max="2.5" step="0.05" value="1">
          </div>
        </div>
        <button class="ghost" id="gcropReset" type="button">رجّع الصورة زي ما هي</button>
      </div>
      <p class="err" id="gerr"></p>
      <div style="display:flex;gap:8px;flex-wrap:wrap">
        <button class="primary" id="gaddbtn" type="submit">أضف البند</button>
        <button class="ghost" id="gcancel" type="button" hidden>إلغاء التعديل</button>
      </div>
    </form>
  </section>
  </div>

  <div class="area" data-area="sections">
    <section class="card" data-perm="sections.edit">
      <h2>الأقسام</h2>
      <div style="display:flex;gap:8px;flex-wrap:wrap;margin:0 0 12px;align-items:center">
        <button class="ghost" id="spricesOff" type="button">اقفل كل الأسعار</button>
        <button class="ghost" id="spricesOn" type="button">افتح كل الأسعار</button>
        <span class="muted" id="spricesState">—</span>
      </div>
      <p class="muted" style="margin:0 0 12px">القسم بيطلع في القائمة اللي فوق وفي منيو الموبايل، وبيفتح على صفحة بالشكل بتاع الموقع. القسم المخفي أو اللي مفيش فيه نص ولا صورة مش بيظهر في القائمة وصفحته بترجع «مش موجود».</p>
      <div class="list" id="selist"></div>
      <h2 style="margin-top:22px" id="setitle">قسم جديد</h2>
      <div class="row g2">
        <div><label for="seta">العنوان بالعربي</label><input id="seta" maxlength="120"></div>
        <div><label for="sete">العنوان بالإنجليزي (اختياري)</label><input id="sete" dir="ltr" maxlength="120"></div>
      </div>
      <div class="row g2" style="margin-top:8px">
        <div><label for="seslug">اللينك (إنجليزي، حروف وأرقام وشرطات)</label><input id="seslug" dir="ltr" placeholder="hospital-screens"></div>
        <div><label for="seorder">الترتيب في القائمة</label><input id="seorder" type="number" min="1" step="1" dir="ltr"></div>
      </div>
      <div style="margin-top:8px"><label for="setxta">النص بالعربي</label><textarea id="setxta" rows="4" maxlength="4000" style="width:100%"></textarea></div>
      <div style="margin-top:8px"><label for="setxte">النص بالإنجليزي (اختياري)</label><textarea id="setxte" rows="3" maxlength="4000" dir="ltr" style="width:100%"></textarea></div>
      <div style="margin-top:8px">
        <label>صور القسم</label>
        <div class="drop2" id="sedrop">دوس هنا واختار صورة<input id="sefile" type="file" accept="image/*" hidden></div>
        <div class="list" id="seimgs" style="margin-top:8px"></div>
      </div>
      <div style="margin-top:8px"><label for="seprice">سعر القسم (اختياري)</label><input id="seprice" maxlength="60" placeholder="سيبها فاضية ومفيش سطر سعر خالص"></div>
      <label style="display:flex;gap:8px;align-items:center;margin-top:8px"><input id="seshowprice" type="checkbox" checked style="width:auto"> اعرض سعر القسم (لو قفلته السعر بيفضل محفوظ وبس يختفي)</label>
      <div style="margin-top:16px">
        <label>عناصر القسم <span class="muted">(شاشات، إكسسوارات… من غير أي حقول عربية)</span></label>
        <div class="list" id="seitems"></div>
        <button class="ghost" id="seadditem" type="button" style="margin-top:8px">＋ زوّد عنصر</button>
      </div>
      <label style="display:flex;gap:8px;align-items:center;margin-top:12px"><input id="seon" type="checkbox" style="width:auto"> شغّل القسم (يظهر في القائمة)</label>
      <label style="display:flex;gap:8px;align-items:center;margin-top:8px"><input id="sewa" type="checkbox" checked style="width:auto"> زرار واتساب في آخر الصفحة</label>
      <div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:12px">
        <button class="primary" id="sesave" type="button">احفظ القسم</button>
        <button class="ghost" id="secancel" type="button" hidden>إلغاء التعديل</button>
        <span class="muted" id="sebusy"></span>
      </div>
      <p class="err" id="seerr"></p>
      <p class="muted" id="sehint" style="margin-top:10px"></p>
    </section>
  </div>
  <div class="area" data-area="banners">
    <section class="card" data-perm="banners.edit,banners.publish">
      <h2>البانرات</h2>
      <p class="muted" style="margin:0 0 10px">مساحات إعلانية لبانراتك انت: صورة، ولينك، ومكان بتختاره، ونطاق (كل الصفحات أو صفحة أو أكتر)، ومفتاح تشغيل. مفيش استهداف ولا جدولة. لو أكتر من بانر شغّال في نفس المكان على نفس الصفحة، اللي بيظهر هو آخر واحد اتشغّل.</p>
      <div style="display:flex;gap:10px;align-items:center;flex-wrap:wrap;margin:0 0 14px">
        <button class="ghost" id="balloff" type="button">اقفل كل البانرات</button>
        <span class="muted" id="ballstate">—</span>
      </div>
      <div class="row g2">
        <div><label for="bpos">المكان</label><select id="bpos"></select></div>
        <div><label for="bscope">النطاق</label><select id="bscope">
          <option value="all">كل الصفحات</option>
          <option value="one">صفحة واحدة</option>
          <option value="some">صفحات مختارة</option>
        </select></div>
      </div>
      <div id="bonepage" hidden style="margin-top:8px"><label for="bpage">الصفحة</label><select id="bpage"></select></div>
      <div id="bsomepages" hidden style="margin-top:8px"><label>الصفحات</label><div class="list" id="bpages"></div></div>
      <div class="row g2" style="margin-top:8px">
        <div><label for="blink">اللينك (اختياري)</label><input id="blink" dir="ltr" placeholder="https://… أو /brands"></div>
        <div><label for="btitle">اسم للبانر (بس عندك)</label><input id="btitle" maxlength="80"></div>
      </div>
      <div style="margin-top:8px">
        <label>الصورة</label>
        <div class="drop2" id="bdrop">دوس هنا واختار صورة أو فيديو البانر (PNG / JPG / WebP / MP4 / WebM)<input id="bfile" type="file" accept="image/*,video/mp4,video/webm" hidden></div>
      <div style="margin-top:8px"><label for="bposterfile">صورة الغلاف للفيديو (اختياري)</label><input id="bposterfile" type="file" accept="image/*"></div>
        <video id="bvidprev" hidden controls muted playsinline style="width:100%;max-width:420px;border-radius:12px;display:block;margin:10px 0"></video>
        <div class="cropframe is-d" id="bcrop" hidden style="margin-top:10px"><img id="bcropimg" alt=""><div class="cropdot" id="bcropdot" style="left:50%;top:50%"></div></div>
        <p class="muted" style="margin:6px 0 0">دوس على الصورة عند النقطة اللي عايزها تفضل في النص لما تتقص على الموبايل.</p>
      </div>
      <div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap;margin-top:12px">
        <button class="primary" id="bsave" type="button">احفظ البانر</button>
        <button class="ghost" id="bcancel" type="button" hidden>إلغاء التعديل</button>
        <span class="muted" id="bbusy"></span>
      </div>
      <p class="err" id="berr"></p>
      <div class="list" id="blist" style="margin-top:14px"></div>
    </section>
  </div>
  <div class="area" data-area="numbers">
    <section class="card" data-perm="views.read">
      <h2>الأرقام</h2>
      <p class="muted" style="margin:0 0 12px">الزيارات في آخر ٧ أيام وآخر ٣٠ يوم، وعدد الموديلات، وعدد سجلات الضمان. كل رقم من مصدره، ولو مصدر مش مربوط بنقول مش عارف بدل ما نحط صفر.</p>
      <div class="stats" id="nstats">
        <div class="stat"><b id="n7">—</b><span>فتحة صفحة في ٧ أيام<em id="n7d"></em></span></div>
        <div class="stat"><b id="n30">—</b><span>فتحة صفحة في ٣٠ يوم<em id="n30d"></em></span></div>
        <div class="stat"><b id="nm">—</b><span>موديل في الكتالوج<em id="nmb"></em></span></div>
        <div class="stat"><b id="nw">—</b><span>سجل ضمان<em>سجل العملاء، مش بيتنشر على الموقع</em></span></div>
      </div>
      <p class="muted" id="nnote" style="margin-top:10px"></p>
    </section>
  </div>
  <div class="area" data-area="views">
    <section class="card" data-perm="views.read">
      <h2>الحد اليومي</h2>
      <p class="muted" style="margin:0 0 10px">الموقع بيقف لو تعدّى حد كلاودفلير المجاني في اليوم. الكارت ده بيقولك إحنا فين من الحد، والزيارات النهاردة.</p>
      <div id="qbody"><p class="muted">بقرا…</p></div>
    </section>
    <section class="card" data-perm="views.read">
      <h2>السيارات الأكثر فتحاً</h2>
      <p class="muted" style="margin:0 0 10px">دي عدد مرات فتح صفحة العربية. كل مرة حد يفتح صفحة عربية بتتحسب مرة واحدة، سواء وصلها من كارت على الموقع أو من لينك حد بعتهوله. مش عدد الزوار، ومش عدد مرات الظهور.</p>
      <div style="display:flex;gap:8px;flex-wrap:wrap;margin-bottom:10px;align-items:center">
        <button class="primary" id="vw7" type="button">آخر ٧ أيام</button>
        <button class="ghost" id="vw30" type="button">آخر ٣٠ يوم</button>
        <span class="muted" id="vwtotal"></span>
      </div>
      <div class="tbox"><table><thead><tr><th>#</th><th>العربية</th><th>مرات الفتح</th></tr></thead><tbody id="vwtb"><tr><td colspan="3" class="muted">…</td></tr></tbody></table></div>
      <p class="muted" id="vwnote" style="margin-top:8px"></p>
    </section>
  </div>
  <div class="area" data-area="warranty">
  <section class="card" data-perm="cars.edit">
    <h2>سجل الضمان</h2>
    <p class="muted" style="margin:0 0 12px">كل كيت بيتفك: اسم العميل، تليفونه، العربية - ورقم اللوحة والقطع لو معروفين. السجل محفوظ في التخزين بس ومش بيتكتب في الريبو العام - نزّل الشيت عشان يبقى عندك نسخة.</p>
    <form id="wform" class="row">
      <div class="row g2">
        <div><label for="wname">اسم العميل</label><input id="wname" maxlength="80"></div>
        <div><label for="wphone">التليفون</label><input id="wphone" dir="ltr" maxlength="30" inputmode="tel"></div>
      </div>
      <div class="row g2">
        <div><label for="wplate">رقم اللوحة <span class="muted">(اختياري)</span></label><input id="wplate" maxlength="20"></div>
        <div><label for="wmodel">العربية</label><input id="wmodel" maxlength="80" list="wmodels"><datalist id="wmodels"></datalist></div>
      </div>
      <div class="row g2">
        <div><label for="wpieces">القطع اللي اتركبت <span class="muted">(اختياري)</span></label><input id="wpieces" maxlength="300" placeholder="الشاشة، الكنسول، العدادات…"></div>
        <div><label for="wat">تاريخ التركيب <span class="muted">(افتراضياً النهارده)</span></label><input id="wat" type="date"></div>
      </div>
      <div class="row g2">
        <div><label for="wyear">سنة الموديل <span class="muted">(اختياري)</span></label><input id="wyear" dir="ltr" maxlength="4" inputmode="numeric"></div>
        <div><label for="wvin">الشاسيه (VIN) <span class="muted">(اختياري)</span></label><input id="wvin" dir="ltr" maxlength="40"></div>
      </div>
      <div class="row g2">
        <div><label for="wkit">نوع الكيت <span class="muted">(اختياري)</span></label><input id="wkit" maxlength="120" placeholder="كيت الحماية الداخلية — الطقم الكامل"></div>
        <div><label for="winstaller">التركيب عند <span class="muted">(اختياري)</span></label><input id="winstaller" maxlength="80"></div>
      </div>
      <p class="muted" id="wnumline" hidden style="margin:0 0 4px"></p>
      <p class="err" id="werr"></p>
      <div style="display:flex;gap:8px;flex-wrap:wrap;align-items:center">
        <button class="primary" id="wadd" type="submit">أضف السجل</button>
        <button class="ghost" id="wcancel" type="button" hidden>إلغاء التعديل</button>
        <a class="ghost" id="wexport" href="/api/admin/warranty/export" target="_blank" rel="noopener" style="text-decoration:none;padding:8px 12px;border:1px solid var(--line2);border-radius:10px">نزّل الشيت</a>
        <span class="muted" id="wcount"></span>
      </div>
      <p class="muted" id="wmirror" style="margin:8px 0 0">السجل محفوظ هنا. نزّل الشيت عشان يبقى عندك نسخة على جهازك.</p>
    </form>
    <div style="display:flex;gap:8px;align-items:center;margin:16px 0 8px;flex-wrap:wrap">
      <input id="wsearch" maxlength="60" placeholder="دوّر برقم الضمان أو اللوحة أو التليفون أو الاسم" style="max-width:360px">
      <span class="muted" id="wfound"></span>
    </div>
    <div class="tbox"><table><thead><tr><th>رقم الضمان</th><th>التاريخ</th><th>الاسم</th><th>التليفون</th><th>اللوحة</th><th>العربية</th><th>القطع</th><th></th></tr></thead><tbody id="wtb"></tbody></table></div>
  </section>
  </div>

  <div class="area" data-area="account">
    <section class="card" id="credcard">
      <h2>بيانات الدخول</h2>
      <p class="muted" style="margin:0 0 10px">اسم المستخدم الحالي: <b id="cuser" dir="ltr" style="color:#fff">—</b></p>
      <p id="ovline" class="muted" style="margin:0 0 10px">—</p>
      <div data-need-perm="team.manage">
      <form id="unf" class="row" style="margin-bottom:18px">
        <div><label for="un">اسم المستخدم الجديد</label><input id="un" dir="ltr" autocapitalize="none" spellcheck="false" placeholder="admin"></div>
        <div><label for="unc">كلمة المرور الحالية للتأكيد</label><input id="unc" type="password" dir="ltr" autocapitalize="none" spellcheck="false"></div>
        <p class="err" id="une"></p>
        <div><button class="primary" id="unbtn" type="submit">غيّر اسم المستخدم</button></div>
      </form>
      </div>
      <h2>تغيير كلمة المرور</h2>
      <form id="pwf" class="row">
        <div><label for="pwc">كلمة المرور الحالية</label><input id="pwc" type="password" dir="ltr" autocomplete="current-password" autocapitalize="none" spellcheck="false"></div>
        <div class="row g2">
          <div><label for="pwn">الجديدة</label><input id="pwn" type="password" dir="ltr" autocomplete="new-password" autocapitalize="none" spellcheck="false"></div>
          <div><label for="pwn2">الجديدة تاني</label><input id="pwn2" type="password" dir="ltr" autocomplete="new-password" autocapitalize="none" spellcheck="false"></div>
        </div>
        <p class="muted" style="margin:0">٨ حروف على الأقل. بعد التغيير، أي جهاز تاني كان داخل بيتشال.</p>
        <p class="err" id="pwe"></p>
        <div><button class="primary" id="pwbtn" type="submit">غيّر كلمة المرور</button></div>
      </form>
    </section>
  </div>
  <div class="area" data-area="team">
    <section class="card" data-perm="team.manage">
      <h2>المستخدمين والصلاحيات</h2>
      <p class="muted" style="margin:0 0 12px">كل حد بتضيفه بياخد الأقسام اللي تعلّم عليها بس، والباقي مش بيشوفه. حسابك انت فيه كل حاجة، والنشر مقفول عليك انت بس.</p>
      <div class="list" id="ulist"></div>
      <p class="tstate" id="umsg" role="status"></p>
      <h2 style="margin-top:20px">ضيف حد</h2>
      <form id="uadd" class="row">
        <div class="row g2">
          <div><label for="unu">اسم المستخدم</label><input id="unu" dir="ltr" autocapitalize="none" spellcheck="false" placeholder="ahmed"></div>
          <div><label for="unp">كلمة مرور مؤقتة</label><input id="unp" dir="ltr" autocapitalize="none" spellcheck="false" placeholder="٨ حروف على الأقل"></div>
        </div>
        <div>
          <label>الأقسام اللي يشوفها</label>
          <div class="pchecks" id="unperm"></div>
        </div>
        <p class="err" id="uadderr"></p>
        <div style="display:flex;gap:8px;flex-wrap:wrap">
          <button class="primary" id="uaddbtn" type="submit">ضيفه</button>
          <button class="ghost" id="ugen" type="button">ولّد كلمة مرور</button>
        </div>
        <div class="pub" id="uaddout"></div>
      </form>
    </section>
  </div>

</div>
<div class="toast" id="toast"></div>

<script src="/admin-panel.js" defer></script></body></html>`;
}
