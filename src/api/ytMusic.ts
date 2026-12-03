import {
  corpoDaPesquisa, lerCancoes, resultadosDasCancoes, VERSAO_DO_CLIENTE, type CancaoDoYtMusic, type ResultadoDaCancao,
} from '../lib/cancoesDoYtMusic';
import {
  FORMA_DA_CONTINUACAO, FORMA_DA_LISTA, FORMA_DO_CANAL, lerPaginaDaPlaylist, lerRadioDoYtMusic, nomesDosArtistas, type MixDoArtista,
} from '../lib/albunsDoArtista';
import type { Track, YtPlaylistItem } from '../types';
import { lerLetra, separadorDaLetra, VERSAO_DO_ANDROID_MUSIC, type LetraDoYtMusic } from '../lib/letrasDoYtMusic';
import { FILTROS_DA_PESQUISA, type TipoDePesquisa } from '../lib/pesquisaPorTipo';
import { registarArtistasDoVideo } from '../lib/artistName';
import { lerReproducoes } from '../lib/ordemDoArtista';
import { contarPedido, registarPedidoAoYouTube, type TipoDePedido } from '../lib/pedidosAoYouTube';
import { explicitasDaResposta, explicitasPermitidas, marcarExplicitas } from '../lib/explicitas';

/**
 * Com o "Allow explicit content" desligado (1/12, `lib/explicitas.ts`), cada
 * resposta do YouTube Music deixa marcadas as músicas explícitas que traz: as
 * canções da pesquisa, as páginas de artista e as playlists, e os rádios. Com
 * a opção ligada (a de origem) não se percorre nada.
 */
function comAsMarcas<T>(resposta: T): T {
  if (resposta && !explicitasPermitidas()) marcarExplicitas(explicitasDaResposta(resposta));
  return resposta;
}

/**
 * As visualizações que o rádio do YouTube Music trouxe, por vídeo (16/10): o
 * Radio usa-as para pôr os êxitos do género à frente (`porPopularidade`). Só
 * em memória, e com teto.
 */
const reproducoesDoRadio = new Map<string, number>();
export function reproducoesConhecidas(videoId: string): number | null {
  return reproducoesDoRadio.get(videoId) ?? null;
}

/**
 * Uma pesquisa de CANÇÕES no YouTube Music, com a marca de explícita (27/9).
 * Ver `lib/cancoesDoYtMusic.ts` para o porquê. Usada pela importação de
 * playlists para não trazer versões censuradas.
 *
 * No PC vai pelo processo principal (`ytmusic:pesquisa`): a janela não pode
 * pedir a outro site. Falhar devolve lista vazia -- a importação continua com
 * a pesquisa de sempre, só sem saber qual é a explícita.
 */
const PRAZO_MS = 10_000;

export async function procurarCancoes(pergunta: string, sinal?: AbortSignal): Promise<CancaoDoYtMusic[]> {
  const resposta = await pesquisarCancoesCru(pergunta, sinal);
  return resposta ? lerCancoes(resposta) : [];
}

/**
 * As canções de uma pesquisa, como resultados da importação (10/11, o
 * `searchSongs` de `lib/spotifyImport.ts`). `null` quando a pesquisa falhou:
 * a importação conta as falhas seguidas e deixa de perguntar.
 */
export async function cancoesParaImportar(pergunta: string, sinal?: AbortSignal): Promise<ResultadoDaCancao[] | null> {
  const resposta = await pesquisarCancoesCru(pergunta, sinal);
  // Num empate, a explícita; com a opção desligada, a clean (1/12).
  return resposta ? resultadosDasCancoes(lerCancoes(resposta), explicitasPermitidas()) : null;
}

/** A resposta inteira da pesquisa de canções, ou `null` se falhou. */
export function pesquisarCancoesCru(pergunta: string, sinal?: AbortSignal): Promise<unknown | null> {
  return pesquisarNoYtMusicCru(pergunta, 'cancoes', sinal);
}

/**
 * A resposta inteira de uma pesquisa do YouTube Music, de um tipo (29/9, a
 * pesquisa por tipo: `lib/pesquisaPorTipo.ts`). No PC vai o NOME do tipo; o
 * filtro escolhe-o o processo principal. `null` se falhou.
 */
export async function pesquisarNoYtMusicCru(pergunta: string, tipo: TipoDePesquisa, sinal?: AbortSignal): Promise<unknown | null> {
  const q = String(pergunta ?? '').trim();
  if (!q) return null;
  try {
    const ponte = typeof window !== 'undefined' ? window.duotoneDesktop?.pesquisarCancoes : undefined;
    if (ponte) return comAsMarcas(await contarPedido('ytm-pesquisa', () => ponte({ query: q, clientVersion: VERSAO_DO_CLIENTE, tipo })));
    return comAsMarcas(await pedirAoYtMusic('search', { ...corpoDaPesquisa(q), params: FILTROS_DA_PESQUISA[tipo] }, sinal));
  } catch {
    return null;
  }
}

