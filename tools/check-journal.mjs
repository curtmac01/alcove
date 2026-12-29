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
