/**
 * O AutoMix no PC (29/11, pedido do João: "agora já podes usar o automix no PC!"):
 * as contas puras do motor só de áudio do Tauri (`desktop/motorDeAudio.web.tsx`).
 *
 * O plano é o do iPhone (`planoDoAutomix`, lib/automix.ts), com o ritmo lido do
 * ficheiro que a casca tem em disco (`desktop/automixNoPc.web.ts`). O que muda é
 * quem o executa: no iPhone o Swift agenda a entrada e o JavaScript aplica a
 * curva a cada tique; no PC a curva inteira vai de uma vez para o relógio do Web
 * Audio (`setValueCurveAtTime`), que a corre na thread do áudio, à amostra, e o
 * mesmo com a janela escondida.
 *
 * - **As curvas** (`curvasDoAutomix`): o volume e os dez cortes do EQ de cada voz,
 *   amostrados de 10 em 10 ms, nos mesmos dez filtros e com o mesmo peso por banda
 *   do iPhone (`ganhosComPassagem`). Cada voz tem os seus dez filtros, por baixo
 *   do EQ da pessoa, que fica igual para as duas.
 * - **A entrada** (`arranqueDaEntrada`, `acertoDaEntrada`): um `<audio>` não começa
 *   na amostra certa (o `play()` demora o que demora). Por isso a que entra arranca
 *   até 1 s ANTES, calada (o fader a 0), e acerta a fase contra a que sai: as duas
 *   são `<audio>` do mesmo grafo, por isso o atraso até à saída é o mesmo e a
 *   diferença dos `currentTime` é o desencontro que se ouve. Calada pode saltar e
 *   correr; à vista só se puxa com a velocidade, no máximo 2 %, e só no início.
 *
 * Sem DOM nem React Native: corre em Node (scripts/test-automix-no-pc.ts).
 */
import { estadoDaPassagem, ganhosComPassagem, preparacaoDaCurva, type PlanoDoAutomix } from './automix';

/** De quanto em quanto se amostra a curva, em segundos de música. */
export const PASSO_DAS_CURVAS_S = 0.01;
/** Quanto antes do instante marcado a que entra arranca, calada, para acertar a fase. */
export const AVANCO_CALADO_S = 1;
/** Abaixo disto (em s) a fase está certa: um vigésimo de uma colcheia a 120 BPM. */
export const TOLERANCIA_DA_FASE_S = 0.006;
/** Calada, um desencontro maior do que isto corrige-se de um salto. */
export const SALTO_CALADA_S = 0.08;
/** À vista, um desencontro maior do que isto já não se puxa: fica como está. */
export const DESISTIR_A_VISTA_S = 0.25;
/** Em quanto tempo se fecha o desencontro (a velocidade a mais ou a menos). */
const FECHAR_EM_S = 0.4;
/** O máximo que a velocidade se afasta da dela para acertar: calada, e à vista. */
export const PUXAO_CALADA = 0.06;
export const PUXAO_A_VISTA = 0.02;
/** Quanto tempo, depois do instante marcado, ainda se acerta a fase. */
export const ACERTO_ATE_S = 3;

const EQ_PLANO: readonly number[] = new Array(10).fill(0);

export type CurvasDeUmaVoz = { volume: Float32Array; cortes: Float32Array[] };
export type CurvasDoAutomix = {
  /** De onde a onde (em segundos de música desde o instante marcado). */
  deS: number;
  ateS: number;
  sai: CurvasDeUmaVoz;
  entra: CurvasDeUmaVoz;
};

/**
 * As curvas das duas vozes, de `deS` (segundos de música desde o instante marcado:
 * negativo é a preparação da que sai) até ao fim da passagem. Antes do instante
 * marcado a que entra está calada: ela arranca mais cedo, sem som, para acertar a
 * fase (`arranqueDaEntrada`), e o volume dela só abre no instante.
 */
