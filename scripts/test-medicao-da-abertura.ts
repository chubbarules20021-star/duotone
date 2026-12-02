/**
 * A abertura do leitor do iPhone, medida (30/11) -- src/lib/medicaoDaAbertura.ts.
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  LIMITES_DA_ABERTURA, MOLA_MEDIDA, aberturaLenta, dadosDaAbertura, folhaNoPiorFotograma, linhaDaAbertura, marcarEtapa,
  novaMedicao, piorDesde, restoDaMolaPct, type MedicaoDaAbertura,
} from '../src/lib/medicaoDaAbertura.ts';

let falhas = 0;
function caso(nome: string, f: () => void) {
  try { f(); console.log(`  ok - ${nome}`); } catch (e) { falhas++; console.log(`  FALHOU - ${nome}: ${(e as Error).message}`); }
}

const boa = (): MedicaoDaAbertura => ({
  ...novaMedicao('toque'), molas: 2, previa: 14, faixa: 30, fim: 560, jsMaiorMs: 420,
  ui: { quadros: 118, perdidos: 1, maiorMs: 18, primeiroMs: 9, periodoMs: 8.3 },
});

console.log('\nas etapas');
caso('só a primeira marca de cada etapa conta', () => {
  let m = novaMedicao('toque');
  m = marcarEtapa(m, 'molas', 3.4);
  m = marcarEtapa(m, 'molas', 400);
  assert.equal(m.molas, 3);
  assert.equal(marcarEtapa(m, 'fim', Number.NaN), m, 'sem número não muda');
  assert.equal(marcarEtapa(m, 'faixa', -5).faixa, 0);
});

console.log('\no que é lento');
caso('as molas no toque e a thread que desenha livre não são lentas (o JS ocupado sozinho não conta)', () => {
  assert.equal(aberturaLenta(boa()), false);
});
caso('as do vídeo do João: molas aos 470 ms e 100 ms preso no 1.º fotograma', () => {
  const video: MedicaoDaAbertura = {
    ...novaMedicao('efeito'), molas: 470, faixa: 15, fim: 1000, jsMaiorMs: 450,
    ui: { quadros: 70, perdidos: 6, maiorMs: 100, primeiroMs: 8, periodoMs: 8.3 },
  };
  assert.equal(aberturaLenta(video), true);
});
caso('cada limite sozinho chega', () => {
  assert.equal(aberturaLenta({ ...boa(), molas: LIMITES_DA_ABERTURA.molasMs + 1 }), true);
  assert.equal(aberturaLenta({ ...boa(), molas: null }), true, 'as molas nunca arrancaram');
  assert.equal(aberturaLenta({ ...boa(), ui: { ...boa().ui!, primeiroMs: 80 } }), true);
  assert.equal(aberturaLenta({ ...boa(), ui: { ...boa().ui!, perdidos: LIMITES_DA_ABERTURA.perdidos } }), true);
  assert.equal(aberturaLenta({ ...boa(), ui: { ...boa().ui!, maiorMs: 60 } }), true);
});
caso('um binário sem o medidor nativo só julga as molas', () => {
  assert.equal(aberturaLenta({ ...boa(), ui: null }), false);
  assert.equal(aberturaLenta({ ...boa(), ui: { quadros: -1, perdidos: -1, maiorMs: -1, primeiroMs: -1, periodoMs: -1 } }), false);
});

console.log('\no relatório e o evento');
caso('a linha diz o caminho, os tempos e os fotogramas', () => {
  const linha = linhaDaAbertura(boa());
  assert.match(linha, /^open: on tap · springs 2 ms · preview 14 ms · song 30 ms · settled 560 ms · JS worst gap 420 ms · UI first frame 9 ms, 118 frames, 1 dropped, worst 18 ms$/);
  assert.match(linhaDaAbertura({ ...boa(), molas: 470 }), /^SLOW open:/);
  assert.match(linhaDaAbertura({ ...novaMedicao('efeito'), ui: null }), /after the update · springs — · song — · settled — · JS worst gap 0 ms · UI frames unknown/);
  assert.match(linhaDaAbertura(novaMedicao('efeito', 'sem-faixa')), /^SLOW open: after the update \(sem-faixa\) · /, 'a recusa diz porquê');
  assert.doesNotMatch(linhaDaAbertura({ ...novaMedicao('efeito') }), /preview/, 'sem toque não há prévia');
});
caso('o evento leva só números e o caminho', () => {
  const d = dadosDaAbertura(boa());
  assert.equal(dadosDaAbertura(novaMedicao('efeito', 'a-arrastar')).motivo, 'a-arrastar');
  assert.deepEqual(d, {
    caminho: 'toque', js_maior_ms: 420, molas_ms: 2, previa_ms: 14, faixa_ms: 30, fim_ms: 560,
    ui_quadros: 118, ui_perdidos: 1, ui_maior_ms: 18, ui_primeiro_ms: 9,
  });
  for (const v of Object.values(d)) assert.ok(typeof v === 'number' || v === 'toque' || v === 'efeito');
});

console.log('\nquando a thread que desenha ficou presa, e o motor (1/12)');
caso('o pior intervalo diz desde quando, e só num binário que o mede', () => {
  const presa: MedicaoDaAbertura = {
    ...boa(), faixa: 84, fonte: 120, item: 410,
    ui: { quadros: 74, perdidos: 2, maiorMs: 285, maiorEmMs: 400, primeiroMs: 8, periodoMs: 8.3 },
  };
  assert.equal(piorDesde(presa.ui), 115);
  assert.equal(piorDesde(boa().ui), null, 'um binário anterior não tem o instante');
  assert.equal(piorDesde({ ...boa().ui!, maiorEmMs: -1 }), null);
  assert.equal(piorDesde({ ...boa().ui!, maiorMs: 300, maiorEmMs: 100 }), 0, 'nunca antes do toque');
  const linha = linhaDaAbertura(presa);
  assert.match(linha, / · song 84 ms · source 120 ms · item 410 ms · settled 560 ms · /);
  // E onde estava a folha nesse instante (2/12): aqui a meio, a ver-se.
  assert.match(linha, /worst 285 ms from 115 ms \(sheet \d+\.\d\d% from rest then\)$/);
  assert.doesNotMatch(linhaDaAbertura(boa()), /source|from/, 'sem troca nem instante, a linha de antes');
  const d = dadosDaAbertura(presa);
  assert.equal(d.fonte_ms, 120);
  assert.equal(d.item_ms, 410);
  assert.equal(d.ui_maior_desde_ms, 115);
});
caso('o medidor nativo, a ponte e a troca de fonte dizem-no', () => {
  const ler = (f: string) => readFileSync(new URL(`../${f}`, import.meta.url), 'utf8').replace(/\r\n/g, '\n');
  const swift = ler('modules/duotone-diagnostico/ios/DuotoneMedidorDeFotogramas.swift');
  assert.match(swift, /maiorEmMs = \(l\.timestamp - pedidoEm\) \* 1000/);
  assert.match(swift, /"maiorEmMs": \(maiorEmMs \* 10\)\.rounded\(\) \/ 10,/);
  assert.match(ler('modules/duotone-diagnostico/index.ts'), /maiorEmMs: n\(f\.maiorEmMs\)/);
  assert.match(ler('src/state/medicaoDaAbertura.ts'), /ouvirTrocas\(\(fase\) => marcarNaAbertura\(fase === 'pedida' \? 'fonte' : 'item'\)\);/);
});

console.log('\no som (2/12)');
caso('o som vai para o relatório e para o evento, e tarde é uma abertura lenta', () => {
  const m: MedicaoDaAbertura = { ...boa(), som: 950 };
  assert.match(linhaDaAbertura(m), /sound 950 ms/);
  assert.equal(dadosDaAbertura(m).som_ms, 950);
  assert.equal(aberturaLenta(m), true, 'acima de 800 ms');
  assert.equal(aberturaLenta({ ...boa(), som: 400 }), false);
  assert.equal(aberturaLenta(boa()), false, 'sem o som medido, não decide');
  assert.equal(LIMITES_DA_ABERTURA.somMs, 800);
});
caso('o som só conta depois da música nova, espera-se por ele depois da janela, e o leitor marca-o', () => {
  const ler = (f: string) => readFileSync(new URL(`../${f}`, import.meta.url), 'utf8').replace(/\r\n/g, '\n');
  const estado = ler('src/state/medicaoDaAbertura.ts');
  assert.match(estado, /if \(etapa === 'som' && emCurso\.m\.faixa == null\) return;/, 'um "a tocar" antes é da música de antes');
  assert.match(estado, /if \(estado\.m\.som == null && passou < PRAZO_DO_SOM_MS\) \{/);
  assert.match(estado, /if \(etapa === 'som' && emCurso\.aEsperaDoSom\) terminar\(\);/);
  assert.match(ler('src/components/PlayerRoot.tsx'), /if \(s\.playbackConfirmed && !antes\.playbackConfirmed\) marcarNaAbertura\('som'\);/);
});

console.log('\na folha no pior fotograma (2/12, "verifica que a animação não fica a travar")');
caso('a conta da mola é a do leitor, e diz se o encravamento se viu', () => {
  // Normalizado: o CI do Windows faz checkout com CRLF (a 7.7.5 apanhou-o na cópia CRLF).
  const leitor = readFileSync(new URL('../src/components/PlayerRoot.tsx', import.meta.url), 'utf8').replace(/\r\n/g, '\n');
  assert.match(leitor, new RegExp(`const MOLA_DE_ABRIR = \\{ resposta: ${MOLA_MEDIDA.resposta}, amortecimento: ${MOLA_MEDIDA.amortecimento} \\} as const;`), 'a mesma mola');
  // A troca para a capa grande (no repouso da mola de abrir, ~712 ms de mola) já é com a folha a menos de meio ponto.
  assert.ok(restoDaMolaPct(712) < 0.06, `aos 712 ms: ${restoDaMolaPct(712).toFixed(3)}%`);
  // Os encravamentos do relatório da 7.7.1 (molas aos 89, preso desde os 409): a folha a meio do ressalto.
  assert.ok(restoDaMolaPct(320) > 1, 'aos 320 ms ainda falta mais de 1 %');
  const presa = { ...novaMedicao('toque'), molas: 89, faixa: 335, capa: 790,
    ui: { quadros: 90, perdidos: 5, maiorMs: 227, maiorEmMs: 636, primeiroMs: 6, periodoMs: 8.3 } };
  assert.equal(folhaNoPiorFotograma(presa)!.toFixed(2), restoDaMolaPct(409 - 89).toFixed(2));
  const linha = linhaDaAbertura(presa);
  assert.match(linha, /HD cover 790 ms/);
  assert.match(linha, /worst 227 ms from 409 ms \(sheet \d+\.\d\d% from rest then\)/);
  assert.equal(dadosDaAbertura(presa).capa_ms, 790);
  assert.equal(typeof dadosDaAbertura(presa).folha_no_pior_cpct, 'number');
  // Sem toque (o caminho antigo) não se diz nada da folha.
  assert.equal(folhaNoPiorFotograma({ ...presa, caminho: 'efeito' }), null);
  // O leitor marca a troca quando a prévia sai.
  assert.match(leitor, /marcarNaAbertura\('capa'\);\n\s*setPrevia\(\(p\) => \(p \? null : p\)\);/);
});

console.log('\nquem mede');
caso('o estado mede, o relatório tem a secção e o evento tem nome', () => {
  const ler = (f: string) => readFileSync(new URL(`../${f}`, import.meta.url), 'utf8').replace(/\r\n/g, '\n');
  const estado = ler('src/state/medicaoDaAbertura.ts');
  assert.match(estado, /const comUi = medirFotogramas\(JANELA_DA_MEDICAO_MS\);/);
  assert.match(estado, /if \(aberturaLenta\(m\) && enviados < MAXIMO_DE_EVENTOS\)/, 'só as lentas, e poucas, vão para o app_events');
  assert.match(estado, /catch \{ \/\* medir nunca pode partir a abertura \*\/ \}/);
  assert.match(ler('src/lib/playbackDiagnostics.ts'), /if \(abertura\.length\) secao\('player opening/);
  assert.match(ler('src/lib/eventos.ts'), /\| 'abertura_lenta';/);
  const swift = ler('modules/duotone-diagnostico/ios/DuotoneDiagnosticoModule.swift');
  assert.match(swift, /Function\("medirFotogramas"\)/);
  assert.match(swift, /Function\("lerFotogramas"\)/);
  const ponte = ler('modules/duotone-diagnostico/index.ts');
  assert.match(ponte, /if \(!nativo\?\.medirFotogramas\) return false;/, 'num binário antigo não faz nada');
});

if (falhas) { console.error(`\n  ${falhas} caso(s) falharam.\n`); process.exit(1); }
console.log('\n  Todos os casos passaram.\n');
