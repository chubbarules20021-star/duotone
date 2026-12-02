import { procurarCancoes } from './ytMusic';
import type { Track } from '../types';
import type { CancaoDoYtMusic } from '../lib/cancoesDoYtMusic';
import { marcasDeVersao } from '../lib/trackMatch';

const cache = new Map<string, string>();
const misses = new Map<string, number>();
const pending = new Map<string, Promise<string | null>>();
const key = (t: Track) => t.source + ':' + t.sourceId;
const isThumbnail = (url: string | null) => !url || /^https?:\/\/[^/]*ytimg\.com\//i.test(url);

export function cachedAlbumArtwork<T extends Track>(track: T): T {
  if (track.source !== 'youtube' || !isThumbnail(track.artworkUrl)) return track;
  const artworkUrl = cache.get(key(track));
  return artworkUrl ? { ...track, artworkUrl } : track;
}
function normalize(value: string | null | undefined): string {
  return (value ?? '').normalize('NFKD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
    .replace(/\s*[([](?:official\s+)?(?:music\s+video|audio|video|lyrics?|visualizer)[)\]]\s*/g, ' ')
    .replace(/\s*-\s*topic$/i, '').replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
}

export function chooseAlbumArtwork(track: Track, songs: readonly CancaoDoYtMusic[]): string | null {
  const exact = songs.find(s => s.videoId === track.sourceId && s.capa && s.album);
  if (exact?.capa) return exact.capa;
  const artist = normalize(track.artist);
  const title = normalize(track.title);
  if (!artist || !title || !track.durationSeconds) return null;
  const matching = songs.filter(s => s.capa && s.album && normalize(s.artista) === artist
    && normalize(s.titulo) === title && marcasDeVersao(s.titulo) === marcasDeVersao(track.title)
    && s.duracaoSec != null && Math.abs(s.duracaoSec - track.durationSeconds!) <= 3
    && (!track.album || normalize(s.album) === normalize(track.album)));
  const covers = [...new Set(matching.map(s => s.capa!))];
  return covers.length === 1 ? covers[0] : null;
}

/** Non-blocking lookup; no audio/source changes, and no bulk playlist requests. */
export function resolveAlbumArtwork(track: Track): Promise<string | null> {
  if (track.source !== 'youtube' || !isThumbnail(track.artworkUrl)) return Promise.resolve(null);
  const id = key(track);
  if (cache.has(id)) return Promise.resolve(cache.get(id)!);
  if ((misses.get(id) ?? 0) > Date.now()) return Promise.resolve(null);
  const existing = pending.get(id);
  if (existing) return existing;
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 5000);
  const task = procurarCancoes([track.artist, track.title].filter(Boolean).join(' '), controller.signal)
    .then(songs => {
      if (controller.signal.aborted) return null;
      const cover = chooseAlbumArtwork(track, songs);
      if (cover) {
        cache.set(id, cover);
        if (cache.size > 2000) cache.delete(cache.keys().next().value!);
      } else {
        misses.set(id, Date.now() + 300000);
        if (misses.size > 2000) misses.delete(misses.keys().next().value!);
      }
      return cover;
    }).catch(() => null).finally(() => { clearTimeout(timeout); pending.delete(id); });
  pending.set(id, task);
  return task;
}
