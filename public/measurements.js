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

// Seven *complete* days in India. Missing counts stay unknown. Restrict
// both sides of the D1 ratio to cohorts with a full day of follow-up.
export function lastWeek(days,now=Date.now()){
  const date=i=>new Date(now+19800000-86400000*i).toISOString().slice(0,10);
  const rows=[],window={};
  for(let i=7;i>0;i--){
    const day=date(i),n=days[day]?.['u.day'];
    const phones=Number.isSafeInteger(n)&&n>0?n:null;
    rows.push({day,phones});
    if(phones)window[day]=days[day];
  }
  const {born,back,cohorts}=fullDays(window,now);
  return {rows,born,back,cohorts};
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
  const copy=document.createElement('button'),label=document.createElement('label');
  const select=document.createElement('select'),note=document.createElement('small');
  const choices=[['','Skip this question'],['clear','Everything went smoothly'],['navigation','Finding my way'],
    ['controls','Moving or riding'],['camera','Seeing past obstacles'],['speed','The game slowed down'],['other','Somewhere else']];
  copy.className='btn small';copy.style.marginInlineStart='8px';
  label.style.cssText='display:block;margin-top:14px';label.htmlFor='testFriction';
  select.id=label.htmlFor;
  select.style.cssText='display:block;width:100%;min-height:44px;font:inherit;background:#fff5da;color:#2a160e;border-radius:8px;margin:6px 0';
  dlg.append(close,copy,label,select,note,pre);document.body.append(dlg);
  // Optional, self-reported categories only. No free text, device identifiers,
  // event logging or persisted answers. A review flag is a request for follow-up.
  const questions=[
    ['device','Where did you play?',[['a34','Galaxy A34'],['android','Other Android phone'],['ios','iPhone or iPad'],['desktop','Computer']]],
    ['neighbours','Did someone remember you?',[['yes','I noticed a memory'],['unclear','I could not tell'],['none','I did not meet anyone']]],
    ['help','Did you need help to play?',[['solo','I played without help'],['help','Someone helped me'],['stopped','I got stuck and stopped']]],
    ['again','Would you come back tomorrow?',[['yes','Yes'],['maybe','Maybe'],['no','No']]],
    ['review','What needs a second look?',[['wording','Language'],['setting','Village details'],['both','Both'],['none','Nothing I noticed']]]
  ].map(([id,title,values])=>{
    const field=document.createElement('label'), menu=document.createElement('select');
    menu.id=field.htmlFor='test-'+id;
    field.style.cssText=label.style.cssText;
    menu.style.cssText=select.style.cssText;menu.onchange=render;
    dlg.insertBefore(field,note);dlg.insertBefore(menu,note);
    return {id,title,field,menu,values:[choices[0],...values]};
  });
  let report;
  function render(){
    const answers=Object.fromEntries(questions.map(q=>[q.id,q.menu.value||null]));
    pre.textContent=JSON.stringify({...report,feedback:select.value||null,...answers},null,2);
    copy.textContent=tr('Copy report');
  }
  select.onchange=render;
  copy.onclick=async()=>{
    const text=pre.textContent;
    try{
      await navigator.clipboard.writeText(text);
      if(pre.textContent===text)copy.textContent=tr('Report copied');
    }catch{
      const range=document.createRange();range.selectNodeContents(pre);
      const sel=getSelection();sel.removeAllRanges();sel.addRange(range);
      copy.textContent=tr('Select the text to copy it');
    }
  };
  button.onclick=()=>{
    for(const {field,title,menu,values} of questions){
      const previous=menu.value;
      field.textContent=tr(title);
      menu.replaceChildren(...values.map(([id,text])=>new Option(tr(text),id)));
      menu.value=previous;
    }
    const value=select.value;
    select.replaceChildren(...choices.map(([id,text])=>new Option(tr(text),id)));
    select.value=value;
    label.textContent=tr('Where did you get stuck?');
    note.textContent=tr('Kept on this screen until you reload.');
    close.textContent=tr('Back');
    report={measured:new Date().toISOString(),build:ready.build || null,viewport:[innerWidth,innerHeight],quality:quality(),
      first_step:null,first_step_ms:null,...ready,
      village:frameReport(samples.village),ring:frameReport(samples.ring)};
    render();dlg.showModal();dlg.scrollTop=0;last=0;
  };
  document.addEventListener('visibilitychange',()=>{last=0;});
  function tick(t){
    const active=document.hidden||dlg.open||game.menuOpen||ready.frame_ms==null?null:where();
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