/**
 * Uma página do YouTube Music para a página de artista (`lib/albunsDoArtista.ts`):
 * o canal de um artista (`UC...`, 28/9) ou a lista com todas as músicas dele
 * (`VLOLAK5uy_...`, 29/9). No PC pelo processo principal (`ytmusic:artista`),
 * que só aceita estas duas formas. `null` se falhou.
 */
export async function lerNoYtMusic(browseId: string, sinal?: AbortSignal): Promise<unknown | null> {
  if (!FORMA_DO_CANAL.test(browseId) && !FORMA_DA_LISTA.test(browseId)) return null;
  try {
    const ponte = typeof window !== 'undefined' ? window.duotoneDesktop?.lerArtistaDoYtMusic : undefined;
    if (ponte) return comAsMarcas(await contarPedido('ytm-pagina', () => ponte({ browseId, clientVersion: VERSAO_DO_CLIENTE })));
    return comAsMarcas(await pedirAoYtMusic('browse', {
      context: { client: { clientName: 'WEB_REMIX', clientVersion: VERSAO_DO_CLIENTE, hl: 'en', gl: 'US' } },
      browseId,
    }, sinal));
  } catch {
    return null;
  }
}

/** A página seguinte de uma lista do YouTube Music, pelo token de continuação. */
export async function continuarNoYtMusic(token: string, sinal?: AbortSignal): Promise<unknown | null> {
  if (!FORMA_DA_CONTINUACAO.test(token)) return null;
  try {
    const ponte = typeof window !== 'undefined' ? window.duotoneDesktop?.lerArtistaDoYtMusic : undefined;
    if (ponte) return comAsMarcas(await contarPedido('ytm-pagina', () => ponte({ continuation: token, clientVersion: VERSAO_DO_CLIENTE })));
    return comAsMarcas(await pedirAoYtMusic('browse', {
      context: { client: { clientName: 'WEB_REMIX', clientVersion: VERSAO_DO_CLIENTE, hl: 'en', gl: 'US' } },
      continuation: token,
    }, sinal));
  } catch {
    return null;
  }
}

/** Até quantas páginas de 100 se lê uma playlist pelo YouTube Music: 5000, o teto da Data API. */
const PAGINAS_DA_PLAYLIST = 50;

/**
 * Uma playlist pelo YouTube Music (29/9): sem chave nem quota, e é o caminho
 * de TODAS as playlists desde 30/9 (`fetchYouTubePlaylistById`). Páginas de 100
 * pela continuação, até 5000. Medido: as de pessoas leem-se inteiras (uma de
 * 644 em 7 páginas); nas editoriais (`RDCLAK5uy_...`, "Presenting Drake") a
 * continuação devolve outra vez a primeira página -- por isso uma página sem
 * músicas novas acaba a leitura. `completa` diz se chegou ao fim a sério (a
 * lista acabou, e não desistiu). `null` se a primeira página falhar.
 */
export async function lerPlaylistPeloYtMusic(id: string): Promise<{
  titulo: string | null; itens: YtPlaylistItem[]; completa: boolean;
} | null> {
  const primeira = await lerNoYtMusic(`VL${id}`);
  if (!primeira) return null;
  let pagina = lerPaginaDaPlaylist(primeira);
  const titulo = pagina.titulo;
  // Num álbum (`OLAK5uy_`) as músicas do artista dele não trazem artista: é o do
  // cabeçalho (1/12, "Farewell Concert" dos Folk Crusaders, de títulos "きつね (…) -
  // Kitsune (…)" que a app lia como "Artista - Música"). Numa playlist o cabeçalho é
  // o dono, e não serve.
  const doAlbum = id.startsWith('OLAK5uy_') ? pagina.artista : null;
  const vistos = new Set<string>();
  const itens: YtPlaylistItem[] = [];
  let completa = false;
  for (let n = 0; n < PAGINAS_DA_PLAYLIST; n++) {
    let novas = 0;
    for (const c of pagina.cancoes) {
      if (vistos.has(c.videoId)) continue;
      vistos.add(c.videoId);
      novas++;
      const nomes = c.artistas.length ? c.artistas.map((a) => a.nome) : doAlbum ? [doAlbum] : [];
      // De graça: os artistas do YouTube Music ganham ao título (`displayArtist`). Só os
      // com página de artista (3/12); sem nenhum, o do cabeçalho do álbum.
      const provados = nomesDosArtistas(c.artistas);
      const ensinar = provados.length ? provados : doAlbum ? [doAlbum] : [];
      if (ensinar.length) registarArtistasDoVideo(c.videoId, ensinar);
      itens.push({
        videoId: c.videoId,
        title: c.titulo,
        channel: nomes.join(' & '),
        thumbnail: c.capa ?? `https://i.ytimg.com/vi/${c.videoId}/hqdefault.jpg`,
        durationSeconds: c.duracaoSec,
      });
    }
    if (!pagina.continuacao) { completa = true; break; }
    if (!novas) break;
    const seguinte = await continuarNoYtMusic(pagina.continuacao);
    if (!seguinte) break;
    pagina = lerPaginaDaPlaylist(seguinte);
  }
  return { titulo, itens, completa };
}

