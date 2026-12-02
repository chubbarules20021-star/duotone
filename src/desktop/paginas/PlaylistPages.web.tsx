/**
 * Playlists: a grelha e a página de uma playlist.
 *
 * `sort(() => Math.random() - 0.5)` está PROIBIDO aqui: comparador
 * inconsistente dá baralhamento enviesado, e o botão discordava do
 * interruptor. Usar o `playShuffled()` da store.
 */
import { refDoAlvo } from '../Arrastar.web';
import { alvoDaPlaylist } from '../alvosDeLargar.web';
import React, { useCallback, useEffect, useMemo, useState, useRef } from 'react';
import { MenuDeContexto, pontoDoEvento, ultimoClique, type PontoNoEcra } from '../MenuDeContexto.web';
import { SugestoesDaPlaylist } from '../SugestoesDaPlaylist.web';
import { guardarRetrato, NOME_DO_RETRATO, retratoDe, viajar } from '../viagem.web';
import { RETRATO } from '../../lib/retratosQueViajam';
import { filtrarPlaylists, OPCOES_DE_ORDEM, ordenarPlaylists, resumoDasPlaylists, type OrdemDasPlaylists } from '../../lib/ordemDasPlaylists';
import { grelhaQueEnche } from '../../lib/grelhaDeCartoes';
import { ESP, RAIO } from '../tokens.web';
import { menuDaPlaylist, type IdDaAcaoDaPlaylist } from '../../lib/menuDaPlaylist';
import { Image, Pressable, Text, View as NativeView, type LayoutChangeEvent } from 'react-native';
import {
  addTracksToPlaylist, copiasGuardadas, createPlaylist, definirPasta, deletePlaylist, getPlaylistTracks, getPlaylistDetails, listPlaylists, mergePlaylists,
  renamePlaylist, savePlaylistCopy, lerPessoasDaPlaylist, quemPosNaPlaylist, relerPlaylist, sairDaPlaylist, setPlaylistOrder,
} from '../../api/playlists';
import { movidaPara } from '../../lib/arrastar';
import { avisarErro, avisarRemocao } from '../../lib/avisoDeRemocao';
import { mensagemDeErro } from '../../lib/mensagemDeErro';
import { usePlaylistAoVivo } from '../../hooks/usePlaylistAoVivo';
import { usePessoasComCaras } from '../../hooks/usePessoasComCaras';
import {
  eColaborativa, metaDaPlaylist, nomeDaPessoa, papelNaPlaylist, podeMexerNasFaixas, quemPos, type PessoaDaPlaylist,
} from '../../lib/playlistColaborativa';
import { CarasDaPlaylist, PessoasDaPlaylist } from '../../components/PessoasDaPlaylist';
import { FriendAvatar } from '../../components/FriendAvatar';
import { estadoDoGuardar, mensagemDeFalhaAoGuardar } from '../../lib/guardarPlaylist';
import { correspondeAPesquisa } from '../../lib/searchText';
import { usePlayer } from '../../state/player';
import { usePlaylists } from '../../state/playlists';
import { mudarCapaDaPlaylist, situacaoDaCapa, tirarCapaDaPlaylist } from '../../state/capasDasPlaylists';
import { capaEscolhida } from '../../lib/capasDasPlaylists';
import { linhaDeMeta } from '../../components/CabecalhoDaPlaylist';
import { useAuth } from '../../state/auth';
import type { Playlist, PlaylistTrack, Track } from '../../types';
import { styles } from '../estilos.web';
import { BotaoVoltar,
  Button, Chips, ContentScroll, Dialog, Empty, Field, IconButton, marcar, Page, PlayDoCartao, TrackTable, type ColunaOrdenavel,
} from '../ui.web';
import { useCorDoAmbiente } from '../../hooks/useCorDoAmbiente';
import { capaParaLista } from '../../lib/capaDoEcraBloqueado';

import { Carregando } from '../Carregando.web';
import { ordenarFaixas } from '../../lib/ordenacao';
import { getOrdemDaPlaylist, setOrdemDaPlaylist } from '../../lib/prefs';
import { displayArtist, tituloDaFaixa } from '../../lib/artistName';
import type { CommonPageProps, Route, ShareTarget } from '../rotas';
import { PlaylistArtwork } from './comum.web';
import { PastaDosAlbuns } from '../../components/PastaDosAlbuns';
import { PastaDePlaylists } from '../../components/PastaDePlaylists';
import {
  FRASES_DAS_PASTAS, grelhaComPastas, limparNomeDaPasta, nomeDePastaNova, nomesDasPastas, oQueFazAoLargar, playlistsDaPasta, podeIrParaUmaPasta,
} from '../../lib/pastasDePlaylists';
import { carregarAlbunsGuardados, useAlbunsGuardados } from '../../state/albunsGuardados';
import { BotaoDeFixar } from '../AtalhosNaLateral.web';
import { BotaoDoDownloadDaLista, LinhaDoDownloadDaLista } from '../DownloadDaLista.web';
import { useAtalhosDaLateral } from '../../state/atalhosDaLateral';
import { estaFixado } from '../../lib/atalhosDaLateral';

import { FRASES_DOS_ESTADOS } from '../../lib/frasesDosEstados';
import { removerDaPlaylist } from '../acoesDasEscolhidas.web';
import { atualizarDaOrigem, esquecerOrigem } from '../../state/origemDasPlaylists';
// As páginas são exclusivamente web e usam uma propriedade CSS (`overflowY`)
// que não existe no tipo comum de View do React Native.
const View = NativeView as any;

type Ordenacao = 'default' | 'title' | 'artist' | 'recent' | 'duration';
const NOMES_DA_ORDENACAO: Record<Ordenacao, string> = {
  default: 'Playlist order', title: 'Title', artist: 'Artist', recent: 'Recently added', duration: 'Duration',
};
type PlaylistGuardada = { tracks: PlaylistTrack[]; ownerId: string; name: string; pessoas?: PessoaDaPlaylist[]; em?: number };
const cacheDePlaylist = new Map<string, PlaylistGuardada>();
/** Uma cópia guardada mais nova do que isto mostra-se sem confirmar. */
const CONFIRMAR_DEPOIS_MS = 30_000;
function precisaDeConfirmar(g: PlaylistGuardada, eu: string | null | undefined): boolean {
  if (Date.now() - (g.em ?? 0) < CONFIRMAR_DEPOIS_MS) return false;
  return g.ownerId !== eu || eColaborativa(g.pessoas ?? []);
}
export const invalidarCacheDaPlaylist = (id: string) => { cacheDePlaylist.delete(id); };

/** Tocar, baralhar ou pôr na fila sem abrir a playlist (o mesmo do toque longo no iPhone). */
async function tocarSemAbrir(p: Playlist, modo: 'tocar' | 'baralhar' | 'fila', notify: (s: string) => void): Promise<void> {
  try {
    const faixas = await getPlaylistTracks(p.id);
    if (!faixas.length) return;
    const leitor = usePlayer.getState();
    if (modo === 'fila') { leitor.addManyToQueue(faixas); notify(`Added ${faixas.length} ${faixas.length === 1 ? 'song' : 'songs'} to the queue.`); return; }
    const origem = { tipo: 'playlist' as const, nome: p.name, id: p.id };
    if (modo === 'baralhar') await leitor.playShuffled(faixas, leitor.shuffleInteligente, origem);
    else await leitor.tocarLista(faixas, leitor.shuffle, leitor.shuffleInteligente, origem);
  } catch (e: any) {
    avisarErro(mensagemDeErro(e, "Couldn't load the playlist."));
  }
}

