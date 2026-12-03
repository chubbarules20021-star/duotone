import { criarLeitorDeArtistas, type FaixaParaLer, type OrigemDoArtista } from './artistName';
import type { PlayRow } from './listeningStats';

/**
 * Preencher os artistas do passado (3/12, plano A4): cada aparelho pergunta ao YouTube
 * Music, devagar, quem é o artista dos vídeos que a pessoa mais ouve e de que a app
 * não tem prova (o canal pode ser só quem o pôs). A resposta fica na tabela partilhada
 * `artistas_dos_videos` (supabase/artistas-dos-videos.sql): um vídeo resolve-se uma
 * vez para todos. Aqui só a parte pura (o que pedir e quanto); quem corre é o
 * `state/preencherArtistas.ts`.
 *
 * Custo: no máximo `POR_DIA` pedidos ao YouTube por aparelho e por dia, um a cada
 * `INTERVALO_MS`, só com a app aberta; no Supabase uma leitura por lote de 150 vídeos e
 * uma escrita por lote de respostas.
 */
export const POR_DIA = 120;
export const INTERVALO_MS = 15_000;
/** Quantos vídeos se escolhem de cada vez (a tabela partilhada responde a estes primeiro). */
export const CANDIDATOS_POR_VEZ = 300;

export type Orcamento = { dia: string; usados: number };

/** O dia local, "2026-12-03". */
export function diaDe(agora: number): string {
  const d = new Date(agora);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

/** Quantos pedidos ao YouTube ainda se podem fazer hoje. */
export function restamHoje(o: Orcamento | null | undefined, agora: number): number {
  if (!o || o.dia !== diaDe(agora)) return POR_DIA;
  return Math.max(0, POR_DIA - Math.max(0, o.usados));
}

/** O orçamento depois de gastar `n` pedidos. */
export function gastar(o: Orcamento | null | undefined, n: number, agora: number): Orcamento {
  const dia = diaDe(agora);
  return { dia, usados: (o?.dia === dia ? o.usados : 0) + n };
}

/** De onde vem o artista que não precisa de pergunta: a fonte, o YouTube Music ou um canal oficial. */
const JA_PROVADO: ReadonlySet<OrigemDoArtista> = new Set(['fonte', 'video', 'oficial']);

/**
 * Os vídeos a perguntar, por ordem: primeiro os que hoje não contam (o canal sem prova),
 * depois os que contam só pelo título, pelo canal ou pelo catálogo; dentro de cada, os
 * mais ouvidos. Fica de fora o que já tem prova, o que já se perguntou (`vistos`) e o
 * que não é do YouTube.
 */
export function videosAResolver(
  rows: readonly PlayRow[],
  o: { conhecidos: ReadonlyMap<string, string>; vistos: ReadonlySet<string>; limite?: number },
): string[] {
  const porVideo = new Map<string, { faixa: FaixaParaLer; escutas: number }>();
  for (const r of rows) {
    if (r.source !== 'youtube' || !/^[\w-]{11}$/.test(r.sourceId ?? '')) continue;
    const v = porVideo.get(r.sourceId);
    if (v) v.escutas++;
    else porVideo.set(r.sourceId, { faixa: { source: r.source, sourceId: r.sourceId, title: r.title, artist: r.canal ?? r.artist }, escutas: 1 });
  }
  const ler = criarLeitorDeArtistas([...porVideo.values()].map((v) => v.faixa));
  const fila: { id: string; conta: boolean; escutas: number }[] = [];
  for (const [id, v] of porVideo) {
    if (o.conhecidos.has(id) || o.vistos.has(id)) continue;
    const l = ler(v.faixa);
    if (l.conta && JA_PROVADO.has(l.origem)) continue;
    fila.push({ id, conta: l.conta, escutas: v.escutas });
  }
  fila.sort((a, b) => Number(a.conta) - Number(b.conta) || b.escutas - a.escutas);
  return fila.slice(0, o.limite ?? CANDIDATOS_POR_VEZ).map((f) => f.id);
}
