function cdp(ws,m,p){return new Promise((res,rej)=>{const id=++cdp._id;const on=(ev)=>{const x=JSON.parse(ev.data);if(x.id===id){ws.removeEventListener('message',on);x.error?rej(new Error(JSON.stringify(x.error))):res(x.result);}};ws.addEventListener('message',on);ws.send(JSON.stringify({id,method:m,params:p}));});}
cdp._id=0; const sleep=ms=>new Promise(r=>setTimeout(r,ms));
(async()=>{
  const list=await (await fetch('http://127.0.0.1:9225/json/list')).json();
  const page=list.find(t=>t.type==='page'); const ws=new WebSocket(page.webSocketDebuggerUrl);
  await new Promise(r=>ws.addEventListener('open',r)); await cdp(ws,'Page.enable');
  const ev=async(e)=>{const r=await cdp(ws,'Runtime.evaluate',{expression:e,returnByValue:true,awaitPromise:true});return r.result?r.result.value:null;};
  await cdp(ws,'Emulation.setDeviceMetricsOverride',{width:1440,height:900,deviceScaleFactor:1,mobile:false});
  await cdp(ws,'Page.navigate',{url:'http://127.0.0.1:8126/inshield-site/index.html?v=1752#/'}); await sleep(4500);
  const out=await ev(`(async()=>{
    var cat=await (await fetch('/inshield-site/assets/data/catalogue.json?v=1752')).json();
    var D=window.INSHIELD_DIAGRAM;
    var rows=[];
    cat.brands.forEach(function(b){ b.models.forEach(function(m){
      (m.kitRows||[]).forEach(function(r){ rows.push({row_id:b.id+'/'+m.id+'#'+(r.v||''), m:m, r:r}); });
    });});
    var res={total:rows.length, pass:0, fail:[]};
    var host=document.createElement('div');
    rows.forEach(function(x){
      var pieces=(x.r.draw||[]).slice();
      var html=D.render(x.m,{lang:'ar',active:pieces,badges:true,big:true,mark:true});
      host.innerHTML=html;
      var lit=[].map.call(host.querySelectorAll('.dg-slot.is-on'),function(g){return g.getAttribute('data-slot');});
      var badges=host.querySelectorAll('.dg-nums').length;
      var okBadge=(badges===pieces.length);
      var okLit=(lit.length===pieces.length)&&lit.every(function(id){return pieces.indexOf(id)!==-1;});
      if(okBadge&&okLit) res.pass++; else res.fail.push({row:x.row_id,badges:badges,want:pieces.length,lit:lit.join(';')});
    });
    return JSON.stringify({total:res.total,pass:res.pass,failCount:res.fail.length,fail:res.fail.slice(0,12)});
  })()`);
  console.log(out);
  ws.close(); process.exit(0);
})().catch(e=>{console.error('ERR',e.message);process.exit(1);});
