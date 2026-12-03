import { supabase } from '../lib/supabase';
import { idDaConta } from '../lib/idDaConta';
import { upsertTrack, upsertTracks } from './library';
import { esquecerId, guardarId, idGuardado } from '../lib/idsNoCatalogo';
import type { Track } from '../types';

import { artistasParaRecomendar, HISTORICO_QUE_CHEGA } from '../lib/artistasSemente';
import { envelhecerGosto, juntarComOSpotify } from '../lib/gostoDoSpotify';
import { getArtistasSemente, getGostoDoSpotify } from '../lib/prefs';
import { chaveDeArtista } from '../lib/artistName';
import { ESCUTAS_PARA_O_PERFIL, topArtistasQueContam } from '../lib/artistasDasEscutas';
import { escutasNoAparelho } from './listeningStats';
async function currentUserId(): Promise<string> {
  const id = await idDaConta();
  if (!id) throw new Error('Session expired');
  return id;
}

function rowToTrack(row: any): Track {
  return {
    id: row.id,
    source: row.source,
    sourceId: row.source_id,
    title: row.title,
    artist: row.artist,
    album: row.album,
    artworkUrl: row.artwork_url,
    durationSeconds: row.duration_seconds,
  };
}

/**
 * O `id` da faixa no catálogo, pedido uma vez por faixa.
 *
 * O início e a contagem pedem-no os dois, com minutos de intervalo: sem isto
 * cada música ouvida eram duas idas ao `upsert_catalog_tracks`.
 */
const idsNoCatalogo = new Map<string, Promise<string>>();
function idNoCatalogo(track: Track): Promise<string> {
  const chave = `${track.source}:${track.sourceId}`;
  let id = idsNoCatalogo.get(chave);
  if (!id) {
    // Primeiro o disco (11/11, `lib/idsNoCatalogo.ts`): o id nunca muda.
    id = (async () => {
      const guardado = await idGuardado(chave);
      if (guardado) return guardado;
      const novo = await upsertTrack(track);
      void guardarId(chave, novo);
      return novo;
    })();
    idsNoCatalogo.set(chave, id);
    // Uma falha não fica guardada: a próxima tentativa volta a pedir.
    id.catch(() => { if (idsNoCatalogo.get(chave) === id) idsNoCatalogo.delete(chave); });
    if (idsNoCatalogo.size > 200) idsNoCatalogo.delete(idsNoCatalogo.keys().next().value!);
  }
  return id;
}

/**
 * Uma reprodução OUVIDA -- metade da faixa, ou quatro minutos. Quem decide o
 * momento é o leitor (lib/contagemDeEscuta.ts); o clique já não conta.
 */
export async function recordPlayInSupabase(track: Track): Promise<boolean> {
  try {
    const trackId = await idNoCatalogo(track);
    const userId = await currentUserId();
    const { error } = await supabase
      .from('plays')
      .insert({ user_id: userId, track_id: trackId });
    if (error) {
      console.error('Error recording play in Supabase:', error);
      // Um id guardado que já não serve: a próxima volta a pedi-lo.
      const chave = `${track.source}:${track.sourceId}`;
      idsNoCatalogo.delete(chave);
      void esquecerId(chave);
    }
    return !error;
  } catch (err) {
    console.error('Error recording play in Supabase:', err);
    return false;
  }
}

/**
 * Escutas que ficaram por enviar (sem rede), com a hora a que foram ouvidas:
 * o `played_at` por omissão seria a hora do envio. Tudo ou nada, num insert --
 * quem chama só as tira da fila se correu (lib/escutasPendentes.ts).
 */
export async function enviarEscutasAtrasadas(
  escutas: readonly { faixa: Track; em: string }[],
): Promise<boolean> {
  if (!escutas.length) return true;
  try {
    const userId = await currentUserId();
    // Um pedido ao catálogo para o lote inteiro (16/10): eram um por escuta.
    const ids = await idsNoCatalogoEmLote(escutas.map((e) => e.faixa));
    const linhas = escutas.flatMap((e) => {
      const id = ids.get(`${e.faixa.source}:${e.faixa.sourceId}`);
      return id ? [{ user_id: userId, track_id: id, played_at: e.em }] : [];
    });
    if (!linhas.length) return false;
    const { error } = await supabase.from('plays').insert(linhas);
    if (error) {
      console.error('Error sending delayed plays:', error);
      esquecerIdsSeRecusados(error, escutas.map((e) => `${e.faixa.source}:${e.faixa.sourceId}`));
    }
    return !error;
  } catch {
    return false;
  }
}

