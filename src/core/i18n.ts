// The page's language. English is written in the code and is the key: `t('How long have you got?')` gives the
// same words in English and their translation in another language. A phrase kept in a table, to be said
// later, is marked with `N(…)` where it's written and translated with `t(…)` where it's said, so the page
// builder can write the same page in each language from one run.
//
// To add a language: a dictionary in src/i18n/ (the test lists every phrase it still needs), the place
// prose (src/cities/<city>/<lang>.ts), the words for typed requests (src/core/intent.ts), an entry here,
// and its loader (src/i18n/load.ts).

export type Lang = 'en' | 'es';

export interface LangInfo {
  code: Lang;
  /** Its own name for itself, for the switch. */
  name: string;
  /** Where its app lives, under the site's root. */
  path: string;
  /** For Intl and the html element. */
  locale: string;
}

export const LANGS: LangInfo[] = [
  { code: 'en', name: 'English', path: '', locale: 'en-US' },
  { code: 'es', name: 'Español', path: 'es/', locale: 'es-US' },
];

/** Each language's phrases, added when that language is loaded: an English page never downloads the others. */
const DICTS: Partial<Record<Lang, Record<string, string>>> = {};
export const addPhrases = (l: Lang, phrases: Record<string, string>): void => {
  DICTS[l] = { ...DICTS[l], ...phrases };
};

/** In the browser, the page says which language it is (`<html lang="es">`); anywhere else, English until told. */
let lang: Lang = typeof document !== 'undefined' && /^es\b/i.test(document.documentElement.lang) ? 'es' : 'en';

export const getLang = (): Lang => lang;
export const setLang = (l: Lang): void => {
  lang = l;
};
export const langInfo = (l: Lang = lang): LangInfo => LANGS.find((x) => x.code === l)!;

/** The phrase in the page's language, with `{name}` filled in from `vars`. A phrase not yet translated stays English. */
export function t(en: string, vars?: Record<string, string | number>): string {
  const said = DICTS[lang]?.[en] ?? en;
  if (!vars) return said;
  // A blank filled with something ending in a dot ("4:22 p.m.") before the sentence's own dot keeps just one.
  return said.replace(/\{(\w+)\}(\.?)/g, (all, k: string, dot: string) => {
    if (!(k in vars)) return all;
    const v = String(vars[k]);
    return v + (dot && v.endsWith('.') ? '' : dot);
  });
}

/** Marks a phrase kept for later, so it's found and translated; says it unchanged. Translate it with `t` when it's used. */
export const N = <T extends string>(en: T): T => en;

/** To the site's root, where the data files live, from a page `depth` folders under the language's home: './' or '../' for the app. */
export const root = (depth = 0): string => '../'.repeat(depth + langInfo().path.split('/').filter(Boolean).length) || './';

/** The first letter up, for a phrase that starts a sentence. */
export const cap = (s: string): string => s.charAt(0).toUpperCase() + s.slice(1);