/**
 * O Mix de um artista (29/9, `lib/albunsDoArtista.ts`): 50 músicas pelo `next`
 * do YouTube Music, como faixas da app. No PC pelo processo principal
 * (`ytmusic:radio`). Lista vazia se falhou.
 */
/**
 * Um rádio lido fica 2 h (16/10): traz ~50 músicas e um lote do Radio usa ~12,
 * por isso serve os lotes seguintes sem outro pedido ao YouTube Music
 * (lib/pedidosAoYouTube.ts). O `api/radio.ts` usa-o para ler no máximo um
 * rádio NOVO por lote.
 */
const RADIO_VALE_MS = 2 * 60 * 60_000;
const radiosLidos = new Map<string, { em: number; faixas: Track[] }>();

/** O rádio desta mistura, se já foi lido e ainda vale; `null` se não (sem pedir nada). */
export function radioJaLido(mix: MixDoArtista): Track[] | null {
  const lido = radiosLidos.get(`${mix.playlistId}|${mix.videoId ?? ''}|${mix.params ?? ''}`);
  return lido && Date.now() - lido.em < RADIO_VALE_MS ? lido.faixas : null;
}

export async function lerRadioPeloYtMusic(mix: MixDoArtista): Promise<Track[]> {
  const chave = `${mix.playlistId}|${mix.videoId ?? ''}|${mix.params ?? ''}`;
  const lido = radiosLidos.get(chave);
  if (lido && Date.now() - lido.em < RADIO_VALE_MS) return lido.faixas;
  const faixas = await lerRadioSemGuardar(mix);
  if (faixas.length) {
    radiosLidos.set(chave, { em: Date.now(), faixas });
    if (radiosLidos.size > 60) radiosLidos.delete(radiosLidos.keys().next().value as string);
  }
  return faixas;
}

async function lerRadioSemGuardar(mix: MixDoArtista): Promise<Track[]> {
  let resposta: unknown = null;
  try {
    const ponte = typeof window !== 'undefined' ? window.duotoneDesktop?.lerRadioDoYtMusic : undefined;
    resposta = ponte
      ? await contarPedido('ytm-radio', () => ponte({ ...mix, clientVersion: VERSAO_DO_CLIENTE }))
      : await pedirAoYtMusic('next', {
        context: { client: { clientName: 'WEB_REMIX', clientVersion: VERSAO_DO_CLIENTE, hl: 'en', gl: 'US' } },
        playlistId: mix.playlistId, videoId: mix.videoId, ...(mix.params ? { params: mix.params } : {}),
      });
  } catch {
    return [];
  }
  comAsMarcas(resposta);
  return lerRadioDoYtMusic(resposta).map((c) => {
    const nomes = c.artistas.map((a) => a.nome);
    // De graça: ensina os artistas de cada vídeo ao `displayArtist` (11/10), sem
    // o canal de quem o pôs (3/12: um vídeo de leaks dava o canal como artista).
    registarArtistasDoVideo(c.videoId, nomesDosArtistas(c.artistas));
    const n = lerReproducoes(c.reproducoes);
    if (n != null) {
      reproducoesDoRadio.set(c.videoId, n);
      if (reproducoesDoRadio.size > 3000) reproducoesDoRadio.delete(reproducoesDoRadio.keys().next().value!);
    }
    return {
      source: 'youtube' as const,
      sourceId: c.videoId,
      title: c.titulo,
      artist: nomes.join(' & '),
      album: null,
      artworkUrl: c.capa ?? `https://i.ytimg.com/vi/${c.videoId}/hqdefault.jpg`,
      durationSeconds: c.duracaoSec,
    };
  });
}

/**
 * Quem o YouTube Music diz ser o artista deste vídeo (3/12, `state/preencherArtistas.ts`):
 * o `next` do vídeo sozinho (~19 KB, o mesmo que a letra já pede) traz a linha do artista,
 * e só contam os links para uma página de ARTISTA (o canal de quem pôs o vídeo não).
 * Lista vazia = não tem artista; `null` = não se soube (sem rede, recusa), não conta como
 * resposta. No PC pela casca (`ytmusic:letra`, que faz este mesmo pedido).
 */