/**
 * A escuta inteira num pedido (11/11, `supabase/registar-escutas.sql`): o
 * catálogo, as escutas, as começadas e as contagens, que eram até quatro
 * pedidos por lote. Tudo ou nada, e repetir o mesmo lote não duplica.
 *
 * `sem-funcao`: o SQL ainda não correu, e quem chama usa os pedidos de antes.
 */
export type ResultadoDoLote = 'feito' | 'sem-funcao' | 'falhou';

/** Os limites do catálogo (`upsert_catalog_tracks`): uma faixa fora deles recusava o lote inteiro. */
function faixaParaOCatalogo(t: Track): Record<string, unknown> | null {
  const titulo = (t.title ?? '').trim().slice(0, 500);
  if ((t.source !== 'youtube' && t.source !== 'spotify') || !t.sourceId || t.sourceId.length > 300 || !titulo) return null;
  const texto = (v: string | null | undefined, max: number) => (typeof v === 'string' && v ? v.slice(0, max) : null);
  const duracao = typeof t.durationSeconds === 'number' && Number.isFinite(t.durationSeconds) ? Math.round(t.durationSeconds) : null;
  return {
    source: t.source, sourceId: t.sourceId, title: titulo,
    artist: texto(t.artist, 500), album: texto(t.album, 500),
    artworkUrl: typeof t.artworkUrl === 'string' && t.artworkUrl.length <= 2048 ? t.artworkUrl : null,
    durationSeconds: duracao !== null && duracao >= 0 && duracao <= 86400 ? duracao : null,
  };
}

export async function registarLoteDaEscuta(lote: {
  escutas: readonly { faixa: Track; em: string }[];
  comecadas: readonly { track: Track; em: string }[];
  contagens: readonly object[];
}): Promise<ResultadoDoLote> {
  const faixas = new Map<string, Record<string, unknown>>();
  const referir = (t: Track, em: string) => {
    const chave = `${t.source}:${t.sourceId}`;
    if (!faixas.has(chave)) {
      const entrada = faixaParaOCatalogo(t);
      if (!entrada) return [];
      faixas.set(chave, entrada);
    }
    return [{ source: t.source, sourceId: t.sourceId, em }];
  };
  const escutas = lote.escutas.flatMap((e) => referir(e.faixa, e.em));
  const comecadas = lote.comecadas.flatMap((c) => referir(c.track, c.em));
  try {
    const { error } = await supabase.rpc('registar_escutas', {
      p_lote: { faixas: [...faixas.values()], escutas, comecadas, contagens: lote.contagens },
    });
    if (!error) return 'feito';
    if (error.code === 'PGRST202' || error.code === '42883') return 'sem-funcao';
    console.error('Error sending the listening batch:', error.message);
    return 'falhou';
  } catch {
    return 'falhou';
  }
}

let avisouDoInicio = false;

/**
 * Os inícios esperam e vão JUNTOS (6/10): eram dois pedidos por música
 * começada (o catálogo e o `faixas_comecadas`), e cada skip é uma música
 * começada -- 641 num dia, nos logs do Supabase. Só o Rare Finds os lê, e não
 * tem pressa. Saem ao fim de 10 min ou com 20 à espera, num pedido ao catálogo
 * (o que ainda lá não está) e outro ao `faixas_comecadas`.
 *
 * 11/11: eram 5 min, e cada lote é uma pergunta ao catálogo. Agora esperam o
 * mesmo que as escutas, e o envio das escutas (`state/escutasPorEnviar.ts`)
 * leva-os primeiro: os ids ficam na memória e as escutas já não perguntam.
 */
