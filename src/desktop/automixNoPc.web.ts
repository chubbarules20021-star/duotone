/**
 * O AutoMix no PC (2/12, acabado a partir do de 29/11): o que precisa do browser.
 * As contas puras estão em `lib/automixNoPc.ts` e `lib/cromaDaJanela.ts`.
 *
 * - **O ritmo** (`lerJanelasNoPc`): o ficheiro inteiro que a casca tem em disco
 *   (`/audio/<id>`, do mesmo servidor que a página, sem CORS), descodificado pelo
 *   Web Audio (`decodeAudioData`, fora da thread da página) à taxa do Opus, e as
 *   mesmas duas janelas do Swift: os primeiros 40 s e os últimos 45 s, em mono
 *   (a média dos canais). As energias e as notas são as do `analisarRitmoComAgudos`
 *   (`energiasComCroma`). As notas (~1000 FFTs) fazem-se aos bocados, a ceder a
 *   vez entre bocados por um `MessageChannel` (os temporizadores de uma janela
 *   escondida andam ao segundo): a página não encrava por isto.
 * - **As curvas** (`agendarCurvas`): o volume e os dez cortes de uma voz, no
 *   relógio do áudio (`setValueCurveAtTime`). Correm na thread do áudio, à
 *   amostra, e o mesmo com a janela escondida.
 */
import { classesDosBins, energiasComCroma, fft, TAMANHO_DA_FFT } from '../lib/cromaDaJanela';
import { energiasPorQuadro, type EnergiasDaJanela } from '../lib/ritmo';
import type { LeitorDasJanelas } from '../lib/ritmoGuardado';
import type { CurvasDeUmaVoz } from '../lib/automixNoPc';

/**
 * As duas janelas do Swift (`JANELA_DO_INICIO_S` e `JANELA_DO_FIM_S` do
 * `ritmoGuardado`, que o teste confirma iguais): aqui à parte, para isto correr
 * em Node sem o módulo nativo que o `ritmoGuardado` importa.
 */
export const JANELA_DO_INICIO_S = 40;
export const JANELA_DO_FIM_S = 45;
/** A taxa do Opus (o formato que o PC pede): os quadros de 512 amostras do Swift. */
export const TAXA_DA_ANALISE = 48000;
/** Uma janela com menos do que isto não tem ritmo que se leia (o `ritmoDaJanela` pede 8 s). */
const MINIMO_S = 8;
/** Quantas FFTs entre duas cedências da vez (~5 ms cada bocado). */
const FFTS_POR_BOCADO = 16;

/** Cede a vez à página. Um `MessageChannel`, que não é travado como os temporizadores. */
function cederAVez(): Promise<void> {
  return new Promise((resolver) => {
    const canal = new MessageChannel();
    canal.port1.onmessage = () => { canal.port1.close(); resolver(); };
    canal.port2.postMessage(0);
  });
}

/** O `cromaDasAmostras` aos bocados: o mesmo resultado, sem prender a página. */
async function cromaAosBocados(mono: Float32Array, taxa: number): Promise<number[]> {
  const n = TAMANHO_DA_FFT;
  const classes = classesDosBins(taxa, n);
  const janela = new Float64Array(n);
  for (let i = 0; i < n; i++) janela[i] = 0.5 * (1 - Math.cos((2 * Math.PI * i) / n));
  const somas = new Array<number>(12).fill(0);
  const re = new Float64Array(n), im = new Float64Array(n);
  let feitas = 0;
  for (let inicio = 0; inicio + n <= mono.length; inicio += n) {
    for (let i = 0; i < n; i++) { re[i] = mono[inicio + i] * janela[i]; im[i] = 0; }
    fft(re, im);
    for (let k = 1; k < n / 2; k++) {
      const c = classes[k];
      if (c >= 0) somas[c] += Math.hypot(re[k], im[k]);
    }
    if (++feitas % FFTS_POR_BOCADO === 0) await cederAVez();
  }
  const maior = Math.max(...somas);
  return maior > 0 ? somas.map((s) => s / maior) : somas;
}

