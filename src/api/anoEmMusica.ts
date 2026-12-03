import { lerReproducoes } from './listeningStats';
import { chaveDoCatalogo, lerCatalogoDeFaixas } from './catalogoDeFaixas';
import { fotoDoArtista, resolverFaixa } from './catalogo';
import {
  artistasParaFotos, calcularAnoEmMusica, escolherParaCompletar, escutasDoAno, faixasParaCompletar, faixasParaOCatalogo,
  MINIMO_DE_ESCUTAS_DO_ANO, type AnoEmMusica, type InfoDoCatalogo,
} from '../lib/anoEmMusica';
import { chaveDeArtista, displayArtist, nomesDeConfianca, tituloDaFaixa } from '../lib/artistName';
import { artistaDasEscutas } from '../lib/artistasDasEscutas';
import type { FaixaResolvida } from './catalogo';
import { lembrarNoAparelho } from '../lib/catalogoNoAparelho';
import type { PlayRow } from '../lib/listeningStats';
import type { Track } from '../types';

/** Não esperar mais do que isto por um extra: sem ele a página só perde o que dele depende. */
function comTempo<T>(p: Promise<T>, ms: number, senao: T): Promise<T> {
  return new Promise((resolve) => {
    const t = setTimeout(() => resolve(senao), ms);
    p.then((v) => { clearTimeout(t); resolve(v); }, () => { clearTimeout(t); resolve(senao); });
  });
}

/**
 * Os dados da story do ano.
 *
 * Custo (2/12/2026): as escutas vêm do histórico guardado no aparelho (só desce o
 * que é novo desde a última leitura, 11/11); o catálogo pergunta no máximo 800
 * faixas (este ano e o anterior), em lotes de 150, e o que já respondeu fica no
 * aparelho; as fotos são as do `fotoDoArtista`, também guardadas. Uma abertura por
 * ano e por pessoa, mais as que ela pedir no Year in review.
 *
 * `'indisponivel'`: sem rede nem histórico guardado. `null`: o ano tem pouca música.
 */
export async function lerAnoEmMusica(ano: number): Promise<AnoEmMusica | null | 'indisponivel'> {
  const { rows, unavailable } = await lerReproducoes(null);
  if (unavailable) return 'indisponivel';
  // Antes de ir à rede: um ano sem música chega não pede catálogo nem fotos.
  if (!calcularAnoEmMusica(rows, ano)) return null;

  // As fotos esperam pouco (3/12): vão numa fila do Deezer que, ao abrir a app, está
  // cheia (a Daily mix, os parecidos, os lançamentos), e com 5 s as do fim da lista
  // (os novos) e às vezes a do n.º 1 ficavam por chegar. As que faltarem entram na
  // story depois de ela abrir (`fotosEmFalta`, HistoriaDoAno). O catálogo pergunta
  // outra vez pelas faixas que o aparelho guardou sem género nem ano.
  const [lidas, fotos] = await Promise.all([
    comTempo(lerCatalogoDeFaixas(faixasParaOCatalogo(rows, ano), { refrescarSemGeneroEAno: true }), 8000, new Map<string, FaixaResolvida>()),
    Promise.all(artistasParaFotos(rows, ano, artistaDasEscutas(rows)).map(async (nome) =>
      [nome.toLowerCase(), await comTempo(fotoDoArtista(nome), 2500, null)] as const)),
  ]);
  const catalogo = new Map<string, InfoDoCatalogo>();
  for (const [k, f] of lidas) catalogo.set(k, { genero: f.genero ?? null, ano: f.ano ?? null });
  return calcularAnoEmMusica(rows, ano, { catalogo, fotos: new Map(fotos), artistaDe: artistaDasEscutas(rows, lidas) });
}

/**
 * Há story deste ano? Para o cartão da Home, sem catálogo nem fotos: só as escutas do
 * ano, do histórico guardado no aparelho (só desce o que é novo).
 */
export async function haAnoEmMusica(ano: number): Promise<boolean> {
  const { rows, unavailable } = await lerReproducoes(new Date(ano, 0, 1).getTime());
  return !unavailable && escutasDoAno(rows, ano) >= MINIMO_DE_ESCUTAS_DO_ANO;
}