/** O lado mínimo de um cartão na grelha das Playlists; o real estica para encher a linha. */
const LADO_MINIMO_DO_CARTAO = 200;

/**
 * A cor da playlist por trás do cartão (8/11, a "aura" da maquete das Playlists
 * de 30/10): a cor da primeira capa (`useCorDoAmbiente`, a mesma dos cartões de
 * mistura, lida uma vez e guardada), num halo que acende com o rato no cartão
 * (CSS `cartao-aura`). Pela 16:9 (`capaParaLista`): as barras pretas da 4:3
 * puxavam a cor para o escuro.
 */
function AuraDaPlaylist({ capa }: { capa: string | null }) {
  const cor = useCorDoAmbiente(capaParaLista(capa));
  if (!cor) return null;
  return <View {...marcar('cartao-aura')} pointerEvents="none" aria-hidden
    style={{ position: 'absolute', top: '-12%', left: '-12%', right: '-12%', bottom: '14%', zIndex: -1,
      backgroundImage: `radial-gradient(closest-side, color-mix(in oklab, ${cor} 55%, transparent), transparent)` }} />;
}

/**
 * A cor da playlist no topo da página dela (8/11, o cabeçalho da maquete de
 * 30/10): a cor da primeira capa a lavar o topo, mais forte no canto do mosaico
 * e a desfazer-se para baixo e para a direita. A mesma ideia das Liked Songs
 * (`Page lavagem`) e da cor do artista. Fica por trás e não rola, como a da `Page`.
 */
export function LavagemDaPlaylist({ capa }: { capa: string | null }) {
  const cor = useCorDoAmbiente(capaParaLista(capa));
  if (!cor) return null;
  return <View {...marcar('lavagem-da-playlist', 'fundo-da-pagina')} pointerEvents="none" aria-hidden style={[styles.lavagemDaPlaylist,
    // O raio vertical é a altura da caixa e a cor acaba aos 75 %: desfaz-se antes do
    // fundo dela (com os 160 % da maquete, a caixa cortava-a numa linha reta).
    { backgroundImage: `radial-gradient(110% 100% at 15% 0%, color-mix(in oklab, ${cor} 48%, transparent), transparent 75%)` }]} />;
}

