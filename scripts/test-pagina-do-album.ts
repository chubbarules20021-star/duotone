/**
 * A página de um álbum no PC (1/12, as escolhas do João na
 * `docs/feedback-musica-maquete.html`): 1-A, uma página como as playlists em vez da
 * janela pequena; 2-A, "Add all to Liked Songs" no menu, com o ♥ a guardar só o
 * álbum; 3, fixar álbuns na lateral. Lê o código como texto (sem montar nada).
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { rotaNoIphone, rotaNoPc } from '../src/lib/destinos.ts';

let falhas = 0;
function caso(nome: string, fn: () => void): void {
  try { fn(); console.log(`  ok - ${nome}`); } catch (e) { falhas++; console.log(`  FALHOU - ${nome}: ${(e as Error).message}`); }
}
const ler = (f: string) => readFileSync(new URL(`../${f}`, import.meta.url), 'utf8').replace(/\r\n/g, '\n');

caso('1-A: abrir um álbum vai para a página dele, nas duas plataformas', () => {
  const disco = { tipo: 'disco' as const, id: 'OLAK5uy_abc', titulo: 'Farewell Concert', artista: 'The Folk Crusaders', ano: '1968', formato: 'Album' };
  assert.deepEqual(rotaNoPc(disco), { name: 'album', id: 'OLAK5uy_abc', titulo: 'Farewell Concert', capa: null, artista: 'The Folk Crusaders', ano: '1968', formato: 'Album' });
  assert.deepEqual(rotaNoIphone(disco), { onde: 'pilha', ecra: 'Album', params: { id: 'OLAK5uy_abc', titulo: 'Farewell Concert', capa: null, artista: 'The Folk Crusaders', ano: '1968', tipo: 'Album' } });
  const biblioteca = ler('src/desktop/paginas/BibliotecaPages.web.tsx');
  assert.match(biblioteca, /const abrirAlbum = async \(album: YtRecommendedPlaylist\) => \{\n[\s\S]{0,300}irPara\(\{\n\s*tipo: 'disco', id: album\.id/);
  assert.match(biblioteca, /const dialogoDoAlbum = null;/, 'a janela pequena saiu');
  assert.match(ler('src/navigation/RootNavigator.web.tsx'), /case 'album': page = <AlbumPage key=\{route\.id\} album=\{route\}/);
  assert.match(ler('src/desktop/casca.web.tsx'), /route\.name === 'albuns' \|\| route\.name === 'album' \? 'playlists'/, 'a lateral acende as Playlists');
});

caso('a página: o cabeçalho das playlists, o artista como link, e as durações', () => {
  const pagina = ler('src/desktop/paginas/AlbumPage.web.tsx');
  assert.match(pagina, /<View style=\{styles\.detailHero\}>/);
  assert.match(pagina, /onPress=\{\(\) => navigate\(\{ name: 'artist', value: artista! \}\)\}/);
  assert.match(pagina, /linhaDeMeta\(faixas\.length, duracao\)/, 'as músicas e o tempo total');
  assert.match(ler('src/desktop/paginas/BibliotecaPages.web.tsx'), /durationSeconds: item\.durationSeconds \?\? null,/, 'a duração do YouTube Music');
});

caso('2-A: o ♥ guarda o álbum; "Add all to Liked Songs" põe as músicas, e marca-as', () => {
  const pagina = ler('src/desktop/paginas/AlbumPage.web.tsx');
  assert.match(pagina, /gostarTodas: 'Add all to Liked Songs'/);
  assert.match(pagina, /const novas = faixas\.filter\(\(t\) => !saved\.isSaved\(t\)\);/, 'as que já lá estão ficam');
  assert.match(pagina, /await guardarMuitasNasGostadas\(novas\);\n\s*for \(const t of novas\) saved\.markSaved\(t, true\);/, 'o markSaved (CLAUDE.md)');
  assert.match(pagina, /alternarAlbumGuardado\(/, 'o ♥ continua a ser o do álbum');
});

caso('3: a página fixa o álbum na lateral (o botão e o menu)', () => {
  const pagina = ler('src/desktop/paginas/AlbumPage.web.tsx');
  assert.match(pagina, /const atalho = \{ tipo: 'album' as const, id: album\.id, nome: titulo, capa/);
  assert.match(pagina, /<BotaoDeFixar atalho=\{atalho\} \/>/);
  assert.match(pagina, /else if \(id === 'fixar'\) useAtalhosDaLateral\.getState\(\)\.alternar\(atalho\);/);
});

if (falhas) { console.error(`\n  ${falhas} caso(s) falharam.\n`); process.exit(1); }
console.log('\n  Página do álbum: todos os casos passaram.\n');
