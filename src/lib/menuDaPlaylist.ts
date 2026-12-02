/**
 * O menu de uma playlist, nos dois lados (5/10, auditoria de consistência M4).
 *
 * Como o `menuDaFaixa`: aqui decide-se QUE ações há, por que ORDEM e com que
 * NOMES; os ecrãs só desenham e ligam cada `id` a uma função. Havia quatro
 * menus escritos à mão (cartão e página, PC e iPhone) e cada um tinha as suas:
 * tocar sem abrir só no iPhone, fixar e juntar no cartão só no PC, "Rename" num
 * lado e "Edit playlist" no outro.
 *
 * Sem imports: `scripts/test-menu-da-playlist.ts`.
 */

export type IdDaAcaoDaPlaylist =
  | 'tocar' | 'baralhar' | 'fila'
  | 'partilhar' | 'fixar'
  | 'editar' | 'capa' | 'tirar-capa' | 'juntar' | 'apagar' | 'pasta'
  | 'colaboradores' | 'sair'
  | 'descarregar' | 'cancelar-download' | 'tirar-downloads';

/**
 * O download da playlist inteira (15/11, só no iPhone e só dentro dela, onde
 * as músicas já estão carregadas). Ver lib/downloadDaLista.ts.
 */
export type DownloadDaPlaylist = 'nenhum' | 'parcial' | 'completo' | 'a-descarregar';

export type AcaoDaPlaylist = {
  id: IdDaAcaoDaPlaylist;
  rotulo: string;
  /** Nome de um ícone do Ionicons. */
  icone: string;
  destrutiva?: boolean;
  /** Abre um bloco novo (um fio por cima). */
  inicioDeGrupo?: boolean;
};

export type SituacaoDaPlaylist = {
  plataforma: 'ios' | 'pc';
  /** No cartão da lista (toque longo, "•••", clique direito) ou dentro dela ("⋯"). */
  onde: 'cartao' | 'pagina';
  temFaixas: boolean;
  /** É de quem abre o menu: pode editar, juntar e apagar. */
  minha: boolean;
  /**
   * Quem abre o menu colabora nela (7/10, playlists colaborativas): mexe nas
   * músicas e pode sair, mas não muda o nome nem apaga.
   */
  colaboro?: boolean;
  /** Só no PC: está nos atalhos da lateral. */
  fixada?: boolean;
  /** Só no iPhone, dentro da playlist: o que dela está descarregado. Sem isto, não há ação de download. */
  download?: DownloadDaPlaylist;
  /**
   * A capa à escolha (26/11, lib/capasDasPlaylists.ts): `false` sem a migração
   * (não se oferece); `'tem'` quando já tem uma (muda-se ou tira-se).
   */
  capa?: false | 'sem' | 'tem';
};

function acoesDoDownload(d: DownloadDaPlaylist): AcaoDaPlaylist[] {
  if (d === 'a-descarregar') return [{ id: 'cancelar-download', rotulo: 'Cancel download', icone: 'close-circle-outline' }];
  if (d === 'completo') return [{ id: 'tirar-downloads', rotulo: 'Remove download', icone: 'remove-circle-outline' }];
  if (d === 'parcial') {
    return [
      { id: 'descarregar', rotulo: 'Download the rest', icone: 'arrow-down-circle-outline' },
      { id: 'tirar-downloads', rotulo: 'Remove download', icone: 'remove-circle-outline' },
    ];
  }
  return [{ id: 'descarregar', rotulo: 'Download', icone: 'arrow-down-circle-outline' }];
}

export function menuDaPlaylist(s: SituacaoDaPlaylist): AcaoDaPlaylist[] {
  const acoes: AcaoDaPlaylist[] = [];
  // Tocar sem abrir: só no cartão. Lá dentro há os botões grandes.
  if (s.onde === 'cartao' && s.temFaixas) {
    acoes.push(
      { id: 'tocar', rotulo: 'Play', icone: 'play-outline' },
      { id: 'baralhar', rotulo: 'Shuffle', icone: 'shuffle' },
      { id: 'fila', rotulo: 'Add to queue', icone: 'list-outline' },
    );
  }
  // O download da lista inteira: primeiro, porque é a ação que se vem procurar
  // ao "⋯" de uma playlist que se quer levar sem rede.
  if (s.plataforma === 'ios' && s.onde === 'pagina' && s.temFaixas && s.download) {
    acoes.push(...acoesDoDownload(s.download));
  }
  // O QR e o link passaram para dentro desta (24/11, o botão no cartão do que vai):
  // a opção "QR code / Copy link" e a folha dela saíram.
  acoes.push({ id: 'partilhar', rotulo: 'Share with friends or groups…', icone: 'people-outline', inicioDeGrupo: acoes.length > 0 });
  // Os atalhos da lateral só existem no PC.
  if (s.plataforma === 'pc') acoes.push({ id: 'fixar', rotulo: s.fixada ? 'Unpin from sidebar' : 'Pin to sidebar', icone: 'pin-outline' });
  const colaboro = !s.minha && !!s.colaboro;
  if (s.minha || colaboro) {
    const grupo: AcaoDaPlaylist[] = [];
    // No iPhone o Edit muda o nome E a ordem; no PC só o nome. Quem colabora
    // edita a ordem e o que sai (só no iPhone), o nome é do dono.
    if (s.minha || s.plataforma === 'ios') {
      grupo.push({ id: 'editar', rotulo: s.plataforma === 'ios' ? 'Edit playlist' : 'Rename…', icone: 'pencil-outline' });
    }
    // A capa é do dono, como o nome.
    if (s.minha && s.capa) {
      grupo.push({ id: 'capa', rotulo: s.capa === 'tem' ? 'Change cover…' : 'Choose cover…', icone: 'image-outline' });
      if (s.capa === 'tem') grupo.push({ id: 'tirar-capa', rotulo: 'Remove cover', icone: 'close-circle-outline' });
    }
    if (s.onde === 'pagina') grupo.push({ id: 'juntar', rotulo: 'Merge another playlist…', icone: 'git-merge-outline' });
    // As pastas (16/11, lib/pastasDePlaylists.ts): só as minhas mudam de pasta.
    if (s.minha && s.onde === 'cartao') grupo.push({ id: 'pasta', rotulo: 'Move to folder…', icone: 'folder-outline' });
    grupo.push({ id: 'colaboradores', rotulo: s.minha ? 'Collaborators…' : 'People in this playlist', icone: 'person-add-outline' });
    if (s.minha) grupo.push({ id: 'apagar', rotulo: 'Delete playlist', icone: 'trash-outline', destrutiva: true });
    else grupo.push({ id: 'sair', rotulo: 'Leave playlist', icone: 'exit-outline', destrutiva: true });
    grupo[0] = { ...grupo[0], inicioDeGrupo: true };
    acoes.push(...grupo);
  }
  return acoes;
}
