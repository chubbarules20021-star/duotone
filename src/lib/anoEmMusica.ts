/**
 * "Your 2026": as contas da story do ano (src/wrapped/historia.html).
 *
 * Saem das mesmas escutas que o Year in review e as estatísticas já liam, com as
 * mesmas regras (os minutos somam a duração de cada escuta, o "Unknown Artist" não
 * conta), para nenhum número da story contradizer outro ecrã. O que é novo:
 * - a idade musical e os géneros, do `track_catalog` (o ano do álbum e o género do
 *   Deezer, que a app já guardava por faixa);
 * - a personalidade, das horas, dos dias e dos tops;
 * - as fotos dos artistas, do `fotoDoArtista` de sempre.
 *
 * Tudo puro: quem lê a rede é o `api/anoEmMusica.ts`.
 */
import type { PlayRow } from './listeningStats';
import { horaEmTexto } from './resumoDoMes';

/** Abaixo disto não há ano que se conte. */
export const MINIMO_DE_ESCUTAS_DO_ANO = 50;
/** A idade e os géneros só aparecem se o catálogo cobrir esta parte do tempo ouvido. */
export const COBERTURA_MINIMA = 0.3;
/** Quantas faixas de cada ano se perguntam ao catálogo (as mais ouvidas). */
export const FAIXAS_PARA_O_CATALOGO = 400;

const MESES = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const MESES_CURTOS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

export type InfoDoCatalogo = { genero: string | null; ano: number | null };

export type FaixaDaLista = {
  source: string; sourceId: string; title: string; artist: string | null;
  artworkUrl: string | null; durationSeconds: number | null;
};

/** O que a página recebe em `window.__ANO__` (ver o EXEMPLO na historia.html). */
export interface DadosDoAno {
  ano: number;
  plays: number;
  minutos: number;
  diasComMusica: number;
  diasNonStop: number;
  linhaDosMinutos: string;
  idade: { atual: number; anterior: number | null; anoDePico: number } | null;
  generos: [string, number][] | null;
  totalDeGeneros: number;
  musicas: { titulo: string; artista: string; plays: number; capa: string | null; primeira: string }[];
  artistas: { nome: string; minutos: number; plays: number; foto: string | null; primeira: string; mesMaior: string }[];
  iscas: string[];
  descobertas: { total: number; melhor: { nome: string; minutos: number; desde: string; foto: string | null } | null; caras: (string | null)[] } | null;
  personalidade: { tipo: string; linha: string; frase: string };
  meses: number[];
  mesMaior: number;
  fraseDosMeses: string | null;
  lista: boolean;
  modo: 'telefone' | 'pc';
  margens: { topo: number; baixo: number } | null;
}

export interface AnoEmMusica {
  dados: DadosDoAno;
  /** As 50 mais ouvidas do ano, para o "Save playlist". */
  top: FaixaDaLista[];
}

/**
 * Quando a story aparece sozinha: em dezembro, a do ano que está a acabar; de 1 a 7
 * de janeiro, a do ano que acabou. Uma vez por ano (`vistoEm` é o ano já mostrado).
 */
export function anoAMostrar(agora: Date, vistoEm: string | null): number | null {
  const mes = agora.getMonth();
  const ano = mes === 11 ? agora.getFullYear() : mes === 0 && agora.getDate() <= 7 ? agora.getFullYear() - 1 : null;
  if (ano === null) return null;
  return vistoEm === String(ano) ? null : ano;
}

/**
 * O ano cujo cartão fica na Home (3/12/2026, pedido do João: depois de aparecer uma vez,
 * fica na Home como a Daily mix, por cima dela): em dezembro o ano que está a acabar, em
 * janeiro o que acabou. Fora disso, nenhum.
 */
export function anoDaEstacao(agora: Date): number | null {
  if (agora.getMonth() === 11) return agora.getFullYear();
  if (agora.getMonth() === 0) return agora.getFullYear() - 1;
  return null;
}

/** Quantas escutas o ano tem (para saber se há story sem fazer as contas todas). */
export function escutasDoAno(rows: readonly PlayRow[], ano: number): number {
  let n = 0;
  for (const r of rows) if (doAno(r, ano)) n++;
  return n;
}

export const escaparHtml = (s: unknown): string =>
  String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]!));
