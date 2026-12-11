// Which lakes are under ice. Not the air temperature: a lake freezes after weeks of cold and keeps its ice
// through a warm afternoon, and the small ones close weeks before the big one. Someone who watches the lakes
// calls each one frozen or open (read every morning by scripts/fetch-lakes.ts into lakes.json); without a
// recent call, each lake is taken to be under ice for its usual stretch of the winter.

import { toLocal } from './time';

export type Ice = 'frozen' | 'open';

/** What the daily fetch writes: each lake's state, by the name the map gives it. */
export interface LakesFile {
  checkedAt: string;
  source: string;
  lakes: Record<string, Ice>;
}

/** A lake on the map, with when its ice usually comes and goes ('MM-DD'), or the lake it's taken to follow. */
export type LakeIce = { name: string; freeze: string; thaw: string } | { name: string; like: string };

/** Older than this, a call is not trusted over the usual dates: the lakes can freeze or open within days. */
export const FRESH_DAYS = 4;

/** The state the page gives each of `names`, as it says it. A lake not found, or put in words we don't know, is left out. */
export function readIceStatus(html: string, names: string[]): Record<string, Ice> {
  const text = html
    .replace(/<(script|style)[\s\S]*?<\/\1>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;|&#160;/g, ' ')
    .replace(/\s+/g, ' ');
  const out: Record<string, Ice> = {};
  for (const name of names) {
    const said = new RegExp(`${name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\s*:\\s*([A-Za-z][A-Za-z -]*)`, 'i').exec(text)?.[1]?.trim().toLowerCase();
    if (!said) continue;
    if (/^(frozen|closed|ice[- ]?(covered|over|on)\b)/.test(said)) out[name] = 'frozen';
    else if (/^(open|thawed|ice[- ]?(out|off|free)\b)/.test(said)) out[name] = 'open';
  }
  return out;
}

/** Is `now` inside a lake's usual stretch of ice? The stretch may run over New Year. */
function usually(l: { freeze: string; thaw: string }, now: number, tz: string): boolean {
  const { mo, d } = toLocal(now, tz);
  const md = `${String(mo).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
  return l.freeze <= l.thaw ? md >= l.freeze && md < l.thaw : md >= l.freeze || md < l.thaw;
}

/** The lakes under ice at `now`, by name: as last called if that's recent, otherwise as usual for the date. */
export function lakesUnderIce(file: LakesFile | null, lakes: LakeIce[], now: number, tz: string): string[] {
  const checked = file ? Date.parse(file.checkedAt) : NaN;
  const called = file && now - checked < FRESH_DAYS * 86_400_000 ? file.lakes : {};
  const frozen = (l: LakeIce, seen: Set<string>): boolean => {
    if ('like' in l) {
      const other = lakes.find((x) => x.name === l.like);
      return !!other && !seen.has(other.name) && frozen(other, seen.add(l.name));
    }
    const c = called[l.name];
    return c ? c === 'frozen' : usually(l, now, tz);
  };
  return lakes.filter((l) => frozen(l, new Set())).map((l) => l.name);
}

/** lakes.json as served, if it is one: anything else counts as no call at all. */
export function loadLakes(json: unknown): LakesFile | null {
  const f = json as Partial<LakesFile> | null;
  if (!f || typeof f.checkedAt !== 'string' || Number.isNaN(Date.parse(f.checkedAt)) || !f.lakes || typeof f.lakes !== 'object') return null;
  const lakes: Record<string, Ice> = {};
  for (const [name, s] of Object.entries(f.lakes)) if (s === 'frozen' || s === 'open') lakes[name] = s;
  return { checkedAt: f.checkedAt, source: String(f.source ?? ''), lakes };
}
