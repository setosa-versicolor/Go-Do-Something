// Whether a site's robots.txt lets us open an address. For links to sites we haven't read the rules of ourselves.
// The usual reading: the group for our name if there is one, else the one for everybody; the longest matching rule
// wins, and Allow wins a tie. `*` is any run of characters and `$` the end.

export function mayOpen(robots: string, path: string, name: string): boolean {
  const groups: { agents: string[]; rules: { allow: boolean; path: string }[] }[] = [];
  let naming = false;
  for (const line of robots.split(/\r?\n/)) {
    const m = /^\s*(user-agent|allow|disallow)\s*:\s*([^#]*)/i.exec(line);
    if (!m) continue;
    const value = m[2]!.trim();
    if (/^user-agent$/i.test(m[1]!)) {
      if (!naming) groups.push({ agents: [], rules: [] });
      groups.at(-1)!.agents.push(value.toLowerCase());
      naming = true;
    } else {
      naming = false;
      if (value && groups.length) groups.at(-1)!.rules.push({ allow: /^allow$/i.test(m[1]!), path: value });
    }
  }
  const us = groups.filter((g) => g.agents.some((a) => a !== '*' && a && name.toLowerCase().includes(a)));
  const rules = (us.length ? us : groups.filter((g) => g.agents.includes('*'))).flatMap((g) => g.rules);
  const hits = rules.filter((r) => new RegExp(`^${r.path.replace(/[.+?^{}()|[\]\\]/g, '\\$&').replace(/\*/g, '.*').replace(/\$(?!$)/g, '\\$')}`).test(path));
  const best = hits.sort((a, b) => b.path.length - a.path.length || Number(b.allow) - Number(a.allow))[0];
  return best?.allow ?? true;
}