export const INICIOS_ESPERAM_MS = 10 * 60_000;
export const INICIOS_POR_LOTE = 20;
type Inicio = { track: Track; conta: string; em: string };
const iniciosPorEnviar = new Map<string, Inicio>();
let envioDosInicios: ReturnType<typeof setTimeout> | null = null;

/**
 * Uma faixa COMEÇADA, tenha ou não chegado a contar.
 *
 * Existe porque o `plays` deixou de receber o clique: sem isto, uma sugestão
 * saltada aos dez segundos não ficava em registo nenhum e o Rare Finds
 * voltava a oferecê-la como "New to you". Uma linha por faixa, com a última
 * vez. Ver `supabase/contar-so-o-ouvido.sql`.
 */
export async function registarInicioDaFaixa(track: Track): Promise<void> {
  // A conta de AGORA: sair dela antes do envio não pode pôr o início noutra.
  const conta = await idDaConta();
  if (!conta) return;
  const chave = `${track.source}:${track.sourceId}`;
  iniciosPorEnviar.delete(chave);
  iniciosPorEnviar.set(chave, { track, conta, em: new Date().toISOString() });
  // Com o envio da escuta instalado (state/escutasPorEnviar.ts), é ele que
  // decide quando: um relógio só para tudo, e um pedido só por volta.
  if (avisoDosInicios) { avisoDosInicios(iniciosPorEnviar.size >= INICIOS_POR_LOTE); return; }
  if (iniciosPorEnviar.size >= INICIOS_POR_LOTE) return enviarInicios();
  envioDosInicios ??= setTimeout(() => { void enviarInicios(); }, INICIOS_ESPERAM_MS);
}

let avisoDosInicios: ((ja: boolean) => void) | null = null;

/** Quem envia a escuta passa a ser avisado dos inícios novos (`ja`: chegou ao teto do lote). */
export function definirAvisoDosInicios(aviso: ((ja: boolean) => void) | null): void {
  avisoDosInicios = aviso;
}

/** Tira da fila os inícios desta conta, para irem no lote da escuta. Os de outra conta perdem-se. */
export function tirarIniciosPorEnviar(conta: string): { track: Track; em: string }[] {
  if (envioDosInicios) { clearTimeout(envioDosInicios); envioDosInicios = null; }
  const lote = [...iniciosPorEnviar.values()].filter((i) => i.conta === conta);
  iniciosPorEnviar.clear();
  return lote.map(({ track, em }) => ({ track, em }));
}

/** Um lote que não foi: os inícios voltam (sem tapar um mais novo), até ao teto. */
export function devolverInicios(conta: string, lote: readonly { track: Track; em: string }[]): void {
  for (const i of lote) {
    const chave = `${i.track.source}:${i.track.sourceId}`;
    if (!iniciosPorEnviar.has(chave) && iniciosPorEnviar.size < 200) iniciosPorEnviar.set(chave, { ...i, conta });
  }
}

/** Manda os inícios que estão à espera. Uma falha da rede volta a pô-los na fila. */
export async function enviarInicios(): Promise<void> {
  if (envioDosInicios) { clearTimeout(envioDosInicios); envioDosInicios = null; }
  if (!iniciosPorEnviar.size) return;
  const lote = [...iniciosPorEnviar.values()];
  iniciosPorEnviar.clear();
  const conta = await idDaConta();
  // Os de outra conta (saiu-se entretanto) não vão para esta.
  const desta = lote.filter((i) => i.conta === conta);
  if (!conta || !desta.length) return;
  try {
    const ids = await idsNoCatalogoEmLote(desta.map((i) => i.track));
    const linhas = desta.flatMap((i) => {
      const id = ids.get(`${i.track.source}:${i.track.sourceId}`);
      return id ? [{ user_id: conta, track_id: id, comecada_em: i.em }] : [];
    });
    if (!linhas.length) return;
    const { error } = await supabase.from('faixas_comecadas').upsert(linhas, { onConflict: 'user_id,track_id' });
    esquecerIdsSeRecusados(error, desta.map((i) => `${i.track.source}:${i.track.sourceId}`));
    // Sem a migração corrida a tabela não existe. Diz-se uma vez e não a cada
    // lote: o Rare Finds fica só com as ouvidas, que era o que tinha.
    if (error && !avisouDoInicio) {
      avisouDoInicio = true;
      console.warn('Não foi possível registar o início da faixa:', error.message);
    }
  } catch {
    // Sem rede: voltam para a fila (a não ser que já lá esteja um mais novo),
    // até um teto, e vão no próximo envio. É um "já a vi", não vale um erro.
    for (const i of desta) {
      const chave = `${i.track.source}:${i.track.sourceId}`;
      if (!iniciosPorEnviar.has(chave) && iniciosPorEnviar.size < 200) iniciosPorEnviar.set(chave, i);
    }
    if (iniciosPorEnviar.size) envioDosInicios ??= setTimeout(() => { void enviarInicios(); }, INICIOS_ESPERAM_MS);
  }
}

