/**
 * O cromagrama em JavaScript (29/11, o AutoMix no PC) -- src/lib/cromaDaJanela.ts.
 *
 * node --experimental-strip-types --import ./scripts/registar-resolver.mjs scripts/test-croma-da-janela.ts
 *
 * A mesma conta do `CromaDaJanela` do Swift: sinais com notas conhecidas têm de
 * dar essas notas, e a tonalidade (o `tomDoCroma` de sempre) tem de as reconhecer.
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { classesDosBins, cromaDasAmostras, energiasComCroma, fft, TAMANHO_DA_FFT } from '../src/lib/cromaDaJanela.ts';
import { energiasPorQuadro, nomeDoTom, ritmoDaJanela, tomDoCroma } from '../src/lib/ritmo.ts';

let falhas = 0;
function caso(nome: string, f: () => void) {
  try { f(); console.log(`  ok - ${nome}`); } catch (e) { falhas++; console.log(`  FALHOU - ${nome}: ${(e as Error).message}`); }
}

const TAXA = 44100;
const NOTAS = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
const hz = (midi: number) => 440 * Math.pow(2, (midi - 69) / 12);

/** Uma soma de senos (com harmónicos fracos), `segundos` a 44,1 kHz. */
function acorde(midis: number[], segundos: number): Float32Array {
  const s = new Float32Array(Math.round(segundos * TAXA));
  for (const m of midis) {
    const f = hz(m);
    for (let i = 0; i < s.length; i++) {
      const t = i / TAXA;
      s[i] += 0.2 * Math.sin(2 * Math.PI * f * t) + 0.05 * Math.sin(2 * Math.PI * 2 * f * t);
    }
  }
  return s;
}

const maior = (c: number[]) => c.indexOf(Math.max(...c));

console.log('\no cromagrama (o do Swift, em JavaScript)');
caso('a FFT: um seno num bin inteiro dá o pico nesse bin, e o resto quase nada', () => {
  const n = 64;
  const re = new Float64Array(n), im = new Float64Array(n);
  for (let i = 0; i < n; i++) re[i] = Math.cos((2 * Math.PI * 5 * i) / n);
  fft(re, im);
  const mag = Array.from(re, (r, k) => Math.hypot(r, im[k]));
  assert.ok(Math.abs(mag[5] - n / 2) < 1e-9, `bin 5 = ${mag[5]}`);
  assert.ok(Math.abs(mag[n - 5] - n / 2) < 1e-9);
  for (let k = 0; k < n; k++) if (k !== 5 && k !== n - 5) assert.ok(mag[k] < 1e-9, `bin ${k} = ${mag[k]}`);
});
caso('as classes dos bins: só de 55 Hz a 2 kHz, e o lá dos 440 Hz é a classe 9', () => {
  const c = classesDosBins(TAXA);
  assert.equal(c.length, TAMANHO_DA_FFT / 2);
  assert.equal(c[0], -1, 'o DC não conta');
  const bin = (f: number) => Math.round((f * TAMANHO_DA_FFT) / TAXA);
  assert.equal(c[bin(440)], 9);
  assert.equal(c[bin(261.63)], 0, 'o dó');
  assert.equal(c[bin(40)], -1, 'abaixo dos 55 Hz');
  assert.equal(c[bin(3000)], -1, 'acima dos 2 kHz');
});
caso('um lá puro: a nota mais forte é o lá, a 1', () => {
  const croma = cromaDasAmostras(acorde([69], 3), TAXA);
  assert.equal(croma.length, 12);
  assert.equal(NOTAS[maior(croma)], 'A');
  assert.equal(Math.max(...croma), 1);
});
caso('o acorde de dó maior dá dó, mi e sol, e a tonalidade é dó maior (8B)', () => {
  const croma = cromaDasAmostras(acorde([60, 64, 67, 48], 6), TAXA);
  const tres = croma.map((v, i) => [v, i] as const).sort((a, b) => b[0] - a[0]).slice(0, 3).map(([, i]) => NOTAS[i]).sort();
  assert.deepEqual(tres, ['C', 'E', 'G']);
  const tom = tomDoCroma(croma);
  assert.ok(tom, 'há tonalidade');
  assert.equal(tom!.tonica, 0);
  assert.equal(tom!.menor, false);
  assert.equal(nomeDoTom(tom!), '8B');
});
caso('lá menor (lá, dó, mi) dá a menor', () => {
  const tom = tomDoCroma(cromaDasAmostras(acorde([57, 60, 64, 45], 6), TAXA));
  assert.ok(tom);
  assert.equal(tom!.tonica, 9);
  assert.equal(tom!.menor, true);
});
caso('silêncio: as doze a zero, e sem tonalidade', () => {
  const croma = cromaDasAmostras(new Float32Array(TAXA * 2), TAXA);
  assert.deepEqual(croma, new Array(12).fill(0));
  assert.equal(tomDoCroma(croma), null);
});
caso('só blocos inteiros, como no Swift: menos de 4096 amostras não dão nada', () => {
  assert.deepEqual(cromaDasAmostras(acorde([69], (TAMANHO_DA_FFT - 1) / TAXA), TAXA), new Array(12).fill(0));
});

