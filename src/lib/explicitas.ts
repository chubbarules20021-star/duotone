/**
 * "Allow explicit content" (1/12). Pedido de um utilizador pelo "Report a
 * problem"; o João escolheu a opção "trocar e saltar".
 *
 * Ligada de origem: a app fica como estava (prefere a explícita, ver
 * `lib/versoesClean.ts`). Desligada:
 *
 *  - onde se conhecem as duas versões, fica a clean: na pesquisa e na
 *    importação (os pares clean/explícita, ao contrário);
 *  - o Radio, o autoplay e as misturas saltam as explícitas que se sabem: as
 *    que o YouTube Music marca (`MUSIC_EXPLICIT_BADGE`) nas canções, nas
 *    páginas dos artistas e nos rádios, e as do lado explícito de um par;
 *  - a biblioteca e as playlists de quem ouve não se tocam.
 *
 * Só "where we can tell": uma música que nenhuma fonte marcou passa. A frase da
 * opção diz isso, para a opção não prometer o que não faz.
 *
 * Sem imports (é lida pelos leitores puros do YouTube Music e pelos testes):
 * a preferência chega aqui pela store (`state/explicitas.ts`), e as marcas pelos
 * leitores (`marcarExplicitas`). As marcas ficam só em memória: são do que se
 * leu nesta sessão, como os rádios já lidos (`radioJaLido`).
 */

let permitir = true;
const conhecidas = new Set<string>();
/** Marcas lembradas: passando disto saem as mais antigas. */
export const TETO_DE_MARCAS = 5000;

export function definirPermitirExplicitas(v: boolean): void {
  permitir = v;
}

export function explicitasPermitidas(): boolean {
  return permitir;
}

/** Os vídeos que uma fonte marcou como explícitos (ids de 11 caracteres). */
export function marcarExplicitas(ids: Iterable<string>): void {
  for (const id of ids) {
    if (!id) continue;
    conhecidas.delete(id);
    conhecidas.add(id);
  }
  while (conhecidas.size > TETO_DE_MARCAS) conhecidas.delete(conhecidas.values().next().value as string);
}

export function eExplicitaConhecida(id: string): boolean {
  return conhecidas.has(id);
}

/** A marca de explícita do YouTube Music nas medalhas de um item. */
export function temMarcaDeExplicita(medalhas: unknown): boolean {
  return JSON.stringify(medalhas ?? []).includes('MUSIC_EXPLICIT_BADGE');
}

const FORMA_DO_VIDEO = /^[\w-]{11}$/;

/**
 * Os vídeos que uma resposta do YouTube Music marca como explícitos: qualquer
 * item com a medalha (`badges`/`subtitleBadges`), seja canção de pesquisa,
 * linha de página de artista ou playlist, ou música de um rádio. Uma volta à
 * resposta; quem pede chama-a só com a opção desligada (`api/ytMusic.ts`).
 */
export function explicitasDaResposta(resposta: unknown): string[] {
  const fora = new Set<string>();
  (function andar(o: any, fundo: number) {
    if (!o || typeof o !== 'object' || fundo > 60) return;
    if (Array.isArray(o)) { for (const x of o) andar(x, fundo + 1); return; }
    if ((o.badges || o.subtitleBadges) && temMarcaDeExplicita([o.badges, o.subtitleBadges])) {
      const id = o.videoId ?? o.playlistItemData?.videoId ?? o.navigationEndpoint?.watchEndpoint?.videoId;
      if (typeof id === 'string' && FORMA_DO_VIDEO.test(id)) fora.add(id);
    }
    for (const k of Object.keys(o)) andar(o[k], fundo + 1);
  })(resposta, 0);
  return [...fora];
}

/**
 * Os pares no sentido da opção. Guardam-se como clean -> explícita; com a opção
 * desligada viram explícita -> clean, para a mesma troca pôr a clean no lugar.
 */
export function trocasNoSentido(
  trocas: Readonly<Record<string, string>>,
  permitidas: boolean,
): Readonly<Record<string, string>> {
  if (permitidas) return trocas;
  const aoContrario: Record<string, string> = {};
  for (const [limpa, explicita] of Object.entries(trocas)) {
    if (!(explicita in aoContrario)) aoContrario[explicita] = limpa;
  }
  return aoContrario;
}

/** Sem as explícitas que se sabem (as que sobram depois de trocadas pela clean). */
export function semAsMarcadas<T>(faixas: readonly T[], idDe: (f: T) => string, marcada: (id: string) => boolean = eExplicitaConhecida): T[] {
  return faixas.filter((f) => !marcada(idDe(f)));
}

/** Só para os testes. */
export function esquecerMarcas(): void {
  conhecidas.clear();
  permitir = true;
}
