import { levantar } from '../components/levantarAoSegurar';
import Ionicons from '@expo/vector-icons/Ionicons';
import { menuDaPlaylist, type IdDaAcaoDaPlaylist } from '../lib/menuDaPlaylist';
import { useFocusEffect, useNavigation, useRoute, useScrollToTop } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Animated,
  FlatList,
  Pressable,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import {
  createPlaylist,
  definirPasta,
  deletePlaylist,
  getPlaylistTracks,
  importSharedPlaylist,
  sairDaPlaylist,
} from '../api/playlists';
import { metaDaPlaylist } from '../lib/playlistColaborativa';
import { ArtworkCollage } from '../components/ArtworkCollage';
import { PastaDosAlbuns } from '../components/PastaDosAlbuns';
import { PastaDePlaylists, QuadradoDaPasta } from '../components/PastaDePlaylists';
import {
  FRASES_DAS_PASTAS, grelhaComPastas, limparNomeDaPasta, nomeDePastaNova, nomesDasPastas, playlistsDaPasta, type ItemDaGrelha,
} from '../lib/pastasDePlaylists';
import { carregarAlbunsGuardados, useAlbunsGuardados } from '../state/albunsGuardados';
import { BottomSheet } from '../components/BottomSheet';
import { ConfirmSheet } from '../components/ConfirmSheet';
import { EmptyState } from '../components/EmptyState';
import { PrimeiroPasso } from '../components/PrimeiroPasso';
import { PromptSheet } from '../components/PromptSheet';
import { Screen, useCabecalhoQueEncolhe } from '../components/Screen';
import { SkeletonDePlaylists } from '../components/Skeleton';
import { SocialButton } from '../components/socialUI';
import { TrackActionsSheet } from '../components/TrackActionsSheet';
import { ShareFriendSheet } from '../components/ShareFriendSheet';
import { usePlayer } from '../state/player';
import { hapticImpact, hapticNotification, ImpactFeedbackStyle } from '../lib/haptics';
import { avisarRemocao, avisarErro, avisarFeito } from '../lib/avisoDeRemocao';
import type { RootStackParamList } from '../navigation/RootNavigator';
import { colors, MINI_PLAYER_HEIGHT, radii, spacing, type } from '../theme';
import { usePuxarParaAtualizar } from '../components/PuxarParaAtualizar';
import { usePlaylists } from '../state/playlists';
import { mudarCapaDaPlaylist, situacaoDaCapa, tirarCapaDaPlaylist } from '../state/capasDasPlaylists';
import { entrarPeloQuadrado } from '../state/vooDoQuadrado';
import { useVoltarDaPagina } from '../components/PaginaDoQuadrado';
import { esquecerOrigem } from '../state/origemDasPlaylists';
import { useTheme } from '../state/theme';
import type { Playlist } from '../types';
import { useAlturaDosSeparadores } from '../state/doca';
import { mensagemDeErro } from '../lib/mensagemDeErro';
import { useDownloadsFixados } from '../lib/downloadsFixados';
import { useOfflineMode } from '../hooks/useOfflineMode';
import { useAuth } from '../state/auth';
import { playlistsDaCopiaSemRede, faixasDaPlaylistSemRede } from '../api/playlistSnapshot';
import { tocaSemRede, useRevisaoDosDownloads } from '../lib/descarregarFaixa';
import { useAudioCache } from '../lib/youtubeCache';
import { legendaSemRede, naCopiaSemRede, type NaCopia } from '../lib/playlistsSemRede';

/** A célula da pasta dos álbuns, à cabeça da grelha (15/11). */
const PASTA_DOS_ALBUNS = { chave: '__pasta-dos-albuns__', tipo: 'albuns' } as const;
/** Uma célula da grelha: a pasta dos álbuns, uma pasta de playlists, ou uma playlist. */
type Celula = typeof PASTA_DOS_ALBUNS
  | { chave: string; tipo: 'pasta'; pasta: Extract<ItemDaGrelha<Playlist>, { tipo: 'pasta' }> }
  | { chave: string; tipo: 'playlist'; playlist: Playlist };

