import type { LyricsData } from '../api/lyrics';
import { activeLyricIndex } from './lyricsParser';

/**
 * As três linhas da letra na prévia da Customise (D da análise do iPhone de
 * 28/11): a anterior, a que toca e a seguinte, como o verso da capa as mostra.
 *
 * Só com a letra que já está em memória (a prévia não a vai buscar). Sincronizada:
 * à volta da linha de agora. Só texto: as três primeiras. Sem letra (ou
 * instrumental), `null`, e a prévia mostra as de exemplo.
 */
export function linhasDaLetraNaPrevia(
  entrada: { status: string; data: LyricsData | null } | undefined,
  posicaoMs: number,
): [string, string, string] | null {
  const d = entrada?.status === 'ready' ? entrada.data : null;
  if (!d || d.instrumental) return null;
  const sincronizadas = d.timingAvailable ? d.parsedLines.filter((l) => l.text.trim()) : [];
  if (sincronizadas.length >= 3) {
    const agora = activeLyricIndex(sincronizadas, posicaoMs);
    const meio = Math.min(Math.max(agora, 1), sincronizadas.length - 2);
    return [sincronizadas[meio - 1]!.text, sincronizadas[meio]!.text, sincronizadas[meio + 1]!.text];
  }
  const corridas = (d.plainLyrics ?? '').split('\n').map((s) => s.trim()).filter(Boolean);
  return corridas.length >= 3 ? [corridas[0]!, corridas[1]!, corridas[2]!] : null;
}

/** As de exemplo, sem letra da música: dizem o que cada linha é. */
export const LINHAS_DE_EXEMPLO: [string, string, string] = [
  'The line before, dimmed',
  "The line that's playing",
  'and the next one, waiting',
];
