import {cycle,weekAt,weekStart,seasonIndex,seasonAt} from './season-cycle.js';
import {crops} from './economy.js';

// A small woodcut of the same hamlet in four seasons. The illustration
// uses no fetched assets, animation, player strings or game random numbers.
function landscape(i){
  const [sky,haze,ridge,shade,green,field,light]=[
    ['#86b6ce','#ffedd4','#799599','#205054','#48817b','#e8bd48','#fff0aa'],
    ['#ff9450','#ffe281','#bf6547','#63382d','#ac542e','#ec9944','#ffce62'],
    ['#416682','#a6d6d3','#42818a','#124345','#258361','#79aa4c','#cbdc68'],
    ['#f07d49','#ffe7ae','#864843','#593332','#9e532a','#edaa2b','#fff098']
  ][i];
  const repeat=(n,draw)=>Array.from({length:n},(_,j)=>draw(j)).join('');
  const tree=(x,y,k)=>`<g transform="translate(${x},${y}) scale(${k})">
    <path fill="${shade}" d="M-5 2L-3-32L-27-49L-1-38L5-69L5-28L26-49L6-23L8 2Z"/>
    ${repeat(8,j=>`<circle cx="${Math.sin(j*2)*25}" cy="${-66+Math.cos(j*2)*14}" r="${18+j%3*3}" fill="${j<4?shade:green}"/>`)}
    ${repeat(28,j=>`<ellipse cx="${Math.sin(j*17)*32}" cy="${-68+Math.cos(j*3.7)*18}" rx="3" ry="1.8" fill="${i===1?'#ff7548':field}" opacity=".8"/>`)}</g>`;
  const house=(x,y,k)=>`<g transform="translate(${x},${y}) scale(${k})">
    <path fill="#f6d191" d="M-43 0v-34h82V0Z"/><path fill="#b74a2e" d="M-43 0v-9h82V0Z"/>
    <path fill="#542a2a" d="M-33 0v-23h13V0ZM6-14v-9h10v9ZM26 0v-23h5V0Z"/>
    <path fill="#7c372b" d="M-51-29l17-20h63l20 20Z"/><path fill="#c4572f" d="M-51-32l17-19h54l8 19Z"/>
    ${repeat(10,j=>`<path stroke="#fa9650" d="M${-34+j*5.8}-50l${j*2.1-13} 17"/>`)}
    <path stroke="#402731" stroke-width="3" d="M-53-30h104"/></g>`;
  return `<svg viewBox="0 0 420 147" aria-hidden="true">
    <linearGradient id="yearSky" x2="0" y2="1"><stop stop-color="${sky}"/><stop offset="1" stop-color="${haze}"/></linearGradient>
    <path fill="url(#yearSky)" d="M0 0h420v100H0z"/>
    ${i===2?`<path fill="#324e62" d="M0 38Q40 30 61 17Q86 32 135 17Q161 37 208 19Q252 55 303 23Q350 49 420 24V0H0Z"/>`:
      `<circle cx="136" cy="${i===1?31:52}" r="23" fill="#fff8cd"/>`}
    <path fill="${ridge}" d="M0 26Q57 30 113 73Q160 63 197 41Q247 68 270 53Q303 33 328 46L420 17V99H0Z"/>
    <path fill="${shade}" opacity=".76" d="M0 58Q37 39 104 77Q169 65 219 80Q300 40 377 70L420 45V98H0Z"/>
    ${repeat(22,j=>tree(j*21,94,.16+.11*Math.cos(j)))}
    ${i===0?'<path fill="#f9f6dd" opacity=".54" d="M0 64Q65 55 176 74T420 56v38H0Z"/>':''}
    <path fill="${field}" d="M0 90h420v57H0Z"/>
    ${repeat(9,j=>`<path d="M${j*58-55} 150L${j*27+55} 91" stroke="${light}" stroke-width="4"/>`)}
    <path fill="${shade}" d="M105 91Q199 83 420 74V147H254Q125 133 280 116T105 91"/>
    <path fill="${green}" d="M185 96Q287 86 420 89V147H291Q176 139 300 122T185 96"/>
    ${house(210,92,.67)}${tree(379,106,1.06)}${house(292,100,1.11)}
    <path fill="#f6ce89" d="M256 99Q342 114 242 125T235 147H133Q129 133 214 126T264 99Z"/>
    ${tree(26,103,.79)}
    <path fill="${shade}" d="M0 117Q60 112 127 147H0ZM305 147Q342 122 420 111V147Z"/>
    ${repeat(62,j=>{
      const x=j%2?j*1.64:420-j*1.64, y=122+j*.45-Math.sin(17*j)*10;
      return `<path stroke="${green}" stroke-width="2.3" fill="none" d="M${x} 149Q${x} 129 ${x-7} ${y}"/>
        <ellipse fill="${j%3?light:field}" cx="${x-7}" cy="${y}" rx="2.2" ry="${i===3?9:3.3}" transform="rotate(-31 ${x-7} ${y})"/>`;
    })}
    ${i===2?repeat(94,j=>`<path stroke="#daf6ed" opacity=".62" d="M${(j*149)%435} ${(j*31)%149}l-5 11"/>`):
      repeat(3,j=>`<path fill="none" stroke="${shade}" stroke-width="1.6" d="M${176+17*j} ${18+6*(j%2)}q5 0 7 5q3-5 7-5"/>`)}
  </svg>`;
}

