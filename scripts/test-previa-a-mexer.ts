/**
 * O que faltava do D da análise do iPhone de 28/11, na prévia da Customise:
 * as medidas do leitor partilhadas (para não voltarem a divergir), o "Float" a
 * mexer, e as opções das Lyrics a virar o leitor para o verso com a letra.
 *
 * Correr: node --experimental-strip-types --import ./scripts/registar-resolver.mjs scripts/test-previa-a-mexer.ts
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { LINHAS_DE_EXEMPLO, linhasDaLetraNaPrevia } from '../src/lib/letraDaPrevia.ts';
import { LADO_DO_PLAY, MARGEM_DA_CAPA, RAIO_DA_CAPA, TETO_DA_CAPA } from '../src/lib/medidasDoLeitor.ts';

let falhas = 0;
function caso(nome: string, fn: () => void): void {
  try { fn(); console.log(`  ok    ${nome}`); }
  catch (e) { falhas++; console.log(`  FALHA ${nome}\n        ${(e as Error).message}`); }
}
const ler = (f: string) => readFileSync(f, 'utf8').replace(/\r\n/g, '\n');
const leitor = ler('src/components/PlayerRoot.tsx');
const previa = ler('src/screens/PersonalizarScreen.tsx');

console.log('A prévia da Customise a mexer:');

caso('as medidas são as mesmas no leitor e na prévia', () => {
  assert.deepEqual([MARGEM_DA_CAPA, TETO_DA_CAPA, RAIO_DA_CAPA, LADO_DO_PLAY], [48, 0.42, 20, 62]);
  assert.match(leitor, /Math\.min\(W - MARGEM_DA_CAPA, H \* TETO_DA_CAPA,/);
  assert.match(leitor, /lado=\{LADO_DO_PLAY\}/);
  assert.doesNotMatch(leitor, /const MARGEM_DA_CAPA = /, 'a margem já não vive no leitor');
  assert.match(previa, /Math\.min\(W - MARGEM_DA_CAPA, H \* TETO_DA_CAPA\)/);
  assert.match(previa, /lado=\{LADO_DO_PLAY\}/);
  // Os números à mão voltavam a divergir: nenhum na prévia.
  assert.doesNotMatch(previa, /W - 48|H \* 0\.42|lado=\{62\}|width: 62/);
});

caso('o Float mexe com os valores do leitor, a 60 Hz e só à frente', () => {
  assert.match(previa, /useFlutuacaoDaPrevia\(capa === 'floating' && ap\.flutuar && !naLetra\)/);
  assert.match(previa, /const anda = ligada && focada && !reduzido && visivel;/);
  assert.match(previa, /duration: CAPA_FLUTUANTE\.cicloMs/);
  assert.match(previa, /v \* CAPA_FLUTUANTE\.amplitude/);
  const corpo = previa.slice(previa.indexOf('function useFlutuacaoDaPrevia'), previa.indexOf('function VersoDaLetra'));
  assert.doesNotMatch(corpo, /pedirFluidez/, 'um ciclo que nunca pára não pede os 120 Hz');
  assert.match(corpo, /return \(\) => a\.stop\(\);/);
  // A regra de 11/10 (test-aparencia): sem 3D a sério na prévia.
  assert.doesNotMatch(previa, /perspective|rotateY|rotateX/);
});

caso('as opções das Lyrics viram o leitor para o verso', () => {
  assert.match(previa, /if \(k === 'tamanhoDasLetras' \|\| k === 'abrirNasLetras' \|\| k === 'molaNaLetra'\) return 'letra';/);
  assert.match(previa, /if \(f === 'home' \|\| f === 'lista'\) setDireita\(f\);/, 'a letra não troca o ecrã da direita');
  assert.match(previa, /const t = tamanhoDasLetras\(tamanho\)\.linha;/, 'no tamanho escolhido, pela mesma tabela do LyricsView');
  assert.match(ler('src/components/LyricsView.tsx'), /const t=tamanhoDasLetras\(tamanhoEscolhido\);/);
});

caso('a letra da música à volta da linha de agora, quando já está em memória', () => {
  const linhas = [
    { timeMs: 0, text: 'um' }, { timeMs: 1000, text: '' }, { timeMs: 2000, text: 'dois' },
    { timeMs: 3000, text: 'três' }, { timeMs: 4000, text: 'quatro' },
  ];
  const pronta = (extra: object = {}) => ({ status: 'ready', data: {
    id: 1, trackName: 't', artistName: 'a', instrumental: false, parsedLines: linhas, timingAvailable: true, ...extra,
  } as never });
  assert.deepEqual(linhasDaLetraNaPrevia(pronta(), 3500), ['dois', 'três', 'quatro'], 'sem as linhas vazias');
  assert.deepEqual(linhasDaLetraNaPrevia(pronta(), 0), ['um', 'dois', 'três'], 'no início, a de agora é a segunda');
  assert.deepEqual(linhasDaLetraNaPrevia(pronta(), 99_000), ['dois', 'três', 'quatro'], 'no fim, a última fica em baixo');
  assert.deepEqual(linhasDaLetraNaPrevia(pronta({ timingAvailable: false, plainLyrics: 'a\n\nb\nc\nd' }), 0), ['a', 'b', 'c']);
  assert.equal(linhasDaLetraNaPrevia(pronta({ instrumental: true }), 0), null);
  assert.equal(linhasDaLetraNaPrevia({ status: 'loading', data: null }, 0), null);
  assert.equal(linhasDaLetraNaPrevia(undefined, 0), null);
});

caso('as de exemplo traduzem-se', () => {
  const fr = ler('src/i18n/fr.ts');
  for (const l of LINHAS_DE_EXEMPLO) assert.ok(fr.includes(JSON.stringify(l) + ':'), `"${l}" no fr.ts`);
});

if (falhas) { console.log(`\n${falhas} falha(s)`); process.exit(1); }
console.log('\ntudo certo');
