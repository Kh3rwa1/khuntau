// A fictional, optional story. No calendar gates or currency rewards.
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
export function choosePage(C,raw,choice){
  const state=checkpoint(C.meta.afterRain);
  if(state.step!==raw.step || !Number.isInteger(choice) || !sceneFor(state).options?.[choice])return false;
  const before=C.meta.afterRain;
  if(!state.step)state.friend=choice;
  if(state.step===5)state.boards=choice;
  state.step++;C.meta.afterRain=state;
  if(!C.saveMeta()){C.meta.afterRain=before;return false;}
  C.backupProgress?.();return true;
}

export function afterRain(C,S,W,{tr,say,hint,yard,pond}){
  const T=C.THREE,group=new T.Group(),v=(x,z)=>new T.Vector3(x,0,z);
  C.scene.add(group);group.visible=false;
  const field=v(26,12), stall=W.farm.sites[1].clone(), home=yard.clone();
  const spots=[field,home,stall,pond,stall,stall,stall,home,home];
  let current=null,following=false,goal=null,time=0,art;
  function refresh(){
    current=checkpoint(C.meta.afterRain);
    const s=sceneFor(current);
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
    else add(card,'small',tr('Gogo’s sketchbook'));
  }
  function toggle(){following=!following;refresh();if(goal)hint(goal.text,3200);}
  function action(pos){
    if(!goal||!group.visible||W.rides.current||pos.distanceToSquared(goal.pos)>4.4)return;
    const page=sceneFor(current),before=current;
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
    if(!outside || !goal){group.visible=false;return;}
    art??=build();group.visible=true;
    const {mina,calf,boards,bench,roof}=art,{step,boards:first}=current;
    const p=C.game.p.pos;
    mina.wrap.visible=[0,3,8].includes(step);
    if(mina.wrap.visible){
      mina.wrap.position.copy(goal.pos);mina.wrap.position.x+=.86;
      const at=mina.wrap.position;
      mina.wrap.rotation.y=Math.atan2(p.x-at.x,p.z-at.z);mina.mixer.update(dt);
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
