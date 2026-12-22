import {dayOf} from './farm.js';
// The original story has no calendar gates or currency rewards.
// Store one checkpoint and two decisions. Leaving a dialogue makes no choice.
export const chapters = [
  ['Meet Mina by the field', 'Mina',
    'Still keeping my place on the bench? I came home last night. The storm got here first.',
    ['I kept your seat for years.', 'You stopped writing. Why?']],
  ['Hear Gogo’s wish in the yard', 'Gogo',
    'I kept all your drawings. I want a dry seat by the window to try drawing the hills myself.',
    ['I’ll fix the bench.']],
  ['Ask Maino about her calf', 'Maino',
    'The fence came down. My calf ran towards the pond. She knows the sound of this tin cup.',
    ['Take the cup']],
  ['Find the calf by the pond', 'Mina',
    'There! Under those branches. Tap the cup gently. I’ll hold them up.',
    ['Free the calf']],
  ['Lead the calf back to Maino', 'Maino',
    'Look at that wet nose! I’ve been walking the lanes all night. Here, take the boards from the old fence.',
    ['Bring the boards to Dumni']],
  ['Meet Dumni at the damaged stall', 'Dumni',
    'You promised Gogo a seat. I promised the stall holders a roof. Who gets the long boards?',
    ['Give Gogo the bench first.', 'Cover the stall first.']],
  ['Repair the market roof', 'Dumni',
    'Hold this end. A little higher. There! Now we can open again.',
    ['Tie down the roof']],
  ['Build Gogo’s seat in the yard', 'Gogo',
    'Slide the plank a little to the left. There. I can see the last blue hill.',
    ['Set the seat in place']],
  ['Return to Mina in the yard', 'Mina',
    'I found two pencils in the old box. Shall we see what Gogo drew?',
    ['Open the sketchbook']]
];
export const endings=[
  'Gogo drew three people squeezed onto one bench. Mina stayed to colour the hills. Dumni left her hammer by the gate and went home early.',
  'The stall opened before sunset. Dumni brought tea to the new seat. Mina turned the page and drew the three of you together.',
  'Gogo handed you a drawing of two empty seats. Mina left a letter on hers. For once, you let her finish before you answered.',
  'Dumni signed the repaired roof in pencil. Under it Mina admitted she was afraid to come home. You saved her a seat for tomorrow.'
];
export function checkpoint(raw){
  const n=raw?.step;
  if(!Number.isInteger(n)||n<0||n>9)return {step:0};
  if(n>0 && ![0,1].includes(raw.friend) || n>5 && ![0,1].includes(raw.boards))return {step:0};
  return {step:n,...(n?{friend:raw.friend}:{}),...(n>5?{boards:raw.boards}:{})};
}
export function sceneFor(raw){
  const {step,boards,friend}=checkpoint(raw);
  const i=(step===6 || step===7) && !boards ? 13-step : step;
  if(i===9)return {index:i,ending:endings[friend*2+boards]};
  const [task,who,text,options]=chapters[i];
  let line=text;
  if(step===6 || step===7){
    if(i===6 && !boards)line='We lost a morning of trade. I’m still cross with you. Pass the short planks. We’ll make them fit.';
    if(i===7 && boards)line='I waited all afternoon. Then Dumni came with the offcuts. Two short pieces will do just fine.';
  }
  if(step===8 && friend)line='I wrote six letters. None felt good enough to send. Can I show you one now?';
  return {index:i,task,who,line,options};
}
export function choosePage(C,raw,choice,now=Date.now()){
  const state=checkpoint(C.meta.afterRain);
  if(state.step!==raw.step || !Number.isInteger(choice) || !sceneFor(state).options?.[choice])return false;
  const before=C.meta.afterRain;
  if(!state.step)state.friend=choice;
  if(state.step===5)state.boards=choice;
  state.step++;
  if(state.step===9)state.lastVisit=dayOf(null,now);
  C.meta.afterRain=state;
  if(!C.saveMeta()){C.meta.afterRain=before;return false;}
  C.backupProgress?.();return true;
}

