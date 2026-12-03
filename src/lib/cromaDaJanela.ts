/**
 * O cromagrama de uma janela em JavaScript (29/11, o AutoMix no PC): a conta do
 * `CromaDaJanela` do DuotoneAudioModule.swift, para o PC adivinhar a tonalidade
 * com o mesmo `tomDoCroma` (ritmo.ts). FFT de 4096 amostras com a janela de Hann,
 * sem sobreposição -- 45 s são umas 480 FFTs --, e só os bins de 55 Hz a 2 kHz:
 * o que tem altura definida, sem o sopro dos pratos. Cada bin soma a magnitude
 * dele à classe da nota mais próxima; no fim, tudo a dividir pela maior.
 *
 * As escalas (a da janela, a do FFT do vDSP) não contam: o resultado é relativo.
 *
 * Sem imports de runtime para além do ritmo: corre em Node puro.
 */
import { energiasPorQuadro, type EnergiasDaJanela } from './ritmo';

export const TAMANHO_DA_FFT = 4096;
const NOTA_MAIS_GRAVE_HZ = 55;
const NOTA_MAIS_AGUDA_HZ = 2000;

/** A classe da nota (0 = dó, ..., 11 = si) de cada bin, ou -1 fora dos 55 Hz a 2 kHz. Igual ao Swift. */
export function classesDosBins(taxa: number, n = TAMANHO_DA_FFT): Int8Array {
  const classes = new Int8Array(n / 2);
  for (let k = 0; k < n / 2; k++) {
    const f = (k * taxa) / n;
    if (f < NOTA_MAIS_GRAVE_HZ || f > NOTA_MAIS_AGUDA_HZ) { classes[k] = -1; continue; }
    const nota = Math.round(69 + 12 * Math.log2(f / 440));
    classes[k] = ((nota % 12) + 12) % 12;
  }
  return classes;
}

type Fft = { n: number; cos: Float64Array; sin: Float64Array; ordem: Uint32Array };
const ffts = new Map<number, Fft>();

function preparar(n: number): Fft {
  const feito = ffts.get(n);
  if (feito) return feito;
  const bits = Math.round(Math.log2(n));
  const cos = new Float64Array(n / 2), sin = new Float64Array(n / 2), ordem = new Uint32Array(n);
  for (let i = 0; i < n / 2; i++) { cos[i] = Math.cos((2 * Math.PI * i) / n); sin[i] = -Math.sin((2 * Math.PI * i) / n); }
  for (let i = 0; i < n; i++) {
    let r = 0;
    for (let b = 0; b < bits; b++) r |= ((i >> b) & 1) << (bits - 1 - b);
    ordem[i] = r;
  }
  const novo = { n, cos, sin, ordem };
  ffts.set(n, novo);
  return novo;
}

/** A FFT de raiz 2, no sítio (`re` e `im` com `n` potência de 2). */
export function fft(re: Float64Array, im: Float64Array): void {
  const n = re.length;
  const { cos, sin, ordem } = preparar(n);
  for (let i = 0; i < n; i++) {
    const j = ordem[i];
    if (j > i) {
      const tr = re[i]; re[i] = re[j]; re[j] = tr;
      const ti = im[i]; im[i] = im[j]; im[j] = ti;
    }
  }
  for (let tamanho = 2; tamanho <= n; tamanho <<= 1) {
    const meio = tamanho >> 1, passo = n / tamanho;
    for (let i = 0; i < n; i += tamanho) {
      for (let k = 0; k < meio; k++) {
        const wr = cos[k * passo], wi = sin[k * passo];
        const a = i + k, b = a + meio;
        const xr = re[b] * wr - im[b] * wi, xi = re[b] * wi + im[b] * wr;
        re[b] = re[a] - xr; im[b] = im[a] - xi;
        re[a] += xr; im[a] += xi;
      }
    }
  }
}

/** As 12 notas (dó, dó#, ..., si) de amostras mono, de 0 a 1 (a maior a 1). Zeros sem som. */
export function cromaDasAmostras(mono: ArrayLike<number>, taxa: number): number[] {
  const n = TAMANHO_DA_FFT;
  const classes = classesDosBins(taxa, n);
  const janela = new Float64Array(n);
  for (let i = 0; i < n; i++) janela[i] = 0.5 * (1 - Math.cos((2 * Math.PI * i) / n));
  const somas = new Array<number>(12).fill(0);
  const re = new Float64Array(n), im = new Float64Array(n);
  // Só blocos inteiros, como no Swift: o que sobra no fim não conta.
  for (let inicio = 0; inicio + n <= mono.length; inicio += n) {
    for (let i = 0; i < n; i++) { re[i] = mono[inicio + i] * janela[i]; im[i] = 0; }
    fft(re, im);
    for (let k = 1; k < n / 2; k++) {
      const c = classes[k];
      if (c >= 0) somas[c] += Math.hypot(re[k], im[k]);
    }
  }
  const maior = Math.max(...somas);
  return maior > 0 ? somas.map((s) => s / maior) : somas;
}

/** O que o `analisarRitmoComAgudos` do Swift dá, de amostras mono: as três bandas e as notas. */
export function energiasComCroma(mono: ArrayLike<number>, taxa: number, inicioS = 0): EnergiasDaJanela {
  return { ...energiasPorQuadro(mono, taxa, inicioS), croma: cromaDasAmostras(mono, taxa) };
}