/** A média dos canais de um troço do ficheiro (as amostras de `de` a `ate`). */
function monoDoTroco(audio: AudioBuffer, de: number, ate: number): Float32Array {
  const mono = new Float32Array(Math.max(0, ate - de));
  const canais = audio.numberOfChannels;
  for (let c = 0; c < canais; c++) {
    const dados = audio.getChannelData(c);
    for (let i = 0; i < mono.length; i++) mono[i] += dados[de + i];
  }
  if (canais > 1) for (let i = 0; i < mono.length; i++) mono[i] /= canais;
  return mono;
}

/** As energias e as notas de um troço: as do `energiasComCroma`, com as notas aos bocados. */
async function energiasDoTroco(mono: Float32Array, taxa: number, inicioS: number): Promise<EnergiasDaJanela> {
  // Curto, de uma vez (é o que o teste compara com o Swift); comprido, aos bocados.
  if (mono.length <= TAMANHO_DA_FFT * FFTS_POR_BOCADO) return energiasComCroma(mono, taxa, inicioS);
  const energias = energiasPorQuadro(mono, taxa, inicioS);
  await cederAVez();
  return { ...energias, croma: await cromaAosBocados(mono, taxa) };
}

/**
 * As duas janelas de uma faixa (o leitor do `ritmoGuardado`, no PC): o início para
 * quando ela entra, o fim para quando ela sai. Sem ficheiro inteiro, nada.
 */
export const lerJanelasNoPc: LeitorDasJanelas = async (_id, uri) => {
  const resposta = await fetch(uri);
  if (!resposta.ok) throw new Error(`audio ${resposta.status}`);
  const bytes = await resposta.arrayBuffer();
  const audio = await new OfflineAudioContext(1, 1, TAXA_DA_ANALISE).decodeAudioData(bytes);
  const taxa = audio.sampleRate;
  const total = audio.length;
  const minimo = Math.round(MINIMO_S * taxa);
  const fimDoInicio = Math.min(total, Math.round(JANELA_DO_INICIO_S * taxa));
  const inicioDoFim = Math.max(0, total - Math.round(JANELA_DO_FIM_S * taxa));
  const inicio = fimDoInicio >= minimo ? await energiasDoTroco(monoDoTroco(audio, 0, fimDoInicio), taxa, 0) : null;
  const fim = total - inicioDoFim >= minimo
    ? await energiasDoTroco(monoDoTroco(audio, inicioDoFim, total), taxa, inicioDoFim / taxa)
    : null;
  return { inicio, fim };
};

/**
 * O volume e os dez cortes de uma voz no relógio do áudio, de `quando` (tempo do
 * `AudioContext`) durante `segundos`. Antes cancela o que lá estava agendado.
 */
export function agendarCurvas(
  voz: { fader: GainNode; cortes: BiquadFilterNode[] },
  curvas: CurvasDeUmaVoz,
  quando: number,
  segundos: number,
): void {
  const dur = Math.max(0.02, segundos);
  voz.fader.gain.cancelScheduledValues(quando);
  voz.fader.gain.setValueCurveAtTime(curvas.volume, quando, dur);
  voz.cortes.forEach((corte, b) => {
    corte.gain.cancelScheduledValues(quando);
    corte.gain.setValueCurveAtTime(curvas.cortes[b]!, quando, dur);
  });
}

/** Os cortes de uma voz a zero, já, sem nada agendado (fora de uma passagem). */
export function zerarCortes(ctx: BaseAudioContext, cortes: BiquadFilterNode[]): void {
  const t = ctx.currentTime;
  for (const corte of cortes) {
    corte.gain.cancelScheduledValues(t);
    corte.gain.setValueAtTime(0, t);
  }
}