/**
 * Completa o género e o ano das faixas que mais pesam no ano (3/12/2026).
 *
 * As faixas resolvidas antes de o catálogo ter estas colunas ficaram sem elas, e a
 * tabela partilhada não aceita updates (a primeira linha fica). Medido nesse dia, numa
 * conta com 14 122 escutas no ano: 73 % das escutas das 400 mais ouvidas eram dessas,
 * e a story ficava sem o "Top genre" e sem a idade musical (pedem 30 % do tempo).
 *
 * Resolve-se outra vez pelo Deezer (`resolverFaixa`, as mesmas regras de aceitação:
 * uma ou duas buscas e o álbum, que fica na cache) só o que falta, da que pesa mais
 * para a que pesa menos, até o catálogo cobrir 60 % do peso (`escolherParaCompletar`,
 * no máximo 120 faixas). O género e o ano juntam-se à resposta que o aparelho já
 * tinha e ficam nele (`lembrarNoAparelho`); a tabela não muda.
 *
 * Aos bocados (5 faixas, 3 s de folga): a fila do Deezer é a da app toda, e o resto
 * (a Daily mix, a página de um artista) passa entre eles. Pára quando `parar()` diz.
 */
export async function completarGeneroEAno(rows: readonly PlayRow[], ano: number, parar: () => boolean): Promise<number> {
  const faixas = faixasParaCompletar(rows, ano);
  if (!faixas.length) return 0;
  const catalogo = await lerCatalogoDeFaixas(faixas, { refrescarSemGeneroEAno: true }).catch(() => new Map());
  const escolhidas = escolherParaCompletar(faixas, catalogo);
  if (!escolhidas.length) return 0;
  const comoFaixa = (f: (typeof faixas)[number]) => ({
    source: f.source, sourceId: f.sourceId, title: f.title, artist: f.artist ?? '', durationSeconds: f.durationSeconds,
  }) as unknown as Track;
  const confianca = nomesDeConfianca(faixas.map(comoFaixa));
  let completas = 0;
  for (let i = 0; i < escolhidas.length; i++) {
    if (parar()) break;
    if (i > 0 && i % 5 === 0) {
      await new Promise((r) => setTimeout(r, 3000));
      if (parar()) break;
    }
    const f = escolhidas[i]!;
    const t = comoFaixa(f);
    const artista = displayArtist(t);
    const achado = await resolverFaixa({
      titulo: tituloDaFaixa(t),
      artista,
      artistaFiavel: artista !== 'Unknown artist' && confianca.has(chaveDeArtista(artista)),
      duracaoSegundos: f.durationSeconds ?? null,
    }).catch(() => null);
    if (!achado || (!achado.genero && !achado.ano)) continue;
    const k = chaveDoCatalogo(f.source, f.sourceId);
    const antes = catalogo.get(k);
    // O que o catálogo já dizia da faixa fica (o artista, o título); só se junta o que faltava.
    void lembrarNoAparelho(k, antes ? { ...antes, genero: antes.genero ?? achado.genero, ano: antes.ano ?? achado.ano } : achado);
    completas++;
  }
  return completas;
}

/**
 * O que a story vai precisar, adiantado com o cartão na Home (3/12/2026): as fotos dos
 * artistas (ficam no aparelho, e ao abrir a story já lá estão) e o género e o ano das
 * faixas que mais pesam. Uma vez por sessão, quem chama decide quando.
 */
export async function prepararAnoEmMusica(ano: number, parar: () => boolean): Promise<void> {
  const { rows, unavailable } = await lerReproducoes(new Date(ano, 0, 1).getTime());
  if (unavailable || escutasDoAno(rows, ano) < MINIMO_DE_ESCUTAS_DO_ANO) return;
  for (const nome of artistasParaFotos(rows, ano, artistaDasEscutas(rows))) {
    if (parar()) return;
    await fotoDoArtista(nome).catch(() => null);
  }
  await completarGeneroEAno(rows, ano, parar);
}
