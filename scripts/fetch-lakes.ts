// Which of the lakes are under ice, as the Wisconsin State Climatology Office calls them, into public/lakes.json.
// Run with `npm run lakes`. If the page can't be read, the deploy goes on with the committed copy, and once that
// is a few days old the map falls back to each lake's usual dates (src/core/lakes.ts).

import { writeFileSync } from 'node:fs';
import { ice } from '../src/cities/madison';
import { readIceStatus, type LakesFile } from '../src/core/lakes';

const called = ice.lakes.filter((l) => !('like' in l)).map((l) => l.name);
const res = await fetch(ice.source, { headers: { 'user-agent': 'do-something-madison lake ice fetcher' }, signal: AbortSignal.timeout(20_000) });
if (!res.ok) throw new Error(`${res.status} from ${ice.source}`);
const lakes = readIceStatus(await res.text(), called);
const missing = called.filter((n) => !(n in lakes));
if (missing.length === called.length) throw new Error(`no lake's state found on ${ice.source}`);
if (missing.length) console.warn(`not found or not understood, so their usual dates stand: ${missing.join(', ')}`);

const file: LakesFile = { checkedAt: new Date().toISOString(), source: ice.source, lakes };
writeFileSync(new URL('../public/lakes.json', import.meta.url), JSON.stringify(file, null, 1) + '\n');
console.log(Object.entries(lakes).map(([n, s]) => `${n}: ${s}`).join(', '));
