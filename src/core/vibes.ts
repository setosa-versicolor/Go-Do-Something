// Vibes: how the outing should feel, separate from what it is. A vibe never
// rules anything out. It is one more named part of the score, so "food" plus
// "chill" still means food, leaning toward the quiet places.

import { N } from './i18n';
import type { Mood } from './types';

export interface Vibe {
  id: string;
  /** These three are kept in English: translate with `t` where they're shown. */
  label: string;
  blurb: string;
  moods: Partial<Record<Mood, number>>;
  /** Why a pick was chosen, when the vibe is what tipped it. */
  line: string;
}

export const VIBES: Vibe[] = [
  { id: 'chill', label: N('Chill'), blurb: N('easy, unhurried'), moods: { cozy: 1, think: 0.6, nature: 0.3 }, line: N('Easygoing, like you asked.') },
  { id: 'upbeat', label: N('Upbeat'), blurb: N('energy, people, noise'), moods: { lively: 1 }, line: N('It has the energy you asked for.') },
  { id: 'romantic', label: N('Romantic'), blurb: N('good for two'), moods: { date: 1 }, line: N('Made for two, like you asked.') },
  { id: 'curious', label: N('Curious'), blurb: N('learn something'), moods: { learn: 1, think: 0.4 }, line: N("You'll come away knowing something new.") },
  { id: 'active', label: N('Active'), blurb: N('get moving'), moods: { move: 1 }, line: N("It'll get you moving, like you asked.") },
  { id: 'offbeat', label: N('Offbeat'), blurb: N('a little weird'), moods: { odd: 1 }, line: N('Offbeat, as requested.') },
];

/** 0 (nothing in common) … 1 (exactly that feel). */
export function vibeFit(vibe: Vibe, moods: Partial<Record<Mood, number>>): number {
  return Math.min(1, (Object.entries(vibe.moods) as [Mood, number][]).reduce((s, [m, w]) => s + w * (moods[m] ?? 0), 0));
}
