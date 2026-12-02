/**
 * O início e o fim de uma música, escolhidos à mão (1/12/2026).
 *
 * O pedido veio de quem usa a app todos os dias, pelo João: uma música com uma
 * intro longa começa sempre aos 0:30, e uma com um fim comprido acaba onde se
 * escolheu. Guardado na conta, para valer no iPhone e no PC.
 *
 * ## Onde vive
 *
 * Na mesma memória dos ajustes de cada música (a velocidade e o EQ,
 * `lib/equalizer.ts`), com uma chave à parte: `corte:youtube:<id>`. A mesma
 * fusão por data, a mesma fila offline, o mesmo Realtime, a mesma tabela
 * (`supabase/inicio-e-fim.sql`): nenhum pedido novo a correr sozinho. À parte
 * do EQ porque o EQ é de cada plataforma e a intro de uma música não é.
 *
 * A chave é a da faixa que TOCA (`chaveDaFaixa` da `current`), ou seja, o vídeo
 * exato: uma cópia aprendida ou uma substituta é outro vídeo, com outra intro,
 * e não herda um 0:30 que lá cairia noutro sítio.
 *
 * ## O que faz
 *
 *  - **O início**: a música arranca nele sempre que começa do zero (tocar,
 *    a seguinte, o "anterior" que recomeça, o repeat de uma). Uma posição
 *    pedida (o "Continue here", a sessão restaurada, a Jam) ganha-lhe.
 *  - **O fim**: chegada lá, a música acaba como no fim do ficheiro: a fila
 *    avança, o repeat repete, o crossfade acaba ali.
 *  - **Na Jam e a seguir um amigo não vale**: a sala ouve a mesma música do
 *    mesmo sítio, e um fim só deste aparelho tirava-o de sincronia.
 *  - **O AutoMix passa ao crossfade** quando uma das duas tem corte: o plano
 *    dele lê o ritmo do princípio e do fim do ficheiro, e com um corte esses já
 *    não são os que se ouvem.
 *
 * Funções puras e sem imports: `scripts/test-corte-da-faixa.ts` corre em Node.
 */

export const PREFIXO_DO_CORTE = 'corte:';
/** O mínimo que fica entre o início e o fim. Um corte de três segundos não é uma música. */
export const ESPACO_MINIMO_S = 5;
/** Abaixo disto começa-se do início: o resto da app não salta menos de 1,5 s (`retomaDoHandoff`). */
export const INICIO_MINIMO_S = 1.5;
/** Um fim a menos de meio segundo do fim do ficheiro não corta nada. */
export const FOLGA_DO_FIM_S = 0.5;
/** As leituras da posição chegam aos saltos: chega-se ao fim um nada antes. */
export const TOLERANCIA_DO_FIM_S = 0.05;
/** Perto do fim marcado o motor lê a posição mais vezes, para não o passar. */
export const ANTECEDENCIA_DO_FIM_S = 8;

export type Corte = { inicioS: number; fimS: number | null };

/** O que a memória guarda (ms, como as outras posições da app). */
export type LinhaDoCorte = { inicioMs?: number | null; fimMs?: number | null };

const finito = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);

export function chaveDoCorte(faixa: { source: string; sourceId: string }): string {
  return `${PREFIXO_DO_CORTE}${faixa.source}:${faixa.sourceId}`;
}

export function eChaveDoCorte(chave: string): boolean {
  return chave.startsWith(PREFIXO_DO_CORTE);
}

/**
 * O corte que vale, a partir do que está guardado. `null` quando não há nada
 * a fazer: sem linha, sem início nem fim, ou um corte que não cabe na música
 * (um início depois do fim dela, um intervalo mais curto do que o mínimo).
 * Nesses casos a música toca inteira, que é sempre o lado seguro.
 */
export function corteDaLinha(linha: LinhaDoCorte | null | undefined, duracaoS?: number | null): Corte | null {
  if (!linha) return null;
  const d = finito(duracaoS) && duracaoS > 0 ? duracaoS : null;
  let inicio = finito(linha.inicioMs) && linha.inicioMs > 0 ? linha.inicioMs / 1000 : 0;
  if (inicio < INICIO_MINIMO_S) inicio = 0;
  let fim = finito(linha.fimMs) && linha.fimMs > 0 ? linha.fimMs / 1000 : null;
  if (fim != null && d != null && fim >= d - FOLGA_DO_FIM_S) fim = null;
  if (d != null && inicio > 0 && inicio > d - ESPACO_MINIMO_S) return null;
  if (fim != null && fim - inicio < ESPACO_MINIMO_S) return null;
  if (inicio === 0 && fim == null) return null;
  return { inicioS: inicio, fimS: fim };
}

