import { fetchYouTubePlaylistById } from './youtube';
import { semCleanNosResultados } from '../state/versoesClean';
import { searchYouTubeFreeWithChannel } from './ytSearchFree';
import { cancoesParaImportar } from './ytMusic';
import { addTracksToPlaylist, createPlaylist } from './playlists';
import { guardarMuitasNasGostadas } from './library';
import { importSpotifyCsv } from '../lib/spotifyImport';
import {
  lerConteudoDaLyra, lerEmbedDoSpotify, lerFaixasDoDeezer, lerLink, lerPaginaDaApple, lerPartilhaDaLyra, lerPlaylistDoDeezer, urlDoEmbed,
  type LinhaDaPlaylist, type PlaylistLida,
} from '../lib/linkDePlaylist';
import { MAXIMO_POR_IMPORTACAO, type Dependencias } from '../lib/importacaoPorLink';
import { lerPlaylistInteira } from '../lib/leitorWebDoSpotify';
import { comOLeitor } from '../state/leitorPartilhadoDoSpotify';
import { Platform } from 'react-native';

/**
 * As dependências reais da importação (lib/importacaoPorLink.ts).
 * As páginas pedem-se como um browser: sem User-Agent o Spotify e a Apple
 * respondem com outra página. No iPhone o `fetch` é nativo e não tem CORS; no
 * PC nenhum destes serviços manda `Access-Control-Allow-Origin`, e vai tudo
 * pelo processo principal, que só aceita o id ou o link, nunca um endereço
 * qualquer (electron/main.cjs).
 */
