// A pesquisa por tipo (lib/pesquisaPorTipo.ts, 29/9), contra respostas reais do
// YouTube Music guardadas em scripts/fixtures/ytmusic-pesquisa-*.json.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  artistaEmDestaque, FILTROS_DA_PESQUISA, juntarPlaylists, legendaDoAlbumEncontrado, lerAlbunsDaPesquisa, lerArtistasDaPesquisa,
  lerPlaylistsDaPesquisa, perguntaSemIntencao, separadorPedidoPelaPergunta, termosDaPergunta,
} from '../src/lib/pesquisaPorTipo.ts';

const ler = (n: string) => JSON.parse(readFileSync(new URL(`./fixtures/${n}`, import.meta.url), 'utf8'));
const src = (f: string) => readFileSync(new URL(`../${f}`, import.meta.url), 'utf8').replace(/\r\n/g, '\n');

// ---- artistas: cada um com o CANAL, e os homónimos separados
const artistas = lerArtistasDaPesquisa(ler('ytmusic-pesquisa-artistas.json'));
assert.ok(artistas.length >= 5);
assert.deepEqual(artistas[0], {
  nome: 'Isak', canal: 'UCX24KmsuxFB4jacvMSd3G2Q', legenda: '1.6K fans', foto: artistas[0]!.foto,
});
assert.ok(artistas[0]!.foto?.startsWith('https://'));
assert.equal(artistas[1]!.nome, 'Isak Danielson');
assert.equal(artistas[1]!.canal, 'UC75RhrKQDnf2gCFLlvIPQqQ', 'o homónimo é OUTRO canal');
assert.ok(artistas.every((a) => /^UC[\w-]{22}$/.test(a.canal) && !/artist/i.test(a.legenda)));
// Os canais de fãs saem (28/11, E10): menos de 10 mil, com todas as palavras de um artista com cem vezes mais.
{
  const { semCanaisDeFas, audienciaDaLegenda } = await import('../src/lib/pesquisaPorTipo.ts');
  assert.equal(audienciaDaLegenda('247M monthly listeners'), 247e6);
  assert.equal(audienciaDaLegenda('1.6K fans'), 1600);
  const a = (nome: string, legenda: string) => ({ nome, canal: 'UC' + 'x'.repeat(22), legenda, foto: null });
  const fora = semCanaisDeFas([a('The Weeknd', '247M monthly listeners'), a('The Weeknd', '19 fans'), a('The Retro Weeknd', '17 fans'), a('Belly', '521K monthly listeners'), a('Isak', '1.6K fans')]);
  assert.deepEqual(fora.map((x) => `${x.nome} ${x.legenda}`), ['The Weeknd 247M monthly listeners', 'Belly 521K monthly listeners', 'Isak 1.6K fans']);
}
assert.equal(new Set(artistas.map((a) => a.canal)).size, artistas.length);

// ---- álbuns: a playlist que se abre, o tipo, os artistas e o ano
const albuns = lerAlbunsDaPesquisa(ler('ytmusic-pesquisa-albuns.json'));
assert.ok(albuns.length >= 5);
const jon = albuns.find((a) => a.titulo === 'Jon')!;
assert.equal(jon.id, 'OLAK5uy_kvspZFAwj0MApQuHl1hhe5ykH6i1dCGQ8');
assert.equal(jon.tipo, 'Album');
assert.equal(jon.artista, 'Isak, Zigarro & Armando Teles');
assert.equal(jon.ano, '2026');
assert.equal(legendaDoAlbumEncontrado(jon), 'Album · Isak, Zigarro & Armando Teles · 2026');
assert.ok(albuns.some((a) => a.tipo === 'Single') && albuns.some((a) => a.tipo === 'EP'));
assert.ok(albuns.every((a) => /^OLAK5uy_/.test(a.id)));
// Os canais dos artistas (11/11): é o que separa o Isak do Isak Danielson na página do artista.
assert.deepEqual(jon.canais, ['UCX24KmsuxFB4jacvMSd3G2Q', 'UCPza7vr8h5aaBTmv92bzQhA', 'UChwTeO3w8qCuQH0X7GPd2uQ']);
assert.deepEqual(albuns.find((a) => a.artista === 'Isak Danielson')!.canais, ['UC75RhrKQDnf2gCFLlvIPQqQ']);
assert.deepEqual(albuns.find((a) => a.artista === 'Isak Montrel')!.canais, [], 'um nome sem ligação não tem canal');

// ---- playlists ("drake playlist", 29/9): as de pessoas e as editoriais
const dePessoas = lerPlaylistsDaPesquisa(ler('ytmusic-pesquisa-playlists-comunidade.json'), false);
const editoriais = lerPlaylistsDaPesquisa(ler('ytmusic-pesquisa-playlists-editoriais.json'), true);
assert.ok(dePessoas.length >= 10 && editoriais.length >= 10);
assert.deepEqual(dePessoas[0], {
  id: 'PLjTvFvVGHYJYKuneUbhCu83Q8r1tukonh', titulo: 'chill Drake playlist', legenda: 'Nabhan Noufal · 1.2M views',
  capa: dePessoas[0]!.capa, editorial: false,
});
assert.ok(dePessoas[0]!.capa?.startsWith('https://'));
const presenting = editoriais.find((p) => p.titulo === 'Presenting Drake')!;
assert.ok(presenting && /^RDCLAK5uy_/.test(presenting.id) && presenting.editorial);
assert.equal(presenting.legenda, '95 songs', 'o nome do serviço não aparece');
for (const p of [...dePessoas, ...editoriais]) {
  assert.ok(!/youtube/i.test(p.legenda), `legenda "${p.legenda}"`);
  assert.ok(!p.id.startsWith('VL'), 'o id é o da playlist, sem o VL da página');
}
const juntas = juntarPlaylists('drake playlist', editoriais, dePessoas);
assert.equal(juntas[0]!.titulo, 'Presenting Drake', 'a editorial do artista primeiro');
const primeiraSemDrake = juntas.findIndex((p) => !/drake/i.test(p.titulo));
assert.ok(primeiraSemDrake > 5 && juntas.slice(primeiraSemDrake).every((p) => !/drake/i.test(p.titulo)),
  'as que dizem "drake" vêm todas antes das outras');
