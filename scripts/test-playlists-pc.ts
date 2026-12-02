/**
 * As Playlists do PC (30/10, passo 2 de `docs/PLANO-ELEVAR-PC.md`): a pesquisa e a
 * ordem da grelha, uma porta só para importar, e a viagem partilhada (o mosaico
 * voa da grelha para o cabeçalho da playlist). A conta é pura
 * (`lib/ordemDasPlaylists.ts`); o resto lê o código como TEXTO.
 *
 * Correr: node --experimental-strip-types --import ./scripts/registar-resolver.mjs scripts/test-playlists-pc.ts
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { filtrarPlaylists, OPCOES_DE_ORDEM, ordenarPlaylists, resumoDasPlaylists } from '../src/lib/ordemDasPlaylists.ts';

let falhas = 0;
function caso(nome: string, fn: () => void): void {
  try { fn(); console.log(`  ok    ${nome}`); }
  catch (e) { falhas++; console.log(`  FALHA ${nome}\n        ${(e as Error).message}`); }
}
// Os finais de linha do Windows (o CI faz checkout com CRLF): tudo em LF.
const ler = (f: string) => readFileSync(f, 'utf8').replace(/\r\n/g, '\n');
const PAGINA = ler('src/desktop/paginas/PlaylistPages.web.tsx');
const VIAGEM = ler('src/desktop/viagem.web.ts');
const CASCA = ler('src/desktop/casca.web.tsx');
const NAVEGADOR = ler('src/navigation/RootNavigator.web.tsx');
const grelha = PAGINA.slice(PAGINA.indexOf('export function PlaylistsPage('), PAGINA.indexOf('export function PlaylistPage('));

const L = (name: string, trackCount: number, colaborativa = false) => ({ name, trackCount, colaborativa });
const lista = [L('Moradia', 50), L('Juice WRLD', 25, true), L('álbum favorito', 37), L('Gym', 37, true), L('Zeca', 12)];

console.log('\na ordem da grelha');
caso('"Recent" é a ordem da loja, sem a mexer, e uma cópia nunca altera a original', () => {
  const copia = ordenarPlaylists(lista, 'recent');
  assert.deepEqual(copia.map((p) => p.name), lista.map((p) => p.name));
  assert.notEqual(copia, lista as unknown);
  ordenarPlaylists(lista, 'az');
  assert.equal(lista[0].name, 'Moradia', 'a lista da loja não se reordena');
});
caso('"A–Z" ignora maiúsculas e acentos', () => {
  assert.deepEqual(ordenarPlaylists(lista, 'az').map((p) => p.name), ['álbum favorito', 'Gym', 'Juice WRLD', 'Moradia', 'Zeca']);
});
caso('"Most songs" põe as maiores primeiro e desempata pelo nome', () => {
  assert.deepEqual(ordenarPlaylists(lista, 'most').map((p) => p.name), ['Moradia', 'álbum favorito', 'Gym', 'Juice WRLD', 'Zeca']);
});
caso('as três opções são as da maquete, por esta ordem', () => {
  assert.deepEqual(OPCOES_DE_ORDEM.map((o) => o.rotulo), ['Recent', 'A–Z', 'Most songs']);
  assert.deepEqual(OPCOES_DE_ORDEM.map((o) => o.id), ['recent', 'az', 'most']);
});

console.log('\na pesquisa e o resumo');
caso('a pesquisa é pelo nome, sem acentos nem maiúsculas, e vazia dá todas', () => {
  assert.deepEqual(filtrarPlaylists(lista, 'album').map((p) => p.name), ['álbum favorito']);
  assert.deepEqual(filtrarPlaylists(lista, 'GYM').map((p) => p.name), ['Gym']);
  assert.equal(filtrarPlaylists(lista, '   ').length, 5);
  assert.equal(filtrarPlaylists(lista, 'zzz').length, 0);
});
caso('o resumo conta as playlists e as colaborativas', () => {
  assert.equal(resumoDasPlaylists(lista), '5 playlists · 2 collaborative');
  assert.equal(resumoDasPlaylists([L('A', 1)]), '1 playlist');
  assert.equal(resumoDasPlaylists([L('A', 1, true)]), '1 playlist · 1 collaborative');
  assert.equal(resumoDasPlaylists([]), '');
});

console.log('\na grelha');
caso('o título leva o resumo, e a barra tem pesquisa e as opções de ordem', () => {
  // 16/11: dentro de uma pasta, o título é o dela.
  assert.match(grelha, /<Page title=\{pasta \?\? 'Playlists'\} subtitle=\{pasta \? FRASES_DAS_PASTAS\.quantas\(visiveis\.length\) : items\.length \? resumoDasPlaylists\(items\) : undefined\}/);
  assert.match(grelha, /<Field icon="search" placeholder="Search playlists" value=\{consulta\} onChangeText=\{setConsulta\} \/>/);
  assert.match(grelha, /<Chips rotulo="Sort playlists" valor=\{ordemDaGrelha\} opcoes=\{OPCOES_DE_ORDEM\} aoMudar=\{setOrdemDaGrelha\} \/>/);
});
caso('a grelha mostra as visíveis (filtradas e ordenadas), e a pesquisa diz "N of M"', () => {
  assert.match(grelha, /const ordenadas = ordenarPlaylists\(filtrarPlaylists\(items, consulta\), ordemDaGrelha\);\n\s+return pasta \? playlistsDaPasta\(ordenadas, pasta\) : ordenadas;/);
  assert.match(grelha, /\{itensDaGrelha\.map\(\(celula\) => \{/);
  assert.match(grelha, /\{visiveis\.length\} of \{items\.length\}/);
});
caso('uma porta só para importar: vai direto à página de importar de qualquer sítio (5/11)', () => {
  assert.ok(!/>YouTube<\/Button>/.test(grelha) && !/>Spotify<\/Button>/.test(grelha), 'sobraram os dois botões');
  assert.match(grelha, /<Button secondary icon="download-outline" onPress=\{\(\) => navigate\(\{ name: 'import' \}\)\}>Import<\/Button>/);
  assert.ok(!/rotulo: 'From YouTube'/.test(grelha), 'o menu com o YouTube e o Spotify saiu: a página percebe o link sozinha');
});
caso('os cartões continuam a ser alvos de largar e a levar o menu do botão direito', () => {
  assert.match(grelha, /ref=\{refDoAlvo\(`cartao-playlist:\$\{item\.id\}`, alvoDaPlaylist\(/);
  assert.match(grelha, /onContextMenu=\{\(\(e: any\) => \{ e\.preventDefault\(\); setOndeMenu\(pontoDoEvento\(e\)\); setMenuAlvo\(item\); \}\) as any\}/);
});

console.log('\na viagem partilhada');
caso('o cartão abre a playlist com o mosaico a viajar, e o cabeçalho é onde ele chega', () => {
  assert.match(grelha, /onPress=\{\(\) => viajar\(retratoDe\(RETRATO\.playlist\(item\.id\)\), \(\) => navigate\(\{ name: 'playlist', id: item\.id, title: item\.name \}\)\)\}/);
  // 8/11: o mosaico que parte leva o brilho de metal; o do cabeçalho passou a 220 (o da maquete).
  assert.match(grelha, /<View ref=\{guardarRetrato\(RETRATO\.playlist\(item\.id\)\) as any\} \{\.\.\.marcar\('brilho'\)\} style=\{styles\.retratoDoCartao\}><PlaylistArtwork/);
  assert.match(PAGINA, /<View style=\{\{ viewTransitionName: NOME_DO_RETRATO \} as any\}><PlaylistArtwork artworks=\{artworks\} lado=\{220\} \/><\/View>/);
});

console.log('\nos cartões e a página com vida (8/11, o resto da maquete de 30/10)');
caso('o cartão: a cor da playlist por trás, e o play no canto do mosaico (só com músicas)', () => {
  assert.match(grelha, /<AuraDaPlaylist capa=\{item\.artworks\[0\] \?\? null\} \/>/);
  assert.match(grelha, /\{item\.trackCount > 0 \? <PlayDoCartao aoTocar=\{\(\) => void tocarSemAbrir\(item, 'tocar', notify\)\} rotulo=\{`Play \$\{item\.name\}`\} \/> : null\}/);
  assert.match(PAGINA, /useCorDoAmbiente\(capaParaLista\(capa\)\)/, 'a cor sai da 16:9, sem as barras pretas');
});
caso('o mosaico abre-se com o rato no cartão, só com transform, e parado com menos movimento', () => {
  const comum = ler('src/desktop/paginas/comum.web.tsx');
  for (const q of ['te', 'td', 'be', 'bd', 'e', 'd']) assert.match(comum, new RegExp(`${q}: marcar\\('mosaico-quadro', 'mq-${q}'\\)`));
  const casca = ler('src/desktop/casca.web.tsx');
  // 24/11 (a maquete "Hover dos Albums e das Playlists"): os quadros soltam-se 5 px, com
  // os seus cantos, um a seguir ao outro, e a moldura escura apaga-se e já não os corta.
  assert.match(casca, /\[data-dt~="cartao"\]:hover \[data-dt~="mq-te"\]\{ transform: translate\(-5px, -5px\); border-radius: 13px 8px 8px 8px; \}/);
  assert.match(casca, /\[data-dt~="cartao"\]:hover \[data-dt~="mq-bd"\]\{ transform: translate\(5px, 5px\); border-radius: 8px 8px 13px 8px; transition-delay: 90ms; \}/);
  assert.match(casca, /\[data-dt~="cartao"\]:hover \[data-dt~="mosaico-img"\]\{ transform: scale\(1\.05\); \}/);
  assert.match(casca, /\[data-dt~="mosaico-quadro"\]\{ transition: transform 600ms var\(--dt-curva\), border-radius 600ms var\(--dt-curva\), box-shadow 600ms var\(--dt-curva\); \}/);
  assert.match(casca, /\[data-dt~="mosaico"\]\{ overflow: visible !important;/);
  assert.match(casca, /\[data-dt~="cartao"\]:hover \[data-dt~="mosaico"\]\{ background-color: transparent !important; border-color: transparent !important; box-shadow: none !important; \}/);
  assert.equal((comum.match(/<View \{\.\.\.marcar\('mosaico'\)\} style=\{mosaico\}>/g) ?? []).length, 2, 'as duas formas do mosaico têm a marca');
  // A pasta dos Albums abre-se como a "Separar" da maquete.
  assert.match(casca, /\[data-dt~="cartao"\]:hover \[data-dt~="pasta-capa"\], \[data-dt~="cartao"\]:focus-visible \[data-dt~="pasta-capa"\]\{\n\s*opacity: 1; transform: translate\(var\(--dx\), var\(--dy\)\) rotate\(var\(--rodar-aberta\)\); \}/);
  assert.match(ler('src/components/PastaDosAlbuns.web.tsx'), /data-dt="pasta-capa"/);
  assert.match(casca, /prefers-reduced-motion: reduce\)\{\s+\[data-dt~="cartao"\]:hover \[data-dt~="mosaico-quadro"\], \[data-dt~="cartao"\]:hover \[data-dt~="mosaico-img"\]\{ transform: none; \}/);
});
caso('a página de uma playlist: a cor da capa no topo, a entrar devagar', () => {
  assert.match(PAGINA, /<View style=\{styles\.paginaDaPlaylist\}><LavagemDaPlaylist capa=\{artworks\[0\] \?\? null\} \/><ContentScroll/);
  const casca = ler('src/desktop/casca.web.tsx');
  assert.match(casca, /\[data-dt~="lavagem-da-playlist"\]\{ animation: dt-lavagem 600ms/);
});
caso('só viaja com a API, com a janela à vista e sem "menos movimento"; senão navega como sempre', () => {
  assert.match(VIAGEM, /typeof \(document as ComViagem\)\.startViewTransition !== 'function'\) return false;/);
  assert.match(VIAGEM, /document\.visibilityState !== 'visible'\) return false;/);
  assert.match(VIAGEM, /return !window\.matchMedia\?\.\('\(prefers-reduced-motion: reduce\)'\)\.matches;/);
  assert.match(VIAGEM, /if \(!origem \|\| aChegar \|\| !podeViajar\(\)\) \{ mudar\(\); return; \}/);
});
caso('a promessa da viagem espera pela rota nova (a transição do React é assíncrona), com um prazo', () => {
  assert.match(VIAGEM, /export const ESPERA_MAXIMA_MS = 2500;/);
  assert.match(VIAGEM, /const prazo = setTimeout\(cumprir, ESPERA_MAXIMA_MS\);/);
  assert.match(NAVEGADOR, /useEffect\(\(\) => \{ viagemChegou\(\); \}, \[route\]\);/);
  assert.match(NAVEGADOR, /import \{ viagemChegou, voltarViajando \} from '\.\.\/desktop\/viagem\.web';/);
});
caso('o nome sai do cartão e a marca da raiz também, aconteça o que acontecer', () => {
  assert.match(VIAGEM, /origem\.style\.removeProperty\('view-transition-name'\);\n\s+if \(esta === viagemAtual\) \{ raiz\.removeAttribute\('data-viagem'\); aChegar = null; \}/);
  assert.match(VIAGEM, /void t\.finished\.then\(limpar, limpar\);/);
  assert.match(VIAGEM, /\} catch \{\n\s+limpar\(\);\n\s+mudar\(\);/);
});
caso('o CSS: o mosaico com a mola ENTRADA (a da página que sobe), a raiz esbate-se depressa, e a página nova chega calada (marca na página, não em `html[data-viagem]`)', () => {
  assert.match(CASCA, /::view-transition-group\(portrait\)\{ animation-duration: var\(--dt-entrada-ms\); animation-timing-function: var\(--dt-entrada\); \}/);
  assert.match(CASCA, /::view-transition-old\(root\), ::view-transition-new\(root\)\{ animation-duration: 220ms; \}/);
  assert.match(CASCA, /\[data-dt~="pagina"\]\[data-chegada="calada"\],/);
  assert.match(CASCA, /::view-transition-group\(\*\), ::view-transition-old\(\*\), ::view-transition-new\(\*\)\{ animation: none !important; \}/);
});
caso('nada de backdrop-filter, e o `viewTransitionName` só no cabeçalho da playlist', () => {
  assert.ok(!/backdrop-?[fF]ilter/.test(VIAGEM));
  assert.equal((PAGINA.match(/viewTransitionName/g) ?? []).length, 1);
});

if (falhas) { console.log(`\n${falhas} falha(s)`); process.exit(1); }
console.log('\ntudo certo');
