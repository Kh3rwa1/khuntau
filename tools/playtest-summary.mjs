// Local, opt-in reports copied from /?bench. No network or identifiers.
import {readFileSync} from 'node:fs';
import {pathToFileURL} from 'node:url';

const finite=n=>Number.isFinite(n) && n>=0;
const categories={
  device:['a34','android','ios','desktop'],
  neighbours:['yes','unclear','none'],
  feedback:['clear','navigation','controls','camera','speed','other'],
  help:['solo','help','stopped'],
  again:['yes','maybe','no'],
  review:['wording','setting','both','none']
};
export function summarize(reports){
  const counts={}, dates=[], seen=new Set(), builds=new Set(), frames=[], taps=[];
  for(const [k,choices] of Object.entries(categories))
    counts[k]=Object.fromEntries([...choices,'unknown'].map(k=>[k,0]));
  const output={reports:0,duplicates:0,from:null,to:null,counts,
    firstStep:{within60s:0,later:0,unknown:0},a34:[]};
  for(const r of reports){
    if(!r || typeof r.measured!=='string' || !Number.isFinite(Date.parse(r.measured)) ||
      !Array.isArray(r.viewport) || !('first_step_ms' in r))throw Error('Expected a copied Frame report');
    const key=JSON.stringify(r);
    if(seen.has(key)){output.duplicates++;continue;}
    seen.add(key);output.reports++;
    dates.push(new Date(r.measured).toISOString());
    if(typeof r.build==='string' && /^[a-f0-9]{7,40}$/i.test(r.build))builds.add(r.build.toLowerCase());
    if(finite(r.frame_ms))frames.push(r.frame_ms);
    if(finite(r.tap_to_frame_ms))taps.push(r.tap_to_frame_ms);
    for(const [k,choices] of Object.entries(categories))
      counts[k][choices.includes(r[k])?r[k]:'unknown']++;
    output.firstStep[!r.first_step || !finite(r.first_step_ms)?'unknown':r.first_step_ms<=60000?'within60s':'later']++;
    if(r.device!=='a34')continue;
    // Keep each run and its long frames visible. Never average away a stall.
    const entry={measured:r.measured,quality:r.quality?.tier??null};
    for(const scene of ['village','ring']){
      const s=r[scene];
      entry[scene]=s && s.frames>0 && [s.frames,s.seconds,s.fps,s.p95_ms,s.worst_ms,s.stalls_over_100ms].every(finite)
        ? {frames:s.frames,seconds:s.seconds,fps:s.fps,p95_ms:s.p95_ms,worst_ms:s.worst_ms,stalls_over_100ms:s.stalls_over_100ms}:null;
    }
    output.a34.push(entry);
  }
  if(builds.size>1)throw Error('Separate reports from different builds');
  output.build=[...builds][0] || null;
  function timing(values){
    values.sort((a,b)=>a-b);
    const n=values.length;
    return {samples:n,missing:output.reports-n,
      median_ms:n?(values[(n-1)>>1]+values[n>>1])/2:null,worst_ms:values.at(-1)??null};
  }
  output.navigationToFrame=timing(frames);
  output.tapToFrame=timing(taps);
  dates.sort();output.from=dates.at(0)??null;output.to=dates.at(-1)??null;
  return output;
}

if(process.argv[1] && import.meta.url===pathToFileURL(process.argv[1]).href){
  const files=process.argv.slice(2);
  if(!files.length)throw Error('Pass one or more Frame report JSON files');
  console.log(JSON.stringify(summarize(files.map(path=>JSON.parse(readFileSync(path,'utf8')))),null,2));
}