export function PlaylistsPage({ navigate, notify, share, pasta = null, back }: {
  navigate: (route: Route) => void; notify: (s: string) => void; share: (target: ShareTarget) => void;
  /** Uma pasta aberta (16/11, lib/pastasDePlaylists.ts): a mesma página, só com as playlists dela. */
  pasta?: string | null;
  back?: () => void;
}) {
  // A pesquisa e a ordem da grelha (30/10), e a porta única para importar.
  const [consulta, setConsulta] = useState('');
  const [ordemDaGrelha, setOrdemDaGrelha] = useState<OrdemDasPlaylists>('recent');
  // Cartões que crescem até a linha acabar na borda (8/11): eram de 200 fixos e,
  // maximizada, a grelha deixava ~120 px vazios à direita. 200 é o mínimo.
  const [larguraDaGrelha, setLarguraDaGrelha] = useState(0);
  const { lado: ladoDoCartao } = grelhaQueEnche(larguraDaGrelha, LADO_MINIMO_DO_CARTAO, ESP.xxl);
  // O mosaico de cada cartão regista-se em `viagem.web.ts`: é o que parte quando se
  // abre uma playlist (`viajar`) e onde chega a volta (`voltarViajando`).
  const [createOpen, setCreateOpen] = useState(false); const [name, setName] = useState('');
  /** A playlist sobre a qual se carregou com o botao direito. */
  const [menuAlvo, setMenuAlvo] = useState<Playlist | null>(null);
  const [ondeMenu, setOndeMenu] = useState<PontoNoEcra>({ x: 0, y: 0 });
  /** O menu do cartão (5/10, lib/menuDaPlaylist.ts): o mesmo do iPhone, com o fixar do PC. */
  const fazerNoCartao = (alvo: Playlist, id: IdDaAcaoDaPlaylist) => {
    if (id === 'tocar' || id === 'baralhar' || id === 'fila') { void tocarSemAbrir(alvo, id, notify); return; }
    if (id === 'partilhar') share({ itemType: 'playlist', item: { id: alvo.id, name: alvo.name }, name: alvo.name });
    else if (id === 'fixar') useAtalhosDaLateral.getState().alternar({ tipo: 'playlist', id: alvo.id, nome: alvo.name, capa: alvo.artworks?.[0] ?? null });
    else if (id === 'editar') { setNomeNovo(alvo.name); setRenomear(alvo); }
    else if (id === 'apagar') setApagar(alvo);
    else if (id === 'colaboradores') navigate({ name: 'playlist', id: alvo.id, title: alvo.name, pessoas: true });
    else if (id === 'sair') setSair(alvo);
    else if (id === 'pasta') { setNomeDaPastaNova(''); setPastaPara(alvo); }
    else if (id === 'capa') void mudarCapaDaPlaylist(alvo.id);
    else if (id === 'tirar-capa') void tirarCapaDaPlaylist(alvo.id);
  };
  // Sair de uma playlist onde se colabora (7/10).
  const [sair, setSair] = useState<Playlist | null>(null);
  const confirmarSair = async () => {
    if (!sair) return;
    try { await sairDaPlaylist(sair.id); usePlaylists.getState().aplicar((l) => l.filter((x) => x.id !== sair.id)); setSair(null); void refresh(); }
    catch (e: any) { avisarErro(mensagemDeErro(e, "Couldn't leave the playlist.")); }
  };
  const atalhosFixados = useAtalhosDaLateral((st) => st.lista);
  const [renomear, setRenomear] = useState<Playlist | null>(null);
  const [nomeNovo, setNomeNovo] = useState('');
  const [apagar, setApagar] = useState<Playlist | null>(null);
  // A mesma store do telemovel. Aqui a pagina desmonta ao mudar de separador,
  // por isso o `useEffect` de montagem recarregava tudo -- e mostrava o
  // Loading por cima de uma lista que ja tinha estado no ecra ha um segundo.
  const items = usePlaylists((s) => s.items);
  const estado = usePlaylists((s) => s.estado);
  const loadError = usePlaylists((s) => s.erro);
  const carregar = usePlaylists((s) => s.carregar);
  const loading = estado !== 'pronto' && items.length === 0;
  // Os álbuns guardados (15/11): a pasta é o primeiro cartão da grelha (fora de uma pesquisa).
  const albuns = useAlbunsGuardados((s) => s.albuns);
  useEffect(() => { void carregarAlbunsGuardados(); }, []);
  const comPasta = albuns.length > 0 && !consulta.trim() && !pasta;
  const visiveis = useMemo(() => {
    const ordenadas = ordenarPlaylists(filtrarPlaylists(items, consulta), ordemDaGrelha);
    return pasta ? playlistsDaPasta(ordenadas, pasta) : ordenadas;
  }, [items, consulta, ordemDaGrelha, pasta]);
  // As pastas (16/11): na grelha, no lugar da primeira playlist delas. A pesquisar,
  // ou dentro de uma pasta, as playlists vêm soltas.
  const itensDaGrelha = useMemo(() => (consulta.trim() || pasta
    ? visiveis.map((playlist) => ({ tipo: 'playlist' as const, playlist }))
    : grelhaComPastas(visiveis)), [visiveis, consulta, pasta]);
  const pastas = useMemo(() => nomesDasPastas(items), [items]);
  const [pastaPara, setPastaPara] = useState<Playlist | null>(null);
  const [nomeDaPastaNova, setNomeDaPastaNova] = useState('');
  const [menuDaPasta, setMenuDaPasta] = useState<{ nome: string; ponto: PontoNoEcra } | null>(null);
  const [renomearPasta, setRenomearPasta] = useState<{ antes: string; nome: string } | null>(null);
  /** Muda a pasta destas playlists: na grelha já, no servidor a seguir; se falhar, volta. */
  const mudarPasta = async (ids: readonly string[], destino: string | null, aviso: string) => {
    const antes = new Map(usePlaylists.getState().items.filter((x) => ids.includes(x.id)).map((x) => [x.id, x.pasta ?? null]));
    const nome = limparNomeDaPasta(destino);
    usePlaylists.getState().aplicar((l) => l.map((x) => (ids.includes(x.id) ? { ...x, pasta: nome } : x)));
    try { await definirPasta(ids, nome); notify(aviso); }
    catch (e) {
      usePlaylists.getState().aplicar((l) => l.map((x) => (antes.has(x.id) ? { ...x, pasta: antes.get(x.id) ?? null } : x)));
      avisarErro(mensagemDeErro(e, "Couldn't update the folder."));
    }
  };
  // Arrastar uma playlist para cima de outra (16/11, o João: "criar a pasta ou
  // fazer merge"): numa pasta entra nela; numa playlist, um menu com as duas
  // escolhas onde se largou. O arrastar do HTML: um cartão não tem a lista de
  // destinos das músicas (`Arrastar.web.tsx`).
  const [arrastada, setArrastada] = useState<Playlist | null>(null);
  const [alvoDoLargar, setAlvoDoLargar] = useState<string | null>(null);
  const [largada, setLargada] = useState<{ origem: Playlist; alvo: Playlist; ponto: PontoNoEcra } | null>(null);
  const largarNaPasta = (nome: string) => {
    const origem = arrastada;
    setArrastada(null); setAlvoDoLargar(null);
    if (origem && podeIrParaUmaPasta(origem) && limparNomeDaPasta(origem.pasta) !== nome) void mudarPasta([origem.id], nome, FRASES_DAS_PASTAS.movida(nome));
  };
  const largarNaPlaylist = (alvo: Playlist, e: any) => {
    const origem = arrastada;
    setArrastada(null); setAlvoDoLargar(null);
    if (!origem || origem.id === alvo.id) return;
    if (oQueFazAoLargar({ tipo: 'playlist' }) === 'escolher') setLargada({ origem, alvo, ponto: pontoDoEvento(e) });
  };
  const fazerAoLargar = async (id: string) => {
    const l = largada;
    setLargada(null);
    if (!l) return;
    const { origem, alvo } = l;
    if (id === 'pasta') {
      const nome = limparNomeDaPasta(alvo.pasta) ?? nomeDePastaNova(pastas);
      await mudarPasta([origem.id, alvo.id].filter((x) => podeIrParaUmaPasta(items.find((p) => p.id === x) ?? { id: x })), nome, FRASES_DAS_PASTAS.movida(nome));
    } else if (id === 'juntar') {
      try {
        const r = await mergePlaylists(alvo.id, origem.id);
        notify(r.adicionadas ? `Added ${r.adicionadas} ${r.adicionadas === 1 ? 'song' : 'songs'} to ${alvo.name}` : `Everything was already in ${alvo.name}`);
        void refresh();
      } catch (e) { avisarErro(mensagemDeErro(e, "Couldn't merge the playlists.")); }
    }
  };
  /** O que um cartão precisa para ser arrastado e para receber uma playlist. */
  const arrastar = (p: Playlist) => ({
    draggable: true,
    onDragStart: (e: any) => { e.dataTransfer?.setData('text/plain', p.name); if (e.dataTransfer) e.dataTransfer.effectAllowed = 'move'; setArrastada(p); },
    onDragEnd: () => { setArrastada(null); setAlvoDoLargar(null); },
  });
  const receber = (chave: string, aoLargar: (e: any) => void) => ({
    onDragOver: (e: any) => { if (!arrastada || chave === `playlist:${arrastada.id}`) return; e.preventDefault(); if (alvoDoLargar !== chave) setAlvoDoLargar(chave); },
    onDragLeave: () => { if (alvoDoLargar === chave) setAlvoDoLargar(null); },
    onDrop: (e: any) => { e.preventDefault(); aoLargar(e); },
  });
  /** Depois de mexer na lista, a versao do servidor e a que manda. */
  const refresh = useCallback(() => { void carregar(true); }, [carregar]);
  useEffect(() => {
    void carregar();
    window.addEventListener('duotone:refresh-playlists', refresh);
    return () => { window.removeEventListener('duotone:refresh-playlists', refresh); };
  }, [carregar, refresh]);
  const confirmarNome = async () => {
    if (!renomear || !nomeNovo.trim()) return;
    try { await renamePlaylist(renomear.id, nomeNovo.trim()); setRenomear(null); void refresh(); }
    catch (e: any) { avisarErro(mensagemDeErro(e, "Couldn't rename the playlist.")); }
  };
  const confirmarApagar = async () => {
    if (!apagar) return;
    try { await deletePlaylist(apagar.id); setApagar(null); void refresh(); void esquecerOrigem(apagar.id); }
    catch (e: any) { avisarErro(mensagemDeErro(e, "Couldn't delete the playlist.")); }
  };

  const create = async () => { if (!name.trim()) return; try { const item = await createPlaylist(name.trim()); setCreateOpen(false); setName(''); navigate({ name: 'playlist', id: item.id, title: item.name }); } catch (e: any) { avisarErro(mensagemDeErro(e, "Couldn't create playlist.")); } };
  return <><Page title={pasta ?? 'Playlists'} subtitle={pasta ? FRASES_DAS_PASTAS.quantas(visiveis.length) : items.length ? resumoDasPlaylists(items) : undefined} action={pasta && back ? <BotaoVoltar onPress={back} /> : <View style={{ flexDirection: 'row', gap: 10 }}><Button secondary icon="download-outline" onPress={() => navigate({ name: 'import' })}>Import</Button><Button icon="add" onPress={() => setCreateOpen(true)}>New playlist</Button></View>}>{items.length ? <View style={styles.songsToolbar}><View style={styles.songsSearch}><Field icon="search" placeholder="Search playlists" value={consulta} onChangeText={setConsulta} /></View><View style={{ flex: 1 }} />{consulta.trim() ? <Text style={styles.songsResultCount}>{visiveis.length} of {items.length}</Text> : null}<Chips rotulo="Sort playlists" valor={ordemDaGrelha} opcoes={OPCOES_DE_ORDEM} aoMudar={setOrdemDaGrelha} /></View> : null}<ContentScroll scrollKey="playlists">{!!loadError&&<Empty icon="alert-circle-outline" title="Playlists unavailable" body={loadError} action={<Button secondary onPress={refresh}>Try again</Button>}/>}{loading ? <Carregando forma="grelha" aoTentar={refresh} /> : items.length || comPasta ? <View style={styles.playlistGrid} onLayout={(e: LayoutChangeEvent) => { const w = e.nativeEvent.layout.width; setLarguraDaGrelha((antes) => (Math.abs(antes - w) > 1 ? w : antes)); }}>{comPasta ? <PastaDosAlbuns albuns={albuns} lado={ladoDoCartao} onPress={() => navigate({ name: 'albuns' })} /> : null}{itensDaGrelha.map((celula) => {
          if (celula.tipo === 'pasta') {
            const item = celula;
            const chave = `pasta:${item.nome}`;
            return <div key={chave} {...receber(chave, () => largarNaPasta(item.nome))}>
              <PastaDePlaylists nome={item.nome} capas={item.capas} quantas={item.playlists.length} lado={ladoDoCartao} alvo={alvoDoLargar === chave}
                onPress={() => navigate({ name: 'pasta-de-playlists', nome: item.nome })}
                eventos={{ onContextMenu: (e: any) => { e.preventDefault(); setMenuDaPasta({ nome: item.nome, ponto: pontoDoEvento(e) }); } }} />
            </div>;
          }
          const item = celula.playlist;
          const chave = `playlist:${item.id}`;
          return <div key={item.id} {...(podeIrParaUmaPasta(item) ? arrastar(item) : {})} {...receber(chave, (e) => largarNaPlaylist(item, e))}
            style={{ borderRadius: RAIO.cartao, outline: alvoDoLargar === chave ? '2px solid #fff' : undefined, outlineOffset: 4, opacity: arrastada?.id === item.id ? 0.45 : 1 }}>
            <Pressable ref={refDoAlvo(`cartao-playlist:${item.id}`, alvoDaPlaylist({ id: item.id, nome: item.name })) as any} onPress={() => viajar(retratoDe(RETRATO.playlist(item.id)), () => navigate({ name: 'playlist', id: item.id, title: item.name }))} onContextMenu={((e: any) => { e.preventDefault(); setOndeMenu(pontoDoEvento(e)); setMenuAlvo(item); }) as any} {...marcar('cartao')} style={[styles.playlistCard, { width: ladoDoCartao }]}><AuraDaPlaylist capa={item.artworks[0] ?? null} /><View ref={guardarRetrato(RETRATO.playlist(item.id)) as any} {...marcar('brilho')} style={styles.retratoDoCartao}><PlaylistArtwork artworks={item.artworks} lado={ladoDoCartao} />{item.trackCount > 0 ? <PlayDoCartao aoTocar={() => void tocarSemAbrir(item, 'tocar', notify)} rotulo={`Play ${item.name}`} /> : null}</View><Text numberOfLines={1} style={styles.playlistTitle}>{item.name}</Text><Text numberOfLines={1} style={styles.playlistMeta}>{metaDaPlaylist(item)}</Text></Pressable>
          </div>;
        })}</View> : loadError?null:<Empty icon="albums-outline" title="Nothing here yet" body="Bring a playlist over from YouTube or Spotify, or start an empty one and fill it as you go." action={<View style={{ flexDirection: 'row', gap: 10, flexWrap: 'wrap', justifyContent: 'center' }}><Button icon="logo-youtube" secondary onPress={() => navigate({ name: 'import' })}>Import from YouTube</Button><Button icon="musical-notes-outline" secondary onPress={() => navigate({ name: 'spotify-import' })}>Import from Spotify</Button><Button onPress={() => setCreateOpen(true)}>New playlist</Button></View>} />}</ContentScroll></Page>{menuAlvo ? <MenuDeContexto rato={ondeMenu} rotulo={`Options for ${menuAlvo.name}`}
  linhas={menuDaPlaylist({ plataforma: 'pc', onde: 'cartao', temFaixas: menuAlvo.trackCount > 0, minha: !menuAlvo.souColaborador, colaboro: !!menuAlvo.souColaborador, fixada: estaFixado(atalhosFixados, `playlist:${menuAlvo.id}`), capa: situacaoDaCapa(menuAlvo) })
    .map((a) => ({ id: a.id, rotulo: a.rotulo, icone: a.icone, perigo: a.destrutiva, inicioDeGrupo: a.inicioDeGrupo }))}
  aoEscolher={(id) => fazerNoCartao(menuAlvo, id as IdDaAcaoDaPlaylist)} aoFechar={() => setMenuAlvo(null)} /> : null}{largada ? <MenuDeContexto rato={largada.ponto} rotulo={`${largada.origem.name} on ${largada.alvo.name}`}
    linhas={[
      ...(podeIrParaUmaPasta(largada.origem) && podeIrParaUmaPasta(largada.alvo) ? [{ id: 'pasta', rotulo: FRASES_DAS_PASTAS.fazerPasta, icone: 'folder-outline' }] : []),
      { id: 'juntar', rotulo: FRASES_DAS_PASTAS.juntar(largada.alvo.name), icone: 'git-merge-outline' },
    ]}
    aoEscolher={(id) => void fazerAoLargar(id)} aoFechar={() => setLargada(null)} /> : null}
  {menuDaPasta ? <MenuDeContexto rato={menuDaPasta.ponto} rotulo={`Options for ${menuDaPasta.nome}`}
    linhas={[
      { id: 'renomear', rotulo: FRASES_DAS_PASTAS.renomear, icone: 'pencil-outline' },
      { id: 'desfazer', rotulo: FRASES_DAS_PASTAS.desfazer, icone: 'albums-outline' },
    ]}
    aoEscolher={(id) => {
      const nome = menuDaPasta.nome;
      if (id === 'renomear') setRenomearPasta({ antes: nome, nome });
      else void mudarPasta(playlistsDaPasta(items, nome).map((x) => x.id), null, FRASES_DAS_PASTAS.desfeita);
    }} aoFechar={() => setMenuDaPasta(null)} /> : null}
  <Dialog open={!!pastaPara} title={FRASES_DAS_PASTAS.mover.replace('…', '')} onClose={() => setPastaPara(null)}>
    <View style={{ gap: 6, paddingBottom: 12 }}>
      {pastas.filter((n) => n !== limparNomeDaPasta(pastaPara?.pasta)).map((n) => <Button key={n} secondary icon="folder-outline"
        onPress={() => { const alvo = pastaPara; setPastaPara(null); if (alvo) void mudarPasta([alvo.id], n, FRASES_DAS_PASTAS.movida(n)); }}>{n}</Button>)}
      <Field placeholder={FRASES_DAS_PASTAS.nomeDaPasta} value={nomeDaPastaNova} onChangeText={setNomeDaPastaNova}
        onSubmitEditing={() => { const alvo = pastaPara; const n = limparNomeDaPasta(nomeDaPastaNova); if (alvo && n) { setPastaPara(null); void mudarPasta([alvo.id], n, FRASES_DAS_PASTAS.movida(n)); } }} />
    </View>
    <View style={styles.dialogActions}>
      {limparNomeDaPasta(pastaPara?.pasta) ? <Button secondary onPress={() => { const alvo = pastaPara; setPastaPara(null); if (alvo) void mudarPasta([alvo.id], null, FRASES_DAS_PASTAS.tirada); }}>{FRASES_DAS_PASTAS.tirar}</Button> : null}
      <Button secondary onPress={() => setPastaPara(null)}>Cancel</Button>
      <Button disabled={!limparNomeDaPasta(nomeDaPastaNova)} onPress={() => { const alvo = pastaPara; const n = limparNomeDaPasta(nomeDaPastaNova); if (alvo && n) { setPastaPara(null); void mudarPasta([alvo.id], n, FRASES_DAS_PASTAS.movida(n)); } }}>{FRASES_DAS_PASTAS.nova}</Button>
    </View>
  </Dialog>
  <Dialog open={!!renomearPasta} title={FRASES_DAS_PASTAS.renomear.replace('…', '')} onClose={() => setRenomearPasta(null)}>
    <View style={{ paddingBottom: 16 }}><Field autoFocus placeholder={FRASES_DAS_PASTAS.nomeDaPasta} value={renomearPasta?.nome ?? ''}
      onChangeText={(nome) => setRenomearPasta((r) => (r ? { ...r, nome } : r))}
      onSubmitEditing={() => { const r = renomearPasta; const n = limparNomeDaPasta(r?.nome); if (r && n) { setRenomearPasta(null); void mudarPasta(playlistsDaPasta(items, r.antes).map((x) => x.id), n, FRASES_DAS_PASTAS.movida(n)); if (pasta === r.antes) navigate({ name: 'pasta-de-playlists', nome: n }); } }} /></View>
    <View style={styles.dialogActions}><Button secondary onPress={() => setRenomearPasta(null)}>Cancel</Button>
      <Button disabled={!limparNomeDaPasta(renomearPasta?.nome)} onPress={() => { const r = renomearPasta; const n = limparNomeDaPasta(r?.nome); if (r && n) { setRenomearPasta(null); void mudarPasta(playlistsDaPasta(items, r.antes).map((x) => x.id), n, FRASES_DAS_PASTAS.movida(n)); if (pasta === r.antes) navigate({ name: 'pasta-de-playlists', nome: n }); } }}>Save</Button></View>
  </Dialog>
  <Dialog open={!!renomear} title="Rename playlist" onClose={() => setRenomear(null)}><View style={{ paddingBottom: 16 }}><Field autoFocus placeholder="Playlist name" value={nomeNovo} onChangeText={setNomeNovo} onSubmitEditing={confirmarNome} /></View><View style={styles.dialogActions}><Button secondary onPress={() => setRenomear(null)}>Cancel</Button><Button onPress={confirmarNome} disabled={!nomeNovo.trim()}>Save</Button></View></Dialog><Dialog open={!!sair} title="Leave playlist?" onClose={() => setSair(null)}><Text style={styles.dialogBody}>You will stop seeing “{sair?.name}”. The owner can add you again.</Text><View style={styles.dialogActions}><Button secondary onPress={() => setSair(null)}>Cancel</Button><Button danger onPress={confirmarSair}>Leave</Button></View></Dialog><Dialog open={!!apagar} title="Delete playlist?" onClose={() => setApagar(null)}><Text style={styles.dialogBody}>“{apagar?.name}” will be deleted. Tracks in your library will not be affected.</Text><View style={styles.dialogActions}><Button secondary onPress={() => setApagar(null)}>Cancel</Button><Button danger onPress={confirmarApagar}>Delete</Button></View></Dialog><Dialog open={createOpen} onClose={() => setCreateOpen(false)} title="New playlist"><Field autoFocus placeholder="Playlist name" value={name} onChangeText={setName} onSubmitEditing={create} /><View style={styles.dialogActions}><Button secondary onPress={() => setCreateOpen(false)}>Cancel</Button><Button onPress={create}>Create</Button></View></Dialog></>;
}

