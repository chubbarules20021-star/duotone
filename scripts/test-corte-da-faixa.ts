/**
 * O início e o fim de uma música (1/12, src/lib/corteDaFaixa.ts): as regras
 * puras, a memória dos ajustes (o teto à parte e a leitura do disco), o ritmo
 * da posição perto do fim marcado, e a ação no menu de uma música.
 *
 * Correr: node --experimental-strip-types scripts/test-corte-da-faixa.ts
 */
import assert from 'node:assert/strict';
import {
  chaveDoCorte, chegouAoFim, corteDaLinha, duracaoQueConta, eChaveDoCorte, fimComCorte, inicioEmMs,
  limitarFim, limitarInicio, linhaParaGuardar, pertoDoFim, relogioDoCorte, resumoDoCorte,
} from '../src/lib/corteDaFaixa.ts';
import { CHAVE_DO_PADRAO, daPersistencia, MAX_CORTES, MAX_FAIXAS, podar, type MemoriaDeAjustes } from '../src/lib/equalizer.ts';
import { decorridoDaPassagem, deveComecarCrossfade, intervaloDaPosicao } from '../src/lib/crossfade.ts';
import { menuDaFaixa, type ContextoDoMenu } from '../src/lib/menuDaFaixa.ts';

let falhas = 0;
function caso(nome: string, fn: () => void) {
  try { fn(); console.log(`  ok - ${nome}`); }
  catch (e: any) { falhas++; console.error(`  FALHOU - ${nome}\n    ${e.message}`); }
}

console.log('\no corte que vale');
caso('sem linha, ou sem início nem fim, não há corte', () => {
  assert.equal(corteDaLinha(null, 200), null);
  assert.equal(corteDaLinha({ inicioMs: 0, fimMs: null }, 200), null);
  assert.equal(corteDaLinha({}, 200), null);
});
caso('o início aos 0:30 e o fim aos 3:00', () => {
  assert.deepEqual(corteDaLinha({ inicioMs: 30_000, fimMs: 180_000 }, 200), { inicioS: 30, fimS: 180 });
});
caso('um início abaixo de 1,5 s começa do início (o resto da app não salta menos)', () => {
  assert.deepEqual(corteDaLinha({ inicioMs: 1_000, fimMs: 180_000 }, 200), { inicioS: 0, fimS: 180 });
  assert.equal(corteDaLinha({ inicioMs: 1_000, fimMs: null }, 200), null);
});
caso('um fim encostado ao fim da música não corta nada', () => {
  assert.deepEqual(corteDaLinha({ inicioMs: 30_000, fimMs: 199_800 }, 200), { inicioS: 30, fimS: null });
});
caso('um corte que não cabe na música toca-a inteira (o lado seguro)', () => {
  // O início depois do fim da música (outro vídeo, mais curto).
  assert.equal(corteDaLinha({ inicioMs: 250_000, fimMs: null }, 200), null);
  // Menos de cinco segundos entre os dois.
  assert.equal(corteDaLinha({ inicioMs: 30_000, fimMs: 33_000 }, 200), null);
});
caso('sem duração conhecida, vale o que está guardado', () => {
  assert.deepEqual(corteDaLinha({ inicioMs: 30_000, fimMs: 180_000 }, null), { inicioS: 30, fimS: 180 });
});
caso('as chaves do corte não são as do EQ', () => {
  assert.equal(chaveDoCorte({ source: 'youtube', sourceId: 'abc' }), 'corte:youtube:abc');
  assert.ok(eChaveDoCorte('corte:youtube:abc'));
  assert.ok(!eChaveDoCorte('youtube:abc'));
  assert.ok(!eChaveDoCorte(CHAVE_DO_PADRAO));
});

