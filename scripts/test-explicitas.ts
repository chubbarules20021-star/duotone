/**
 * "Allow explicit content" (1/12, `lib/explicitas.ts`): ligada de origem, a app
 * fica como estava; desligada, a clean onde se conhecem as duas versões, e o
 * Radio e as misturas saltam as explícitas que se sabem. A biblioteca não muda.
 *
 * As marcas vêm de respostas reais do YouTube Music (`scripts/fixtures`).
 *
 * Correr: node --experimental-strip-types --import ./scripts/registar-duplos.mjs scripts/test-explicitas.ts
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  definirPermitirExplicitas, eExplicitaConhecida, esquecerMarcas, explicitasDaResposta, explicitasPermitidas,
  marcarExplicitas, semAsMarcadas, TETO_DE_MARCAS, trocasNoSentido,
} from '../src/lib/explicitas.ts';
import { lerCancoes, resultadosDasCancoes } from '../src/lib/cancoesDoYtMusic.ts';
import { esquecerEmMemoria, filtroDeExplicitas, trocarClean } from '../src/state/versoesClean.ts';
import type { Track } from '../src/types.ts';

let falhas = 0;
async function caso(nome: string, fn: () => void | Promise<void>): Promise<void> {
  try { await fn(); console.log(`  ok - ${nome}`); } catch (e) { falhas++; console.error(`  FALHOU - ${nome}\n    ${(e as Error).message}`); }
}
const ler = (f: string) => readFileSync(new URL(`../${f}`, import.meta.url), 'utf8').replace(/\r\n/g, '\n');
const fixture = (nome: string) => JSON.parse(ler(`scripts/fixtures/${nome}`));
const faixa = (id: string, title = id): Track => ({
  source: 'youtube', sourceId: id, title, artist: 'Drake', album: null, artworkUrl: null, durationSeconds: 262,
} as Track);
const ids = (fs: readonly Track[]) => fs.map((f) => f.sourceId);

// O par medido a 9/11: "Laugh Now Cry Later", a clean e a explícita (lib/versoesClean.ts).
const CLEAN = 'zbWpjizpJfI';
const EXPLICITA = 'YZLJ_GWJ5Ag';
const PARES = { [CLEAN]: EXPLICITA };

console.log('\nde origem, nada muda');
await caso('ligada de origem', () => {
  esquecerMarcas();
  assert.equal(explicitasPermitidas(), true);
});
await caso('ligada, os pares continuam a pôr a explícita no lugar da clean (como antes)', () => {
  assert.deepEqual(trocasNoSentido(PARES, true), PARES);
  assert.deepEqual(ids(trocarClean([faixa(CLEAN), faixa('outra')], PARES)), [EXPLICITA, 'outra']);
});
await caso('ligada, o filtro do Radio devolve a lista tal como vem, marcadas incluídas', async () => {
  marcarExplicitas([EXPLICITA, 'marcada123']);
  const filtro = await filtroDeExplicitas();
  const lista = [faixa(EXPLICITA), faixa('marcada123'), faixa('outra')];
  assert.equal(filtro(lista), lista);
});
await caso('ligada, a importação fica com a explícita no empate', () => {
  const cancoes = lerCancoes(fixture('ytmusic-cancoes.json'));
  const primeiro = resultadosDasCancoes(cancoes)[0]!.track.sourceId;
  assert.ok(cancoes.find((c) => c.videoId === primeiro)?.explicita, 'a primeira é explícita');
});

console.log('\ndesligada');
await caso('os pares ao contrário: a explícita dá lugar à clean', () => {
  assert.deepEqual(trocasNoSentido(PARES, false), { [EXPLICITA]: CLEAN });
  assert.deepEqual(trocasNoSentido({ a: 'x', b: 'x' }, false), { x: 'a' }, 'duas clean para a mesma explícita: fica a primeira');
});
await caso('na pesquisa, a explícita conhecida troca-se pela clean, e a clean que já lá está não se repete', () => {
  definirPermitirExplicitas(false);
  assert.deepEqual(ids(trocarClean([faixa(EXPLICITA), faixa('outra')], PARES)), [CLEAN, 'outra']);
  assert.deepEqual(ids(trocarClean([faixa(EXPLICITA), faixa(CLEAN)], PARES)), [CLEAN]);
  const trocada = trocarClean([faixa(EXPLICITA, 'Laugh Now Cry Later')], PARES)[0]!;
  assert.equal(trocada.title, 'Laugh Now Cry Later', 'o mesmo título e artista');
  assert.match(String(trocada.artworkUrl), new RegExp(CLEAN), 'a capa do vídeo novo');
});
await caso('no Radio: a marcada (sem clean conhecida) salta-se, o resto fica', async () => {
  esquecerEmMemoria();
  esquecerMarcas();
  definirPermitirExplicitas(false);
  marcarExplicitas(['marcada123']);
  const filtro = await filtroDeExplicitas();
  // Sem pares guardados neste aparelho de teste: só as marcadas saem.
  assert.deepEqual(ids(filtro([faixa('marcada123'), faixa('outra'), faixa('mais-uma')])), ['outra', 'mais-uma']);
});
await caso('na importação, a clean ganha o empate', () => {
  const cancoes = lerCancoes(fixture('ytmusic-cancoes.json'));
  const primeiro = resultadosDasCancoes(cancoes, false)[0]!.track.sourceId;
  assert.equal(cancoes.find((c) => c.videoId === primeiro)?.explicita, false, 'a primeira é a clean');
  assert.equal(resultadosDasCancoes(cancoes, false).length, cancoes.length, 'nenhuma sai: só muda a ordem');
});

console.log('\nas marcas, das respostas reais do YouTube Music');
await caso('a pesquisa de canções: as mesmas que o leitor de canções já via', () => {
  const resposta = fixture('ytmusic-cancoes.json');
  const doLeitor = lerCancoes(resposta).filter((c) => c.explicita).map((c) => c.videoId).sort();
  assert.deepEqual(explicitasDaResposta(resposta).sort(), doLeitor);
  assert.ok(doLeitor.includes(EXPLICITA));
});
await caso('o rádio de um artista e a página dele também trazem marcas', () => {
  assert.ok(explicitasDaResposta(fixture('ytmusic-mix-do-artista.json')).length >= 5, 'o rádio');
  assert.ok(explicitasDaResposta(fixture('ytmusic-artista-isak.json')).length >= 3, 'a página do artista');
  assert.deepEqual(explicitasDaResposta(fixture('ytmusic-playlist-editorial.json')), [], 'uma lista sem explícitas não marca nada');
});
await caso('as marcas têm teto e esquecem as mais antigas', () => {
  esquecerMarcas();
  marcarExplicitas(Array.from({ length: TETO_DE_MARCAS + 10 }, (_, i) => `v${String(i).padStart(10, '0')}`));
  assert.equal(eExplicitaConhecida('v0000000000'), false);
  assert.equal(eExplicitaConhecida(`v${String(TETO_DE_MARCAS + 9).padStart(10, '0')}`), true);
  assert.deepEqual(semAsMarcadas(['a', 'v0000000011'], (x) => x), ['a']);
  esquecerMarcas();
});

console.log('\nonde se aplica');
await caso('cada resposta do YouTube Music deixa marcas, só com a opção desligada', () => {
  const yt = ler('src/api/ytMusic.ts');
  assert.match(yt, /if \(resposta && !explicitasPermitidas\(\)\) marcarExplicitas\(explicitasDaResposta\(resposta\)\);/);
  assert.equal((yt.match(/comAsMarcas\(/g) ?? []).length >= 7, true, 'pesquisa, páginas, continuação e rádio, no iPhone e no PC');
  assert.match(yt, /resultadosDasCancoes\(lerCancoes\(resposta\), explicitasPermitidas\(\)\)/);
});
await caso('o Radio, o Mix do artista e a Daily mix passam pelo filtro; a biblioteca não', () => {
  assert.match(ler('src/api/radio.ts'), /const semExplicitas = await filtroDeExplicitas\(\);/);
  assert.match(ler('src/api/radio.ts'), /filterSuggestions\(semExplicitas\(pool\)\)/);
  assert.match(ler('src/state/mixDoArtista.ts'), /const faixas = semExplicitas\(montarMixDoArtista\(/);
  assert.match(ler('src/state/misturaDoDia.ts'), /const faixas = semExplicitas\(await misturaDoDia\(/);
  assert.doesNotMatch(ler('src/api/library.ts'), /explicit/i);
});
await caso('a opção nas duas plataformas, lida no arranque e com a frase do que faz', () => {
  assert.match(ler('App.tsx'), /lerPermitirExplicitas\(\);/);
  assert.match(ler('src/screens/SettingsScreen.tsx'), /rotulo=\{ROTULOS\.explicitas\} valor=\{comExplicitas\}/);
  assert.match(ler('src/desktop/paginas/SettingsPage.web.tsx'), /label=\{ROTULOS\.explicitas\}[^\n]+value=\{comExplicitas\} onChange=\{permitirExplicitas\}/);
  assert.match(ler('src/lib/rotulosDasDefinicoes.ts'), /explicitas: 'Allow explicit content'/);
  assert.match(ler('src/lib/efeitoDasDefinicoes.ts'), /where we can tell/, 'não promete o que não faz');
  assert.match(ler('src/lib/prefs.ts'), /return getBool\(KEY_PERMITIR_EXPLICITAS, true\);/, 'ligada de origem');
});

esquecerMarcas();
if (falhas) { console.error(`\n  ${falhas} caso(s) falharam.\n`); process.exit(1); }
console.log('\n  "Allow explicit content": todos os casos passaram.\n');