export function PlaylistsScreen() {
  // Uma pasta que abriu pelo quadrado volta a ele (24/11).
  const voltar = useVoltarDaPagina();
  // Tocar no separador onde ja se esta volta ao topo (3/10, como no iOS).
  const topo = useRef<any>(null);
  useScrollToTop(topo);
  const cab = useCabecalhoQueEncolhe();
  const navigation =
    useNavigation<NativeStackNavigationProp<RootStackParamList>>();
  // Uma pasta aberta (16/11, lib/pastasDePlaylists.ts): o mesmo ecrã, só com as
  // playlists dela, empurrado por cima das Playlists.
  const route = useRoute<any>();
  const pastaAberta = route.name === 'PastaDePlaylists' ? route.params?.nome ?? null : null;
  const insets = useSafeAreaInsets();
  // A barra dos separadores MEDIDA (auditoria 1.3), não um 49 à mão.
  const separadores = useAlturaDosSeparadores();
  const { width: W } = useWindowDimensions();

  // A lista vive na store e não neste ecrã. Era um `useState` local com um
  // `useFocusEffect` a recarregá-lo a cada foco -- e a pôr `loading` a true,
  // que trocava a grelha inteira pelo esqueleto. Ver `state/playlists.ts`.
  const playlists = usePlaylists((s) => s.items);
  const estado = usePlaylists((s) => s.estado);
  const loadError = usePlaylists((s) => s.erro);
  const carregar = usePlaylists((s) => s.carregar);
  /** Esqueleto só para quem ainda não tem nada. Com lista no ecrã, a
   *  revalidação não se anuncia -- era esse anúncio o pisca. */
  const loading = estado !== 'pronto' && playlists.length === 0;
  // Os álbuns guardados (15/11): a pasta à cabeça da grelha. Relê-se ao entrar,
  // no máximo de 10 em 10 min (state/albunsGuardados.ts).
  const albuns = useAlbunsGuardados((s) => s.albuns);
  useFocusEffect(useCallback(() => { void carregarAlbunsGuardados(); }, []));
  // Sem playlists mas com álbuns, a grelha aparece na mesma: senão a pasta ficava escondida.
  const semNadaNaGrelha = playlists.length === 0 && albuns.length === 0;
  const [busy, setBusy] = useState(false);
  // A1 (28/11, análise do iPhone): com o leitor aberto por cima, esta página não
  // se vê, por isso fica no destino da cor (um redesenho por música) em vez de
  // redesenhar nos 10 passos da passagem, a meio do Eclipse.
  const theme = useTheme((s) => (usePlayer.getState().expanded ? s.destino : s.theme));
  const quantosDescarregados = useDownloadsFixados((s) => Object.keys(s.registo.pedidos).length);

  // Sem rede (16/10, auditoria 29): a lista é a última que se viu (o disco da
  // store) e cada cartão diz quantas músicas estão no iPhone. Abrir, tocar e
  // pôr na fila funcionam; criar, partilhar e mudar esperam pela rede.
  const offline = useOfflineMode();
  const conta = useAuth((s) => s.session?.user.id ?? s.offlineUserId ?? null);
  const revisaoDoAudio = useAudioCache((s) => s.revision);
  useRevisaoDosDownloads();
  const [copia, setCopia] = useState<Map<string, NaCopia> | null>(null);
  useEffect(() => {
    if (!offline || !conta) { setCopia(null); return; }
    let vivo = true;
    void playlistsDaCopiaSemRede(conta).then((porPlaylist) => {
      if (vivo) setCopia(naCopiaSemRede(porPlaylist, tocaSemRede));
    });
    return () => { vivo = false; };
  }, [offline, conta, revisaoDoAudio]);
  // A rede voltou: a lista do servidor, já.
  const estavaSemRede = useRef(offline);
  useEffect(() => {
    if (estavaSemRede.current && !offline) void usePlaylists.getState().carregar(true);
    estavaSemRede.current = offline;
  }, [offline]);

  const [createOpen, setCreateOpen] = useState(false);
  const [optionsFor, setOptionsFor] = useState<Playlist | null>(null);
  // A capa de cada cartão e o quadrado de cada pasta: a página abre a partir dele
  // (24/11, entrar pelo quadrado, lib/vooDoQuadrado.ts).
  const quadrados = useRef(new Map<string, View | null>()).current;
  // As pastas (16/11): a folha de escolher para onde vai uma playlist, a de uma
  // pasta (mudar o nome, desfazer), e o nome de uma pasta nova ou mudado.
  const [pastaPara, setPastaPara] = useState<Playlist | null>(null);
  const [opcoesDaPasta, setOpcoesDaPasta] = useState<string | null>(null);
  const [nomeAPedir, setNomeAPedir] = useState<{ para: Playlist } | { renomear: string } | null>(null);
  const pastas = useMemo(() => nomesDasPastas(playlists), [playlists]);
  /** Muda a pasta destas playlists: na lista já, no servidor a seguir; se falhar, volta. */
  const mudarPasta = async (ids: readonly string[], pasta: string | null, aviso: string) => {
    const antes = new Map(usePlaylists.getState().items.filter((x) => ids.includes(x.id)).map((x) => [x.id, x.pasta ?? null]));
    const nome = limparNomeDaPasta(pasta);
    usePlaylists.getState().aplicar((items) => items.map((x) => (ids.includes(x.id) ? { ...x, pasta: nome } : x)));
    try {
      await definirPasta(ids, nome);
      avisarFeito(aviso);
    } catch (e) {
      usePlaylists.getState().aplicar((items) => items.map((x) => (antes.has(x.id) ? { ...x, pasta: antes.get(x.id) ?? null } : x)));
      avisarErro(mensagemDeErro(e, "Couldn't update the folder."));
    }
  };
  // As duas partilhas do toque longo (28/9): estavam só no More de dentro.
  const [partilharCom, setPartilharCom] = useState<Playlist | null>(null);
  const [deleteFor, setDeleteFor] = useState<Playlist | null>(null);
  const [importSharedOpen, setImportSharedOpen] = useState(false);
  const [addMenuOpen, setAddMenuOpen] = useState(false);

  const doImportShared = async (input: string) => {
    let id = input.trim();
    if (id.includes('id=')) {
      const parts = id.split('id=');
      id = parts[parts.length - 1];
    }
    if (!id) {
      avisarErro("That isn't a playlist link.", 'Paste a playlist ID or a shared link.');
      return;
    }
    setBusy(true);
    try {
      const newPlId = await importSharedPlaylist(id);
      hapticNotification();
      setImportSharedOpen(false);
      load();
      navigation.navigate('PlaylistDetail', { id: newPlId, name: 'Shared Playlist' });
    } catch (e: any) {
      avisarErro(mensagemDeErro(e, "Couldn't import the shared playlist."));
    } finally {
      setBusy(false);
    }
  };

  /** Depois de mexer na lista, a versão do servidor é a que manda. */
  const load = useCallback(() => { void carregar(true); }, [carregar]);
  const puxar = usePuxarParaAtualizar(() => carregar(true), cab.espaco);

  // No foco, revalida-se em silêncio -- e nem isso, se a lista for recente.
  // A cancelar já não há nada: quem trata de respostas fora de tempo é o
  // contador de geração da store.
  useFocusEffect(
    useCallback(() => { void carregar(); }, [carregar])
  );

  const doCreate = async (name: string) => {
    setBusy(true);
    try {
      const pl = await createPlaylist(name);
      hapticNotification();
      setCreateOpen(false);
      load();
      navigation.navigate('PlaylistDetail', { id: pl.id, name: pl.name });
    } catch (e: any) {
      avisarErro(mensagemDeErro(e, "Couldn't create the playlist."));
    } finally {
      setBusy(false);
    }
  };

  /**
   * Tocar, baralhar ou pôr na fila sem abrir a playlist (o toque longo, 28/9).
   * As faixas vêm pela ordem da playlist; o modo de shuffle é o do leitor.
   */
  const usarPlaylist = async (p: Playlist, modo: 'tocar' | 'baralhar' | 'fila') => {
    try {
      // Sem rede, as da cópia que estão no iPhone (16/10).
      const faixas = offline
        ? ((conta ? await faixasDaPlaylistSemRede(conta, p.id) : null) ?? []).filter(tocaSemRede)
        : await getPlaylistTracks(p.id);
      if (faixas.length === 0) return;
      const leitor = usePlayer.getState();
      if (modo === 'fila') { leitor.addManyToQueue(faixas); hapticNotification(); return; }
      // Com a origem: entra no "Jump back in" e no "From ...".
      const origem = { tipo: 'playlist' as const, nome: p.name, id: p.id };
      if (modo === 'baralhar') await leitor.playShuffled(faixas, leitor.shuffleInteligente, origem);
      else await leitor.tocarLista(faixas, leitor.shuffle, leitor.shuffleInteligente, origem);
    } catch (e: any) {
      avisarErro(mensagemDeErro(e, "Couldn't load the playlist."));
    }
  };

  const fazerNaPlaylist = (id: IdDaAcaoDaPlaylist) => {
    const p = optionsFor;
    setOptionsFor(null);
    if (!p) return;
    if (id === 'tocar' || id === 'baralhar' || id === 'fila') void usarPlaylist(p, id);
    else if (id === 'partilhar') setPartilharCom(p);
    else if (id === 'editar') navigation.navigate('PlaylistDetail', { id: p.id, name: p.name, editar: true });
    else if (id === 'apagar') setDeleteFor(p);
    else if (id === 'colaboradores') navigation.navigate('PlaylistDetail', { id: p.id, name: p.name, pessoas: true });
    else if (id === 'sair') setSairDe(p);
    else if (id === 'pasta') setPastaPara(p);
    else if (id === 'capa') void mudarCapaDaPlaylist(p.id);
    else if (id === 'tirar-capa') void tirarCapaDaPlaylist(p.id);
  };

  // Sair de uma playlist onde se colabora (7/10).
  const [sairDe, setSairDe] = useState<Playlist | null>(null);
  const doSair = async () => {
    if (!sairDe) return;
    setBusy(true);
    try {
      await sairDaPlaylist(sairDe.id);
      usePlaylists.getState().aplicar((items) => items.filter((x) => x.id !== sairDe.id));
      setSairDe(null);
      load();
    } catch (e: any) {
      avisarErro(mensagemDeErro(e, "Couldn't leave this playlist."));
    } finally {
      setBusy(false);
    }
  };

  const doDelete = async () => {
    if (!deleteFor) return;
    setBusy(true);
    try {
      await deletePlaylist(deleteFor.id);
      void esquecerOrigem(deleteFor.id);
      // Apagar não tem volta: já se confirmou, e o aviso só informa (3/10).
      avisarRemocao({ texto: 'Playlist deleted', detalhe: deleteFor.name });
      setDeleteFor(null);
      load();
    } catch (e: any) {
      avisarErro(mensagemDeErro(e, "Couldn't delete the playlist."));
    } finally {
      setBusy(false);
    }
  };

  const cardSize = (W - spacing.xl * 2 - spacing.lg) / 2;
  // A grelha: as pastas no lugar da primeira playlist delas; numa pasta aberta, só as dela.
  const celulas = useMemo<Celula[]>(() => (pastaAberta
    ? playlistsDaPasta(playlists, pastaAberta).map((p) => ({ chave: p.id, tipo: 'playlist' as const, playlist: p }))
    : grelhaComPastas(playlists).map((i) => (i.tipo === 'pasta'
      ? { chave: `pasta:${i.nome}`, tipo: 'pasta' as const, pasta: i }
      : { chave: i.playlist.id, tipo: 'playlist' as const, playlist: i.playlist }))), [playlists, pastaAberta]);
  const bottomPad = separadores + insets.bottom + MINI_PLAYER_HEIGHT + 32;
  // A Daily mix abre no ecrã das prateleiras, que é uma vista sobre a store --
  // ver `state/misturaDoDia.ts`.

  const avisoSemRede = (
    <View style={styles.semRede}>
      <Ionicons name="cloud-offline-outline" size={16} color={colors.textSecondary} />
      <Text style={type.caption}>Offline · the playlists from your last visit</Text>
    </View>
  );
  const avisoDeErro = loadError
    ? <View style={{paddingHorizontal:spacing.xl,paddingVertical:spacing.lg,gap:12}}><Text accessibilityRole="alert" style={type.caption}>{loadError}</Text><SocialButton onPress={()=>void load()}>Try again</SocialButton></View>
    : null;
  /**
   * Os Downloads na biblioteca (5/10, auditoria de consistência A6), como o
   * "Downloaded" do Apple Music. Estavam só em Perfil, "⋯", Settings, Storage:
   * quatro toques para o que faz a app tocar sem rede. A linha das Definições fica.
   */
  const linhaDosDownloads = (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`Downloads, ${descricaoDosDownloads(quantosDescarregados)}`}
      onPress={() => navigation.navigate('Downloads')}
      style={({ pressed }) => [styles.downloads, pressed && { opacity: 0.7 }]}
    >
      <View style={[styles.downloadsIcone, { backgroundColor: theme.soft }]}>
        <Ionicons name="arrow-down-circle" size={20} color={theme.color} />
      </View>
      <View style={{ flex: 1, minWidth: 0 }}>
        <Text style={type.headline}>Downloads</Text>
        <Text numberOfLines={1} style={type.caption}>{descricaoDosDownloads(quantosDescarregados)}</Text>
      </View>
      <Ionicons name="chevron-forward" size={18} color={colors.textTertiary} />
    </Pressable>
  );

  return (
    <Screen
      encolhe={cab}
      title={pastaAberta ?? 'Playlists'}
      subtitle={pastaAberta ? FRASES_DAS_PASTAS.quantas(celulas.length)
        : loading?'Loading…':loadError?undefined:`${playlists.length} ${playlists.length === 1 ? 'playlist' : 'playlists'}`}
      onBack={pastaAberta ? voltar : undefined}
      right={offline || pastaAberta ? undefined :
        <Pressable
          hitSlop={10}
          onPress={() => setAddMenuOpen(true)}
          style={{ marginBottom: 4 }}
        >
          <Ionicons name="add-circle" size={30} color={theme.color} />
        </Pressable>
      }
    >

      {/* O cabeçalho flutua por cima (3/10): tudo o que não é a lista começa
          por baixo dele. */}
      {(loading || semNadaNaGrelha) && <View style={{ height: cab.espaco }} />}
      {(loading || semNadaNaGrelha) && linhaDosDownloads}
      {/* Com a lista à vista, o erro vai no topo dela (não por baixo do cabeçalho). */}
      {!!loadError&&(loading||semNadaNaGrelha)&&avisoDeErro}
      {loading ? (
        <SkeletonDePlaylists lado={cardSize} />
      ) : semNadaNaGrelha && loadError ? null : semNadaNaGrelha ? (
        <>
        <EmptyState
          icon="albums-outline"
          title="No playlists yet"
          subtitle="Bring one over from Spotify or anywhere else, or start an empty one and fill it as you go."
        >
          <View style={{ gap: spacing.sm, marginTop: spacing.xl, alignSelf: "stretch", paddingHorizontal: spacing.xl }}>
            <PrimeiroPasso
              icon="download-outline"
              label="Import a playlist"
              nota="Paste a Spotify, YouTube, Apple Music or Deezer link"
              onPress={() => navigation.navigate("ImportYouTube")}
            />
            <PrimeiroPasso
              icon="add-circle-outline"
              label="Create an empty playlist"
              onPress={() => setCreateOpen(true)}
            />
          </View>
        </EmptyState>
        </>
      ) : (
        <Animated.FlatList
          ref={topo}
          data={!pastaAberta && albuns.length ? [PASTA_DOS_ALBUNS, ...celulas] : celulas}
          ListHeaderComponent={<>{avisoDeErro}{offline ? avisoSemRede : null}{linhaDosDownloads}</>}
          refreshControl={puxar}
          onScroll={cab.onScroll}
          scrollEventThrottle={cab.scrollEventThrottle}
          scrollIndicatorInsets={{ top: cab.espaco }}
          keyExtractor={(c) => c.chave}
          numColumns={2}
          columnWrapperStyle={{ gap: spacing.lg, paddingHorizontal: spacing.xl }}
          contentContainerStyle={{
            gap: spacing.lg,
            paddingBottom: bottomPad,
            paddingTop: cab.espaco + spacing.sm,
          }}
          renderItem={({ item: celula }) => {
            if (celula.tipo === 'albuns') {
              return <PastaDosAlbuns albuns={albuns} lado={cardSize} onPress={() => navigation.navigate('AlbunsGuardados')} />;
            }
            if (celula.tipo === 'pasta') {
              return (
                <PastaDePlaylists nome={celula.pasta.nome} capas={celula.pasta.capas} quantas={celula.pasta.playlists.length} lado={cardSize}
                  quadradoRef={(v) => { quadrados.set(`pasta:${celula.pasta.nome}`, v); }}
                  onPress={() => entrarPeloQuadrado(quadrados.get(`pasta:${celula.pasta.nome}`) ?? null, {
                    raio: radii.lg, destino: 'titulo',
                    navegar: (voo) => navigation.push('PastaDePlaylists', { nome: celula.pasta.nome, ...(voo ? { voo } : {}) }),
                  })}
                  onLongPress={offline ? undefined : () => {
                    hapticImpact(ImpactFeedbackStyle.Medium);
                    // Segurar e levantar (3/12, o resto do item 2 do plano): o quadrado sobe para o menu.
                    levantar(quadrados.get(`pasta:${celula.pasta.nome}`) ?? null, <QuadradoDaPasta capas={celula.pasta.capas} lado={cardSize} />, { semFundo: true });
                    setOpcoesDaPasta(celula.pasta.nome);
                  }} />
              );
            }
            const item = celula.playlist;
            const naCopia = copia?.get(item.id);
            return (
            <Pressable
              onPress={() => entrarPeloQuadrado(quadrados.get(item.id) ?? null, {
                capas: item.artworks, raio: radii.md, destino: 'centro',
                navegar: (voo) => navigation.navigate('PlaylistDetail', { id: item.id, name: item.name, ...(voo ? { voo } : {}) }),
              })}
              onLongPress={() => {
                hapticImpact(ImpactFeedbackStyle.Medium);
                // Segurar e levantar (25/11, item 2 do plano): a capa sobe para o menu.
                levantar(quadrados.get(item.id) ?? null, <ArtworkCollage artworks={item.artworks} size={cardSize} />, { semFundo: true });
                setOptionsFor(item);
              }}
              style={({ pressed }) => [
                { width: cardSize },
                // Sem rede, a que não tem nada no iPhone fica apagada, como as
                // linhas do Up next.
                copia && !naCopia?.aqui && { opacity: 0.4 },
                pressed && { opacity: 0.8 },
              ]}
            >
              <View ref={(v) => { quadrados.set(item.id, v); }} collapsable={false}>
                <ArtworkCollage artworks={item.artworks} size={cardSize} />
              </View>
              <View style={styles.cardTitleRow}>
                <Text numberOfLines={1} style={[type.headline, { flex: 1 }]}>
                  {item.name}
                </Text>
                <Pressable
                  hitSlop={8}
                  onPress={() => setOptionsFor(item)}
                  style={{ padding: 2 }}
                >
                  <Ionicons
                    name="ellipsis-horizontal"
                    size={16}
                    color={colors.textTertiary}
                  />
                </Pressable>
              </View>
              <Text numberOfLines={1} style={type.caption}>
                {copia ? legendaSemRede(naCopia) : metaDaPlaylist(item)}
              </Text>
            </Pressable>
            );
          }}
        />
      )}

      {/* O toque longo (e o •••), 28/9: tocar sem abrir, partilhar, editar o
          nome e a ordem juntos (o Rename passou a ser o Edit) e apagar. Com o
          nome e as capas em cima -- com doze cartões iguais tocava-se no errado. */}
      <TrackActionsSheet
        visible={!!optionsFor}
        track={null}
        onClose={() => setOptionsFor(null)}
        cabecalho={optionsFor ? {
          titulo: optionsFor.name,
          subtitulo: `${optionsFor.trackCount} ${optionsFor.trackCount === 1 ? 'song' : 'songs'}`,
          capas: optionsFor.artworks,
        } : null}
        // As ações vêm do menu partilhado com o PC (5/10, lib/menuDaPlaylist.ts).
        actions={optionsFor ? menuDaPlaylist({ plataforma: 'ios', onde: 'cartao', temFaixas: optionsFor.trackCount > 0, minha: !optionsFor.souColaborador, colaboro: !!optionsFor.souColaborador, capa: situacaoDaCapa(optionsFor) })
          // Sem rede, só o que toca do iPhone.
          .filter((a) => !offline || ((a.id === 'tocar' || a.id === 'baralhar' || a.id === 'fila') && !!copia?.get(optionsFor.id)?.aqui))
          .map((a) => ({ icon: a.icone as any, label: a.rotulo, destructive: a.destrutiva, onPress: () => fazerNaPlaylist(a.id) })) : []}
      />

      <ShareFriendSheet
        visible={!!partilharCom}
        itemType="playlist"
        item={partilharCom ? { id: partilharCom.id } : null}
        onClose={() => setPartilharCom(null)}
      />

      {/* Para que pasta vai esta playlist (16/11): as que há, uma nova, ou sair da que tem. */}
      <TrackActionsSheet
        visible={!!pastaPara}
        track={null}
        onClose={() => setPastaPara(null)}
        cabecalho={pastaPara ? { titulo: FRASES_DAS_PASTAS.mover.replace('…', ''), subtitulo: pastaPara.name, capas: pastaPara.artworks } : null}
        actions={pastaPara ? [
          ...pastas.filter((n) => n !== limparNomeDaPasta(pastaPara.pasta)).map((n) => ({
            icon: 'folder-outline' as any, label: n,
            onPress: () => { const p = pastaPara; setPastaPara(null); void mudarPasta([p.id], n, FRASES_DAS_PASTAS.movida(n)); },
          })),
          { icon: 'add-circle-outline' as any, label: FRASES_DAS_PASTAS.criar,
            onPress: () => { const p = pastaPara; setPastaPara(null); setNomeAPedir({ para: p }); } },
          ...(limparNomeDaPasta(pastaPara.pasta) ? [{ icon: 'remove-circle-outline' as any, label: FRASES_DAS_PASTAS.tirar,
            onPress: () => { const p = pastaPara; setPastaPara(null); void mudarPasta([p.id], null, FRASES_DAS_PASTAS.tirada); } }] : []),
        ] : []}
      />

      {/* Uma pasta (16/11): mudar o nome, ou desfazê-la (as playlists ficam). */}
      <TrackActionsSheet
        visible={!!opcoesDaPasta}
        track={null}
        onClose={() => setOpcoesDaPasta(null)}
        cabecalho={opcoesDaPasta ? { titulo: opcoesDaPasta, subtitulo: FRASES_DAS_PASTAS.quantas(playlistsDaPasta(playlists, opcoesDaPasta).length), capas: [] } : null}
        actions={opcoesDaPasta ? [
          { icon: 'pencil-outline' as any, label: FRASES_DAS_PASTAS.renomear,
            onPress: () => { const n = opcoesDaPasta; setOpcoesDaPasta(null); setNomeAPedir({ renomear: n }); } },
          { icon: 'albums-outline' as any, label: FRASES_DAS_PASTAS.desfazer,
            onPress: () => {
              const n = opcoesDaPasta;
              setOpcoesDaPasta(null);
              void mudarPasta(playlistsDaPasta(playlists, n).map((x) => x.id), null, FRASES_DAS_PASTAS.desfeita);
            } },
        ] : []}
      />

      <PromptSheet
        visible={!!nomeAPedir}
        title={nomeAPedir && 'renomear' in nomeAPedir ? FRASES_DAS_PASTAS.renomear.replace('…', '') : FRASES_DAS_PASTAS.nova}
        placeholder={FRASES_DAS_PASTAS.nomeDaPasta}
        initialValue={nomeAPedir && 'renomear' in nomeAPedir ? nomeAPedir.renomear : nomeDePastaNova(pastas)}
        submitLabel="Save"
        loading={false}
        onClose={() => setNomeAPedir(null)}
        onSubmit={async (texto) => {
          const pedido = nomeAPedir;
          const nome = limparNomeDaPasta(texto);
          if (!pedido || !nome) return;
          setNomeAPedir(null);
          if ('renomear' in pedido) {
            await mudarPasta(playlistsDaPasta(playlists, pedido.renomear).map((x) => x.id), nome, FRASES_DAS_PASTAS.movida(nome));
            if (pastaAberta && pastaAberta === pedido.renomear) navigation.setParams({ nome } as any);
          } else {
            await mudarPasta([pedido.para.id], nome, FRASES_DAS_PASTAS.movida(nome));
          }
        }}
      />

      <PromptSheet
        visible={createOpen}
        title="New playlist"
        placeholder="Playlist name"
        submitLabel="Create"
        loading={busy}
        onClose={() => setCreateOpen(false)}
        onSubmit={doCreate}
      />

      <PromptSheet
        visible={importSharedOpen}
        title="Import Shared Playlist"
        placeholder="Paste link or playlist ID"
        submitLabel="Import"
        loading={busy}
        onClose={() => setImportSharedOpen(false)}
        onSubmit={doImportShared}
      />


      <ConfirmSheet
        visible={!!deleteFor}
        title="Delete playlist"
        message={`"${deleteFor?.name ?? ''}" will be permanently deleted. This cannot be undone.`}
        confirmLabel="Delete playlist"
        destructive
        loading={busy}
        onClose={() => setDeleteFor(null)}
        onConfirm={doDelete}
      />

      <ConfirmSheet
        visible={!!sairDe}
        title="Leave playlist"
        message={`You will stop seeing "${sairDe?.name ?? ''}". The owner can add you again.`}
        confirmLabel="Leave playlist"
        destructive
        loading={busy}
        onClose={() => setSairDe(null)}
        onConfirm={doSair}
      />

      <BottomSheet visible={addMenuOpen} onClose={() => setAddMenuOpen(false)}>
        <Text style={[type.title, { marginBottom: spacing.md }]}>
          Playlists
        </Text>
        
        <Pressable
          onPress={() => {
            setAddMenuOpen(false);
            setCreateOpen(true);
          }}
          style={({ pressed }) => [
            styles.menuOption,
            pressed && { backgroundColor: colors.surfacePressed }
          ]}
        >
          <Ionicons name="add-circle-outline" size={20} color={colors.text} />
          <Text style={[type.body, { fontWeight: '600', marginLeft: 8 }]}>Create new playlist</Text>
        </Pressable>

        <Pressable
          onPress={() => {
            setAddMenuOpen(false);
            navigation.navigate('ImportYouTube');
          }}
          style={({ pressed }) => [
            styles.menuOption,
            pressed && { backgroundColor: colors.surfacePressed }
          ]}
        >
          {/* O ecrã importa de qualquer sítio desde 5/11 (Spotify, YouTube, Deezer,
              Apple Music, uma lista colada), mas o menu dizia "Import from YouTube"
              com o logótipo, e ninguém percebia que um link do Spotify serve (10/11). */}
          <Ionicons name="download-outline" size={20} color={colors.text} />
          <View style={{ marginLeft: 8, flex: 1 }}>
            <Text style={[type.body, { fontWeight: '600' }]}>Import a playlist</Text>
            <Text style={type.caption}>Spotify, YouTube, Apple Music or Deezer link</Text>
          </View>
        </Pressable>

        <Pressable
          onPress={() => {
            setAddMenuOpen(false);
            setImportSharedOpen(true);
          }}
          style={({ pressed }) => [
            styles.menuOption,
            pressed && { backgroundColor: colors.surfacePressed }
          ]}
        >
          <Ionicons name="share-social-outline" size={20} color={theme.color} />
          <Text style={[type.body, { fontWeight: '600', marginLeft: 8 }]}>Import shared playlist</Text>
        </Pressable>
      </BottomSheet>
    </Screen>
  );
}