const fmt = (n: number) => Math.round(n).toLocaleString('en-US');
const dataCurta = (t: number) => { const d = new Date(t); return `${MESES_CURTOS[d.getMonth()]} ${d.getDate()}`; };
const chaveDaFaixa = (r: PlayRow) => `${r.source}:${r.sourceId}`;
const segundos = (r: PlayRow) => Math.max(0, r.durationSeconds ?? 0);
/** A mesma regra do `computeStats`: sem nome, ou "Unknown Artist", não é artista. */
function nomeDoArtista(r: PlayRow): string | null {
  const n = r.artist?.trim();
  if (!n || n.toLowerCase() === 'unknown artist') return null;
  return n;
}
const doAno = (r: PlayRow, ano: number) => {
  const t = Date.parse(r.playedAt);
  return Number.isFinite(t) && new Date(t).getFullYear() === ano;
};

type Faixa = FaixaDaLista & { plays: number; seg: number; primeira: number };

/** As faixas de um ano, da mais ouvida (escutas, depois tempo) para a menos. */
function faixasDoAno(rows: readonly PlayRow[], ano: number): Faixa[] {
  const m = new Map<string, Faixa>();
  for (const r of rows) {
    if (!doAno(r, ano)) continue;
    const t = Date.parse(r.playedAt);
    const k = chaveDaFaixa(r);
    const f = m.get(k);
    if (f) {
      f.plays++; f.seg += segundos(r);
      if (t < f.primeira) f.primeira = t;
      if (!f.artworkUrl && r.artworkUrl) f.artworkUrl = r.artworkUrl;
      if (!f.durationSeconds && r.durationSeconds) f.durationSeconds = r.durationSeconds;
    } else {
      m.set(k, {
        source: r.source, sourceId: r.sourceId, title: r.title, artist: r.artist, artworkUrl: r.artworkUrl,
        durationSeconds: r.durationSeconds, plays: 1, seg: segundos(r), primeira: t,
      });
    }
  }
  return [...m.values()].sort((a, b) => b.plays - a.plays || b.seg - a.seg);
}

/** As faixas que se perguntam ao catálogo: as mais ouvidas deste ano e do anterior. */
export function faixasParaOCatalogo(rows: readonly PlayRow[], ano: number): { source: string; sourceId: string }[] {
  const vistas = new Set<string>();
  const out: { source: string; sourceId: string }[] = [];
  for (const a of [ano, ano - 1]) {
    for (const f of faixasDoAno(rows, a).slice(0, FAIXAS_PARA_O_CATALOGO)) {
      const k = `${f.source}:${f.sourceId}`;
      if (vistas.has(k) || !f.sourceId) continue;
      vistas.add(k);
      out.push({ source: f.source, sourceId: f.sourceId });
    }
  }
  return out;
}

type Artista = { nome: string; plays: number; seg: number; primeira: number; porMes: number[] };
function artistasDoAno(rows: readonly PlayRow[], ano: number): Artista[] {
  const m = new Map<string, Artista>();
  for (const r of rows) {
    if (!doAno(r, ano)) continue;
    const nome = nomeDoArtista(r);
    if (!nome) continue;
    const t = Date.parse(r.playedAt);
    const k = nome.toLowerCase();
    const a = m.get(k) ?? { nome, plays: 0, seg: 0, primeira: t, porMes: Array(12).fill(0) };
    a.plays++; a.seg += segundos(r);
    if (t < a.primeira) a.primeira = t;
    a.porMes[new Date(t).getMonth()]++;
    m.set(k, a);
  }
  return [...m.values()].sort((a, b) => b.plays - a.plays || b.seg - a.seg);
}

/** A primeira escuta de sempre de cada artista (minúsculas → instante). */
function estreias(rows: readonly PlayRow[]): Map<string, number> {
  const m = new Map<string, number>();
  for (const r of rows) {
    const nome = nomeDoArtista(r);
    const t = Date.parse(r.playedAt);
    if (!nome || !Number.isFinite(t)) continue;
    const k = nome.toLowerCase();
    const a = m.get(k);
    if (a === undefined || t < a) m.set(k, t);
  }
  return m;
}

/** Os nomes cujas fotos a story mostra: o top 5 e as cinco melhores descobertas. */
export function artistasParaFotos(rows: readonly PlayRow[], ano: number): string[] {
  const arts = artistasDoAno(rows, ano);
  const est = estreias(rows);
  const novos = arts.filter((a) => new Date(est.get(a.nome.toLowerCase()) ?? 0).getFullYear() === ano)
    .sort((a, b) => b.seg - a.seg).slice(0, 5);
  return [...new Set([...arts.slice(0, 5), ...novos].map((a) => a.nome))];
}

