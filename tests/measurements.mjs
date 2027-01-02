import assert from 'node:assert/strict';
import {frameReport,fullDays,lastWeek} from '../public/measurements.js';

const now=Date.parse('2026-04-30T19:00:00Z'); // May 1 in India
const counts={
  '2026-04-24':{'u.new':9,'u.day':14},
  '2026-04-26':{'u.day':22,'u.back':8,'u.new':10},
  '2026-04-27':{'u.day':22,'u.back':3,'u.new':6,'keep.eligible':4,'keep.sent':1,'keep.cancel':2},
  '2026-04-28':{'u.day':4,'keep.eligible':6,'keep.sent':1,'keep.fallback':4},
  '2026-04-30':{'u.day':7,'u.new':3},
  '2026-05-01':{'u.day':13,'u.back':3,'keep.sent':4,'keep.eligible':8}
};
assert.deepEqual(fullDays(counts,now),{cohorts:2,back:3,born:16,cards:10,shared:2});
const missingOrInconsistent={
  '2026-04-24':{'u.new':9},
  '2026-04-25':{'u.day':2,'u.back':1,'u.new':2,'keep.eligible':1,'keep.sent':2},
  '2026-04-26':{'u.day':1,'u.back':2}
};
assert.deepEqual(fullDays(missingOrInconsistent,now),{cohorts:0,back:0,born:0,cards:0,shared:0});
assert.deepEqual(fullDays({},now),{cohorts:0,back:0,born:0,cards:0,shared:0});
const times=[620,...Array(19).fill(20)];
assert.deepEqual(frameReport(times),{frames:20,seconds:1,fps:20,p95_ms:20,worst_ms:620,stalls_over_100ms:1});
assert.equal(times[0],620);
assert.equal(frameReport([]),null);
console.log('ok   Indian date boundaries, missing dates, full cohorts, fresh shares, p95 and spikes');

const week=lastWeek(counts,now);
assert.deepEqual(week.rows.map(r=>r.phones),[14,null,22,22,4,null,7]);
assert.deepEqual([week.rows[0].day,week.rows[6].day],['2026-04-24','2026-04-30']);
assert.deepEqual([week.born,week.back,week.cohorts],[16,3,2]);
assert.equal(lastWeek({},now).rows.every(r=>r.phones===null),true);
console.log('ok   seven complete days, gaps, cohort denominators and Indian midnight');

// A copy of the same file is one observation. A missing answer stays unknown.
{
  const {summarize}=await import('../tools/playtest-summary.mjs');
  const run={measured:'2026-01-05T12:00:00Z',viewport:[780,390],device:'a34',
    first_step:'step',first_step_ms:60000,neighbours:'yes',review:'setting',
    ring:{frames:2,seconds:.2,fps:10,p95_ms:145,worst_ms:145,stalls_over_100ms:1}};
  const previous={measured:'2026-01-03T11:00:00Z',viewport:[390,780],first_step_ms:null};
  const result=summarize([run,run,previous]);
  assert.equal(result.duplicates,1);
  assert.equal(result.reports,2);
  assert.equal(result.firstStep.within60s,1);
  assert.equal(result.firstStep.unknown,1);
  assert.equal(result.counts.review.unknown,1);
  assert.equal(result.counts.neighbours.yes,1);
  assert.equal(result.a34[0].village,null);
  assert.equal(result.a34[0].ring.worst_ms,145);
  assert.throws(()=>summarize([{}]));
}

{
  const {summarize}=await import('../tools/playtest-summary.mjs');
  const a={measured:'2027-01-02',build:'ab12345',viewport:[780,390],first_step_ms:null,frame_ms:4100,tap_to_frame_ms:320,again:'yes',help:'solo'};
  const b={...a,frame_ms:5300,tap_to_frame_ms:800,help:'stopped',again:''};
  const c={measured:'2027-01-03',viewport:[780,390],first_step_ms:null};
  const report=summarize([a,b,c]);
  assert.equal(report.navigationToFrame.median_ms,4700);
  assert.equal(report.tapToFrame.median_ms,560);
  assert.equal(report.tapToFrame.missing,1);
  assert.equal(report.counts.again.unknown,2);
  assert.equal(report.counts.help.stopped,1);
  assert.throws(()=>summarize([a,{...b,build:'abc1234'}]),/different builds/);
  console.log('ok   device reports keep missing timings, self-reports and different builds separate');
}
