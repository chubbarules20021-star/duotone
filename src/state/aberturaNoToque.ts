import type { Track } from '../types';

/**
 * Abrir o leitor do iPhone no próprio toque (30/11, a proposta da
 * `docs/abertura-do-leitor-maquete.html`, aprovada pelo João).
 *
 * Nos vídeos de 30/11 o leitor só começava a abrir ~470 ms depois de o dedo
 * largar: o `playTrack` punha a música nova e o `expanded` no mesmo `set`, e as
 * molas arrancavam no efeito do `PlayerRoot`, o último a correr depois dos
 * efeitos dos filhos todos (o motor, a capa 3D, a cor...). Agora o `playTrack`
 * chama isto ANTES de qualquer espera, e o `PlayerRoot` desenha a música tocada
 * como prévia e arranca as molas assim que ela está no ecrã.
 *
 * A música nova só entra na store quando a folha assenta (1/12, as medições da
 * 7.6.0: com ela a entrar aos ~110 ms, a thread que desenha encravava ~300 ms a
 * partir dos ~250 ms, com a folha quase no sítio, e a mola saltava no fim). O
 * `playTrack` espera por `esperarQueAssente`, que o `PlayerRoot` liberta com
 * `avisarQueAssentou`; um prazo garante que a música nunca fica presa à espera.
 *
 * Um registo e não um import: o `PlayerRoot` é um componente, e a store não o
 * conhece. Sem ninguém registado (o PC, ou antes de o leitor montar), não faz
 * nada e devolve falso. Sem imports de valores: a store e os testes carregam-no.
 */
type AbrirNoToque = (faixa: Track) => boolean;

let quem: AbrirNoToque | null = null;

/**
 * O máximo que o `playTrack` espera pela folha, contado do toque. Ela assenta
 * aos ~450 ms (a prévia a chegar ao ecrã e ~320 ms de mola); isto só vale quando
 * o leitor não avisa (desmontou, ou a prévia nunca chegou).
 */
export const PRAZO_DA_ABERTURA_MS = 900;

let espera: { promessa: Promise<void>; libertar: () => void } | null = null;

function novaEspera(): void {
  // O toque anterior deixa de esperar: o `playTrack` dele já perdeu para este.
  espera?.libertar();
  let resolver: () => void = () => {};
  const promessa = new Promise<void>((r) => { resolver = r; });
  const prazo = setTimeout(() => resolver(), PRAZO_DA_ABERTURA_MS);
  espera = { promessa, libertar: () => { clearTimeout(prazo); resolver(); } };
}

/** O `PlayerRoot` regista-se ao montar; devolve quem o desregista. */
export function registarAberturaNoToque(fn: AbrirNoToque): () => void {
  quem = fn;
  return () => { if (quem === fn) quem = null; };
}

/**
 * Pede ao leitor que abra já, com esta música à vista. Devolve se abriu: com
 * falso, abre como sempre (no `set` da música nova). Nunca atira.
 */
export function abrirNoToque(faixa: Track): boolean {
  try {
    const abriu = quem ? quem(faixa) : false;
    if (abriu) novaEspera();
    return abriu;
  } catch {
    return false;
  }
}

/** O `PlayerRoot`: a folha assentou à vista (ou desistiu de abrir). */
export function avisarQueAssentou(): void {
  const e = espera;
  espera = null;
  e?.libertar();
}

/**
 * O `playTrack` espera por isto antes de pôr a música nova na store. Sem
 * abertura no toque em curso, resolve já.
 */
export function esperarQueAssente(): Promise<void> {
  return espera?.promessa ?? Promise.resolve();
}
