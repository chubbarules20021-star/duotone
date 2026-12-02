/**
 * O modo limpo do PC -- src/lib/modoLimpo.ts.
 *
 * Correr: node --experimental-strip-types scripts/test-modo-limpo.ts
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  ALTURA_RESERVADA, CAPA_MAXIMA, CAPA_MINIMA, CAPA_MINIMA_AO_LADO, INACTIVIDADE_MS, LETRA_MAXIMA, LETRA_MINIMA, reservaAoLado,
  capaComBarras, disposicaoDoModoLimpo, estaQuieto, molduraSemBarras, posicaoDoClique, progressoDaFaixa, tamanhoDaCapa,
} from '../src/lib/modoLimpo.ts';

let falhas = 0;
function caso(nome: string, fn: () => void): void {
  try { fn(); console.log(`  ok - ${nome}`); }
  catch (e) { falhas++; console.error(`  FALHOU - ${nome}\n    ${(e as Error).message}`); }
}

console.log('\na capa ocupa o ecrã sem o encher');
caso('num 1080p sobra sempre altura para a barra e o logo', () => {
  const lado = tamanhoDaCapa(1920, 1080);
  assert.ok(lado <= 1080 - ALTURA_RESERVADA, `${lado} não deixa ar`);
  assert.ok(lado >= 500, `${lado} é pequena de mais para um monitor destes`);
});
caso('numa janela baixa manda a altura, não a largura', () => {
  assert.equal(tamanhoDaCapa(2560, 720), 720 - ALTURA_RESERVADA);
});
caso('a coluna e o logo cabem os dois: nome, barra e controlos levam 118 px', () => {
  // 118 = identidade (48) + barra (16) + controlos (54). O resto da reserva é
  // o lugar do logo, que é absoluto e não entra na coluna.
  for (const altura of [600, 720, 900, 1080, 1440]) {
    const coluna = tamanhoDaCapa(1600, altura) + 118;
    assert.ok(coluna <= altura - 60, `a ${altura} px a coluna (${coluna}) come o logo`);
  }
});
caso('num ultrawide manda a altura na mesma, e nunca passa do teto', () => {
  assert.equal(tamanhoDaCapa(3440, 1440), CAPA_MAXIMA);
});
caso('numa janela minúscula fica no mínimo, e nunca negativa', () => {
  assert.equal(tamanhoDaCapa(320, 240), CAPA_MINIMA);
  assert.ok(tamanhoDaCapa(100, 100) > 0);
});
caso('é sempre um número inteiro de pixéis', () => {
  assert.equal(tamanhoDaCapa(1337, 911) % 1, 0);
});

console.log('\na interface some-se quando o rato pára');
caso('antes do tempo continua à vista; depois desaparece', () => {
  assert.ok(!estaQuieto(1000, 1000 + INACTIVIDADE_MS - 1));
  assert.ok(estaQuieto(1000, 1000 + INACTIVIDADE_MS));
});
caso('o atraso é meio-termo: nem meio segundo nem dez', () => {
  assert.ok(INACTIVIDADE_MS >= 1500 && INACTIVIDADE_MS <= 5000);
});

console.log('\nas barras pretas das miniaturas do YouTube');
caso('as de 4:3 tem barras; as de 16:9 e as do catalogo nao', () => {
  assert.ok(capaComBarras('https://i.ytimg.com/vi/abcdefghijk/hqdefault.jpg'));
  assert.ok(capaComBarras('https://i.ytimg.com/vi/abcdefghijk/default.jpg'));
  assert.ok(capaComBarras('https://i.ytimg.com/vi/abcdefghijk/sddefault.jpg'));
  assert.ok(!capaComBarras('https://i.ytimg.com/vi/abcdefghijk/mqdefault.jpg'));
  assert.ok(!capaComBarras('https://i.ytimg.com/vi/abcdefghijk/maxresdefault.jpg'));
  assert.ok(!capaComBarras('https://cdn.deezer.example/capa-quadrada.jpg'));
  assert.ok(!capaComBarras(null));
});
caso('recortadas, as barras ficam mesmo de fora do quadrado', () => {
  const lado = 360;
  const { largura, altura, esquerda, topo } = molduraSemBarras(lado);
  // O conteudo sao 270 das 360 linhas da miniatura: esticado, tem de dar
  // exatamente o lado do quadrado.
  const conteudo = altura * (270 / 360);
  assert.ok(Math.abs(conteudo - lado) < 0.001, `${conteudo} != ${lado}`);
  // E a barra de cima tem de acabar acima da moldura, senao ainda se ve.
  const fimDaBarraDeCima = topo + altura * (45 / 360);
  assert.ok(fimDaBarraDeCima <= 0.001, `a barra ainda se ve: ${fimDaBarraDeCima}`);
  assert.ok(largura >= lado && esquerda <= 0, 'na horizontal corta-se pelos lados');
});

console.log('\na barra');
caso('a fração tocada fica entre 0 e 1', () => {
  assert.equal(progressoDaFaixa(30_000, 120_000), 0.25);
  assert.equal(progressoDaFaixa(200_000, 120_000), 1, 'uma posição para lá do fim não estica a barra');
  assert.equal(progressoDaFaixa(-5, 120_000), 0);
});
caso('sem duração não há barra nenhuma (e não dá NaN)', () => {
  assert.equal(progressoDaFaixa(30_000, 0), 0);
  assert.equal(progressoDaFaixa(30_000, Number.NaN), 0);
  assert.equal(progressoDaFaixa(Number.NaN, 120_000), 0);
});
caso('carregar na barra dá o sítio, e fora dela dá as pontas', () => {
  assert.equal(posicaoDoClique(500, 100, 800), 0.5);
  assert.equal(posicaoDoClique(50, 100, 800), 0, 'antes do início');
  assert.equal(posicaoDoClique(5000, 100, 800), 1, 'depois do fim');
  assert.equal(posicaoDoClique(500, 100, 0), 0, 'uma barra sem largura não parte nada');
});

console.log('\na letra ao lado (25/11, a disposição A)');
caso('num 1080p a capa fica no teto e a letra no máximo, as duas ao centro', () => {
  const d = disposicaoDoModoLimpo(1920, 1080);
  assert.equal(d.aoLado, true);
  assert.equal(d.lado, CAPA_MAXIMA);
  assert.equal(d.letra.largura, LETRA_MAXIMA);
  const direita = 1920 - (d.letra.x + d.letra.largura);
  assert.ok(Math.abs(direita - d.colunaX) <= 1, `margens ${d.colunaX} e ${direita}`);
  assert.equal(d.escala, CAPA_MAXIMA / 640);
});
caso('na janela de origem (1440x900) cabem as duas, e a coluna não come o logo', () => {
  const d = disposicaoDoModoLimpo(1440, 900);
  assert.equal(d.aoLado, true);
  assert.ok(d.letra.largura >= LETRA_MINIMA);
  assert.ok(d.topo + d.lado + reservaAoLado(d.escala) <= 900 - 60 + 1, 'a coluna passa o logo');
  // E fica ao meio: o ar por cima é o mesmo que por baixo (até ao logo).
  assert.ok(Math.abs(d.topo - (900 - 60 - d.topo - d.lado - reservaAoLado(d.escala))) <= 2, `topo ${d.topo}`);
});
caso('a capa tem o mesmo lado com e sem letra: só muda o sítio', () => {
  const d = disposicaoDoModoLimpo(1600, 1000);
  assert.ok(d.colunaX < d.centroX);
  assert.equal(d.centroX, Math.round((1600 - d.lado) / 2));
});
caso('numa janela estreita não há lugar ao lado: a capa vai ao centro, como antes', () => {
  const d = disposicaoDoModoLimpo(700, 560);
  assert.equal(d.aoLado, false);
  assert.ok(d.lado >= CAPA_MINIMA);
  assert.equal(d.colunaX, d.centroX);
});
caso('ao lado, a capa nunca fica abaixo do mínimo dela nem a letra abaixo da dela', () => {
  for (const [l, a] of [[1100, 700], [1280, 720], [2560, 1440], [3440, 1440], [1024, 768]]) {
    const d = disposicaoDoModoLimpo(l, a);
    if (!d.aoLado) continue;
    assert.ok(d.lado >= CAPA_MINIMA_AO_LADO, `${l}x${a}: capa ${d.lado}`);
    assert.ok(d.letra.largura >= LETRA_MINIMA, `${l}x${a}: letra ${d.letra.largura}`);
    assert.ok(d.letra.x + d.letra.largura <= l, `${l}x${a}: a letra sai do ecrã`);
  }
});
caso('a reserva é a soma do que está debaixo da capa no ecrã', () => {
  const ml = readFileSync(new URL('../src/desktop/ModoLimpo.web.tsx', import.meta.url), 'utf8');
  assert.match(ml, /identidade: \{ justifyContent: 'center', gap: 4, marginTop: 14 \}/);
  assert.match(ml, /height: Math\.round\(76 \* escala\)/);
  assert.match(ml, /const disco = Math\.round\(62 \* escala\);/);
  assert.match(ml, /height: disco \+ 18/);
  assert.equal(reservaAoLado(1), 14 + 76 + 24 + 62 + 18);
});
caso('o ecrã: a letra só com lugar e com letra, o nome à esquerda com ela, e a capa ao som', () => {
  const ml = readFileSync(new URL('../src/desktop/ModoLimpo.web.tsx', import.meta.url), 'utf8').replace(/\r\n/g, '\n');
  assert.match(ml, /const aoLado = d\.aoLado && comLetra;/);
  assert.match(ml, /useEffect\(\(\) => \{ if \(agoraHaLetra !== null\) setComLetra\(agoraHaLetra\); \}, \[agoraHaLetra\]\);/, 'enquanto se procura, fica a disposição que estava');
  assert.match(ml, /transform: \[\{ translateX: aoLado \? d\.colunaX : d\.centroX \}\],\n\s*transition: 'transform 700ms var\(--dt-travar\)',/);
  assert.match(ml, /<GlitchArtwork uri=\{capaGrande\} lado=\{lado\} modo=\{modo\} intensidade=\{intensidade\} raio=\{18\} \/>/);
  assert.match(ml, /<LyricsView track=\{faixa\} visible=\{aoLado\} escala=\{1\.85 \* escala\} \/>/);
  assert.match(ml, /\{\.\.\.marcar\('disco-metal'\)\}/, 'o play é o disco de metal da barra');
});

// ------------------------------------------------------- a tecla, uma vez --
//
// Isto le o ficheiro como TEXTO: o `ModoLimpo.web.tsx` importa o React e o
// react-native-web e nao abre em Node puro, como o `tokens.web.ts` do teste do
// contraste.
console.log('\no F11 conta uma vez, nao duas');
const fonte = readFileSync(new URL('../src/desktop/ModoLimpo.web.tsx', import.meta.url), 'utf8');
caso('o keydown da pagina so entra quando NAO ha ponte do Electron', () => {
  // A ponte (`before-input-event`) nao consome a tecla, de proposito: o Esc
  // tem de continuar a fechar dialogos. Com as duas portas ligadas, o F11 era
  // a mesma tecla contada duas vezes -- abria e fechava no mesmo instante, e
  // so funcionava com o foco dentro do iframe do YouTube, que e o unico sitio
  // onde a pagina nao ve a tecla. Apanhado a 13/9.
  assert.ok(
    /if \(!pararPonte\) window\.addEventListener\('keydown'/.test(fonte),
    'o listener de teclas tem de estar preso ao `if (!pararPonte)`',
  );
  assert.ok(
    !/^\s*window\.addEventListener\('keydown'/m.test(fonte),
    'nao pode haver um listener de teclas sem guarda',
  );
});

console.log('\no modo limpo numa janela (30/11, a variante A da maquete)');
caso('o F11 abre como ficou: em janela não pede o ecrã inteiro', () => {
  const ml = fonte.replace(/\r\n/g, '\n');
  assert.match(ml, /const emJanela = preferirJanela\(\);\n\s*if \(!emJanela\) pedirEcraInteiro\(\);/);
  assert.match(ml, /lembrarJanela\(emJanela\);/, 'a troca fica para o F11 seguinte');
  assert.match(ml, /window\.localStorage\.getItem\(LEMBRAR_JANELA\) === '1'/, 'lido sem esperar: o ecrã inteiro só se pede no gesto');
});
caso('sair do ecrã inteiro para a janela não fecha o modo limpo', () => {
  const ml = fonte.replace(/\r\n/g, '\n');
  assert.match(ml, /!s\.automatico && !s\.emJanela\) useModoLimpo\.setState\(\{ aberto: false \}\)/);
  // O estado muda ANTES de largar o ecrã inteiro: o aviso chega já com a janela pedida.
  assert.match(ml, /useModoLimpo\.setState\(\{ emJanela \}\);\n\s*lembrarJanela\(emJanela\);\n\s*if \(emJanela\) largarEcraInteiro\(\); else pedirEcraInteiro\(\);/);
});
caso('o interruptor, a tecla F e a barra da janela', () => {
  const ml = fonte.replace(/\r\n/g, '\n');
  assert.match(ml, /<Opcao rotulo="Window"/);
  assert.match(ml, /<Opcao rotulo="Full screen"/);
  assert.match(ml, /\{automatico \? null : \(/, 'o ecrã ambiente é sempre ecrã inteiro: sem interruptor');
  assert.match(ml, /document\.addEventListener\('keydown', tecla, true\);/, 'a tecla F no documento, não noutra porta da janela');
  assert.match(ml, /\{emJanela \? <BarraDaJanela visivel=\{!quieto\} \/> : null\}/);
  assert.match(ml, /WebkitAppRegion: 'drag'/, 'em janela arrasta-se pela barra de cima');
  assert.match(ml, /if \(!s\.aberto \|\| s\.automatico\) return;/, 'sozinho não troca');
});

console.log('\nas texturas enchem o ecra');
caso('o grao, a vinheta e o fundo nao ficam do tamanho do PNG', () => {
  // No react-native-web uma <Image> com `require` leva a largura e a altura do
  // PNG, e o `absoluteFill` nao as desfaz. O grao ficava num quadrado de 256 px
  // no canto e a vinheta num retangulo de 960x540 (14/9).
  assert.ok(/textura: \{ width: '100%', height: '100%'/.test(fonte), 'a textura tem de ter 100% de largura e altura');
  // O fundo é a capa desfocada desde 25/11 (o FundoDaCapa, que enche a caixa dele).
  assert.ok(/<FundoDaCapa uri=\{faixa\?\.artworkUrl \?\? null\} \/>/.test(fonte), 'o fundo é a capa desfocada');
});

if (falhas) {
  console.error(`\n  ${falhas} caso(s) falharam.\n`);
  process.exit(1);
}
console.log('\n  Todos os casos passaram.\n');
