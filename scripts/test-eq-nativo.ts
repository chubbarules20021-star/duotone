/**
 * O Swift do iOS nao se compila aqui. O que SE pode verificar e se a
 * matematica que la esta escrita produz a mesma curva que o PC ja usa.
 *
 * Porta-se `Coeficientes.peaking` e a recorrencia da forma direta II
 * transposta de `DuotoneEq.swift` para JS, linha a linha, e compara-se com o
 * `respostaDb` do lib/equalizer.ts -- que por sua vez ja esta validado digito
 * a digito contra o getFrequencyResponse do Chrome.
 *
 * Isto apanha o que mais provavelmente estaria errado e passaria despercebido:
 * um sinal trocado nos coeficientes ou na actualizacao do estado.
 */
import { readFileSync } from 'node:fs';
import {
  BANDAS, compensacaoDb, GANHO_MAXIMO, PERFIS, respostaDb, TIPOS, type TipoDeBanda,
} from '../src/lib/equalizer.ts';
import { limitarBloco, TETO_DB } from '../src/lib/limitador.ts';

const TAXA = 48000;
const Q = 1;

/** Porte de `Coeficientes.peaking` (DuotoneEq.swift), normalizado por a0. */
function peaking(f0: number, ganhoDb: number) {
  if (ganhoDb === 0) return { b0: 1, b1: 0, b2: 0, a1: 0, a2: 0 };
  const A = Math.pow(10, ganhoDb / 40);
  const w0 = (2 * Math.PI * f0) / TAXA;
  const alfa = Math.sin(w0) / (2 * Q);
  const cos0 = Math.cos(w0);
  const a0 = 1 + alfa / A;
  return {
    b0: (1 + alfa * A) / a0,
    b1: (-2 * cos0) / a0,
    b2: (1 - alfa * A) / a0,
    a1: (-2 * cos0) / a0,
    a2: (1 - alfa / A) / a0,
  };
}

/** Porte de `Coeficientes.shelf` (S=1), normalizado por a0. */
function shelf(f0: number, ganhoDb: number, alto: boolean) {
  if (ganhoDb === 0) return { b0: 1, b1: 0, b2: 0, a1: 0, a2: 0 };
  const A = Math.pow(10, ganhoDb / 40);
  const w0 = (2 * Math.PI * f0) / TAXA;
  const cos0 = Math.cos(w0);
  const alfa = (Math.sin(w0) / 2) * Math.SQRT2;
  const doisRaizAAlfa = 2 * Math.sqrt(A) * alfa;
  let b0: number, b1: number, b2: number, a0: number, a1: number, a2: number;
  if (alto) {
    b0 = A * (A + 1 + (A - 1) * cos0 + doisRaizAAlfa);
    b1 = -2 * A * (A - 1 + (A + 1) * cos0);
    b2 = A * (A + 1 + (A - 1) * cos0 - doisRaizAAlfa);
    a0 = A + 1 - (A - 1) * cos0 + doisRaizAAlfa;
    a1 = 2 * (A - 1 - (A + 1) * cos0);
    a2 = A + 1 - (A - 1) * cos0 - doisRaizAAlfa;
  } else {
    b0 = A * (A + 1 - (A - 1) * cos0 + doisRaizAAlfa);
    b1 = 2 * A * (A - 1 - (A + 1) * cos0);
    b2 = A * (A + 1 - (A - 1) * cos0 - doisRaizAAlfa);
    a0 = A + 1 + (A - 1) * cos0 + doisRaizAAlfa;
    a1 = -2 * (A - 1 + (A + 1) * cos0);
    a2 = A + 1 + (A - 1) * cos0 - doisRaizAAlfa;
  }
  return { b0: b0 / a0, b1: b1 / a0, b2: b2 / a0, a1: a1 / a0, a2: a2 / a0 };
}

function biquad(tipo: TipoDeBanda, f0: number, ganhoDb: number) {
  if (tipo === 'lowshelf') return shelf(f0, ganhoDb, false);
  if (tipo === 'highshelf') return shelf(f0, ganhoDb, true);
  return peaking(f0, ganhoDb);
}

