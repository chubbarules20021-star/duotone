import { useFocusEffect, useNavigation, useScrollToTop } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { Image } from 'expo-image';
import Ionicons from '@expo/vector-icons/Ionicons';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Animated, FlatList, Pressable, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { getLibrary } from '../api/library';
import { faixasEmCache, lerFaixas, ouvirFaixas } from '../lib/cacheDaBiblioteca';
import { chaveDeArtista } from '../lib/artistName';
import { gruposDaBiblioteca } from '../state/gruposDaBiblioteca';
import { garantirCatalogo, useCatalogoDeFaixas } from '../state/catalogoDeFaixas';
import { ordenarArtistas } from '../lib/ordenacao';
import { getTopArtists } from '../api/plays';
import { correspondeAPesquisa } from '../lib/searchText';
import { getOrdemDosArtistas, setOrdemDosArtistas, type OrdemDosArtistas } from '../lib/prefs';
import { EmptyState } from '../components/EmptyState';
import { Input } from '../components/Input';
import { Screen, useCabecalhoQueEncolhe } from '../components/Screen';
import { SkeletonDeArtistas } from '../components/Skeleton';
import type { RootStackParamList } from '../navigation/RootNavigator';
import { colors, MINI_PLAYER_HEIGHT, spacing, type } from '../theme';
import { hapticSelection } from '../lib/haptics';
import { useArtistasFavoritos } from '../state/artistasFavoritos';
import { entrarPeloQuadrado } from '../state/vooDoQuadrado';
import { ArtistFavoritesSyncStatus } from '../components/ArtistFavoritesSyncStatus';
import { useAuth } from '../state/auth';
import { useTheme } from '../state/theme';
import { useNovosLancamentos } from '../state/novosLancamentos';
import type { Track } from '../types';
import { capaParaLista } from '../lib/capaDoEcraBloqueado';
import { useFotoDoArtista } from '../hooks/useVizinhancaDoArtista';
import { fotoNoTamanho } from '../lib/catalogo';
import { useAlturaDosSeparadores } from '../state/doca';
import { FRASES_DOS_ESTADOS } from '../lib/frasesDosEstados';
import { SeletorDeTexto } from '../components/SeletorDeTexto';

interface ArtistGroup { name: string; chave: string; artworkUrl: string | null; count: number }

/**
 * A imagem de um artista nos Artists (23/10): a foto do catálogo, a MESMA da
 * página dele ("as imagens continuam diferentes de fora para dentro"); sem
 * ela, a capa de uma música dele. `aoSaber` diz à grelha qual se está a ver,
 * para a página abrir com ela.
 */
