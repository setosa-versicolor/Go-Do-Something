// What a person can ask for by tapping: the tiles, who's coming, and (in
// vibes.ts) the feel. Each is just canned words for the one parser. They live
// here, not in the page, so the tagging report can ask the same things the
// page does.

import { N } from './i18n';

/** [label, sub-line, the words it says]. A tile names a kind of outing, never a taste. The label and line are
 * shown with `t`; the words stay English, for the parser. */
export const TILES: [label: string, line: string, say: string][] = [
  [N('Food'), N('a snack to a real dinner'), 'food'],
  [N('Drinks'), N('dives to cocktail bars'), 'drinks'],
  [N('Coffee'), N('and somewhere to sit'), 'coffee'],
  [N('Outside'), N('a walk, a view, water'), 'outside'],
  [N('Art & ideas'), N('museums, books, talks'), 'art museum books'],
  [N('Music & shows'), N("whatever's on a stage"), 'music show'],
  [N('Play'), N('games and climbing'), 'play games'],
  [N('Something odd'), N('off the usual list'), 'odd'],
  // The one tile that is a wall, not a lean: only dated events and markets (intent.today).
  [N('Local today'), N("markets and what's on"), 'local today'],
];

export const COMPANY: [label: string, say: string][] = [[N('Just me'), ''], [N('A date'), 'date'], [N('Friends'), 'friends'], [N('Kids'), 'kids'], [N('A visitor'), 'visiting']];