/** A magnitude analitica de um biquad ja normalizado. */
function magnitudeDb(c: ReturnType<typeof biquad>, f: number) {
  const w = (2 * Math.PI * f) / TAXA;
  const c1 = Math.cos(w), s1 = Math.sin(w);
  const c2 = Math.cos(2 * w), s2 = Math.sin(2 * w);
  const nRe = c.b0 + c.b1 * c1 + c.b2 * c2;
  const nIm = -(c.b1 * s1 + c.b2 * s2);
  const dRe = 1 + c.a1 * c1 + c.a2 * c2;
  const dIm = -(c.a1 * s1 + c.a2 * s2);
  return 20 * Math.log10(Math.hypot(nRe, nIm) / Math.hypot(dRe, dIm));
}

/**
 * Porte da recorrencia de `filtrar`: forma direta II transposta.
 * Corre um seno e mede a amplitude a saida -- e assim que se apanha um sinal
 * trocado na actualizacao do estado, que a magnitude analitica nao apanharia.
 */
function ganhoMedidoDb(ganhos: number[], f: number, margem = 1) {
  const cs = BANDAS.map((hz, i) => biquad(TIPOS[i], hz, ganhos[i] ?? 0));
  const estados = cs.map(() => ({ s1: 0, s2: 0 }));
  const N = 48000; // um segundo: chega para o transiente assentar
  let soma = 0;
  let contadas = 0;
  for (let n = 0; n < N; n++) {
    let x = Math.sin((2 * Math.PI * f * n) / TAXA);
    for (let b = 0; b < cs.length; b++) {
      const c = cs[b], e = estados[b];
      const y = c.b0 * x + e.s1;
      e.s1 = c.b1 * x - c.a1 * y + e.s2;
      e.s2 = c.b2 * x - c.a2 * y;
      x = y;
    }
    x *= margem;
    // So a segunda metade: a primeira ainda tem o transiente dos filtros.
    if (n > N / 2) { soma += x * x; contadas++; }
  }
  // RMS e nao pico. O pico de um seno AMOSTRADO depende da fase: a 4 kHz com
  // 48 kHz sao 12 amostras por periodo, e a amostra mais alta pode ficar a
  // cos(15 graus) do topo -- 0,3 dB abaixo do valor real. Isso chegou a fazer
  // este teste acusar o filtro de um erro que era do proprio teste.
  const rms = Math.sqrt(soma / contadas);
  return 20 * Math.log10(rms * Math.SQRT2);
}

/** O limiter do Swift (`Puro/LimitadorDoEq.swift`, 2/12) pelo gemeo dele em JS
 * (`limitarBloco`; o CI compara os dois): canais ligados, teto de -1 dBFS. */
function limitar(frames: number[][], margem: number, taxa = TAXA) {
  const canais = [Float32Array.from(frames.map((f) => f[0])), Float32Array.from(frames.map((f) => f[1]))];
  limitarBloco(canais, frames.length, margem, taxa, { envelope: 1, segurar: 0 }, new Float32Array(4096));
  return frames.map((_, i) => [canais[0][i], canais[1][i]]);
}

let mau = 0;
const check = (rotulo: string, ok: boolean, extra = '') => {
  if (!ok) mau++;
  console.log(`  ${ok ? 'ok   ' : 'FALHA'} ${rotulo}${extra ? '  -> ' + extra : ''}`);
};

console.log('\nos coeficientes do Swift dao a curva do PC');
for (const p of PERFIS) {
  for (const f of [40, 60, 100, 250, 1000, 4000, 12000]) {
    const doSwift = BANDAS.reduce((soma, hz, i) => soma + magnitudeDb(biquad(TIPOS[i], hz, p.ganhos[i]), f), 0);
    const doPc = respostaDb(p.ganhos, f);
    if (Math.abs(doSwift - doPc) > 0.01) {
      check(`${p.nome} @ ${f} Hz`, false, `swift ${doSwift.toFixed(3)} vs pc ${doPc.toFixed(3)}`);
    }
  }
  check(`${p.nome}: a curva bate certo em todas as frequencias`, true);
}