assert.ok(juntas.findIndex((p) => p.titulo === 'Feel-Good Hip Hop and R&B') > juntas.findIndex((p) => p.titulo === 'chill Drake playlist'));
assert.equal(new Set(juntas.map((p) => p.id)).size, juntas.length, 'sem repetidas');

// ---- a intenção na pergunta
assert.deepEqual(termosDaPergunta('Drake playlist'), ['drake']);
assert.equal(perguntaSemIntencao('drake playlist'), 'drake');
assert.equal(perguntaSemIntencao('the weeknd album'), 'the weeknd');
assert.equal(perguntaSemIntencao('playlist'), 'playlist', 'sem nada a sobrar, fica como veio');
assert.equal(separadorPedidoPelaPergunta('drake playlist'), 'playlists');
assert.equal(separadorPedidoPelaPergunta('Playlists de verão'), 'playlists');
assert.equal(separadorPedidoPelaPergunta('drake album'), 'albuns');
assert.equal(separadorPedidoPelaPergunta('drake'), null);
assert.equal(separadorPedidoPelaPergunta('playlistas'), null);

// ---- o artista em destaque: só quando a pergunta é o nome dele
const chave = (s: string) => s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9$]/g, '');
assert.equal(artistaEmDestaque('isak', artistas, chave)?.canal, 'UCX24KmsuxFB4jacvMSd3G2Q');
assert.equal(artistaEmDestaque('Isak playlist', artistas, chave)?.nome, 'Isak', 'as palavras de intenção não contam');
assert.equal(artistaEmDestaque('isak danielson', artistas, chave)?.nome, 'Isak Danielson', 'o homónimo certo');
assert.equal(artistaEmDestaque('isak telescopio', artistas, chave), null, 'uma música não é um artista');
assert.equal(artistaEmDestaque('', artistas, chave), null);
assert.equal(artistaEmDestaque('isak', [], chave), null);

assert.deepEqual(lerArtistasDaPesquisa({}), []);
assert.deepEqual(lerAlbunsDaPesquisa(null), []);

// ---- no PC, o processo principal só aceita estes três filtros, e por nome
const main = src('electron/main.cjs');
for (const [tipo, filtro] of Object.entries(FILTROS_DA_PESQUISA)) {
  assert.ok(main.includes(`${tipo}: '${filtro}'`), `o main.cjs não tem o filtro de ${tipo} igual ao da app`);
}
assert.match(main, /FILTROS_DO_YTMUSIC\[tipo\]/, 'o filtro escolhe-se no processo principal, pelo nome');

// ---- a página do artista abre pelo canal que a pesquisa deu
assert.match(src('src/api/albunsDoArtista.ts'), /export function lembrarCanalDoArtista\(nome: string, canal: string\)/);
for (const f of ['src/desktop/paginas/BibliotecaPages.web.tsx', 'src/screens/SearchScreen.tsx']) {
  const s = src(f);
  assert.match(s, /lembrarCanalDoArtista\(a\.nome, a\.canal\)/, `${f}: tocar num artista lembra o canal dele`);
  assert.match(s, /usePesquisaPorTipo\(/, `${f}: os separadores Songs / Artists / Albums`);
  assert.match(s, /\['playlists', 'Playlists'\]|\{ id: 'playlists', label: 'Playlists' \}/, `${f}: o separador das playlists (no iPhone, o SeletorDeTexto desde 28/11)`);
  assert.match(s, /separadorPedidoPelaPergunta\(query\)/, `${f}: "drake playlist" abre as Playlists`);
  assert.match(s, /useArtistaEmDestaque\(query, tipoAtivo === 'musicas' \|\| tipoAtivo === 'playlists'\)/, `${f}: o artista em destaque`);
  assert.match(s, /tocarMixDoArtista\(a\.nome, \{ canal: a\.canal \}\)/, `${f}: o Mix do artista em destaque`);
}

// ---- no PC, as capas e as fotos vão SEM Referer: com ele, o servidor das
// capas (yt3.*) responde 429 ao fim de poucas e a grelha fica vazia (29/9).
const pc = src('src/desktop/paginas/BibliotecaPages.web.tsx');
assert.match(pc, /<img src=\{uri\} alt="" referrerPolicy="no-referrer"/);
assert.match(pc, /<CapaSemReferer uri=\{a\.foto\} lado=\{170\} redonda/, 'as fotos dos artistas');
assert.match(pc, /<CapaSemReferer uri=\{a\.capa\} lado=\{190\}/, 'as capas dos álbuns e das playlists');

console.log('Pesquisa por tipo: passou.');
