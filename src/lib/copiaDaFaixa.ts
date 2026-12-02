/**
 * Outra cópia da mesma música, para quando um upload não toca (2/12).
 *
 * Um vídeo com idade só toca a uma conta com a idade confirmada, e a app pede
 * sem conta (os desvios antigos o YouTube fechou-os). Mas a idade é do VÍDEO,
 * não da música: o "Lyric Video" com idade tem quase sempre a canção do
 * YouTube Music (o canal "- Topic") ao lado, sem idade nenhuma. É essa que se
 * procura primeiro; os vídeos só se as canções não derem uma escolha segura.
 *
 * A escolha é a do importador (`pickBest`, que tira remixes, ao vivo, slowed,
 * karaoke), e só conta quando é `confident`: mais vale saltar do que tocar
 * outra música no lugar desta.
 *
 * Sem rede aqui: quem procura (`api/copiaDaFaixa.ts`) passa os resultados.
 */
import type { Track } from '../types';
import type { ResultadoDaCancao } from './cancoesDoYtMusic';
import { pickBest } from './trackMatch';

export type Procurada = {
  sourceId: string;
  /** O título limpo (`tituloDaFaixa`), sem o artista à frente nem o "(Lyric Video)". */
  titulo: string;
  artista: string;
  duracaoSec: number | null;
};

export function escolherCopia(
  procurada: Procurada,
  cancoes: readonly ResultadoDaCancao[],
  videos: readonly Track[],
  excluir: ReadonlySet<string> = new Set(),
): Track | null {
  const fora = (id: string) => id === procurada.sourceId || excluir.has(id);
  const candidatas: { track: Track; channel: string; cancao: boolean }[] = [
    ...cancoes.map((c) => ({ track: c.track as Track, channel: c.channel, cancao: true })),
    ...videos.map((v) => ({ track: v, channel: v.artist ?? '', cancao: false })),
  ].filter((c) => c.track?.sourceId && !fora(c.track.sourceId));
  if (!candidatas.length) return null;

  const escolha = pickBest(
    candidatas.map((c) => ({
      id: c.track.sourceId,
      title: c.track.title,
      channel: c.channel,
      durationSec: c.track.durationSeconds ?? null,
      cancao: c.cancao,
    })),
    { title: procurada.titulo, artist: procurada.artista, durationSec: procurada.duracaoSec },
  );
  if (!escolha.confident || !escolha.best) return null;
  return candidatas.find((c) => c.track.sourceId === escolha.best!.id)?.track ?? null;
}
