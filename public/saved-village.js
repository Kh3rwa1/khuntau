// The private invite travels in the link fragment. The separate key used for
// removing one's own photos is local to this browser and is never shared.
const storageKey='khuntau-saved-villages';
const token=()=>Array.from(crypto.getRandomValues(new Uint8Array(16)),v=>v.toString(16).padStart(2,'0')).join('');
const valid=v=>typeof v==='string'&&/^[0-9a-f]{32}$/.test(v);
export function savedVillages({tr,join}){
  let pending,forget;
  const dlg=document.createElement('dialog');
  dlg.id='savedMenu';dlg.dataset.own='';
  dlg.setAttribute('aria-labelledby','savedHeading');
  document.body.append(dlg);
  function read(){
    try{
      const items=JSON.parse(localStorage.getItem(storageKey));
      if(Array.isArray(items))return items.filter(i=>i&&valid(i.invite)&&valid(i.member)&&i.member!==i.invite);
    }catch{}
    return [];
  }
  function store(items){
    try{ localStorage.setItem(storageKey,JSON.stringify(items));return true; }
    catch{dlg.querySelector('[role=status]').textContent=tr('Could not save. Try again.');return false;}
  }
  const close=()=>{if(!dlg.open)return false;dlg.close();pending=forget=null;return true;};
  function render(){
    dlg.replaceChildren();
    function node(tag,value,parent=dlg){
      const el=document.createElement(tag);
      el.textContent=tr(value);parent.append(el);return el;
    }
    function button(id,value,fn,parent){
      const b=node('button',value,parent);b.type='button';b.dataset.saved=id;b.onclick=fn;return b;
    }
    const head=node('header','');
    node('h2','Saved villages',head).id='savedHeading';
    button('close','Back',close,head);
    const items=read(),list=node('div','');
    node('p','People with the link can join. Keep the link private.',list);
    node('p','The buildings and latest eight photos with player names stay for 30 days after the last change. Baskets reset.',list);
    node('small','Use the same browser to remove your photos.',list);
    node('p','',list).setAttribute('role','status');
    function enter(invite){
      const item=items.find(i=>i.invite===invite)||{invite,member:token()};
      if(!store([item,...items.filter(i=>i!==item)]))return;
      close();join(item);
    }
    if(pending && !items.some(i=>i.invite===pending))button('join','Accept private invitation',()=>enter(pending),list);
    for(const [i,item] of items.entries()){
      const row=node('section','',list);
      const b=button('return'+i,'Return to village',()=>enter(item.invite),row);
      b.textContent+=' · '+item.invite.slice(-4).toUpperCase();
      if(forget===item.invite){
        node('small','Remove your photos first. Forgetting this village also loses your removal key.',row);
        button('cancel','Cancel',()=>{forget=null;render();},row);
        button('confirm','Forget on this device',()=>{if(store(items.filter(v=>v!==item))){forget=null;render();}},row);
      }else button('forget'+i,'Forget',()=>{forget=item.invite;render();},row);
    }
    button('new','Start a saved village',()=>enter(token()),list);
  }
  return {close,show(invite){pending=valid(invite)?invite:null;forget=null;render();dlg.showModal();dlg.scrollTop=0;}};
}

