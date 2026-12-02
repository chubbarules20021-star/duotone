/**
 * O menu de uma faixa: as mesmas ações, pela mesma ordem e com os mesmos
 * nomes em todo o lado.
 *
 * Havia sete menus e cada um dizia as coisas à sua maneira. A fila do iPhone
 * dizia "Partilhar com um amigo", o leitor "Share with a friend", as listas
 * "Share with a friend…" e o PC "Share with friends or groups…"; o PC não tinha
 * "Play next", o leitor chamava "Like" ao guardar, e cada ecrã do iPhone
 * escolhia a sua lista e a sua ordem. Quem mudava de ecrã tinha de voltar a
 * procurar.
 *
 * Agora quem decide é isto, e os menus só desenham. Um menu novo não escreve
 * rótulos: pede-os aqui e liga cada `id` a uma função.
 *
 * ## O que muda de sítio para sítio, e porquê
 *
 *  - **O que não se aplica não aparece.** No leitor não há "Play now" (já está
 *    a tocar); numa linha da fila não há "Play next" nem "Add to queue" (já lá
 *    está); no PC só há download com a casca em Tauri, que guarda o áudio
 *    (25/11; no Electron o leitor era o player oficial). As de contexto --
 *    tirar da playlist, tirar da fila -- só onde há playlist ou fila.
 *  - **O que não se pode fazer AGORA fica à vista, a dizer porquê.** Sem rede,
 *    dentro de um Jam, numa playlist que não é tua. Uma ação que desaparece
 *    obriga a adivinhar onde foi parar; uma que diz "Needs internet" já
 *    respondeu.
 *
 * Tudo em inglês, como o resto da interface. Sem imports de runtime:
 * `scripts/test-menu-da-faixa.ts` corre em Node puro.
 */
import type { DownloadNoMenu } from './downloadsExplicitos';

export type IdDaAcao =
  | 'abrir-leitor'
  | 'tocar-agora'
  | 'tocar-a-seguir'
  | 'por-na-fila'
  | 'radio'
  | 'guardar'
  | 'por-em-playlist'
  | 'ver-artista'
  | 'ver-canal'
  | 'sobre'
  | 'inicio-e-fim'
  | 'partilhar'
  | 'descarregar'
  | 'nao-interessa'
  | 'recomendacoes'
  | 'tirar-da-playlist'
  | 'tirar-da-fila'
  | 'tirar-do-perfil';

/** A ordem de todos os menus. As de contexto e destrutivas ficam no fim. */
export const ORDEM: readonly IdDaAcao[] = [
  'abrir-leitor',
  'tocar-agora',
  'tocar-a-seguir',
  'por-na-fila',
  'radio',
  'guardar',
  'por-em-playlist',
  'ver-artista',
  'ver-canal',
  'sobre',
  'inicio-e-fim',
  'partilhar',
  'descarregar',
  'nao-interessa',
  'recomendacoes',
  'tirar-da-playlist',
  'tirar-da-fila',
  'tirar-do-perfil',
];

/** Nomes do Ionicons, escritos aqui para nenhum menu escolher o seu. */
export type IconeDoMenu =
  | 'open-outline'
  | 'play-circle-outline'
  | 'play-forward-outline'
  | 'list-outline'
  | 'radio-outline'
  | 'heart'
  | 'heart-outline'
  | 'albums-outline'
  | 'mic-outline'
  | 'tv-outline'
  | 'information-circle-outline'
  | 'cut-outline'
  | 'share-social-outline'
  | 'arrow-down-circle-outline'
  | 'checkmark-circle'
  | 'close-circle-outline'
  | 'options-outline'
  | 'remove-circle-outline'
  | 'trash-outline';

