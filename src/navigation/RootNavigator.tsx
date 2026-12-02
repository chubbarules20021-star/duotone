import { useAtalhosDoIcone } from '../hooks/useAtalhosDoIcone';
import { useAparencia } from '../state/aparencia';
import { GRAFITE_DAS_FOLHAS } from '../lib/aparencia';
import type { NavigatorScreenParams } from '@react-navigation/native';
import { CommonActions } from '@react-navigation/native';
import { rotaNoIphone, type Destino } from '../lib/destinos';
import { eLinkDeControlo } from '../lib/atalhosDoIcone';
import { eLinkDaPlaylist } from '../lib/linkDaPlaylist';
import { DestinosProvider } from './destinos';
import { registarToque } from '../lib/ultimoToque';
import {useReducedMotion} from '../hooks/useReducedMotion';
import { OfflineNotice,withInternet } from '../components/OfflineNotice';
import { FaixaSemRede } from '../components/FaixaSemRede';
import { useConnectivity } from '../state/connectivity';
import { useSocial } from '../state/social';
import { naoLidasPorAmigo } from '../lib/social';
import { FriendProfileScreen } from '../screens/FriendProfileScreen';
import { BarreiraDeErros } from '../components/BarreiraDeErros';
import { anotarEcra } from '../state/saudeDaApp';
import {
  DarkTheme,
  LinkingOptions,
  NavigationContainer,
  Theme,
  createNavigationContainerRef,
  getFocusedRouteNameFromRoute,
} from '@react-navigation/native';
import { createMaterialTopTabNavigator } from '@react-navigation/material-top-tabs';
import { useSaltoDeSeparador } from '../state/saltoDeSeparador';
import { BarraDeSeparadores } from './BarraDeSeparadores';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import React, { useEffect, useMemo } from 'react';
import { Animated, StyleSheet, View, ActivityIndicator, useWindowDimensions } from 'react-native';
import { veuDoFundo } from '../state/transicaoDoLeitor';
import { Gaveta } from '../components/Gaveta';
import { BordaDaGaveta, CosturaDaGaveta, VeuDaGaveta } from '../components/BordaDaGaveta';
import { aberturaVista, larguraDaGaveta, useEcraAtual, useGaveta } from '../state/gaveta';
import { raioDosCantosDoEcra } from '../lib/gaveta';
import { initialWindowMetrics } from 'react-native-safe-area-context';
import { HandoffBanner } from '../components/HandoffBanner';
import { FolhaDoOutroAparelho } from '../components/OutroAparelho';
import { PlayerRoot } from '../components/PlayerRoot';
import { PreEscutaDoRefrao } from '../components/PreEscutaDoRefrao';
import { Doca } from '../components/Doca';
import { FundoDasPaginas } from '../components/FundoDasPaginas';
import { atualizarDoca } from '../state/doca';
import { ArtistsScreen } from '../screens/ArtistsScreen';
import { AuthScreen } from '../screens/AuthScreen';
import { ImportYouTubeScreen } from '../screens/ImportYouTubeScreen';
import { ListeningStatsScreen } from '../screens/ListeningStatsScreen';
import { DownloadsScreen } from '../screens/DownloadsScreen';
import { LibraryCheckScreen } from '../screens/LibraryCheckScreen';
import { RetrospetivaScreen } from '../screens/RetrospetivaScreen';
import { LibraryGroupScreen } from '../screens/LibraryGroupScreen';
import { PrateleiraScreen } from '../screens/PrateleiraScreen';
import type { NomeDaPrateleira } from '../state/recomendacoes';
import { PlaylistDetailScreen } from '../screens/PlaylistDetailScreen';
import { AlbunsGuardadosScreen } from '../screens/AlbunsGuardadosScreen';
import { AlbumScreen, type ParametrosDoAlbum } from '../screens/AlbumScreen';
import { VocesOsDoisScreen } from '../screens/VocesOsDoisScreen';
import { PlaylistsScreen } from '../screens/PlaylistsScreen';
import { ProfileScreen } from '../screens/ProfileScreen';
import { SearchScreen } from '../screens/SearchScreen';
import { SettingsScreen } from '../screens/SettingsScreen';
import { FilaScreen } from '../screens/FilaScreen';
import { FolhaScreen } from '../screens/FolhaScreen';
import type { DetentesDaFolha } from '../state/folhasNativas';
import { SongsScreen } from '../screens/SongsScreen';
import { SocialScreen } from '../screens/SocialScreen';
import { ConversaScreen } from '../screens/ConversaScreen';
import { useAuth } from '../state/auth';
import { colors } from '../theme';
import { useTheme } from '../state/theme';
import { useNotifications } from '../state/notifications';
import { useInAppNotifications } from '../hooks/useInAppNotifications';
import { NotificationBanner } from '../components/NotificationBanner';
import { AvisoDeRemocao } from '../components/AvisoDeRemocao';
import { FolhaDoAmigo } from '../components/FolhaDoAmigo';
import { FolhaDoPresetPartilhado } from '../components/FolhaDoPresetPartilhado';
import { AvisoDaReproducao } from '../components/AvisoDaReproducao';
import { ProgressoDaImportacao } from '../components/ProgressoDaImportacao';
import { LeitorDoSpotifyPartilhado } from '../components/LeitorDoSpotifyPartilhado';
import { BoasVindas } from '../components/BoasVindas';
import { usePlayer } from '../state/player';
import { closeNotificationOverlays } from '../lib/notificationOverlays';
import type { NotificationTarget } from '../lib/inAppNotifications';
import { PersonalizarScreen } from '../screens/PersonalizarScreen';