function ImagemDoArtista({ nome, capa, lado, aoSaber }: { nome: string; capa: string | null; lado: number; aoSaber: (imagem: string | null) => void }) {
  const foto = useFotoDoArtista(nome);
  const imagem = foto ?? capa;
  useEffect(() => { aoSaber(imagem); }, [imagem, aoSaber]);
  const uri = foto ? fotoNoTamanho(foto, 250) : capa ? capaParaLista(capa) : null;
  // O contorno (29/11, o João: "o Drake aparece cortado em cima"): a foto dele tem o
  // cabelo encostado ao topo, quase preto, e no fundo escuro a borda do círculo
  // desaparecia ali -- parecia cortado a direito. Um fio claro por cima faz o círculo
  // ler-se sempre inteiro, seja qual for a foto.
  return uri ? <View style={{ width: lado, height: lado }}>
      <Image source={{ uri }} contentFit="cover" transition={200}
        style={{ width: lado, height: lado, borderRadius: lado / 2, backgroundColor: colors.surfaceHigh }} />
      <View pointerEvents="none" style={[StyleSheet.absoluteFill, styles.contorno, { borderRadius: lado / 2 }]} />
    </View>
    : <View style={[styles.fallback, { width: lado, height: lado, borderRadius: lado / 2 }]}><Ionicons name="person" size={30} color={colors.textTertiary} /></View>;
}
export function ArtistsScreen() {
  // Tocar no separador onde ja se esta volta ao topo (3/10, como no iOS).
  const topo = useRef<any>(null);
  useScrollToTop(topo);
  const cab = useCabecalhoQueEncolhe();
  const navigation = useNavigation<NativeStackNavigationProp<RootStackParamList>>();
  const insets = useSafeAreaInsets();
  // A barra dos separadores MEDIDA (auditoria 1.3), não um 49 à mão.
  const separadores = useAlturaDosSeparadores();
  const { width } = useWindowDimensions();
  const userId = useAuth(s => s.session?.user.id);
  // O que o arranque já aqueceu (`hooks/useAquecerSeccoes.ts`): com a biblioteca
  // na mão, os Artists abrem desenhados em vez de mostrarem o esqueleto para
  // desenhar, um segundo depois, a mesma lista de sempre.
  const aquecidas = faixasEmCache(getLibrary);
  const [tracks, setTracks] = useState<Track[]>(aquecidas ?? []);
  const [loading, setLoading] = useState(!aquecidas);
  const [searchQuery, setSearchQuery] = useState('');
  const [searchOpen, setSearchOpen] = useState(false);
  const [ranking, setRanking] = useState<Map<string, number>>(new Map());
  const [order, setOrder] = useState<OrdemDosArtistas>('played_most');
  const choseOrder = useRef(false);
  useEffect(() => {
    let alive = true;
    void getOrdemDosArtistas().then(v => { if (alive && !choseOrder.current) setOrder(v); }).catch(() => {});
    return () => { alive = false; };
  }, []);
  // O ranking vive FORA do foco: é uma RPC, e com o paginador basta deslizar
  // por cima deste separador para o focar. A ordem de quem se ouve não muda
  // entre duas visitas à mesma página; a biblioteca muda, e é essa que recarrega.
  useEffect(() => {
    let alive = true;
    if (!userId) { setRanking(new Map()); return; }
    void getTopArtists(200).then(tops => {
      if (alive) setRanking(new Map(tops.filter(a => a.plays > 0).map((a, i) => [chaveDeArtista(a.name), i])));
    }).catch(() => {});
    return () => { alive = false; };
  }, [userId]);
  useFocusEffect(useCallback(() => {
    let alive = true;
    if (!userId) { setTracks([]); setLoading(false); return; }
    // Pela cache: a biblioteca muda quando ELE a muda, e até lá duas visitas
    // seguidas ao separador não são duas consultas ao Supabase.
    void lerFaixas(getLibrary).then(items => {
      if (!alive) return;
      setTracks(items); void garantirCatalogo(items);
    }).catch(() => {}).finally(() => { if (alive) setLoading(false); });
    return () => { alive = false; };
  }, [userId]));
  // O que o aquecimento traz com a página já montada: pinta-se logo, em vez de
  // esperar pelo foco (o navegador monta tudo no arranque).
  useEffect(() => ouvirFaixas((leitor, items) => {
    if (leitor !== getLibrary || !userId) return;
    setTracks(items); setLoading(false); void garantirCatalogo(items);
  }), [userId]);
  const catalogVersion = useCatalogoDeFaixas(s => s.versao);
  const favoritos = useArtistasFavoritos(s => s.chaves);
  const alternarFavorito = useArtistasFavoritos(s => s.alternar);
  useEffect(() => { void useArtistasFavoritos.getState().carregar(); }, []);
  const artists = useMemo<ArtistGroup[]>(() => {
    // A versão invalida a projeção quando o catálogo confirma metadados.
    void catalogVersion;
    return ordenarArtistas(gruposDaBiblioteca(tracks), ranking, favoritos).map(g => ({
      name: g.nome, chave: g.chave,
      artworkUrl: g.faixas.find(t => t.artworkUrl)?.artworkUrl ?? null, count: g.faixas.length,
    }));
  }, [tracks, catalogVersion, ranking, favoritos]);
  // Memorizado: sem isto, cada tecla da pesquisa varria os 753 artistas outra vez.
  const repeated = useMemo(
    () => artists.filter(a => ranking.has(chaveDeArtista(a.name))).slice(0, 10),
    [artists, ranking],
  );
  const filtered = useMemo(() => {
    const found = artists.filter(a => correspondeAPesquisa(searchQuery.trim(), a.name));
    if (order !== 'az') return found;
    // Alfabético continua a pôr os favoritos primeiro: favoritar é para os ter
    // à mão, e uma ordem que os ignorasse desfazia o gesto.
    return [...found].sort((a, b) => {
      const fa = favoritos.has(a.chave) ? 0 : 1;
      const fb = favoritos.has(b.chave) ? 0 : 1;
      return fa !== fb ? fa - fb : a.name.localeCompare(b.name, undefined, { sensitivity: 'base' });
    });
  }, [artists, searchQuery, order, favoritos]);
  const cardWidth = (width - spacing.xl * 2 - 24) / 3;
  // A cor da capa, como o resto dos corações (3/10): era o roxo antigo.
  const corDoTema = useTheme((s) => s.destino.color);
  // Um lançamento novo que ainda não se foi ver (10/10, state/novosLancamentos.ts).
  const comNovidade = useNovosLancamentos((s) => s.comNovidade);
  // A imagem que cada cartão está a mostrar: a página do artista abre com ela.
  const imagens = useRef(new Map<string, string | null>()).current;
  // O círculo de cada cartão: a página do artista abre a partir dele (24/11, entrar pelo quadrado).
  const circulos = useRef(new Map<string, View | null>()).current;
  const renderArtist = (artist: ArtistGroup, shelf = false) => {
    const side = shelf ? 86 : Math.min(120, cardWidth);
    const novidade = comNovidade.has(artist.chave);
    return <Pressable accessibilityRole="button" accessibilityLabel={`${artist.name}, ${artist.count} songs${novidade ? ', new release' : ''}`}
      onPress={() => {
        const capa = imagens.get(artist.chave) ?? artist.artworkUrl;
        entrarPeloQuadrado(circulos.get(`${shelf ? 's' : 'g'}:${artist.chave}`) ?? null, {
          forma: 'circulo', capas: [capa], destino: 'larga',
          navegar: (voo) => navigation.navigate('LibraryGroup', { type: 'artist', name: artist.name, capa, ...(voo ? { voo } : {}) }),
        });
      }}
      style={({ pressed }) => [styles.card, { width: shelf ? 94 : cardWidth, opacity: pressed ? 0.6 : 1 }]}>
      <View ref={(v) => { circulos.set(`${shelf ? 's' : 'g'}:${artist.chave}`, v); }} collapsable={false}>
        <ImagemDoArtista nome={artist.name} capa={artist.artworkUrl} lado={side} aoSaber={(imagem) => { imagens.set(artist.chave, imagem); }} />
      </View>
      {novidade && <View pointerEvents="none" style={[styles.pontoNovo, { backgroundColor: corDoTema, left: ((shelf ? 94 : cardWidth) - side) / 2 + side * 0.08 }]} />}
      {/* Na prateleira de cima não: são círculos de 86 e já dizem quem se
          ouve mais. A estrela vive na grelha, que é a lista toda. */}
      {!shelf && (
        <Pressable
          accessibilityRole="button"
          accessibilityState={{ selected: favoritos.has(artist.chave) }}
          accessibilityLabel={favoritos.has(artist.chave) ? `Unfavourite ${artist.name}` : `Favourite ${artist.name}`}
          hitSlop={8}
          onPress={() => { hapticSelection(); alternarFavorito(artist.chave); }}
          style={[styles.estrela, { left: (cardWidth + side) / 2 - 30 }]}>
          {/* O MESMO coração das músicas (como no PC, 20/9): guardar é um
              gesto só em toda a app. Era uma estrela roxa. */}
          <Ionicons name={favoritos.has(artist.chave) ? 'heart' : 'heart-outline'} size={15}
            color={favoritos.has(artist.chave) ? corDoTema : colors.textSecondary} />
        </Pressable>
      )}
      <Text numberOfLines={2} style={styles.name}>{artist.name}</Text>
      {!shelf && <Text style={type.caption}>{artist.count} {artist.count === 1 ? 'song' : 'songs'}</Text>}
    </Pressable>;
  };
  // O título encolhe ao rolar (3/10): a pesquisa fica presa por baixo da barra.
  return <Screen encolhe={cab} title="Artists" fixo={searchOpen ? <View style={styles.search}><Input icon="search" placeholder="Search artists" autoFocus
      value={searchQuery} onChangeText={setSearchQuery} onClear={() => setSearchQuery('')} /></View> : undefined} subtitle={`${artists.length} ${artists.length === 1 ? 'artist' : 'artists'}`}
    right={artists.length ? <Pressable accessibilityRole="button" accessibilityLabel={searchOpen ? 'Close search' : 'Search artists'}
      style={styles.searchButton} onPress={() => { setSearchOpen(!searchOpen); if (searchOpen) setSearchQuery(''); }}>
      <Ionicons name={searchOpen ? 'close' : 'search-outline'} size={24} color={colors.text} /></Pressable> : undefined}>
    {loading ? <View style={{ paddingTop: cab.espaco }}><SkeletonDeArtistas /></View> : !artists.length ? <View style={{ flex: 1, paddingTop: cab.espaco }}><EmptyState icon="mic-outline" title="No artists yet"
      subtitle="Save songs to your library and their artists show up here." /></View> :
      <Animated.FlatList ref={topo} data={filtered} onScroll={cab.onScroll} scrollEventThrottle={cab.scrollEventThrottle}
        scrollIndicatorInsets={{ top: cab.espaco }} numColumns={3} keyExtractor={a => chaveDeArtista(a.name)}
        keyboardShouldPersistTaps="handled" initialNumToRender={15} windowSize={7}
        columnWrapperStyle={{ gap: 12 }} contentContainerStyle={{ paddingHorizontal: spacing.xl, paddingTop: cab.espaco, paddingBottom: separadores + insets.bottom + MINI_PLAYER_HEIGHT + 32 }}
        ListHeaderComponent={<>
          <ArtistFavoritesSyncStatus />
          {!searchQuery.trim() && repeated.length > 0 && <View style={styles.shelf}>
            <Text style={type.title}>On repeat</Text>
            <FlatList horizontal data={repeated} keyExtractor={a => chaveDeArtista(a.name)} showsHorizontalScrollIndicator={false}
              contentContainerStyle={{ gap: 14 }} renderItem={({ item }) => renderArtist(item, true)} />
          </View>}
          <View style={styles.orderRow}><Text style={[type.body, { flex: 1, fontWeight: '600' }]}>Your artists</Text>
            {/* A ordem: texto com a linha de luz (28/11, E6 da análise do iPhone). */}
            <SeletorDeTexto tamanho="pequeno" rotulo="Sort"
              opcoes={[{ id: 'az', label: 'A–Z', acessivel: 'A to Z' }, { id: 'played_most', label: 'Most played' }] as const}
              valor={order} aoEscolher={(value) => { choseOrder.current = true; setOrder(value); void setOrdemDosArtistas(value).catch(() => {}); }} />
          </View>
        </>}
        ListEmptyComponent={<EmptyState icon="search-outline" title={FRASES_DOS_ESTADOS.semCorrespondencias.titulo} subtitle={FRASES_DOS_ESTADOS.semCorrespondencias.corpo(searchQuery, 'artists')} />}
        renderItem={({ item }) => renderArtist(item)} />}
  </Screen>;
}
const styles = StyleSheet.create({
  card: { alignItems: 'center', gap: 5, marginBottom: 20 },
  /** O fio à volta da foto de um artista: a borda do círculo vê-se mesmo numa foto escura no topo. */
  contorno: { borderWidth: 1, borderColor: colors.borderStrong },
  /** A estrela encostada à direita do círculo do artista; o `left` é
   * calculado na linha, porque o lado do cartão muda com a largura do ecrã. */
  pontoNovo: {
    position: 'absolute', top: 2, width: 14, height: 14, borderRadius: 7, borderWidth: 2, borderColor: colors.bg,
  },
  estrela: {
    position: 'absolute', top: -2, width: 28, height: 28, borderRadius: 14,
    alignItems: 'center', justifyContent: 'center', backgroundColor: colors.surfaceHigh,
  },
  name: { ...type.body, fontSize: 14, fontWeight: '600', textAlign: 'center' },
  fallback: { backgroundColor: colors.surfaceHigh, alignItems: 'center', justifyContent: 'center' },
  search: { paddingHorizontal: spacing.xl, marginBottom: spacing.md },
  searchButton: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  shelf: { gap: 18, marginTop: 4 },
  orderRow: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 6, marginBottom: 24, minHeight: 44 },
});