/** Porque é que uma ação não se pode fazer agora. Curto: cabe numa linha por baixo do rótulo. */
export const MOTIVOS = {
  semRede: 'Needs internet',
  naoDescarregada: 'Not downloaded · needs internet',
  aVerificar: 'Checking your library…',
  semArtista: 'Artist unknown',
  soODono: 'Only the owner can remove songs',
  filaDoJam: 'The Jam queue is shared · change it in the Jam',
  filaMudou: 'The queue changed',
  radioNaJam: 'The Jam has its own Radio · change it in the Jam',
} as const;

/**
 * Onde o menu abriu. `barra`: a música que toca, na barra do leitor do PC
 * (24/10), com o "Open Now Playing" e o artista que o leitor não tem.
 */
export type OndeAbriu = 'lista' | 'leitor' | 'fila' | 'barra';

export interface ContextoDoMenu {
  plataforma: 'ios' | 'pc';
  onde: OndeAbriu;
  semRede: boolean;
  /**
   * A faixa toca sem rede (está descarregada). No PC é sempre `false`: o
   * leitor de lá precisa de rede para tudo.
   */
  tocaSemRede: boolean;
  /** `null` enquanto não se sabe (a biblioteca ainda não foi lida). */
  guardada: boolean | null;
  /** Faixa do YouTube, no iPhone. */
  podeDescarregar: boolean;
  /**
   * O download PEDIDO (lib/downloadsExplicitos.ts), não o ficheiro em disco:
   * uma faixa que só tocou também está em disco, e não foi descarregada.
   */
  download: DownloadNoMenu;
  /** Um nome de artista a sério, e não o "Unknown artist" do `displayArtist`. */
  temArtista: boolean;
  /**
   * O canal que pôs a música, quando não é o artista dela (1/12, o B2;
   * `canalParaMostrar`): ganha o "Go to channel".
   */
  canal?: string | null;
  /** Presente quando o menu abriu dentro de uma playlist. */
  playlist?: { podeEditar: boolean } | null;
  /** Presente quando o menu abriu numa linha da fila (que não a que toca). */
  fila?: { emJam: boolean; mudou: boolean } | null;
  /** Dentro de uma Jam: o Radio é o da sala (o "Start Radio" diz porquê). */
  emJam?: boolean;
  /**
   * A música foi a app que a sugeriu (Radio, Smart Shuffle, uma prateleira de
   * descoberta): ganha o "Not interested" (7/10), também no leitor.
   */
  sugestao?: boolean;
  /**
   * A música do momento do TEU perfil (24/11): ganha o "Remove from profile". Era a
   * única ação da folha antiga "Track actions", que o perfil ainda abria no iPhone.
   */
  momentoDoPerfil?: boolean;
}

export interface AcaoDoMenu {
  id: IdDaAcao;
  rotulo: string;
  icone: IconeDoMenu;
  destrutiva: boolean;
  /** Porque não se pode fazer agora, ou `null`. Nunca some por isso. */
  indisponivel: string | null;
}

/**
 * O menu do LEITOR e curto de proposito.
 *
 * Ali dentro so ficam as tres coisas que se fazem a uma musica enquanto ela
 * toca: guardar, por numa playlist, partilhar. O resto saiu a pedido do Joao
 * (12/9) e nenhuma delas fica sem porta: o nome do artista no proprio leitor
 * ja abre a pagina dele, e o download e as recomendacoes vivem nos menus das
 * listas, que e de onde se trata da biblioteca. Um menu de dez linhas por cima
 * da capa e uma lista para ler, e ninguem esta ali para ler.
 */