import { CamadaDaOrbita } from '../components/CamadaDaOrbita';
import { CamadaDoQuadrado } from '../components/CamadaDoQuadrado';
import { PaginaDoQuadrado } from '../components/PaginaDoQuadrado';
const OnlineArtists=withInternet(ArtistsScreen,'Artists');
const OnlineImportYouTube=withInternet(ImportYouTubeScreen,'ImportYouTube');
const OnlineListeningStats=withInternet(ListeningStatsScreen,'ListeningStats');
const OnlineRetrospetiva=withInternet(RetrospetivaScreen,'Retrospetiva');
const OnlineAlbum=withInternet(AlbumScreen,'Album');
const OnlineLibraryGroup=withInternet(LibraryGroupScreen,'LibraryGroup');
const OnlinePrateleira=withInternet(PrateleiraScreen,'Prateleira');
// A Home, o perfil e o Social já não se escondem sem rede (10/11): ficam com o que
// tinham, com a faixa "No internet connection" (FaixaSemRede). Escondê-los apagava
// o que se estava a ver, e era isso que o utilizador do comboio contava.
const OnlineVocesOsDois=withInternet(VocesOsDoisScreen,'Profile');

/**
 * Os ecrãs das pilhas dos separadores (5/10, auditoria N8): a raiz de cada uma
 * (o mesmo nome do separador) e todos os detalhes. Na raiz da app ficam só os
 * separadores e as folhas (`RootStackParamList`).
 */
export type PilhaParamList = {
  Search: undefined;
  Songs: undefined;
  Profile: undefined;
  Social: undefined;
  Settings: undefined;
  /** A personalização (10/10): o fundo, as listas e o leitor. */
  Personalizar: undefined;
  ListeningStats: {userId?:string} | undefined;
  Retrospetiva: {ano?:number;userId?:string} | undefined;
  Downloads: undefined;
  /** O Library check. Ver `screens/LibraryCheckScreen.tsx`. */
  LibraryCheck: undefined;
  FriendProfile: {userId:string};
  Conversa: {kind:'friend'|'group';id:string};
  /** A pagina sobre ti e um amigo. Ver `screens/VocesOsDoisScreen.tsx`. */
  VocesOsDois: { userId: string; nome?: string };
  Playlists: undefined;
  /** Os álbuns guardados (15/11): a grelha que a pasta das Playlists abre. */
  AlbunsGuardados: undefined;
  /** Um álbum numa página (26/11, item 15 do plano de melhorias): era uma folha. */
  Album: ParametrosDoAlbum;
  /** Uma pasta de playlists (16/11): o ecrã das Playlists, só com as dela. */
  PastaDePlaylists: { nome: string; voo?: string };
  /** `editar`: abre já na edição (o "Edit playlist" do toque longo, 28/9). */
  /** `voo` (24/11): abriu por um quadrado, e a página espera a capa pousar (`PaginaDoQuadrado`). */
  PlaylistDetail: { id: string; name: string; editar?: boolean; pessoas?: boolean; voo?: string };
  ImportYouTube: undefined;
  Artists: undefined;
  /** `capa`: a imagem que se tocou para abrir o artista; a página abre com ela (23/10). */
  LibraryGroup: { type: 'album' | 'artist'; name: string; capa?: string | null; voo?: string };
  /**
   * A lista completa de uma prateleira de recomendações ou de uma mistura.
   *
   * Leva a ORIGEM e não as faixas: assim é uma vista sobre a store, e não uma
   * cópia congelada que fica a mostrar o que já não existe depois de um
   * refrescar.
   */
  Prateleira: {
    titulo: string;
    fonte:
      | { tipo: 'prateleira'; nome: NomeDaPrateleira }
      | { tipo: 'mistura'; id: string }
      /** A Daily mix do iPhone. Ver `state/misturaDoDia.ts`. */
      | { tipo: 'doDia' };
    voo?: string;
  };
};