/**
 * Os ids de um lote: memória, depois o disco, e só o que falta ao catálogo.
 *
 * 11/11: os lotes (as escutas e as começadas) são o caminho de todos os dias,
 * e só olhavam para a memória -- depois de cada arranque perguntavam outra vez
 * ao `upsert_catalog_tracks` pelas músicas de sempre. Eram os 18 pedidos por
 * hora de uma conta (12 lotes de começadas e 6 de escutas).
 */
async function idsNoCatalogoEmLote(tracks: readonly Track[]): Promise<Map<string, string>> {
  const ids = new Map<string, string>();
  const faltam: Track[] = [];
  const lembrar = (chave: string, id: string) => {
    idsNoCatalogo.set(chave, Promise.resolve(id));
    if (idsNoCatalogo.size > 200) idsNoCatalogo.delete(idsNoCatalogo.keys().next().value!);
  };
  for (const t of tracks) {
    const chave = `${t.source}:${t.sourceId}`;
    if (ids.has(chave)) continue;
    const sabido = idsNoCatalogo.get(chave);
    if (sabido) { ids.set(chave, await sabido); continue; }
    const guardado = await idGuardado(chave);
    if (guardado) { ids.set(chave, guardado); lembrar(chave, guardado); }
    else faltam.push(t);
  }
  if (faltam.length) {
    for (const [chave, id] of await upsertTracks(faltam)) {
      ids.set(chave, id);
      lembrar(chave, id);
      void guardarId(chave, id);
    }
  }
  return ids;
}

/**
 * Um lote recusado por um id que já não existe no catálogo (chave estrangeira,
 * 23503): esses ids esquecem-se, e o próximo envio volta a pedi-los. Outros
 * erros (rede, versão, conta) não dizem nada dos ids.
 */
function esquecerIdsSeRecusados(error: { code?: string } | null, chaves: readonly string[]): void {
  if (error?.code !== '23503') return;
  for (const chave of chaves) {
    idsNoCatalogo.delete(chave);
    void esquecerId(chave);
  }
}

/** As faixas começadas há menos tempo, da mais recente para a mais antiga. */
export async function getFaixasComecadas(limite: number): Promise<{
  source: Track['source']; sourceId: string; title: string; artist: string | null; durationSeconds: number | null;
}[]> {
  const userId = await currentUserId();
  const { data, error } = await supabase
    .from('faixas_comecadas')
    .select('comecada_em, tracks!inner(source, source_id, title, artist, duration_seconds)')
    .eq('user_id', userId)
    .order('comecada_em', { ascending: false })
    .limit(limite);
  if (error) throw error;
  return (data ?? [])
    .map((row: any) => row.tracks)
    .filter((t: any) => t && t.source && t.source_id)
    .map((t: any) => ({
      source: t.source, sourceId: t.source_id, title: t.title ?? '',
      artist: t.artist ?? null, durationSeconds: t.duration_seconds ?? null,
    }));
}

/**
 * As mais tocadas (16/11): a Home, as misturas e a descoberta pediam-nas cada
 * uma com o seu tamanho (10, 30, 60...), e na abertura saíam dois ou três
 * pedidos iguais no mesmo segundo (a vista Logs de 16/11). Agora é UM pedido,
 * do tamanho maior, que fica 10 min em memória por conta; cada um fica com o
 * princípio da lista, que é a mesma ordem. Uma falha não fica guardada.
 */