/** A mediana pesada: o ano a que pertence metade do tempo ouvido. */
function medianaPesada(pares: [number, number][]): number {
  const ord = [...pares].sort((a, b) => a[0] - b[0]);
  const total = ord.reduce((s, [, p]) => s + p, 0);
  let acc = 0;
  for (const [v, p] of ord) { acc += p; if (acc >= total / 2) return v; }
  return ord[ord.length - 1]![0];
}

/**
 * A idade musical: a de quem tinha 18 anos quando saiu a música que mais ouviste.
 * Pesada pelo tempo; o ano do álbum vem do catálogo. Null se o catálogo cobrir pouco.
 */
export function idadeMusical(rows: readonly PlayRow[], ano: number, catalogo: ReadonlyMap<string, InfoDoCatalogo>): { idade: number; pico: number } | null {
  const faixas = faixasDoAno(rows, ano);
  const total = faixas.reduce((s, f) => s + (f.seg || f.plays * 180), 0);
  const pares: [number, number][] = [];
  let coberto = 0;
  for (const f of faixas) {
    const a = catalogo.get(`${f.source}:${f.sourceId}`)?.ano;
    if (typeof a !== 'number' || a < 1900 || a > ano) continue;
    const peso = f.seg || f.plays * 180;
    pares.push([a, peso]); coberto += peso;
  }
  if (pares.length < 10 || !total || coberto / total < COBERTURA_MINIMA) return null;
  const pico = medianaPesada(pares);
  return { idade: Math.max(16, 18 + (ano - pico)), pico };
}

/** Os géneros pelo tempo ouvido: os cinco maiores e o resto em "Other". */
export function generosDoAno(rows: readonly PlayRow[], ano: number, catalogo: ReadonlyMap<string, InfoDoCatalogo>): { lista: [string, number][]; total: number } | null {
  const faixas = faixasDoAno(rows, ano);
  const total = faixas.reduce((s, f) => s + (f.seg || f.plays * 180), 0);
  const porGenero = new Map<string, number>();
  let coberto = 0;
  for (const f of faixas) {
    const g = catalogo.get(`${f.source}:${f.sourceId}`)?.genero?.trim();
    if (!g) continue;
    const peso = f.seg || f.plays * 180;
    porGenero.set(g, (porGenero.get(g) ?? 0) + peso); coberto += peso;
  }
  if (porGenero.size < 3 || !total || coberto / total < COBERTURA_MINIMA) return null;
  const ord = [...porGenero.entries()].sort((a, b) => b[1] - a[1]);
  const top = ord.slice(0, 5).map(([g, p]) => [g, (p / coberto) * 100] as [string, number]);
  const resto = 100 - top.reduce((s, [, v]) => s + v, 0);
  if (ord.length > 5 && resto >= 3) top.push(['Other', resto]);
  return { lista: top.map(([g, v]) => [g, Math.round(v)] as [string, number]), total: porGenero.size };
}

/** A personalidade: a primeira regra que bate, por esta ordem. */
export function personalidade(p: {
  hora: number | null; ultimaDaNoite: string | null; parteDoUm: number; nomeDoUm: string | null;
  novos: number; artistasUnicos: number; faixaMaisTocada: { titulo: string; plays: number } | null;
  diasComMusica: number; diasDoAno: number;
}): { tipo: string; linha: string; frase: string } {
  const horaTxt = p.hora === null ? null : horaEmTexto(p.hora);
  const aHora = horaTxt ? `Most of your plays happened <strong>at ${horaTxt}</strong>.` : '';
  if (p.hora !== null && (p.hora >= 22 || p.hora <= 4)) {
    return {
      tipo: 'The Night Owl',
      linha: `${aHora}${p.ultimaDaNoite ? `<br>Your latest one: <strong>${escaparHtml(p.ultimaDaNoite)}</strong>.` : ''}`,
      frase: 'The world goes quiet. You turn it up.',
    };
  }
  if (p.hora !== null && p.hora >= 5 && p.hora <= 9) {
    return { tipo: 'The Early Bird', linha: aHora, frase: 'The day starts when the music does.' };
  }
  if (p.nomeDoUm && p.parteDoUm >= 0.25) {
    return {
      tipo: 'The Loyalist',
      linha: `<strong>${Math.round(p.parteDoUm * 100)}%</strong> of your plays were<br><strong>${escaparHtml(p.nomeDoUm)}</strong>.`,
      frase: 'When you find your sound, you stay.',
    };
  }
  if (p.novos >= 30 && p.artistasUnicos > 0 && p.novos / p.artistasUnicos >= 0.5) {
    return {
      tipo: 'The Explorer',
      linha: `<strong>${fmt(p.novos)}</strong> of your ${fmt(p.artistasUnicos)} artists<br>were new this year.`,
      frase: 'Always one more name to find.',
    };
  }
  if (p.faixaMaisTocada && p.faixaMaisTocada.plays >= 150) {
    return {
      tipo: 'The Replayer',
      linha: `You played <strong>${escaparHtml(p.faixaMaisTocada.titulo)}</strong><br>${fmt(p.faixaMaisTocada.plays)} times.`,
      frase: 'Once is never enough.',
    };
  }
  if (p.diasDoAno > 0 && p.diasComMusica / p.diasDoAno >= 0.6) {
    return {
      tipo: 'The Daily Ritual',
      linha: `Music on <strong>${fmt(p.diasComMusica)}</strong> of ${fmt(p.diasDoAno)} days.`,
      frase: 'Every day has a soundtrack.',
    };
  }
  return { tipo: 'The Free Spirit', linha: aHora, frase: 'No rules. Just music.' };
}