/**
 * A raiz: os separadores e as folhas. Os ecrãs das pilhas também cabem no
 * tipo, para os ecrãs tiparem a navegação com um nome só (o pedido sobe da
 * pilha até quem o conhece).
 */
export type RootStackParamList = PilhaParamList & {
  Tabs: NavigatorScreenParams<TabsParamList>;
  /** A fila numa folha nativa do iOS (3/10, `screens/FilaScreen.tsx`). */
  Fila: undefined;
  /**
   * As outras folhas, nativas no iOS (4/10, `screens/FolhaScreen.tsx`): o
   * conteúdo vive em `state/folhasNativas.ts`, pelo `id`.
   */
  Folha: { id: string; detentes?: DetentesDaFolha };
};

/** Os separadores de baixo; cada um é uma pilha (5/10). Exportado para quem
 *  precisa de saltar de um para outro. */
export type TabsParamList = {
  Search: NavigatorScreenParams<PilhaParamList> | undefined;
  Songs: NavigatorScreenParams<PilhaParamList> | undefined;
  Artists: NavigatorScreenParams<PilhaParamList> | undefined;
  Playlists: NavigatorScreenParams<PilhaParamList> | undefined;
  Profile: NavigatorScreenParams<PilhaParamList> | undefined;
  /**
   * O Social e uma SECCAO, e nao um ecra empilhado -- mas nao aparece na
   * barra.
   *
   * Porque mudou: a app muda de seccao a arrastar para os lados, e o Perfil
   * era a ultima. Arrastar para la dele nao fazia nada, e o Social so se
   * abria por botao. Como seccao, o arrastar leva la com o mesmo gesto e a
   * mesma animacao de todas as outras -- e o botao das mensagens continua
   * onde estava, para quem prefere tocar.
   *
   * Fora da barra porque seis icones apertavam os cinco que ja la estao. Quem
   * o filtra e a `BarraDeSeparadores`.
   */
  Social: NavigatorScreenParams<PilhaParamList> | undefined;
};

const Stack = createNativeStackNavigator<RootStackParamList>();
const Tab = createMaterialTopTabNavigator<TabsParamList>();

const stackScreenOptions = { headerShown: false } as const;

/**
 * Cada ecrã leva a sua barreira de erros: um que rebente mostra "Reload" e os
 * outros (e o leitor, que vive fora deles) continuam. Ver `BarreiraDeErros`.
 */
function envolverEcra({ route, navigation, children }: {
  route: { name: string; params?: object };
  navigation: { goBack: () => void; setOptions: (o: object) => void };
  children: React.ReactElement;
}) {
  // Abriu por um quadrado (24/11): espera escondida que a capa pouse (`PaginaDoQuadrado`).
  const voo = (route.params as { voo?: string } | undefined)?.voo;
  return (
    <BarreiraDeErros onde={`ecra:${route.name}`}>
      {voo ? <PaginaDoQuadrado voo={voo} navigation={navigation}>{children}</PaginaDoQuadrado> : children}
    </BarreiraDeErros>
  );
}

/**
 * As páginas que abrem por um quadrado (24/11): sem animação nativa quando trazem
 * `voo`, porque quem as mostra é a camada do voo. Depois de abertas, a
 * `PaginaDoQuadrado` volta a pôr a de sempre (o deslizar da borda).
 */
const abrePorUmQuadrado = ({ route }: { route: { params?: object } }) =>
  ((route.params as { voo?: string } | undefined)?.voo ? { animation: 'none' as const } : {});

/**
 * Os ecrãs que entram POR CIMA de uma secção. Vivem em TODAS as pilhas dos
 * separadores (5/10, auditoria N8): o detalhe entra no separador onde se está,
 * com a barra por baixo, venha de onde vier. Estavam duas vezes -- na pilha
 * das Playlists/Artists e na raiz --, e a mesma playlist aparecia com ou sem
 * separadores conforme a porta (da Home ou de um perfil, sem). A raiz ficou
 * com os separadores e as folhas.
 *
 * As Definições, o Library check, o Importar e o chat continuam sem a base
 * (`ECRAS_SEM_BASE`, lib/doca.ts); agora só porque o nome o diz, não por
 * viverem noutro sítio.
 */
