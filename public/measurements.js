// Read aggregate counts without matching adjacent rows across a missing day.
export function fullDays(days,now=Date.now()){
  const iso=ms=>new Date(ms).toISOString().slice(0,10);
  const today=iso(now+19800000);
  const dates=Object.keys(days).filter(d=>/^\d{4}-\d\d-\d\d$/.test(d)&&d<today).sort();
  let born=0,back=0,cohorts=0,shared=0,cards=0;
  for(const d of dates){
    const next=iso(Date.parse(d)+86400000);
    if(days[d]['u.new']>0 && days[d]['u.day']>=days[d]['u.new'] && next<today && days[next]?.['u.day']>0){
      const r=days[next]['u.back']||0;
      if(r<=days[d]['u.new'] && r<=days[next]['u.day']){born+=days[d]['u.new'];back+=r;cohorts++;}
    }
    if(days[d]['keep.eligible']>0 && (days[d]['keep.sent']||0)<=days[d]['keep.eligible']){
      shared+=days[d]['keep.sent']||0;
      cards+=days[d]['keep.eligible'];
    }
  }
  return {born,back,cohorts,shared,cards};
}

export function frameReport(values){
  if(!values.length)return null;
  const sorted=Array.from(values).sort((a,b)=>a-b);
  const ms=sorted.reduce((a,b)=>a+b,0);
  return {frames:values.length,seconds:+(ms/1000).toFixed(1),fps:+(1000*values.length/ms).toFixed(1),
    p95_ms:+sorted[Math.ceil(values.length*.95)-1].toFixed(1),worst_ms:+sorted[sorted.length-1].toFixed(1),
    stalls_over_100ms:sorted.filter(t=>t>100).length};
}

// Explicit device checks only. Samples stay in memory. Reload to start over.
export function measureDevice({game,where,tr,quality,ready}){
  const samples={village:[],ring:[]};
  const button=document.createElement('button');
  button.id='deviceReport';
  button.style.cssText='position:fixed;z-index:7;bottom:max(4px,env(safe-area-inset-bottom));left:50%;transform:translateX(-50%);font:600 13px system-ui;min-height:44px;background:#102b24ed;color:#fff5da;border:1px solid #edbd78;border-radius:14px;padding:6px 12px;pointer-events:auto;';
  button.textContent=tr('Frame report');
  document.body.append(button);
  let last=0,scene=null,shown=0;
  const dlg=document.createElement('dialog');
  dlg.id='fpsReport';
  dlg.style.cssText='width:min(88vw,460px);max-height:75dvh;overflow:auto;background:#2a160e;color:#fff4da;border:1px solid #e5b369;border-radius:15px;touch-action:pan-y;pointer-events:auto';
  const close=document.createElement('button'),pre=document.createElement('pre');
  close.className='btn small';close.textContent=tr('Back');close.onclick=()=>dlg.close();
  pre.style.cssText='white-space:pre-wrap;user-select:text;touch-action:pan-y';
  dlg.append(close,pre);document.body.append(dlg);
  button.onclick=()=>{
    pre.textContent=JSON.stringify({measured:new Date().toISOString(),viewport:[innerWidth,innerHeight],quality:quality(),...ready,
      village:frameReport(samples.village),ring:frameReport(samples.ring)},null,2);
    dlg.showModal();last=0;
  };
  document.addEventListener('visibilitychange',()=>{last=0;});
  function tick(t){
    const active=document.hidden||dlg.open||game.menuOpen?null:where();
    if(active && active===scene && last>0 && t>last){
      const v=samples[active];
      if(v.length<3600)v.push(t-last);
      if(t-shown>=1000){
        shown=t;
        button.textContent=tr('Frame report')+' · '+v.length+'/3600';
      }
    }
    scene=active;last=t;
    requestAnimationFrame(tick);
  }
  requestAnimationFrame(tick);
}
