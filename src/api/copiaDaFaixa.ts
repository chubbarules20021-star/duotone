import type { Track } from '../types';
import { displayArtist, tituloDaFaixa } from '../lib/artistName';
import { escolherCopia, type Procurada } from '../lib/copiaDaFaixa';
import { cancoesParaImportar } from './ytMusic';
import { pesquisarFaixas } from './search';

/**
 * Procura outra cópia segura da mesma música (ver `lib/copiaDaFaixa.ts`):
 * as canções do YouTube Music primeiro, uma pesquisa; os vídeos só se essas
 * não chegarem, outra. `null` sem cópia segura ou se a rede falhar.
 */
export async function procurarCopia(original: Track, excluir: ReadonlySet<string> = new Set()): Promise<Track | null> {
  if (original.source !== 'youtube') return null;
  const artista = displayArtist(original);
  const procurada: Procurada = {
    sourceId: original.sourceId,
    titulo: tituloDaFaixa(original),
    artista: artista === 'Unknown artist' ? (original.artist ?? '') : artista,
    duracaoSec: original.durationSeconds ?? null,
  };
  const pergunta = `${procurada.artista} ${procurada.titulo}`.trim();
  const cancoes = (await cancoesParaImportar(pergunta).catch(() => null)) ?? [];
  const daCancao = escolherCopia(procurada, cancoes, [], excluir);
  if (daCancao) return daCancao;
  const videos = await pesquisarFaixas(original.title).catch(() => [] as Track[]);
  return escolherCopia(procurada, cancoes, videos, excluir);
}