const HEAVY_MAIOR = 60;
const HEAVY_VALE_MS = 10 * 60 * 1000;
const heavyEmMemoria = new Map<string, { em: number; pedido: Promise<Track[]> }>();

async function lerHeavyRotation(limit: number): Promise<Track[]> {
  const { data, error } = await supabase.rpc('get_heavy_rotation', { limit_val: limit });
  if (error) throw error;
  return (data ?? []).map(rowToTrack);
}

export async function getHeavyRotation(limit = 10): Promise<Track[]> {
  const conta = await idDaConta().catch(() => null);
  if (!conta) return lerHeavyRotation(limit);
  const tamanho = Math.max(limit, HEAVY_MAIOR);
  const chave = `${conta}:${tamanho}`;
  const guardado = heavyEmMemoria.get(chave);
  if (guardado && Date.now() - guardado.em < HEAVY_VALE_MS) return guardado.pedido.then((l) => l.slice(0, limit));
  const pedido = lerHeavyRotation(tamanho);
  heavyEmMemoria.set(chave, { em: Date.now(), pedido });
  void pedido.then(
    (lista) => { if (!lista.length && heavyEmMemoria.get(chave)?.pedido === pedido) heavyEmMemoria.delete(chave); },
    () => { if (heavyEmMemoria.get(chave)?.pedido === pedido) heavyEmMemoria.delete(chave); },
  );
  return pedido.then((l) => l.slice(0, limit));
}

/**
 * As escutas dos últimos `dias`, a mais recente primeiro, com a hora. É o que a
 * Daily mix usa para dar mais do que se ouviu ontem (`lib/misturaDoDia.ts`).
 * Lê o `plays` direto (a política de SELECT de `listening-stats.sql`); um
 * teto de linhas chega -- é para pesar artistas, não para contar tudo.
 */
export async function getEscutasRecentes(dias = 7, limite = 600): Promise<{ track: Track; em: number }[]> {
  const userId = await currentUserId();
  const desde = new Date(Date.now() - dias * 86_400_000).toISOString();
  const { data, error } = await supabase
    .from('plays')
    .select('played_at, tracks!inner(id, source, source_id, title, artist, album, artwork_url, duration_seconds)')
    .eq('user_id', userId)
    .gte('played_at', desde)
    .order('played_at', { ascending: false })
    .limit(limite);
  if (error) throw error;
  return (data ?? []).flatMap((row: any) => {
    const t = Array.isArray(row.tracks) ? row.tracks[0] : row.tracks;
    const em = Date.parse(row.played_at);
    return t && Number.isFinite(em) ? [{ track: rowToTrack(t), em }] : [];
  });
}

export async function getForgottenFavorites(limit = 10): Promise<Track[]> {
  const { data, error } = await supabase.rpc('get_forgotten_favorites', { limit_val: limit });
  if (error) throw error;
  return (data ?? []).map(rowToTrack);
}

export async function getFlowMix(limit = 20): Promise<Track[]> {
  const { data, error } = await supabase.rpc('get_flow_mix', { limit_val: limit });
  if (error) throw error;
  return (data ?? []).map(rowToTrack);
}

export interface DbPlayStats {
  totalPlays: number;
  uniqueTracks: number;
  topArtist: { name: string; plays: number } | null;
}

export async function getProfilePlayStats(): Promise<DbPlayStats> {
  const { data, error } = await supabase.rpc('get_profile_play_stats');
  if (error) throw error;
  return data as DbPlayStats;
}

export interface ProfilePlayEntry {
  id?: string;
  source: 'youtube' | 'spotify';
  sourceId: string;
  title: string;
  artist: string | null;
  artworkUrl: string | null;
  durationSeconds: number | null;
  count: number;
  lastPlayed?: number;
}

export async function getProfileMostPlayed(limit = 20): Promise<ProfilePlayEntry[]> {
  const { data, error } = await supabase.rpc('get_heavy_rotation', { limit_val: limit });
  if (error) throw error;
  return (data ?? []).map((row: any) => ({
    id: row.id,
    source: row.source,
    sourceId: row.source_id,
    title: row.title,
    artist: row.artist,
    artworkUrl: row.artwork_url,
    durationSeconds: row.duration_seconds,
    count: parseInt(row.play_count || '1', 10),
  }));
}