function ecrasDaPilha() {
  return (
    <>
      {/* Sem withInternet desde 16/10 (auditoria 29): sem rede abre com a
          última cópia e toca o que está no iPhone. */}
      <Stack.Screen name="PlaylistDetail" component={PlaylistDetailScreen} options={abrePorUmQuadrado} />
      <Stack.Screen name="AlbunsGuardados" component={AlbunsGuardadosScreen} />
      <Stack.Screen name="Album" component={OnlineAlbum} options={abrePorUmQuadrado} />
      <Stack.Screen name="PastaDePlaylists" component={PlaylistsScreen} options={abrePorUmQuadrado} />
      <Stack.Screen name="LibraryGroup" component={OnlineLibraryGroup} options={abrePorUmQuadrado} />
      <Stack.Screen name="Prateleira" component={OnlinePrateleira} options={abrePorUmQuadrado} />
      <Stack.Screen name="FriendProfile" component={FriendProfileScreen} />
      <Stack.Screen name="VocesOsDois" component={OnlineVocesOsDois} />
      <Stack.Screen name="ListeningStats" component={OnlineListeningStats} />
      <Stack.Screen name="Retrospetiva" component={OnlineRetrospetiva} />
      {/* Sem withInternet: ver o que está guardado é justamente o que
          tem de funcionar sem rede. */}
      <Stack.Screen name="Downloads" component={DownloadsScreen} />
      <Stack.Screen name="Conversa" component={ConversaScreen} options={{gestureEnabled:true,fullScreenGestureEnabled:true,gestureDirection:'horizontal'}} />
      <Stack.Screen name="Settings" component={SettingsScreen} />
      <Stack.Screen name="Personalizar" component={PersonalizarScreen} />
      <Stack.Screen name="LibraryCheck" component={LibraryCheckScreen} />
      <Stack.Screen name="ImportYouTube" component={OnlineImportYouTube} />
    </>
  );
}

type RaizDaPilha = 'Search' | 'Songs' | 'Artists' | 'Playlists' | 'Profile' | 'Social';

/** A pilha de um separador: a secção na raiz e todos os detalhes por cima. */
function pilhaDoSeparador(raiz: RaizDaPilha, componente: React.ComponentType<any>) {
  function Pilha() {
    return (
      <Stack.Navigator screenOptions={stackScreenOptions} screenLayout={envolverEcra}>
        <Stack.Screen name={raiz} component={componente} />
        {ecrasDaPilha()}
      </Stack.Navigator>
    );
  }
  Pilha.displayName = `Pilha(${raiz})`;
  return Pilha;
}

const PilhaDaHome = pilhaDoSeparador('Search', SearchScreen);
const PilhaDasSongs = pilhaDoSeparador('Songs', SongsScreen);
const PilhaDosArtists = pilhaDoSeparador('Artists', OnlineArtists);
const PilhaDasPlaylists = pilhaDoSeparador('Playlists', PlaylistsScreen);
const PilhaDoPerfil = pilhaDoSeparador('Profile', ProfileScreen);
const PilhaDoSocial = pilhaDoSeparador('Social', SocialScreen);

/** O dedo só muda de separador com a pilha na raiz: dentro de um detalhe, o
 *  arrasto lateral é o "voltar" da página. */
function naRaiz(route: Parameters<typeof getFocusedRouteNameFromRoute>[0] & { name: string }) {
  return (getFocusedRouteNameFromRoute(route) ?? route.name) === route.name;
}


/**
 * Os cinco separadores, agora com o dedo.
 *
 * Trocou-se o `bottom-tabs` por um navegador com paginador porque o primeiro
 * não desliza -- não é configuração, é uma decisão da biblioteca. A barra
 * continua em baixo e continua com o mesmo aspecto; está escrita à mão no
 * `BarraDeSeparadores`, que é o preço do gesto.
 *
 * Montam-se a escolhida e as vizinhas (`lazyPreloadDistance: 1`): com
 * deslize, a página do lado entra no ecrã ENQUANTO o dedo se move, e uma que
 * só começasse a montar nesse instante mostrava um vazio a meio do gesto. As
 * outras montam-se uma a uma depois da abertura (`BarraDeSeparadores`,
 * auditoria 4.2, 4/10). Até aí montavam as cinco no arranque, com a abertura
 * a correr -- e o relatório tinha uma paragem de quase um segundo ali.
 */
