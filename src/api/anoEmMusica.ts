import { lerReproducoes } from './listeningStats';
import { lerCatalogoDeFaixas } from './catalogoDeFaixas';
import { fotoDoArtista } from './catalogo';
import {
  artistasParaFotos, calcularAnoEmMusica, escutasDoAno, faixasParaOCatalogo, MINIMO_DE_ESCUTAS_DO_ANO,
  type AnoEmMusica, type InfoDoCatalogo,
} from '../lib/anoEmMusica';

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

  const [lidas, fotos] = await Promise.all([
    comTempo(lerCatalogoDeFaixas(faixasParaOCatalogo(rows, ano)), 8000, new Map()),
    Promise.all(artistasParaFotos(rows, ano).map(async (nome) =>
      [nome.toLowerCase(), await comTempo(fotoDoArtista(nome), 5000, null)] as const)),
  ]);
  const catalogo = new Map<string, InfoDoCatalogo>();
  for (const [k, f] of lidas) catalogo.set(k, { genero: f.genero ?? null, ano: f.ano ?? null });
  return calcularAnoEmMusica(rows, ano, { catalogo, fotos: new Map(fotos) });
}

/**
 * Há story deste ano? Para o cartão da Home, sem catálogo nem fotos: só as escutas do
 * ano, do histórico guardado no aparelho (só desce o que é novo).
 */
export async function haAnoEmMusica(ano: number): Promise<boolean> {
  const { rows, unavailable } = await lerReproducoes(new Date(ano, 0, 1).getTime());
  return !unavailable && escutasDoAno(rows, ano) >= MINIMO_DE_ESCUTAS_DO_ANO;
}
