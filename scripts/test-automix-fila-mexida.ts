/**
 * O AutoMix quando a seguinte muda (3/12, o João: "quando tiro a próxima música
 * que ia tocar da queue, o automix não atualiza para a nova próxima música e fica
 * simplesmente desligado até à próxima").
 *
 * Duas coisas, no iPhone (YouTubePlayerView.tsx) e no PC (motorDeAudio.web.tsx):
 *  - uma entrada do AutoMix agendada e ainda por se ouvir desfaz-se quando a
 *    seguinte muda, e a nova prepara-se com o plano dela (antes ficava a antiga);
 *  - o ritmo lê-se também da música a seguir à seguinte, para um plano à última
 *    hora não ter de esperar pela leitura (ficava tarde, e saía o fade simples).
 *
 * Correr: node --experimental-strip-types scripts/test-automix-fila-mexida.ts
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const ler = (f: string) => readFileSync(new URL(`../${f}`, import.meta.url), 'utf8').replace(/\r\n/g, '\n');
const ios = ler('src/components/YouTubePlayerView.tsx');
const pc = ler('src/desktop/motorDeAudio.web.tsx');
let falhas = 0;
function caso(nome: string, fn: () => void): void {
  try { fn(); console.log(`  ok - ${nome}`); }
  catch (e) { falhas++; console.error(`  FALHOU - ${nome}\n    ${(e as Error).message}`); }
}

console.log('\niPhone');
caso('uma entrada agendada e ainda por se ouvir desfaz-se quando a seguinte muda', () => {
  assert.ok(ios.includes('&& currentTime < agendada.inicioS - preparacaoDaCurva(agendada.curva) - 0.1'));
  assert.ok(ios.includes('&& usePlayer.getState().proximaFaixa()?.sourceId !== agendada.sourceId) {'));
  assert.match(ios, /planning again`\);\n\s+abortarPassagem\(\);\n\s+automixRef\.current = null;/);
  // Já a ouvir-se, não: aí a passagem segue (a que entra já soa).
  assert.match(ios, /\} else if \(agendada\) \{\n\s+if \(duracaoFiavel\) avancarPassagem\(currentTime, duracaoFiavel\);/);
});
caso('a seguinte mudou antes de agendar: o plano da antiga sai com a preparada', () => {
  assert.match(ios, /seguinteRef\.current = null;\n\s+if \(automixRef\.current\?\.estado !== 'agendado'\) automixRef\.current = null;/);
});
caso('o ritmo lê-se também da de depois: ao mudar a fila e quando a Smart Cache a acaba de descarregar', () => {
  assert.ok(ios.includes('const seguintes = usePlayer.getState().proximasFaixas(2);'));
  assert.ok(ios.includes('for (const faixa of [track, ...seguintes]) {'));
  assert.ok(ios.includes('if (!cancelled && i <= 1 && chegou.exists && usePlayer.getState().automix && temAutomixNativo) {'));
});

console.log('\nPC');
caso('uma entrada agendada e por arrancar também se larga quando a seguinte muda', () => {
  assert.ok(pc.includes('const porArrancar = !!passagemRef.current?.automix && !passagemRef.current.automix.arrancou;'));
  assert.ok(pc.includes('if (prep && (!passagemRef.current || porArrancar) && !entregaRef.current && prep.sourceId !== seguinte?.sourceId) {'));
  assert.match(pc, /largarSeguinte\(\);\n\s+automixRef\.current = null;\n\s+\}/);
});
caso('o ritmo da de depois lê-se uma vez por faixa, depois do plano da atual, fora de uma sala', () => {
  assert.ok(pc.includes('adiantarRitmoDaDepois(de);\n  }, [adiantarRitmoDaDepois]);'));
  assert.match(pc, /if \(ritmoAdiantadoRef\.current === de\) return;\n\s+ritmoAdiantadoRef\.current = de;/);
  assert.ok(pc.includes('if (!st.automix || emSala()) return;'));
  assert.ok(pc.includes('const depois = st.proximasFaixas(2)[1];'));
  assert.ok(pc.includes('if (faixaRef.current.sourceId !== de) return;'), 'a música mudou entretanto: não lê');
});

if (falhas) { console.error(`\n  ${falhas} caso(s) falharam.`); process.exit(1); }
console.log('\nAutoMix com a fila mexida: ok');
