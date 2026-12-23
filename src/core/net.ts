// Every request the app makes for data goes through here. A request that hangs (a phone between masts, a
// captive portal) would otherwise hang for minutes: the weather's retry would never run and the kept
// forecast would never be used. So each one gives up after a while and counts as unknown, like any failure.

/**
 * JSON from `url`, read by `parse`; or null if the request failed, wasn't OK, wasn't JSON, took longer than
 * `ms` (headers and body together), or `parse` threw.
 */
export async function fetchJson<T>(url: string, parse: (json: unknown) => T | null, ms = 8000): Promise<T | null> {
  const stop = typeof AbortController === 'undefined' ? null : new AbortController();
  const timer = setTimeout(() => stop?.abort(), ms);
  try {
    const res = await fetch(url, stop ? { signal: stop.signal } : undefined);
    return res.ok ? parse(await res.json()) : null;
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}
