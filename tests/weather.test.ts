import { describe, expect, it } from 'vitest';
import { HOUR } from '../src/core/time';
import { conditionsFor } from '../src/core/weather';
import { at, weatherOf } from './helpers';

const morning = at(2026, 12, 17, 8);
const word = (h: Parameters<typeof weatherOf>[1]) => conditionsFor(weatherOf(morning, h), morning, morning + HOUR).word;

describe('rain or snow', () => {
  it('calls light precipitation below freezing flurries, whatever the code says', () => {
    expect(word({ tempF: 28, code: 51 })).toBe('flurries'); // drizzle
    expect(word({ tempF: 28, code: 3, precipProb: 50 })).toBe('flurries'); // overcast, with a chance
    expect(word({ tempF: 28, code: 63 })).toBe('snowing'); // moderate rain
  });
  it('keeps freezing drizzle and freezing rain as they are', () => {
    expect(word({ tempF: 28, code: 56 })).toBe('drizzly');
    expect(word({ tempF: 30, code: 67 })).toBe('raining');
  });
  it('still rains above freezing', () => {
    expect(word({ tempF: 36, code: 51 })).toBe('drizzly');
    expect(word({ tempF: 36, code: 73 })).toBe('snowing');
  });
});
