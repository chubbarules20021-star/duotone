import { comCatalogo } from '../state/catalogoDeFaixas';
import { cachedAlbumArtwork, resolveAlbumArtwork } from '../api/albumArtwork';
import { requireOptionalNativeModule } from 'expo';
import { useEffect } from 'react';
import { create } from 'zustand';
import { Platform } from 'react-native';
import { displayArtist, tituloDaFaixa } from '../lib/artistName';
import { faixasEmCache, lerFaixas } from '../lib/cacheDaBiblioteca';
import { getLikedSongs, getLibrary, checkIsSaved, saveToLibrary, removeFromLibrary } from '../api/library';
import { useSaved } from '../state/saved';
import { useMisturaDoDia } from '../state/misturaDoDia';
import { capaEmAltaResolucao, candidatasDaCapaGrande } from '../lib/capaGrande';

import { getEscutasRecentes, getHeavyRotation } from '../api/plays';
import { pesquisarNaBiblioteca } from '../lib/pesquisaLocal';
import { getPlaylistTracks } from '../api/playlists';
import { getSearchHistory, addSearchHistoryEntry } from '../api/searchHistory';
import { pesquisarFaixas } from '../api/search';
import { useAuth } from '../state/auth';
import { usePlayer } from '../state/player';
import { usePlaylists } from '../state/playlists';
import type { Track } from '../types';

type Request = { id: string; action: string; value: string };
type Row = { title: string; detail?: string; token?: string; artwork?: string; fallback?: string };
function within<T>(work: Promise<T>, ms: number, fallback: T): Promise<T> {
  return new Promise(resolve => {
    const timer = setTimeout(() => resolve(fallback), ms);
    work.then(value => { clearTimeout(timer); resolve(value); }, () => { clearTimeout(timer); resolve(fallback); });
  });
}
const cover = (track: Track) => {
  const t = comCatalogo(cachedAlbumArtwork(track));
  return candidatasDaCapaGrande(t).join('|');
};
type Selection = { track: Track; queue: Track[]; account: string };
const account = () => {
  const auth = useAuth.getState();
  return auth.session?.user.id ?? auth.offlineUserId ?? null;
};

// CarPlay can be active even while the phone UIWindowScene is inactive.
export const useCarPlayConnection = create<{ connected: boolean }>(() => ({ connected: false }));