console.log('\no fim e o recomeço');
caso('chega-se ao fim um nada antes (as leituras chegam aos saltos)', () => {
  const c = { inicioS: 0, fimS: 120 };
  assert.ok(!chegouAoFim(119.9, c));
  assert.ok(chegouAoFim(119.96, c));
  assert.ok(chegouAoFim(150, c));
  assert.ok(!chegouAoFim(150, { inicioS: 30, fimS: null }));
  assert.ok(!chegouAoFim(150, null));
});
caso('perto do fim marcado (oito segundos)', () => {
  const c = { inicioS: 0, fimS: 120 };
  assert.ok(!pertoDoFim(100, c));
  assert.ok(pertoDoFim(113, c));
  assert.ok(!pertoDoFim(113, { inicioS: 30, fimS: null }));
  assert.ok(!pertoDoFim(null, c));
});
caso('recomeçar é voltar ao início marcado', () => {
  assert.equal(inicioEmMs({ inicioS: 30, fimS: null }), 30_000);
  assert.equal(inicioEmMs(null), 0);
});
caso('o crossfade acaba no fim que vier primeiro', () => {
  assert.equal(fimComCorte(null, { inicioS: 0, fimS: 120 }), 120);
  assert.equal(fimComCorte(190, { inicioS: 0, fimS: 120 }), 120);
  assert.equal(fimComCorte(110, { inicioS: 0, fimS: 120 }), 110);
  assert.equal(fimComCorte(190, { inicioS: 30, fimS: null }), 190);
  assert.equal(fimComCorte(null, null), null);
});
caso('a passagem começa e mede-se do fim marcado, e não do fim do ficheiro', () => {
  const base = { duracaoDoFade: 6, duracaoSegundos: 200, temFaixaSeguinte: true, repeatUma: false,
    backendNativo: true, seguinteCarregada: true, aDecorrer: false, fimMusicalSegundos: 120 };
  assert.ok(!deveComecarCrossfade({ ...base, posicaoSegundos: 113 }));
  assert.ok(deveComecarCrossfade({ ...base, posicaoSegundos: 114.5 }));
  // A meio da passagem: metade feita aos 117 s, e acabada aos 120 (e não aos 200).
  assert.equal(decorridoDaPassagem({ ...base, posicaoSegundos: 117 }), 3);
  assert.equal(decorridoDaPassagem({ ...base, posicaoSegundos: 120 }), 6);
});
caso('perto do fim marcado o motor lê a posição a cada 0,25 s, também atrás', () => {
  const ritmo = { aPassar: false, seguintePronta: false, posicaoSegundos: 115, duracaoSegundos: 200, duracaoDoFade: 0 };
  assert.equal(intervaloDaPosicao({ ...ritmo, ativa: false, pertoDoFimMarcado: true }), 0.25);
  assert.equal(intervaloDaPosicao({ ...ritmo, ativa: false }), 2);
  assert.equal(intervaloDaPosicao({ ...ritmo, ativa: true }), 1);
});
caso('a escuta conta metade do que se ouve entre os dois', () => {
  assert.equal(duracaoQueConta(180_000, { inicioS: 0, fimS: 80 }), 80_000);
  assert.equal(duracaoQueConta(180_000, { inicioS: 30, fimS: null }), 150_000);
  assert.equal(duracaoQueConta(180_000, null), 180_000);
  assert.equal(duracaoQueConta(null, { inicioS: 30, fimS: null }), null);
});

console.log('\na barra e o que se guarda');
caso('o início fica dentro da música e cinco segundos antes do fim', () => {
  assert.equal(limitarInicio(-4, null, 200), 0);
  assert.equal(limitarInicio(30.4, null, 200), 30);
  assert.equal(limitarInicio(1, null, 200), 0);
  assert.equal(limitarInicio(130, 120, 200), 115);
  assert.equal(limitarInicio(250, null, 200), 195);
});
caso('o fim fica depois do início e, encostado, é o fim exato da música', () => {
  assert.equal(limitarFim(10, 30, 200.7), 35);
  assert.equal(limitarFim(150.4, 30, 200.7), 150);
  assert.equal(limitarFim(200.5, 30, 200.7), 200.7);
  assert.equal(limitarFim(999, 30, 200.7), 200.7);
});
caso('guarda em segundos inteiros, e o fim da música não é um fim marcado', () => {
  assert.deepEqual(linhaParaGuardar(30.4, 180.6, 200, 5), { rate: null, ganhos: null, inicioMs: 30_000, fimMs: 181_000, visto: 5 });
  assert.equal(linhaParaGuardar(30, 200.7, 200.7, 5).fimMs, null);
  assert.equal(linhaParaGuardar(1, null, 200, 5).inicioMs, 0);
});
caso('repor também se guarda (início 0, sem fim): tem de chegar ao outro aparelho', () => {
  const l = linhaParaGuardar(0, 200, 200, 7);
  assert.equal(l.inicioMs, 0);
  assert.equal(l.fimMs, null);
  assert.equal(corteDaLinha(l, 200), null);
});
caso('o resumo diz o que a música faz', () => {
  assert.equal(resumoDoCorte(null), 'Plays from start to end');
  assert.equal(resumoDoCorte({ inicioS: 30, fimS: null }), 'Starts at 0:30');
  assert.equal(resumoDoCorte({ inicioS: 0, fimS: 185 }), 'Ends at 3:05');
  assert.equal(resumoDoCorte({ inicioS: 30, fimS: 185 }), 'Plays 0:30 to 3:05');
  assert.equal(relogioDoCorte(61.6), '1:02');
});

