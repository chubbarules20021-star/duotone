/**
 * O desfocado que entra pela intensidade (B4 da análise do iPhone de 28/11):
 * nenhum desfocado de ecrã inteiro debaixo de uma opacidade a mexer, e a
 * passagem em poucos passos (o expo-blur refaz o efeito a cada valor).
 *
 * Correr: node --experimental-strip-types scripts/test-desfocado-que-entra.ts
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { PASSO_DO_DESFOCADO, intensidadeNoInstante, mudaODesfocado } from '../src/lib/desfocadoQueEntra.ts';

let falhas = 0;
function caso(nome: string, fn: () => void): void {
  try { fn(); console.log(`  ok    ${nome}`); }
  catch (e) { falhas++; console.log(`  FALHA ${nome}\n        ${(e as Error).message}`); }
}
const ler = (f: string) => readFileSync(f, 'utf8').replace(/\r\n/g, '\n');

console.log('O desfocado que entra:');

caso('começa onde estava, acaba no alvo, e não passa dele', () => {
  assert.equal(intensidadeNoInstante(0, 24, 0, 260), 0);
  assert.equal(intensidadeNoInstante(0, 24, 260, 260), 24);
  assert.equal(intensidadeNoInstante(0, 24, 999, 260), 24);
  for (let t = 0; t <= 260; t += 10) {
    const v = intensidadeNoInstante(0, 24, t, 260);
    assert.ok(v >= 0 && v <= 24, `${v} aos ${t} ms`);
  }
  assert.equal(intensidadeNoInstante(24, 0, 130, 130), 0, 'a sair também acaba no zero');
});

caso('rápido no início, a pousar no fim (como a mola do menu)', () => {
  const meio = intensidadeNoInstante(0, 24, 130, 260);
  assert.ok(meio > 18, `a meio já devia ir perto do fim: ${meio}`);
});

caso('poucos redesenhos numa entrada a 120 Hz', () => {
  let desenhado = 0, vezes = 0;
  for (let t = 0; t <= 260; t += 1000 / 120) {
    const fim = t >= 260;
    const v = fim ? 24 : intensidadeNoInstante(0, 24, t, 260);
    if (mudaODesfocado(desenhado, v, fim)) { desenhado = v; vezes++; }
  }
  const fim = 24;
  if (mudaODesfocado(desenhado, fim, true)) { desenhado = fim; vezes++; }
  assert.equal(desenhado, 24);
  assert.ok(vezes <= 24 / PASSO_DO_DESFOCADO + 1, `${vezes} redesenhos`);
});

caso('o menu com prévia: o desfocado fora do véu que desvanece', () => {
  const m = ler('src/components/MenuFlutuante.tsx');
  assert.doesNotMatch(m, /<BlurView/);
  assert.match(m, /<DesfocadoQueEntra aceso=\{mostrar\}/);
});

caso('o componente não desfoca a zero nem apanha toques', () => {
  const c = ler('src/components/DesfocadoQueEntra.tsx');
  assert.match(c, /if \(valor <= 0\) return null;/);
  assert.match(c, /pointerEvents="none"/);
  assert.match(c, /cancelAnimationFrame\(quadro\)/, 'pára ao desmontar ou ao inverter');
});

if (falhas) { console.log(`\n${falhas} falha(s)`); process.exit(1); }
console.log('\ntudo certo');
