// Every phrase the app says, as written in English: the first argument of each `t(…)` and `N(…)` call in
// src/ (`tr(…)` where a file already uses `t` for a time). The i18n test checks each language has them all;
// run `npx tsx scripts/i18n-keys.ts es` to print the ones a language is missing.

import { readdirSync, readFileSync, statSync } from 'node:fs';

const SRC = new URL('../src/', import.meta.url).pathname;

function files(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = dir + name;
    if (statSync(path).isDirectory()) return name === 'i18n' ? [] : files(path + '/');
    return /\.tsx?$/.test(name) && !name.endsWith('.d.ts') ? [path] : [];
  });
}

/** The string literal starting at `i` (a quote), unescaped; null if it isn't one, or has `${…}` in it. */
function literal(src: string, i: number): string | null {
  const q = src[i];
  if (q !== "'" && q !== '"' && q !== '`') return null;
  let out = '';
  for (let j = i + 1; j < src.length; j++) {
    const c = src[j]!;
    if (c === q) return out;
    if (c === '\\') {
      const n = src[++j]!;
      out += n === 'n' ? '\n' : n === 't' ? '\t' : n === 'u' ? String.fromCharCode(parseInt(src.slice(j + 1, (j += 4) + 1), 16)) : n;
      continue;
    }
    if (q === '`' && c === '$' && src[j + 1] === '{') return null;
    if (q !== '`' && c === '\n') return null;
    out += c;
  }
  return null;
}

/** The first argument of the call whose argument list starts at `i`: up to its first comma or closing paren at depth 0. */
function firstArg(src: string, i: number): string {
  let depth = 0;
  for (let j = i; j < src.length; j++) {
    const c = src[j]!;
    if (c === "'" || c === '"' || c === '`') {
      let k = j + 1;
      while (k < src.length && src[k] !== c) k += src[k] === '\\' ? 2 : 1;
      j = k;
    } else if ('([{'.includes(c)) depth++;
    else if (')]}'.includes(c)) {
      if (depth === 0) return src.slice(i, j);
      depth--;
    } else if (c === ',' && depth === 0) return src.slice(i, j);
  }
  return src.slice(i);
}

/**
 * phrase → where it's used ("core/match.ts:612"). A phrase the scanner can't read is listed under '': an `N(…)`
 * not written out, or a `t(…)` choosing between phrases inside the call (`t(x ? 'a' : 'b')`).
 */
export function phrases(): Map<string, string[]> {
  const out = new Map<string, string[]>();
  const add = (k: string, where: string) => out.set(k, [...(out.get(k) ?? []), where]);
  for (const path of files(SRC)) {
    const src = readFileSync(path, 'utf8');
    for (const m of src.matchAll(/(?<![\w$.'"])(tr|t|N)\(\s*/g)) {
      const line = src.slice(src.lastIndexOf('\n', m.index) + 1, m.index);
      if (/^\s*(\/\/|\*|\/\*)/.test(line) || /(^|[^:])\/\/ /.test(line)) continue; // a comment talking about t(…)
      const where = `${path.slice(SRC.length)}:${src.slice(0, m.index).split('\n').length}`;
      const said = literal(src, m.index! + m[0].length);
      // `t(x)` of a phrase marked elsewhere is fine; a marked phrase must be written out to be found.
      if (said !== null) add(said, where);
      else if (m[1] === 'N') add('', where);
      else if (/^(?!N\()[\s\S]*?(['"`])[^'"`]/.test(firstArg(src, m.index! + m[0].length))) add('', where);
    }
  }
  return out;
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const lang = process.argv[2] ?? 'es';
  const dict = (await import(`../src/i18n/${lang}.ts`))[lang] as Record<string, string>;
  const all = phrases();
  const missing = [...all.keys()].filter((k) => k && !(k in dict));
  console.log(JSON.stringify(Object.fromEntries(missing.map((k) => [k, ''])), null, 1));
  console.error(`${missing.length} of ${all.size - (all.has('') ? 1 : 0)} phrases missing in ${lang}; unused: ${Object.keys(dict).filter((k) => !all.has(k)).length}; unwritten: ${(all.get('') ?? []).join(', ') || 'none'}`);
}
