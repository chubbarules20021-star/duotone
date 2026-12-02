/**
 * As músicas de um artista numa lista só, e o que o cabeçalho diz delas (20/10,
 * pedido do João).
 *
 * A página tinha três separadores, "In your library", "More songs" e
 * "Albums", e o cabeçalho contava as do separador aberto: num artista de quem
 * não se guardou nada abria em "0 songs", que se lia como uma página que não
 * carregou. Agora é uma página por secções (a variante A de
 * `docs/artista-maquete.html`). Em "Songs" vêm primeiro as que são tuas
 * (marcadas pelo coração da linha) e depois as outras dele, cada grupo na
 * ordem escolhida ("Most played" ou "Newest"). O cabeçalho diz os fãs e quantas
 * são tuas, e quando são zero não diz nada.
 *
 * Puro e sem imports: `scripts/test-musicas-do-artista.ts`. Serve o iPhone
 * (`LibraryGroupScreen`) e o PC (`ArtistPage`).
 */

type Chaveavel = { source: string; sourceId: string; durationSeconds?: number | null };
const chave = (t: Chaveavel) => `${t.source}:${t.sourceId}`;

/**
 * Quanto podem diferir as durações da mesma música em dois lançamentos (o single
 * e o álbum dão 3:15 e 3:14; o "R.I.P." do Playboi Carti dá 3:09 e 3:13, por isso
 * 3 s não chegavam: 30/11, terceira volta). Duas com o mesmo título e durações
 * longe são duas músicas ("Meh", 1:59, e "@ MEH", 2:48).
 */
export const FOLGA_DA_DURACAO_S = 6;

/**
 * O que, entre parênteses, não faz de uma música outra (30/11, segunda volta):
 * os convidados, quem produziu ("[Produced By Maaly Raw]", do Lil Uzi Vert) e as
 * marcas do vídeo ("(Official Video)", "(Lyric Video)", "[Explicit]"), que o
 * `tituloDaFaixa` só tira do fim e aqui podem estar a meio
 * ("Crestside (Remix) (Official Video) (ft. Slimmy B)").
 */
const SEM_SER_OUTRA_MUSICA =
  /^(?:(?:feat\.?|ft\.?|featuring|with)\s.*|(?:prod\.?|prod\s+by|produced\s+by)\s.*|(?:official\s+)?(?:music\s+|lyrics?\s+|hd\s+|4k\s+)?(?:video|audio|visuali[sz]er|lyrics?)|explicit|clean|official|hd|hq|4k)$/;

/**
 * O título para ver se duas são a mesma música (30/11): sem acentos nem
 * maiúsculas, sem o que está em `SEM_SER_OUTRA_MUSICA` (entre parênteses, ou
 * "feat. X" e "prod. X" soltos no fim) e sem pontuação. As versões ("Remix",
 * "Live", "Slowed") ficam: são outra música. Vazio quando não sobra nada para
 * comparar (um título só com outros alfabetos).
 */
export function tituloParaComparar(titulo: string): string {
  return String(titulo ?? '')
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[([]([^()[\]]*)[)\]]/g, (bloco, dentro: string) => (SEM_SER_OUTRA_MUSICA.test(dentro.trim()) ? ' ' : bloco))
    .replace(/\s(?:feat\.?|ft\.?|featuring|prod\.?|produced\s+by)\s.*$/, ' ')
    .replace(/[^a-z0-9]+/g, '');
}

/**
 * As tuas primeiro, depois as dele que não são tuas, sem repetir nenhuma.
 * Ambas as listas já vêm ordenadas.
 *
 * `tituloDe` (30/11, o João: "nos artistas aparecem músicas repetidas"): o canal
 * traz a mesma música do single e do álbum (ou da deluxe), com ids diferentes. Com
 * ele, uma com o mesmo título e a mesma duração (`FOLGA_DA_DURACAO_S`) de uma que
 * já está na lista não entra: fica a primeira, a tua se a tens. Sem duração, não
 * se compara.
 *
 * As tuas também (30/11, terceira volta): "as tuas" de um artista são as gostadas
 * E as das tuas playlists (`getLibrary`), e uma playlist traz muitas vezes outro
 * vídeo da mesma música (o "ILoveUIHateU" gostado e o da playlist "Whole Lotta
 * Red", os dois 2:16). Ficavam as duas. Agora fica a primeira, que é a gostada (o
 * `getLibrary` põe-nas primeiro). Duas versões a sério têm outro título.
 */
export function musicasDoArtista<T extends Chaveavel>(
  tuas: readonly T[],
  dele: readonly T[],
  tituloDe?: (t: T) => string,
): T[] {
  const vistas = new Set<string>();
  /** As durações de cada título já na lista. */
  const duracoes = new Map<string, number[]>();
  const fora: T[] = [];
  const titulo = (t: T) => (tituloDe ? tituloParaComparar(tituloDe(t)) : '');
  const repetida = (t: T) => {
    const k = titulo(t);
    const d = t.durationSeconds;
    if (!k || d == null) return false;
    return (duracoes.get(k) ?? []).some((x) => Math.abs(x - d) <= FOLGA_DA_DURACAO_S);
  };
  const juntar = (t: T) => {
    vistas.add(chave(t));
    fora.push(t);
    const k = titulo(t);
    if (k && t.durationSeconds != null) duracoes.set(k, [...(duracoes.get(k) ?? []), t.durationSeconds]);
  };
  for (const t of tuas) if (!vistas.has(chave(t)) && !repetida(t)) juntar(t);
  for (const t of dele) if (!vistas.has(chave(t)) && !repetida(t)) juntar(t);
  return fora;
}

