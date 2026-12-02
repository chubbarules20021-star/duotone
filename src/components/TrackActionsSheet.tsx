import { useOfflineMode } from '../hooks/useOfflineMode';
import { RecommendationPreferences } from './RecommendationPreferences';
import { FolhaSobreAMusica } from './FolhaSobreAMusica';
import { FolhaDoCorte } from './FolhaDoCorte';
import { artistasDoNome, canalParaMostrar, displayArtist, listaDeUploads, tituloDaFaixa } from '../lib/artistName';
import Ionicons from '@expo/vector-icons/Ionicons';
import React from 'react';
import { useWindowDimensions } from 'react-native';
import { hapticNotification } from '../lib/haptics';
import type { Track } from '../types';
import { contextoParaAnalytics, type DiscoveryContext } from '../lib/contextoDaDescoberta';
import type { OrigemDaFila } from '../lib/origemDaFila';
import { registar } from '../lib/eventos';
import { menuCompacto, menuDaFaixa, type AcaoDoMenu, type IdDaAcao } from '../lib/menuDaFaixa';
import { capaParaLista } from '../lib/capaDoEcraBloqueado';
import { alternarDownload, downloadNoMenuDe, podeDescarregar, tocaSemRede, useRevisaoDosDownloads } from '../lib/descarregarFaixa';
import { alternarGuardada, garantirGuardadas } from '../lib/guardarFaixa';
import { savedKey, useSaved } from '../state/saved';
import { usePlayer } from '../state/player';
import { useOuvirJuntos } from '../state/ouvirJuntos';
import { comecarRadioDaMusica } from '../state/radioDaFaixa';
import { irParaNoIphone } from '../navigation/RootNavigator';
import { MenuFlutuante, type Ancora, type FaixaDoMenu } from './MenuFlutuante';
import type { PlayerAction } from './PlayerActionsSheet';
import { ancoraDoUltimoToque } from '../lib/ultimoToque';
import { ShareFriendSheet } from './ShareFriendSheet';
import { AddToPlaylistSheet } from './AddToPlaylistSheet';
import { avisarErro, avisarFeito } from '../lib/avisoDeRemocao';
import { AVISO_DO_NAO_INTERESSA, eSugestao, naoInteressa } from '../state/naoInteressa';
import { mensagemDeErro } from '../lib/mensagemDeErro';

import { pedirOrbita } from '../lib/orbita';
/** Uma linha de um menu que NÃO é de uma faixa -- as opções de uma playlist. */
export interface SheetAction {
  icon: keyof typeof Ionicons.glyphMap;
  label: string;
  destructive?: boolean;
  onPress: () => void;
}

interface Props {
  visible: boolean;
  track: Track | null;
  onClose: () => void;
  /**
   * Só com `track` nulo: um menu que não é de uma faixa (as opções de uma
   * playlist). Os de uma faixa não recebem linhas -- saem todos do
   * `menuDaFaixa`, iguais aos do leitor, da fila e do PC.
   */
  actions?: SheetAction[];
  /**
   * Só com `track` nulo: A QUEM é o menu (28/9). Com doze cartões de playlist
   * iguais é fácil tocar no errado, e o menu não dizia de qual era.
   */
  cabecalho?: { titulo: string; subtitulo?: string; capas: string[] } | null;
  discoveryContext?: DiscoveryContext | null;
  /** Aberto dentro de uma playlist: acrescenta "Remove from this playlist". */
  playlist?: { podeEditar: boolean; aoTirar: (track: Track) => void } | null;
  /** Depois de guardar ou tirar da biblioteca, para a lista que o abriu reler. */
  aoMudarBiblioteca?: () => void;
  /** A música do momento do teu perfil: acrescenta "Remove from profile" (24/11). */
  momentoDoPerfil?: { aoTirar: () => void } | null;
  /**
   * De onde se abriu o menu, para o "Play now" dizer de onde a música vem no
   * topo do leitor (24/11; sem isto ficava só o símbolo).
   */
  origem?: OrigemDaFila | null;
}

/**
 * O menu de uma faixa nas listas do iPhone (toque longo e "…").
 *
 * Desde 5/10 é o MENU junto ao dedo (`MenuFlutuante`), como o "⋯" do leitor e
 * as escolhas das Definições (auditoria de consistência M1): o mesmo gesto
 * abria uma folha de baixo numa lista e um menu no leitor. As folhas ficam
 * para as tarefas que vêm a seguir (Add to playlist, Share, Recommendations).
 *
 * As linhas, a ordem e os nomes vêm de lib/menuDaFaixa.ts. Cada ecrã tinha a
 * sua lista -- a Pesquisa sem "Remove", as Songs sem "Save", a playlist sem
 * "Add to playlist" e com um "Remover da playlist" em português -- e agora
 * todos pedem este e passam só o que é deles: a playlist onde está, e o que
 * reler depois de guardar.
 */
