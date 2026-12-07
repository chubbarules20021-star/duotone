/** Pure browsing policies shared by the native bridge and regression tests. */
export function carPlayPage(total: number, requestedLimit: number, offset = 0) {
  const limit = Math.max(1, Math.min(100, Math.floor(requestedLimit) || 1));
  const size = Math.max(1, limit - (limit >= 3 ? 2 : limit === 2 ? 1 : 0));
  const start = Math.max(0, Math.min(Math.floor(offset) || 0, Math.max(0,total-1)));
  const end = Math.min(total, start+size);
  return {start, end, previous: limit >= 3 && start > 0 ? Math.max(0,start-size) : null,
    next: limit >= 2 && end < total ? end : null};
}

/** Browse art should use modest CDN sizes, preserving a reliable last fallback. */
export function browseArtwork(primary: string | null | undefined, candidates: readonly string[]): string[] {
  const compact = (url: string) => /^https:\/\/(?:[\w-]+\.)?(?:googleusercontent\.com|ggpht\.com)\//i.test(url)
    ? url.replace(/=w(\d+)-h(\d+)(?=-|$)/, (original,w,h) => Number(w) === Number(h) ? '=w480-h480' : original)
    : url;
  const urls = [...new Set([...(primary && !/ytimg\.com\//i.test(primary) ? [primary] : []), ...candidates].filter(u => /^https:\/\//i.test(u)).map(compact))];
  return urls.length <= 3 ? urls : [...urls.slice(0,2),urls[urls.length-1]!];
}
