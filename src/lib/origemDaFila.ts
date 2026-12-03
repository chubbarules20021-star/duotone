/**
 * De onde vem o que está a tocar: o "From Chill Vibes" do Now Playing do PC.
 *
 * Pura e sem imports de runtime, testada em `scripts/test-origem-da-fila.ts`.
 * A store guarda a origem (`origemDaFila`); isto decide quando ela muda e o
 * que se diz dela.
 */

export type TipoDeOrigem =
  | 'playlist' | 'guardadas' | 'artista' | 'album' | 'mistura' | 'prateleira' | 'pesquisa'
  /** As músicas de uma conversa (5/11, lib/musicasDaConversa.ts): sem página para onde voltar. */
  | 'conversa'
  /** O perfil de alguém (24/11): a música do momento, as mais tocadas, as recentes. `id` é a pessoa; sem ele, o teu. */
  | 'perfil'
  /** O Radio de uma música (25/11, state/radioDaFaixa.ts): a semente diz "Radio", como as que ele mete. */
  | 'radio';

export type OrigemDaFila = {
  tipo: TipoDeOrigem;
  /** Como se vê: o nome da playlist, do artista, da prateleira, ou o texto procurado. */
  nome: string;
  /** Para voltar lá: o id da playlist ou da mistura. */
  id?: string;
};

type Chamada = { interno: boolean; mesmaFila: boolean };

/**
 * A origem depois de um `playTrack`.
 *
 * `pedida` tem três valores e os três contam: uma origem (quem tocou disse de
 * onde), `null` (disse que não há nenhuma) e `undefined` (não disse nada).
 *
 * Sem nada dito, só uma lista NOVA a apaga. O `next`, o `prev` e o salto de uma
 * faixa que falhou são `interno`; tocar numa linha do Up next passa a MESMA
 * fila. Nenhum deles começou nada, e a origem fica. Uma lista nova de um ecrã
 * que ainda não diz de onde vem fica sem origem: é melhor calar do que mostrar
 * a da lista anterior.
 */
export function origemAoTocar(
  anterior: OrigemDaFila | null,
  pedida: OrigemDaFila | null | undefined,
  { interno, mesmaFila }: Chamada,
): OrigemDaFila | null {
  if (pedida !== undefined) return valida(pedida);
  return interno || mesmaFila ? anterior : null;
}

/** Se a chamada começa uma lista nova -- e com ela caem as marcas do rádio. */
export function comecaListaNova(
  pedida: OrigemDaFila | null | undefined,
  { interno, mesmaFila }: Chamada,
): boolean {
  return pedida !== undefined || (!interno && !mesmaFila);
}

function valida(o: OrigemDaFila | null): OrigemDaFila | null {
  const nome = o?.nome?.trim();
  if (!o || !nome) return null;
  return { ...o, nome };
}

export type RotuloDaOrigem = {
  /** O que vem antes do nome ("From", "From search"). */
  antes: string;
  nome: string;
  /** Para onde leva um clique no nome; `null` quando não há sítio para ir. */
  alvo: OrigemDaFila | null;
};

/** Só estas têm página. Um álbum abre num diálogo, uma prateleira não é página. */
const NAVEGAVEIS: ReadonlySet<TipoDeOrigem> = new Set(['playlist', 'guardadas', 'artista', 'mistura', 'perfil']);

function alvoDe(o: OrigemDaFila): OrigemDaFila | null {
  if (!NAVEGAVEIS.has(o.tipo)) return null;
  if ((o.tipo === 'playlist' || o.tipo === 'mistura') && !o.id) return null;
  return o;
}

/**
 * A frase por cima do Now Playing, ou nada.
 *
 * O que a app meteu na fila NÃO veio da lista: uma faixa do rádio ou uma
 * sugestão do Smart Shuffle a dizer "From Chill Vibes" era mentir -- e é
 * precisamente onde alguém olha para perceber porque é que aquilo está a tocar.
 */
export function rotuloDaOrigem(
  origem: OrigemDaFila | null,
  faixa: { sugerida: boolean; doRadio: boolean },
): RotuloDaOrigem | null {
  if (faixa.sugerida) {
    return origem
      ? { antes: 'Smart shuffle pick for', nome: origem.nome, alvo: alvoDe(origem) }
      : { antes: 'From', nome: 'Smart shuffle', alvo: null };
  }
  if (faixa.doRadio) return { antes: 'From', nome: 'Radio', alvo: null };
  if (!origem) return null;
  if (origem.tipo === 'pesquisa') return { antes: 'From search', nome: `“${origem.nome}”`, alvo: null };
  if (origem.tipo === 'album') return { antes: 'From album', nome: origem.nome, alvo: null };
  return { antes: 'From', nome: origem.nome, alvo: alvoDe(origem) };
}

