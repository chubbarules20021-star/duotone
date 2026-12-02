/**
 * A página de um artista com uma lista só, "Songs" (src/lib/musicasDoArtista.ts,
 * 20/10): as tuas primeiro e marcadas, depois as outras dele, e o cabeçalho sem
 * "0 songs". E o álbum da biblioteca sem "Album · 0 songs". Depois a variante A
 * de docs/artista-maquete.html: uma página por secções, com os fãs, as músicas
 * à vista e "See all songs", a discografia partida e os "Fans also like".
 *
 * Correr: node --experimental-strip-types scripts/test-musicas-do-artista.ts
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  discografia, fasDoArtista, legendaDoDisco, metaDoAlbum, metaDoArtista, musicasAVista, musicasDoArtista,
  MUSICAS_A_VISTA, MUSICAS_NA_GRELHA, parecidosAVista, tituloParaComparar, tuasPrimeiro,
} from '../src/lib/musicasDoArtista.ts';
import { ordenarMusicasDoArtista } from '../src/lib/ordemDoArtista.ts';

let falhas = 0;
function caso(nome: string, fn: () => void): void {
  try { fn(); console.log(`  ok - ${nome}`); }
  catch (e) { falhas++; console.error(`  FALHOU - ${nome}\n    ${(e as Error).message}`); }
}
const ler = (f: string) => readFileSync(new URL(`../${f}`, import.meta.url), 'utf8').replace(/\r\n/g, '\n');
const t = (id: string) => ({ source: 'youtube', sourceId: id });

console.log('\nas regras');
caso('as tuas primeiro, pela ordem delas, e depois as dele', () => {
  const lista = musicasDoArtista([t('b'), t('a')], [t('z'), t('y')]);
  assert.deepEqual(lista.map((x) => x.sourceId), ['b', 'a', 'z', 'y']);
});
caso('uma que é tua e também está nas dele aparece uma vez, no sítio das tuas', () => {
  const lista = musicasDoArtista([t('a')], [t('z'), t('a'), t('a')]);
  assert.deepEqual(lista.map((x) => x.sourceId), ['a', 'z']);
});
caso('juntas, obedecem à ordem escolhida: uma dele mais nova passa à frente das tuas (16/11)', () => {
  const ano: Record<string, number> = { a: 2023, b: 2024, z: 2026 };
  const info = (x: { sourceId: string }) => (ano[x.sourceId] ? { ano: ano[x.sourceId] } : null);
  const lista = ordenarMusicasDoArtista(musicasDoArtista([t('a'), t('b')], [t('z'), t('y')]), 'recentes', info as any);
  assert.deepEqual(lista.map((x) => x.sourceId), ['z', 'b', 'a', 'y'], 'sem ano vai para o fim');
});
caso('o cabeçalho só diz quantas são tuas, e só quando se sabe e são', () => {
  assert.equal(metaDoArtista(0, false), null, 'nada de "0 songs"');
  assert.equal(metaDoArtista(5, true), null, 'ainda a ler a biblioteca');
  assert.equal(metaDoArtista(1, false), '1 song in your library');
  assert.equal(metaDoArtista(12, false), '12 songs in your library');
});
caso('os fãs leem-se curtos, e juntam-se às tuas por baixo do nome', () => {
  assert.equal(fasDoArtista(5_100_000), '5.1M fans');
  assert.equal(fasDoArtista(2_000_000), '2M fans');
  assert.equal(fasDoArtista(820_400), '820K fans');
  assert.equal(fasDoArtista(1_540), '1.5K fans');
  assert.equal(fasDoArtista(940), '940 fans');
  for (const nada of [0, -3, null, undefined, NaN]) assert.equal(fasDoArtista(nada), null, String(nada));
  assert.equal(metaDoArtista(3, false, 5_100_000), '5.1M fans · 3 songs in your library');
  assert.equal(metaDoArtista(0, false, 5_100_000), '5.1M fans', 'sem "0 songs" mesmo com fãs');
  assert.equal(metaDoArtista(3, true, 940), '940 fans', 'a ler a biblioteca: só os fãs');
});
caso('cinco à vista, e todas depois de "See all songs"', () => {
  const lista = ['a', 'b', 'c', 'd', 'e', 'f', 'g'];
  assert.equal(MUSICAS_A_VISTA, 5);
  assert.deepEqual(musicasAVista(lista, false), ['a', 'b', 'c', 'd', 'e']);
  assert.deepEqual(musicasAVista(lista, true), lista);
  assert.deepEqual(musicasAVista(lista, false, 10), lista, 'o PC mostra dez');
  assert.notEqual(musicasAVista(lista, true), lista, 'uma cópia, não a mesma lista');
});
caso('a discografia: álbuns de um lado, singles e EPs do outro, cada um pela ordem', () => {
  const d = (id: string, tipo: string, ano: string | null = null) => ({ id, tipo, ano });
  const { albuns, singles } = discografia([d('a', 'Album', '2024'), d('s', 'Single', '2023'), d('e', ' EP '), d('b', ''), d('m', 'Mixtape')]);
  assert.deepEqual(albuns.map((x) => x.id), ['a', 'b', 'm'], 'o que não diz Single nem EP conta como álbum');
  assert.deepEqual(singles.map((x) => x.id), ['s', 'e']);
  assert.equal(legendaDoDisco(d('a', 'Album', '2024')), '2024 · Album');
  assert.equal(legendaDoDisco(d('s', 'Single')), 'Single', 'sem ano, só o tipo');
  assert.equal(legendaDoDisco(d('b', '  ', '2020')), '2020 · Album', 'sem tipo, "Album"');
});
caso('"Fans also like": sem o próprio, sem repetidos nem vazios, e no máximo seis', () => {
  const chave = (n: string) => n.trim().toLowerCase();
  const nomes = ['Isak', 'Bon Iver', 'bon iver', '', 'Sufjan', 'A', 'B', 'C', 'D', 'E'].map((nome) => ({ nome }));
  assert.deepEqual(parecidosAVista(nomes, 'ISAK', chave), ['Bon Iver', 'Sufjan', 'A', 'B', 'C', 'D']);
  assert.deepEqual(parecidosAVista(nomes, 'Isak', chave, 2), ['Bon Iver', 'Sufjan']);
  assert.deepEqual(parecidosAVista([], 'Isak', chave), []);
});
caso('o álbum diz "Album" até haver músicas, e o singular conta', () => {
  assert.equal(metaDoAlbum(0, false), 'Album');
  assert.equal(metaDoAlbum(7, true), 'Album');
  assert.equal(metaDoAlbum(1, false), 'Album · 1 song');
  assert.equal(metaDoAlbum(9, false), 'Album · 9 songs');
});

console.log('\nligado nas duas páginas');
const iphone = ler('src/screens/LibraryGroupScreen.tsx');
const pc = ler('src/desktop/paginas/BibliotecaPages.web.tsx');
caso('uma página por secções, sem separadores, nos dois lados', () => {
  // iPhone (23/10, docs/artista-ios-maquete.html): Top Songs numa grelha, o
  // último lançamento em destaque, a discografia, os parecidos e o About.
  assert.match(iphone, /<CabecalhoDaSeccao titulo=\{semDiscografia \? 'Songs' : 'Top Songs'\} aoCarregar=/);
  assert.match(iphone, /<GrelhaDeMusicas musicas=\{musicasAVista\(musicas, false, MUSICAS_NA_GRELHA\)\} renderLinha=\{linhaDaGrelha\} \/>/);
  // 8/11: os discos ganharam o toque longo (o menu do disco, `test-menu-do-lancamento.ts`).
  assert.match(iphone, /<LancamentoEmDestaque album=\{pagina\.maisRecente\} aoAbrir=\{abrirDisco\} aoSegurar=\{setDiscoComMenu\} \/>/);
  assert.match(iphone, /<DiscosDoArtista titulo="Albums" discos=\{discos\.albuns\}/);
  assert.match(iphone, /<DiscosDoArtista titulo="Singles & EPs" discos=\{discos\.singles\} aoAbrir=\{abrirDisco\} aoSegurar=\{setDiscoComMenu\} lado=\{136\} \/>/);
  assert.match(iphone, /<ParecidosDoArtista nomes=\{vizinhanca\.parecidos\}/);
  assert.match(iphone, /\{fas \? <SobreOArtista foto=\{capaDoArtista\} fas=\{fas\} numeros=\{numerosDoArtista\} \/> : null\}/, 'o About só com os fãs');
  assert.doesNotMatch(iphone, /UltimoLancamento|See all songs|setTodas/, 'iPhone: a caixa colada aos botões e o botão grande saíram');
  // Sem discografia, as músicas vão todas numa lista (23/10, a página acabava nas Top Songs).
  assert.match(iphone, /const semDiscografia = canalRespondeu && !aCarregarOutras && !pagina\?\.maisRecente && !discos\.albuns\.length && !discos\.singles\.length;/);
  assert.match(iphone, /: semDiscografia \? musicas\.map\(\(t\) => <React\.Fragment key=\{`\$\{t\.source\}:\$\{t\.sourceId\}`\}>\{linhaDaGrelha\(t\)\}<\/React\.Fragment>\)/);
  // PC (23/10, variante A de docs/artista-pc-maquete.html): todas as músicas e
  // uma coluna parada com o último lançamento, a discografia e os parecidos.
  assert.match(pc, /<Text style=\{artistStyles\.tituloDaSeccao\}>Songs<\/Text>/);
  assert.match(pc, /\{discos\.albuns\.map\(\(a\) => <Pressable key=\{a\.id\} onPress=\{\(\) => void abrirAlbum\(a\)\}/);
  assert.match(pc, /\{discos\.singles\.map\(\(a\) => <Pressable key=\{a\.id\} onPress=\{\(\) => void abrirAlbum\(a\)\}/);
  assert.match(pc, />Fans also like<\/Text>/);
  assert.match(pc, /coluna: \{\n\s+width: 330, flexShrink: 0, position: 'sticky', top: ESP\.lg,/, 'a coluna fica parada ao rolar');
  assert.doesNotMatch(pc, /<Page title="Artist"/, 'sem o título por cima da foto');
  for (const [nome, s] of [['iPhone', iphone], ['PC', pc]] as const) {
    assert.doesNotMatch(s, /'In your library', 'heart|\['library', 'In your library'\]|More songs'|More tracks'/, `${nome}: separador antigo`);
    assert.doesNotMatch(s, /\['songs', 'Songs'|\['albums', 'Albums'|setSeparador|setActiveTab/, `${nome}: os separadores Songs/Albums`);
  }
});
caso('doze na grelha do iPhone (todas no "›") e todas no PC, e o Play toca a página toda', () => {
  assert.equal(MUSICAS_NA_GRELHA, 12);
  // O "›" das Top Songs abre a folha com todas, com a ordem e a pesquisa.
  assert.match(iphone, /setVerTodas\(true\)/);
  assert.match(iphone, /<MusicasDoArtistaSheet[\s\S]{0,120}musicas=\{musicas\}/);
  const folha = ler('src/components/MusicasDoArtistaSheet.tsx');
  assert.match(folha, /correspondeAPesquisa\(q, tituloDaFaixa\(t\), displayArtist\(t\), t\.album\)/, 'a pesquisa é em memória');
  // 16/11: uma lista só, sem "In your library" e "More from" à parte.
  assert.doesNotMatch(folha, /In your library · |More from \$\{nome\}/);
  assert.match(folha, /<TrackActionsSheet visible=\{!!acao\}/, 'o menu de uma música abre dentro da folha');
  assert.match(iphone, /const tocarDaPagina = useCallback\(\(t: Track\) => tocarMusica\(t, musicas, true, undefined, origemDaPagina\)/,
    'iPhone: uma linha (da grelha ou da folha) toca a página toda');
  // No PC estão todas na tabela (que monta ao rolar), sem "See all", com um
  // filtro em memória, numa lista só (16/11: sem a linha "More from" entre as tuas e as dele).
  assert.match(pc, /<TrackTable plain colunaDoArtista=\{false\} showSavedBadge nasPlaylists=\{soNasPlaylists\} tracks=\{musicasFiltradas\}/);
  assert.match(pc, /correspondeAPesquisa\(q, tituloDaFaixa\(t\), displayArtist\(t\), t\.album\)/);
  assert.doesNotMatch(pc, /divisoria=|tuasNaLista/);
  assert.doesNotMatch(pc, /See all \$\{musicas\.length\} songs|MUSICAS_A_VISTA_NO_PC|setTodas/);
  assert.match(pc, /props\.tocarMusica\(t, musicas, undefined, \{ tipo: 'artista', nome: name \}\)/, 'PC: uma linha toca a página toda');
});
caso('os fãs e os parecidos pela vizinhança confirmada, e os parecidos abrem a página deles', () => {
  const hook = ler('src/hooks/useVizinhancaDoArtista.ts');
  assert.match(hook, /vizinhancaConfirmada\(nome, provas\)/, 'com as tuas como prova, e não só pelo nome');
  assert.match(hook, /if \(!pronta \|\| !nome\) return;/, 'espera pela biblioteca');
  assert.match(iphone, /useVizinhancaDoArtista\(name, tracks, type === 'artist' && !loading\)/);
  assert.match(pc, /useVizinhancaDoArtista\(name, tracks, !data\.loading\)/);
  assert.match(iphone, /navigation\.push\('LibraryGroup', \{ type: 'artist', name: n, capa: f \}\)/, 'com a foto que se tocou');
  assert.match(pc, /irPara\(\{ tipo: 'artista', nome: n \}\)/);
});
caso('uma lista só, pela ordem escolhida, e as dele só quando a fonte certa responde (16/11)', () => {
  assert.match(iphone, /ordenar\(musicasDoArtista\(tracks, aCarregarOutras \? \[\] : otherTracks, \(t\) => tituloDaFaixa\(t\)\)\)/);
  // 27/11: a lista aparece uma vez, inteira -- o esqueleto até a fonte certa responder.
  assert.match(iphone, /const aCarregarOutras = type === 'artist' && !doCanal && \(!canalRespondeu \|\| loadingYtTracks\);/);
  assert.match(iphone, /const waiting = loading \|\| aCarregarOutras;/);
  assert.match(iphone, /const \[loadingYtTracks, setLoadingYtTracks\] = useState\(type === 'artist'\);/, 'a pesquisa começa a carregar');
  assert.match(iphone, /if \(lidaPara\.current !== `\$\{type\}:\$\{name\}`\) setLoading\(true\);/, 'ao voltar, sem esqueleto nem pedir o canal outra vez');
  assert.match(pc, /ordenarMusicasDoArtista\(musicasDoArtista\(tracks, aProcurarMusicas \? \[\] : outrasSemRepetir, \(t\) => tituloDaFaixa\(t\)\), ordem, infoDaFaixa\)/);
  assert.match(iphone, /<TrackRow track=\{t\} showSavedBadge acompanharATocar mostrarDuracao=\{false\}/, 'iPhone: as tuas marcadas');
  assert.match(pc, /<TrackTable plain colunaDoArtista=\{false\} showSavedBadge nasPlaylists=\{soNasPlaylists\} tracks=\{musicasFiltradas\}/, 'PC: as tuas marcadas');
});
caso('nenhum cabeçalho diz "0 songs" ou "0 saved tracks"', () => {
  assert.match(iphone, /const tuas = !loading && tracks\.length > 0 \? `\$\{tracks\.length\} in your library` : null;/);
  assert.match(iphone, /<CapaDoArtista nome=\{name\} foto=\{capaDoArtista\} fas=\{fas\} tuas=\{tuas\}/);
  assert.match(iphone, /subtitle=\{metaDoAlbum\(tracks\.length, loading\)\}/);
  assert.match(pc, /metaDoArtista\(tracks\.length, data\.loading, vizinhanca\.fas\)/);
  assert.doesNotMatch(pc, /saved \{tracks\.length === 1 \? 'track' : 'tracks'\}/);
  assert.doesNotMatch(iphone, /`Album · \$\{tracks\.length\} songs`/);
  assert.match(ler('src/components/CabecalhoDaPlaylist.tsx'), /\{meta === null \? null : <(?:Text|TextoQueRola)(?: key=\{[^}]+\})? style=\{styles\.meta\}/);
});

caso('a foto do cabeçalho abre a cobrir, e não num quadrado ao centro (26/10)', () => {
  // A foto pequena da grelha segura o lugar enquanto a grande chega; o
  // `placeholderContentFit` do expo-image é 'scale-down' de origem, e ela
  // ficava um quadrado ao centro até a grande "ampliar".
  const capa = ler('src/components/SeccoesDoArtista.tsx');
  const imagem = capa.slice(capa.indexOf('placeholder={{ uri: fotoNoTamanho(foto, 250) }}'));
  assert.match(imagem.slice(0, 300), /contentFit="cover"[\s\S]*placeholderContentFit="cover"/);
});

console.log('\nsem músicas repetidas (30/11, a captura do João: o Playboi Carti no PC)');
// A lista da captura: a mesma música do single e do álbum (ids diferentes), uma tua e a dele.
const m = (id: string, title: string, durationSeconds: number | null) => ({ source: 'youtube', sourceId: id, title, durationSeconds });
const titulo = (x: { title: string }) => x.title;
caso('a mesma música do single e do álbum entra uma vez; a tua fica no lugar da dele', () => {
  const tuas = [m('t1', '@ MEH', 168), m('t2', 'RATHER LIE', 210), m('t3', 'Over', 167)];
  const dele = [
    m('d1', '@ MEH', 167), m('d2', 'Meh', 119), m('d3', 'RATHER LIE', 210),
    m('d4', 'Rockstar Made', 194), m('d5', 'Rockstar Made', 194),
    m('d6', 'ALL RED', 149), m('d7', 'ALL RED', 149),
    m('d8', 'FlatBed Freestyle', 195), m('d9', 'FlatBed Freestyle', 194),
    m('d10', 'Over', 167), m('d11', 'Choppa (feat. A$AP Rocky)', 127), m('d12', 'Choppa', 127),
  ];
  const lista = musicasDoArtista(tuas, dele, titulo);
  assert.deepEqual(lista.map((x) => x.sourceId), ['t1', 't2', 't3', 'd2', 'd4', 'd6', 'd8', 'd11']);
});
caso('"Meh" e "@ MEH" são duas músicas: o mesmo título para comparar, durações longe', () => {
  assert.equal(tituloParaComparar('@ MEH'), tituloParaComparar('Meh'));
  const lista = musicasDoArtista([], [m('a', '@ MEH', 168), m('b', 'Meh', 119)], titulo);
  assert.equal(lista.length, 2);
});
caso('as versões ficam: Remix, Live e Slowed são outra música, mesmo com a mesma duração', () => {
  const lista = musicasDoArtista([], [m('a', 'Over', 167), m('b', 'Over (Remix)', 167), m('c', 'Over - Live', 168), m('d', 'Over (Slowed)', 167)], titulo);
  assert.equal(lista.length, 4);
});
caso('os convidados não fazem outra música; acentos e maiúsculas também não', () => {
  assert.equal(tituloParaComparar('Choppa (feat. A$AP Rocky)'), tituloParaComparar('Choppa'));
  assert.equal(tituloParaComparar('Song [with Someone]'), tituloParaComparar('song'));
  assert.equal(tituloParaComparar('Canção feat. Alguém'), tituloParaComparar('CANCAO'));
  assert.equal(tituloParaComparar('Without Me'), 'withoutme', '"with" só conta como convidado dentro de parênteses');
  assert.equal(tituloParaComparar('東京'), '', 'sem nada para comparar');
});
caso('o R.I.P. do Playboi Carti: 3:09 e 3:13 são a mesma (a folga é 6 s); o Meh e o @ MEH não', () => {
  assert.equal(musicasDoArtista([m('a', 'R.I.P.', 189)], [m('b', 'R.I.P.', 193)], titulo).length, 1);
  assert.equal(musicasDoArtista([], [m('a', '@ MEH', 168), m('b', 'Meh', 119)], titulo).length, 2);
});
caso('quem produziu e as marcas do vídeo também não (30/11, o Lil Uzi Vert e o Crestside)', () => {
  assert.equal(tituloParaComparar('Do What I Want [Produced By Maaly Raw & Don Cannon]'), tituloParaComparar('Do What I Want'));
  assert.equal(tituloParaComparar('Erase Your Social (prod. Don Cannon)'), tituloParaComparar('Erase Your Social'));
  assert.equal(tituloParaComparar('Crestside (Remix) (Official Video) (ft. Slimmy B)'), tituloParaComparar('Crestside (Remix) (Lyric Video) (feat. Slimmy B)'));
  assert.equal(tituloParaComparar('Patek [Explicit]'), tituloParaComparar('Patek'));
  assert.notEqual(tituloParaComparar('Crestside (Remix)'), tituloParaComparar('Crestside'), 'o Remix continua a ser outra');
  assert.notEqual(tituloParaComparar('Video Games'), tituloParaComparar('Games'), 'só entre parênteses');
  const lista = musicasDoArtista([], [
    m('a', 'Do What I Want [Produced By Maaly Raw & Don Cannon]', 176), m('b', 'Do What I Want', 176),
    m('c', 'Erase Your Social [Produced By Don Cannon]', 201), m('d', 'Erase Your Social', 200),
    m('e', 'The Way Life Goes (feat. Oh Wonder)', 222), m('f', 'The Way Life Goes [Remix] (feat. Nicki Minaj)', 269),
  ], titulo);
  assert.deepEqual(lista.map((x) => x.sourceId), ['a', 'c', 'e', 'f']);
});
caso('as tuas também se juntam (a gostada e a da playlist), e sem duração ou sem título não se compara', () => {
  // 30/11, terceira volta: o "ILoveUIHateU" gostado e o da playlist "Whole Lotta Red".
  const tuas = musicasDoArtista([m('a', 'ILoveUIHateU', 136), m('b', 'ILoveUIHateU', 136)], [], titulo);
  assert.deepEqual(tuas.map((x) => x.sourceId), ['a'], 'fica a primeira, a gostada');
  assert.equal(musicasDoArtista([m('a', 'Over', 167), m('b', 'Over (Remix)', 167)], [], titulo).length, 2, 'uma versão a sério tem outro título');
  assert.equal(musicasDoArtista([], [m('a', 'Over', null), m('b', 'Over', 167)], titulo).length, 2);
  assert.equal(musicasDoArtista([], [m('a', '東京', 200), m('b', '東京', 200)], titulo).length, 2);
  assert.equal(musicasDoArtista([], [m('a', 'Over', 167), m('b', 'Over', 167)]).length, 2, 'sem tituloDe, como antes');
});
caso('as duas páginas dão o título ao juntar (PC e iPhone)', () => {
  assert.match(ler('src/desktop/paginas/BibliotecaPages.web.tsx'), /musicasDoArtista\(tracks, aProcurarMusicas \? \[\] : outrasSemRepetir, \(t\) => tituloDaFaixa\(t\)\)/);
  assert.match(ler('src/screens/LibraryGroupScreen.tsx'), /musicasDoArtista\(tracks, aCarregarOutras \? \[\] : otherTracks, \(t\) => tituloDaFaixa\(t\)\)/);
});

caso('as tuas em cima, e depois o resto, cada grupo pela ordem escolhida (1/12, o B1)', () => {
  // O João: "abrir a página normal do artista, os que já tens em playlist ou favoritos em cima e depois o resto".
  const lista = ['a', 'B', 'c', 'D', 'e'];
  const tuas = new Set(['B', 'D']);
  assert.deepEqual(tuasPrimeiro(lista, (t) => tuas.has(t)), ['B', 'D', 'a', 'c', 'e']);
  assert.deepEqual(tuasPrimeiro(lista, () => false), lista, 'sem tuas, a ordem de sempre');
  assert.deepEqual(tuasPrimeiro([] as string[], () => true), []);
  const lerFicheiro = (f: string) => readFileSync(new URL(`../${f}`, import.meta.url), 'utf8').replace(/\r\n/g, '\n');
  const pc = lerFicheiro('src/desktop/paginas/BibliotecaPages.web.tsx');
  assert.match(pc, /const musicas = useMemo\(\(\) => tuasPrimeiro\(\n\s*ordenarMusicasDoArtista\(musicasDoArtista\(tracks,/, 'o PC ordena e põe as tuas em cima');
  assert.match(pc, /\(t\) => chavesDaBiblioteca\.has\(`\$\{t\.source\}:\$\{t\.sourceId\}`\)\),/, 'as tuas são as da biblioteca (gostadas e playlists)');
  assert.match(lerFicheiro('src/desktop/ui.web.tsx'), /nasPlaylists\.has\(`\$\{track\.source\}:\$\{track\.sourceId\}`\) && <Ionicons name="list" size=\{11\} color=\{COR\.texto\} accessibilityLabel="In your playlists" \/>/, 'a marca das que só estão numa playlist');
  assert.match(lerFicheiro('src/screens/LibraryGroupScreen.tsx'), /return tuasPrimeiro\(ordenar\(musicasDoArtista\(tracks, aCarregarOutras \? \[\] : otherTracks, \(t\) => tituloDaFaixa\(t\)\)\),/, 'o iPhone também');
});

if (falhas) { console.error(`\n  ${falhas} caso(s) falharam.\n`); process.exit(1); }
console.log('\n  Todos os casos passaram.\n');
