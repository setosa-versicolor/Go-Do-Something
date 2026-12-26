import { describe, expect, it } from 'vitest';
import { parseIntent, resolveStart, saysNow } from '../src/core/intent';
import { at, TZ } from './helpers';

describe('intent', () => {
  it('hears moods in plain language', () => {
    expect(parseIntent('need to think').moods).toEqual({ think: 1 });
    expect(parseIntent('Date night').moods.date).toBe(1);
    expect(parseIntent('a friend is visiting').moods.showoff).toBe(1);
    expect(parseIntent('rainy afternoon')).toMatchObject({ moods: { cozy: 1 }, inside: true });
  });

  it('turns "kids need to burn energy" into a constraint and two moods', () => {
    const i = parseIntent('kids need to burn energy');
    expect(i.withKids).toBe(true);
    expect(i.moods).toMatchObject({ kids: 1, move: 1 });
  });

  it('knows a free evening is not about money', () => {
    expect(parseIntent('I have a free evening').cheap).toBe(false);
    expect(parseIntent('something free').cheap).toBe(true);
    expect(parseIntent('cheap date').cheap).toBe(true);
  });

  it('lets "surprise me" override stray mood words', () => {
    const i = parseIntent('surprise me with something fun');
    expect(i.surprise).toBe(true);
    expect(i.moods).toEqual({});
  });

  it('reads durations', () => {
    expect(parseIntent('I have two hours').durationMin).toBe(120);
    expect(parseIntent('90 minutes').durationMin).toBe(90);
    expect(parseIntent('1.5 hours').durationMin).toBe(90);
    expect(parseIntent('half an hour').durationMin).toBe(30);
    expect(parseIntent('a couple of hours').durationMin).toBe(120);
    expect(parseIntent('all afternoon').durationMin).toBe(240);
    expect(parseIntent('coffee').durationMin).toBeUndefined();
  });

  it('hears kinds of place without narrowing the taste', () => {
    expect(parseIntent('drinks')).toMatchObject({ moods: { drink: 1 }, kinds: ['bar'] });
    expect(parseIntent('coffee').kinds).toEqual(['cafe']);
    expect(parseIntent('music show').kinds).toEqual(['music', 'show']);
    expect(parseIntent('art museum books').kinds).toContain('bookstore');
    expect(parseIntent('surprise me with a bar').kinds).toEqual([]);
  });

  it('hears every form of a word, not only the bare one', () => {
    for (const [say, mood] of [['went hiking', 'move'], ['kayaking', 'move'], ['go swimming', 'move'], ['biking', 'move'], ['dancing', 'lively'], ['stargazing', 'nature']] as const) {
      expect(parseIntent(say).moods[mood], say).toBeGreaterThan(0);
    }
  });

  it('hears the everyday names for things the list has', () => {
    expect(parseIntent('pizza and a beer').kinds).toEqual(['food', 'market', 'bar']);
    expect(parseIntent('the beach').kinds).toEqual(['water']);
    expect(parseIntent('somewhere with a view').kinds).toEqual(['view']);
    expect(parseIntent('the farmers market').kinds).toContain('market');
    expect(parseIntent('the zoo with my nephew')).toMatchObject({ withKids: true, kinds: ['play'] });
    expect(parseIntent('happy hour').moods.drink).toBe(1);
    expect(parseIntent('somewhere to study').moods.think).toBeGreaterThan(0);
    expect(parseIntent('is there a festival').today).toBe(true);
  });

  it('knows sledding and skiing need snow, and a surprise forgets it', () => {
    expect(parseIntent('sledding').snow).toBe(true);
    expect(parseIntent('cross country skiing').snow).toBe(true);
    expect(parseIntent('snowy afternoon').snow).toBe(false);
    expect(parseIntent('surprise me, maybe sledding').snow).toBe(false);
  });

  it('still says it is lost on what the list does not carry, rather than guessing', () => {
    for (const say of ['ice skating', 'a spa day', 'yoga']) expect(parseIntent(say).lost, say).toBe(true);
  });

  it('knows "now" as this minute, so it wins over a start of any time today', () => {
    for (const say of ['coffee right now', "what's open now?", '¿Qué hay ahora?']) expect(saysNow(say), say).toBe(true);
    for (const say of ['snow', 'nowhere special', 'I know a bar', 'coffee', '']) expect(saysNow(say), say).toBe(false);
  });

  it('hears "any time today" as the whole day, not as a time', () => {
    expect(parseIntent('somewhere to eat later today')).toMatchObject({ anytime: true, start: undefined });
    expect(parseIntent('a show, any time today').heard).toContain('any time today');
    expect(parseIntent('live music anytime').anytime).toBe(true);
    expect(parseIntent('live music tonight').anytime).toBe(false);
  });

  it('is empty, not lost, when nothing is said', () => {
    expect(parseIntent('')).toMatchObject({ moods: {}, lost: false, heard: [] });
  });

  it('admits when it understood nothing, rather than failing silently', () => {
    const i = parseIntent('xyzzy plugh');
    expect(i.lost).toBe(true);
    expect(i.moods).toEqual({});
  });

  it('resolves start times in the city zone and never in the past', () => {
    const wed3pm = at(2026, 11, 11, 15);
    expect(resolveStart(parseIntent('tonight').start, wed3pm, TZ)).toBe(at(2026, 11, 11, 18));
    expect(resolveStart(parseIntent('tomorrow morning').start, wed3pm, TZ)).toBe(at(2026, 11, 12, 9));
    expect(resolveStart(parseIntent('saturday morning').start, wed3pm, TZ)).toBe(at(2026, 11, 14, 9));
    expect(resolveStart(parseIntent('tomorrow').start, wed3pm, TZ)).toBe(at(2026, 11, 12, 10));
    // "tonight" at 9 pm means now.
    const wed9pm = at(2026, 11, 11, 21);
    expect(resolveStart(parseIntent('tonight').start, wed9pm, TZ)).toBe(wed9pm);
    // "this morning" in the afternoon means now, not eight hours ago.
    expect(resolveStart(parseIntent('morning coffee').start, wed3pm, TZ)).toBe(wed3pm);
    // "wednesday evening" asked on Wednesday at 9 pm means next week.
    expect(resolveStart(parseIntent('wednesday evening').start, wed9pm, TZ)).toBe(at(2026, 11, 18, 18));
    expect(resolveStart(undefined, wed3pm, TZ)).toBe(wed3pm);
  });

  it('uses the city date even when UTC has already rolled over', () => {
    // 11 pm Wednesday in Madison is Thursday in UTC. "Tomorrow" is still Thursday.
    const late = at(2026, 11, 11, 23);
    expect(resolveStart(parseIntent('tomorrow morning').start, late, TZ)).toBe(at(2026, 11, 12, 9));
  });
});

