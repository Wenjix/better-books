/**
 * Where the ribbon hangs: how far below straight ahead, and how far away.
 *
 * It rests just above the book: its lower edge a small gap over the top of
 * the stand, wherever the book has been tuned to wait, and at the book's own
 * distance. The distance matters. A hand is lower than the eye, so a ribbon
 * hung out by the painting that only looks "just above the book" from the eye
 * is behind the book as the hand sees it: the ray passes through the book,
 * and the pinch closes the plate. Hung at the book's distance it really is
 * above the stand, from the eye and from any hand.
 *
 * `lowestDeg` is the tunable: a smaller number lifts the ribbon up the view,
 * clear of the book. It then hangs at `farDistanceM`, out by the painting,
 * where the notes do.
 */
export function ribbonRest(o: {
  lowestDeg: number;
  bookTopDeg: number;
  bookDistanceM: number;
  farDistanceM: number;
  halfHeightDeg: number;
  gapDeg: number;
}): { dropDeg: number; distanceM: number; atBook: boolean } {
  const aboveBook = o.bookTopDeg - o.gapDeg - o.halfHeightDeg;
  if (o.lowestDeg >= aboveBook) return { dropDeg: Math.max(0, aboveBook), distanceM: o.bookDistanceM, atBook: true };
  return { dropDeg: Math.max(0, o.lowestDeg), distanceM: o.farDistanceM, atBook: false };
}
