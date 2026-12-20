import assert from 'node:assert/strict';
import { weatherReport } from '../src/weather.js';
import { conditions, liveWeather } from '../public/weather.js';

const time = Math.floor(Date.now()/1000);
const current = { time, weather_code: 95, is_day: 0, temperature_2m: 20, cloud_cover: 100, wind_speed_10m: 18, wind_direction_10m: 270 };
const request = (area,cf) => ({ url:'https://game.example/api/weather?area='+area, method:'GET', cf });
const nearby = request('nearby',{ latitude:'24.35128', longitude:'87.26513' });
const reports = new Map(), requests = [];
const options = {
  cache: {
    async match(key) { return reports.get(key)?.clone(); },
    async put(key,res) { reports.set(key,res); }
  },
  async get(url,init) {
    requests.push(url);
    assert.equal(init.headers,undefined);
    assert.equal(init.redirect,'manual');
    return Response.json({ current, utc_offset_seconds:19800, latitude:24.35128 });
  }
};
for (const r of [request('unknown'),request('nearby'),request('nearby',{latitude:'100',longitude:'1'})])
  assert.equal((await weatherReport(r,options)).status,400);
assert.equal(requests.length,0);
const response = await weatherReport(nearby,options);
const reading = await response.json();
assert.equal(response.headers.get('cache-control'),'private, no-store');
assert(!('latitude' in reading));
assert.match(requests[0],/^https:\/\/api\.open-meteo\.com\/v1\/forecast\?latitude=24\.25&longitude=87\.25&/);
await weatherReport(nearby,options);
assert.equal(requests.length,1);
await weatherReport(request('dumka'),options);
assert.match(requests[1],/latitude=24\.27&longitude=87\.25/);
assert.equal((await weatherReport(request('dumka'),{get:async()=>{throw new Error();}})).status,503);
assert.equal((await weatherReport(request('dumka'),{get:async()=>Response.json({ current:{} })})).status,502);
console.log('ok   only fixed or coarse coordinates, shared cache and clean errors');

const sky = code => conditions({ ...reading, code });
assert(sky(95).storm && sky(95).night && sky(95).windX>0);
assert(sky(3).cloud && !sky(3).rain && !sky(3).storm);
assert(sky(48).fog && !sky(48).rain);
assert(sky(71).snow && !sky(71).rain);
assert(sky(51).rain>0 && sky(51).rain<sky(61).rain && sky(61).rain<sky(65).rain);
assert.equal(conditions({...reading,day:1}).night,0);
console.log('ok   wind, night storms, drizzle, showers, dry cloud, fog and snow');

let now=time, calls=0, report=reading;
const tick=()=>new Promise(resolve=>setImmediate(resolve));
const live = liveWeather(null, async () => { calls++; return Response.json(report); },()=>now);
const mode = 'Live · nearby';
live.update('Daylight'); live.update('Auto'); live.update(mode,false);
assert.equal(calls,0);
for(let i=0;i<100;i++)live.update(mode);
assert.equal(live.status,'Checking weather…');
await tick();
assert.equal(calls,1);
assert.equal(live.update(mode).hour,new Date((time+19800)*1000).getUTCHours());
now+=899;live.update(mode);assert.equal(calls,1);
report={...reading,code:1000};
now++;live.update(mode);await tick();
assert.equal(live.status,'Last report');
assert.equal(live.update(mode).storm,1);
now+=2701;assert.equal(live.update(mode),null);await tick();
assert.equal(live.status,'Unavailable · Auto');
report={...reading,time:now,code:0};
now+=120;live.update(mode);
assert.equal(live.status,'Unavailable · Auto');
await tick();
assert.equal(live.update(mode).rain,0);
let resolveOld;
const race=liveWeather(null, url => url.endsWith('nearby') ? new Promise(resolve=>{resolveOld=resolve;}) : Response.json(reading),()=>time);
race.update(mode);race.update('Live · Dumka');await tick();
resolveOld(Response.json({...reading,code:0}));await tick();
assert.equal(race.update('Live · Dumka').storm,1);
assert.equal(race.update('Night'),null);
console.log('ok   no background requests, refresh and retry intervals, stale cutoff, late replies and manual selection');
