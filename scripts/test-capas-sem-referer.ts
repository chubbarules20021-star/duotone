/**
 * As capas dos álbuns e das playlists no PC vão SEM Referer (1/12).
 *
 * Vêm do `yt3/lh3.googleusercontent.com`, que responde 429 aos pedidos com o
 * Referer da app; o `Image` do react-native-web não deixa mudar a política, e no
 * Tauri o filtro do `webview.rs` nunca se provou. Com o `Image`, a capa do álbum
 * "aparecia um segundo e desaparecia" (o feedback de 1/12). Lê-se como TEXTO.
 *
 * Correr: node --experimental-strip-types scripts/test-capas-sem-referer.ts
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const ler = (f: string) => readFileSync(new URL(`../${f}`, import.meta.url), 'utf8').replace(/\r\n/g, '\n');
let falhas = 0;
function caso(nome: string, fn: () => void) {
  try { fn(); console.log(`  ok - ${nome}`); }
  catch (e: any) { falhas++; console.error(`  FALHOU - ${nome}\n    ${e.message}`); }
}

const comum = ler('src/desktop/paginas/comum.web.tsx');
const atalhos = ler('src/desktop/AtalhosNaLateral.web.tsx');

caso('a capa das playlists e dos álbuns (PlaylistArtwork) é um <img> sem Referer', () => {
  assert.match(comum, /function ImagemSemReferer[\s\S]*?<img src=\{uri\} alt="" referrerPolicy="no-referrer"/);
  assert.ok(!/<Image\b/.test(comum), 'nenhum Image do react-native-web nas capas');
  assert.equal((comum.match(/<ImagemSemReferer /g) ?? []).length, 3, 'a capa única (com e sem barras) e cada quadro do mosaico');
});
caso('a página do álbum passa à capa da primeira música quando a do disco falha', () => {
  const album = ler('src/desktop/paginas/AlbumPage.web.tsx');
  assert.match(album, /<PlaylistArtwork artworks=\{capa \? \[capa\] : \[\]\} lado=\{220\} aoFalhar=\{capaFalhou\} \/>/);
});
caso('os fixados da lateral também vão sem Referer', () => {
  assert.equal((atalhos.match(/<img src=\{capa\} alt="" referrerPolicy="no-referrer"/g) ?? []).length, 2);
  assert.ok(!/<Image\b/.test(atalhos), 'nenhum Image do react-native-web na lateral');
});
caso('o filtro do Tauri continua lá, como segunda rede', () => {
  const webview = ler('desktop/src/webview.rs');
  assert.match(webview, /RemoveHeader\(windows::core::w!\("Referer"\)\)/);
});

if (falhas) { console.error(`\n  ${falhas} caso(s) a falhar.\n`); process.exit(1); }
console.log('\n  As capas do PC vão sem Referer.\n');