export async function artistasDoVideoNoYtMusic(videoId: string): Promise<string[] | null> {
  if (!/^[\w-]{11}$/.test(videoId)) return null;
  try {
    const ponte = typeof window !== 'undefined' ? window.duotoneDesktop?.lerLetraDoYtMusic : undefined;
    const resposta = ponte
      ? await contarPedido('ytm-pagina', () => ponte({ tipo: 'next', id: videoId, cliente: 'web', clientVersion: VERSAO_DO_CLIENTE, versaoDoAndroid: VERSAO_DO_ANDROID_MUSIC }))
      : await pedirAoYtMusic('next', {
        context: { client: { clientName: 'WEB_REMIX', clientVersion: VERSAO_DO_CLIENTE, hl: 'en', gl: 'US' } },
        videoId,
      });
    if (!resposta) return null;
    return artistasDoProprioVideo(resposta, videoId);
  } catch {
    return null;
  }
}

/** Os artistas do vídeo pedido, numa resposta do `next` (o primeiro item do painel é ele). */
function artistasDoProprioVideo(resposta: unknown, videoId: string): string[] {
  const proprio = lerRadioDoYtMusic(resposta).find((c) => c.videoId === videoId);
  const nomes = proprio ? nomesDosArtistas(proprio.artistas) : [];
  if (nomes.length) registarArtistasDoVideo(videoId, nomes);
  return nomes;
}

/**
 * A letra de um vídeo no YouTube Music (10/10, `lib/letrasDoYtMusic.ts`): o
 * `next` diz o separador da letra e o `browse` dele traz-a, primeiro pelo
 * cliente que traz os tempos e, se ele falhar, pelo da web (só o texto). No PC
 * pelo processo principal (`ytmusic:letra`). `null` quando não há letra; sem
 * rede, atira (não é o mesmo que "não há").
 */
export async function letraDoYtMusic(videoId: string): Promise<LetraDoYtMusic | null> {
  if (!/^[\w-]{11}$/.test(videoId)) return null;
  const ponte = typeof window !== 'undefined' ? window.duotoneDesktop?.lerLetraDoYtMusic : undefined;
  const pedir = (tipo: 'next' | 'letra', id: string, cliente: 'web' | 'android'): Promise<unknown | null> => ponte
    ? contarPedido('ytm-pagina', () => ponte({ tipo, id, cliente, clientVersion: VERSAO_DO_CLIENTE, versaoDoAndroid: VERSAO_DO_ANDROID_MUSIC }))
    : pedirAoYtMusic(tipo === 'next' ? 'next' : 'browse', {
      context: {
        client: cliente === 'android'
          ? { clientName: 'ANDROID_MUSIC', clientVersion: VERSAO_DO_ANDROID_MUSIC, androidSdkVersion: 34, hl: 'en', gl: 'US' }
          : { clientName: 'WEB_REMIX', clientVersion: VERSAO_DO_CLIENTE, hl: 'en', gl: 'US' },
      },
      ...(tipo === 'next' ? { videoId: id } : { browseId: id }),
    });
  const proximo = await pedir('next', videoId, 'web');
  // De graça (3/12): o mesmo `next` diz quem é o artista do vídeo.
  try { artistasDoProprioVideo(proximo, videoId); } catch { /* só se perde a aprendizagem */ }
  const separador = separadorDaLetra(proximo);
  if (!separador) return null;
  const comTempos = lerLetra(await pedir('letra', separador, 'android').catch(() => null));
  return comTempos ?? lerLetra(await pedir('letra', separador, 'web'));
}

/** De que tipo é um pedido direto (o iPhone; no PC conta o `contarPedido` à volta da ponte). */
const TIPO_DO_CAMINHO: Record<'search' | 'browse' | 'next', TipoDePedido> = { search: 'ytm-pesquisa', browse: 'ytm-pagina', next: 'ytm-radio' };

async function pedirAoYtMusic(caminho: 'search' | 'browse' | 'next', corpo: unknown, sinal?: AbortSignal): Promise<unknown | null> {
  const controlo = new AbortController();
  const prazo = setTimeout(() => controlo.abort(), PRAZO_MS);
  const desistir = () => controlo.abort();
  sinal?.addEventListener('abort', desistir);
  try {
    let r: Response;
    try {
      r = await fetch(`https://music.youtube.com/youtubei/v1/${caminho}?prettyPrint=false`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(corpo),
        signal: controlo.signal,
      });
    } catch (e) {
      registarPedidoAoYouTube(TIPO_DO_CAMINHO[caminho], 'erro');
      throw e;
    }
    registarPedidoAoYouTube(TIPO_DO_CAMINHO[caminho], r.status);
    return r.ok ? await r.json() : null;
  } finally {
    clearTimeout(prazo);
    sinal?.removeEventListener('abort', desistir);
  }
}
