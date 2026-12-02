import { comCatalogo } from '../state/catalogoDeFaixas';
import { cachedAlbumArtwork } from '../api/albumArtwork';
import { requireOptionalNativeModule } from 'expo';
import { useEffect } from 'react';
import { Platform } from 'react-native';
import { displayArtist, tituloDaFaixa } from '../lib/artistName';
import { lerFaixas } from '../lib/cacheDaBiblioteca';
import { getLikedSongs } from '../api/library';
import { getPlaylistTracks } from '../api/playlists';
import { pesquisarFaixas } from '../api/search';
import { useAuth } from '../state/auth';
import { usePlayer } from '../state/player';
import { usePlaylists } from '../state/playlists';
import type { Track } from '../types';

type Request = { id: string; action: string; value: string };
type Row = { title: string; detail?: string; token?: string; artwork?: string };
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
        tracks.set(token, { track, queue: list, account: owner });
        if (tracks.size > 1000) tracks.delete(tracks.keys().next().value!);
        return { title: tituloDaFaixa(track), detail: displayArtist(track), token, artwork: comCatalogo(cachedAlbumArtwork(track)).artworkUrl ?? '' };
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
          if (history?.dono === owner) rows = rowsFor(history.faixas, owner);
        } else if (owner && req.action === 'queue') {
          const player = usePlayer.getState();
          rows = player.upcomingQueue().slice(0, 100).map(({ track }) => {
            const token = String(++serial);
            tracks.set(token, { track, queue: player.queue, account: owner });
            if (tracks.size > 1000) tracks.delete(tracks.keys().next().value!);
            return { title: tituloDaFaixa(track), detail: displayArtist(track), token, artwork: comCatalogo(cachedAlbumArtwork(track)).artworkUrl ?? '' };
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
        } else if (owner && req.action === 'search') {
          searchAbort?.abort();
          const controller = new AbortController();
          searchAbort = controller;
          const timer = setTimeout(() => controller.abort(), 10000);
          try {
            const results = await pesquisarFaixas(req.value.trim().slice(0, 150), controller.signal);
            if (active && !controller.signal.aborted && account() === owner) rows = rowsFor(results, owner);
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