function Tabs() {
  const reducedMotion = useReducedMotion();
  // Um salto de mais de um separador troca sem deslizar (28/11, `state/saltoDeSeparador.ts`).
  const saltando = useSaltoDeSeparador((s) => s.saltando);

  return (
    <Tab.Navigator
      screenLayout={envolverEcra}
      // Abre sempre na Home (11/11, João). Abria nas Liked Songs sem rede, mas
      // ao arrancar a ligação ainda não foi vista e o `offline` começa a true:
      // abria lá quase sempre. Desde 10/11 a Home também serve sem rede.
      initialRouteName="Search"
      tabBarPosition="bottom"
      tabBar={(props) => <BarraDeSeparadores {...props} />}
      screenOptions={({ route }) => ({
        lazy: true,
        lazyPreloadDistance: 1,
        // Quem pediu menos animação continua a poder tocar nos separadores; o
        // que se lhe tira é a página a correr por baixo do dedo.
        swipeEnabled: !reducedMotion && naRaiz(route),
        animationEnabled: !reducedMotion && !saltando,
      })}
    >
      <Tab.Screen name="Search" component={PilhaDaHome} />
      <Tab.Screen name="Songs" component={PilhaDasSongs} />
      <Tab.Screen name="Artists" component={PilhaDosArtists} />
      <Tab.Screen name="Playlists" component={PilhaDasPlaylists} />
      <Tab.Screen name="Profile" component={PilhaDoPerfil} />
      {/* Depois do Perfil, e escondido da barra: e o destino do arrastar para
          la da ultima seccao. Ver o `TabsParamList`. */}

    </Tab.Navigator>
  );
}

function Splash() {
  return (
    <View style={styles.splash}>
      <ActivityIndicator size="large" color="#8E8E93" />
    </View>
  );
}

export const navigationRef = createNavigationContainerRef<RootStackParamList>();

// Os links `duotone://` (eram do widget, que saiu a 1/10) entram pelo scheme
// da app e chegam directamente à conversa escolhida. Sem esta configuração, o iOS abria o Duotone mas
// deixava-o na página onde já estava.
const linking: LinkingOptions<RootStackParamList> = {
  prefixes: ['duotone://'],
  // Os botões do ecrã bloqueado (10/11) não são páginas: tocam, pelo
  // `useAtalhosDoIcone`. Sem isto a navegação procurava um ecrã "controlo".
  // O link de uma playlist (24/11, o QR) também é dele: abre a página da playlist.
  filter: (url) => !eLinkDeControlo(url) && !eLinkDaPlaylist(url),
  config: {
    screens: {
      // O Social passou a viver DENTRO dos separadores, por isso o caminho
      // tem de ir buscá-lo lá. Deixá-lo à raiz fazia o `duotone://social` do
      // widget abrir a app e não sair do sítio -- que é exactamente o
      // problema que esta configuração existe para resolver.
      Tabs: {
        screens: {
          Social: {
            path: 'social',
          },
        },
      },
    },
  },
};

function visibleConversation(): string | null {
  // A conversa é uma página própria (Conversa) desde 5/10; o Social é só a lista.
  if (!navigationRef.isReady() || navigationRef.getCurrentRoute()?.name !== 'Conversa' || usePlayer.getState().expanded) return null;
  const c = useSocial.getState().conversation;
  return c ? c.kind === 'group' ? `group:${c.id}` : c.id : null;
}
/**
 * O `irPara` do iPhone (lib/destinos.ts). Um separador muda de secção (e fecha
 * uma folha que esteja aberta); um detalhe entra na PILHA do separador onde se
 * está -- dirigido a ela pela chave, e não pelo `navigate` solto, que a partir
 * de uma folha da raiz (a fila) não encontrava o ecrã e não fazia nada. O foco
 * que a navegação pede fecha a folha pelo caminho.
 */
