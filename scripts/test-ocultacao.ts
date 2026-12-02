/**
 * A Ocultação (C2, 1/11): a troca de música no PC, a variante difusa. As contas
 * do `lib/ocultacao.ts` e quem as usa (a barra, o Now Playing e o mini leitor).
 *
 * Correr: node --experimental-strip-types --import ./scripts/registar-resolver.mjs scripts/test-ocultacao.ts
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { comecouATapar, depoisDeTapar, reporParaTestes, tapou } from '../src/state/esperaDaOcultacao.ts';
import {
  bezierCubica, COR_DO_DISCO_SEM_CAPA, corDoDisco, curvaDaOcultacao, duracaoDaSaida, fundoDoDisco, gradienteDoDisco, OCULTACAO,
  SOMBRA_NA_LATERAL, sentidoDaOcultacao, sombraNaLateral, trajetoDoDisco, ECLIPSE, fundoDoEclipse, trajetoDoEclipse,
  pontosDaSombra, QUADROS_EM_REPOUSO, quadrosDaOcultacao, VALORES_DA_SOMBRA,
} from '../src/lib/ocultacao.ts';

let falhas = 0;
function caso(nome: string, fn: () => void): void {
  try { fn(); console.log(`  ok    ${nome}`); }
  catch (e) { falhas++; console.log(`  FALHA ${nome}\n        ${(e as Error).message}`); }
}
// Os finais de linha do Windows (o CI faz checkout com CRLF): tudo em LF.
const ler = (f: string) => readFileSync(f, 'utf8').replace(/\r\n/g, '\n');
const peca = ler('src/desktop/Ocultacao.web.ts');

console.log('\nas contas');
caso('os números da variante escolhida: difusa, 220 ms, e um disco que tapa os cantos', () => {
  assert.equal(OCULTACAO.entradaMs, 220);
  assert.equal(OCULTACAO.opacidade, 0.9);
  assert.equal(OCULTACAO.cruzarMs, 160);
  assert.ok(OCULTACAO.ladoDoDisco >= Math.SQRT2, 'o disco tem de cobrir a diagonal da capa');
  assert.equal(fundoDoDisco('rgb(1,2,3)'), 'radial-gradient(circle, rgb(1,2,3) 52%, transparent 70%)');
});
caso('a seguinte vem da direita, a anterior da esquerda, e sai pelo outro lado', () => {
  assert.deepEqual(trajetoDoDisco(1), { de: 'translateX(100%)', meio: 'translateX(0)', para: 'translateX(-100%)' });
  assert.deepEqual(trajetoDoDisco(-1), { de: 'translateX(-100%)', meio: 'translateX(0)', para: 'translateX(100%)' });
});
caso('o sentido vem do salto; uma música que acabou sozinha avança', () => {
  const agora = 100000;
  assert.equal(sentidoDaOcultacao({ direcao: -1, em: agora - 100 }, agora), -1);
  assert.equal(sentidoDaOcultacao({ direcao: 1, em: agora - 100 }, agora), 1);
  assert.equal(sentidoDaOcultacao({ direcao: -1, em: agora - 60000 }, agora), 1, 'um salto de há muito já não conta');
  assert.equal(sentidoDaOcultacao(null, agora), 1);
});
caso('a sombra é a cor da capa muito puxada para o fundo; sem capa, quase preto', () => {
  assert.equal(corDoDisco(null), COR_DO_DISCO_SEM_CAPA);
  assert.equal(corDoDisco([]), COR_DO_DISCO_SEM_CAPA);
  const [r, g, b] = /rgb\((\d+),(\d+),(\d+)\)/.exec(corDoDisco([{ r: 255, g: 40, b: 40 }]))!.slice(1).map(Number);
  assert.ok(r! > g! && r! > b!, 'guarda o tom');
  assert.ok(r! < 70, `escura: ${r}`);
});

caso('na capa 3D, as laterais escurecem pela ordem por que o disco lhes passa', () => {
  // A seguinte vem da direita: a da direita escurece logo, a da esquerda só no fim.
  assert.deepEqual(sombraNaLateral('dir', 1).entra, [0, 0.35]);
  assert.deepEqual(sombraNaLateral('esq', 1).entra, [0.8, 1]);
  assert.deepEqual(sombraNaLateral('esq', -1), sombraNaLateral('dir', 1), 'a anterior é o espelho');
  assert.deepEqual(sombraNaLateral('cima', 1), sombraNaLateral('baixo', -1), 'as de cima e de baixo com o meio dele');
  for (const lado of ['esq', 'dir', 'cima', 'baixo'] as const) for (const s of [1, -1] as const) {
    const { entra, sai } = sombraNaLateral(lado, s);
    assert.ok(entra[0] < entra[1] && sai[0] < sai[1] && entra[1] <= 1 && sai[1] <= 1, `${lado} ${s}`);
  }
  assert.ok(SOMBRA_NA_LATERAL < OCULTACAO.opacidade, 'a lateral nunca fica mais escura do que o disco');
});

console.log('\na peça');
caso('a capa troca uma vez só, na totalidade (ou ao cancelar)', () => {
  assert.match(peca, /const trocar = \(\) => \{ if \(trocou\) return; trocou = true; o\.aTotalidade\(\); \};/);
  assert.match(peca, /return \(\) => \{ saiu = true; trocar\(\); acabar\(\); \};/, 'uma música nova a meio acaba esta');
});
caso('as curvas são as molas: a chegar a do sair, a sair a ENTRADA', () => {
  assert.match(peca, /duration: entradaMs, easing: curvas\.sair\.curva/);
  assert.match(peca, /duration: curvas\.entrada\.ms, easing: curvas\.entrada\.curva/);
  assert.ok(!/cubic-bezier|\bease\b/.test(peca));
});
caso('não fica presa com a janela escondida, e sai do documento', () => {
  assert.match(peca, /setTimeout\(aoChegar, entradaMs \+ 50\)/);
  assert.match(peca, /setTimeout\(acabar, curvas\.entrada\.ms \+ 100\)/);
  assert.match(peca, /disco\.remove\(\);/);
});
caso('com menos movimento não há disco: cruza em 160 ms', () => {
  assert.match(peca, /if \(menosMovimento\(\) \|\| !caixa\.animate\) \{\n\s*const id = setTimeout\(trocar, OCULTACAO\.cruzarMs\);/);
  assert.match(ler('src/desktop/casca.web.tsx'), /@media \(prefers-reduced-motion: reduce\)\{ \[data-dt~="capa-sai"\]\{ animation: dt-capa-sai 160ms linear both; \} \}/);
  assert.match(ler('src/janelaMini.web.tsx'), /@media \(prefers-reduced-motion: reduce\) \{ \[data-dt~="capa-sai"\] \{ animation: dt-capa-sai 160ms linear both; \} \}/);
});
caso('a capa velha entra antes de pintar: num useEffect via-se a nova um fotograma', () => {
  assert.match(peca, /useLayoutEffect\(\(\) => \{\n\s*const anterior = antes\.current;/);
});

console.log('\nos três sítios');
caso('a barra, com a capa velha por cima da nova', () => {
  const casca = ler('src/desktop/casca.web.tsx');
  assert.match(casca, /<View nativeID="alvo-seguinte"><CapaDaBarra faixa=\{mostrada \?\? p\.current\} \/><\/View>/);
  assert.match(casca, /\{velha \? <View \{\.\.\.marcar\('capa-sai'\)\}/);
});
caso('o Now Playing, numa camada que corta o disco sem cortar o cubo; com a letra à frente não passa', () => {
  const np = ler('src/desktop/paginas/NowPlayingPage.web.tsx');
  // Nem no Cinema (5/11), que não tem a capa grande para tapar.
  assert.match(np, /caixa: capaMetal \? faceDaCaixa : caixaDaCapa, capa: track\?\.artworkUrl, ligada: !showLyrics && !luasNoEcra\(\) && !cinema,/);
  assert.match(np, /<View ref=\{caixaDaCapa\} pointerEvents="none" style=\{\{[^}]*overflow: 'hidden', zIndex: 3 \}\}>/);
  assert.match(np, /\{capaQueSai && !capaMetal \? \(/, 'com a capa 3D a velha não fica na camada plana');
  assert.match(np, /<img data-dt="capa-sai" src=\{capaQueSai\}/);
  assert.ok(!/np-capa-entra|np-capa-sai/.test(np + ler('src/desktop/casca.web.tsx')), 'a passagem antiga saiu');
});
caso('na capa de metal em 3D (7/11) passa DENTRO da face, e as laterais escurecem com o disco', () => {
  const np = ler('src/desktop/paginas/NowPlayingPage.web.tsx');
  const caixa3d = ler('src/desktop/CapaMetal3D.web.tsx');
  assert.match(np, /laterais: capaMetal \? \(\) => lateraisDaCaixa\(faceDaCaixa\.current\) : undefined,/);
  assert.match(np, /capaQueSai=\{capaQueSai\} faceRef=\{faceDaCaixa\}/);
  // A face corta o disco (`m3-face` tem overflow hidden) e leva a capa velha por cima da glitch.
  assert.match(caixa3d, /<div data-dt="m3-face" aria-hidden=\{showLyrics\} ref=\{faceRef\}/);
  assert.match(caixa3d, /\{capaQueSai \? <img data-dt="capa-sai" src=\{capaQueSai\}/);
  assert.match(ler('src/desktop/casca.web.tsx'), /\[data-dt~="m3-face"\]\{[^}]*overflow: hidden;/);
  assert.match(peca, /const sombras = \(o\.laterais \?\? \[\]\)\.map/);
  assert.match(peca, /escurecer\('entra', entradaMs\);/);
  assert.match(peca, /escurecer\('sai', curvas\.entrada\.ms\);/);
  assert.match(peca, /sombras\.forEach\(\(\{ camada \}\) => camada\.remove\(\)\)/, 'as sombras saem com o disco');
});
caso('o fundo troca quando a capa troca, e não no instante do skip (7/11)', () => {
  const fundo = ler('src/desktop/FundoDaCapa.web.tsx');
  assert.match(fundo, /const chave = useAtrasadoPelaOcultacao\(agora\);/);
  // Cada passagem conta enquanto não tapou; a troca da capa desconta-a.
  assert.match(peca, /comecouATapar\(\);\n\s+const o = \{ \.\.\.entrada, aTotalidade: \(\) => \{ entrada\.aTotalidade\(\); tapou\(\); \} \};/);
  // Uma música nova a meio cancela e recomeça no mesmo commit: o aviso espera por isso.
  assert.match(peca, /queueMicrotask\(\(\) => \{ if \(!porTapar\) \[\.\.\.aEsperar\]\.forEach\(\(f\) => f\(\)\); \}\);/);
  // Num useEffect, depois dos useLayoutEffect onde a passagem começa.
  const gancho = peca.slice(peca.indexOf('export function useAtrasadoPelaOcultacao'), peca.indexOf('export type LateralDaOcultacao'));
  assert.match(gancho, /useEffect\(\(\) => \{\n\s+if \(valor === mostrado\) return undefined;\n\s+if \(!porTapar\) \{ setMostrado\(valor\); return undefined; \}/);
  assert.ok(!/useLayoutEffect/.test(gancho));
});
caso('o mini leitor recebe o sentido, e o processo principal deixa-o passar', () => {
  assert.equal((ler('src/janelaMini.web.tsx').match(/<CapaDoMini /g) ?? []).length, 2);
  assert.match(ler('src/desktop/usePonteDoLeitor.web.ts'), /sentido: sentidoDaOcultacao\(p\.saltoDaFaixa, Date\.now\(\)\),/);
  assert.match(ler('electron/miniLeitor.cjs'), /sentido: r\.sentido === -1 \? -1 : 1,/);
});

// --- O iPhone (25/11) ---

caso('iPhone: o cubic-bezier do sair acelera (devagar ao princípio, todo no fim)', () => {
  const sair = bezierCubica(0.5, 0, 0.75, 0);
  assert.equal(sair(0), 0);
  assert.equal(sair(1), 1);
  assert.ok(sair(0.5) < 0.15, `a meio do tempo ainda andou pouco (${sair(0.5)})`);
  for (let t = 0.05; t <= 1; t += 0.05) assert.ok(sair(t) >= sair(t - 0.05), 'nunca recua');
});

caso('iPhone: a passagem é uma curva só, 220 ms a entrar e a mola ENTRADA a sair', () => {
  const c = curvaDaOcultacao();
  const saida = duracaoDaSaida();
  assert.ok(saida > 450 && saida < 800, `a mola assenta em ~0,6 s (${saida})`);
  assert.equal(c.duracaoMs, OCULTACAO.entradaMs + saida);
  assert.equal(c.inputRange.length, c.posicao.length);
  assert.equal(c.inputRange[0], 0);
  assert.equal(c.inputRange[c.inputRange.length - 1], 1);
  for (let i = 1; i < c.inputRange.length; i++) assert.ok(c.inputRange[i] > c.inputRange[i - 1], 'o inputRange do interpolate sobe sempre');
  assert.equal(c.posicao[0], 1, 'começa fora, do lado de onde vem');
  assert.equal(c.posicao[c.inputRange.indexOf(+c.totalidade.toFixed(5))], 0, 'na totalidade o disco tapa a capa');
  assert.equal(c.posicao[c.posicao.length - 1], -1, 'acaba fora, do outro lado');
  assert.ok(Math.abs(c.totalidade - OCULTACAO.entradaMs / c.duracaoMs) < 1e-9);
});

caso('iPhone: o disco esbate-se para a sua própria cor transparente', () => {
  assert.equal(gradienteDoDisco('rgb(59,10,12)'), 'radial-gradient(circle, rgb(59,10,12) 52%, rgba(59,10,12,0) 70%)');
  assert.match(gradienteDoDisco(COR_DO_DISCO_SEM_CAPA), /rgba\(6,6,8,0\) 70%\)$/);
});

caso('iPhone: a peça — uma animação nativa, a velha sempre montada, e as regras do recuo', () => {
  const p = ler('src/components/OcultacaoDaCapa.tsx');
  assert.match(p, /Animated\.timing\(fase, \{ toValue: 1, duration: CURVA\.duracaoMs, easing: Easing\.linear, useNativeDriver: true \}\)/);
  assert.equal((p.match(/Animated\.(timing|spring|sequence)\(/g) ?? []).length, 1, 'nada de sequência: a meio esperava pelo JavaScript');
  assert.match(p, /pedirFluidez\(CURVA\.duracaoMs/, 'pede os 120 Hz');
  assert.match(p, /!reduzir/, 'com Reduzir movimento fica o cruzamento');
  assert.match(p, /!luasNoEcra\(\)/, 'com as Duas luas não passa');
  assert.match(p, /AppState\.currentState === 'active'/, 'em segundo plano não passa');
  assert.match(p, /ligadaAntes\.current && ligada/, 'a primeira faixa (abrir) não passa');
  assert.match(p, /const velha = passagem\.velha \?\? capa;/, 'a imagem de cima fica montada com a capa que se vê');
  assert.match(p, /experimental_backgroundImage: gradienteDoDisco\(cor\)/);
});

caso('iPhone: no leitor aberto (só com a capa à frente, não no Poster) e no mini', () => {
  const l = ler('src/components/PlayerRoot.tsx');
  // No leitor aberto a passagem decide-se na capa (26/11): o disco e as laterais usam-na.
  assert.match(l, /const ocultacao = useOcultacao\(\{\n\s+chave: transicao\?\.chave \?\? null, sentido: transicao\?\.sentido === -1 \? -1 : 1, lado: size, capa: artSource,\n\s+corDe: track\.artworkUrl \?\? null, ligada: aVista && !showLyrics && !capaDaFrente,/);
  assert.match(l, /<DiscoDaOcultacao passagem=\{ocultacao\} capa=\{artSource\}><CapaComTransicao uri=\{artSource\}/);
  assert.equal((l.match(/<OcultacaoDaCapa/g) ?? []).length, 1, 'o mini; o leitor aberto usa o disco com a passagem da capa');
  assert.match(l, /ligada=\{!origemDaEntrada && !aberto\}/, 'no mini, não no pouso de uma música vinda de uma lista, nem com o leitor aberto');
});

console.log('\no Eclipse do modo limpo (25/11)');
caso('o miolo opaco tapa os cantos da capa quando o disco chega ao meio', () => {
  // 62 % do raio, com o raio em lados da capa; os cantos estão a meia diagonal.
  assert.ok(ECLIPSE.raio * 0.62 >= Math.SQRT2 / 2, `${ECLIPSE.raio * 0.62} não chega aos cantos`);
  assert.equal(fundoDoEclipse('rgb(10,20,30)'), 'radial-gradient(circle closest-side, rgba(10,20,30,0.96) 0%, rgba(10,20,30,0.9) 62%, rgba(10,20,30,0) 100%)');
});
caso('começa e acaba com o centro a um raio do lado de fora da capa; a seguinte vem da direita', () => {
  const t = trajetoDoEclipse(1);
  // (0,5 + 1,15) / 2,3 = 71,74 % da largura do disco.
  assert.deepEqual(t, { de: 'translateX(71.74%)', meio: 'translateX(0)', para: 'translateX(-71.74%)' });
  assert.equal(trajetoDoEclipse(-1).de, 'translateX(-71.74%)');
});
caso('a sombra do Eclipse é mais viva do que a da Ocultação', () => {
  const celulas = [{ r: 200, g: 40, b: 40 }];
  const canal = (cor: string) => Number(/^rgb\((\d+)/.exec(cor)![1]);
  assert.ok(canal(corDoDisco(celulas, ECLIPSE.escurecer)) > canal(corDoDisco(celulas)));
});
caso('a peça: o disco maior, sem a opacidade da Ocultação, com a orla, e o modo limpo pede-o', () => {
  const o = ler('src/desktop/Ocultacao.web.ts');
  assert.match(o, /const ladoDoDisco = eclipse \? 2 \* ECLIPSE\.raio : OCULTACAO\.ladoDoDisco;/);
  assert.match(o, /opacity: eclipse \? '1' : String\(OCULTACAO\.opacidade\)/);
  assert.match(o, /const t = eclipse \? trajetoDoEclipse\(o\.sentido\) : trajetoDoDisco\(o\.sentido\);/);
  assert.match(o, /const entradaMs = eclipse \? ECLIPSE\.entradaMs : OCULTACAO\.entradaMs;/);
  assert.match(o, /disco\.appendChild\(orla\);/);
  const ml = ler('src/desktop/ModoLimpo.web.tsx');
  assert.match(ml, /caixa: caixaDaCapa, capa: faixa\?\.artworkUrl, eclipse: true,/);
  assert.match(ml, /<img data-dt="capa-sai" src=\{capaQueSai\}/);
});

// --- O tom da app espera pelo eclipse (iPhone, 25/11, item 17) ---
{
  const microtask = () => new Promise<void>((r) => queueMicrotask(r));
  const registo: string[] = [];
  reporParaTestes();
  depoisDeTapar(() => registo.push('sem passagem'));
  comecouATapar();
  depoisDeTapar(() => registo.push('tom 1'));
  const desistir = depoisDeTapar(() => registo.push('tom cancelado'));
  desistir();
  await microtask();
  caso('o tom troca já sem passagem, e espera com uma', () => assert.deepEqual(registo, ['sem passagem']));
  // Uma música nova a meio: a passagem velha acaba e a nova começa no mesmo commit.
  tapou(); comecouATapar();
  await microtask();
  caso('uma música nova a meio continua à espera da passagem nova', () => assert.deepEqual(registo, ['sem passagem']));
  tapou();
  await microtask();
  caso('quando a passagem tapa, o tom troca (uma vez)', () => assert.deepEqual(registo, ['sem passagem', 'tom 1']));
  tapou();
  await microtask();
  caso('um tapou a mais não fica negativo', () => { depoisDeTapar(() => registo.push('depois')); assert.deepEqual(registo.slice(-1), ['depois']); });
  reporParaTestes();
}

caso('iPhone: as laterais da capa 3D trocam na totalidade, sem nada a correr a meio da passagem', () => {
  // 26/11: a b3927f1 trocava-as num re-render na totalidade, e esse trabalho na
  // thread da interface engasgava o disco ou não o deixava ver-se.
  const cubo = ler('src/components/ArtworkLyricsCube.tsx');
  assert.doesNotMatch(cubo, /useAtrasadoPelaOcultacao/);
  assert.match(cubo, /<LateralDaCaixa key=\{l\.lado\} [^>]*artwork=\{artwork\} velha=\{velhaDasLaterais\?\?artwork\} opacidadeDaVelha=\{opacidadeDaVelha\} sombra=\{sombrasDasLaterais\?\.\[l\.lado\]\?\?null\}\n\s+quadrosDaVelha=\{quadrosDasLaterais\?\.velha\?\?null\} quadrosDaSombra=\{quadrosDasLaterais\?\.sombras\[l\.lado\]\?\?null\} \/>/, 'a capa nova já no skip, e a que sai com ela');
  // 29/11 (pedido do João): as laterais escurecem com o disco, da mesma fase nativa,
  // por cima da capa e da velha dentro da camada; nada corre em JavaScript a meio.
  const comSombra = cubo.slice(cubo.indexOf('const LateralDaCaixa'), cubo.indexOf('export function ArtworkLyricsCube'));
  assert.ok(comSombra.indexOf('style={estiloDaSombra}') > comSombra.indexOf('source={{uri:velha}}'), 'o escuro por cima da velha');
  assert.match(comSombra, /const estiloDaSombra=useMemo\(\(\)=>sombra\?\[StyleSheet\.absoluteFill,\{backgroundColor:'#000',opacity:sombra\}\]:null,\[sombra\]\);/, 'o estilo animado fica entre desenhos');
  // 27/11: numa cópia da lateral por cima não se via (camadas irmãs com 3D no
  // mesmo plano empatam na profundidade, e ganhava a de baixo). Dentro da lateral,
  // por cima da nova, vale a ordem dos filhos.
  assert.doesNotMatch(cubo, /key=\{'velha-'/, 'sem a segunda caixa de laterais');
  const lateral = cubo.slice(cubo.indexOf('const LateralDaCaixa'), cubo.indexOf('export function ArtworkLyricsCube'));
  const nova = lateral.indexOf('source={{uri:artwork}}'), daVelha = lateral.indexOf('source={{uri:velha}}');
  assert.ok(nova > 0 && daVelha > nova, 'a que sai desenha-se depois (por cima) da nova, na mesma camada');
  assert.match(lateral, /<Animated\.View collapsable=\{false\} style=\{estiloDaVelha\}>/, 'a vista que o motor nativo anima não se achata');
  assert.match(lateral, /const estiloDaVelha=useMemo\(\(\)=>opacidadeDaVelha\?\[sitio,\{opacity:opacidadeDaVelha\}\]:null,/, 'o estilo animado fica entre desenhos');
  assert.match(lateral, /\n\s+opacity:base,\n/, 'a camada da lateral não leva a opacidade da passagem');
  const l = ler('src/components/PlayerRoot.tsx');
  assert.match(l, /velhaDasLaterais=\{ocultacao\.velha\} opacidadeDaVelha=\{capaDaFrente \? null : ocultacao\.opacidadeDaVelha\}/);
  // A passagem não redesenha o leitor a meio: só no fim (a velha volta a ser a capa que se vê).
  const p = ler('src/components/OcultacaoDaCapa.tsx');
  const gancho = p.slice(p.indexOf('export function useOcultacao'), p.indexOf('export function DiscoDaOcultacao'));
  assert.doesNotMatch(gancho, /useState\(/, 'a cor fica no disco');
  assert.equal((gancho.match(/redesenhar\(\)/g) ?? []).length, 1, 'só quando a animação acaba');
  assert.match(p.slice(p.indexOf('export function DiscoDaOcultacao')), /const \[cor, setCor\] = useState\(COR_DO_DISCO_SEM_CAPA\);/);
});

caso('A8 (29/11): a passagem no Core Animation tem os números da fase do React Native', () => {
  const c = curvaDaOcultacao();
  const q = quadrosDaOcultacao({ id: 3, em: 1000, sentido: -1, ladoDoDisco: 480 });
  // O disco: a posição da curva, vezes o sentido e o lado dele, nos tempos da fase (linear).
  assert.deepEqual(q.disco.temposDoX, c.inputRange);
  assert.deepEqual(q.disco.x, c.posicao.map((p) => p * -1 * 480));
  const tx = q.disco.temposDoX;
  assert.equal(tx[0], 0);
  assert.equal(tx[tx.length - 1], 1);
  for (let i = 1; i < tx.length; i++) assert.ok(tx[i]! > tx[i - 1]!, 'os keyTimes sempre a subir');
  assert.deepEqual(q.disco.opacidade, [OCULTACAO.opacidade, OCULTACAO.opacidade, 0]);
  // A velha sai na totalidade, sem se deslocar.
  assert.deepEqual(q.velha.temposDaOpacidade, [0, c.totalidade, c.totalidade + 0.0001, 1]);
  assert.deepEqual(q.velha.opacidade, [1, 1, 0, 0]);
  assert.deepEqual(q.velha.x, []);
  // As laterais: a anterior vem da esquerda, que escurece primeiro; a direita no fim.
  const comeca = (l: 'esquerda' | 'direita' | 'cima' | 'baixo') => q.sombras[l].temposDaOpacidade[1]!;
  assert.ok(comeca('esquerda') < comeca('cima') && comeca('cima') < comeca('direita'));
  assert.equal(comeca('cima'), comeca('baixo'));
  for (const l of ['esquerda', 'direita', 'cima', 'baixo'] as const) {
    const t = q.sombras[l].temposDaOpacidade;
    assert.equal(t.length, 6);
    assert.equal(t[0], 0);
    assert.equal(t[5], 1);
    for (let i = 1; i < t.length; i++) assert.ok(t[i]! > t[i - 1]!, l);
    assert.deepEqual(q.sombras[l].opacidade, [0, 0, SOMBRA_NA_LATERAL, SOMBRA_NA_LATERAL, 0, 0]);
    assert.deepEqual(t, pontosDaSombra(l, -1, c.totalidade), 'os mesmos pontos da interpolação do React Native');
    assert.equal(q.sombras[l].id, 3);
    assert.equal(q.sombras[l].em, 1000, 'as dez vistas no mesmo relógio');
    assert.equal(q.sombras[l].duracaoMs, c.duracaoMs);
  }
  assert.deepEqual([...VALORES_DA_SOMBRA], [0, 0, SOMBRA_NA_LATERAL, SOMBRA_NA_LATERAL, 0, 0]);
  assert.equal(QUADROS_EM_REPOUSO.disco.id, 0, 'antes da primeira, nada corre');

  // A peça: os quadros no mesmo desenho da faixa nova; sem a vista, a fase de sempre.
  const p = ler('src/components/OcultacaoDaCapa.tsx');
  assert.match(p, /\(\) => \(!QuadrosNativos \? null\n\s+: id \? quadrosDaOcultacao\(\{ id, em: estado\.current\.inicio, sentido: estado\.current\.sentido, ladoDoDisco \}\)\n\s+: QUADROS_EM_REPOUSO\),/);
  assert.match(p, /if \(QuadrosNativos\) \{[\s\S]{0,300}const fim = setTimeout\(acabar, CURVA\.duracaoMs \+ 50\);/, 'com a vista, só o fim em JavaScript');
  assert.match(p, /s\.inicio = Date\.now\(\);\n\s+s\.sentido = sentido;/);
  const disco = p.slice(p.indexOf('export function DiscoDaOcultacao'));
  assert.match(disco, /<QuadrosNativos quadros=\{q\.velha\} pointerEvents="none" style=\{ESCONDIDA\}>/);
  assert.match(disco, /<QuadrosNativos quadros=\{q\.disco\} pointerEvents="none" style=\{\{[\s\S]{0,200}opacity: 0,\n\s+\}\}>/, 'em repouso, a opacidade 0 do estilo');
  assert.match(p, /const ESCONDIDA = \[StyleSheet\.absoluteFill, \{ opacity: 0 \}\];/);
  const cubo = ler('src/components/ArtworkLyricsCube.tsx');
  assert.match(cubo, /const SOMBRA_NATIVA=\[StyleSheet\.absoluteFill,\{backgroundColor:'#000',opacity:0\}\];/);
  assert.match(cubo, /<QuadrosNativos quadros=\{quadrosDaSombra\} pointerEvents="none" style=\{SOMBRA_NATIVA\} \/>/);
  assert.match(cubo, /const estiloDaVelhaNativa=useMemo\(\(\)=>\[sitio,\{opacity:0\}\],/);
  const l = ler('src/components/PlayerRoot.tsx');
  assert.match(l, /quadrosDasLaterais=\{capaDaFrente \? null : ocultacao\.quadros\}/, 'no Poster, nada');

  // O Swift: a vista por nome, o mesmo registo, e o relógio do `em`.
  const swift = ler('modules/duotone-capa/ios/DuotoneCapaModule.swift');
  assert.match(swift, /View\(DuotoneQuadrosView\.self\) \{\n\s+Prop\("quadros"\) \{ \(view: DuotoneQuadrosView, quadros: QuadrosDaCamada\?\) in/);
  assert.ok(swift.indexOf('View(DuotoneRecuoView.self)') < swift.indexOf('View(DuotoneQuadrosView.self)'), 'a de omissão continua a do recuo');
  const registo = swift.slice(swift.indexOf('struct QuadrosDaCamada: Record'));
  const campos = [...registo.slice(0, registo.indexOf('}')).matchAll(/@Field var (\w+):/g)].map((m) => m[1]).sort();
  assert.deepEqual(campos, Object.keys(q.disco).sort(), 'os campos do registo são os do JavaScript');
  assert.match(swift, /let inicio = layer\.convertTime\(CACurrentMediaTime\(\), from: nil\) - decorrido/);
  assert.match(swift, /guard decorrido < duracao else \{ return \}/);
  assert.match(swift, /Self\.animacao\("opacity", tempos: q\.temposDaOpacidade, valores: q\.opacidade/);
  assert.match(swift, /Self\.animacao\("transform\.translation\.x", tempos: q\.temposDoX, valores: q\.x/);
  assert.match(swift, /a\.isRemovedOnCompletion = true/);
  assert.match(ler('modules/duotone-capa/index.ts'), /nativo\?\.ViewPrototypes\?\.DuotoneCapa_DuotoneQuadrosView/);
});

caso('iPhone: a Ocultação conta-se, e o tom espera por ela', () => {
  const p = ler('src/components/OcultacaoDaCapa.tsx');
  assert.match(p, /comecouATapar\(\);\n\s+let tapada = false;/);
  assert.match(p, /const relogioDoTom = setTimeout\(tapar, OCULTACAO\.entradaMs\);/, 'na totalidade (220 ms)');
  assert.match(p, /return \(\) => \{ clearTimeout\(relogioDoTom\); tapar\(\); \};/, 'cancelada, deixa de prender o tom');
  assert.match(ler('src/hooks/useAcompanharCapa.ts'), /return depoisDeTapar\(\(\) => \{ void aplicarCapa\(capa\); \}\);/);
});

if (falhas) { console.log(`\n${falhas} falha(s)`); process.exit(1); }
console.log('\ntudo certo');