// Later visits use local calendar days. A save made before visits existed
// can start on its next trip to the journal without replaying the rescue.
export function nextVisit(raw,now=Date.now()){
  const s=checkpoint(raw);
  if(s.step!==9)return null;
  const visit=[1,2,3].includes(raw.visits)?raw.visits:0;
  const day=dayOf(raw.lastVisit,now);
  if(visit===3)return {done:true,subject:raw.dog===1?1:0};
  if(Number.isSafeInteger(raw.lastVisit)&&day<=raw.lastVisit&&raw.lastVisit-day<=7)return {tomorrow:true};
  if(!visit)return {visit,index:0,who:'Mina',task:'Take a pencil to the field',feeling:s.friend?-.18:.78,
    line:s.friend?'I brought the six letters. Let’s put a drawing in the seventh. Who should I draw?':
      'You kept my seat. I saved the first page for you. Who should we draw?',
    options:['Maino’s calf','The yard dog']};
  if(visit===1)return {visit,index:5,who:'Dumni',task:'Bring the drawing to the stall',feeling:s.boards?.72:.08,
    line:s.boards?'We stayed open that first evening because of you. There’s still room on the wall for this.':
      'I was angry about losing a morning. Then Gogo came with a drawing of my stall. Can I hang yours beside it?',
    options:['Hang the drawing']};
  return {visit,index:7,who:'Gogo',task:'See the new page with Gogo',feeling:.86,
    line:raw.dog===1?'I drew your dog under the bench. Mina added a second tail. She said one couldn’t wag fast enough.':
      'Maino says I drew the calf too small. She’s right. That calf has grown since the night you found her.',
    options:['Keep the drawing']};
}
export function finishVisit(C,expected,choice,now=Date.now()){
  const before=C.meta.afterRain,page=nextVisit(before,now);
  if(!Number.isInteger(expected)||page?.visit!==expected||!Number.isInteger(choice)||!page.options[choice])return false;
  C.meta.afterRain={...before,visits:expected+1,lastVisit:dayOf(before.lastVisit,now),
    dog:expected===0?choice:Number(before.dog===1)};
  if(!C.saveMeta()){C.meta.afterRain=before;return false;}
  C.backupProgress?.();return true;
}

// The pencil drawing is also shown after finishing, even offline.
function sketch(ctx,dog){
  ctx.save();
  ctx.clearRect(0,0,128,128);
  ctx.fillStyle='#ffebc0';ctx.fillRect(3,3,122,122);
  ctx.strokeStyle='#694526';ctx.lineWidth=2.3;ctx.lineJoin='round';ctx.lineCap='round';
  const line=(...points)=>{
    ctx.beginPath();ctx.moveTo(points[0],points[1]);
    for(let i=2;i<points.length;i+=2)ctx.lineTo(points[i],points[i+1]);
    ctx.stroke();
  };
  ctx.fillStyle='#ffc35c';ctx.beginPath();ctx.arc(89,28,12,0,Math.PI*2);ctx.fill();
  ctx.strokeStyle='#577b6c';line(9,55,38,23,65,46,79,37,120,56);
  line(10,108,44,105,75,108,116,104);
  ctx.strokeStyle='#733f23';
  line(34,101,31,70,76,70,85,80,78,101,73,101,70,85,42,85,39,101,34,101);
  line(67,63,75,54,95,55,106,68,99,77,79,77,67,63);
  if(dog){line(74,57,68,44,86,55);line(32,72,19,64,18,51,25,46);line(31,71,21,54);}
  else {line(76,56,60,51,65,60,73,64);line(33,70,25,83,21,90,24,92);line(84,77,84,83);}
  ctx.fillStyle='#503124';
  for(const [x,y] of [[87,61],[102,68]]){ctx.beginPath();ctx.arc(x,y,2.5,0,Math.PI*2);ctx.fill();}
  ctx.restore();
}