console.log('\na recorrencia (forma direta II transposta) esta certa');
// Se um sinal estivesse trocado na actualizacao do estado, a curva analitica
// continuaria certa mas o filtro a correr dava outra coisa.
for (const p of PERFIS.filter((x) => x.id !== 'flat')) {
  for (const f of [60, 250, 1000, 4000]) {
    const medido = ganhoMedidoDb(p.ganhos, f);
    const previsto = respostaDb(p.ganhos, f);
    const ok = Math.abs(medido - previsto) < 0.2;
    if (!ok) check(`${p.nome} @ ${f} Hz`, false, `medido ${medido.toFixed(2)} vs previsto ${previsto.toFixed(2)}`);
  }
  check(`${p.nome}: o filtro a correr da o que a curva promete`, true);
}

console.log('\no bass boost e aditivo, sem baixar o master');
const bass = PERFIS.find((p) => p.id === 'bass')!.ganhos;
// A margem vem da BIBLIOTECA e nao escrita a mao aqui. Escrita a mao, este
// teste continuava a passar depois de a regra mudar -- e a mentir. Foi o que
// aconteceu quando a compensacao passou do pico para o ganho a programa.
const margem = Math.pow(10, compensacaoDb(bass) / 20);
const semMargem = ganhoMedidoDb(bass, 60, 1);
const comMargem = ganhoMedidoDb(bass, 60, margem);
check('os graves sobem quase 5 dB', semMargem > 4.5, semMargem.toFixed(2));
check('a margem e unidade e nao rouba esse reforco',
  margem === 1 && Math.abs(comMargem - semMargem) < 0.01, comMargem.toFixed(2));
check('os medios continuam no volume original',
  Math.abs(ganhoMedidoDb(bass, 1000, margem)) < 0.1,
  ganhoMedidoDb(bass, 1000, margem).toFixed(2));

console.log('\no limiter protege picos sem mexer no Flat');
const teto = Math.pow(10, TETO_DB / 20);
const limitado = limitar([[1.4, -0.7], [0.4, -0.2], [1.2, -0.6]], 1);
check('nenhum canal passa de -1 dBFS',
  limitado.flat().every((x) => Math.abs(x) <= teto + 1e-6),
  String(Math.max(...limitado.flat().map(Math.abs))));
check('os canais ficam ligados e a imagem stereo nao anda',
  limitado.every(([l, r]) => Math.abs(l / r + 2) < 1e-6));
// Flat nem instala o tap no iOS e usa ratio 1 no Web Audio: o limiter existe
// apenas para proteger o headroom criado por uma curva ativa.
check('o caminho Flat continua a ser bypass', PERFIS.find((p) => p.id === 'flat')!.ganhos.every((g) => g === 0));

// O limite vive em dois sitios (TypeScript e Swift) porque o tap nativo nao
// importa o lib/equalizer.ts. Divergirem seria meio curso da barra a nao fazer
// nada no iPhone, sem erro nenhum -- e isso daqui nao se ve a compilar.
const swift = readFileSync(new URL('../modules/duotone-audio/ios/DuotoneEq.swift', import.meta.url), 'utf8');
const limiteNativo = swift.match(/ganhoMaximo: Float = ([0-9.]+)/)?.[1];
check('o limite do Swift e o mesmo do GANHO_MAXIMO', Number(limiteNativo) === GANHO_MAXIMO,
  `swift=${limiteNativo} ts=${GANHO_MAXIMO}`);
check('e e por ele que o Swift prende os ganhos',
  /max\(-ganhoMaximo, min\(ganhoMaximo,/.test(swift));

// Com o EQ plano não há tap (1/10): um tap inerte acordava a app a cada bloco
// de áudio, também com o ecrã desligado (o iPhone do João aquecia).
const modulo = readFileSync(new URL('../modules/duotone-audio/ios/DuotoneAudioModule.swift', import.meta.url), 'utf8');
const noItem = modulo.slice(modulo.indexOf('private func aplicarNoItem'));
check('com o EQ plano o item fica sem tap',
  /if DuotoneEq\.ePlano\(motor\.ganhos\) && motor\.margem >= 0\.999 \{ return \}[\s\S]*DuotoneEq\.mistura\(para: item/.test(noItem));

console.log(mau === 0 ? '\n  Todos os casos passaram.\n' : `\n  ${mau} caso(s) a falhar.\n`);
process.exit(mau === 0 ? 0 : 1);
