import { describe, expect, it } from 'vitest';
import { phrases } from '../scripts/i18n-keys';
import { es } from '../src/i18n/es';
import { addPhrases, cap, getLang, N, root, setLang, t } from '../src/core/i18n';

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
      expect(root()).toBe('../');
      expect(root(1)).toBe('../../');
    } finally {
      setLang('en');
    }
    expect(t('Coming up')).toBe('Coming up');
    expect(cap('hoy')).toBe('Hoy');
  });
});
