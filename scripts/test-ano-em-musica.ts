/**
 * "Your 2026" (2/12/2026) -- src/lib/anoEmMusica.ts e a página da story.
 *
 * Correr: node --experimental-strip-types --import ./scripts/registar-resolver.mjs scripts/test-ano-em-musica.ts
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  anoAMostrar, anoDaEstacao, calcularAnoEmMusica, escutasDoAno, faixasParaOCatalogo, generosDoAno, idadeMusical, MINIMO_DE_ESCUTAS_DO_ANO,
  paginaComDados, personalidade, type InfoDoCatalogo,
} from '../src/lib/anoEmMusica.ts';
import type { PlayRow } from '../src/lib/listeningStats.ts';
// @ts-expect-error: módulo .mjs sem tipos
import { modulo } from './gerar-historia-do-ano.mjs';

// --- Quando aparece sozinha: dezembro (este ano) e a primeira semana de janeiro (o que acabou), uma vez
assert.equal(anoAMostrar(new Date(2026, 11, 1), null), 2026, '1 de dezembro');
assert.equal(anoAMostrar(new Date(2026, 11, 31, 23), null), 2026);
assert.equal(anoAMostrar(new Date(2027, 0, 7), null), 2026, 'a primeira semana de janeiro é do ano que acabou');
assert.equal(anoAMostrar(new Date(2027, 0, 8), null), null, 'depois, já não');
assert.equal(anoAMostrar(new Date(2026, 10, 30), null), null, 'novembro, ainda não');
assert.equal(anoAMostrar(new Date(2026, 11, 2), '2026'), null, 'uma vez por ano');
assert.equal(anoAMostrar(new Date(2027, 0, 2), '2026'), null, 'vista em dezembro, não volta em janeiro');
assert.equal(anoAMostrar(new Date(2027, 11, 2), '2026'), 2027, 'o ano seguinte volta a mostrar');

// --- O cartão da Home (3/12/2026): em dezembro o ano que acaba, em janeiro o que acabou
assert.equal(anoDaEstacao(new Date(2026, 11, 3)), 2026);
assert.equal(anoDaEstacao(new Date(2027, 0, 31, 23)), 2026, 'janeiro inteiro, e não só a primeira semana');
assert.equal(anoDaEstacao(new Date(2027, 1, 1)), null, 'em fevereiro sai da Home');
assert.equal(anoDaEstacao(new Date(2026, 10, 30)), null, 'novembro, ainda não');

// --- As contas
const linha = (mes: number, dia: number, hora: number, titulo: string, artista: string, ano = 2026, seg = 180): PlayRow => ({
  playedAt: new Date(ano, mes, dia, hora, 7).toISOString(), source: 'youtube', sourceId: `${artista}:${titulo}`,
  title: titulo, artist: artista, artworkUrl: `https://capas/${titulo}.jpg`, durationSeconds: seg,
});
const rows: PlayRow[] = [];
// Dois artistas antigos (de 2025) e muitos novos em 2026; a coruja: quase tudo às 23 h.
rows.push(linha(5, 1, 23, 'Velha', 'Antigo', 2025), linha(5, 2, 23, 'Velha 2', 'Outro Antigo', 2025));
for (let i = 0; i < 40; i++) rows.push(linha(i % 12, 1 + (i % 27), 23, 'Hino', 'Isak'));
for (let i = 0; i < 25; i++) rows.push(linha(i % 12, 2 + (i % 20), 23, 'FOMDJ', 'Playboi Carti'));
for (let i = 0; i < 12; i++) rows.push(linha(3 + (i % 6), 3, 22, 'Outra', 'Antigo'));
for (let i = 0; i < 9; i++) rows.push(linha(7, 4 + i, 2, `Nova ${i}`, `Novo ${i}`));
rows.push(linha(7, 20, 4, 'Tardia', 'Isak'));
rows.push(linha(2, 9, 23, 'Sem nome', 'Unknown Artist'));
const r = calcularAnoEmMusica(rows, 2026, { agora: new Date(2026, 11, 2) });
// O cartão decide pela mesma conta que a story (sem ela, mostrava um cartão que não abre nada).
assert.equal(escutasDoAno(rows, 2025), 2);
assert.equal(escutasDoAno(rows, 2025) >= MINIMO_DE_ESCUTAS_DO_ANO, calcularAnoEmMusica(rows, 2025) !== null);
assert.equal(escutasDoAno(rows, 2026) >= MINIMO_DE_ESCUTAS_DO_ANO, true);
assert.ok(r, 'há ano');
const d = r!.dados;
assert.equal(d.plays, rows.filter((x) => x.playedAt.startsWith('2026') || new Date(x.playedAt).getFullYear() === 2026).length);
assert.equal(d.minutos, d.plays * 3, 'os minutos somam a duração de cada escuta, como o computeStats');
assert.equal(d.musicas[0]!.titulo, 'Hino');
assert.equal(d.musicas[0]!.plays, 40);
assert.equal(d.artistas[0]!.nome, 'Isak');
assert.equal(d.artistas[0]!.plays, 41);
assert.ok(!d.artistas.some((a) => a.nome === 'Unknown Artist'), 'o "Unknown Artist" não é artista');
assert.equal(d.descobertas!.total, 11, 'Isak, Carti e os nove novos; o Antigo já vinha de 2025');
assert.equal(d.descobertas!.melhor!.nome, 'Isak');
assert.equal(d.personalidade.tipo, 'The Night Owl');
assert.match(d.personalidade.linha, /at 11 pm/);
assert.match(d.personalidade.linha, /4:07 am/, 'a mais tardia da madrugada');
assert.equal(d.meses.reduce((s, m) => s + m, 0), d.minutos, 'os meses somam o ano');
assert.equal(d.mesMaior, d.meses.indexOf(Math.max(...d.meses)));
assert.equal(d.iscas.length, 2, 'as iscas da pergunta do n.º 1 são o 6.º e o 7.º');
assert.ok(!d.iscas.includes(d.artistas[0]!.nome));
assert.equal(d.idade, null, 'sem catálogo não há idade');
assert.equal(d.generos, null, 'nem géneros');
assert.equal(r!.top[0]!.title, 'Hino', 'a playlist começa pela mais ouvida');
assert.match(d.linhaDosMinutos, /days<\/strong>/);
assert.equal(calcularAnoEmMusica(rows.slice(0, MINIMO_DE_ESCUTAS_DO_ANO - 1), 2026), null, 'pouca música, nada');

// --- O catálogo: idade (mediana pesada) e géneros (pelo tempo)
const catalogo = new Map<string, InfoDoCatalogo>();
for (const x of rows) {
  const k = `${x.source}:${x.sourceId}`;
  const ano = x.title === 'Hino' ? 2020 : x.title === 'FOMDJ' ? 2025 : 2018;
  const genero = x.title === 'Hino' ? 'Rap/Hip Hop' : x.title === 'FOMDJ' ? 'Pop' : x.title.startsWith('Nova') ? `G${x.title.slice(-1)}` : 'Electro';
  catalogo.set(k, { ano, genero });
}
const idade = idadeMusical(rows, 2026, catalogo);
assert.deepEqual(idade, { idade: 24, pico: 2020 }, 'metade do tempo é de 2020: quem tinha 18 em 2020 tem 24 em 2026');
const gens = generosDoAno(rows, 2026, catalogo)!;
assert.equal(gens.lista[0]![0], 'Rap/Hip Hop');
assert.equal(gens.lista[gens.lista.length - 1]![0], 'Other', 'mais de cinco: o resto em "Other"');
assert.ok(Math.abs(gens.lista.reduce((s, [, v]) => s + v, 0) - 100) <= 3, 'as partes somam ~100');
assert.equal(gens.total, 12);
const comCatalogo = calcularAnoEmMusica(rows, 2026, { catalogo, agora: new Date(2026, 11, 2) })!;
assert.equal(comCatalogo.dados.idade!.atual, 24);
assert.equal(comCatalogo.dados.idade!.anterior, null, '2025 tem pouco: não há pergunta');
const pedidas = faixasParaOCatalogo(rows, 2026);
assert.ok(pedidas.some((p) => p.sourceId === 'Antigo:Velha'), 'pergunta também pelo ano anterior');
assert.equal(new Set(pedidas.map((p) => `${p.source}:${p.sourceId}`)).size, pedidas.length, 'sem repetidas');

// --- A personalidade, regra a regra
const base = { hora: 15, ultimaDaNoite: null, parteDoUm: 0.1, nomeDoUm: 'X', novos: 5, artistasUnicos: 100, faixaMaisTocada: { titulo: 'T', plays: 20 }, diasComMusica: 100, diasDoAno: 336 };
assert.equal(personalidade({ ...base, hora: 7 }).tipo, 'The Early Bird');
assert.equal(personalidade({ ...base, parteDoUm: 0.3 }).tipo, 'The Loyalist');
assert.equal(personalidade({ ...base, novos: 60 }).tipo, 'The Explorer');
assert.equal(personalidade({ ...base, faixaMaisTocada: { titulo: '<b>', plays: 200 } }).tipo, 'The Replayer');
assert.ok(!personalidade({ ...base, faixaMaisTocada: { titulo: '<b>', plays: 200 } }).linha.includes('<b>'), 'o título vai escapado');
assert.equal(personalidade({ ...base, diasComMusica: 300 }).tipo, 'The Daily Ritual');
assert.equal(personalidade(base).tipo, 'The Free Spirit');

// --- A página: os dados entram num <script> sem o poderem fechar
const html = readFileSync('src/wrapped/historia.html', 'utf8');
assert.ok(html.includes('<!--__DADOS_DO_ANO__-->'), 'a página tem o marcador dos dados');
for (const [, codigo] of html.matchAll(/<script>([\s\S]*?)<\/script>/g)) {
  // Um erro de sintaxe na página só se via ao abrir a story: aqui falha logo.
  assert.doesNotThrow(() => new Function(codigo!), 'o script da página compila');
}
const perigoso = { ...d, musicas: [{ ...d.musicas[0]!, titulo: '</script><script>alert(1)</script> $&  ' }] };
const pronta = paginaComDados(html, perigoso);
const inicioDados = pronta.indexOf('<script>window.__ANO__ = ');
assert.ok(inicioDados > 0, 'os dados entraram no lugar do marcador');
const blocoDados = pronta.slice(inicioDados + '<script>'.length, pronta.indexOf('</script>', inicioDados));
assert.ok(!blocoDados.includes('</script'), 'nenhum título fecha a etiqueta');
assert.ok(blocoDados.includes('$&'), 'o "$&" fica como está');
assert.ok(!blocoDados.includes(' '), 'nem parte a linha do JavaScript');
const dentro = JSON.parse(blocoDados.slice(blocoDados.indexOf('=') + 1).trim().replace(/;$/, ''));
assert.equal(dentro.musicas[0].titulo, perigoso.musicas[0]!.titulo, 'e o título chega inteiro');

// --- O gerado está em dia com a página, e não vai à rede
const gerado = readFileSync('src/wrapped/historiaDoAno.gerado.ts', 'utf8');
assert.equal(gerado.replace(/\r\n/g, '\n'), modulo(html), 'historiaDoAno.gerado.ts atrasado: corre node scripts/gerar-historia-do-ano.mjs');
assert.ok(!/https?:\/\//.test(gerado), 'a página embutida não pede nada à rede (as fontes vão dentro)');

console.log('ano em música: ok');