describe('asking to be outside', () => {
  it('is heard as its own request, not only as a mood', () => {
    expect(parseIntent('outside')).toMatchObject({ outside: true, inside: false });
    expect(parseIntent('somewhere outdoors with friends').outside).toBe(true);
    expect(parseIntent('a walk by the lake').outside).toBe(false);
  });

  it('cancels out when both are asked for at once', () => {
    expect(parseIntent('inside or outside')).toMatchObject({ inside: false, outside: false });
  });

  describe('in Spanish', () => {
    const es = (s: string) => parseIntent(s, 'es');

    it('reads the example under the box', () => {
      const i = es('tarde lluviosa, dos horas, barato');
      expect(i).toMatchObject({ moods: { cozy: 1 }, inside: true, cheap: true, durationMin: 120, start: { at: 13 * 60 } });
    });

    it('tells tomorrow from the morning', () => {
      expect(es('mañana').start).toEqual({ dayOffset: 1 });
      expect(es('mañana por la mañana').start).toEqual({ dayOffset: 1, at: 9 * 60 });
      expect(es('esta mañana').start).toEqual({ dayOffset: 0, at: 9 * 60 });
      expect(es('pasado mañana').start).toEqual({ dayOffset: 2 });
      expect(es('el sábado por la tarde').start).toEqual({ weekday: 6, at: 13 * 60 });
      expect(es('esta noche').start).toEqual({ dayOffset: 0, at: 18 * 60 });
      expect(es('al atardecer').start).toMatchObject({ sun: 'sunset' });
    });

    it('reads "más tarde" as later today, not the afternoon', () => {
      const i = es('más tarde');
      expect(i.anytime).toBe(true);
      expect(i.start).toBeUndefined();
    });

    it('hears with or without accents, and says what it heard as it was typed', () => {
      expect(es('musica en vivo').kinds).toEqual(['music', 'show']);
      expect(es('Música en vivo').heard).toContain('música');
      expect(es('niños').withKids).toBe(true);
    });

    it('reads durations', () => {
      expect(es('media hora').durationMin).toBe(30);
      expect(es('una hora y media').durationMin).toBe(90);
      expect(es('90 minutos').durationMin).toBe(90);
      expect(es('toda la tarde').durationMin).toBe(240);
      expect(es('un par de horas').durationMin).toBe(120);
    });

    it('does not read Spanish words as English ones', () => {
      expect(es('son las cinco').withKids).toBe(false); // "son" is "they are"
      expect(es('solo una cerveza').moods).toEqual({ drink: 1 }); // "solo" is "only"
      expect(parseIntent('my son', 'en').withKids).toBe(true);
    });

    it('still reads the canned English words of the tiles and the time choices', () => {
      expect(es('food').kinds).toContain('food');
      expect(es('tomorrow morning').start).toEqual({ dayOffset: 1, at: 9 * 60 });
      expect(es('surprise me').surprise).toBe(true);
    });

    it('knows a free afternoon is about time, and "gratis" is about money', () => {
      expect(es('tengo una tarde libre').cheap).toBe(false);
      expect(es('algo gratis').cheap).toBe(true);
    });

    it('is never silent', () => {
      expect(es('xyzzy').lost).toBe(true);
      expect(es('sorpréndeme')).toMatchObject({ surprise: true, lost: false });
    });
  });
});
