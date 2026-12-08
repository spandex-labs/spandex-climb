/** Out-of-the-saddle thresholds as fractions of FTP, with hysteresis. */
export const STAND_AT = 1.08;
export const SIT_AT = 1.0;

export function nextStanding(standing: boolean, ftpFraction: number): boolean {
  if (!standing && ftpFraction >= STAND_AT) return true;
  if (standing && ftpFraction <= SIT_AT) return false;
  return standing;
}
