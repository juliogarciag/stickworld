/**
 * `share` from 0 to 1, starting and ending gently, as a hand moves (smoothstep): 0 for 0, 1 for 1.
 */
export function getEased(share: number): number {
  return share * share * (3 - 2 * share);
}