const tips=[
  ['Morning mist and a light breeze','Look for neighbours talking in the winter sun.'],
  ['Hot winds and a brief shower','Neighbours fetch water and rest in the shade.'],
  ['Thunderstorms and evening rain','Watch for field work between showers and visits to nearby doorsteps.'],
  ['Light drizzle and clear evenings','Follow the grain carriers from the fields to the market.']
];

export function almanac(C,W,tr,games,awards,lang){
  const {$,game}=C;
  const launch=document.createElement('button');
  launch.type='button';launch.id='seasonOpen';launch.className='btn';launch.onclick=open;
  function labels(){
    launch.textContent=tr(seasonAt().name)+' · '+tr('Calendar')+' →';
    $('gatherTitle').append(launch);
  }
  let ui,timer,base;
  function close(){
    if(!ui?.open)return false;
    clearInterval(timer);ui.close();return true;
  }
  function open(){
    if(!ui){
      ui=document.createElement('dialog');ui.id='almanac';ui.setAttribute('aria-labelledby','yearTitle');
      ui.innerHTML=`<header><b id="yearTitle"></b><button id="yearClose">×</button></header>
        <nav></nav><figure></figure><article aria-live="polite"></article>`;
      document.body.append(ui);
      $('yearClose').onclick=close;
      ui.oncancel=e=>{e.preventDefault();close();};
      ui.onkeydown=e=>{
        if(e.code==='Escape'||e.code==='KeyP'){e.preventDefault();e.stopPropagation();close();}
      };
    }
    $('yearTitle').textContent=tr('Village calendar');
    $('yearClose').setAttribute('aria-label',tr('Close'));
    base=weekAt();draw(0);ui.showModal();ui.scrollTop=0;
    timer=setInterval(()=>{if(weekAt()!==base){base=weekAt();draw(0);if(game.menuOpen)C.refreshDirectory();}},1000);
  }
  function draw(offset){
    const week=base+offset, index=seasonIndex(week), s=cycle[index], data=awards();
    const date=new Intl.DateTimeFormat(lang(),{timeZone:'Asia/Kolkata',month:'short',day:'numeric'});
    const nav=ui.querySelector('nav'), body=ui.querySelector('article');
    const add=(parent,tag,text)=>{
      const el=document.createElement(tag);el.textContent=text;parent.append(el);return el;
    };
    nav.replaceChildren();body.replaceChildren();
    for(let j=0;j<4;j++){
      const k=seasonIndex(base+j), item=cycle[k];
      const b=add(nav,'button',tr(item.name));
      b.setAttribute('aria-pressed',String(j===offset));
      b.style.setProperty('--ribbon','#'+item.colour.toString(16));
      add(b,'small',j?date.format(weekStart(base+j)):tr('This week'));
      if(data.ribbons&(1<<k))b.className='earned';
      b.onclick=()=>{draw(j);nav.children[j].focus({preventScroll:true});};
    }
    ui.querySelector('figure').innerHTML=landscape(index);
    const line=add(body,'h2',tr(s.name));
    add(line,'small',date.format(weekStart(week))+' – '+date.format(weekStart(week+1)-1));
    const crop=s.id==='harvest'?tr('All crops'):tr(crops[s.crop].name);
    add(body,'strong',crop+' · '+tr('20% less growing time'));
    add(body,'p',tr('Weather')+' → '+tr('Auto')+' · '+tr(tips[index][0]));
    add(body,'p',tr(tips[index][1]));
    const box=add(body,'section',''), sewn=!!(data.ribbons&(1<<index));
    add(box,'b',sewn?'✓ '+tr('Ribbon on your farm'):tr('Earn a farm ribbon'));
    add(box,'p',s.game?tr(games.find(g=>g[0]===s.game)[2]):tr('Finish all three games in one harvest week.'));
    const row=add(box,'div','');
    games.forEach(([id,name],i)=>{
      if(s.game&&s.game!==id)return;
      const done=s.game?sewn:data.round?.week===week&&(data.round.mask&(1<<i));
      const play=!offset&&game.menuOpen&&W.routes.canTravel();
      const b=add(row,play?'button':'span',(done?'✓ ':'')+tr(name)+(play?' →':''));
      if(play)b.onclick=()=>{
        if(weekAt()!==week){base=weekAt();draw(0);return;}
        close();$('play-'+id).click();
      };
    });
    add(body,'footer',tr('Seasons turn on Mondays at midnight, India time.'));
  }
  return {labels,open,close};
}