/**
 * As tuas primeiro (1/12, o B1 do PLANO-FEEDBACK; o João: "abrir a página normal do
 * artista, os que já tens em playlist ou favoritos em cima, e depois o resto"). As
 * tuas são as gostadas e as das tuas playlists (o `getLibrary`). Estável: cada grupo
 * fica pela ordem escolhida ("Most played" ou "Newest").
 */
export function tuasPrimeiro<T>(musicas: readonly T[], eTua: (t: T) => boolean): T[] {
  const tuas: T[] = [];
  const resto: T[] = [];
  for (const t of musicas) (eTua(t) ? tuas : resto).push(t);
  return [...tuas, ...resto];
}

/**
 * Os fãs do artista no catálogo, como se lê ("5.1M fans", "820K fans",
 * "940 fans"). `null` sem número.
 */
export function fasDoArtista(fas: number | null | undefined): string | null {
  if (!fas || !Number.isFinite(fas) || fas <= 0) return null;
  const curto = (n: number, sufixo: string) => `${(Math.round(n * 10) / 10).toString()}${sufixo}`;
  if (fas >= 1_000_000) return `${curto(fas / 1_000_000, 'M')} fans`;
  if (fas >= 10_000) return `${Math.round(fas / 1000)}K fans`;
  if (fas >= 1000) return `${curto(fas / 1000, 'K')} fans`;
  return `${Math.round(fas)} fans`;
}

/**
 * A linha por baixo do nome do artista: os fãs (quando o catálogo os sabe) e
 * quantas músicas dele são tuas, só quando são, e só depois de se saber (`aLer`:
 * a biblioteca ainda a chegar). `null` = não se mostra linha nenhuma.
 */
export function metaDoArtista(tuas: number, aLer: boolean, fas?: number | null): string | null {
  const partes = [fasDoArtista(fas)];
  if (!aLer && tuas > 0) partes.push(`${tuas} ${tuas === 1 ? 'song' : 'songs'} in your library`);
  const linha = partes.filter(Boolean).join(' · ');
  return linha || null;
}

/** Quantas músicas a página mostra antes de "See all songs" (20/10, variante A). */
export const MUSICAS_A_VISTA = 5;

/**
 * Quantas cabem nas Top Songs do iPhone (23/10): três colunas de quatro, que se
 * folheiam de lado. As outras estão no "›" do título.
 */
export const MUSICAS_NA_GRELHA = 12;

/** As que se veem: as primeiras, ou todas depois de "See all songs". */
export function musicasAVista<T>(musicas: readonly T[], todas: boolean, quantas = MUSICAS_A_VISTA): T[] {
  return todas ? [...musicas] : musicas.slice(0, quantas);
}

type Disco = { tipo: string; ano: string | null };

/**
 * Os álbuns de um lado e os singles e EPs do outro, cada um pela ordem em que
 * vieram (do mais recente). O que não diz "Single" nem "EP" conta como álbum.
 */
export function discografia<T extends Disco>(discos: readonly T[]): { albuns: T[]; singles: T[] } {
  const singles = (d: Disco) => /^(single|ep)$/i.test(d.tipo.trim());
  return { albuns: discos.filter((d) => !singles(d)), singles: discos.filter(singles) };
}

/** "2024 · Album", ou só o tipo quando não se sabe o ano. */
export function legendaDoDisco(d: Disco): string {
  const tipo = d.tipo.trim() || 'Album';
  return d.ano ? `${d.ano} · ${tipo}` : tipo;
}

/** Quantos "Fans also like" se mostram (cada um é uma foto pedida ao catálogo). */
export const PARECIDOS_A_VISTA = 6;

/**
 * Os parecidos que se mostram: pela ordem do catálogo, sem o próprio artista,
 * sem repetidos e sem nomes vazios. `chave` normaliza (a `chaveDeArtista`).
 */
export function parecidosAVista(
  semelhantes: readonly { nome: string }[], nome: string, chave: (n: string) => string, quantos = PARECIDOS_A_VISTA,
): string[] {
  const vistos = new Set([chave(nome)]);
  const fora: string[] = [];
  for (const s of semelhantes) {
    const n = s.nome?.trim();
    const k = n ? chave(n) : '';
    if (!k || vistos.has(k)) continue;
    vistos.add(k);
    fora.push(n);
    if (fora.length >= quantos) break;
  }
  return fora;
}

/**
 * A linha de um álbum da biblioteca: "Album" enquanto se lê e quando nenhuma
 * música dele é tua (o vazio da lista explica porquê), "Album · 12 songs" com
 * elas. Era "Album · 0 songs" logo ao abrir.
 */
export function metaDoAlbum(musicas: number, aLer: boolean): string {
  if (aLer || musicas <= 0) return 'Album';
  return `Album · ${musicas} ${musicas === 1 ? 'song' : 'songs'}`;
}
