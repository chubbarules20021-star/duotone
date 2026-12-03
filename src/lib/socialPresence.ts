import type { Track } from '../types';

export interface SocialPresence {
  user_id: string;
  last_seen_at: string;
  online_until: string | null;
  playing_until: string | null;
  currently_playing: (Track & { isPlaying: boolean; updatedAt: string }) | null;
  updated_at: string;
}

/**
 * Passado o fim previsto da música, e mais isto, sem outra anunciada, já não está a
 * ouvir (3/12, o João: "já não estou a ouvir há 5 min e aparece que estou no fim da Neon
 * Guts"). Fica Online (ou Offline): nunca "no fim" de uma música.
 */
export const FOLGA_DO_FIM_MS = 20_000;

/**
 * Quando a música anunciada acaba, pelo relógio de quem a anunciou: o instante do
 * anúncio, mais o que faltava (duração menos posição) à velocidade dele. `null` sem
 * duração, posição ou instante (aí não se adivinha).
 */
export function fimPrevisto(t: unknown): number | null {
  const f = t as { durationSeconds?: unknown; positionMs?: unknown; rate?: unknown; updatedAt?: unknown } | null;
  const duracao = typeof f?.durationSeconds === 'number' && Number.isFinite(f.durationSeconds) ? f.durationSeconds : 0;
  const posicao = typeof f?.positionMs === 'number' && Number.isFinite(f.positionMs) ? f.positionMs : null;
  const em = typeof f?.updatedAt === 'string' ? Date.parse(f.updatedAt) : NaN;
  if (duracao <= 0 || posicao === null || !Number.isFinite(em)) return null;
  const ritmo = typeof f?.rate === 'number' && Number.isFinite(f.rate) && f.rate > 0 ? f.rate : 1;
  return em + Math.max(0, duracao * 1000 - posicao) / ritmo;
}

/** A música anunciada já acabou há mais do que a folga (e não veio outra). */
export function passouDoFim(t: unknown, now: number): boolean {
  const fim = fimPrevisto(t);
  return fim !== null && now > fim + FOLGA_DO_FIM_MS;
}

/**
 * O estado de um amigo, o mesmo nas duas plataformas: **a ouvir** (online, com uma
 * música que ainda não acabou), **online** (app aberta, em pausa ou parada) ou
 * **offline**. A validade é calculada com o relógio do servidor obtido na leitura inicial.
 */
export function estadoDaPresenca(p: SocialPresence | undefined, now: number) {
  const online = !!p?.online_until && Date.parse(p.online_until) > now;
  const track = online && p?.playing_until && Date.parse(p.playing_until) > now
    && !passouDoFim(p.currently_playing, now) ? p.currently_playing : null;
  return { online, track, lastSeenAt: p?.last_seen_at ?? null };
}

export function ultimaAtividade(iso: string | null | undefined, now = Date.now()): string {
  const at = Date.parse(iso ?? '');
  // Não sabermos quando foi não é uma informação sobre a pessoa. "Last seen
  // unknown" dizia mais sobre a nossa base de dados do que sobre o amigo.
  if (!Number.isFinite(at)) return 'Offline';
  const minutos = Math.floor(Math.max(0, now - at) / 60000);
  if (minutos < 1) return 'Last seen just now';
  if (minutos < 60) return `Last seen ${minutos} min ago`;
  const horas = Math.floor(minutos / 60);
  if (horas < 24) return `Last seen ${horas} h ago`;
  const dias = Math.floor(horas / 24);
  // Uma semana de distância ainda se lê melhor em dias; mais do que isso, a
  // data diz mais. O que não pode é a lista misturar "6 h ago" com
  // "05/09, 16:30" -- eram duas grelhas mentais na mesma coluna.
  if (dias < 7) return `Last seen ${dias} d ago`;
  return `Last seen ${new Date(at).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })}`;
}
