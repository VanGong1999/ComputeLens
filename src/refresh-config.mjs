export const AUTO_REFRESH_MS = 5 * 60 * 1000;

export function cacheBustedUrl(path, timestamp = Date.now()) {
  return `${path}${path.includes('?') ? '&' : '?'}updated=${timestamp}`;
}
