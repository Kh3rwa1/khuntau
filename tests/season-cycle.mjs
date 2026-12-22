import assert from 'node:assert/strict';
import {weekAt,weekStart,seasonAt,inSeason} from '../public/season-cycle.js';
import {preferred,readYear} from '../public/seasons.js';
import {readFarm,trade,growMs,crops} from '../public/farm.js';
import {forecast,skies} from '../public/weather.js';
import {demand} from '../public/economy.js';
import {awards,finishGame} from '../public/gatherings.js';

const start=Date.parse('2026-12-21T00:00:00+05:30'), WEEK=604800000;
const ids=['winter','summer','monsoon','harvest'];
const names=['tusu','baha','karam'];
let data={stamps:names,paper:[2,1,2]};
for(let i=0;i<4;i++){
  const now=start+i*WEEK, s=seasonAt(now);
  assert.equal(s.id,ids[i]);
  assert.equal(weekStart(weekAt(now)),now);
  assert.equal(weekAt(now-1),weekAt(now)-1);
  assert.equal(seasonAt(now+WEEK-1),s);
  assert.equal(seasonAt(now+52*WEEK),s);
  assert.equal(preferred(readYear(null,now)),[2,1,0,0][i]);
  for(let k=0;k<3;k++){
    const f=readFarm({seeds:[0,2,2]},now);
    assert.equal(inSeason(s,k),i===3||[2,1,0][i]===k);
    const base=crops[k].seconds*1000, ms=inSeason(s,k)?base*.8:base;
    assert.equal(growMs(f,k,now),ms);
    assert.equal(growMs({...f,tools:1},k,now),ms*.8);
    const boundary=now+WEEK, planted=boundary-1000;
    assert(trade(f,'plant',0,k,planted));
    const copy=readFarm(JSON.parse(JSON.stringify(f)),boundary);
    assert.equal(copy.plots[0].end,planted+ms);
    assert(!trade(copy,'harvest',0,null,planted+ms-1));
    assert(trade(copy,'harvest',0,null,planted+ms));
    assert.equal(copy.stock[k],crops[k].yield);
  }
  for(let t=0;t<360;t+=.5){
    const w=forecast(t,'Auto',false,s.id);
    for(const key of ['rain','storm','night','dusk','flash','cloud','fog'])assert(w[key]>=0&&w[key]<=1);
    assert(w.flash<=w.storm&&w.storm<=w.rain);
    assert.equal(forecast(t,'Auto',true,s.id).flash,0);
  }
  for(const mode of skies.slice(1))assert.deepEqual(forecast(94.1,mode,false,s.id),forecast(94.1,mode,false,'winter'));
  if(i<3)assert.equal(finishGame(data,names[(i+1)%3],[2,1,2],now).ribbon,false);
  const games=i===3?names:[names[i]];
  for(const [n,game] of games.entries()){
    const before=JSON.stringify(data), r=finishGame(data,game,[2,1,2],now);
    assert.equal(JSON.stringify(data),before);
    assert.equal(r.reward,0);
    assert.equal(r.ribbon,n===games.length-1);
    data=awards(JSON.parse(JSON.stringify(r.data)));
    assert.equal(finishGame(data,game,[2,1,2],now).ribbon,false);
  }
}
assert.equal(data.ribbons,15);
assert.deepEqual(data.stamps,['baha','karam','tusu']);
assert.deepEqual(data.paper,[2,1,2]);
assert.equal(finishGame(data,'baha',[],start+7*WEEK).data.round.mask,1);
assert.deepEqual(awards({ribbons:100,round:{week:1,mask:8}}),{stamps:[],paper:[]});
const sky=(s,t)=>forecast(t,'Auto',false,s);
assert(sky('winter',0).fog>.8 && !sky('winter',94).rain);
assert.equal(demand(sky('summer',45)),1);
assert.equal(demand(sky('monsoon',74)),2);
assert.equal(sky('monsoon',250).rain,.68);
assert(sky('harvest',60).rain>0 && sky('harvest',60).rain<.5);
assert.equal(sky('harvest',94).rain,0);
console.log('OK four seasons, crop timers across Monday, Auto weather, market demand and persistent ribbons');
