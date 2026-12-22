import assert from 'node:assert/strict';
import {forecast,skies} from '../public/weather.js';
for(const mode of skies)for(let t=0;t<360;t+=.25){
  const w=forecast(t,mode);
  for(const k of ['night','dusk','storm','rain','flash'])assert(w[k]>=0&&w[k]<=1);
  assert(w.flash<=w.storm&&w.storm<=w.rain);
  assert.equal(forecast(t,mode,true).flash,0);
}
assert.equal(forecast(0).rain,0);
assert.equal(forecast(70,'Auto',false,'monsoon').rain,1);
assert(forecast(94.1,'Auto',false,'monsoon').flash>.9);
assert.equal(forecast(230).night,1);
assert.equal(forecast(360).night,0);
assert.equal(forecast(230,'Daylight').night,0);
console.log('ok   cycle, storms, manual overrides and reduced motion');
