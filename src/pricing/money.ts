/** Integer division rounding halves up (towards +infinity). */
export function roundHalfUp(numerator: number, denominator: number): number {
  return Math.floor((2 * numerator + denominator) / (2 * denominator));
}

/** `percent` of `cents`, rounded half-up. */
export function percentOf(cents: number, percent: number): number {
  return roundHalfUp(cents * percent, 100);
}
