/**
 * O vidro do Windows na janela do PC (1/12, o C4 do PLANO-FEEDBACK; a maquete é a
 * docs/janela-do-pc-maquete.html): "Window effect" (Off / Mica / Acrylic) e a força,
 * com o Off de origem e igual a hoje. src/lib/vidroDaJanela.ts e as ligações à casca.
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  CHAVE_DA_FORCA, CHAVE_DO_EFEITO, FORCA_DE_ORIGEM, FORCAS, SUPERFICIE_SEM_VIDRO, camadas, lerEfeito, lerForca, opcoesDoEfeito,
} from '../src/lib/vidroDaJanela.ts';
import { DE_FORA } from '../src/lib/prefsFusao.ts';

let falhas = 0;
function caso(nome: string, fn: () => void): void {
  try { fn(); console.log(`  ok - ${nome}`); } catch (e) { falhas++; console.log(`  FALHOU - ${nome}: ${(e as Error).message}`); }
}
const ler = (f: string) => readFileSync(new URL(`../${f}`, import.meta.url), 'utf8').replace(/\r\n/g, '\n');

console.log('\nas contas');
caso('Off é o de hoje: sem vidro e a superfície a 72%, seja qual for a força', () => {
  for (const [f] of FORCAS) assert.deepEqual(camadas('off', Number(f), true), { vidro: false, superficie: SUPERFICIE_SEM_VIDRO, capa: 1 });
  assert.equal(SUPERFICIE_SEM_VIDRO, 0.72);
});
caso('com vidro, a força vai para a superfície e para a cor da música', () => {
  assert.deepEqual(camadas('mica', 0.65, true), { vidro: true, superficie: 0.65, capa: 0.65 });
  assert.deepEqual(camadas('acrylic', 0.5, true), { vidro: true, superficie: 0.5, capa: 0.5 });
});
caso('com a janela ainda opaca (nasceu sem o efeito), nada muda até reiniciar', () => {
  assert.deepEqual(camadas('mica', 0.5, false), { vidro: false, superficie: SUPERFICIE_SEM_VIDRO, capa: 1 });
});
caso('as quatro forças da maquete, e o que não é uma delas é a de origem', () => {
  assert.deepEqual(FORCAS.map(([v, n]) => `${n} ${v}`), ['Solid 0.92', 'Default 0.8', 'Translucent 0.65', 'Clear 0.5']);
  assert.equal(FORCA_DE_ORIGEM, 0.8);
  assert.equal(lerForca('0.65'), 0.65);
  assert.equal(lerForca('0.72'), FORCA_DE_ORIGEM, 'a opção antiga não passa');
  assert.equal(lerForca(null), FORCA_DE_ORIGEM);
  assert.equal(lerEfeito('mica'), 'mica');
  assert.equal(lerEfeito('glass'), 'off');
  assert.equal(lerEfeito(undefined), 'off');
});
caso('as escolhas: o Off sempre, e só o que este Windows tem', () => {
  assert.deepEqual(opcoesDoEfeito(['mica', 'acrylic']), [['off', 'Off'], ['mica', 'Mica'], ['acrylic', 'Acrylic']]);
  assert.deepEqual(opcoesDoEfeito(['acrylic']), [['off', 'Off'], ['acrylic', 'Acrylic']], 'no Windows 10 não há Mica');
});
caso('é do aparelho: as duas chaves não vão para a conta', () => {
  assert.ok(DE_FORA.has(CHAVE_DO_EFEITO) && DE_FORA.has(CHAVE_DA_FORCA));
});

console.log('\nquem o pinta');
caso('a casca do Tauri: a janela só nasce transparente com um efeito guardado', () => {
  const main = ler('desktop/src/main.rs');
  assert.match(main, /construtor = match vidro::ao_criar\(app\.handle\(\)\) \{\n\s*Some\(efeitos\) => construtor\.transparent\(true\)\.effects\(efeitos\),\n\s*None => construtor\.background_color\(tauri::window::Color\(9, 9, 13, 255\)\),/);
  assert.match(main, /vidro::vidro_ler, vidro::vidro_definir, vidro::vidro_reiniciar,/);
  const vidro = ler('desktop/src/vidro.rs');
  assert.match(vidro, /Efeito::Mica => Some\(EffectsBuilder::new\(\)\.effect\(Effect::MicaDark\)\.build\(\)\)/, 'o Mica escuro');
  assert.match(vidro, /if build >= PRIMEIRO_BUILD_DO_11 \{ vec!\["mica", "acrylic"\] \} else \{ vec!\["acrylic"\] \}/, 'o Mica só no 11');
  assert.match(vidro, /if !TRANSPARENTE\.load\(Ordering::SeqCst\) \{\n\s*return Ok\(json!\(\{ "aplicado": efeito == Efeito::Off \}\)\);/, 'com a janela opaca, pede reiniciar');
});
caso('a página: larga o fundo com o vidro à vista, antes do primeiro desenho também', () => {
  const casca = ler('src/desktop/casca.web.tsx');
  assert.match(casca, /html\[data-vidro\],html\[data-vidro\] body,html\[data-vidro\] #root\{background:transparent\}/);
  assert.match(casca, /if \(window\.duotoneDesktop\?\.definirVidro && localStorage\.getItem\(CHAVE_DO_VIDRO_NA_PAGINA\) === '1'\) \{/);
  assert.doesNotMatch(casca, /backdrop-filter\s*:|backdropFilter/, 'o vidro é do Windows, nunca da página');
  const nav = ler('src/navigation/RootNavigator.web.tsx');
  assert.match(nav, /const camada = camadas\(vidro\.efeito, vidro\.forca, vidro\.transparente\);/);
  assert.match(nav, /<View pointerEvents="none" style=\{\[StyleSheet\.absoluteFill, \{ opacity: camada\.capa \}\]\}>\{corNaJanela && <FundoDaCapa/, 'a cor da música com a força');
  assert.doesNotMatch(nav, /pref:panelOpacity|duotone:panel-opacity/, 'a opção antiga saiu');
});
caso('as Definições: "Window effect" e, com ele ligado, "Window strength"; e o Restart', () => {
  const defs = ler('src/desktop/paginas/SettingsPage.web.tsx');
  assert.match(defs, /\{vidro \? <ChoiceLine label="Window effect"/, 'só com a casca do Tauri');
  assert.match(defs, /<Revelar aberto=\{!!vidro && vidro\.efeito !== 'off'\}>\{\(\) => <ChoiceLine label="Window strength"/);
  assert.match(defs, /window\.duotoneDesktop\?\.reiniciarParaOVidro\?\.\(\)/);
  assert.doesNotMatch(defs, /label="Window" /, 'a linha antiga saiu');
});

if (falhas) { console.error(`\n  ${falhas} caso(s) falharam.\n`); process.exit(1); }
console.log('\n  O vidro da janela: todos os casos passaram.\n');