export function curvasDoAutomix(plano: PlanoDoAutomix, deS: number): CurvasDoAutomix {
  const ateS = plano.duracaoS;
  const de = Math.min(Math.max(deS, -preparacaoDaCurva(plano.curva)), ateS - PASSO_DAS_CURVAS_S);
  const n = Math.max(2, Math.ceil((ateS - de) / PASSO_DAS_CURVAS_S) + 1);
  const voz = (): CurvasDeUmaVoz => ({ volume: new Float32Array(n), cortes: Array.from({ length: 10 }, () => new Float32Array(n)) });
  const sai = voz(), entra = voz();
  for (let i = 0; i < n; i++) {
    const t = de + ((ateS - de) * i) / (n - 1);
    const e = estadoDaPassagem(plano.curva, t);
    sai.volume[i] = e.volSai;
    entra.volume[i] = t < 0 ? 0 : e.volEntra;
    const gs = ganhosComPassagem(EQ_PLANO, e.gravesSai, e.mediosSai, e.agudosSai);
    const ge = ganhosComPassagem(EQ_PLANO, e.gravesEntra, e.mediosEntra, e.agudosEntra);
    for (let b = 0; b < 10; b++) { sai.cortes[b]![i] = gs[b]!; entra.cortes[b]![i] = ge[b]!; }
  }
  return { deS: de, ateS, sai, entra };
}

/**
 * Onde e quando a que entra arranca: até `AVANCO_CALADO_S` antes do instante
 * marcado (em segundos reais), no ponto dela que chega ao `entraEmS` nesse
 * instante. Uma que entra do 0 não tem avanço: arranca no instante.
 */
export function arranqueDaEntrada(plano: Pick<PlanoDoAutomix, 'entraEmS'>, taxaEntra: number): { avancoS: number; posicaoS: number } {
  const taxa = taxaEntra > 0 ? taxaEntra : 1;
  const avancoS = Math.max(0, Math.min(AVANCO_CALADO_S, plano.entraEmS / taxa));
  return { avancoS, posicaoS: Math.max(0, plano.entraEmS - avancoS * taxa) };
}

/** Onde a que entra devia ir, com a que sai em `posicaoSaiS` (cada uma no tempo dela). */
export function esperadaDaEntrada(plano: Pick<PlanoDoAutomix, 'entraEmS' | 'inicioS'>, posicaoSaiS: number, taxaSai: number, taxaEntra: number): number {
  return plano.entraEmS + ((posicaoSaiS - plano.inicioS) / (taxaSai > 0 ? taxaSai : 1)) * taxaEntra;
}

/**
 * O que fazer com um desencontro (`erroS`: positivo, a que entra vai adiantada).
 * `taxa` multiplica a velocidade dela; `saltar` pede um salto para a esperada (só
 * calada); `desistir`: à vista e longe demais, fica como está, sem puxões.
 */
export function acertoDaEntrada(erroS: number, calada: boolean): { saltar: boolean; taxa: number; certo: boolean; desistir: boolean } {
  const a = Math.abs(erroS);
  if (!Number.isFinite(erroS)) return { saltar: false, taxa: 1, certo: false, desistir: true };
  if (a < TOLERANCIA_DA_FASE_S) return { saltar: false, taxa: 1, certo: true, desistir: false };
  if (calada && a > SALTO_CALADA_S) return { saltar: true, taxa: 1, certo: false, desistir: false };
  if (!calada && a > DESISTIR_A_VISTA_S) return { saltar: false, taxa: 1, certo: false, desistir: true };
  const maximo = calada ? PUXAO_CALADA : PUXAO_A_VISTA;
  return { saltar: false, taxa: 1 + Math.max(-maximo, Math.min(maximo, -erroS / FECHAR_EM_S)), certo: false, desistir: false };
}

/**
 * A dobra da que sai (os `semitons` do plano, só na cauda e no suave): como no
 * iPhone, em três passos, a um quarto, a meio e a três quartos da passagem. No
 * PC podia ser contínua (o Chromium muda a velocidade sem cortes), mas os passos
 * deixam o primeiro quarto, onde a fase se acerta, sem mexer.
 */
export function taxaDaDobra(semitons: number, taxa: number, decorridoS: number, duracaoS: number): number {
  if (!semitons || !(duracaoS > 0)) return taxa;
  const passos = Math.max(0, Math.min(3, Math.floor((decorridoS / duracaoS) * 4)));
  return taxa * Math.pow(2, (semitons * passos) / 3 / 12);
}

/** Onde a velocidade vai a cada passo de uma rampa linear de `de` para `para`. */
export function passoDaRampa(de: number, para: number, decorridoMs: number, duracaoMs: number): number {
  if (!(duracaoMs > 0) || decorridoMs >= duracaoMs) return para;
  return de + ((para - de) * Math.max(0, decorridoMs)) / duracaoMs;
}
