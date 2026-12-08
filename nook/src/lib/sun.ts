/**
 * Sunrise and sunset for Trinity (Front Square), using the NOAA solar position approximation.
 * Accurate to a minute or two, which is plenty for "is it dark outside?".
 */
const LAT = 53.3438;
const LNG = -6.2546;
const rad = Math.PI / 180;

/** Sunrise and sunset for the UTC calendar day containing `d`, as Date instants. */
export function sunTimes(d: Date): { rise: Date; set: Date } {
  const day0 = Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate());
  const doy = Math.floor((day0 - Date.UTC(d.getUTCFullYear(), 0, 0)) / 864e5);
  const g = ((2 * Math.PI) / 365) * (doy - 1 + 0.5); // fractional year at noon
  const eqTime =
    229.18 * (0.000075 + 0.001868 * Math.cos(g) - 0.032077 * Math.sin(g) - 0.014615 * Math.cos(2 * g) - 0.040849 * Math.sin(2 * g));
  const decl =
    0.006918 - 0.399912 * Math.cos(g) + 0.070257 * Math.sin(g) - 0.006758 * Math.cos(2 * g) + 0.000907 * Math.sin(2 * g) -
    0.002697 * Math.cos(3 * g) + 0.00148 * Math.sin(3 * g);
  // Hour angle for the sun's centre 0.833° below the horizon (refraction + disc).
  const cosH = (Math.cos(90.833 * rad) - Math.sin(LAT * rad) * Math.sin(decl)) / (Math.cos(LAT * rad) * Math.cos(decl));
  const ha = Math.acos(Math.min(1, Math.max(-1, cosH))) / rad;
  const riseMin = 720 - 4 * (LNG + ha) - eqTime;
  const setMin = 720 - 4 * (LNG - ha) - eqTime;
  return { rise: new Date(day0 + riseMin * 6e4), set: new Date(day0 + setMin * 6e4) };
}

/** True between sunset and sunrise in Dublin. */
export function isDark(now: Date): boolean {
  const { rise, set } = sunTimes(now);
  return now < rise || now > set;
}
