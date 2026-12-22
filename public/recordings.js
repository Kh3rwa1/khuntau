// Empty until permission and community review are documented. Only public
// credit and opaque approval references belong here. See docs/RECORDINGS.md.
export const clips=[];
export function eligible(c){
  return !!c && typeof c.file==='string' && /^[a-z0-9-]+\.mp3$/.test(c.file) &&
    [c.credit,c.permission,c.review].every(v=>typeof v==='string'&&v.trim()) &&
    (['dhamsa','madalHi','madalLo'].includes(c.cue) ||
      (c.language==='sat' && c.speakerConsent===true && /^voice\.[a-zA-Z0-9]+\.\d+$/.test(c.cue)));
}

export function player(audio,entries=clips){
  const catalog=new Map(entries.filter(eligible).map(c=>[c.cue,c]));
  const cache=new Map(), running=new Set();
  let current=null;
  function stop(){
    if(current){current.stop();current=null;}
  }
  function enable(kind,on){
    if(!on){
      for(const [cue,src] of running)if(kind===group(cue))src.stop();
      if(kind==='voice')stop();
    }
    for(const [cue,c] of catalog){
      if(group(cue)!==kind)continue;
      if(!on){cache.delete(cue);continue;}
      if(cache.has(cue))continue;
      const slot={};cache.set(cue,slot);
      fetch('audio/'+c.file).then(r=>r.ok?r.arrayBuffer():Promise.reject())
        .then(data=>audio.ctx.decodeAudioData(data)).then(b=>slot.buf=b)
        .catch(()=>{if(cache.get(cue)===slot)cache.delete(cue);});
    }
  }
  const group=cue=>cue.startsWith('voice.')?'voice':'drum';
  function play(cue,when=audio.ctx.currentTime){
    const buf=cache.get(cue)?.buf;
    if(audio.muted||!buf)return false;
    const src=audio.ctx.createBufferSource(), voice=group(cue)==='voice';
    src.buffer=buf;src.connect(voice?audio.sfxBus:audio.drumBus);
    if(voice){stop();current=src;}
    const entry=[cue,src];running.add(entry);
    src.onended=()=>{running.delete(entry);src.disconnect();if(current===src)current=null;};
    src.start(when);return true;
  }
  return {enable,stop,play,group,catalog};
}

export function install(audio){
  const pack=player(audio);
  for(const kind of ['voice','drum']){
    const available=[...pack.catalog.values()].filter(c=>pack.group(c.cue)===kind);
    if(!available.length)continue;
    const key='khuntau-clips-'+kind;
    const row=document.createElement('label'),box=document.createElement('input');
    box.type='checkbox';row.className='set';
    const hi=localStorage.getItem('khuntau-lang')==='hi';
    row.append(kind==='voice'?(hi?'संताली आवाज़ें':'Santali voices'):(hi?'वाद्य रिकॉर्डिंग':'Instrument recordings'),box);
    const names=document.createElement('small');
    names.textContent=[...new Set(available.map(c=>c.credit))].join(', ');row.append(names);
    document.getElementById('setBox').append(row);
    box.checked=localStorage.getItem(key)==='1';
    if(box.checked)pack.enable(kind,true);
    box.onchange=()=>{pack.enable(kind,box.checked);try{localStorage.setItem(key,+box.checked);}catch{}};
  }
  return pack;
}
