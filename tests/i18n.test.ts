import { describe, expect, it } from 'vitest';
import { phrases } from '../scripts/i18n-keys';
import { es } from '../src/i18n/es';
import { addPhrases, cap, getLang, N, root, setLang, t } from '../src/core/i18n';
import { PLACES } from '../src/cities/madison/index';
import { words } from '../src/cities/madison/es';

// Every phrase in every language, or the page shows English in the middle of Spanish.

const all = phrases();
const holes = (s: string) => [...s.matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort();

describe('the languages', () => {
  it('only translates phrases written out in full, so every one can be found', () => {
    expect(all.get('') ?? []).toEqual([]);
  });

  it('has every phrase in Spanish, with the same blanks to fill, and nothing left over', () => {
    const missing = [...all.keys()].filter((k) => !(k in es));
    expect(missing).toEqual([]);
    expect(Object.keys(es).filter((k) => !all.has(k))).toEqual([]);
    for (const [en, said] of Object.entries(es)) {
      expect(said.trim(), en).not.toBe('');
      expect(holes(said), en).toEqual(holes(en));
    }
  });

  it('says English by default, and Spanish when the page is Spanish', () => {
    expect(getLang()).toBe('en');
    expect(t('Coming up')).toBe('Coming up');
    expect(root()).toBe('./');
    addPhrases('es', es);
    setLang('es');
    try {
      expect(t('Coming up')).toBe('Lo que viene');
      expect(t(N('{count} for {day}.'), { count: t('Three'), day: t('today') })).toBe('Tres para hoy.');
      expect(t(N('{count} for {day}.'), { count: 'Tres', day: '4 p.m.' })).toBe('Tres para 4 p.m.');
      expect(root()).toBe('../');
      expect(root(1)).toBe('../../');
    } finally {
      setLang('en');
    }
    expect(t('Coming up')).toBe('Coming up');
    expect(cap('hoy')).toBe('Hoy');
  });

  it('tells every place in Spanish: what it is, its story, its nudge, every mood and every moment', () => {
    const gaps: string[] = [];
    for (const p of PLACES) {
      const w = words[p.id];
      if (!w) { gaps.push(p.id); continue; }
      for (const f of ['what', 'story', 'nudge'] as const) if (p[f] && !w[f]?.trim()) gaps.push(`${p.id}.${f}`);
      for (const m of Object.keys(p.why ?? {})) if (!w.why?.[m as keyof typeof w.why]?.trim()) gaps.push(`${p.id}.why.${m}`);
      for (const m of Object.keys(w.why ?? {})) if (!(m in (p.why ?? {}))) gaps.push(`${p.id}.why.${m} (not in English)`);
      if ((w.moments?.length ?? 0) !== (p.moments?.length ?? 0)) gaps.push(`${p.id}.moments`);
    }
    const ids = new Set(PLACES.map((p) => p.id));
    for (const id of Object.keys(words)) if (!ids.has(id)) gaps.push(`${id} (no such place)`);
    expect(gaps).toEqual([]);
  });
});
