import { chaveDeArtista, criarLeitorDeArtistas, type FaixaParaLer } from './artistName';
import type { PlayRow } from './listeningStats';

/** O artista que conta numa escuta, ou `null` (não se sabe: o canal de quem pôs o vídeo não é artista). */
export type ArtistaDaEscuta = (r: PlayRow) => string | null;

/** O que o catálogo partilhado diz de uma faixa (o `FaixaResolvida` do `api/catalogo.ts`, só o que se usa). */
export type DoCatalogo = { artista: string; titulo: string; prova: 'artista' | 'duracao' };

/**
 * O artista que conta em cada escuta (3/12): o leitor aprende com o histórico todo (o
 * título e o canal de cada faixa, `PlayRow.canal`) e, quando o canal não prova nada, usa
 * o artista que o catálogo deu à faixa. Sem o canal guardado (o histórico de antes de
 * 3/12, até à releitura), lê o artista mostrado.
 */
export function artistaDasEscutas(rows: readonly PlayRow[], catalogo?: ReadonlyMap<string, DoCatalogo>): ArtistaDaEscuta {
  const faixas = new Map<string, FaixaParaLer>();
  for (const r of rows) {
    const k = `${r.source}:${r.sourceId}`;
    if (!faixas.has(k)) faixas.set(k, { source: r.source, sourceId: r.sourceId, title: r.title, artist: r.canal ?? r.artist });
  }
  const doCatalogo = (t: FaixaParaLer): string | null => {
    const c = catalogo?.get(`${t.source}:${t.sourceId}`);
    if (!c?.artista) return null;
    if (c.prova === 'artista') return c.artista;
    // Achada só pela duração: o título do catálogo tem de estar no do vídeo (ou ao contrário).
    const a = chaveDeArtista(c.titulo), b = chaveDeArtista(t.title);
    return a && b && (b.includes(a) || a.includes(b)) ? c.artista : null;
  };
  const ler = criarLeitorDeArtistas([...faixas.values()], { artistaDoCatalogo: catalogo ? doCatalogo : undefined });
  const memoria = new Map<string, string | null>();
  return (r) => {
    const k = `${r.source}:${r.sourceId}`;
    const sabido = memoria.get(k);
    if (sabido !== undefined) return sabido;
    const l = ler(faixas.get(k) ?? { source: r.source, sourceId: r.sourceId, title: r.title, artist: r.canal ?? r.artist });
    const nome = l.conta ? l.nomes[0] ?? null : null;
    memoria.set(k, nome);
    return nome;
  };
}


/** Um artista do perfil: o nome, as escutas com peso e uma capa recente. */
export type ArtistaDoPerfil = { name: string; plays: number; artworkUrl: string | null };

/** Escutas para o perfil chegar a ser do aparelho (abaixo disto vale o do servidor). */
export const ESCUTAS_PARA_O_PERFIL = 50;

/**
 * Os artistas mais ouvidos, só os que CONTAM (3/12, plano D3): a Home, as misturas, a
 * descoberta e os Artists bebiam do `get_top_artists`, que agrupa pelo `tracks.artist`
 * (o canal de quem pôs o vídeo), e era daí que vinham âncoras como "999music" e uma
 * Home fora do gosto. Os pesos são os do servidor (`supabase/top-artists.sql`): os
 * últimos 30 dias valem 4, até 180 dias 2, o resto 1.
 */
export function topArtistasQueContam(rows: readonly PlayRow[], agora: number, limite: number): ArtistaDoPerfil[] {
  const artistaDe = rows.some((r) => r.artistaQueConta === undefined) ? artistaDasEscutas(rows) : null;
  const porChave = new Map<string, { nomes: Map<string, number>; plays: number; capa: string | null; capaEm: number }>();
  for (const r of rows) {
    const nome = artistaDe ? artistaDe(r) : r.artistaQueConta;
    if (!nome || nome.toLowerCase() === 'unknown artist') continue;
    const k = chaveDeArtista(nome);
    if (!k) continue;
    const em = Date.parse(r.playedAt);
    const idade = Number.isFinite(em) ? agora - em : Infinity;
    const peso = idade <= 30 * 86_400_000 ? 4 : idade <= 180 * 86_400_000 ? 2 : 1;
    const a = porChave.get(k) ?? { nomes: new Map<string, number>(), plays: 0, capa: null, capaEm: -Infinity };
    a.plays += peso;
    a.nomes.set(nome, (a.nomes.get(nome) ?? 0) + 1);
    if (r.artworkUrl && em > a.capaEm) { a.capa = r.artworkUrl; a.capaEm = em; }
    porChave.set(k, a);
  }
  return [...porChave.values()]
    .map((a) => ({ name: [...a.nomes].sort((x, y) => y[1] - x[1])[0]![0], plays: a.plays, artworkUrl: a.capa }))
    .sort((x, y) => y.plays - x.plays || x.name.localeCompare(y.name))
    .slice(0, limite);
}
