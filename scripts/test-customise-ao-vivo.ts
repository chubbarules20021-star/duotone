/**
 * A Customise ao vivo, o Liquid Glass e o fundo da música (27/11,
 * `docs/personalizar-ao-vivo-maquete.html`, aprovada pelo João).
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { comVidroDeOrigem, lerAparencia, PADRAO, VIDRO_DE_ORIGEM } from '../src/lib/aparencia.ts';
import { FR } from '../src/i18n/fr.ts';

let falhas = 0;
function caso(nome: string, fn: () => void): void {
  try { fn(); console.log(`  ok - ${nome}`); } catch (e) { falhas++; console.error(`  FALHOU - ${nome}\n    ${(e as Error).message}`); }
}
const ler = (f: string) => readFileSync(new URL(`../${f}`, import.meta.url), 'utf8').replace(/\r\n/g, '\n');

caso('de origem: o vidro ligado (1/12) e sem o fundo da música', () => {
  assert.equal(PADRAO.vidro, true, 'o João, 1/12: o Liquid Glass de origem');
  assert.equal(PADRAO.fundoDaMusica, false);
  assert.equal(lerAparencia({}).vidro, true, 'uma aparência sem o vidro guardado fica com o de origem');
  assert.equal(lerAparencia({ vidro: true, fundoDaMusica: true }).vidro, true);
  assert.equal(lerAparencia({ vidro: false }).vidro, false, 'ler não liga nada: isso é do comVidroDeOrigem, ao carregar');
  assert.equal(lerAparencia({ vidro: 'sim' }).vidro, true, 'um valor estragado fica o de origem');
  assert.equal(lerAparencia({ fundoDaMusica: true }).fundoDaMusica, true);
});

caso('o vidro de origem para quem já tinha a app: liga-o uma vez, e não mexe em quem já o usa (1/12)', () => {
  assert.deepEqual(VIDRO_DE_ORIGEM, { vidro: true, opacidadeDoVidro: 15, desfocadoDoVidro: 5 }, '15 % de opacidade, 5 % de desfocado');
  assert.equal(PADRAO.opacidadeDoVidro, 15);
  assert.equal(PADRAO.desfocadoDoVidro, 5);
  // Com o vidro desligado (o de origem de antes): passa a ligado, a 15 e 5.
  const desligado = { vidro: false, opacidadeDoVidro: 0, desfocadoDoVidro: 0, play: 'anel' };
  const ligado = comVidroDeOrigem(desligado, lerAparencia(desligado));
  assert.equal(ligado.vidro, true);
  assert.equal(ligado.opacidadeDoVidro, 15);
  assert.equal(ligado.desfocadoDoVidro, 5);
  assert.equal(ligado.play, 'anel', 'o resto fica como estava');
  assert.equal(ligado.vidroDeOrigem, true, 'e guarda-se que já passou');
  // Quem já usava o vidro: nada muda, nem a opacidade nem o desfocado que afinou.
  const meu = { vidro: true, opacidadeDoVidro: 40, desfocadoDoVidro: 0 };
  const lidoMeu = lerAparencia(meu);
  assert.equal(comVidroDeOrigem(meu, lidoMeu), lidoMeu, 'a mesma aparência: não se guarda nada');
  assert.equal(lidoMeu.opacidadeDoVidro, 40);
  assert.equal(lidoMeu.desfocadoDoVidro, 0);
  // O vidro de 27/11, antes das barras: fica como o via (0 e 0), não a 15 e 5.
  const antigo = lerAparencia({ vidro: true });
  assert.equal(antigo.opacidadeDoVidro, 0);
  assert.equal(antigo.desfocadoDoVidro, 0);
  assert.equal(comVidroDeOrigem({ vidro: true }, antigo), antigo);
  // Desligado DEPOIS de passar por aqui: fica desligado.
  const depois = { vidro: false, vidroDeOrigem: true };
  const lidoDepois = lerAparencia(depois);
  assert.equal(comVidroDeOrigem(depois, lidoDepois), lidoDepois);
  assert.equal(lidoDepois.vidro, false);
  // A store só o aplica ao carregar, e guarda logo; um preset (restaurar) não passa por aqui.
  const store = ler('src/state/aparencia.ts');
  assert.match(store, /const comVidro = comVidroDeOrigem\(guardado, lida\);\n\s+set\(comVidro\);\n\s+if \(comVidro !== lida\) guardar\(comVidro\);/);
  assert.match(store, /restaurar: \(a\) => \{\n\s+set\(lerAparencia\(a\)\);/, 'um preset com o vidro desligado continua desligado');
});

caso('o Glass blur: uma barra de 0 a 100, a 5 de origem (28/11, "faz uma draggable bar"; 5 desde 1/12)', () => {
  assert.equal(PADRAO.desfocadoDoVidro, 5, 'de origem, quase limpo');
  assert.equal(lerAparencia({}).desfocadoDoVidro, 5, 'sem o vidro guardado, o de origem');
  assert.equal(lerAparencia({ vidro: false }).desfocadoDoVidro, 0, 'guardada com o vidro e sem a barra: o 0 de então');
  assert.equal(lerAparencia({ desfocadoDoVidro: 62.6 }).desfocadoDoVidro, 63);
  assert.equal(lerAparencia({ desfocadoDoVidro: 500 }).desfocadoDoVidro, 100);
  assert.equal(lerAparencia({ desfocadoDoVidro: 'sim' }).desfocadoDoVidro, 5, 'um valor estragado fica o de origem');
  const p = ler('src/screens/PersonalizarScreen.tsx');
  assert.match(p, /\{temLiquidGlass && ap\.vidro \? \(\n\s+<LinhaAlta icone="aperture-outline" rotulo="Glass blur">\n\s+<Deslizador valor=\{ap\.desfocadoDoVidro\}/,
    'só com o Liquid Glass ligado, a seguir à opacidade');
  assert.match(p, /aoMudar=\{\(v\) => mudar\('desfocadoDoVidro', v\)\}/);
  assert.ok(p.indexOf('rotulo="Glass opacity">') < p.indexOf('rotulo="Glass blur"'));
  assert.match(p, /k === 'desfocadoDoVidro'/, 'a pré-visualização acende a Home');
  assert.ok(FR['Glass blur'], 'em francês');
});

caso('o Liquid Glass é o vidro do sistema, só no iOS 26, e só com a opção', () => {
  const v = ler('src/components/Vidro.tsx');
  assert.match(v, /if \(Platform\.OS !== 'ios'\) return false;\n\s+try \{ return isLiquidGlassAvailable\(\); \} catch \{ return false; \}/);
  assert.match(v, /return ligado && temLiquidGlass;/);
  assert.match(v, /<GlassView glassEffectStyle=\{\{ style: visivel \? 'clear' : 'none', animate: !reduzido, animationDuration: APARECER_S \}\}\n\s+colorScheme="light"/, 'transparente e claro: o escuro sai lamacento no aparelho (28/11); aparece e sai pelo próprio vidro (A4)');
  // O único 'none' é o de sair com a música (A4, 28/11): a 0 % continua a haver vidro.
  assert.doesNotMatch(v.replace("visivel ? 'clear' : 'none'", ''), /'none'/, 'há sempre vidro: a 0 % é o vidro com o desfocado por trás');
  const doca = ler('src/components/Doca.tsx');
  assert.match(doca, /const vidro = useVidro\(\);/);
  assert.match(doca, /<Animated\.View style=\{\[styles\.vidro, \{ height: altura, transform: \[\{ translateY: desvioDoVidro \}\] \}\]\}>\n\s+<BlurView/, 'sem a opção, o vidro desfocado de sempre');
  const leitor = ler('src/components/PlayerRoot.tsx');
  // Os botões de baixo do leitor ficam soltos com o vidro também (28/11).
  assert.doesNotMatch(leitor, /<Vidro style=\{styles\.capsulaDosBotoes\}>/);
  const personalizar = ler('src/screens/PersonalizarScreen.tsx');
  assert.match(personalizar, /\{temLiquidGlass \? \(\n\s+<LinhaInterruptor icone="water-outline" rotulo="Liquid Glass"/, 'a opção só aparece onde o vidro existe');
});

caso('a opacidade do vidro: uma barra que se arrasta, e cada peça de vidro a lê (28/11)', () => {
  // De origem era 0 (28/11, o vidro transparente); 15 desde 1/12.
  assert.equal(PADRAO.opacidadeDoVidro, 15, 'de origem, um pouco de escuro por baixo');
  assert.equal(lerAparencia({ opacidadeDoVidro: 37.4 }).opacidadeDoVidro, 37);
  assert.equal(lerAparencia({ opacidadeDoVidro: 140 }).opacidadeDoVidro, 100);
  assert.equal(lerAparencia({ opacidadeDoVidro: 'muito' }).opacidadeDoVidro, 15);
  assert.equal(lerAparencia({ vidro: true, opacidadeDoVidro: 'muito' }).opacidadeDoVidro, 0, 'guardada com o vidro: o 0 de então');
  const p = ler('src/screens/PersonalizarScreen.tsx');
  assert.match(p, /\{temLiquidGlass && ap\.vidro \? \(\n\s+<LinhaAlta icone="contrast-outline" rotulo="Glass opacity">\n\s+<Deslizador valor=\{ap\.opacidadeDoVidro\}/);
  assert.match(p, /aoMudar=\{\(v\) => mudar\('opacidadeDoVidro', v\)\}/);
  // Quem a lê fora da Customise: o vidro (por baixo dele) e a barra do sistema.
  const v = ler('src/components/Vidro.tsx');
  assert.match(v, /const fundo = fundoDoVidro\(opacidade\);/);
  assert.match(v, /\{fundo \? <View pointerEvents="none" style=\{\[StyleSheet\.absoluteFill, forma, \{ backgroundColor: fundo \}\]\} \/> : null\}\n\s+<\/Animated\.View>\n\s+<GlassView/,
    'o fundo POR BAIXO do vidro: por cima tapava o rebordo');
  assert.match(ler('src/navigation/BarraDeSeparadores.tsx'), /opacidade=\{opacidade \/ 100\}/);
  assert.match(ler('src/i18n/fr.ts'), /"Glass opacity": "Opacité du verre"/);
});

caso('o fundo da música: a cor da capa a lavar o topo, por baixo das páginas', () => {
  const raiz = ler('src/navigation/RootNavigator.tsx');
  assert.match(raiz, /<FundoDasPaginas \/>\n\s+<Stack\.Navigator/, 'por baixo das páginas');
  const fundo = ler('src/components/FundoDasPaginas.tsx');
  assert.ok(fundo.indexOf("'rgba(6, 6, 8, 0.88)'") < fundo.indexOf('<FundoDaMusica conduz={!imediato} />'), 'por cima do fundo escuro');
  const f = ler('src/components/FundoDaMusica.tsx');
  assert.match(f, /if \(!ligado\) return null;\n\s+return <>\n\s+\{conduz \? <ConduzirACor \/> : null\}/, 'só lê a capa com a opção ligada, e só a cópia de baixo');
  assert.match(f, /useCorDoAmbiente\(arte \? capaParaLista\(arte\) : null\)/);
  assert.match(f, /<Animated\.View key=\{cima\.n\} style=\{\[StyleSheet\.absoluteFill, \{ opacity: cima\.acender \}\]\}>/, 'a cor nova acende por cima da antiga');
  assert.match(ler('src/state/fundoDaMusica.ts'), /useNativeDriver: true/);
});

caso('a pré-visualização ao vivo fica presa em cima, com dois ecrãs, e não muda a música', () => {
  const p = ler('src/screens/PersonalizarScreen.tsx');
  assert.match(p, /fixo=\{<PreviaAoVivo ap=\{ap\} capa=\{capa\} foco=\{foco\} direita=\{direita\}/);
  assert.match(p, /<MolduraDaPrevia acesa=\{foco === 'np' \|\| foco === 'letra'\}><PreviaDoLeitor ap=\{ap\} capa=\{capa\} faixa=\{faixa\} naLetra=\{foco === 'letra'\} \/><\/MolduraDaPrevia>/);
  assert.match(p, /<MolduraDaPrevia acesa=\{foco === 'home' \|\| foco === 'lista'\}><PreviaDaApp ap=\{ap\} ecra=\{direita\} faixa=\{faixa\} faixas=\{faixas\} \/><\/MolduraDaPrevia>/);
  assert.match(p, /usePlayer\.getState\(\)\.upcomingQueue\(\)\.slice\(0, 4\)/, 'as próximas pela upcomingQueue');
  // Só o corpo da PreviaAoVivo: as prévias de baixo desenham o ícone do seguinte (play-skip-forward, D 28/11).
  assert.doesNotMatch(p.slice(p.indexOf('function PreviaAoVivo'), p.indexOf('function MolduraDaPrevia')), /\.next\(\)|playTrack|skip/, '"Next song" não mexe no que toca');
  assert.match(p, /if \(k === 'listas'\) return 'lista';/);
  assert.match(p, /k === 'vidro' \|\| k === 'opacidadeDoVidro' \|\| k === 'desfocadoDoVidro' \|\| k === 'fundoDaMusica'/);
});

caso('a barra de cima das páginas fica opaca ao rolar, com o fundo das páginas preso ao ecrã (28/11)', () => {
  const ecra = ler('src/components/Screen.tsx');
  const encolhe = ecra.slice(ecra.indexOf('function ScreenQueEncolhe'));
  assert.doesNotMatch(encolhe, /<BlurView/, 'sem o desfoque com 72% de tinta, que deixava ler a lista');
  assert.match(encolhe, /styles\.fundoOpaco, \{ opacity: anim\.fundo, transform: \[\{ translateY: anim\.sobe \}\] \}\]\}>\n\s+<Animated\.View style=\{\[styles\.fundoDoEcra, \{ height: alturaDoEcra, transform: \[\{ translateY: anim\.preso \}\] \}\]\}>\n\s+<FundoDasPaginas imediato \/>/);
  assert.match(encolhe, /preso: p\.interpolate\(\{ inputRange: \[0, 1\], outputRange: \[0, g\?\.distancia \?\? 0\] \}\),/, 'o contrário do sobe');
  assert.match(ecra, /fundoOpaco: \{ backgroundColor: '#000', overflow: 'hidden' \},/, 'o preto de baixo, e corta o fundo do ecrã');
  const musica = ler('src/components/FundoDaMusica.tsx');
  assert.match(musica, /if \(conduz && cima\) acenderCamada\(cima\);/, 'na barra, a cor do fundo de baixo, sem outra animação (C1)');
  assert.match(ler('src/components/FundoDasPaginas.tsx'), /transition=\{imediato \? null : 300\}/);
});

console.log(falhas ? `\n  ${falhas} caso(s) falharam.\n` : '\n  Todos os casos passaram.\n');
process.exit(falhas ? 1 : 0);
