/**
 * O canal que pôs a música (1/12, o B2 do PLANO-FEEDBACK, a A de
 * docs/canais-na-pesquisa-maquete.html): a pesquisa guarda-o, e a linha diz
 * "via <canal>" só quando ele não é nenhum dos artistas -- src/lib/artistName.ts.
 *
 * Correr: node --experimental-strip-types scripts/test-canal-do-video.ts
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  canalParaMostrar, eListaDeUploads, listaDeUploads, registarCanalDoVideo,
} from '../src/lib/artistName.ts';

let falhas = 0;
function caso(nome: string, fn: () => void): void {
  try { fn(); console.log(`  ok - ${nome}`); }
  catch (e) { falhas++; console.error(`  FALHOU - ${nome}\n    ${(e as Error).message}`); }
}
const ler = (f: string) => readFileSync(new URL(`../${f}`, import.meta.url), 'utf8').replace(/\r\n/g, '\n');

const SANTUARIUS = { id: 'UCabcdefghijklmnopqrstuv', nome: 'Santuarius Records Rap' };
const faixa = (sourceId: string, title: string, artist: string) => ({ source: 'youtube', sourceId, title, artist });

console.log('\no canal a mostrar');
caso('uma editora que pôs a música de outro: "via"', () => {
  registarCanalDoVideo('vid00000001', SANTUARIUS);
  assert.deepEqual(canalParaMostrar(faixa('vid00000001', 'Galleno e Flag - Injúrias', 'Santuarius Records Rap')), SANTUARIUS);
});
caso('o canal do próprio artista não (o nome, "Official", "Music")', () => {
  registarCanalDoVideo('vid00000002', { id: 'UCbcdefghijklmnopqrstuvw', nome: 'Isak' });
  assert.equal(canalParaMostrar(faixa('vid00000002', 'Isak - Noite', 'Isak')), null);
  registarCanalDoVideo('vid00000003', { id: 'UCcdefghijklmnopqrstuvwx', nome: 'IsakOfficial' });
  assert.equal(canalParaMostrar(faixa('vid00000003', 'Isak - Noite', 'IsakOfficial')), null);
});
caso('nem um "- Topic" nem um VEVO, que são o artista', () => {
  registarCanalDoVideo('vid00000004', { id: 'UCdefghijklmnopqrstuvwxy', nome: 'Drake - Topic' });
  assert.equal(canalParaMostrar(faixa('vid00000004', 'Hotline Bling', 'Drake - Topic')), null);
  registarCanalDoVideo('vid00000005', { id: 'UCefghijklmnopqrstuvwxyz', nome: 'DrakeVEVO' });
  assert.equal(canalParaMostrar(faixa('vid00000005', 'Drake - Hotline Bling', 'DrakeVEVO')), null);
});
caso('nem quando o canal é um dos artistas de uma colaboração', () => {
  registarCanalDoVideo('vid00000006', { id: 'UCfghijklmnopqrstuvwxyza', nome: 'Calema' });
  assert.equal(canalParaMostrar(faixa('vid00000006', 'Nuno Ribeiro, Calema & Mariza - Leva-me', 'Calema')), null);
});
caso('sem título "Artista - Música", o artista É o canal: nada a dizer', () => {
  registarCanalDoVideo('vid00000007', SANTUARIUS);
  assert.equal(canalParaMostrar(faixa('vid00000007', 'Cypher 2024', 'Santuarius Records Rap')), null);
});
caso('uma música que a pesquisa não viu, ou que não é do YouTube: nada', () => {
  assert.equal(canalParaMostrar(faixa('nuncavista1', 'A - B', 'C')), null);
  registarCanalDoVideo('vid00000008', SANTUARIUS);
  assert.equal(canalParaMostrar({ source: 'spotify', sourceId: 'vid00000008', title: 'A - B', artist: 'X' }), null);
});
caso('só canais a sério ("UC" + 22): um id estranho não se guarda', () => {
  registarCanalDoVideo('vid00000009', { id: 'UC123', nome: 'Coisa' });
  registarCanalDoVideo('vid00000010', { id: 'UCabcdefghijklmnopqrstuv', nome: '   ' });
  assert.equal(canalParaMostrar(faixa('vid00000009', 'A - B', 'Coisa')), null);
  assert.equal(canalParaMostrar(faixa('vid00000010', 'A - B', 'Coisa')), null);
});
caso('a memória tem teto: os mais antigos saem', () => {
  registarCanalDoVideo('primeiro001', SANTUARIUS);
  assert.deepEqual(canalParaMostrar(faixa('primeiro001', 'Galleno e Flag - Injúrias', 'Santuarius Records Rap')), SANTUARIUS);
  for (let i = 0; i < 2000; i++) registarCanalDoVideo(`enche${String(i).padStart(6, '0')}`, SANTUARIUS);
  assert.equal(canalParaMostrar(faixa('primeiro001', 'Galleno e Flag - Injúrias', 'Santuarius Records Rap')), null);
  assert.deepEqual(canalParaMostrar(faixa('enche001999', 'Galleno e Flag - Injúrias', 'Santuarius Records Rap')), SANTUARIUS);
});

console.log('\na página do canal');
caso('os uploads de um canal: UC… vira UU…', () => {
  assert.equal(listaDeUploads('UCabcdefghijklmnopqrstuv'), 'UUabcdefghijklmnopqrstuv');
  assert.equal(listaDeUploads('nada'), null);
  assert.ok(eListaDeUploads('UUabcdefghijklmnopqrstuv'));
  assert.ok(!eListaDeUploads('OLAK5uy_abcdefghijklmnop'));
  assert.ok(!eListaDeUploads('PLabcdefghijklmnopqrstuv'));
});
caso('a pesquisa guarda o canal de graça (sem pedido a mais)', () => {
  const s = ler('src/api/ytSearchFree.ts');
  assert.match(s, /navigationEndpoint\?\.browseEndpoint\?\.browseId;\n\s+if \(typeof idDoCanal === 'string' && channel\) registarCanalDoVideo\(sourceId, \{ id: idDoCanal, nome: channel \}\);/);
});
caso('o PC: "via" na linha e a página; o iPhone: no menu', () => {
  const ui = ler('src/desktop/ui.web.tsx');
  assert.match(ui, /canal=\{canalParaMostrar\(track\)\}/);
  assert.match(ui, /irPara\(\{ tipo: 'disco', id: uploads, titulo: canal\.nome, formato: 'Channel' \}\)/);
  for (const f of ['src/navigation/RootNavigator.web.tsx', 'src/components/TrackActionsSheet.tsx']) {
    assert.match(ler(f), /case 'ver-canal':/, f);
  }
  // A página do canal não tem "o artista" nem se guarda como álbum.
  assert.match(ler('src/desktop/paginas/AlbumPage.web.tsx'), /const artista = eCanal \? null :/);
  assert.match(ler('src/screens/AlbumScreen.tsx'), /const artista = eCanal \? null :/);
  assert.match(ler('src/screens/AlbumScreen.tsx'), /\{!eCanal \? <Pressable/);
});

if (falhas) {
  console.error(`\n  ${falhas} caso(s) falharam.\n`);
  process.exit(1);
}
console.log('\n  Todos os casos passaram.\n');
