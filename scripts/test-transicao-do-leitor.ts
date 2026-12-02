/**
 * A transição do leitor do iPhone (2/10) -- src/lib/transicaoDoLeitor.ts, e
 * as ligações em state/transicaoDoLeitor.ts, PlayerRoot, RootNavigator e app.json.
 *
 * Correr: node --experimental-strip-types scripts/test-transicao-do-leitor.ts
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  amostrasDoDedo, atravesDoCartao, cartaoDoArrasto, deLado, deLadoInverso, destinoNoMini, deveFechar, molaIOS,
  tempoAteAssentar, velocidadeDeAterragem, velocidadeDeVolta, type Geometria,
} from '../src/lib/transicaoDoLeitor.ts';
import { depoisDoFotograma } from '../src/lib/fotogramas.ts';
import {
  abrirNoToque, avisarQueAssentou, esperarQueAssente, PRAZO_DA_ABERTURA_MS, registarAberturaNoToque,
} from '../src/state/aberturaNoToque.ts';

let falhas = 0;
function caso(nome: string, f: () => void) {
  try { f(); console.log(`  ok - ${nome}`); } catch (e) { falhas++; console.error(`  FALHOU - ${nome}: ${(e as Error).message}`); }
}
const perto = (a: number, b: number, tol = 1e-6) => assert.ok(Math.abs(a - b) <= tol, `${a} != ${b}`);

// Um iPhone 17 Pro Max: 440 x 956, a capa de 392 e a do mini de 48.
const H = 956;
const geo: Geometria = {
  pivo: { x: 220, y: H * 0.4 },
  capa: { x: 220, y: 314, lado: 392 },
  mini: { x: 42, y: 833, lado: 48 },
};

caso('as molas do iOS: resposta e amortecimento', () => {
  const m = molaIOS(0.5, 0.86);
  perto(m.stiffness, (2 * Math.PI / 0.5) ** 2, 1e-9);
  perto(m.damping, 2 * 0.86 * (2 * Math.PI / 0.5), 1e-9);
  assert.equal(m.mass, 1);
});

caso('para os lados com resistência: um terço no início, nunca mais de 120 pt', () => {
  perto(deLado(0), 0);
  assert.ok(Math.abs(deLado(30) - 10) < 1, `30 pt de dedo dão ~10: ${deLado(30)}`);
  assert.ok(deLado(5000) < 120 && deLado(5000) > 110);
  perto(deLado(-90), -deLado(90));
  for (const x of [-300, -40, 0, 12, 200]) perto(deLadoInverso(deLado(x)), x, 1e-6);
});

caso('o cartão encolhe com o dedo e só para baixo', () => {
  const parado = cartaoDoArrasto(0, 0, H);
  assert.deepEqual(parado, { g: 0, esc: 1, tx: 0, ty: 0 });
  const meio = cartaoDoArrasto(0, 280, H);
  assert.ok(meio.esc < 0.85 && meio.esc > 0.6, `a meio: ${meio.esc}`);
  const fundo = cartaoDoArrasto(0, 2000, H);
  perto(fundo.g, 1); perto(fundo.esc, 0.54, 1e-9);
  const cima = cartaoDoArrasto(0, -400, H);
  assert.equal(cima.g, 0, 'para cima não conta para fechar');
  assert.ok(cima.ty < 0 && cima.ty > -400 * 0.6, 'estica com resistência');
});

caso('a capa aterra exatamente em cima da do mini-player', () => {
  const alvo = destinoNoMini(geo);
  perto(alvo.esc, 48 / 392, 1e-12);
  const centro = atravesDoCartao(geo, alvo, geo.capa.x, geo.capa.y);
  perto(centro.x, geo.mini.x, 1e-9); perto(centro.y, geo.mini.y, 1e-9);
  perto(geo.capa.lado * alvo.esc, geo.mini.lado, 1e-9);
});

caso('largar: fecha com arrasto ou com velocidade, e a aterragem leva a velocidade do dedo', () => {
  const pouco = cartaoDoArrasto(0, 40, H);
  assert.equal(deveFechar(pouco, 100), false, 'pouco e devagar: volta ao sítio');
  assert.equal(deveFechar(pouco, 900), true, 'pouco mas com impulso: fecha');
  assert.equal(deveFechar(cartaoDoArrasto(0, 200, H), 0), true, 'longe: fecha');
  const c = cartaoDoArrasto(0, 220, H);
  assert.equal(velocidadeDeAterragem(geo, c, 0, 0), 0, 'sem impulso, parte do repouso');
  assert.ok(velocidadeDeAterragem(geo, c, 0, 1200) > 0, 'para baixo, na direção do mini');
  assert.equal(velocidadeDeAterragem(geo, c, 0, -1200), 0, 'para cima não empurra para trás');
  assert.ok(velocidadeDeAterragem(geo, c, 0, 1e6) <= 7, 'com teto');
  assert.ok(velocidadeDeVolta(cartaoDoArrasto(0, 60, H), 300) > 0, 'a voltar, continua primeiro o dedo');
});

caso('o dedo no motor nativo: as amostras acertam nas contas exatas (3/10)', () => {
  const a = amostrasDoDedo();
  const interp = (r: { inputRange: number[]; outputRange: number[] }, v: number) => {
    const { inputRange: i, outputRange: o } = r;
    if (v <= i[0]) return o[0];
    for (let k = 1; k < i.length; k++) if (v <= i[k]) return o[k - 1] + ((v - i[k - 1]) / (i[k] - i[k - 1])) * (o[k] - o[k - 1]);
    return o[o.length - 1];
  };
  for (const r of [a.x, a.yFracao, a.g, a.esc])
    for (let k = 1; k < r.inputRange.length; k++) assert.ok(r.inputRange[k] > r.inputRange[k - 1], 'as entradas têm de subir');
  const H = 844;
  let piorX = 0, piorY = 0, piorEsc = 0, piorG = 0;
  for (let dx = -900; dx <= 900; dx += 7) {
    const exato = cartaoDoArrasto(dx, 0, H).tx;
    piorX = Math.max(piorX, Math.abs(interp(a.x, dx) - exato));
  }
  for (let dy = -700; dy <= 900; dy += 5) {
    const c = cartaoDoArrasto(0, dy, H);
    const g = interp(a.g, dy / H);
    piorY = Math.max(piorY, Math.abs(interp(a.yFracao, dy / H) * H - c.ty));
    piorG = Math.max(piorG, Math.abs(g - c.g));
    piorEsc = Math.max(piorEsc, Math.abs(interp(a.esc, g) - c.esc));
  }
  assert.ok(piorX < 3, `para o lado erra ${piorX.toFixed(2)} pt`);
  assert.ok(piorY < 3, `na vertical erra ${piorY.toFixed(2)} pt`);
  assert.ok(piorG < 0.001, `o arrasto erra ${piorG}`);
  assert.ok(piorEsc < 0.01, `a escala erra ${piorEsc.toFixed(4)}`);
});

caso('o gesto de fechar é do Gesture Handler, com o dedo no motor nativo (3/10)', () => {
  const leitor = readFileSync('src/components/PlayerRoot.tsx', 'utf8');
  const estado = readFileSync('src/state/transicaoDoLeitor.ts', 'utf8');
  assert.doesNotMatch(leitor, /dismissPan/, 'o PanResponder do fecho saiu');
  assert.match(leitor, /<PanGestureHandler[\s\S]{0,200}onGestureEvent=\{eventoDoDedo\}/);
  assert.match(leitor, /translationX: dedoX, translationY: dedoY[\s\S]{0,40}useNativeDriver: true/);
  // No fim, o dedo passa para os valores de sempre e volta a 0, juntos.
  assert.match(leitor, /arrasto\.setValue\(c\.g\);\s*dedoX\.setValue\(0\);\s*dedoY\.setValue\(0\);/);
  for (const v of ['cartaoXVisto', 'cartaoYVisto', 'cartaoEscVisto', 'arrastoVisto'])
    assert.match(estado, new RegExp(`export const ${v} =`), v);
  // Os derivados leem o que se vê (com o dedo), não o valor cru.
  assert.doesNotMatch(estado, /suave\(arrasto,/);
  assert.match(readFileSync('App.tsx', 'utf8'), /<GestureHandlerRootView/);
});

caso('as ligações: 120 Hz, a app de trás, o gesto e a pose', () => {
  const ler = (f: string) => readFileSync(new URL(`../${f}`, import.meta.url), 'utf8');
  const app = JSON.parse(ler('app.json'));
  assert.equal(app.expo.ios.infoPlist.CADisableMinimumFrameDurationOnPhone, true, 'sem a chave o iOS prende a app a 60 Hz');
  const nav = ler('src/navigation/RootNavigator.tsx');
  // Sem zoom por trás do leitor (16/11, João): a app de trás só desliza com a
  // gaveta, e já não encolhe quando o leitor abre -- encolhida, deixava ver a
  // gaveta por trás. Continua a escurecer.
  // Desde 28/11 (A2) o recorte com os cantos só existe com a gaveta aberta ou a mexer (`RecorteDaGaveta`).
  assert.match(nav, /<RecorteDaGaveta raio=\{gaveta\.raio\} deslize=\{gaveta\.deslize\}>/, 'a app de trás não encolhe');
  assert.match(nav, /transform: \[\{ translateX: deslize \}\] \}, recorte \? \{ overflow: 'hidden', borderRadius: raio \} : null\]/, 'só desliza, e os cantos só com a gaveta');
  assert.doesNotMatch(nav, /scale: escalaDoFundo|raioDoFundo/, 'nem ganha o raio do leitor');
  assert.match(nav, /opacity: veuDoFundo/, 'e escurece');
  const leitor = ler('src/components/PlayerRoot.tsx');
  assert.doesNotMatch(leitor, /translateY: dragY|dragY\.setValue/, 'o arrasto já não é só descer a página');
  assert.match(leitor, /\{ scale: folhaEscala \}/, 'a página cresce ao abrir e encolhe no gesto');
  assert.match(leitor, /Animated\.add\(cartaoXVisto, Animated\.multiply\(Animated\.add\(cartaoEscVisto, -1\), kx\)\)/, 'a capa vai com o cartão');
  assert.match(leitor, /forcaDaPose=\{forcaDaPose\}/, 'a capa perde a pose com o gesto');
  const estado = ler('src/state/transicaoDoLeitor.ts');
  assert.doesNotMatch(estado, /useNativeDriver: false/);
});

caso('a aterragem e a abertura não se atropelam (os bugs da 4.1.6)', () => {
  const ler = (f: string) => readFileSync(new URL(`../${f}`, import.meta.url), 'utf8');
  const leitor = ler('src/components/PlayerRoot.tsx');
  // O leitor fecha-se na store logo no largar: tocar numa música (ou no mini) a
  // meio da aterragem é pedir para abrir, e isso tem de mudar alguma coisa.
  assert.match(leitor, /const minha = \+\+aterragemRef\.current;[\s\S]{0,400}if \(usePlayer\.getState\(\)\.expanded\) setExpanded\(false\);/);
  // Uma aterragem interrompida não acaba depois por cima da abertura (fechava o
  // leitor e deixava a app de trás escurecida).
  assert.match(leitor, /if \(aterragemRef\.current !== minha\) return;\s*\/\/[^\n]*\n\s*\/\/[^\n]*\n\s*anim\.setValue\(0\);/);
  assert.doesNotMatch(leitor, /fecheiAoAterrarRef/, 'o efeito do `expanded` nunca é saltado');
  // Aberto só com faixa: sem ela, a app de trás escurecia sem leitor à frente.
  assert.match(leitor, /const alvo = expanded && temFaixa \? 1 : 0;/);
  assert.match(leitor, /\}, \[expanded, temFaixa\]\);/);
  // A aterrar e fechado: ela acaba sozinha. Pedido para abrir: cancela-a.
  assert.match(leitor, /if \(aterrandoRef\.current\) \{\s*\/\/[^\n]*\n\s*\/\/[^\n]*\n\s*if \(!alvo\) return;[\s\S]{0,200}aterragemRef\.current\+\+;/);
  // O cartão volta ao sítio a animar, nunca por baixo do dedo.
  assert.match(leitor, /if \(alvo && !arrastandoRef\.current\) \{\s*Animated\.parallel\(\[ir\(cartaoX, 0\)/);
  // Até ao fim da aterragem desenha-se o leitor aberto (a capa 3D não troca pela miniatura a meio).
  assert.match(leitor, /const aberto = expanded \|\| aterrando \|\| !!previa;/);
  // A capa fica montada enquanto há música, e só aparece aberta (25/10): montá-la
  // no instante de abrir prendia a interface e a abertura saía aos saltos.
  // Aberta, apaga-se só no fim de uma aterragem, já sem pose, pela capa do mini (28/11).
  assert.match(leitor, /\{faixaDoLeitor \? \(\s*<Animated\.View pointerEvents=\{aberto \? 'auto' : 'none'\} style=\{\[StyleSheet\.absoluteFill, \{ opacity: aberto \? nos\.capaGrandeAberto : 0 \}\]\}>\s*<CapaDoLeitor/);
  assert.match(leitor, /aFlutuar=\{ap\.flutuar\} aVista=\{aberto && !filaAberta\}/);
  assert.match(leitor, /aFlutuar=\{aFlutuar && aVista\} aVista=\{aVista\}/, 'fechada não flutua');
  assert.match(ler('src/components/CapaFlutuante3D.tsx'), /if \(!recuo \|\| !foreground \|\| !aVista \|\| luasNoEcra\(\)\) return;/, 'fechada não recua no skip');
  assert.match(ler('src/components/ArtworkLyricsCube.tsx'), /aVista\?letrasGuardadas:null/, 'fechada sem letras montadas');
  // Os nós do voo e do mini-player não se refazem a cada desenho.
  assert.match(leitor, /if \(nosRef\.current\?\.chave !== chaveDosNos\) nosRef\.current = \{ chave: chaveDosNos, nos: criarNos\(\) \};/);
  // A6 (29/11): nem a linha tocada nem o abrir e fechar os refazem; entram por valores.
  const chave = leitor.slice(leitor.indexOf('const chaveDosNos = ['), leitor.indexOf("].join('|');"));
  assert.doesNotMatch(chave, /origemDaEntrada|aberto/, 'a chave dos nós só com a geometria e os modos');
  const nos = leitor.slice(leitor.indexOf('const criarNos = () => {'), leitor.indexOf('const chaveDosNos = ['));
  assert.doesNotMatch(nos, /origemDaEntrada|aberto \?|aberto \|\|/, 'os nós não leem a origem nem o aberto');
  assert.match(nos, /Animated\.multiply\(daOrigem, doMini\)/, 'a reta até à linha tocada, por um valor');
  assert.match(leitor, /origemDx\.setValue\(origem\.x \+ origem\.largura \/ 2 - g\.mini\.x\);/);
  assert.match(leitor, /useLayoutEffect\(\(\) => \{ fechadoV\.setValue\(aberto \? 0 : 1\); \}, \[aberto, fechadoV\]\);/);
  assert.match(leitor, /transform: nos\.miniTransform,/);
  assert.doesNotMatch(leitor, /speed: 14,\s*bounciness: 3/, 'o voo da linha usa a mola do iOS');
  // O mini-player desce para o sítio dele no gesto (subia 12 pt e dava um salto no fim).
  const estado = ler('src/state/transicaoDoLeitor.ts');
  assert.match(estado, /const miniSobe = Animated\.multiply\(\s*Animated\.multiply\(suave\(abertura, 0, 0\.3\), suave\(arrastoVisto, 0\.05, 0\.4, true\)\),\s*suave\(aterrar, 0, 0\.3, true\),\s*\);/);
  // O leitor abre com a música nova, e não com a anterior antes das esperas.
  const store = ler('src/state/player.ts');
  assert.doesNotMatch(store, /if \(shouldExpand && !get\(\)\.expanded\) set\(\{ expanded: true \}\);/);
  assert.match(store, /origemDaFila: origemSeguinte,\s*\.\.\.\(abrir \? \{ expanded: true \} : \{\}\),/);
  // A abertura e o raio NUNCA num `Animated.parallel` (2/10): fechar pelo X
  // desmonta a capa, o React Native pára o raio (fica sem quem o use) e o
  // parallel parava a abertura com ele -- a app de trás ficava escura.
  assert.doesNotMatch(leitor, /Animated\.parallel\(\[ir\(anim, alvo\), ir\(animRaio, alvo\)\]\)/);
  assert.match(leitor, /ir\(anim, alvo\)\.start\(/);
  assert.match(leitor, /else if \(!usePlayer\.getState\(\)\.current\) anim\.setValue\(0\);/, 'e sem faixa a abertura nunca fica a meio');
  // O X desce primeiro e só depois fecha a música.
  assert.match(leitor, /setExpanded\(false\);\s*setTimeout\(\(\) => \{ if \(!usePlayer\.getState\(\)\.expanded\) void close\(\); \}, FECHAR_DEPOIS_DE_DESCER_MS\);/);
  // As letras montam-se depois da faixa.
  const cubo = ler('src/components/ArtworkLyricsCube.tsx');
  assert.match(cubo, /\{letras\?<LyricsView key=\{letras\.chave\}/);
});

caso('nenhum hook do PlayerRoot depois do return sem leitor (a 7.4.1 deixava o leitor sem abrir)', () => {
  // Um hook depois do return muda o número de hooks entre "sem faixa" e "com faixa":
  // o React rebenta ("Rendered more hooks") e a BarreiraDeErros discreta esconde o
  // leitor 1,5 s e, à terceira, de vez. Foi o fechadoV da A6 (29/11).
  const leitor = readFileSync(new URL('../src/components/PlayerRoot.tsx', import.meta.url), 'utf8').replace(/\r\n/g, '\n');
  const inicio = leitor.indexOf('export function PlayerRoot() {');
  const retorno = leitor.indexOf('\n  if (!faixaDoLeitor) {\n', inicio);
  const fim = leitor.indexOf('\n}\n', retorno);
  assert.ok(inicio >= 0 && retorno > inicio && fim > retorno, 'o PlayerRoot e o return sem faixa');
  const depois = leitor.slice(retorno, fim).split('\n').filter((l) => /^ {2}(?:const [^=]+= )?use[A-Z]\w*\(/.test(l));
  assert.deepEqual(depois, [], `hooks depois do return: ${depois.join(' / ')}`);
  const antes = leitor.slice(inicio, retorno);
  assert.match(antes, /useLayoutEffect\(\(\) => \{ fechadoV\.setValue\(aberto \? 0 : 1\); \}, \[aberto, fechadoV\]\);/, 'o fechadoV antes do return');
});

caso('a primeira música: as molas de abrir esperam que a thread da interface desenhe o leitor (30/11)', () => {
  // O vídeo do João (30/11): sem música antes, o leitor montava-se inteiro no toque, as molas
  // arrancavam com a thread da interface presa ~130 ms, e a abertura via-se já a meio.
  const fila: Array<() => void> = [];
  const g = globalThis as { requestAnimationFrame?: unknown; cancelAnimationFrame?: unknown };
  const antes = { raf: g.requestAnimationFrame, caf: g.cancelAnimationFrame };
  g.requestAnimationFrame = (cb: () => void) => { fila.push(cb); return fila.length; };
  g.cancelAnimationFrame = (id: number) => { fila[id - 1] = () => {}; };
  try {
    let corridas = 0;
    depoisDoFotograma(() => { corridas++; });
    fila.shift()!();
    assert.equal(corridas, 0, 'um fotograma não chega');
    fila.shift()!();
    assert.equal(corridas, 1, 'corre depois do segundo');
    let cancelada = 0;
    const cancelar = depoisDoFotograma(() => { cancelada++; });
    fila.shift()!();
    cancelar();
    while (fila.length) fila.shift()!();
    assert.equal(cancelada, 0, 'cancelada a meio, não corre');
  } finally {
    g.requestAnimationFrame = antes.raf;
    g.cancelAnimationFrame = antes.caf;
  }

  const leitor = readFileSync(new URL('../src/components/PlayerRoot.tsx', import.meta.url), 'utf8').replace(/\r\n/g, '\n');
  // Só quando o leitor acabou de se montar; com música a tocar, as molas arrancam já.
  assert.match(leitor, /const acabouDeMontar = temFaixa && !tinhaFaixaNaAbertura\.current;/);
  assert.match(leitor, /if \(acabouDeMontar && alvo\) \{\n\s+esperaDaAbertura\.current = depoisDoFotograma\(/);
  assert.match(leitor, /\n\s+return;\n\s+\}\n\s+arrancar\(\);/, 'sem acabar de montar, arranca no mesmo efeito');
  // A entrada pela linha tocada (é sempre a primeira música) também espera, e lê o destino no arranque.
  assert.match(leitor, /esperaDaOrigem\.current = depoisDoFotograma\(\(\) => \{[\s\S]{0,200}const para = st\.expanded && st\.current \? 1 : 0;/);
  // Uma mudança a meio da espera cancela-a, e desmontar também.
  assert.match(leitor, /esperaDaAbertura\.current\?\.\(\);\n\s+esperaDaAbertura\.current = null;/);
  assert.match(leitor, /esperaDaOrigem\.current\?\.\(\);\n\s+esperaDaOrigem\.current = null;/);
  assert.match(leitor, /useEffect\(\(\) => \(\) => \{ esperaDaAbertura\.current\?\.\(\); esperaDaOrigem\.current\?\.\(\); \}, \[\]\);/);
});

caso('o leitor abre no próprio toque, com a música tocada à vista (30/11)', () => {
  // Os vídeos do João (30/11): ~470 ms do dedo a largar até a abertura começar, e
  // ~100 ms presa no primeiro fotograma. As molas arrancavam no efeito do
  // `expanded`, o último a correr depois dos efeitos dos filhos todos.
  const ler = (f: string) => readFileSync(new URL(`../${f}`, import.meta.url), 'utf8').replace(/\r\n/g, '\n');
  const faixa = { source: 'youtube', sourceId: 'abc', title: 'T', artist: 'A' } as any;
  assert.equal(abrirNoToque(faixa), false, 'sem leitor registado (o PC), abre como sempre');
  const pedidas: unknown[] = [];
  const largar = registarAberturaNoToque((f) => { pedidas.push(f); return true; });
  assert.equal(abrirNoToque(faixa), true);
  assert.deepEqual(pedidas, [faixa]);
  largar();
  assert.equal(abrirNoToque(faixa), false, 'desregistado, não chama ninguém');
  registarAberturaNoToque(() => { throw new Error('x'); });
  assert.equal(abrirNoToque(faixa), false, 'nunca atira para dentro do playTrack');

  const store = ler('src/state/player.ts');
  // Antes de qualquer espera e de qualquer `set` do playTrack.
  const pedido = store.indexOf('const abriuNoToque = !interno && shouldExpand && !get().expanded ? abrirNoToque(track) : false;');
  assert.ok(pedido > 0, 'o playTrack pede a abertura');
  assert.ok(pedido < store.indexOf('pauseMountedSourceBeforeChange(anterior, track, get()._yt);'), 'antes de calar o som velho');
  assert.ok(pedido < store.indexOf('await applyPlaybackAlternative(track)'), 'antes da espera das alternativas');

  const leitor = ler('src/components/PlayerRoot.tsx');
  // A prévia pede-se no toque; as molas arrancam quando ela está no ecrã (1/12).
  assert.match(leitor, /fechadoV\.setValue\(0\);\n[\s\S]{0,300}molasNaPrevia\.current = true;\n\s*redeDaPrevia\.current = setTimeout\(arrancarNaPrevia, ESPERA_MAXIMA_DA_PREVIA_MS\);\n\s*queueMicrotask\(\(\) => setPrevia\(faixa\)\);/);
  // O efeito do `expanded` não as volta a arrancar (perdia a velocidade a meio).
  // (2/12: e se a mola já assentou antes de a música entrar, a prévia sai aí.)
  assert.match(leitor, /if \(alvo && abertaNoToque\.current\) \{\n\s*abertaNoToque\.current = false;\n[\s\S]{0,200}if \(molaDeAbrirAssentou\.current\) largarPrevia\(\);\n\s*return;\n\s*\}/);
  // A capa pequena (a da lista) enquanto a mola corre; a grande quando assenta.
  assert.match(leitor, /const artVisto = emPrevia && vista \? \(capaParaLista\(vista\.artworkUrl\) \?\? capaDeRecurso\(vista\)\) : artSource;/);
  assert.match(leitor, /if \(alvo\) \{ molaDeAbrirAssentou\.current = true; marcarNaAbertura\('fim'\); largarPrevia\(\); \}/);
  assert.match(leitor, /track=\{faixaVista\}[\s\S]{0,300}artSource=\{artVisto\}/);
  // Sem o playTrack a abrir, volta ao mini; e a primeira música abre como antes.
  assert.match(leitor, /if \(usePlayer\.getState\(\)\.expanded\) return;\n\s*\/\/[^\n]*\n\s*largarEsperasDoToque\(\);\n\s*avisarQueAssentou\(\);\n\s*abertaNoToque\.current = false;\n\s*entrouNoToque\.current = false;\n\s*setPrevia\(null\);\n\s*arrancarMolas\(0\);/);
  assert.match(leitor, /const motivo = !ABRIR_NO_TOQUE \? 'desligado' : Platform\.OS !== 'ios' \? 'plataforma'\n\s*: !st\.current && !ultimaRef\.current \? 'sem-leitor' : st\.expanded \? 'ja-aberto'/);
  // A meio da aterragem (fechou-se a arrastar e tocou-se logo noutra) abre na mesma
  // no toque: a aterragem deixa de contar, como no efeito do `expanded` (30/11).
  assert.match(leitor, /if \(aAterrar\) \{\n\s*aterragemRef\.current\+\+;\n\s*aterrandoRef\.current = false;\n\s*setAterrando\(false\);\n\s*\}/);
  assert.doesNotMatch(leitor, /\|\| aterrandoRef\.current \|\| arrastandoRef\.current/, 'a aterragem já não recusa');
  assert.match(leitor, /useEffect\(\(\) => registarAberturaNoToque\(\(faixa\) => abrirNoToqueRef\.current\(faixa\)\), \[\]\);/);
  avisarQueAssentou(); // o prazo do toque de cima não fica a correr
});

caso('a mola de abrir assenta à vista aos ~320 ms, e não aos ~690 do repouso do React Native (1/12)', () => {
  const assenta = tempoAteAssentar(0.5, 0.82);
  assert.ok(assenta >= 280 && assenta <= 360, `${assenta} ms`);
  // A 1,5 % fica de fora o ressalto (~1,1 %); o repouso do RN (0,1 %) chega muito depois.
  assert.ok(tempoAteAssentar(0.5, 0.82, 0.001) > 600);
  // Sem ressalto, a mais lenta demora mais a chegar.
  assert.ok(tempoAteAssentar(0.5, 0.999) > assenta);
  const leitor = readFileSync(new URL('../src/components/PlayerRoot.tsx', import.meta.url), 'utf8').replace(/\r\n/g, '\n');
  // A mesma mola nos dois sítios: a que arranca e a que se conta.
  assert.match(leitor, /const ASSENTA_EM_MS = tempoAteAssentar\(MOLA_DE_ABRIR\.resposta, MOLA_DE_ABRIR\.amortecimento\);/);
  assert.match(leitor, /const mola = alvo \? \{ \.\.\.molaIOS\(MOLA_DE_ABRIR\.resposta, MOLA_DE_ABRIR\.amortecimento\), \.\.\.REPOUSO_DA_ABERTURA \}/);
});

caso('as molas do toque arrancam com a prévia no ecrã, e a música nova só entra quando a folha assenta (1/12)', () => {
  // O vídeo do João a 60 fps (1/12, 7.6.0): a folha aparecia já a ~60 % do caminho e,
  // com ela quase no sítio, ficava ~280 ms parada e saltava. As medições: a música
  // nova na store aos ~110 ms, e a thread que desenha presa ~300 ms a partir dos ~250.
  const ler = (f: string) => readFileSync(new URL(`../${f}`, import.meta.url), 'utf8').replace(/\r\n/g, '\n');
  const leitor = ler('src/components/PlayerRoot.tsx');
  // No fotograma a seguir ao da prévia, e com rede se ela não chegar.
  assert.match(leitor, /fotogramaDaPrevia\.current = depoisDoFotograma\(\(\) => \{ fotogramaDaPrevia\.current = null; arrancarNaPrevia\(\); \}\);/);
  assert.match(leitor, /pedirFluidez\(900\);\n\s*arrancarMolas\(1\);\n\s*if \(relogioDoAssentar\.current\) clearTimeout\(relogioDoAssentar\.current\);\n\s*relogioDoAssentar\.current = setTimeout\(\(\) => \{ relogioDoAssentar\.current = null; avisarQueAssentou\(\); \}, MUSICA_ENTRA_EM_MS\);/);
  // 2/12: a música entra ~170 ms antes de a folha assentar. O pesado vem ~265 ms depois
  // dela (as medições da 7.7.0), por isso cai com a folha parada, e o som chega mais cedo.
  assert.match(leitor, /const ANTECIPACAO_DA_MUSICA_MS = 170;\nconst MUSICA_ENTRA_EM_MS = Math\.max\(0, ASSENTA_EM_MS - ANTECIPACAO_DA_MUSICA_MS\);/);
  // No toque já não há `arrancarMolas(1)`: só o pedido da prévia.
  const toque = leitor.slice(leitor.indexOf('abrirNoToqueRef.current = (faixa: Track) => {'), leitor.indexOf('const arrancarNaPrevia = () => {'));
  assert.doesNotMatch(toque, /arrancarMolas\(1\)/);
  // O playTrack espera pela folha antes do `set` da música nova.
  const store = ler('src/state/player.ts');
  const espera = store.indexOf('await esperarQueAssente();');
  assert.ok(espera > 0 && espera < store.indexOf('      current: playableTrack,'), 'antes do set');
  assert.ok(espera > store.indexOf('await applyPlaybackAlternative(track)'), 'em paralelo com as alternativas');
  assert.match(store, /if \(abriuNoToque\) \{\n\s*await esperarQueAssente\(\);\n\s*if \(requestId !== playRequestId\) return;\n\s*\}/);
  // A prévia mostra o coração e a barra da música tocada, e não guarda a de antes.
  assert.match(leitor, /const previaSemAStore = emPrevia && !!previa && chaveDoAtual !== `\$\{previa\.source\}:\$\{previa\.sourceId\}`;/);
  const tem = (trecho: string, msg: string) => assert.ok(leitor.includes(trecho), msg);
  tem('const coracaoAceso = previaSemAStore ? previaGuardada : guardadaAgora;', 'o coração da prévia, depois o da música');
  // 2/12: o coração lido no render (do conjunto local), e o play já a tocar na prévia:
  // nenhum dos dois muda quando a música entra na store.
  tem('const guardadaNoConjunto = useSaved((s) => (current && s.loaded ? s.keys.has(savedKey(current)) : null));', 'o coração lido no render');
  tem('const aTocarNoBotao = isPlaying || previaSemAStore;', 'o play já a tocar na prévia');
  tem("name={aTocarNoBotao ? 'pause' : 'play'}", 'o ícone do play segue a prévia');
  tem('deveGuardar(guardadaAgora)', 'o duplo toque lê o mesmo coração que se vê');
  // A capa grande e o fundo dela quando a folha pára à vista (~710 ms), e não no fim da
  // mola do React Native; a grande começa a chegar no toque; o fundo com o raio da grande.
  // Pela mola nativa e não por um relógio: depois de um fotograma preso ela só avança
  // 64 ms, e o relógio largava a prévia com a folha ainda no ressalto.
  tem('const REPOUSO_DA_ABERTURA = { restDisplacementThreshold: 0.0006, restSpeedThreshold: 0.02 } as const;', 'o repouso da abertura a meio ponto');
  tem('{ ...molaIOS(MOLA_DE_ABRIR.resposta, MOLA_DE_ABRIR.amortecimento), ...REPOUSO_DA_ABERTURA }', 'a mola de abrir usa esse repouso');
  tem("if (alvo) { molaDeAbrirAssentou.current = true; marcarNaAbertura('fim'); largarPrevia(); }", 'a prévia sai no fim da mola');
  tem('if (molaDeAbrirAssentou.current) largarPrevia();', 'e quando a música chega depois de a mola assentar');
  assert.ok(!leitor.includes('setTimeout(() => { relogioDaParada'), 'nenhum relógio a largar a prévia');
  // O repouso escolhido acaba a mola aos ~712 ms de mola, com o salto final abaixo de meio ponto.
  {
    const w = (2 * Math.PI) / 0.5, z = 0.82, wd = w * Math.sqrt(1 - z * z), k = z / Math.sqrt(1 - z * z);
    const x = (t: number) => Math.exp(-z * w * t) * (Math.cos(wd * t) + k * Math.sin(wd * t));
    const v = (t: number) => (x(t + 1e-5) - x(t - 1e-5)) / 2e-5;
    let ultimo = 0;
    for (let ms = 0; ms < 3000; ms++) if (Math.abs(x(ms / 1000)) > 0.0006 || Math.abs(v(ms / 1000)) > 0.02) ultimo = ms;
    assert.ok(ultimo + 1 <= 720 && ultimo + 1 >= 690, `a mola de abrir assenta aos ${ultimo + 1} ms`);
  }
  tem('if (!offline) preCarregarCapasGrandes([faixa]);', 'a capa grande pedida no toque');
  tem('const fundo = desfoqueLeve(vista ? (candidatasDaCapaGrande(vista)[0] ?? artVisto) : artVisto, 64);', 'o fundo sempre com o raio da grande');
  assert.match(leitor, /onPress=\{previaSemAStore \? undefined : saveCurrentToLibrary\}/);
  assert.match(leitor, /previaMs=\{previaSemAStore && previa \? \(previa\.durationSeconds \?\? 0\) \* 1000 : null\}/);
  assert.match(leitor, /if \(previaSemAStore\) return;\n\s*if \(deveGuardar\(guardadaAgora\)\)/);
  // Os toques param na folha enquanto a música nova não entra.
  assert.match(leitor, /pointerEvents=\{\(expanded \|\| previaSemAStore\) && !aterrando \? 'auto' : 'none'\}/);
  assert.match(leitor, /\{previaSemAStore \? <View style=\{StyleSheet\.absoluteFill\} onStartShouldSetResponder=\{\(\) => true\} \/> : null\}/);
});

// A espera do playTrack (state/aberturaNoToque.ts): o leitor liberta-a, o toque
// seguinte liberta a do anterior, e um prazo garante que a música nunca fica presa.
{
  const faixa = { source: 'youtube', sourceId: 'abc', title: 'T', artist: 'A' } as any;
  const largar = registarAberturaNoToque(() => true);
  const resolvida = async (p: Promise<void>, ms: number) => Promise.race([p.then(() => true), new Promise<boolean>((r) => setTimeout(() => r(false), ms))]);
  try {
    assert.equal(await resolvida(esperarQueAssente(), 5), true, 'sem abertura no toque, resolve já');
    abrirNoToque(faixa);
    const primeira = esperarQueAssente();
    assert.equal(await resolvida(primeira, 30), false, 'à espera da folha');
    abrirNoToque(faixa);
    assert.equal(await resolvida(primeira, 5), true, 'o toque seguinte liberta o anterior');
    const segunda = esperarQueAssente();
    avisarQueAssentou();
    assert.equal(await resolvida(segunda, 5), true, 'o leitor liberta-a quando a folha assenta');
    abrirNoToque(faixa);
    const sozinha = esperarQueAssente();
    assert.equal(await resolvida(sozinha, PRAZO_DA_ABERTURA_MS + 200), true, 'sem aviso, o prazo liberta-a');
    assert.ok(PRAZO_DA_ABERTURA_MS >= 600 && PRAZO_DA_ABERTURA_MS <= 1200, 'o prazo cobre a abertura e não prende a música');
    registarAberturaNoToque(() => false);
    abrirNoToque(faixa);
    assert.equal(await resolvida(esperarQueAssente(), 5), true, 'recusado no toque (o caminho antigo), não espera');
    console.log('  ok - a espera do playTrack pela folha: libertada pelo leitor, pelo toque seguinte ou pelo prazo');
  } catch (e) {
    falhas++;
    console.error(`  FALHOU - a espera do playTrack pela folha: ${(e as Error).message}`);
  } finally {
    largar();
    avisarQueAssentou();
  }
}

caso('sem música o leitor fica montado, parado, e a seguinte abre no toque (1/12)', () => {
  // O vídeo do João (1/12): depois do X o leitor desmontava-se, e a música seguinte
  // montava-o inteiro no toque: ~650 ms do dedo à capa, com o mini sem capa.
  const ler = (f: string) => readFileSync(new URL(`../${f}`, import.meta.url), 'utf8').replace(/\r\n/g, '\n');
  const leitor = ler('src/components/PlayerRoot.tsx');
  assert.match(leitor, /const ultimaRef = useRef<Track \| null>\(null\);\n\s*if \(current\) ultimaRef\.current = current;/);
  assert.match(leitor, /const faixaDoLeitor = current \?\? previa \?\? ultimaRef\.current;\n\s*const parado = !current && !previa;/);
  // Parado: não se vê, não recebe toques nem o VoiceOver, e o motor não monta.
  assert.match(leitor, /style=\{\[StyleSheet\.absoluteFill, parado && styles\.parado\]\} pointerEvents=\{parado \? 'none' : 'box-none'\}\n\s*accessibilityElementsHidden=\{parado\}/);
  assert.match(leitor, /parado: \{ opacity: 0 \},/);
  assert.match(leitor, /\{isYt && current && <View[^\n]*<YouTubePlayerView track=\{current\} \/>/);
  // A barra da Jam sem música continua lá, e a folha dela é uma só.
  assert.match(leitor, /\{parado \? barraSemMusica : null\}\n\s*<FolhaDaSessao /);
  assert.equal(leitor.match(/<FolhaDaSessao /g)?.length, 2, 'uma no return sem leitor, outra fora da raiz');
  // A prévia sem música na store, e o voo da linha não corre com as molas a meio.
  assert.match(leitor, /const vista: Track \| null = previa && \(!current\n/);
  assert.match(leitor, /entrouNoToque\.current = !st\.current;/);
  assert.match(leitor, /if \(entrouNoToque\.current\) \{ entrouNoToque\.current = false; limparOrigem\(\); return; \}/);
  // O que o leitor desenha é a do leitor; o que age é a da store.
  assert.match(leitor, /const faixaVista = vista \?\? faixaDoLeitor;/);
  assert.match(leitor, /if \(current\) void alternarDownload\(current\);/);
  assert.doesNotMatch(leitor, /current\.artworkUrl|tituloDaFaixa\(current\)|displayArtist\(current\)/);
});

if (falhas) { console.error(`\n${falhas} caso(s) falharam`); process.exit(1); }
console.log('\nTransição do leitor: todos os casos passaram.');
