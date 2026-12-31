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
