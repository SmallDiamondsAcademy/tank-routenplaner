export function isCoord(c) {
  return (
    Array.isArray(c) &&
    c.length === 2 &&
    c.every((n) => typeof n === 'number' && Number.isFinite(n)) &&
    Math.abs(c[0]) <= 180 &&
    Math.abs(c[1]) <= 90
  );
}

export function clampNumber(value, min, max, fallback) {
  const n = Number(value);
  if (!Number.isFinite(n)) return fallback;
  return Math.min(max, Math.max(min, n));
}