export function PlaylistPage({ id, title, back, share, navigate, abrirPessoas = false, ...props }: { id: string; title: string; back: () => void; share: (target: ShareTarget) => void; navigate: (route: Route) => void; abrirPessoas?: boolean } & CommonPageProps) {
  const inicial = cacheDePlaylist.get(id);
  const [tracks, setTracks] = useState<PlaylistTrack[]>(inicial?.tracks ?? []); const [loading, setLoading] = useState(!inicial); const [confirm, setConfirm] = useState(false);
  const [playlistTitle, setPlaylistTitle] = useState(title);
  const [renameOpen, setRenameOpen] = useState(false);
  /**
   * A duracao total, e so quando se sabem TODAS as faixas: uma soma feita com
   * metade delas sem duracao seria um numero errado com ar de exacto. A mesma
   * conta e a mesma frase do telemovel -- ver `linhaDeMeta`.
   */
  const duracaoTotal = useMemo(() => {
    if (tracks.length === 0) return null;
    let total = 0;
    for (const t of tracks) {
      if (!t.durationSeconds || t.durationSeconds <= 0) return null;
      total += t.durationSeconds;
    }
    return total;
  }, [tracks]);
  const [renameVal, setRenameVal] = useState(title);
  const [query, setQuery] = useState('');
  // A ordem fica guardada (9/10): voltava sempre a "Playlist order". É a mesma
  // preferência do iPhone (uma para todas as playlists), aqui no localStorage.
  const [sortMode, setSortModeLocal] = useState<Ordenacao>('default');
  useEffect(() => {
    let vivo = true;
    void getOrdemDaPlaylist().then((v) => { if (vivo && v in NOMES_DA_ORDENACAO) setSortModeLocal(v as Ordenacao); });
    return () => { vivo = false; };
  }, []);
  const setSortMode = (v: Ordenacao) => { setSortModeLocal(v); void setOrdemDaPlaylist(v); };
  const [sortOpen, setSortOpen] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [ondeMenuDaPagina, setOndeMenuDaPagina] = useState<PontoNoEcra>({ x: 0, y: 0 });
  const atalhosDaPagina = useAtalhosDaLateral((st) => st.lista);
  const [mergeOpen, setMergeOpen] = useState(false);
  const [mergeItems, setMergeItems] = useState<Playlist[]>([]);
  const [merging, setMerging] = useState(false);
  const userId=useAuth(s=>s.session?.user.id);
  const [ownerId,setOwnerId]=useState<string|null>(inicial?.ownerId ?? null);
  const [loadError,setLoadError]=useState('');
  // Playlists colaborativas (7/10): quem lá está, e quem pôs cada música.
  const [pessoas,setPessoas]=useState<PessoaDaPlaylist[]>(inicial?.pessoas ?? []);
  const [quemPosMapa,setQuemPosMapa]=useState<Map<string,string>>(()=>new Map());
  const [pessoasAbertas,setPessoasAbertas]=useState(abrirPessoas);
  const [sairAberto,setSairAberto]=useState(false);
  const papel=papelNaPlaylist({donoId:ownerId,eu:userId,pessoas});
  // Pôr, tirar e reordenar: o dono e quem colabora. O nome e apagar só o dono.
  const canEdit=podeMexerNasFaixas(papel);
  const souDono=papel==='dono';
  // O que se MOSTRA: as fotografias atuais (o servidor dá a coluna antiga).
  const pessoasVistas=usePessoasComCaras(pessoas);
  useEffect(()=>{
    if(!eColaborativa(pessoas)){setQuemPosMapa(new Map());return;}
    let vivo=true;
    void quemPosNaPlaylist(id).then(m=>{if(vivo)setQuemPosMapa(m);});
    return()=>{vivo=false;};
  },[id,pessoas]);
  const recarregarPessoas=useCallback(()=>{
    void lerPessoasDaPlaylist(id).then((quem)=>{
      setPessoas(quem);
      const guardada=cacheDePlaylist.get(id);
      if(guardada)cacheDePlaylist.set(id,{...guardada,pessoas:quem});
      window.dispatchEvent(new CustomEvent('duotone:refresh-playlists'));
    }).catch(()=>{});
  },[id]);
  const depoisDeSair=useCallback(()=>{
    cacheDePlaylist.delete(id);
    usePlaylists.getState().aplicar((l)=>l.filter((x)=>x.id!==id));
    window.dispatchEvent(new CustomEvent('duotone:refresh-playlists'));
    props.notify('You left the playlist.');
    back();
  },[id,back,props]);
  const sair=async()=>{
    try{await sairDaPlaylist(id);setSairAberto(false);depoisDeSair();}
    catch(e:any){avisarErro(mensagemDeErro(e, "Couldn't leave the playlist."));}
  };
  /** A cara de quem pôs cada música; o objeto vem da lista das pessoas. */
  // Alguém mexeu numa playlist colaborativa aberta: relê-se por baixo.
  usePlaylistAoVivo(id,eColaborativa(pessoas),userId,()=>{void refresh({silencioso:true});});
  const caraDaLinha=useMemo(()=>eColaborativa(pessoas)?(t:Track)=>{
    const quem=quemPos(quemPosMapa.get((t as PlaylistTrack).id),pessoasVistas);
    return quem?<View accessibilityLabel={`Added by ${nomeDaPessoa(quem)}`}><FriendAvatar avatarUrl={quem.avatarUrl} name={nomeDaPessoa(quem)} size={20} /></View>:null;
  }:undefined,[pessoas,pessoasVistas,quemPosMapa]);
  /**
   * Guardar a playlist de outra pessoa (a que chegou pelo chat, 14/9): fica uma
   * cópia tua. Ver lib/guardarPlaylist.ts. As cópias só se pedem quando a
   * playlist é de outra pessoa -- nas minhas não há botão.
   */
  const [copias,setCopias]=useState<Set<string>|null>(null);
  const [aGuardar,setAGuardar]=useState(false);
  useEffect(()=>{
    if(!ownerId||!userId||ownerId===userId){setCopias(null);return;}
    let vivo=true;
    void copiasGuardadas().then(c=>{if(vivo)setCopias(c);}).catch(()=>{if(vivo)setCopias(new Set());});
    return()=>{vivo=false;};
  },[id,ownerId,userId]);
  // Quem colabora já a tem nas Playlists: guardar uma cópia não faz sentido.
  const estadoGuardar=papel==='colaborador'?'escondido':estadoDoGuardar({id,donoId:ownerId,eu:userId,copias});
  const guardar=async()=>{
    if(aGuardar)return;
    setAGuardar(true);
    try{
      // Guardar outra vez devolve a cópia que já existe: é assim que o "Open
      // your copy" sabe para onde ir, sem guardar o id em lado nenhum.
      const copia=await savePlaylistCopy(id);
      const jaTinha=estadoGuardar==='abrir-copia';
      setCopias(c=>new Set([...(c??[]),id]));
      window.dispatchEvent(new CustomEvent('duotone:refresh-playlists'));
      if(jaTinha)navigate({name:'playlist',id:copia,title:`${playlistTitle} (Shared)`});
      else props.notify('Saved to your playlists.');
    }catch(e:any){avisarErro(mensagemDeFalhaAoGuardar(e));}
    finally{setAGuardar(false);}
  };
  const detailRequest=useRef(0);

  useEffect(() => {
    setPlaylistTitle(title);
    setRenameVal(title);
  }, [title]);

  // `silencioso` (7/10): reler por baixo do que está à vista (abrir com a
  // cópia guardada, um aviso de que alguém mexeu, o botão de refrescar). Sem o
  // "Loading", e uma falha deixa a lista onde estava.
  const [aReler,setAReler]=useState(false);
  const refresh = useCallback(async (opcoes?: { silencioso?: boolean }) => {
    const silencioso=!!opcoes?.silencioso;
    const token=++detailRequest.current;
    if(silencioso)setAReler(true);
    else{setLoading(true);setOwnerId(null);setLoadError('');}
    try {const [info,rows,quem]=await Promise.all([getPlaylistDetails(id),silencioso?relerPlaylist(id):getPlaylistTracks(id),lerPessoasDaPlaylist(id).catch(()=>[] as PessoaDaPlaylist[])]);if(token!==detailRequest.current)return;cacheDePlaylist.set(id,{tracks:rows,ownerId:info.ownerId,name:info.name,pessoas:quem,em:Date.now()});setOwnerId(info.ownerId);setPessoas(quem);setPlaylistTitle(info.name);setRenameVal(info.name);setTracks(rows);}
    catch(e:any){if(token!==detailRequest.current)return;if(silencioso){avisarErro(mensagemDeErro(e, "Couldn't refresh the playlist."));return;}setTracks([]);setLoadError(mensagemDeErro(e, "Couldn't load this playlist."));}
    finally{if(token===detailRequest.current){setLoading(false);setAReler(false);}}
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id]);
  // Uma playlist importada de um link atualiza-se sozinha ao abrir, no máximo
  // uma vez por dia (9/11, `state/origemDasPlaylists.ts`). As outras: nada.
  useEffect(() => { void atualizarDaOrigem(id, playlistTitle, () => void refresh({ silencioso: true })); }, [id]);
  useEffect(() => {
    // Com cópia guardada mostra-a já (7/10). Antes não confirmava NUNCA, e o
    // que um colaborador pôs só aparecia depois de algo apagar a cópia. Agora
    // confirma por baixo, mas só quando outra pessoa a pode ter mudado (é de
    // outra pessoa, ou tem colaboradores) e a cópia tem mais de 30 s: cada
    // confirmação são uns quatro pedidos, e os pedidos são os logs.
    const guardada = cacheDePlaylist.get(id);
    if (!guardada) void refresh();
    else if (precisaDeConfirmar(guardada, userId)) void refresh({ silencioso: true });
    const atualizar = (event: Event) => {
      const alvo = (event as CustomEvent<{ id?: string }>).detail?.id;
      if (!alvo || alvo === id) { cacheDePlaylist.delete(id); void refresh({ silencioso: true }); }
    };
    window.addEventListener('duotone:refresh-playlist', atualizar);
    return()=>{detailRequest.current++;window.removeEventListener('duotone:refresh-playlist', atualizar);};
  }, [id, refresh]);
  const remove = async () => { try { await deletePlaylist(id); cacheDePlaylist.delete(id); back(); void esquecerOrigem(id); } catch (e: any) { avisarErro(mensagemDeErro(e, "Couldn't delete playlist.")); } };

  const doRename = async () => {
    const trimmed = renameVal.trim();
    if (!trimmed) return;
    try {
      await renamePlaylist(id, trimmed);
      setPlaylistTitle(trimmed);
      const guardada = cacheDePlaylist.get(id);
      if (guardada) cacheDePlaylist.set(id, { ...guardada, name: trimmed });
      setRenameOpen(false);
      props.notify('Playlist renamed.');
      window.dispatchEvent(new CustomEvent('duotone:refresh-playlists'));
    } catch (e: any) {
      avisarErro(mensagemDeErro(e, "Couldn't rename playlist."));
    }
  };

  /**
   * Arrastar uma música para outro sítio da playlist (24/10): só na ordem da
   * playlist e sem procura (senão a posição que se vê não é a dela), e só quem
   * pode mexer nas músicas. Muda já e guarda, com "Undo".
   */
  const podeReordenar = canEdit && sortMode === 'default' && !query.trim();
  const moverNaPlaylist = (de: number, para: number) => {
    const antes = tracks;
    const depois = movidaPara(antes, de, para);
    const guardar = (lista: PlaylistTrack[]) => {
      setTracks(lista);
      const g = cacheDePlaylist.get(id);
      if (g) cacheDePlaylist.set(id, { ...g, tracks: lista });
      return setPlaylistOrder(id, lista.map((t) => t.id));
    };
    void guardar(depois).then(() => {
      avisarRemocao({ tipo: 'feito', texto: 'Moved.', luz: 'avancar', desfazer: () => guardar(antes).catch(() => {}) });
    }).catch((e) => {
      void guardar(antes).catch(() => {});
      avisarErro(mensagemDeErro(e, "Couldn't move the song."));
    });
  };
  const filteredTracks = useMemo(() => {
    const filtradas = tracks.filter(t => correspondeAPesquisa(query, t.title, t.artist));
    if (sortMode === 'default') return filtradas;
    if (sortMode === 'recent') return [...filtradas].sort((a, b) => (b.position ?? 0) - (a.position ?? 0));
    // Pelo que se VÊ (título limpo, artista a sério), como as Liked Songs.
    return ordenarFaixas(filtradas, sortMode, { titulo: (t) => tituloDaFaixa(t), artista: (t) => displayArtist(t) });
  }, [tracks, query, sortMode]);
  // As colunas da tabela ordenam o mesmo estado que o botão. O botão continua,
  // porque tem duas ordens que não são colunas: a da playlist e "Recently added".
  const colunaAtiva: ColunaOrdenavel | null =
    sortMode === 'title' || sortMode === 'artist' || sortMode === 'duration' ? sortMode : null;

  const partilhar = () => share({ itemType: 'playlist', item: { id, name: playlistTitle }, name: playlistTitle });

  const abrirMerge = async () => {
    setMergeOpen(true);
    try { setMergeItems((await listPlaylists()).filter((playlist) => playlist.id !== id)); }
    catch (e: any) { setMergeOpen(false); avisarErro(mensagemDeErro(e, "Couldn't load your playlists.")); }
  };
  const fazerMerge = async (source: Playlist) => {
    setMerging(true);
    try {
      const resultado = await mergePlaylists(id, source.id);
      setMergeOpen(false);
      cacheDePlaylist.delete(id);
      await refresh();
      props.notify(`${resultado.adicionadas} added; ${resultado.repetidas} duplicates skipped. “${source.name}” was not changed.`);
      window.dispatchEvent(new CustomEvent('duotone:refresh-playlists'));
    } catch (e: any) { avisarErro(mensagemDeErro(e, "Couldn't merge the playlists.")); }
    finally { setMerging(false); }
  };

  // O Shuffle liga o modo aleatório do player (Fisher-Yates) em vez de
  // baralhar a lista com `sort(() => Math.random() - 0.5)`, que é enviesado e
  // deixava o botão em desacordo com o interruptor do player.
  const inteligente = usePlayer((s) => s.shuffleInteligente);
  const ligado = usePlayer((s) => s.shuffle);
  const alternarShuffle = usePlayer((s) => s.toggleShuffle);
  const playAll = () => {
    if (!filteredTracks.length) return;
    void usePlayer.getState().tocarLista(filteredTracks, ligado, inteligente, { tipo: 'playlist', nome: playlistTitle, id });
  };
  // Juntar uma das sugestões do fim da página (30/10): como qualquer "Add to playlist" (o
  // `addTracksToPlaylist` já esquece a afinidade), e relê-se por baixo para a lista e a contagem acertarem.
  const juntarSugestao = async (t: Track) => {
    try {
      await addTracksToPlaylist(id, [t]);
      window.dispatchEvent(new CustomEvent('duotone:refresh-playlists'));
      props.notify(`Added to ${playlistTitle}.`);
      await refresh({ silencioso: true });
    } catch (e) { avisarErro(mensagemDeErro(e, 'playlist')); }
  };
  // A capa escolhida (26/11) ganha ao mosaico das músicas.
  const daLista = usePlaylists((s) => s.items.find((p) => p.id === id));
  const capaPropria = capaEscolhida(daLista);
  // A carregar, o mosaico da grelha (o resumo em `usePlaylists`): é dele que a capa voa.
  const artworks = capaPropria ? [capaPropria]
    : loading && !tracks.length ? daLista?.artworks ?? []
    : tracks.map((track) => track.artworkUrl).filter((uri): uri is string => !!uri);
  // Sem o cabeçalho da `Page` (8/11): dizia "Playlist" por cima do "PLAYLIST" e do
  // nome, três vezes. O cabeçalho é o da maquete de 30/10 e o do artista: o voltar
  // à esquerda, e por baixo o mosaico com o nome.
  //
  // O cabeçalho desenha-se JÁ, a carregar (28/11, o João: "da primeira vez que abro
  // [depois de ligar a app], faz uma animação em que desaparece e aparece no sítio").
  // Só aparecia com as músicas carregadas, e na primeira abertura elas ainda vinham a
  // caminho quando a viagem (`viagem.web.ts`) fechava: sem o mosaico com o nome
  // `portrait` na página nova, o navegador só esbatia uma na outra. Na segunda as
  // músicas já estavam em cache. A carregar: o mosaico e o nome da grelha, a contagem
  // do resumo e o lugar dos botões guardado (invisível), para nada mexer quando elas
  // chegam; o "a carregar" fica só na lista.
  return <><View style={styles.paginaDaPlaylist}><LavagemDaPlaylist capa={artworks[0] ?? null} /><ContentScroll scrollKey={`playlist:${id}`}><View style={styles.voltarDaPlaylist}><BotaoVoltar onPress={back} /></View>{loadError && !loading ? <Empty icon="alert-circle-outline" title="Playlist unavailable" body={loadError} action={<Button onPress={refresh}>Try again</Button>}/> : <><View style={styles.detailHero}><View style={{ viewTransitionName: NOME_DO_RETRATO } as any}><PlaylistArtwork artworks={artworks} lado={220} /></View><View style={styles.detailHeroBody}><Text style={styles.detailHeroEyebrow}>PLAYLIST</Text><Text numberOfLines={2} style={styles.detailHeroTitle}>{playlistTitle}</Text><Text style={styles.detailHeroMeta}>{loading ? (daLista ? linhaDeMeta(daLista.trackCount, null) : ' ') : linhaDeMeta(tracks.length, duracaoTotal)}</Text>{loading ? <View pointerEvents="none" aria-hidden style={[styles.detailHeroActions, { opacity: 0 }]}><Button icon="play" onPress={() => {}}>Play</Button></View> : <><LinhaDoDownloadDaLista chave={`playlist:${id}`} faixas={tracks} />{eColaborativa(pessoas) ? <View style={{ marginTop: 6 }}><CarasDaPlaylist alinhar="flex-start" pessoas={pessoasVistas} onPress={() => setPessoasAbertas(true)} /></View> : null}<View style={styles.detailHeroActions}><Button icon="play" onPress={playAll}>Play</Button><Button secondary marcado={ligado} brilho={inteligente} icon="shuffle" onPress={alternarShuffle}>{inteligente ? 'Smart shuffle' : 'Shuffle'}</Button><BotaoDeFixar atalho={{ tipo: 'playlist', id, nome: playlistTitle, capa: artworks[0] ?? null }} /><BotaoDoDownloadDaLista chave={`playlist:${id}`} nome={playlistTitle} faixas={tracks} />{canEdit ? <IconButton name="ellipsis-horizontal" label="More playlist actions" onPress={() => { setOndeMenuDaPagina(ultimoClique()); setMenuOpen(true); }} /> : <>{estadoGuardar !== 'escondido' && <Button secondary icon={estadoGuardar === 'abrir-copia' ? 'checkmark' : 'add'} ocupado={aGuardar} onPress={() => void guardar()}>{estadoGuardar === 'abrir-copia' ? 'Open your copy' : aGuardar ? 'Saving…' : 'Save'}</Button>}<Button secondary icon="share-social-outline" onPress={partilhar}>Share</Button></>}</View></>}</View></View>{loading ? <Carregando forma="linhas" quantas={10} /> : <><View style={styles.detailToolbar}><View style={[styles.detailSearch, { marginBottom: 0 }]}><Field icon="search" placeholder="Search this playlist" value={query} onChangeText={setQuery} /></View><Button secondary icon="swap-vertical" onPress={() => setSortOpen(true)}>{NOMES_DA_ORDENACAO[sortMode]}</Button><IconButton name="refresh" label="Refresh playlist" active={aReler} onPress={() => void refresh({ silencioso: true })} /></View><TrackTable plain removerVarias={canEdit ? removerDaPlaylist(id, playlistTitle, () => void refresh({ silencioso: true })) : null} listKey={`playlist:${id}:${query}:${sortMode}`} ordenacao={{ modo: colunaAtiva, aoMudar: (m) => setSortMode(m ?? 'default') }} tracks={filteredTracks}
          reordenar={podeReordenar ? { aoMover: moverNaPlaylist } : null} caraDaLinha={caraDaLinha} onPlay={(t) => props.tocarMusica(t, filteredTracks, undefined, { tipo: 'playlist', nome: playlistTitle, id })} onMore={(t, contexto) => props.more(t, contexto, { playlist: { id, podeEditar: canEdit }, de: { tipo: 'playlist', nome: playlistTitle, id } })} empty={query ? <Empty icon="search-outline" title={FRASES_DOS_ESTADOS.semCorrespondencias.titulo} body={FRASES_DOS_ESTADOS.semCorrespondencias.corpo(query, 'songs')} /> : <Empty icon="add-circle-outline" title={FRASES_DOS_ESTADOS.playlistVazia.titulo} body={canEdit ? FRASES_DOS_ESTADOS.playlistVazia.corpo : FRASES_DOS_ESTADOS.playlistVazia.semPoder} />} />{canEdit && !query.trim() ? <SugestoesDaPlaylist faixas={tracks} aoJuntar={juntarSugestao} /> : null}</>}</>}</ContentScroll></View>{menuOpen ? <MenuDeContexto rato={ondeMenuDaPagina} rotulo={`Options for ${playlistTitle}`}
  linhas={menuDaPlaylist({ plataforma: 'pc', onde: 'pagina', temFaixas: tracks.length > 0, minha: souDono, colaboro: papel === 'colaborador', fixada: estaFixado(atalhosDaPagina, `playlist:${id}`), capa: daLista ? situacaoDaCapa(daLista) : false })
    .map((a) => ({ id: a.id, rotulo: a.rotulo, icone: a.icone, perigo: a.destrutiva, inicioDeGrupo: a.inicioDeGrupo }))}
  aoEscolher={(acao) => {
    if (acao === 'partilhar') partilhar();
    else if (acao === 'fixar') useAtalhosDaLateral.getState().alternar({ tipo: 'playlist', id, nome: playlistTitle, capa: artworks[0] ?? null });
    else if (acao === 'juntar') void abrirMerge();
    else if (acao === 'editar') { setRenameVal(playlistTitle); setRenameOpen(true); }
    else if (acao === 'apagar') setConfirm(true);
    else if (acao === 'colaboradores') setPessoasAbertas(true);
    else if (acao === 'sair') setSairAberto(true);
    else if (acao === 'capa') void mudarCapaDaPlaylist(id);
    else if (acao === 'tirar-capa') void tirarCapaDaPlaylist(id);
  }} aoFechar={() => setMenuOpen(false)} /> : null}<PessoasDaPlaylist visible={pessoasAbertas && !!ownerId} onClose={() => setPessoasAbertas(false)} playlistId={id} papel={papel} pessoas={pessoasVistas} aoMudar={recarregarPessoas} aoSair={depoisDeSair} /><Dialog open={sairAberto} title="Leave playlist?" onClose={() => setSairAberto(false)}><Text style={styles.dialogBody}>You will stop seeing “{playlistTitle}”. The owner can add you again.</Text><View style={styles.dialogActions}><Button secondary onPress={() => setSairAberto(false)}>Cancel</Button><Button danger onPress={() => void sair()}>Leave</Button></View></Dialog><Dialog open={sortOpen} title="Sort tracks" onClose={() => setSortOpen(false)}><View style={{ gap: 8 }}>{(Object.keys(NOMES_DA_ORDENACAO) as Ordenacao[]).map((modo) => <Button key={modo} secondary={sortMode !== modo} onPress={() => { setSortMode(modo); setSortOpen(false); }}>{NOMES_DA_ORDENACAO[modo]}</Button>)}</View></Dialog><Dialog open={mergeOpen} title={`Merge into ${playlistTitle}`} onClose={() => !merging && setMergeOpen(false)}><Text style={styles.dialogBody}>Only missing tracks are copied. The source playlist stays unchanged.</Text><View style={{ gap: 8, maxHeight: 420, overflowY: 'auto' as any }}>{mergeItems.length ? mergeItems.map((playlist) => <Button key={playlist.id} secondary disabled={merging} onPress={() => void fazerMerge(playlist)}>{playlist.name} · {playlist.trackCount} tracks</Button>) : <Text style={styles.dialogBody}>You need another playlist to merge.</Text>}</View></Dialog><Dialog open={confirm} title="Delete playlist?" onClose={() => setConfirm(false)}><Text style={styles.dialogBody}>“{playlistTitle}” will be deleted. Tracks in your library will not be affected.</Text><View style={styles.dialogActions}><Button secondary onPress={() => setConfirm(false)}>Cancel</Button><Button danger onPress={remove}>Delete</Button></View></Dialog><Dialog open={renameOpen} title="Rename playlist" onClose={() => setRenameOpen(false)}><View style={{ paddingBottom: 16 }}><Field autoFocus placeholder="Playlist name" value={renameVal} onChangeText={setRenameVal} onSubmitEditing={doRename} /></View><View style={styles.dialogActions}><Button secondary onPress={() => setRenameOpen(false)}>Cancel</Button><Button onPress={doRename} disabled={!renameVal.trim()}>Save</Button></View></Dialog></>;
}