function aplicaSe(id: IdDaAcao, c: ContextoDoMenu): boolean {
  switch (id) {
    case 'abrir-leitor': return c.onde === 'barra';
    case 'tocar-agora': return c.onde === 'lista' || c.onde === 'fila';
    case 'tocar-a-seguir':
    case 'por-na-fila': return c.onde === 'lista';
    // O "Start Radio" (15/11): o Radio desta música. Não no menu curto do
    // leitor (12/9): lá o Radio está na pastilha da fila.
    case 'radio':
    case 'ver-artista':
    case 'recomendacoes': return c.onde !== 'leitor';
    case 'ver-canal': return c.onde !== 'leitor' && !!c.canal;
    case 'nao-interessa': return !!c.sugestao;
    // No PC também (25/11), com a casca em Tauri: é ela que diz `podeDescarregar`.
    case 'descarregar': return c.podeDescarregar && c.onde !== 'leitor';
    case 'tirar-da-playlist': return c.onde === 'lista' && !!c.playlist;
    case 'tirar-da-fila': return c.onde === 'fila' && !!c.fila;
    case 'tirar-do-perfil': return c.onde === 'lista' && !!c.momentoDoPerfil;
    // O About do iPhone (26/11): pelas reticências, no leitor e nas listas. O PC tem a aba dele.
    case 'sobre': return c.plataforma === 'ios' && (c.onde === 'leitor' || c.onde === 'lista');
    // O início e o fim de uma música (1/12, lib/corteDaFaixa.ts): é coisa de
    // quem a ouve, por isso também no menu curto do leitor. Não numa linha da
    // fila, que é sobre a ordem e não sobre a música.
    case 'inicio-e-fim': return c.onde !== 'fila';
    default: return true;
  }
}

function descrever(id: IdDaAcao, c: ContextoDoMenu): AcaoDoMenu {
  const semRede = c.semRede ? MOTIVOS.semRede : null;
  const tocar = c.semRede && !c.tocaSemRede
    ? (c.plataforma === 'ios' || c.podeDescarregar ? MOTIVOS.naoDescarregada : MOTIVOS.semRede)
    : null;
  const acao = (rotulo: string, icone: IconeDoMenu, indisponivel: string | null, destrutiva = false): AcaoDoMenu =>
    ({ id, rotulo, icone, destrutiva, indisponivel });

  switch (id) {
    case 'abrir-leitor': return acao('Open Now Playing', 'open-outline', null);
    case 'tocar-agora': return acao('Play now', 'play-circle-outline', tocar);
    case 'tocar-a-seguir': return acao('Play next', 'play-forward-outline', tocar);
    case 'por-na-fila': return acao('Add to queue', 'list-outline', tocar);
    case 'radio': return acao('Start Radio', 'radio-outline', semRede ?? (c.emJam ? MOTIVOS.radioNaJam : null));
    case 'guardar': return c.guardada
      ? acao('Remove from Liked Songs', 'heart', semRede)
      : acao('Add to Liked Songs', 'heart-outline', semRede ?? (c.guardada === null ? MOTIVOS.aVerificar : null));
    // No PC abre um painel ao lado (24/10), com a seta: as reticências querem dizer "abre uma folha".
    case 'por-em-playlist': return acao(c.plataforma === 'pc' ? 'Add to playlist' : 'Add to playlist…', 'albums-outline', semRede);
    case 'ver-artista': return acao('View artist', 'mic-outline', c.temArtista ? null : MOTIVOS.semArtista);
    case 'ver-canal': return acao('Go to channel', 'tv-outline', semRede);
    case 'sobre': return acao('About this song', 'information-circle-outline', null);
    // Sem rede também: fica neste aparelho e segue para a conta quando a rede voltar.
    case 'inicio-e-fim': return acao('Start and end…', 'cut-outline', null);
    case 'partilhar': return acao('Share with friends or groups…', 'share-social-outline', semRede);
    // Tirar um download não precisa de rede; fazê-lo sim -- a não ser que o
    // ficheiro já esteja em disco (tocou antes): aí "Download" só o guarda.
    case 'descarregar':
      if (c.download === 'descarregada') return acao('Remove download', 'checkmark-circle', null);
      if (c.download === 'a-descarregar') return acao('Cancel download', 'close-circle-outline', null);
      return acao('Download', 'arrow-down-circle-outline', c.tocaSemRede ? null : semRede);
    case 'nao-interessa': return acao('Not interested', 'remove-circle-outline', semRede);
    case 'recomendacoes': return acao('Recommendations…', 'options-outline', semRede);
    case 'tirar-da-playlist': return acao('Remove from this playlist', 'trash-outline',
      c.playlist && !c.playlist.podeEditar ? MOTIVOS.soODono : semRede, true);
    case 'tirar-da-fila': return acao('Remove from queue', 'trash-outline',
      c.fila?.emJam ? MOTIVOS.filaDoJam : c.fila?.mudou ? MOTIVOS.filaMudou : null, true);
    case 'tirar-do-perfil': return acao('Remove from profile', 'close-circle-outline', semRede, true);
  }
}