const COMO_UM_BROWSER = { 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130 Safari/537.36' };

const ponte = () => (typeof window !== 'undefined' ? window.duotoneDesktop : undefined);

async function comPrazo<T>(ms: number, f: (sinal: AbortSignal) => Promise<T>): Promise<T> {
  const c = new AbortController();
  const t = setTimeout(() => c.abort(), ms);
  try { return await f(c.signal); } finally { clearTimeout(t); }
}

/** Um GET à API do Deezer (o mesmo caminho do catálogo no PC). */
async function pedirAoDeezer(caminho: string): Promise<any> {
  const p = ponte()?.pedirAoCatalogo;
  if (p) return p(caminho);
  return comPrazo(10000, async (signal) => {
    const r = await fetch(`https://api.deezer.com${caminho}`, { signal });
    return r.ok ? r.json() : null;
  });
}

/**
 * A playlist do Deezer inteira, às páginas de 100, até ao máximo por
 * importação. O `/playlist/ID` já traz as primeiras (medido: 100 de 100).
 */
async function lerDeezer(id: string): Promise<PlaylistLida | null> {
  const p = lerPlaylistDoDeezer(await pedirAoDeezer(`/playlist/${id}`));
  if (!p) return null;
  const faixas: LinhaDaPlaylist[] = [...p.faixas];
  const total = Math.min(p.total ?? faixas.length, MAXIMO_POR_IMPORTACAO);
  while (faixas.length < total) {
    const pagina = lerFaixasDoDeezer(await pedirAoDeezer(`/playlist/${id}/tracks?index=${faixas.length}&limit=100`));
    if (!pagina || !pagina.faixas.length) break;
    faixas.push(...pagina.faixas);
  }
  return { ...p, faixas };
}

/** O `link.deezer.com/s/…` da partilha, até ao id da playlist. */
async function resolverDeezerCurto(url: string): Promise<string | null> {
  const p = ponte()?.resolverLinkDoDeezer;
  const final = p
    ? await p(url)
    : await comPrazo(10000, async (signal) => {
      const r = await fetch(url, { signal, headers: COMO_UM_BROWSER });
      // O redirecionamento pode ser HTTP (o `r.url` final) ou estar na página.
      const corpo = r.ok ? await r.text() : '';
      return `${r.url} ${corpo.slice(0, 200000)}`;
    });
  const link = final ? lerLink(final) : null;
  return link?.tipo === 'deezer' ? link.id : null;
}

async function lerApple(url: string): Promise<PlaylistLida | null> {
  const p = ponte()?.lerPlaylistDaApple;
  const html = p
    ? await p(url)
    : await comPrazo(15000, async (signal) => {
      const r = await fetch(url, { signal, headers: COMO_UM_BROWSER });
      return r.ok ? r.text() : null;
    });
  return html ? lerPaginaDaApple(html) : null;
}

/**
 * Uma playlist partilhada da Lyra (3/12), pela API de partilha que o leitor web
 * usa sem conta. Só responde a pedidos com cara de browser. No PC a janela não
 * passa o CORS: vai pela casca (`lyra_partilha`), que só aceita o código ou o
 * id e monta o endereço do seu lado.
 */
const PARTILHA_DA_LYRA = 'https://listen.lyramusic.app/proxy/api/share/playlist';

type PedidoALyra = { codigo: string } | { itemId: string; offset: number; ownerId: string | null };

async function pedirALyra(pedido: PedidoALyra): Promise<any> {
  const p = ponte()?.lerPartilhaDaLyra;
  if (p) return p(pedido);
  const caminho = 'codigo' in pedido
    ? `/${pedido.codigo}`
    : `/${encodeURIComponent(pedido.itemId)}/content?offset=${pedido.offset}&limit=100${pedido.ownerId ? `&ownerId=${encodeURIComponent(pedido.ownerId)}` : ''}`;
  return comPrazo(10000, async (signal) => {
    const r = await fetch(`${PARTILHA_DA_LYRA}${caminho}`, { signal, headers: { ...COMO_UM_BROWSER, Referer: 'https://listen.lyramusic.app/' } });
    return r.ok ? r.json() : null;
  });
}

async function lerLyra(codigo: string): Promise<PlaylistLida | null> {
  const partilha = lerPartilhaDaLyra(await pedirALyra({ codigo }));
  if (!partilha) return null;
  const pagina = (offset: number) => pedirALyra({ itemId: partilha.itemId, offset, ownerId: partilha.ownerId });
  const primeira = lerConteudoDaLyra(await pagina(0));
  if (!primeira) return null;
  const faixas: LinhaDaPlaylist[] = [...primeira.faixas];
  const total = Math.min(primeira.total ?? partilha.total ?? faixas.length, MAXIMO_POR_IMPORTACAO);
  while (faixas.length < total) {
    const mais = lerConteudoDaLyra(await pagina(faixas.length));
    if (!mais || !mais.faixas.length) break;
    faixas.push(...mais.faixas);
  }
  return { nome: primeira.nome || partilha.nome, capa: primeira.capa, faixas, total: primeira.total ?? partilha.total ?? undefined };
}

export const dependenciasReais: Dependencias = {
  lerSpotify: async (id) => {
    // No PC a janela tem o `webSecurity` ligado e o Spotify não manda CORS:
    // vai pelo processo principal, como o catálogo (api/catalogo.ts).
    const p = ponte()?.lerEmbedDoSpotify;
    if (p) {
      const html = await p(id);
      return html ? lerEmbedDoSpotify(html) : null;
    }
    const r = await fetch(urlDoEmbed(id), { headers: COMO_UM_BROWSER });
    if (!r.ok) return null;
    return lerEmbedDoSpotify(await r.text());
  },
  // O resto para lá das 100 do embed (20/11), pelo leitor web: no PC pelo
  // processo principal, no iPhone pela WebView escondida partilhada.
  lerSpotifyInteira: async (id) => {
    const pc = ponte()?.consultarOSpotify;
    if (pc) return lerPlaylistInteira((nome, variaveis) => pc(nome, variaveis), id, MAXIMO_POR_IMPORTACAO);
    if (Platform.OS === 'web') return null;
    return comOLeitor((consultar) => lerPlaylistInteira(consultar, id, MAXIMO_POR_IMPORTACAO));
  },
  lerYouTube: (id) => fetchYouTubePlaylistById(id),
  lerDeezer,
  resolverDeezerCurto,
  lerApple,
  lerLyra,
  resolver: async (linhas, aoAvancar, sinal) => {
    const r = await importSpotifyCsv({
      rows: linhas,
      // As clean conhecidas trocam-se pela explicita antes de o comparador escolher (sem pedidos).
      search: async (q) => semCleanNosResultados(await searchYouTubeFreeWithChannel(q, sinal)),
      // Primeiro as canções do YouTube Music (10/11): o catálogo, com o artista e a duração certos.
      searchSongs: (q) => cancoesParaImportar(q, sinal),
      signal: sinal,
      onProgress: (p) => aoAvancar(p.done),
    });
    return r.map((x) => ({ track: x.track as any, confident: x.confident }));
  },
  criarPlaylist: (nome) => createPlaylist(nome),
  adicionar: (id, faixas) => addTracksToPlaylist(id, faixas),
  guardarNasGostadas: (faixas) => guardarMuitasNasGostadas(faixas as any),
};
