import { supabase } from '../lib/supabase';

/**
 * A tabela partilhada dos artistas de cada vídeo (supabase/artistas-dos-videos.sql, 3/12):
 * o que o YouTube Music disse de um vídeo, guardado uma vez para todos. Lista vazia = o
 * YouTube Music não lhe dá artista (um canal de uploads). Falhar aqui nunca para nada:
 * sem a tabela (a migração por correr) fica tudo como estava.
 */

/** Quantos vídeos por pedido (o `in` vai no URL). */
const LOTE = 150;
/** A migração ainda não correu: não se volta a perguntar nesta sessão. */
let semTabela = false;

const semARelacao = (e: { code?: string; message?: string } | null) =>
  !!e && (e.code === '42P01' || e.code === 'PGRST205' || /artistas_dos_videos/.test(e.message ?? ''));

/** O que a tabela sabe destes vídeos (só os que lá estão). */
export async function lerArtistasPartilhados(ids: readonly string[]): Promise<Map<string, string[]>> {
  const mapa = new Map<string, string[]>();
  const unicos = [...new Set(ids.filter((id) => /^[\w-]{11}$/.test(id)))];
  for (let i = 0; i < unicos.length && !semTabela; i += LOTE) {
    try {
      const { data, error } = await supabase
        .from('artistas_dos_videos')
        .select('video_id,artistas')
        .in('video_id', unicos.slice(i, i + LOTE));
      if (semARelacao(error)) { semTabela = true; break; }
      if (error || !data) continue;
      for (const l of data as { video_id: string; artistas: unknown }[]) {
        if (Array.isArray(l.artistas)) mapa.set(l.video_id, l.artistas.filter((a): a is string => typeof a === 'string'));
      }
    } catch {
      // Sem rede: fica para a próxima.
    }
  }
  return mapa;
}

/** Guarda as respostas (a primeira fica: sem update). Uma escrita por lote. */
export async function partilharArtistas(linhas: readonly { videoId: string; artistas: readonly string[] }[]): Promise<void> {
  if (semTabela || !linhas.length) return;
  const validas = linhas
    .filter((l) => /^[\w-]{11}$/.test(l.videoId))
    .map((l) => ({ video_id: l.videoId, artistas: l.artistas.map((a) => a.trim().slice(0, 100)).filter(Boolean).slice(0, 6) }))
    .filter((l) => l.artistas.join('|').length <= 300);
  if (!validas.length) return;
  try {
    const { error } = await supabase.from('artistas_dos_videos').upsert(validas, { onConflict: 'video_id', ignoreDuplicates: true });
    if (semARelacao(error)) semTabela = true;
  } catch {
    // Perder a partilha só faz outro aparelho perguntar outra vez.
  }
}
