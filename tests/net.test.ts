import { afterEach, describe, expect, it, vi } from 'vitest';
import { fetchJson } from '../src/core/net';

const ok = (body: unknown) => Promise.resolve(new Response(JSON.stringify(body), { status: 200 }));

describe('asking for data', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.useRealTimers();
  });

  it('hands the parsed body back', async () => {
    vi.stubGlobal('fetch', () => ok({ n: 2 }));
    expect(await fetchJson('x', (j) => (j as { n: number }).n * 2)).toBe(4);
  });

  it('gives up on a request that never answers, rather than waiting on it for ever', async () => {
    vi.useFakeTimers();
    vi.stubGlobal('fetch', (_: string, init?: RequestInit) =>
      new Promise((_, fail) => init?.signal?.addEventListener('abort', () => fail(new DOMException('aborted', 'AbortError')))));
    const got = fetchJson('x', () => 'never', 5000);
    await vi.advanceTimersByTimeAsync(5000);
    expect(await got).toBeNull();
  });

  it('treats a failure, a bad status, bad JSON or a parser that throws as unknown', async () => {
    vi.stubGlobal('fetch', () => Promise.reject(new TypeError('offline')));
    expect(await fetchJson('x', () => 1)).toBeNull();
    vi.stubGlobal('fetch', () => Promise.resolve(new Response('{}', { status: 503 })));
    expect(await fetchJson('x', () => 1)).toBeNull();
    vi.stubGlobal('fetch', () => Promise.resolve(new Response('<html>', { status: 200 })));
    expect(await fetchJson('x', () => 1)).toBeNull();
    vi.stubGlobal('fetch', () => ok({}));
    expect(await fetchJson('x', () => { throw new Error('bad shape'); })).toBeNull();
  });
});
