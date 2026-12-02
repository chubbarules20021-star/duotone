/**
 * O fundo da música partilhado (C1 da análise do iPhone de 28/11): uma cor
 * nova traz UM valor animado, que nasce apagado, e só a cópia que conduz o
 * acende. As cópias da barra de cima não animam nada.
 *
 * Correr: node scripts/test-fundo-da-musica-partilhado.cjs
 */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const ts = require('typescript');

function carregar(nome, mocks = {}) {
  const module = { exports: {} };
  const code = ts.transpileModule(fs.readFileSync(path.join(__dirname, '..', nome), 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  }).outputText;
  vm.runInNewContext(code, { module, exports: module.exports, console, require: (id) => {
    if (id in mocks) return mocks[id];
    throw Error('Import inesperado: ' + id);
  } }, { filename: nome });
  return module.exports;
}

const animacoes = [];
class Value { constructor(v) { this.v = v; } }
const Animated = {
  Value,
  timing: (valor, cfg) => {
    const a = { valor, cfg, comecou: false, parou: false, fim: null,
      start(fim) { a.comecou = true; a.fim = fim ?? null; }, stop() { a.parou = true; } };
    animacoes.push(a);
    return a;
  },
};
const Easing = { inOut: (x) => x, quad: (x) => x };
let fluidez = 0;
const { create } = require('zustand');
const f = carregar('src/state/fundoDaMusica.ts', {
  'react-native': { Animated, Easing },
  zustand: { create },
  './fluidez': { pedirFluidez: () => { fluidez++; } },
});

let falhas = 0;
function caso(nome, fn) {
  try { fn(); console.log(`  ok    ${nome}`); }
  catch (e) { falhas++; console.log(`  FALHA ${nome}\n        ${e.message}`); }
}

console.log('O fundo da música partilhado:');

caso('a primeira cor nasce apagada, por cima de nada', () => {
  f.trocarCorDoFundo('#112233');
  const s = f.useFundoDaMusica.getState();
  assert.equal(s.baixo, null);
  assert.equal(s.cima.cor, '#112233');
  assert.equal(s.cima.acender.v, 0, 'apagada: a cor e a opacidade chegam juntas às vistas');
  assert.equal(animacoes.length, 0, 'ninguém anima antes do commit');
});

caso('só uma animação por cor, por muitas cópias que a peçam', () => {
  const { cima } = f.useFundoDaMusica.getState();
  f.acenderCamada(cima);
  f.acenderCamada(cima);
  f.acenderCamada(cima);
  assert.equal(animacoes.length, 1);
  assert.equal(animacoes[0].cfg.useNativeDriver, true);
  assert.equal(animacoes[0].cfg.toValue, 1);
  assert.equal(fluidez, 1, 'a 120 Hz durante a passagem');
});

caso('a cor seguinte acende por cima da anterior, inteira por baixo', () => {
  f.trocarCorDoFundo('#445566');
  const s = f.useFundoDaMusica.getState();
  assert.equal(s.baixo, '#112233');
  assert.equal(s.cima.cor, '#445566');
  assert.equal(animacoes[0].parou, true, 'a que acendia pára (fica por baixo, inteira)');
});

caso('a mesma cor seguida não faz nada', () => {
  const antes = f.useFundoDaMusica.getState().cima;
  f.trocarCorDoFundo('#445566');
  assert.equal(f.useFundoDaMusica.getState().cima, antes);
});

caso('uma cor que volta é uma camada nova (outra chave)', () => {
  const n = f.useFundoDaMusica.getState().cima.n;
  f.trocarCorDoFundo('#112233');
  assert.notEqual(f.useFundoDaMusica.getState().cima.n, n);
});

caso('Reduzir movimento: entra já inteira, sem animar', () => {
  const antes = animacoes.length;
  f.trocarCorDoFundo('#778899', true);
  const { cima } = f.useFundoDaMusica.getState();
  assert.equal(cima.acender.v, 1);
  f.acenderCamada(cima);
  assert.equal(animacoes.length, antes);
});

caso('desligar esquece as duas cores', () => {
  f.esquecerCorDoFundo();
  const s = f.useFundoDaMusica.getState();
  assert.equal(s.baixo, null);
  assert.equal(s.cima, null);
});

caso('as cópias da barra não leem a capa nem animam', () => {
  const c = fs.readFileSync(path.join(__dirname, '..', 'src/components/FundoDaMusica.tsx'), 'utf8').replace(/\r\n/g, '\n');
  assert.match(c, /\{conduz \? <ConduzirACor \/> : null\}/);
  assert.match(c, /if \(conduz && cima\) acenderCamada\(cima\);/);
  assert.doesNotMatch(c, /Animated\.timing/, 'a animação vive no store, uma por cor');
  const p = fs.readFileSync(path.join(__dirname, '..', 'src/components/FundoDasPaginas.tsx'), 'utf8');
  assert.match(p, /<FundoDaMusica conduz=\{!imediato\} \/>/);
});

if (falhas) { console.log(`\n${falhas} falha(s)`); process.exit(1); }
console.log('\ntudo certo');