const diaDoAno = (d: Date) => `${d.getMonth()}-${d.getDate()}`;

export function calcularAnoEmMusica(
  rows: readonly PlayRow[],
  ano: number,
  extras: { catalogo?: ReadonlyMap<string, InfoDoCatalogo>; fotos?: ReadonlyMap<string, string | null>; agora?: Date } = {},
): AnoEmMusica | null {
  const doAnoRows = rows.filter((r) => doAno(r, ano));
  if (doAnoRows.length < MINIMO_DE_ESCUTAS_DO_ANO) return null;
  const catalogo = extras.catalogo ?? new Map();
  const fotos = extras.fotos ?? new Map();
  const foto = (nome: string) => fotos.get(nome.toLowerCase()) ?? null;
  const agora = extras.agora ?? new Date();

  // --- o tempo
  let seg = 0;
  const dias = new Set<string>();
  const segPorMes = Array(12).fill(0) as number[];
  const porHora = Array(24).fill(0) as number[];
  let ultimaDaNoite: number | null = null;
  for (const r of doAnoRows) {
    const d = new Date(Date.parse(r.playedAt));
    seg += segundos(r);
    dias.add(diaDoAno(d));
    segPorMes[d.getMonth()] += segundos(r);
    porHora[d.getHours()]++;
    // A mais tardia da madrugada (0 h – 4 h 59), em minutos depois da meia-noite.
    if (d.getHours() <= 4) {
      const m = d.getHours() * 60 + d.getMinutes();
      if (ultimaDaNoite === null || m > ultimaDaNoite) ultimaDaNoite = m;
    }
  }
  const minutos = Math.round(seg / 60);
  const diasNonStop = Math.round(minutos / (24 * 60));
  const linhaDosMinutos = `You played music on <strong>${fmt(dias.size)} ${dias.size === 1 ? 'day' : 'days'}</strong>.<br>${diasNonStop >= 1
    ? `That's <strong>${fmt(diasNonStop)} ${diasNonStop === 1 ? 'day' : 'days'}</strong> of nonstop music.`
    : `About <strong>${fmt(minutos / Math.max(1, dias.size))} minutes</strong> on each of them.`}`;

  // --- as músicas e os artistas
  const faixas = faixasDoAno(rows, ano);
  const arts = artistasDoAno(rows, ano);
  const est = estreias(rows);
  const musicas = faixas.slice(0, 5).map((f) => ({
    titulo: f.title, artista: f.artist ?? '', plays: f.plays, capa: f.artworkUrl, primeira: dataCurta(f.primeira),
  }));
  const artistas = arts.slice(0, 5).map((a) => ({
    nome: a.nome, minutos: Math.round(a.seg / 60), plays: a.plays, foto: foto(a.nome),
    primeira: dataCurta(a.primeira), mesMaior: MESES[a.porMes.indexOf(Math.max(...a.porMes))]!,
  }));

  // --- as descobertas: a primeira escuta de sempre caiu neste ano
  const novos = arts.filter((a) => new Date(est.get(a.nome.toLowerCase()) ?? 0).getFullYear() === ano)
    .sort((a, b) => b.seg - a.seg);
  const descobertas = novos.length ? {
    total: novos.length,
    melhor: { nome: novos[0]!.nome, minutos: Math.round(novos[0]!.seg / 60), desde: dataCurta(est.get(novos[0]!.nome.toLowerCase())!), foto: foto(novos[0]!.nome) },
    caras: novos.slice(1, 5).map((a) => foto(a.nome)),
  } : null;

  // --- os meses: em ano corrente, o mês em curso não conta para o "mais calmo"
  const meses = segPorMes.map((s) => Math.round(s / 60));
  const mesMaior = meses.indexOf(Math.max(...meses));
  const primeiro = meses.findIndex((m) => m > 0);
  const ultimoCompleto = ano === agora.getFullYear() ? agora.getMonth() - 1 : 11;
  let fraseDosMeses: string | null = null;
  if (primeiro >= 0 && ultimoCompleto - primeiro >= 1) {
    const faixa = meses.slice(primeiro, ultimoCompleto + 1);
    const menor = Math.min(...faixa);
    fraseDosMeses = menor > 0
      ? `You never went a month under<br><strong>${fmt(menor)} minutes</strong>.`
      : `Your quietest month: <strong>${MESES[primeiro + faixa.indexOf(menor)]}</strong>.`;
  }

  // --- a idade e os géneros, do catálogo
  const agoraIdade = idadeMusical(rows, ano, catalogo);
  const antesIdade = agoraIdade ? idadeMusical(rows, ano - 1, catalogo) : null;
  const gens = generosDoAno(rows, ano, catalogo);

  // --- a personalidade
  const max = Math.max(...porHora);
  const hora = max > 0 ? porHora.indexOf(max) : null;
  const inicioDoAno = new Date(ano, 0, 1).getTime();
  const fimDoAno = Math.min(new Date(ano + 1, 0, 1).getTime(), Math.max(agora.getTime(), inicioDoAno + 86400000));
  const diasDoAno = Math.max(1, Math.round((fimDoAno - inicioDoAno) / 86400000));
  const hhmm = ultimaDaNoite === null ? null : `${Math.floor(ultimaDaNoite / 60) === 0 ? 12 : Math.floor(ultimaDaNoite / 60)}:${String(ultimaDaNoite % 60).padStart(2, '0')} am`;

  return {
    dados: {
      ano, plays: doAnoRows.length, minutos, diasComMusica: dias.size, diasNonStop, linhaDosMinutos,
      idade: agoraIdade ? { atual: agoraIdade.idade, anterior: antesIdade?.idade ?? null, anoDePico: agoraIdade.pico } : null,
      generos: gens?.lista ?? null,
      totalDeGeneros: gens?.total ?? 0,
      musicas,
      artistas,
      iscas: arts.slice(5, 7).map((a) => a.nome),
      descobertas,
      personalidade: personalidade({
        hora, ultimaDaNoite: hhmm, parteDoUm: arts[0] ? arts[0].plays / doAnoRows.length : 0, nomeDoUm: arts[0]?.nome ?? null,
        novos: novos.length, artistasUnicos: arts.length,
        faixaMaisTocada: faixas[0] ? { titulo: faixas[0].title, plays: faixas[0].plays } : null,
        diasComMusica: dias.size, diasDoAno,
      }),
      meses, mesMaior, fraseDosMeses,
      lista: faixas.length > 0,
      modo: 'telefone', margens: null,
    },
    top: faixas.slice(0, 50).map(({ source, sourceId, title, artist, artworkUrl, durationSeconds }) => ({ source, sourceId, title, artist, artworkUrl, durationSeconds })),
  };
}

/**
 * A página com os dados dentro. O JSON vai num <script>: o `</` e as quebras de
 * linha do JavaScript (U+2028/9) são escapados, para um título de música não fechar
 * a etiqueta nem partir o código.
 */
export function paginaComDados(html: string, dados: DadosDoAno): string {
  const barra = String.fromCharCode(92);
  const json = JSON.stringify(dados).replace(/</g, `${barra}u003c`)
    .split(String.fromCharCode(0x2028)).join(`${barra}u2028`)
    .split(String.fromCharCode(0x2029)).join(`${barra}u2029`);
  // Com função e não com texto: um "$&" num título seria lido como padrão do replace.
  return html.replace('<!--__DADOS_DO_ANO__-->', () => `<script>window.__ANO__ = ${json};</script>`);
}