export function irParaNoIphone(destino: Destino, extra?: { voo?: string }): boolean {
  const rota = rotaNoIphone(destino);
  // `voo` (24/11): a página abre por um quadrado (`entrarPeloQuadrado`).
  const alvo = rota && extra?.voo && rota.onde === 'pilha' ? { ...rota, params: { ...(rota.params as object), voo: extra.voo } } : rota;
  if (!alvo || !navigationRef.isReady()) return false;
  if (alvo.onde === 'separador') {
    navigationRef.dispatch(CommonActions.navigate({ name: 'Tabs', params: { screen: alvo.ecra, params: alvo.params }, pop: true }));
    return true;
  }
  const raiz = navigationRef.getRootState();
  const separadores = raiz?.routes.find((r) => r.name === 'Tabs')?.state;
  const separador = separadores?.routes[separadores.index ?? 0];
  const pilha = separador?.state;
  if (pilha?.key) {
    navigationRef.dispatch({ ...CommonActions.navigate(alvo.ecra, alvo.params), target: pilha.key });
  } else {
    // A pilha do separador ainda não montou (só no arranque): pelo caminho aninhado.
    navigationRef.dispatch(CommonActions.navigate({
      name: 'Tabs', pop: true,
      params: { screen: separador?.name ?? 'Search', params: { screen: alvo.ecra, params: alvo.params } },
    }));
  }
  return true;
}
const irPara = (d: Destino, extra?: { voo?: string }) => { irParaNoIphone(d, extra); };

async function openNotification(target: NotificationTarget) {
  const userId = useAuth.getState().session?.user.id;
  await closeNotificationOverlays();
  if (!userId || useAuth.getState().session?.user.id !== userId) return;
  if (!navigationRef.isReady()) return;
  usePlayer.getState().setExpanded(false);
  // A conversa é uma página (5/10): abre por cima de onde se está, e voltar
  // regressa lá. Com uma conversa já aberta, o `navigate` troca-lhe os
  // parâmetros em vez de empilhar outra.
  if (target.groupId) irParaNoIphone({ tipo: 'conversa', kind: 'group', id: target.groupId });
  else if (target.friendId) irParaNoIphone({ tipo: 'conversa', kind: 'friend', id: target.friendId });
  else irParaNoIphone({ tipo: 'social' });
}

/**
 * A app que desliza com a gaveta (6.0.4), recortada com os cantos do ecrã só
 * enquanto a gaveta está aberta ou a mexer (28/11, A2 da análise do iPhone).
 * Sozinho a ouvir o `recorte`: ligá-lo não volta a desenhar a navegação (os
 * filhos chegam já feitos).
 */
function RecorteDaGaveta({ raio, deslize, children }: {
  raio: number; deslize: Animated.AnimatedInterpolation<number>; children: React.ReactNode;
}) {
  const recorte = useGaveta((s) => s.recorte);
  return (
    <Animated.View style={[{ flex: 1, transform: [{ translateX: deslize }] }, recorte ? { overflow: 'hidden', borderRadius: raio } : null]}>
      {children}
    </Animated.View>
  );
}

