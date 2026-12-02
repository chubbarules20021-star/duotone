import { comCatalogo } from '../state/catalogoDeFaixas';
import { cachedAlbumArtwork } from '../api/albumArtwork';
import { requireOptionalNativeModule } from 'expo';
import { useEffect } from 'react';
import { Platform } from 'react-native';
import { displayArtist, tituloDaFaixa } from '../lib/artistName';
import { faixasEmCache, lerFaixas } from '../lib/cacheDaBiblioteca';
import { getLikedSongs, getLibrary } from '../api/library';
import { useMisturaDoDia } from '../state/misturaDoDia';
import { capaEmAltaResolucao } from '../lib/capaGrande';
import { capaGrande } from '../state/capasGrandes';
import { getEscutasRecentes, getHeavyRotation } from '../api/plays';
import { pesquisarNaBiblioteca } from '../lib/pesquisaLocal';
import { getPlaylistTracks } from '../api/playlists';
import { pesquisarFaixas } from '../api/search';
import { useAuth } from '../state/auth';
import { usePlayer } from '../state/player';
import { usePlaylists } from '../state/playlists';
import type { Track } from '../types';

type Request = { id: string; action: string; value: string };
type Row = { title: string; detail?: string; token?: string; artwork?: string };
function within<T>(work: Promise<T>, ms: number, fallback: T): Promise<T> {
  return new Promise(resolve => {
    const timer = setTimeout(() => resolve(fallback), ms);
    work.then(value => { clearTimeout(timer); resolve(value); }, () => { clearTimeout(timer); resolve(fallback); });
  });
}
const cover = (track: Track) => {
  const uri = comCatalogo(cachedAlbumArtwork(track)).artworkUrl;
  const resolved = comCatalogo(cachedAlbumArtwork(track));
  // Only use a larger video image when prefetch has actually found it.
  // The native list loader accepts a single URL; don't replace a working thumbnail with a speculative 404.
  return uri ? (capaGrande(resolved) ?? capaEmAltaResolucao(uri)) : '';
};
type Selection = { track: Track; queue: Track[]; account: string };
const account = () => {
  const auth = useAuth.getState();
  return auth.session?.user.id ?? auth.offlineUserId ?? null;
};

export function useCarPlay() {
  useEffect(() => {
    if (Platform.OS !== 'ios') return;
    const native = requireOptionalNativeModule('DuotoneCarPlay');
    if (!native) return;
    let active = true;
    let serial = 0;
    let searchAbort: AbortController | undefined;
    const tracks = new Map<string, Selection>();
    const playlistIds = new Map<string, { id: string; account: string }>();
    const unsubscribeAuth = useAuth.subscribe((now, before) => {
      if ((now.session?.user.id ?? now.offlineUserId) !== (before.session?.user.id ?? before.offlineUserId)) {
        tracks.clear(); playlistIds.clear(); searchAbort?.abort();
      }
    });
    function rowsFor(list: Track[], owner: string): Row[] {
      return list.slice(0, 100).map(track => {
        const token = String(++serial);
        tracks.set(token, { track: comCatalogo(cachedAlbumArtwork(track)), queue: list, account: owner });
        if (tracks.size > 1000) tracks.delete(tracks.keys().next().value!);
        return { title: tituloDaFaixa(track), detail: displayArtist(track), token, artwork: cover(track) };
      });
    }
    const sub = native.addListener('onRequest', async (req: Request) => {
      const owner = account();
      let rows: Row[] = [];
      try {
        if (owner && req.action === 'liked') {
          const list = await lerFaixas(getLikedSongs);
          if (active && account() === owner) rows = rowsFor(list, owner);
        } else if (owner && req.action === 'recent') {
          const history = usePlayer.getState().escutasDaSessao;
          const sessionTracks = history?.dono === owner ? history.faixas : [];
          const recent = await within(getEscutasRecentes(30, 100), 3500, [] as {track:Track;em:number}[]);
          if (active && account() === owner) {
            const unique = new Map<string, Track>();
            for (const track of [...sessionTracks, ...recent.map(x => x.track)]) {
              const key = track.source + ':' + track.sourceId;
              if (!unique.has(key)) unique.set(key, track);
            }
            rows = rowsFor([...unique.values()], owner);
          }
        } else if (owner && req.action === 'daily') {
          await within(useMisturaDoDia.getState().carregar(), 7000, undefined);
          if (active && account() === owner) rows = rowsFor(useMisturaDoDia.getState().faixas, owner);
        } else if (owner && req.action === 'heavy') {
          const list = await within(getHeavyRotation(100), 7000, [] as Track[]);
          if (active && account() === owner) rows = rowsFor(list, owner);
        } else if (owner && req.action === 'queue') {
          const player = usePlayer.getState();
          rows = player.upcomingQueue().slice(0, 100).map(({ track }) => {
            const token = String(++serial);
            tracks.set(token, { track, queue: player.queue, account: owner });
            if (tracks.size > 1000) tracks.delete(tracks.keys().next().value!);
            return { title: tituloDaFaixa(track), detail: displayArtist(track), token, artwork: cover(track) };
          });
        } else if (owner && req.action === 'playlists') {
          await usePlaylists.getState().carregar();
          if (active && account() === owner) {
            playlistIds.clear();
            rows = usePlaylists.getState().items.slice(0, 100).map(p => {
              const token = String(++serial);
              playlistIds.set(token, { id: p.id, account: owner });
              return { title: p.name, detail: String(p.trackCount) + ' songs', token, artwork: p.artworks[0] ?? '' };
            });
          }
        } else if (owner && req.action === 'playlist') {
          const entry = playlistIds.get(req.value);
          if (entry?.account === owner) {
            const list = await getPlaylistTracks(entry.id);
            if (active && account() === owner) rows = rowsFor(list, owner);
          }
        } else if (owner && (req.action === 'search' || req.action === 'search-full')) {
          searchAbort?.abort();
          const controller = new AbortController();
          searchAbort = controller;
          const full = req.action === 'search-full';
          const budget = full ? 8000 : 2200;
          const timer = setTimeout(() => controller.abort(), budget);
          try {
            const query = req.value.trim().slice(0,150);
            const cached = faixasEmCache(getLibrary) ?? [];
            const local = within(lerFaixas(getLibrary).then(list => pesquisarNaBiblioteca(query,list.map(comCatalogo),full?40:8)), budget, pesquisarNaBiblioteca(query,cached.map(comCatalogo),full?40:8));
            const remote = within(pesquisarFaixas(query, controller.signal), budget, [] as Track[]);
            const [saved, results] = await Promise.all([local,remote]);
            if (active && searchAbort === controller && account() === owner) {
              const unique = new Map<string, Track>();
              for (const t of [...saved,...results]) {
                const key=t.source+':'+t.sourceId;
                if (!unique.has(key)) unique.set(key,t);
              }
              rows=rowsFor([...unique.values()].slice(0,full?100:12),owner);
            }
          } finally { clearTimeout(timer); }
        } else if (active && owner && req.action === 'play') {
          const selected = tracks.get(req.value);
          if (selected?.account === owner) {
            await usePlayer.getState().playTrack(selected.track, selected.queue, false);
            if (account() === owner) rows = [{ title: 'Selected' }];
          }
        }
      } catch { rows = []; }
      finally {
        if (active) native.respond(req.id, JSON.stringify(account() === owner ? rows : []));
      }
    });
    return () => { active = false; sub.remove(); unsubscribeAuth(); searchAbort?.abort(); tracks.clear(); playlistIds.clear(); };
  }, []);
}