/**
 * A terceira linha do Now Playing do sistema (o campo do álbum; no carro e no ecrã
 * bloqueado), 3/12: a mesma frase do topo do leitor, numa linha ("From Liked Songs",
 * "From Radio", "From search “lofi”"). Sem origem, vazia (o campo sai).
 */
export function linhaDoNowPlaying(r: RotuloDaOrigem | null): string {
  return r ? `${r.antes} ${r.nome}`.trim() : '';
}

/**
 * Num Jam (24/11): a fila é a da sala, e o topo do leitor do iPhone diz "Jam" (o
 * toque abre o painel dele). Era só o símbolo, como numa música sem origem.
 */
export const ROTULO_DO_JAM: RotuloDaOrigem = { antes: 'From', nome: 'Jam', alvo: null };

export type SeccaoDoPerfil = 'momento' | 'mais-tocadas' | 'recentes' | 'a-ouvir' | 'a-seguir';

/**
 * De onde vem uma música tocada num perfil (24/11): "Ana’s song of the moment".
 *
 * Tocava sem origem e o topo do leitor ficava só com o símbolo. O nome é o
 * primeiro (o topo tem uma linha só); sem nome nenhum, o @. No teu perfil é
 * "Your ...", e a origem leva ao teu perfil (sem `id`).
 */
export function origemDoPerfil(
  seccao: SeccaoDoPerfil,
  quem: { proprio: boolean; userId: string; nome?: string | null; username?: string | null },
): OrigemDaFila {
  const primeiro = (quem.nome ?? '').trim().split(/\s+/)[0] || (quem.username ?? '').trim() || 'Friend';
  const de = quem.proprio ? 'Your' : `${primeiro}’s`;
  const nome = seccao === 'momento' ? `${de} song of the moment`
    : seccao === 'mais-tocadas' ? `${de} most played`
    : seccao === 'recentes' ? `${de} recent plays`
    : seccao === 'a-seguir' ? `${de} up next`
    : quem.proprio ? 'Your listening' : `What ${primeiro}’s playing`;
  return quem.proprio ? { tipo: 'perfil', nome } : { tipo: 'perfil', nome, id: quem.userId };
}

/**
 * A fila que se deixou ao começar outra (9/11): o "Back to Liked Songs" da fila.
 *
 * Tocar uma música da pesquisa a meio de uma playlist deitava a fila fora, e
 * voltar era ir à playlist e procurar onde se ia. A store guarda UMA (a última
 * que se deixou); voltar a ela troca as duas, como o botão do último canal.
 */
export type ResumoDaFila = {
  origem: OrigemDaFila | null;
  /** Quantas faixas tem a lista, e as chaves da primeira e da última. */
  tamanho: number;
  primeira: string | null;
  ultima: string | null;
};

const mesmaOrigem = (a: OrigemDaFila | null, b: OrigemDaFila | null): boolean =>
  !!a && !!b && a.tipo === b.tipo && (a.id ?? null) === (b.id ?? null) && a.nome === b.nome;

/**
 * Vale a pena guardar a fila que se deixa? Só com músicas por ouvir, e só se a
 * nova é OUTRA lista: tocar noutra música das mesmas Liked Songs não é sair de lá.
 * Sem origem dos dois lados, compara-se a lista (o tamanho e as pontas).
 */
export function valeGuardarAFilaDeixada(deixada: ResumoDaFila & { faltam: number }, nova: ResumoDaFila): boolean {
  if (deixada.faltam < 1) return false;
  if (mesmaOrigem(deixada.origem, nova.origem)) return false;
  if (!deixada.origem && !nova.origem) {
    return !(deixada.tamanho === nova.tamanho && deixada.primeira === nova.primeira && deixada.ultima === nova.ultima);
  }
  return true;
}

/** "Back to Liked Songs" e "43 left": a linha da fila que leva de volta. */
export function fraseDeVoltar(origem: OrigemDaFila | null, faltam: number): { rotulo: string; detalhe: string; acessivel: string } {
  const nome = origem?.nome?.trim();
  const rotulo = !origem || !nome ? 'Back to your last queue'
    : origem.tipo === 'pesquisa' ? `Back to search “${nome}”`
    : `Back to ${nome}`;
  const detalhe = `${faltam} left`;
  return { rotulo, detalhe, acessivel: `${rotulo}, ${faltam} ${faltam === 1 ? 'song' : 'songs'} left` };
}
