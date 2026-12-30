import { readFileSync } from 'node:fs';
import assert from 'node:assert/strict';
const source = readFileSync(new URL('../Alcove/web/app.js', import.meta.url), 'utf8');
const section = (start, end) => source.slice(source.indexOf(start), source.indexOf(end, source.indexOf(start)));
const fill = Function('esc', 'weekStart', 'calLocale', `
  ${section('const p2 =', 'const DAILY_DEFAULTS')}
  ${section('function fmtDate(', '\n}')} }
  ${section('const fixedOccasions =', 'function templateContent(')}
  return (key, text = '{{noteworthy}}') => fillTemplate(text, {date:keyDate(key)});
`)(String, () => 0, () => 'en-US');
process.env.TZ = 'America/Chicago';
assert.equal(fill('2026-12-25', '{{date:dddd, MMMM D, YYYY}} — {{noteworthy}}'), 'Friday, December 25, 2026 — Christmas Day');
assert.equal(fill('2026-12-21'), 'Winter Solstice');
assert.equal(fill('2026-12-22'), '');
assert.equal(fill('2026-11-26'), 'Thanksgiving');
assert.equal(fill('2026-05-25'), 'Memorial Day');
assert.equal(fill('2026-04-03'), 'Good Friday');
assert.equal(fill('2026-04-05'), 'Easter Sunday');
assert.equal(fill('2026-06-21'), 'Father’s Day · Summer Solstice');
assert.equal(fill('2026-09-22'), 'Fall Equinox');
assert.equal(fill('2026-07-03'), '');
assert.equal(fill('2026-07-04'), 'Independence Day');
process.env.TZ = 'UTC';
assert.equal(fill('2026-09-23'), 'Fall Equinox');
console.log('Journal template checks passed');
const {cycleInfo, periodError, ouraValues} = Function(`
  ${section('const p2 =', 'const DAILY_DEFAULTS')}
  ${section('const journalDate =', 'async function editPeriod(')}
  ${section('const ouraMetrics =', 'const ouraRecord =')}
  return {cycleInfo,periodError,ouraValues};
`)();
process.env.TZ = 'America/Chicago';
const log = ['2026-01-01','2026-01-29','2026-02-26','2026-03-27'].map((start,id)=>({start,id}));
assert.equal(cycleInfo(log,'2025-12-31').day,undefined);
assert.equal(cycleInfo(log,'2026-03-09').day,12);
assert.equal(cycleInfo(log,'2026-03-27').day,1);
assert.equal(cycleInfo(log,'2026-04-26').day,31);
assert.deepEqual(cycleInfo(log,'2026-03-30').range,['2026-04-24','2026-04-25']);
assert.equal(cycleInfo([...log,{start:'2026-06-01'}],'2026-06-02').range,undefined);
assert.equal(cycleInfo([{start:'2024-02-28'}],'2024-03-01').day,3);
assert(periodError(log,null,'2026-01-28','2026-02-01','2026-04-01'));
assert(periodError(log,null,'2026-01-10','2026-01-05','2026-04-01'));
assert(periodError(log,null,'2026-04-10','','2026-04-01'));
assert(!periodError(log,1,'2026-01-29','2026-02-01','2026-04-01'));
assert.deepEqual(ouraValues({steps:0,hrv:41.6,sleep:null,other:4}),{steps:0,hrv:42});
console.log('Cycle dates, edits, estimates and Oura summary checks passed');
assert.equal(cycleInfo(log,'2026-03-27').phase,'Menstrual');
assert.equal(cycleInfo(log,'2026-04-01').phase,'Follicular');
assert.equal(cycleInfo(log,'2026-04-10').phase,'Around ovulation');
assert.equal(cycleInfo(log,'2026-04-19').phase,'Luteal');
assert.equal(cycleInfo(log,'2026-04-26').phase,undefined);
assert.equal(cycleInfo(log,'2026-03-09').phase,'Follicular');
const one = [{start:'2026-01-01'}];
assert.equal(cycleInfo(one,'2026-01-05').phase,'Menstrual');
assert(!cycleInfo(one,'2026-01-05').bleeding);
assert.equal(cycleInfo(one,'2026-01-06').phase,'Follicular');
const learned = [{start:'2026-01-01',end:'2026-01-03'}, {start:'2026-01-29'}];
assert.equal(cycleInfo(learned,'2026-01-31').phase,'Menstrual');
assert.equal(cycleInfo(learned,'2026-02-01').phase,'Menstrual');
assert.equal(cycleInfo([{start:'2026-01-01',end:'2026-01-02'}, {start:'2026-01-29'}],'2026-01-31').phase,'Menstrual');
const repeated = ['01','02','03'].map(m=>({start:'2026-'+m+'-01',end:'2026-'+m+'-03',closed:true}));
assert.equal(cycleInfo([...repeated,{start:'2026-04-01'}],'2026-04-04').phase,'Follicular');