/** As ações deste menu, já pela ordem certa e com o motivo das indisponíveis. */
export function menuDaFaixa(c: ContextoDoMenu): AcaoDoMenu[] {
  return ORDEM.filter((id) => aplicaSe(id, c)).map((id) => descrever(id, c));
}

// ------------------------------------------------- o menu compacto (iPhone) --

/**
 * Os grupos, pela ordem (C3 da auditoria de UI, 16/10): tocar, guardar,
 * sobre a música, o gosto, e o que tira. O traço entre grupos ajuda a achar
 * uma ação pela posição.
 */
export const GRUPO: Readonly<Record<IdDaAcao, number>> = {
  'abrir-leitor': 0, 'tocar-agora': 0, 'tocar-a-seguir': 0, 'por-na-fila': 0, 'radio': 0,
  'guardar': 1, 'por-em-playlist': 1,
  'ver-artista': 2, 'ver-canal': 2, 'sobre': 2, 'inicio-e-fim': 2, 'partilhar': 2, 'descarregar': 2,
  'nao-interessa': 3, 'recomendacoes': 3,
  'tirar-da-playlist': 4, 'tirar-da-fila': 4, 'tirar-do-perfil': 4,
};

/** Os quadrados do menu compacto, pela ordem, com o nome curto que lá cabe. */
export const ATALHOS: readonly IdDaAcao[] = ['tocar-a-seguir', 'por-na-fila', 'por-em-playlist'];
export const ROTULO_CURTO: Readonly<Partial<Record<IdDaAcao, string>>> = {
  'tocar-a-seguir': 'Play next', 'por-na-fila': 'Queue', 'por-em-playlist': 'Playlist',
};

/** O aviso único do menu compacto sem rede, no lugar de um por linha. */
export const AVISO_SEM_REDE = {
  descarregada: 'Offline · downloaded',
  naoDescarregada: 'Offline · not downloaded',
} as const;

export type LinhaDoMenu = AcaoDoMenu & {
  /** Começa um grupo: leva o traço por cima. */
  inicioDeGrupo: boolean;
  /** O motivo que se ESCREVE. Sem rede, o aviso de cima já o diz. */
  motivoVisivel: string | null;
};

export type MenuCompacto = {
  /** O "guardar", que vai para o coração do cabeçalho. */
  guardar: AcaoDoMenu | null;
  /** Os quadrados (dois ou três), ou nenhum. */
  atalhos: LinhaDoMenu[];
  /** O resto, em grupos. */
  linhas: LinhaDoMenu[];
  aviso: string | null;
};

/**
 * O menu compacto de uma música no iPhone (16/10, variante B de
 * `docs/menus-ios.html`): o coração vai para o cabeçalho, as três que mais se
 * usam vão para quadrados, e o resto fica em grupos. Sem rede, um aviso só no
 * topo em vez de "Needs internet" por baixo de cada linha -- era isso que
 * fazia o menu passar dos 700 pt. Os outros motivos (só o dono, a fila do
 * Jam) continuam escritos: esses o aviso não explica.
 */