export async function getProfileRecentlyPlayed(limit = 10): Promise<ProfilePlayEntry[]> {
  const { data, error } = await supabase.rpc('get_profile_recently_played', { limit_val: limit });
  if (error) throw error;
  return (data ?? []).map((row: any) => ({
    id: row.id,
    source: row.source,
    sourceId: row.source_id,
    title: row.title,
    artist: row.artist,
    artworkUrl: row.artwork_url,
    durationSeconds: row.duration_seconds,
    count: 1,
    lastPlayed: row.max_played_at ? new Date(row.max_played_at).getTime() : undefined,
  }));
}

// ------------------------------------------------------------
// Top Artists (para o Perfil estilo Spotify)
// ------------------------------------------------------------

export interface TopArtist {
  name: string;
  plays: number;
  /** URL de uma thumbnail qualquer de uma faixa deste artista (para avatar). */
  artworkUrl: string | null;
  /**
   * Confirmado FORA da biblioteca: veio do gosto do Spotify ou foi escolhido no
   * primeiro dia. A descoberta não lhe aplica o crivo dos nomes lidos de
   * títulos (ver `escolherAlvos`), porque o nome não saiu de título nenhum.
   * Só `artistasParaRecomendacoes` o preenche.
   */
  externo?: boolean;
}

/**
 * Os artistas mais ouvidos mudam devagar, e a Home, as misturas, a descoberta e
 * os Artists pediam-nos cada um por si, a cada abertura: era um dos caminhos
 * mais pedidos ao Supabase com a app pública (251 numa hora, 10/11). Ficam 10
 * minutos em memória, por conta e por tamanho, e pedidos iguais em simultâneo
 * partilham o mesmo. Sem conta lida, não se guarda nada.
 */
const TOP_VALE_MS = 10 * 60 * 1000;
/**
 * Um tamanho só (16/11): guardar por tamanho deixava 8, 20, 200 e o resto
 * irem cada um ao servidor, e a vista Logs de 16/11 mostrou quatro pedidos no
 * mesmo segundo ao abrir a app. Pede-se o maior e cada um fica com o princípio
 * (a lista vem ordenada pelas reproduções, por isso é a mesma).
 */
const TOP_MAIOR = 200;
const topEmMemoria = new Map<string, { em: number; pedido: Promise<TopArtist[]> }>();

export async function getTopArtists(limit = 8): Promise<TopArtist[]> {
  const conta = await idDaConta().catch(() => null);
  if (!conta) return lerTopArtists(limit);
  const tamanho = Math.max(limit, TOP_MAIOR);
  const chave = `${conta}:${tamanho}`;
  const guardado = topEmMemoria.get(chave);
  if (guardado && Date.now() - guardado.em < TOP_VALE_MS) return guardado.pedido.then((l) => l.slice(0, limit));
  const pedido = lerTopArtists(tamanho);
  topEmMemoria.set(chave, { em: Date.now(), pedido });
  // Uma leitura falhada devolve [] e não fica: a seguinte tenta outra vez.
  void pedido.then((lista) => { if (!lista.length && topEmMemoria.get(chave)?.pedido === pedido) topEmMemoria.delete(chave); });
  return pedido.then((l) => l.slice(0, limit));
}

async function lerTopArtists(limit: number): Promise<TopArtist[]> {
  // Primeiro o aparelho (3/12, `topArtistasQueContam`): só os artistas que contam, sem o
  // canal de quem pôs o vídeo, e sem pedido. O servidor fica para quem ainda não tem
  // histórico guardado.
  try {
    const rows = await escutasNoAparelho();
    if (rows && rows.length >= ESCUTAS_PARA_O_PERFIL) {
      const locais = topArtistasQueContam(rows, Date.now(), limit);
      if (locais.length) return locais;
    }
  } catch { /* segue para o servidor */ }
  try {
    const { data, error } = await supabase.rpc('get_top_artists', { limit_val: limit });
    if (error) throw error;
    return (data ?? []).map((row: any) => ({
      name: row.artist as string,
      plays: parseInt(row.play_count || '0', 10),
      artworkUrl: (row.artwork_url as string) || null,
    }));
  } catch (err) {
    console.error('Error fetching top artists:', err);
    return [];
  }
}