/** Onde a música arranca e recomeça, em ms (0 sem corte). */
export function inicioEmMs(corte: Corte | null | undefined): number {
  return corte ? Math.round(corte.inicioS * 1000) : 0;
}

/**
 * O fim que o crossfade e o ritmo da posição usam: o mais cedo entre onde a
 * música acaba (a análise da cauda) e o fim marcado.
 */
export function fimComCorte(fimMusicalS: number | null | undefined, corte: Corte | null | undefined): number | null {
  const marcado = corte?.fimS ?? null;
  const musical = finito(fimMusicalS) && fimMusicalS > 0 ? fimMusicalS : null;
  if (marcado == null) return musical;
  if (musical == null) return marcado;
  return Math.min(marcado, musical);
}

/** A posição chegou ao fim marcado. */
export function chegouAoFim(posicaoS: number, corte: Corte | null | undefined): boolean {
  return !!corte && corte.fimS != null && finito(posicaoS) && posicaoS >= corte.fimS - TOLERANCIA_DO_FIM_S;
}

/** Falta pouco para o fim marcado: vale a pena ler a posição mais vezes. */
export function pertoDoFim(posicaoS: number | null | undefined, corte: Corte | null | undefined): boolean {
  if (!corte || corte.fimS == null || !finito(posicaoS)) return false;
  return corte.fimS - posicaoS <= ANTECEDENCIA_DO_FIM_S;
}

/**
 * Quanto da música conta para a escuta (metade, ou quatro minutos): o que fica
 * entre o início e o fim. Sem isto uma música de 3:00 com o fim aos 1:20 nunca
 * chegava a metade e nunca contava.
 */
export function duracaoQueConta(duracaoMs: number | null | undefined, corte: Corte | null | undefined): number | null {
  if (!finito(duracaoMs) || duracaoMs <= 0) return null;
  if (!corte) return duracaoMs;
  const fimMs = corte.fimS != null ? Math.min(corte.fimS * 1000, duracaoMs) : duracaoMs;
  return Math.max(ESPACO_MINIMO_S * 1000, fimMs - corte.inicioS * 1000);
}

/** O início que a barra deixa escolher: dentro da música e antes do fim. */
export function limitarInicio(inicioS: number, fimS: number | null, duracaoS: number): number {
  const teto = (fimS ?? duracaoS) - ESPACO_MINIMO_S;
  const s = Math.round(Math.max(0, Math.min(inicioS, teto)));
  return s < INICIO_MINIMO_S ? 0 : s;
}

/**
 * O fim que a barra deixa escolher: depois do início e até ao fim da música.
 * Encostado ao fim é o fim da música exato (sem corte), e não o segundo inteiro
 * antes dele, que cortava sete décimas a quem só queria repor.
 */
export function limitarFim(fimS: number, inicioS: number, duracaoS: number): number {
  const chao = inicioS + ESPACO_MINIMO_S;
  if (fimS >= duracaoS - FOLGA_DO_FIM_S) return Math.max(chao, duracaoS);
  return Math.round(Math.max(chao, Math.min(fimS, duracaoS)));
}

/**
 * A linha que se guarda. "Sem corte" também se guarda (início 0, sem fim): a
 * reposição tem de chegar ao outro aparelho, como a velocidade reposta a 1x.
 */
export function linhaParaGuardar(
  inicioS: number, fimS: number | null, duracaoS: number | null, agora: number,
): { rate: null; ganhos: null; inicioMs: number; fimMs: number | null; visto: number } {
  const d = finito(duracaoS) && duracaoS > 0 ? duracaoS : null;
  const inicio = finito(inicioS) && inicioS >= INICIO_MINIMO_S ? Math.round(inicioS) : 0;
  let fim = finito(fimS) && fimS > 0 ? Math.round(fimS) : null;
  if (fim != null && d != null && fim >= d - FOLGA_DO_FIM_S) fim = null;
  if (fim != null && fim - inicio < ESPACO_MINIMO_S) fim = null;
  return { rate: null, ganhos: null, inicioMs: inicio * 1000, fimMs: fim == null ? null : fim * 1000, visto: agora };
}

/** "1:05": minutos e segundos, como a barra do leitor. */
export function relogioDoCorte(segundos: number): string {
  const s = Math.max(0, Math.round(segundos));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

/** A linha por baixo do título da folha: o que a música faz agora. */
export function resumoDoCorte(corte: Corte | null | undefined): string {
  if (!corte) return 'Plays from start to end';
  if (corte.fimS == null) return `Starts at ${relogioDoCorte(corte.inicioS)}`;
  if (corte.inicioS === 0) return `Ends at ${relogioDoCorte(corte.fimS)}`;
  return `Plays ${relogioDoCorte(corte.inicioS)} to ${relogioDoCorte(corte.fimS)}`;
}