console.log('\nas energias com as notas (o formato do analisarRitmoComAgudos)');
caso('as três bandas são as do energiasPorQuadro, e as notas vêm junto', () => {
  const s = acorde([60, 64, 67], 2);
  const e = energiasComCroma(s, TAXA, 12.5);
  const sem = energiasPorQuadro(s, TAXA, 12.5);
  assert.deepEqual(e.graves, sem.graves);
  assert.deepEqual(e.total, sem.total);
  assert.deepEqual(e.agudos, sem.agudos);
  assert.equal(e.inicioS, 12.5);
  assert.equal(e.croma?.length, 12);
});
caso('uma batida com um acorde por cima: o ritmo e a tonalidade da janela', () => {
  const bpm = 120, segundos = 30;
  const s = acorde([62, 66, 69, 50], segundos); // ré maior
  const periodo = 60 / bpm;
  for (let b = 0; b * periodo < segundos; b++) {
    const i0 = Math.round(b * periodo * TAXA);
    for (let i = 0; i < 0.08 * TAXA && i0 + i < s.length; i++) {
      const t = i / TAXA;
      s[i0 + i] += 0.9 * Math.sin(2 * Math.PI * 55 * t) * Math.exp(-t * 30);
    }
  }
  const r = ritmoDaJanela(energiasComCroma(s, TAXA, 0), 'inicio');
  assert.ok(r, 'há ritmo');
  assert.ok(Math.abs(r!.bpm - bpm) < 1.5, `bpm ${r!.bpm}`);
  assert.ok(r!.tom, 'há tom');
  assert.equal(r!.tom!.tonica, 2, `tónica ${r!.tom!.tonica}`);
  assert.equal(r!.tom!.menor, false);
});

console.log('\nas mesmas constantes do Swift');
caso('4096 amostras, Hann, de 55 Hz a 2 kHz, a somar a magnitude', () => {
  const swift = readFileSync('modules/duotone-audio/ios/DuotoneAudioModule.swift', 'utf8');
  assert.match(swift, /private static let tamanho = 4096/);
  assert.match(swift, /guard f >= 55, f <= 2000 else \{ return -1 \}/);
  assert.match(swift, /let nota = Int\(\(69 \+ 12 \* log2\(f \/ 440\)\)\.rounded\(\)\)/);
  assert.match(swift, /somas\[classe\] \+= Double\(magnitudes\[k\]\)\.squareRoot\(\)/);
  assert.equal(TAMANHO_DA_FFT, 4096);
});

if (falhas) { console.log(`\n${falhas} caso(s) falharam.`); process.exit(1); }
console.log('\nO cromagrama em JavaScript: todos os casos passaram.');
