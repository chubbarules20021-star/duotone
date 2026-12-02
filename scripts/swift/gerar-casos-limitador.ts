/**
 * Os casos do `teste-limitador.swift`, tirados do JavaScript: o limiter do EQ
 * do iPhone (`modules/duotone-audio/ios/Puro/LimitadorDoEq.swift`) tem de dar os
 * mesmos ganhos que o `ganhosDoBloco` (`src/lib/limitador.ts`). O Windows não
 * compila Swift; quem corre isto é o CI (`.github/workflows/swift-puro.yml`).
 *
 * Cada caso é uma sequência de blocos (o estado passa de um para o outro, como
 * no tap): a taxa, a capacidade da reserva, e para cada bloco os picos e os
 * ganhos que o JS deu. Sinais: um grave reforçado, música com ruído, silêncio,
 * picos isolados, um bloco maior do que a reserva, e blocos ao acaso.
 *
 * Correr: node --experimental-strip-types scripts/swift/gerar-casos-limitador.ts <pasta>
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { ganhosDoBloco, type EstadoDoLimitadorDeBloco } from '../../src/lib/limitador.ts';

const pasta = process.argv[2];
if (!pasta) throw new Error('falta a pasta de saída');
mkdirSync(pasta, { recursive: true });

let semente = 7;
const acaso = () => ((semente = (semente * 16807) % 2147483647) / 2147483647);

type Bloco = { picos: number[]; ganhos: number[] };
type Caso = { nome: string; taxa: number; capacidade: number; blocos: Bloco[] };

/** Os blocos de um sinal, com o estado a passar de um para o outro (como o Swift: aos bocados da capacidade). */
function caso(nome: string, taxa: number, capacidade: number, picosPorBloco: number[][]): Caso {
  const estado: EstadoDoLimitadorDeBloco = { envelope: 1, segurar: 0 };
  const blocos: Bloco[] = [];
  for (const picos of picosPorBloco) {
    const ganhos: number[] = [];
    for (let inicio = 0; inicio < picos.length; inicio += capacidade) {
      const bocado = Float32Array.from(picos.slice(inicio, inicio + capacidade));
      ganhosDoBloco(bocado, bocado.length, taxa, estado);
      ganhos.push(...bocado);
    }
    blocos.push({ picos: picos.map((p) => Math.fround(p)), ganhos });
  }
  return { nome, taxa, capacidade, blocos };
}

function sinal(taxa: number, blocos: number, tamanho: number, f: (t: number) => number): number[][] {
  const out: number[][] = [];
  for (let b = 0; b < blocos; b++) {
    const picos: number[] = [];
    for (let i = 0; i < tamanho; i++) picos.push(Math.abs(f((b * tamanho + i) / taxa)));
    out.push(picos);
  }
  return out;
}

const casos: Caso[] = [
  caso('grave de 60 Hz a +6 dB', 48000, 4096, sinal(48000, 6, 4096, (t) => 1.95 * Math.sin(2 * Math.PI * 60 * t))),
  caso('grave de 60 Hz a +20 dB, 44,1 kHz', 44100, 4096, sinal(44100, 6, 4096, (t) => 9.8 * Math.sin(2 * Math.PI * 60 * t))),
  caso('música com ruído', 48000, 4096, sinal(48000, 8, 4096, (t) =>
    1.4 * (0.45 * Math.sin(2 * Math.PI * 55 * t) + 0.2 * Math.sin(2 * Math.PI * 110 * t + 1) + 0.15 * Math.sin(2 * Math.PI * 440 * t) + 0.08 * (acaso() * 2 - 1)))),
  caso('silêncio', 48000, 4096, sinal(48000, 2, 4096, () => 0)),
  caso('abaixo do teto: não mexe', 48000, 4096, sinal(48000, 2, 4096, (t) => 0.8 * Math.sin(2 * Math.PI * 300 * t))),
  caso('picos isolados e o fim do bloco', 48000, 1024, [
    Array.from({ length: 1024 }, (_, i) => (i === 3 || i === 1020 ? 3 : 0.2)),
    Array.from({ length: 1024 }, (_, i) => (i === 0 ? 5 : i === 500 ? 1.5 : 0.1)),
    Array.from({ length: 1024 }, () => 0.1),
  ]),
  caso('bloco maior do que a reserva', 48000, 512, sinal(48000, 3, 1500, (t) => 2.5 * Math.sin(2 * Math.PI * 80 * t))),
  caso('blocos ao acaso', 48000, 2048, Array.from({ length: 10 }, () =>
    Array.from({ length: 1 + Math.floor(acaso() * 2047) }, () => acaso() * 4))),
];

writeFileSync(path.join(pasta, 'limitador.json'), JSON.stringify(casos));
console.log(`  ${casos.length} casos do limiter em ${pasta}`);
