// Stable IDs are saved. Every category can return to its original look.
export const rooms = [
  ['Bed', ['Rope bed','bed',0], ['Sunrise quilt','sunrise',0], ['Indigo quilt','indigo',9]],
  ['Rug', ['Bare floor','bare',0], ['Leaf weave','leaf',6], ['Harvest diamonds','harvest',12]],
  ['Wall', ['Plain wall','plain',0], ['Marigolds','flowers',5], ['Festival pennants','flags',10]],
  ['Floor', ['Earth','earth',0], ['Clay tiles','clay',15], ['Painted tiles','painted',24]]
];
export function readHouse(raw) {
  const owned = [], active = [];
  for (const [, ...items] of rooms) {
    for (const [,id,cost] of items)
      if (!cost || (Array.isArray(raw?.owned) && raw.owned.includes(id))) owned.push(id);
    active.push(items.find(([,id]) => id === raw?.active?.[active.length] && owned.includes(id))?.[1] || items[0][1]);
  }
  return {owned,active};
}

// Return a fresh pair so a failed save never consumes a coin or grants an item.
export function selectItem(raw, coins, slot, id) {
  if (!Number.isSafeInteger(coins) || coins < 0 || !Number.isInteger(slot)) return;
  const item = rooms[slot]?.slice(1).find(entry => entry[1] === id);
  if (!item) return;
  const house = readHouse(raw);
  if (!house.owned.includes(id)) {
    if (coins < item[2]) return;
    coins -= item[2];
    house.owned.push(id);
  }
  house.active[slot] = id;
  return {house:readHouse(house),coins};
}

const colours = {
  sunrise:['#a93125','#ffc656','#fff1cf'], indigo:['#253966','#96cfce','#fff0c4'],
  leaf:['#13564b','#e1ac57','#ffe5bd'], harvest:['#922942','#ffbb57','#fff1cc'],
  flowers:['#ed6c14','#ffc63c','#577432'], flags:['#177776','#e55237','#ffd364'],
  clay:['#a65737','#cd8255','#663c2c'], painted:['#345a66','#f1cc91','#28434d']
};
function pattern(c,w,h,id) {
  const [base,gold,cream] = colours[id];
  const rect = (x,y,a,b,col) => { c.fillStyle=col; c.fillRect(x,y,a,b); };
  const diamond = (x,y,r,col) => {
    c.save(); c.translate(x,y); c.rotate(Math.PI/4); rect(-r,-r,2*r,2*r,col); c.restore();
  };
  rect(0,0,w,h,base);
  if (id==='clay'||id==='painted') {
    for (let y=0;y<h;y+=64) for (let x=0;x<w;x+=64) {
      rect(x,y,64,64,cream);
      rect(x+2,y+2,61,61,id==='clay' && (x+y)%128 ? gold : base);
      if (id==='painted') {
        diamond(x+32,y+32,21,gold); diamond(x+32,y+32,16,base);
        for (const d of [-9,9]) {
          diamond(x+32+d,y+32,5,gold); diamond(x+32,y+32+d,5,gold);
        }
      }
    }
    return;
  }
  for (const edge of [0,h]) {
    c.save(); c.translate(0,edge); if (edge) c.scale(1,-1);
    rect(0,5,w,5,cream); rect(0,14,w,19,gold); rect(0,37,w,3,cream);
    for (let x=8;x<w;x+=16) diamond(x,23,5,base);
    c.restore();
  }
  for(let x=32;x<w;x+=64) {
    diamond(x,h/2,23,cream); diamond(x,h/2,18,gold); diamond(x,h/2,12,base);
    diamond(x,h/2,5,cream);
    for (const sign of [-1,1]) {
      diamond(x+32,h/2+sign*32,14,gold);
      diamond(x,h/2+sign*51,9,cream);
    }
  }
  for (let y=0;y<h;y+=4) rect(0,y,w,1,'#16091430');
}