/** "12 songs on this iPhone", ou o que a linha serve quando ainda não há nenhuma. */
function descricaoDosDownloads(n: number): string {
  if (n === 0) return 'Play them without a connection';
  return `${n} ${n === 1 ? 'song' : 'songs'} on this iPhone`;
}

const styles = StyleSheet.create({
  semRede: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, marginHorizontal: spacing.xl, paddingBottom: spacing.md },
  downloads: {
    flexDirection: 'row', alignItems: 'center', gap: spacing.md,
    marginHorizontal: spacing.xl, paddingVertical: spacing.sm, minHeight: 56,
  },
  downloadsIcone: {
    width: 40, height: 40, borderRadius: radii.md, borderCurve: 'continuous',
    alignItems: 'center', justifyContent: 'center',
  },
  importRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    marginHorizontal: spacing.xl,
    marginBottom: spacing.lg,
    padding: spacing.md,
    borderRadius: radii.lg,
    borderCurve: 'continuous',
    backgroundColor: colors.surface,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.border,
  },
  importIcon: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: colors.youtubeSoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  cardTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    marginTop: 8,
  },
  menuOption: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 14,
    paddingHorizontal: spacing.sm,
    borderRadius: radii.md,
    borderCurve: 'continuous',
    marginVertical: 2,
  },
});