console.log('\na memória dos ajustes');
caso('os cortes têm o seu teto e não empurram o EQ', () => {
  const m: MemoriaDeAjustes = {};
  for (let i = 0; i < MAX_FAIXAS; i++) m[`youtube:e${i}`] = { rate: 1.1, ganhos: null, visto: i };
  for (let i = 0; i < 50; i++) m[`corte:youtube:c${i}`] = { rate: null, ganhos: null, inicioMs: 30_000, fimMs: null, visto: 10_000 + i };
  const p = podar(m);
  assert.equal(Object.keys(p).filter((k) => !k.startsWith('corte:')).length, MAX_FAIXAS);
  assert.equal(Object.keys(p).filter((k) => k.startsWith('corte:')).length, 50);
  // Mais 50 de EQ, mais recentes: saem 50 de EQ, e nenhum corte.
  for (let i = 0; i < 50; i++) m[`youtube:n${i}`] = { rate: 1.2, ganhos: null, visto: 20_000 + i };
  const q = podar(m);
  assert.equal(Object.keys(q).filter((k) => k.startsWith('corte:')).length, 50);
  assert.equal(Object.keys(q).filter((k) => !k.startsWith('corte:')).length, MAX_FAIXAS);
  assert.ok(q['youtube:n49'] && !q['youtube:e0']);
});
caso('acima do teto dos cortes saem os mais antigos', () => {
  const m: MemoriaDeAjustes = {};
  for (let i = 0; i < MAX_CORTES + 5; i++) m[`corte:youtube:c${i}`] = { rate: null, ganhos: null, inicioMs: 30_000, fimMs: null, visto: i };
  const p = podar(m);
  assert.equal(Object.keys(p).length, MAX_CORTES);
  assert.ok(!p['corte:youtube:c0'] && p[`corte:youtube:c${MAX_CORTES + 4}`]);
});
caso('o disco guarda e devolve um corte (sem velocidade nem EQ)', () => {
  const cru = JSON.stringify({
    'corte:youtube:a': { rate: null, ganhos: null, inicioMs: 30_000, fimMs: 180_000, visto: 3 },
    'corte:youtube:b': { rate: null, ganhos: null, inicioMs: 0, fimMs: null, visto: 4 },
    'corte:youtube:c': { rate: null, ganhos: null, visto: 5 },
    'youtube:x': { rate: 1.25, ganhos: null, visto: 6 },
  });
  const m = daPersistencia(cru);
  assert.deepEqual(m['corte:youtube:a'], { rate: null, ganhos: null, inicioMs: 30_000, fimMs: 180_000, visto: 3 });
  // A reposição fica (é ela que chega ao outro aparelho); uma linha vazia não.
  assert.deepEqual(m['corte:youtube:b'], { rate: null, ganhos: null, inicioMs: 0, fimMs: null, visto: 4 });
  assert.equal(m['corte:youtube:c'], undefined);
  assert.equal(m['youtube:x']?.rate, 1.25);
});

console.log('\no menu de uma música');
const contexto = (c: Partial<ContextoDoMenu>): ContextoDoMenu => ({
  plataforma: 'ios', onde: 'lista', semRede: false, tocaSemRede: false, guardada: true,
  podeDescarregar: false, download: 'nenhum' as any, temArtista: true, ...c,
});
const temCorte = (c: Partial<ContextoDoMenu>) => menuDaFaixa(contexto(c)).find((a) => a.id === 'inicio-e-fim');
caso('"Start and end…" nas listas, no leitor e na barra do PC, nas duas plataformas', () => {
  for (const plataforma of ['ios', 'pc'] as const) {
    for (const onde of ['lista', 'leitor', 'barra'] as const) {
      const a = temCorte({ plataforma, onde });
      assert.ok(a, `${plataforma}/${onde}`);
      assert.equal(a!.rotulo, 'Start and end…');
      assert.equal(a!.indisponivel, null);
    }
  }
});
caso('não numa linha da fila', () => {
  assert.equal(temCorte({ onde: 'fila', fila: { emJam: false, mudou: false } }), undefined);
});
caso('sem rede também (fica no aparelho e segue depois)', () => {
  assert.equal(temCorte({ semRede: true })?.indisponivel, null);
});
caso('logo a seguir ao About', () => {
  const ids = menuDaFaixa(contexto({ onde: 'leitor' })).map((a) => a.id);
  assert.equal(ids[ids.indexOf('sobre') + 1], 'inicio-e-fim');
});

if (falhas) { console.error(`\n  ${falhas} caso(s) a falhar.\n`); process.exit(1); }
console.log('\n  O início e o fim de uma música: as regras, a memória e o menu passaram.\n');