export function afterRain(C,S,W,{tr,say,hint,yard,pond}){
  const T=C.THREE,group=new T.Group(),v=(x,z)=>new T.Vector3(x,0,z);
  C.scene.add(group);group.visible=false;
  const field=v(26,12), stall=W.farm.sites[1].clone(), home=yard.clone();
  const spots=[field,home,stall,pond,stall,stall,stall,home,home];
  let current=null,following=false,goal=null,time=0,art,visit;
  function refresh(){
    current=checkpoint(C.meta.afterRain);
    visit=nextVisit(C.meta.afterRain);
    const s=visit||sceneFor(current);
    goal=following && s.task?{pos:spots[s.index],text:tr(s.task)}:null;
    if(!goal)following=false;
  }
  function journal(main,add,way){
    const s=sceneFor(C.meta.afterRain),card=add(main,'section','');
    card.id='rainCard';
    add(card,'h3',tr('After the rain'));
    if(!C.meta.afterRain)add(card,'small',tr('Your childhood friend Mina has come home.'));
    add(card,'p',tr(s.ending||s.task));
    if(!s.ending)way(add(add(card,'footer',''),'button',tr(following?'Stop guiding':'Follow the story')),'rain',{});
    else {
      add(card,'small',tr('Gogo’s sketchbook'));
      const next=nextVisit(C.meta.afterRain);
      if(next.done){
        const canvas=add(card,'canvas','');
        canvas.width=canvas.height=128;canvas.setAttribute('role','img');
        canvas.setAttribute('aria-label',tr(next.subject?'The yard dog':'Maino’s calf'));
        sketch(canvas.getContext('2d'),next.subject);
      }else if(next.tomorrow)add(card,'p',tr('Come back tomorrow for another page.'));
      else{
        add(card,'p',tr(next.task));
        way(add(add(card,'footer',''),'button',tr(following?'Stop guiding':'Follow the story')),'rain',{});
      }
    }
  }
  function toggle(){following=!following;refresh();if(goal)hint(goal.text,3200);}
  function action(pos){
    if(!goal||!group.visible||W.rides.current||pos.distanceToSquared(goal.pos)>4.4)return;
    const page=visit||sceneFor(current),before=current;
    if(visit)return {label:'TALK',text:page.task,go(){
      const options=page.options.map((label,i)=>({label:tr(label),choose(){
        if(!finishVisit(C,page.visit,i)){hint('Could not save. Try again.',2400);return;}
        refresh();
        hint(visit?.done?'Gogo’s sketchbook':'Come back tomorrow for another page.',2800);
      }}));
      const dog=C.meta.afterRain.dog===1;
      say([[tr(page.who),tr(page.line)]],null,null,{options,keepsake:page.visit===2?
        {title:tr('Gogo’s sketchbook'),name:tr(dog?'The yard dog':'Maino’s calf'),draw:ctx=>sketch(ctx,dog)}:null});
      S.dlg.feeling=page.feeling;
      if(page.who==='Mina')S.dlg.speaker=art.mina;
    }};
    return {label:page.index===3?'RESCUE':page.index===6||page.index===7?'BUILD':'TALK',text:page.task,go(){
      const options=page.options.map((label,i)=>({label:tr(label),choose(){
        if(!choosePage(C,before,i)){hint('Could not save. Try again.',2400);return;}
        refresh();
        if(!goal){
          group.visible=false;
          say([[tr('Gogo'),tr(sceneFor(current).ending)]]);
        }else hint(goal.text,2900);
      }}));
      say([[tr(page.who),tr(page.line)]],null,null,{options});
      S.dlg.feeling=[.42,.36,-.56,-.72,.92,-.52,.18,.69,before.friend?-.12:.76][before.step];
      if(page.who==='Mina')S.dlg.speaker=art.mina;
    }};
  }
  function build(){
    const calf=new T.Group(),boards=new T.Group(),bench=new T.Group();
    group.add(calf,boards,bench);
    function box(parent,x,y,z,w,h,d,color){
      const part=new T.Mesh(new T.BoxGeometry(w,h,d),C.Mat({color}));
      part.position.set(x,y,z);parent.add(part);return part;
    }
    const brown=0xa65328,white=0xffe0af;
    box(calf,0,.55,0,.47,.47,.76,brown);
    box(calf,0,.76,.42,.4,.36,.38,white);
    box(calf,0,.69,.63,.34,.18,.14,0x69352b);
    for(const s of [-1,1]){
      box(calf,s*.12,.81,.62,.056,.059,.04,0x291d21);
      box(calf,s*.24,.85,.4,.16,.1,.15,brown).rotation.z=s*.48;
      for(const k of [-1,1])box(calf,s*.15,.22,.26*k,.099,.46,.11,white);
      box(boards,s*.75,.8,0,.09,1.6,.12,brown);
      box(bench,s*.65,.22,0,.13,.44,.46,brown);
    }
    const roof=box(boards,0,1.62,0,1.95,.14,1.15,0xd77735);
    box(bench,0,.47,0,1.8,.08,.55,0xd6974d);
    box(bench,0,.55,.02,.35,.045,.26,0xfff7cf);
    const mina=C.actor(C.loaded.woman,1.59,true);
    C.tint(mina,{Hair:0x241813,Sari:0x34757a,SariBorder:0xf8b553});
    mina.play('Idle');group.add(mina.wrap);
    return {mina,calf,boards,bench,roof};
  }
  function update(dt){
    const outside=S.on && !S.inside && !W.routes.away && !W.routes.onRoad?.() && !C.shared();
    const complete=C.meta.afterRain?.step===9;
    if(!outside || (!goal && !complete)){group.visible=false;return;}
    if(!current)refresh();
    art??=build();group.visible=true;
    const {mina,calf,boards,bench,roof}=art,{step,boards:first}=current;
    const p=C.game.p.pos;
    // The second visit leaves the child's drawing on the actual stall.
    if(complete && C.meta.afterRain.visits>=2 && !art.picture){
      const map=C.canvasTex(128,128,ctx=>sketch(ctx,C.meta.afterRain.dog===1));
      art.picture=new T.Mesh(new T.PlaneGeometry(.59,.59),C.Mat({map,side:T.DoubleSide}));
      art.picture.position.set(.37,1.19,.12);
      boards.add(art.picture);
    }
    if(art.picture)art.picture.visible=complete && C.meta.afterRain.visits>=2;
    mina.wrap.visible=!!goal && (step===9?visit?.who==='Mina':[0,3,8].includes(step));
    if(mina.wrap.visible){
      mina.wrap.position.copy(goal.pos);mina.wrap.position.x+=.86;
      const at=mina.wrap.position;
      const yaw=Math.atan2(p.x-at.x,p.z-at.z);
      mina.wrap.rotation.y=C.reduceMotion?yaw:C.turnTo(mina.wrap.rotation.y,yaw,7,dt);
      mina.mixer.update(dt);
    }
    calf.visible=step>=3 && step<=5;
    if(step===3)calf.position.copy(pond);
    if(step===4){
      const a=calf.position,dx=p.x-a.x,dz=p.z-a.z,d=Math.hypot(dx,dz);
      if(d>9){a.copy(p);a.z+=1.3;}
      else if(d>1.3 && !S.dlg){
        const k=Math.min(1,dt*5.8/d);
        a.x+=dx*k;a.z+=dz*k;calf.rotation.y=Math.atan2(dx,dz);
        if(!C.reduceMotion)a.y=.035*Math.abs(Math.sin(time+=dt*10));
      }
    }
    if(step===5){calf.position.copy(stall);calf.position.x-=1.1;}
    boards.visible=step>=5;boards.position.copy(stall);boards.position.z-=1.1;
    roof.rotation.z=step>=8 || step===7&&first?0:.52;
    bench.visible=step>=8 || step===7&&!first;
    bench.position.copy(home);bench.position.x-=1;
  }
  return {journal,toggle,update,action,target:()=>group.visible?goal:null,
    stop(){following=false;group.visible=false;goal=null;}};
}