// One small texture per visible textile. Objects are built on demand and reused.
function furnishings(C,room,bedX,bedZ) {
  const T=C.THREE, cache=new Map(), shown=[];
  function make(id,slot) {
    if (!colours[id]) return null;
    let object;
    if (slot===2) {
      // Hang above the mural, well clear of the lamp and the doorway.
      const parts=[];
      for (let i=-13;i<=13;i++) {
        const x=i*.22, y=2.55-.21*Math.abs(Math.sin(i*Math.PI/6.5));
        const flag=id==='flags', g=flag ? new T.ConeGeometry(.125,.27,4).rotateZ(Math.PI) : new T.DodecahedronGeometry(.12);
        g.translate(x,y,-2.64);
        const colour=new T.Color(colours[id][(i+15)%3]), rgb=new Float32Array(g.attributes.position.count*3);
        for(let n=0;n<rgb.length;n+=3) colour.toArray(rgb,n);
        g.setAttribute('color',new T.BufferAttribute(rgb,3)); parts.push(g);
      }
      object=new T.Mesh(C.mergeGeometries(parts),C.Mat({vertexColors:true}));
      parts.forEach(g=>g.dispose());
    } else {
      const [x,y,z,w,d] = slot===0 ? [bedX+.3,.518,bedZ,1.27,.94] :
        slot===1 ? [0,.022,.63,2.9,1.78] : [0,.009,0,7,5.6];
      const map=C.canvasTex(512,slot===3?512:256,(...args)=>pattern(...args,id));
      object=new T.Mesh(new T.PlaneGeometry(w,d).rotateX(-Math.PI/2),C.Mat({map,roughness:1}));
      object.position.set(x,y,z);
    }
    C.kit.shade(object.material,{room:true});
    object.name='Home '+id;
    room.add(object);
    return object;
  }
  return ids=>ids.forEach((id,slot)=>{
    if (shown[slot]) shown[slot].visible=false;
    if (!cache.has(id)) cache.set(id,make(id,slot));
    shown[slot]=cache.get(id);
    if (shown[slot]) shown[slot].visible=true;
  });
}