export function menuCompacto(acoes: readonly AcaoDoMenu[], c: Pick<ContextoDoMenu, 'semRede' | 'tocaSemRede'>): MenuCompacto {
  const doAviso = new Set<string>([MOTIVOS.semRede, MOTIVOS.naoDescarregada]);
  const linha = (a: AcaoDoMenu): LinhaDoMenu => ({
    ...a,
    inicioDeGrupo: false,
    motivoVisivel: c.semRede && a.indisponivel && doAviso.has(a.indisponivel) ? null : a.indisponivel,
  });
  const presentes = ATALHOS.filter((id) => acoes.some((a) => a.id === id));
  // Um quadrado sozinho não é uma fila de atalhos: fica na lista.
  const emQuadrados = new Set(presentes.length >= 2 ? presentes : []);
  const atalhos = ATALHOS.filter((id) => emQuadrados.has(id))
    .map((id) => linha(acoes.find((a) => a.id === id)!))
    .map((a) => ({ ...a, rotulo: ROTULO_CURTO[a.id] ?? a.rotulo }));
  const linhas: LinhaDoMenu[] = [];
  for (const a of acoes) {
    if (a.id === 'guardar' || emQuadrados.has(a.id)) continue;
    const anterior = linhas[linhas.length - 1];
    linhas.push({ ...linha(a), inicioDeGrupo: !!anterior && GRUPO[anterior.id] !== GRUPO[a.id] });
  }
  return {
    guardar: acoes.find((a) => a.id === 'guardar') ?? null,
    atalhos,
    linhas,
    aviso: c.semRede ? (c.tocaSemRede ? AVISO_SEM_REDE.descarregada : AVISO_SEM_REDE.naoDescarregada) : null,
  };
}

// ------------------------------------------- as ações de uma linha ----

/**
 * As ações do VoiceOver numa linha que se reordena (A5 da auditoria de
 * elevação, 31/10): a fila e a playlist em edição. Arrumar só se fazia com o
 * dedo (a pega, o toque longo, o deslize para tirar), e com o VoiceOver nada
 * disso se alcança. A linha passa a ser um só elemento, com estas ações no
 * rotor; os nomes são os do menu.
 */
export type NomeDaAcaoDaLinha = 'activate' | 'subir' | 'descer' | 'tirar' | 'guardar' | 'menu';
export type AcaoDaLinha = { name: NomeDaAcaoDaLinha; label: string };

export function acoesDaLinha(c: {
  indice: number; total: number;
  /** Tocar ao ativar (um toque duplo). Na playlist em edição a linha não toca. */
  tocar: boolean;
  /** Na fila de uma Jam, ou com um amigo a mandar, não se reordena nem se tira. */
  podeMover: boolean;
  tirar: 'fila' | 'playlist' | null;
  /** `null`: sem "Like" (a edição de uma playlist não guarda). */
  guardada: boolean | null;
  menu: boolean;
}): AcaoDaLinha[] {
  const acoes: AcaoDaLinha[] = [];
  if (c.tocar) acoes.push({ name: 'activate', label: 'Play' });
  if (c.podeMover && c.indice > 0) acoes.push({ name: 'subir', label: 'Move up' });
  if (c.podeMover && c.indice < c.total - 1) acoes.push({ name: 'descer', label: 'Move down' });
  if (c.podeMover && c.tirar) acoes.push({ name: 'tirar', label: c.tirar === 'fila' ? 'Remove from queue' : 'Remove from this playlist' });
  if (c.guardada !== null) acoes.push({ name: 'guardar', label: c.guardada ? 'Remove from Liked Songs' : 'Add to Liked Songs' });
  if (c.menu) acoes.push({ name: 'menu', label: 'More options' });
  return acoes;
}

/** O que se anuncia depois de mudar uma música de sítio (o VoiceOver e o leitor de ecrã do PC). */
export function fraseDoMover(titulo: string, posicao: number): string {
  return `Moved ${titulo} to position ${posicao}`;
}
