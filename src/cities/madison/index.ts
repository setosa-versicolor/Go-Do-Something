import { applyReviews, type Reviews } from '../../core/reviews';
import { withWords, type Option, type PlaceWords } from '../../core/types';
import { city, PLACES } from './city';
export { city, PLACES };
import reviewData from './reviews.json';
export { VENUES as venues } from './venues';
export { LIBRARIES as libraries } from './libraries';
export { shape } from './shape';
export { ICE as ice } from './ice';

export const reviews = reviewData as Reviews;

/** The curated list with the latest reviews applied, in the page's language once that is loaded. */
export let places: Option[] = applyReviews(PLACES, reviews, Date.now());

/** Puts the places in another language's words (src/i18n/load.ts), before anything is drawn. */
export function setPlaceWords(words: Record<string, PlaceWords>): void {
  places = places.map((p) => withWords(p, words[p.id]));
}
