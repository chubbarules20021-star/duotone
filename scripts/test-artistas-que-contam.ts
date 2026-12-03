/**
 * Os artistas que CONTAM (3/12, `criarLeitorDeArtistas` em lib/artistName.ts): o canal
 * de quem pôs o vídeo só é artista com prova. Os casos imitam os padrões do histórico
 * real (nomes de canais e de músicas inventados quando não são de artistas).
 *
 * Correr: node --experimental-strip-types --import ./scripts/registar-resolver.mjs scripts/test-artistas-que-contam.ts
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { agruparPorArtista, criarLeitorDeArtistas, registarArtistasDoVideo, type FaixaParaLer } from '../src/lib/artistName.ts';
import { lerRadioDoYtMusic, nomesDosArtistas } from '../src/lib/albunsDoArtista.ts';
import { artistaDasEscutas, topArtistasQueContam } from '../src/lib/artistasDasEscutas.ts';
import { computeStats, type PlayRow } from '../src/lib/listeningStats.ts';

let falhas = 0;
function caso(nome: string, fn: () => void): void {
  try { fn(); console.log(`  ok    ${nome}`); }
  catch (e) { falhas++; console.log(`  FALHA ${nome}\n        ${(e as Error).message}`); }
}

let n = 0;
const f = (title: string, artist: string | null, extra: Partial<FaixaParaLer> = {}): FaixaParaLer =>
  ({ source: 'youtube', sourceId: `vid${String(n++).padStart(8, '0')}`, title, artist, ...extra });

const biblioteca: FaixaParaLer[] = [
  // Canais de artista com o nome no título.
  f('Playboi Carti - Sky (Official Audio)', 'Playboi Carti'),
  f('Juice WRLD - Orlando', 'Juice WRLD'),
  f('Future, Juice WRLD - Jet Lag (Audio) ft. Young Scooter', 'Future'),
  f('Yeat & Playboi Carti - Up Off (Prod. X)', 'Yeat Audio'),
  f('Too Many Nights (feat. Don Toliver)', 'Metro Boomin & Future'),
  // Canais de artista SEM o nome no título.
  f('On tha line [Official Music Video]', 'Yeat'),
  f('Talk [Official Audio]', 'Yeat'),
  f('Bar Da Praia', 'Isak'),
  f('Max Win', 'Isak'),
  f('Pinga', 'Isak - Topic'),
  f('No Pole', 'Don Toliver'),
  f('Patek', 'Future & Lil Uzi Vert'),
  f('Doing It Wrong', 'Drake - Topic'),
  // Canais de uploads com o artista no título.
  f('Juice WRLD - Gucci Purse (Unreleased)', 'leakz light'),
  f('Ski Mask The Slump God - Nuketown ft. Juice WRLD (Official Music Video)', 'Lemonade Films'),
  f('EDEN - drugs', 'SheepUploads'),
  f('EDEN - Wake Up', 'SheepUploads'),
  f('Juice WRLD - Cali Girl (Lyrics)', 'Palm Music'),
  // Canais de uploads SEM artista no título.
  f('Attachments', '999music'),
  f('Challenger', 'ThaJuicePlug'),
  f('Takeoff V2', '!Dav1d'),
  f('GTA San Andreas CJ rap', 'MennoClips'),
  f('Low Cortisol Vibes (playlist)', 'never stress'),
  f('Y o u (U)', 'XUK'),
  // Um canal de uploads com duas músicas sem artista e uma com outro: nunca é artista.
  f('Neon drift (slowed)', 'Night Uploads'),
  f('Pink rain (slowed)', 'Night Uploads'),
  f('2hollis - poster boy (slowed)', 'Night Uploads'),
  // O artista escrito colado.
  f('Jack and Jill JuiceWrld (AMV ~ Anime)', 'FakeSmile'),
];
const ler = criarLeitorDeArtistas(biblioteca);
const leitura = (title: string, artist: string) => ler(biblioteca.find((t) => t.title === title && t.artist === artist)!);

caso('o artista do título conta, seja qual for o canal', () => {
  for (const [titulo, canal, nome] of [
    ['Juice WRLD - Gucci Purse (Unreleased)', 'leakz light', 'Juice WRLD'],
    ['Ski Mask The Slump God - Nuketown ft. Juice WRLD (Official Music Video)', 'Lemonade Films', 'Ski Mask The Slump God'],
    ['EDEN - drugs', 'SheepUploads', 'EDEN'],
    ['Juice WRLD - Cali Girl (Lyrics)', 'Palm Music', 'Juice WRLD'],
  ] as const) {
    const l = leitura(titulo, canal);
    assert.equal(l.conta, true, titulo);
    assert.equal(l.nomes[0], nome, titulo);
  }
});

caso('o canal de um artista sem o nome no título conta, com prova', () => {
  assert.deepEqual(leitura('On tha line [Official Music Video]', 'Yeat').nomes, ['Yeat'], 'confirmado pelo título de outra faixa');
  assert.equal(leitura('On tha line [Official Music Video]', 'Yeat').conta, true);
  assert.equal(leitura('Bar Da Praia', 'Isak').conta, true, 'confirmado pelo canal - Topic');
  assert.equal(leitura('No Pole', 'Don Toliver').conta, true, 'confirmado como convidado (feat.)');
  assert.equal(leitura('Patek', 'Future & Lil Uzi Vert').nomes[0], 'Future');
  assert.equal(leitura('Patek', 'Future & Lil Uzi Vert').conta, true);
  const topic = leitura('Doing It Wrong', 'Drake - Topic');
  assert.deepEqual([topic.nomes[0], topic.origem, topic.conta], ['Drake', 'oficial', true]);
});

caso('o canal de uploads nunca é artista sem prova', () => {
  for (const [titulo, canal] of [
    ['Attachments', '999music'], ['Challenger', 'ThaJuicePlug'], ['Takeoff V2', '!Dav1d'],
    ['GTA San Andreas CJ rap', 'MennoClips'], ['Low Cortisol Vibes (playlist)', 'never stress'], ['Y o u (U)', 'XUK'],
    ['Neon drift (slowed)', 'Night Uploads'], ['Pink rain (slowed)', 'Night Uploads'],
  ] as const) {
    assert.equal(leitura(titulo, canal).conta, false, `${titulo} (${canal})`);
  }
});

caso('o artista escrito colado no título é achado', () => {
  const l = leitura('Jack and Jill JuiceWrld (AMV ~ Anime)', 'FakeSmile');
  assert.deepEqual([l.nomes[0], l.conta], ['Juice WRLD', true]);
});

caso('o artista que o catálogo deu à faixa salva um canal sem prova', () => {
  const t = f('Ceilings (Lyrics)', 'LyricVault');
  const comCatalogo = criarLeitorDeArtistas([...biblioteca, t], { artistaDoCatalogo: (x) => (x.sourceId === t.sourceId ? 'Lizzy McAlpine' : null) });
  assert.deepEqual([comCatalogo(t).nomes[0], comCatalogo(t).origem, comCatalogo(t).conta], ['Lizzy McAlpine', 'catalogo', true]);
  assert.equal(criarLeitorDeArtistas([...biblioteca, t])(t).conta, false);
});

caso('fora do YouTube, o artista da fonte conta sempre', () => {
  const t: FaixaParaLer = { source: 'spotify', sourceId: 'abc', title: 'Something', artist: 'Some Artist' };
  assert.deepEqual([ler(t).nomes[0], ler(t).origem, ler(t).conta], ['Some Artist', 'fonte', true]);
});

caso('o YouTube Music: o canal de quem pôs o vídeo não se ensina como artista', () => {
  const run = (nome: string, id: string, pageType: string) => ({
    text: nome,
    navigationEndpoint: { browseEndpoint: { browseId: id, browseEndpointContextSupportedConfigs: { browseEndpointContextMusicConfig: { pageType } } } },
  });
  const resposta = { contents: [{ playlistPanelVideoRenderer: {
    videoId: 'aaaaaaaaaaa', title: { runs: [{ text: 'Gucci Purse' }] }, lengthText: { runs: [{ text: '3:00' }] },
    longBylineText: { runs: [run('leakz light', 'UC' + 'x'.repeat(22), 'MUSIC_PAGE_TYPE_USER_CHANNEL'), { text: ' • 1.2M views' }] },
  } }, { playlistPanelVideoRenderer: {
    videoId: 'bbbbbbbbbbb', title: { runs: [{ text: 'Sky' }] }, lengthText: { runs: [{ text: '3:00' }] },
    longBylineText: { runs: [run('Playboi Carti', 'UC' + 'y'.repeat(22), 'MUSIC_PAGE_TYPE_ARTIST')] },
  } }] };
  const [uploads, artista] = lerRadioDoYtMusic(resposta);
  assert.equal(uploads!.artistas[0]!.canal, true);
  assert.deepEqual(nomesDosArtistas(uploads!.artistas), []);
  assert.deepEqual(nomesDosArtistas(artista!.artistas), ['Playboi Carti']);
});

caso('os artistas que o YouTube Music deu ao vídeo contam', () => {
  const t = f('wokeuplikethis*', 'Some Channel');
  registarArtistasDoVideo(t.sourceId!, ['Playboi Carti', 'Lil Uzi Vert']);
  const l = criarLeitorDeArtistas([t])(t);
  assert.deepEqual([l.nomes, l.origem, l.conta], [['Playboi Carti', 'Lil Uzi Vert'], 'video', true]);
});

caso('a grelha dos Artists só tem cartões de quem conta', () => {
  const grupos = agruparPorArtista(biblioteca, { nomesDe: (t) => { const l = ler(t); return l.conta ? l.nomes : []; } });
  const nomes = grupos.map((g) => g.nome);
  for (const canal of ['999music', 'ThaJuicePlug', 'Night Uploads', 'leakz light', 'SheepUploads', 'FakeSmile']) {
    assert.ok(!nomes.includes(canal), canal);
  }
  for (const artista of ['Juice WRLD', 'Yeat', 'Isak', 'EDEN', 'Drake']) assert.ok(nomes.includes(artista), artista);
  // A Gucci Purse (do canal leakz light) está no cartão do Juice WRLD.
  assert.ok(grupos.find((g) => g.nome === 'Juice WRLD')!.faixas.some((t) => t.title.startsWith('Juice WRLD - Gucci Purse')));
});

caso('as estatísticas contam só o artista que conta (o canal de uploads fica de fora)', () => {
  const agora = Date.now();
  let i = 0;
  const escuta = (title: string, canal: string, sourceId: string): PlayRow => ({
    source: 'youtube', sourceId, title, artist: canal, canal, playedAt: new Date(agora - (i++) * 60_000).toISOString(), durationSeconds: 180,
  } as PlayRow);
  const rows: PlayRow[] = [
    escuta('Juice WRLD - Gucci Purse (Unreleased)', 'leakz light', 'g1'),
    escuta('Juice WRLD - Orlando', 'Juice WRLD', 'o1'),
    escuta('Attachments', '999music', 'a1'),
    escuta('Attachments', '999music', 'a1'),
    escuta('Challenger', 'ThaJuicePlug', 'c1'),
  ];
  const artistaDe = artistaDasEscutas(rows);
  const marcadas = rows.map((r) => ({ ...r, artistaQueConta: artistaDe(r) }));
  const nomes = computeStats(marcadas, 'all', agora).topArtists.map((a) => a.name);
  assert.deepEqual(nomes, ['Juice WRLD']);
  // Sem a marca (uma leitura antiga), conta o artista mostrado, como antes.
  assert.ok(computeStats(rows, 'all', agora).topArtists.some((a) => a.name === '999music'));
});

caso('o perfil da Home: só os artistas que contam, os recentes a pesar mais (D3)', () => {
  const agora = Date.parse('2026-12-03T12:00:00Z');
  const dias = (n: number) => new Date(agora - n * 86_400_000).toISOString();
  const r = (title: string, canal: string, sourceId: string, quando: string): PlayRow =>
    ({ source: 'youtube', sourceId, title, artist: canal, canal, playedAt: quando, durationSeconds: 180 } as PlayRow);
  const rows: PlayRow[] = [
    // Muito ouvido há um ano: pesa 1 cada.
    ...Array.from({ length: 9 }, () => r('Juice WRLD - Orlando', 'Juice WRLD', 'p1', dias(300))),
    // Ouvido esta semana: pesa 4 cada (3 x 4 = 12 > 9).
    ...Array.from({ length: 3 }, () => r('Yeat - Talk', 'Yeat', 'p2', dias(2))),
    // Um canal de uploads, muito ouvido: não entra.
    ...Array.from({ length: 20 }, () => r('Attachments', '999music', 'p3', dias(1))),
  ];
  const top = topArtistasQueContam(rows, agora, 10);
  assert.deepEqual(top.map((a) => [a.name, a.plays]), [['Yeat', 12], ['Juice WRLD', 9]]);
  // O getTopArtists usa-o antes do servidor; o preenchimento e a descoberta só leem o aparelho.
  const ler = (f: string) => readFileSync(f, 'utf8').replace(/\r\n/g, '\n');
  assert.match(ler('src/api/plays.ts'), /const rows = await escutasNoAparelho\(\);\n\s*if \(rows && rows\.length >= ESCUTAS_PARA_O_PERFIL\)/);
  assert.match(ler('src/state/preencherArtistas.ts'), /const rows = await escutasNoAparelho\(\);/);
  assert.doesNotMatch(ler('src/state/preencherArtistas.ts'), /lerReproducoes/);
  assert.match(ler('src/api/descoberta.ts'), /\.\.\.ouvidasHaPouco, \.\.\.aEvitar\(historico, dia, dias\)/);
});

if (falhas) { console.log(`\n${falhas} falha(s)`); process.exit(1); }
console.log('\ntudo certo');