export function decorate(C,S,room,bedX,bedZ,farm,tr,snapCam) {
  const {game,$,meta}=C;
  const show=furnishings(C,room,bedX,bedZ);
  let saved=readHouse(meta.house), slot=0, choice;
  show(saved.active);
  const ui=document.createElement('dialog');
  ui.id='homeDecor'; ui.setAttribute('aria-labelledby','decorTitle');
  ui.innerHTML=`<style>
  #decorateBtn,#homeDecor {background:#fff1d0;color:#4a1f0c;border:1px solid #dbad64;font:600 15px var(--font-ui)}
  #decorateBtn {position:fixed;z-index:5;top:calc(62px + env(safe-area-inset-top));left:14px;border-radius:22px;padding:10px 16px;cursor:pointer}
  #homeDecor {box-sizing:border-box;position:fixed;inset:0 max(12px,env(safe-area-inset-right)) 0 auto;margin:auto 0;width:min(320px,42vw);max-height:94dvh;overflow:auto;touch-action:pan-y;padding:14px;border-radius:20px;box-shadow:0 12px 36px rgba(150, 72, 12, .2)}
  #homeDecor::backdrop {background:rgba(255, 205, 96, .55)}
  #homeDecor header,#decorTabs,#homeDecor button {display:flex;align-items:center;gap:7px}
  #homeDecor header {justify-content:space-between;margin-bottom:10px}
  #decorTitle {font:400 23px var(--font-display)}
  #decorBalance {color:#a63608}
  #homeDecor button {font:inherit;cursor:pointer;background:rgba(214, 104, 24, .06);color:inherit;border:1px solid transparent;border-radius:10px;min-height:42px;padding:5px 9px}
  #homeDecor button:focus-visible {outline:2px solid white}
  #decorTabs {gap:3px;margin-bottom:9px}
  #decorTabs button {flex:1;justify-content:center;font-size:14px;padding:3px}
  #decorTabs button[aria-pressed=true],#homeDecor #decorApply {background:#ffbd57;color:#292012}
  #decorItems button {width:100%;margin-top:5px}
  #decorItems button[aria-pressed=true] {border-color:#ffc264;background:#ffe7b8}
  #decorItems i {flex:none;width:25px;height:25px;border-radius:6px;border:1px solid rgba(190, 92, 24, .38)}
  #decorItems small {margin-left:auto;color:#a63608}
  #homeDecor #decorApply {width:100%;justify-content:center}
  #homeDecor #decorApply:disabled {background:rgba(214, 104, 24, .09);color:rgba(74, 31, 12, .85)}
  #decorNote {display:block;font-size:13px;min-height:18px;padding:7px 0}
  html.decorating :is(.hud,#prompt,#hint,#toast,#controls,#joyGhost) {visibility:hidden}
  @media (max-height:410px) {#homeDecor {padding:9px;font-size:14px} #homeDecor header,#decorTabs {margin-bottom:4px}}
  @media (orientation:portrait) {
    #homeDecor {inset:auto 0 max(8px,env(safe-area-inset-bottom));width:min(96vw,410px);max-height:48dvh;margin:0 auto;padding:10px}
  }
  </style>
  <header><span id="decorTitle"></span><span id="decorBalance"></span><button id="decorClose">✕</button></header>
  <div id="decorTabs"></div><div id="decorItems"></div>
  <output id="decorNote"></output><button id="decorApply"></button>`;
  const entry=document.createElement('button');
  entry.id='decorateBtn'; entry.hidden=true;
  document.body.append(entry,ui);
  const apply=$('decorApply'),note=$('decorNote');
  function button(parent,label,fn) {
    const b=document.createElement('button');
    b.textContent=label; b.onclick=fn; $(parent).append(b); return b;
  }
  const tabs=rooms.map(([name],i)=>button('decorTabs',tr(name),()=>browse(i)));
  function preview(id) {
    choice=id;
    const ids=saved.active.slice(); ids[slot]=id; show(ids);
    const selected=saved.active[slot]===id;
    const cost=saved.owned.includes(id)?0:rooms[slot].slice(1).find(entry=>entry[1]===id)[2];
    apply.disabled=selected || cost>farm.balance();
    apply.textContent=selected?tr('In use'):cost?tr('Buy and use')+' · '+cost:tr('Use');
    note.textContent=cost>farm.balance()?tr('Sell crops at the market for coins'):selected?'':tr('Preview');
    for(const b of $('decorItems').children) b.setAttribute('aria-pressed',b.dataset.item===id);
  }
  function browse(i) {
    slot=i;
    tabs.forEach((b,n)=>{ b.textContent=tr(rooms[n][0]); b.setAttribute('aria-pressed',n===slot); });
    $('decorBalance').textContent=farm.balance()+' '+tr('coins');
    $('decorItems').replaceChildren();
    for (const [name,id,cost] of rooms[i].slice(1)) {
      const b=button('decorItems',tr(name),()=>preview(id));
      b.dataset.item=id;
      const chip=document.createElement('i'), price=document.createElement('small');
      const palette=colours[id]||['#805937','#c0a67d','#d4ba87'];
      chip.style.background='linear-gradient(135deg,'+palette.join(',')+')';
      price.textContent=saved.active[i]===id?'✓':saved.owned.includes(id)?tr('Owned'):cost+' '+tr('coins');
      b.prepend(chip); b.append(price);
    }
    preview(saved.active[i]);
  }
  apply.onclick=()=>{
    const next=selectItem(saved,farm.balance(),slot,choice);
    if (!next || apply.disabled) return;
    const old=meta.house;
    meta.house=next.house;
    if (!farm.spend(farm.balance()-next.coins)) {
      meta.house=old; note.textContent=tr('Could not save. Try again.'); return;
    }
    C.track?.('house.set');
    saved=next.house; browse(slot); note.textContent=tr('Saved');
    C.sfx.thud?.(.4);
  };
  function close() {
    if (!ui.open) return false;
    ui.close(); document.documentElement.classList.remove('decorating');
    show(saved.active); S.mode='walk'; S.lock=.2; S.act=false;
    snapCam(); return true;
  }
  entry.onclick=()=>{
    if (!S.inside || S.mode!=='walk' || S.dlg || game.menuOpen || entry.hidden) return;
    S.mode='decorate'; S.act=false; entry.hidden=true; C.track?.('house.open');
    $('decorTitle').textContent=tr('My house'); $('decorClose').setAttribute('aria-label',tr('Close'));
    document.documentElement.classList.add('decorating');
    ui.showModal(); browse(0); snapCam();
  };
  $('decorClose').onclick=close;
  ui.oncancel=e=>{e.preventDefault();close();};
  addEventListener('keydown',e=>{
    if (!ui.open) return;
    e.stopImmediatePropagation();
    if(e.code==='Escape'){e.preventDefault();close();}
  },true);
  return {
    close,
    guest(ids){
      // A visit borrows only the four visible swatches, never the inventory.
      show(ids?rooms.map((row,i)=>row[ids[i]+1]?.[1]||row[1][1]):saved.active);
    },
    stop(){close();show(saved.active);entry.hidden=true;},
    update(available) {
      if (entry.hidden===!available) return;
      if (available) entry.textContent=tr('Decorate');
      entry.hidden=!available;
    },
    camera(pos,look,portrait) {
      const [x,y,z,distance]=[[bedX,.55,bedZ,3.3],[0,.1,.63,4.4],[0,2,-2.6,5],[0,.25,0,6]][slot];
      // Offset the focus to leave the preview clear of the controls.
      const d=distance*(portrait?Math.max(1,innerHeight/innerWidth*.69):1);
      const dx=portrait?0:d*Math.min(320,innerWidth*.42)/innerHeight*.48;
      const dy=portrait?d*.24:0;
      look.set(x+dx,y-dy*(slot===2?.96:.68),z+dy*(slot===2?.27:.74)).add(room.position);
      pos.copy(look); pos.y+=d*(slot===2?.27:.74); pos.z+=d*(slot===2?.96:.68);
    }
  };
}