function waitForAuth(): Promise<void> {
  const ready = () => {
    const auth = useAuth.getState();
    return !!auth.session || (auth.initialized && !auth.offlineUserId);
  };
  if (ready()) return Promise.resolve();
  return new Promise(resolve => {
    const finish = () => { clearTimeout(timer); off(); resolve(); };
    const off = useAuth.subscribe(() => { if (ready()) finish(); });
    const timer = setTimeout(finish, 4500);
    if (ready()) finish();
  });
}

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
    const groups = new Map<string, {list: Track[]; account: string}>();
    let changingLike = false;
    let lastControls = '';
    function publishControls() {
      const p = usePlayer.getState();
      const track = account() ? p.current : null;
      const next = JSON.stringify({
        current: !!track, liked: !!track && useSaved.getState().isSaved(track),
        shuffle: p.shuffle, repeat: p.repeatMode,
        trackID: track ? track.source + ':' + track.sourceId : '',
        trackTitle: track ? tituloDaFaixa(track) : '',
        trackArtist: track ? displayArtist(track) : '',
        trackArtwork: track ? cover(track) : '',
      });
      if (next !== lastControls) { lastControls = next; native?.setPlaybackControls?.(next); }
    }
    const offPlayer = usePlayer.subscribe((a,b) => {
      if (a.current !== b.current || a.shuffle !== b.shuffle || a.repeatMode !== b.repeatMode) publishControls();
    });
    const offSaved = useSaved.subscribe(publishControls);
    const unsubscribeAuth = useAuth.subscribe((now, before) => {
      if ((now.session?.user.id ?? now.offlineUserId) !== (before.session?.user.id ?? before.offlineUserId)) {
        tracks.clear(); playlistIds.clear(); groups.clear(); searchAbort?.abort(); publishControls();
        native.invalidateHome?.();
      }
    });
    publishControls();
    function rowsFor(list: Track[], owner: string, limit = 100): Row[] {
      return list.slice(0, limit).map(track => {
        const token = String(++serial);
        tracks.set(token, { track: comCatalogo(cachedAlbumArtwork(track)), queue: list, account: owner });
        if (tracks.size > 1000) tracks.delete(tracks.keys().next().value!);
        return { title: tituloDaFaixa(track), detail: displayArtist(track), token, artwork: cover(track) };
      });
    }
    const sub = native.addListener('onRequest', async (req: Request) => {
      if (req.action === 'connection') {
        useCarPlayConnection.setState({ connected: req.value === 'connected' });
        return;
      }
      await waitForAuth();
      if (!active) return;
      const owner = account();
      let rows: Row[] = [];
      const shelfLimit = req.value === 'shelf' ? 4 : 100;
      try {
        if (owner && req.action === 'search-history') {
          const history = await within(getSearchHistory(), 3500, [] as string[]);
          if (active && account() === owner) rows = history.slice(0, 10).map(title => ({title}));
        } else if (owner && req.action === 'liked') {
          const list = faixasEmCache(getLikedSongs) ?? await within(lerFaixas(getLikedSongs), 6500, [] as Track[]);
          if (active && account() === owner) rows = rowsFor(list, owner, shelfLimit);
        } else if (owner && req.action === 'recent') {
          const history = usePlayer.getState().escutasDaSessao;
          const sessionTracks = history?.dono === owner ? history.faixas : [];
          const recent = req.value === 'shelf' && sessionTracks.length >= 4 ? [] : await within(getEscutasRecentes(30, req.value === 'shelf' ? 12 : 100), 3000, [] as {track:Track;em:number}[]);
          if (active && account() === owner) {
            const unique = new Map<string, Track>();
            for (const track of [...sessionTracks, ...recent.map(x => x.track)]) {
              const key = track.source + ':' + track.sourceId;
              if (!unique.has(key)) unique.set(key, track);
            }
            rows = rowsFor([...unique.values()], owner, shelfLimit);
          }
        } else if (owner && req.action === 'daily') {
          await within(useMisturaDoDia.getState().carregar(), 7000, undefined);
          if (active && account() === owner) rows = rowsFor(useMisturaDoDia.getState().faixas, owner, shelfLimit);
        } else if (owner && req.action === 'heavy') {
          const list = await within(getHeavyRotation(100), 7000, [] as Track[]);
          if (active && account() === owner) rows = rowsFor(list, owner, shelfLimit);
        } else if (owner && req.action === 'queue') {
          const player = usePlayer.getState();
          rows = player.upcomingQueue().slice(0, 100).map(({ track }) => {
            const token = String(++serial);
            tracks.set(token, { track, queue: player.queue, account: owner });
            if (tracks.size > 1000) tracks.delete(tracks.keys().next().value!);
            return { title: tituloDaFaixa(track), detail: displayArtist(track), token, artwork: cover(track) };
          });
        } else if (owner && req.action === 'playlists') {
          if (!usePlaylists.getState().items.length) await within(usePlaylists.getState().carregar(),4500,undefined);
          if (active && account() === owner) {
            if (playlistIds.size > 1000) playlistIds.clear();
            rows = usePlaylists.getState().items.slice(0, shelfLimit).map(p => {
              const token = String(++serial);
              playlistIds.set(token, { id: p.id, account: owner });
              return { title: p.name, detail: String(p.trackCount) + ' songs', token, artwork: p.artworks[0] ? [capaEmAltaResolucao(p.artworks[0]),p.artworks[0]].join('|') : '' };
            });
          }
        } else if (owner && (req.action === 'artists' || req.action === 'albums')) {
          const list = (faixasEmCache(getLibrary) ?? await within(lerFaixas(getLibrary),6500,[] as Track[])).map(comCatalogo);
          if (active && account() === owner) {
            const grouped = new Map<string,{title:string; detail:string; list:Track[]}>();
            for (const track of list) {
              const artist = displayArtist(track);
              const title = req.action === 'artists' ? artist : track.album?.trim();
              if (!title) continue;
              const key = (req.action === 'albums' ? artist + '|' : '') + title.toLowerCase();
              const found = grouped.get(key);
              if (found) found.list.push(track);
              else grouped.set(key,{title,detail:req.action==='albums'?artist:'',list:[track]});
            }
            rows = [...grouped.values()].sort((a,b)=>a.title.localeCompare(b.title)).slice(0,shelfLimit).map(g=>{
              const token=String(++serial);
              groups.set(token,{list:g.list,account:owner});
              if(groups.size>1000) groups.delete(groups.keys().next().value!);
              return {title:g.title, detail:[g.detail,g.list.length+' songs'].filter(Boolean).join(' · '), token, artwork:cover(g.list[0]!)};
            });
          }
        } else if (owner && req.action === 'group') {
          const g=groups.get(req.value);
          if(g?.account===owner) rows=rowsFor(g.list,owner);
        } else if (owner && req.action === 'control') {
          const p = usePlayer.getState();
          const current = p.current;
          if (current) {
            if (req.value === 'shuffle') p.toggleShuffle();
            else if (req.value === 'repeat') p.cycleRepeat();
            else if (req.value === 'like' && !changingLike) {
              changingLike = true;
              try {
                const status = await checkIsSaved(current.source,current.sourceId);
                if (active && account()===owner) {
                  if(status.saved && status.trackId) await removeFromLibrary(status.trackId);
                  else await saveToLibrary(current);
                  if(active && account()===owner) useSaved.getState().markSaved(current,!status.saved);
                }
              } finally { changingLike=false; }
            }
          }
          publishControls();
        } else if (owner && req.action === 'playlist') {
          const entry = playlistIds.get(req.value);
          if (entry?.account === owner) {
            const list = await getPlaylistTracks(entry.id);
            if (active && account() === owner) rows = rowsFor(list, owner, shelfLimit);
          }
        } else if (owner && (req.action === 'search' || req.action === 'search-full')) {
          searchAbort?.abort();
          const controller = new AbortController();
          searchAbort = controller;
          const full = req.action === 'search-full';
          const budget = full ? 5000 : 2200;
          const timer = setTimeout(() => controller.abort(), budget);
          try {
            const query = req.value.trim().slice(0,150);
            if (full && query) void addSearchHistoryEntry(query).catch(() => {});
            const cached = faixasEmCache(getLibrary) ?? [];
            const local = cached.length ? Promise.resolve(pesquisarNaBiblioteca(query,cached.map(comCatalogo),full?40:8)) : within(lerFaixas(getLibrary).then(list => pesquisarNaBiblioteca(query,list.map(comCatalogo),full?40:8)), budget, [] as Track[]);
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
            const track = selected.track;
            await usePlayer.getState().playTrack(track, selected.queue, false);
            void resolveAlbumArtwork(track).then(uri=>{
              if(!uri || !active || account()!==owner) return;
              const p=usePlayer.getState();
              if(p.current?.source===track.source && p.current?.sourceId===track.sourceId) {
                usePlayer.setState({current:{...p.current,artworkUrl:uri}});
              }
            }).catch(()=>{});
            if (account() === owner) rows = [{ title: 'Selected' }];
          }
        }
      } catch { rows = []; }
      finally {
        if (active) native.respond(req.id, JSON.stringify(account() === owner ? rows : []));
      }
    });
    return () => { active = false; useCarPlayConnection.setState({ connected: false }); sub.remove(); unsubscribeAuth(); offPlayer(); offSaved(); searchAbort?.abort(); tracks.clear(); playlistIds.clear(); groups.clear(); };
  }, []);
}
