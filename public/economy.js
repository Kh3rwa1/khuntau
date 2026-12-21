// Personal village economy. Only harvested produce can be sold. All prices are in game coins.
export const crops = [
  {name:'Paddy',seed:0,price:3,seconds:45,yield:3,colour:0xf7c64c},
  {name:'Maize',seed:5,price:6,seconds:75,yield:4,colour:0xffda47},
  {name:'Pumpkin',seed:10,price:12,seconds:120,yield:4,colour:0xf57824}
];

// Stock on Maino's counter is separate from the player's basket. Extra
// produce goes to wholesale buyers once all sixteen places are taken.
export const CAPACITY=16, CYCLE=120000, REGULAR=8, PARTNER=20;
export const buyers=['Maino’s rice stall','Hen yard','Village kitchen'];
const shortage=3, plentiful=12;
const premium=[1,2,4], discount=[1,2,3];
const level=(n,max,fallback)=>Number.isSafeInteger(n)&&n>=0&&n<=max?n:fallback;

export function readMarket(raw,now=Date.now()){
  const values=(key,max,start)=>crops.map((_,i)=>level(raw?.[key]?.[i],max,start));
  const m={
    stock:values('stock',CAPACITY,4),
    supplied:values('supplied',PARTNER,0),
    at:level(raw?.at,now+7*86400000,now)
  };
  advanceMarket(m,now);
  return m;
}

// Customers buy every two minutes. A long absence accounts for at most
// three trips. Keep the partial interval and never repeat a trip on rewind.
export function advanceMarket(m,now){
  const ticks=Math.floor((now-m.at)/CYCLE);
  if(ticks<=0)return false;
  m.at+=ticks*CYCLE;
  for(let i=0;i<crops.length;i++){
    const rate=m.supplied[i]>=REGULAR?2:1;
    m.stock[i]=Math.max(0,m.stock[i]-rate*Math.min(3,ticks));
  }
  return true;
}

// The kitchen wants soup in wet weather, households cook rice at night,
// and hen keepers buy feed during hot days. Only one premium can apply.
export function demand(weather){
  if(!weather || weather.active===false)return -1;
  if(weather.rain>.2 || weather.snow)return 2;
  if(weather.night>.5)return 0;
  if(weather.temp>=30)return 1;
  return -1;
}

// One stocked tray can attract a shopper even when rice is scarce.
export function marketShift(stock,daytime,previous){
  if(previous!=='stall' && Math.max(...stock)>=plentiful)return 'stall';
  if(daytime && stock[0]<shortage)return 'field';
  return null;
}

export function wantedCrop(m,weather){
  const i=demand(weather);
  if(i!==-1 && offer(m,i,1,i).high)return i;
  return m.stock.findIndex(n=>n<shortage);
}

// Price each unit at the shelf level it fills. A bulk sale pays exactly
// what sequential single sales would pay, even for very large old saves.
export function offer(m,i,count,wanted=-1){
  const base=crops[i].price, stock=m.stock[i];
  const high=Math.max(0,(i===wanted?8:shortage)-stock);
  const normal=Math.max(0,plentiful-stock);
  const drop=m.supplied[i]>=PARTNER?0:discount[i];
  const unit=base+(high?premium[i]:normal?0:-drop);
  // The sale can cross the partnership threshold partway through.
  const discounted=Math.max(0,Math.min(count,PARTNER-m.supplied[i])-normal);
  const total=count*base+Math.min(count,high)*premium[i]-discounted*drop;
  return {unit,total,high,base};
}

export function sellCrop(f,i,count,wanted){
  if(!Number.isInteger(i) || !crops[i] || !Number.isSafeInteger(count) || count<=0 || count>f.stock[i])return false;
  const m=f.market, {total}=offer(m,i,count,wanted);
  if(f.coins+total>1e9)return false;
  f.coins+=total;f.stock[i]-=count;f.sold=true;
  m.stock[i]=Math.min(CAPACITY,m.stock[i]+count);
  m.supplied[i]=Math.min(PARTNER,m.supplied[i]+count);
  return true;
}

// Called on arrival, never on planning a route. A regular shopper takes
// something from the fullest tray. NPCs never spend the player's money.
export function marketVisit(m,delivery){
  if(delivery){
    const n=Math.min(3,CAPACITY-m.stock[0]);
    if(!n)return null;
    m.stock[0]+=n;
    return {item:0,amount:n};
  }
  const most=Math.max(...m.stock);
  if(!most)return null;
  const item=m.stock.indexOf(most);
  m.stock[item]--;
  return {item,amount:-1};
}