export function RootNavigator() {
  const session = useAuth((s) => s.session);
  const offlineUserId=useAuth(s=>s.offlineUserId);
  const fundoApp = useAparencia((s) => s.fundoApp);
  // A base das folhas nativas, por baixo do FundoDaFolha (11/10): o grafite ou o preto do OLED.
  const baseDasFolhas = fundoApp === 'oled' ? '#000' : GRAFITE_DAS_FOLHAS;
  const offline=useConnectivity(s=>s.offline);
  const initialized = useAuth((s) => s.initialized);
  const theme = useTheme((s) => s.destino);

  useEffect(()=>{ useNotifications.setState({hasNotification:false,hasSocialNotification:false}); },[]);

  useInAppNotifications(visibleConversation);

  // A gaveta da Home (6.0.4, components/Gaveta.tsx): a app inteira e o leitor
  // deslizam para a direita com a abertura, e ela aparece por baixo.
  const { width: larguraDoEcra } = useWindowDimensions();
  const largura = larguraDaGaveta(larguraDoEcra);
  // Os cantos da Home com a gaveta aberta (16/11, João: "ficam retos"): o raio
  // animado no motor nativo não chegava ao recorte, e a Home abria com os cantos
  // retos. Agora é fixo, do tamanho dos cantos do ecrã: fechada não se vê (o
  // ecrã corta mais), aberta é o mesmo canto do iPhone.
  const raioDoEcra = raioDosCantosDoEcra(larguraDoEcra, initialWindowMetrics?.insets.bottom ?? 0);
  const gaveta = useMemo(() => {
    const visto = aberturaVista(largura);
    return {
      visto,
      deslize: visto.interpolate({ inputRange: [0, 1], outputRange: [0, largura] }),
      raio: raioDoEcra,
    };
  }, [largura, raioDoEcra]);
  // Os atalhos do ícone (7/10): Resume, Daily mix, Shuffle Liked Songs.
  useAtalhosDoIcone(session?.user.id ?? null);

  if (!initialized) return <Splash />;

  const navTheme: Theme = {
    ...DarkTheme,
    colors: {
      ...DarkTheme.colors,
      primary: theme.color,
      background: 'transparent',
      card: colors.bg,
      text: colors.text,
      border: colors.border,
    },
  };

  return (
    <NavigationContainer
      theme={navTheme}
      ref={navigationRef}
      linking={linking}
      // NUNCA abre sozinha nos Downloads (João, 24/9): a 3.8.1 fazia-o com e sem
      // rede, porque o estado da rede chega depois da navegação. Os Downloads
      // estão onde sempre estiveram, e sem rede as Songs já só mostram o que toca.
      onReady={() => { anotarEcra(navigationRef.getCurrentRoute()?.name); atualizarDoca(navigationRef.getRootState()); useEcraAtual.setState({ nome: navigationRef.getCurrentRoute()?.name }); }}
      onStateChange={() => { anotarEcra(navigationRef.getCurrentRoute()?.name); atualizarDoca(navigationRef.getRootState()); useEcraAtual.setState({ nome: navigationRef.getCurrentRoute()?.name }); }}
    >
      {/* O `irPara` de toda a app (5/10, lib/destinos.ts). */}
      <DestinosProvider value={irPara}>
      {/* Onde foi o último toque, para os menus nascerem junto ao dedo
          (5/10, lib/ultimoToque.ts). Na captura: antes de qualquer botão, e
          sem nunca ficar com o toque. */}
      <View style={{ flex: 1, backgroundColor: colors.bg }} onStartShouldSetResponderCapture={(e) => { registarToque(e.nativeEvent.pageX, e.nativeEvent.pageY); return false; }}>
        {session || offlineUserId ? (
          <View style={{ flex: 1, backgroundColor: '#000' }}>
            {/* A gaveta fica POR BAIXO da app: vê-se quando ela desliza (6.0.4). */}
            <Gaveta largura={largura} abertura={gaveta.visto} />
            {/* A app recua quando o leitor abre (2/10): encolhe, ganha os cantos
                redondos e escurece, e volta para a frente com o gesto de o
                fechar. O preto à volta é o que se vê entre ela e o ecrã. Ver
                state/transicaoDoLeitor.ts. */}
            {/* Sem zoom por trás do leitor (16/11, João): a app de trás já não
                encolhe quando ele abre nem cresce quando fecha -- só escurece
                (o véu de baixo). Encolhida, deixava ver o que estava por trás. */}
            <RecorteDaGaveta raio={gaveta.raio} deslize={gaveta.deslize}>
            {/* O fundo das páginas (a imagem desfocada, a camada escura e a cor da
                música): o mesmo que a barra de cima delas tapa ao rolar. */}
            <FundoDasPaginas />
            <Stack.Navigator screenOptions={stackScreenOptions} screenLayout={envolverEcra}>
              <Stack.Screen name="Tabs" component={Tabs} />
              {/* A fila numa folha NATIVA (3/10): abre a meio e sobe toda; a
                  app de trás recua com os cantos redondos quando sobe. */}
              <Stack.Screen
                name="Fila"
                component={FilaScreen}
                options={{
                  presentation: 'formSheet',
                  sheetAllowedDetents: [0.5, 1],
                  sheetGrabberVisible: true,
                  sheetExpandsWhenScrolledToEdge: true,
                  contentStyle: { backgroundColor: baseDasFolhas },
                }}
              />
              {/* As outras folhas (4/10): o `BottomSheet` empurra esta rota no
                  iPhone. Cabem no conteúdo, a não ser que peçam alturas. */}
              <Stack.Screen
                name="Folha"
                component={FolhaScreen}
                options={({ route }) => ({
                  presentation: 'formSheet',
                  sheetAllowedDetents: route.params.detentes ?? 'fitToContents',
                  sheetGrabberVisible: true,
                  sheetExpandsWhenScrolledToEdge: route.params.detentes !== undefined && route.params.detentes !== 'fitToContents',
                  contentStyle: { backgroundColor: baseDasFolhas },
                })}
              />
            </Stack.Navigator>
            {/* Entrar pelo quadrado (24/11): por cima das páginas, por baixo da base. */}
            <CamadaDoQuadrado />
            {/* A base de baixo: o vidro do mini-player e dos separadores (3/10).
                Por cima dos ecrãs e dentro da app de trás: recua com ela. */}
            <Doca />
            {/* A linha de luz na borda da Home, até a gaveta se abrir (6.0.4). */}
            <CosturaDaGaveta />
            <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, { backgroundColor: '#000', opacity: veuDoFundo }]} />
            </RecorteDaGaveta>
            {/* O leitor contém o motor: se rebentar, volta a montar sozinho
                (e a faixa retoma), sem aviso por cima da app. */}
            {/* O mini-player desliza com a Home quando a gaveta abre. */}
            <Animated.View pointerEvents="box-none" style={[StyleSheet.absoluteFill, { transform: [{ translateX: gaveta.deslize }] }]}>
              <BarreiraDeErros onde="leitor" discreta>
                <PlayerRoot />
              </BarreiraDeErros>
            </Animated.View>
            {/* Com a gaveta aberta: a Home escurece, e um toque ou um arrasto fecham-na. */}
            <VeuDaGaveta largura={largura} deslize={gaveta.deslize} visto={gaveta.visto} raio={gaveta.raio} />
            <BordaDaGaveta largura={largura} />
            {/* O refrão primeiro (25/10): 15 s por cima do que estiver a tocar. */}
            <BarreiraDeErros onde="refrao" discreta>
              <PreEscutaDoRefrao />
            </BarreiraDeErros>
            {/* A Órbita (31/10): a capa voa para a fila, por cima do mini sem lhe mexer. */}
            <BarreiraDeErros onde="orbita" discreta>
              <CamadaDaOrbita />
            </BarreiraDeErros>
            {/* "A tocar no PC — continuar aqui". Fica por cima do mini-player. */}
            <HandoffBanner />
            {/* A folha do outro aparelho (1/11): da lingueta e do mini dele. */}
            <FolhaDoOutroAparelho />
            {/* O que um amigo está a ouvir (9/10): aberta do Social e da Home. */}
            <FolhaDoAmigo />
            {/* Um preset da Customise mandado por um amigo (28/11): ver, usar, guardar. */}
            <FolhaDoPresetPartilhado />
            {/* O que se tirou, com "Undo" (3/10, lib/avisoDeRemocao.ts). */}
            <AvisoDeRemocao />
            <NotificationBanner onOpen={openNotification} />
            {/* "A música vai parar quando o ecrã bloquear": a extração do
                YouTube está bloqueada. Ver lib/saudeDaReproducao.ts. */}
            <AvisoDaReproducao />
            {/* As playlists a entrar por link, em segundo plano (26/9). */}
            <ProgressoDaImportacao />
            {/* O leitor do Spotify escondido, só enquanto um link lê para lá das 100 (20/11). */}
            <LeitorDoSpotifyPartilhado />
            <FaixaSemRede />
            {/* O questionário da primeira vez (26/9): uma vez por conta. */}
            <BoasVindas />
            {/* REATIVADO (ago 2026). A condição que este comentário previa
                aconteceu: o ANDROID_VR já NÃO resolve áudio sem PO Token. O
                CDN corta em ~1MB cumulativos por vídeo/IP — medido no 4G do
                João, que descarregou 1 131 072 bytes e levou 403 a seguir,
                mesmo com os pedidos a encolher até 128KB. Sem PO Token não há
                música inteira. O custo (WebView escondida com a VM do
                BotGuard) passou a valer a pena. */}
            {/* DESLIGADO outra vez (ago 2026), agora com prova: com
                pot=yes o CDN cortou na mesma, no mesmo byte. O teto é de
                reputação do IP/sessão, não falta de token — de um IP limpo o
                ANDROID_VR descarrega tudo SEM token nenhum. Além disso o
                token que sabemos gerar é do desafio WEB e os PO Token são
                ligados ao cliente, por isso nunca autorizaria um URL pedido
                pelo ANDROID_VR. Não vale a WebView a correr a VM em
                permanencia. <BotGuardMinter /> para reativar. */}
          </View>
        ) : (
          <View style={{flex:1}}>{offline&&<OfflineNotice compact signIn/>}<AuthScreen /></View>
        )}
      </View>
      </DestinosProvider>
    </NavigationContainer>
  );
}

const styles = StyleSheet.create({
  splash: {
    flex: 1,
    backgroundColor: colors.bg,
    alignItems: 'center',
    justifyContent: 'center',
  },
  splashContent: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  splashLogo: {
    width: 130,
    height: 130,
    marginBottom: 16,
  },
  splashText: {
    fontSize: 22,
    fontWeight: '700',
    color: '#8E8E93',
    letterSpacing: -0.5,
    textAlign: 'center',
  },
});