export function TrackActionsSheet({ visible, track, onClose, actions = [], cabecalho, discoveryContext, playlist, aoMudarBiblioteca, momentoDoPerfil, origem }: Props) {
  const offline = useOfflineMode();
  const { width, height } = useWindowDimensions();
  const [recommendationTrack, setRecommendationTrack] = React.useState<Track | null>(null);
  const [paraPartilhar, setParaPartilhar] = React.useState<Track | null>(null);
  /** O About de uma música (26/11, item 22): pelas reticências. */
  const [paraSobre, setParaSobre] = React.useState<Track | null>(null);
  /** O início e o fim de uma música (1/12, lib/corteDaFaixa.ts): pelas reticências. */
  const [paraCorte, setParaCorte] = React.useState<Track | null>(null);
  const [paraPlaylist, setParaPlaylist] = React.useState<Track | null>(null);
  const lida = useSaved((s) => s.loaded);
  const naLoja = useSaved((s) => (track ? s.keys.has(savedKey(track)) : false));
  const emJam = useOuvirJuntos((s) => !!s.sessao);
  useRevisaoDosDownloads();

  React.useEffect(() => { if (visible && track) garantirGuardadas(); }, [visible, track]);

  const nomeDoArtista = track ? displayArtist(track) : '';
  // Quem pôs o vídeo, quando não é o artista (1/12, o B2): "Go to channel".
  const canal = track ? canalParaMostrar(track) : null;
  const menu: AcaoDoMenu[] = track ? menuDaFaixa({
    plataforma: 'ios',
    onde: 'lista',
    semRede: offline,
    tocaSemRede: tocaSemRede(track),
    guardada: lida ? naLoja : null,
    podeDescarregar: podeDescarregar(track),
    download: downloadNoMenuDe(track),
    temArtista: !!nomeDoArtista && nomeDoArtista !== 'Unknown artist',
    canal: canal?.nome ?? null,
    playlist: playlist ? { podeEditar: playlist.podeEditar } : null,
    sugestao: !!discoveryContext || eSugestao(track),
    emJam,
    momentoDoPerfil: !!momentoDoPerfil,
  }) : [];

  const fazer = (id: IdDaAcao) => {
    const t = track;
    if (!t) return;
    onClose();
    const player = usePlayer.getState();
    switch (id) {
      case 'tocar-agora': void player.tocarMusica(t, [t], true, discoveryContext ?? undefined, origem ?? undefined); return;
      // A resposta é a Órbita (C4, 31/10): a capa voa para o mini leitor. Era mudo (A2).
      case 'tocar-a-seguir': player.playNext(t); pedirOrbita({ destino: 'seguinte', capa: capaParaLista(t.artworkUrl), titulo: tituloDaFaixa(t) }); return;
      case 'por-na-fila': player.addToQueue(t); pedirOrbita({ destino: 'fila', capa: capaParaLista(t.artworkUrl), titulo: tituloDaFaixa(t) }); return;
      case 'radio': void comecarRadioDaMusica(t); return;
      case 'guardar':
        void alternarGuardada(t).then((ficou) => {
          // Tirar já vibra com o aviso do "Undo" (3/10). Guardar voa para o
          // separador Songs (a Órbita, que vibra ao pousar); sem voo, vibra aqui.
          if (ficou && !pedirOrbita({ destino: 'guardar', capa: capaParaLista(t.artworkUrl), titulo: tituloDaFaixa(t) })) hapticNotification();
          if (ficou && discoveryContext) registar('recomendacao_guardada', contextoParaAnalytics(discoveryContext));
          aoMudarBiblioteca?.();
        }).catch((e: any) => avisarErro(mensagemDeErro(e, "Couldn't update your library.")));
        return;
      case 'por-em-playlist': setParaPlaylist(t); return;
      case 'ver-artista':
        // Com vários artistas, o primeiro (30/11); os outros pelo nome no leitor.
        irParaNoIphone({ tipo: 'artista', nome: artistasDoNome(nomeDoArtista)[0] ?? nomeDoArtista });
        return;
      case 'ver-canal': {
        const uploads = canal ? listaDeUploads(canal.id) : null;
        if (canal && uploads) irParaNoIphone({ tipo: 'disco', id: uploads, titulo: canal.nome, formato: 'Channel' });
        return;
      }
      case 'partilhar': setParaPartilhar(t); return;
      case 'sobre': setParaSobre(t); return;
      case 'inicio-e-fim': setParaCorte(t); return;
      case 'descarregar': void alternarDownload(t); return;
      case 'recomendacoes': setRecommendationTrack(t); return;
      case 'nao-interessa':
        void naoInteressa(t).then(() => avisarFeito(AVISO_DO_NAO_INTERESSA))
          .catch((e: any) => avisarErro(mensagemDeErro(e, "Couldn't save this preference.")));
        return;
      case 'tirar-da-playlist': playlist?.aoTirar(t); return;
      case 'tirar-do-perfil': momentoDoPerfil?.aoTirar(); return;
      case 'tirar-da-fila': return;
    }
  };

  // A ação corre DEPOIS de o menu sair do ecrã (o `aoFechado` do
  // MenuFlutuante): abrir uma folha enquanto a janela do menu ainda fecha
  // deixava uma janela órfã a engolir os toques. A função guardada é a deste
  // desenho, com a faixa de quando se escolheu -- o pai pode já a ter largado.
  const pendente = React.useRef<(() => void) | null>(null);
  const escolher = (f: () => void) => { pendente.current = f; onClose(); };
  // O menu de uma música é o compacto (16/10, variante B de
  // docs/menus-ios.html, lib/menuDaFaixa.ts): o coração no cabeçalho, as três
  // mais usadas em quadrados, o resto em grupos e, sem rede, um aviso só.
  const compacto = track ? menuCompacto(menu, { semRede: offline, tocaSemRede: tocaSemRede(track) }) : null;
  const paraAccao = (a: AcaoDoMenu & { motivoVisivel: string | null; inicioDeGrupo: boolean }): PlayerAction => ({
    label: a.rotulo, icon: a.icone as any, destructive: a.destrutiva,
    disabled: !!a.indisponivel, motivo: a.motivoVisivel, inicioDeGrupo: a.inicioDeGrupo,
    onPress: () => escolher(() => fazer(a.id)),
  });
  const accoes: PlayerAction[] = compacto
    ? compacto.linhas.map(paraAccao)
    : actions.map((a) => ({ label: a.label, icon: a.icon, destructive: a.destructive, onPress: () => escolher(a.onPress) }));
  const titulo = track
    ? null
    : cabecalho ? `${cabecalho.titulo}${cabecalho.subtitulo ? ` · ${cabecalho.subtitulo}` : ''}` : null;
  // O coração do cabeçalho guarda sem fechar o menu: vê-se a animação, e o
  // menu continua lá para o resto.
  const faixaDoMenu: FaixaDoMenu | null = track ? {
    capa: capaParaLista(track.artworkUrl),
    titulo: tituloDaFaixa(track),
    artista: nomeDoArtista,
    coracao: compacto?.guardar ? {
      guardada: lida ? naLoja : false,
      disponivel: !compacto.guardar.indisponivel,
      alternar: () => alternarGuardada(track).then((ficou) => {
        if (ficou && discoveryContext) registar('recomendacao_guardada', contextoParaAnalytics(discoveryContext));
        aoMudarBiblioteca?.();
      }).catch((e: any) => avisarErro(mensagemDeErro(e, "Couldn't update your library."))),
    } : null,
  } : null;
  // Nasce junto ao dedo que o pediu (5/10, lib/ultimoToque.ts), como o "⋯" do leitor.
  const ancora = React.useMemo<Ancora | null>(
    () => (visible ? ancoraDoUltimoToque({ largura: width, altura: height }) : null),
    // Só ao abrir: rodar o ecrã com o menu aberto não o muda de sítio.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [visible],
  );

  return (
    <>
      <MenuFlutuante
        visivel={visible}
        ancora={ancora}
        accoes={accoes}
        titulo={titulo}
        faixa={faixaDoMenu}
        atalhos={compacto ? compacto.atalhos.map(paraAccao) : undefined}
        aviso={compacto?.aviso ?? null}
        aoFechar={onClose}
        aoFechado={() => { const f = pendente.current; pendente.current = null; f?.(); }}
      />

      <RecommendationPreferences visible={!!recommendationTrack} track={recommendationTrack} reason={discoveryContext?.reason} onClose={()=>setRecommendationTrack(null)}/>
      <AddToPlaylistSheet visible={!!paraPlaylist} track={paraPlaylist} onClose={() => setParaPlaylist(null)} />
      <ShareFriendSheet
        visible={!!paraPartilhar}
        itemType="track"
        item={paraPartilhar}
        onClose={() => setParaPartilhar(null)}
      />
      <FolhaSobreAMusica visible={!!paraSobre} track={paraSobre} onClose={() => setParaSobre(null)} />
      <FolhaDoCorte visible={!!paraCorte} track={paraCorte} onClose={() => setParaCorte(null)} />
    </>
  );
}