// ------------------------------------------------------------
// "Porque Ouviste..." — retorna o artista mais ouvido recentemente
// para gerar recomendações dinâmicas na Home
// ------------------------------------------------------------

export async function getRecentTopArtist(): Promise<string | null> {
  try {
    const userId = await currentUserId();
    const { data, error } = await supabase
      .from('plays')
      .select('track_id, tracks!inner(artist)')
      .eq('user_id', userId)
      .order('played_at', { ascending: false })
      .limit(30);
    if (error || !data || data.length === 0) return null;

    // Conta frequência de artistas nas últimas 30 reproduções
    const freq = new Map<string, number>();
    for (const row of data) {
      const artist = (row as any).tracks?.artist;
      if (artist && typeof artist === 'string') {
        freq.set(artist, (freq.get(artist) ?? 0) + 1);
      }
    }
    if (freq.size === 0) return null;

    // Retorna o artista com mais ocorrências recentes
    let top = '';
    let max = 0;
    for (const [a, c] of freq) {
      if (c > max) { top = a; max = c; }
    }
    return top || null;
  } catch {
    return null;
  }
}


/**
 * Os artistas com que se recomenda: o histórico, completado pelas sementes.
 *
 * **Um só sítio a decidir isto.** A descoberta, as misturas e os estilos
 * chamavam `getTopArtists` cada uma por si; três fallbacks copiados divergiam
 * ao primeiro acerto, e o dia em que alguém mudasse a regra num deles ficava
 * com a página meia semeada.
 *
 * As sementes vêm das Preferências e só entram enquanto o histórico for magro
 * -- a regra e o porquê vivem no `lib/artistasSemente.ts`, testados à parte.
 */
export async function artistasParaRecomendacoes(limite: number): Promise<TopArtist[]> {
  const [historico, gosto] = await Promise.all([
    getTopArtists(limite),
    getGostoDoSpotify().catch(() => null),
  ]);
  // O gosto do Spotify SOMA-SE ao histórico -- a regra e o porquê vivem no
  // `lib/gostoDoSpotify.ts`. Não vai para o `plays`: o perfil e as
  // estatísticas continuam a dizer só o que se ouviu aqui.
  const doSpotify = new Set((gosto?.artistas ?? []).map((a) => chaveDeArtista(a.name)));
  const juntos = gosto?.artistas.length
    // Com a idade da leitura: um gosto lido há um ano já não é o presente.
    ? juntarComOSpotify(historico, envelhecerGosto(gosto, Date.now()), chaveDeArtista, Math.max(limite, HISTORICO_QUE_CHEGA))
    : historico;
  // A capa vem do histórico quando o artista já lá está; um artista só do
  // Spotify ou uma semente ainda não tem nenhuma, e quem a mostra sabe
  // desenhar sem ela.
  const capas = new Map(historico.map((a) => [chaveDeArtista(a.name), a.artworkUrl]));
  const comOrigem = (externos: ReadonlySet<string>) => (a: { name: string; plays: number }): TopArtist => {
    const k = chaveDeArtista(a.name);
    return { name: a.name, plays: a.plays, artworkUrl: capas.get(k) ?? null, externo: externos.has(k) };
  };

  // Só se vai às sementes quando o que há não chega: quem já ouve (aqui ou no
  // Spotify) não paga uma leitura por causa de uma escolha que fez há meses.
  if (juntos.length >= HISTORICO_QUE_CHEGA) return juntos.map(comOrigem(doSpotify));
  const sementes = await getArtistasSemente().catch(() => [] as string[]);
  if (!sementes.length) return juntos.map(comOrigem(doSpotify));
  const externos = new Set([...doSpotify, ...sementes.map(chaveDeArtista)]);
  return artistasParaRecomendar(juntos, sementes, chaveDeArtista, Math.max(HISTORICO_QUE_CHEGA, limite))
    .map(comOrigem(externos));
}
